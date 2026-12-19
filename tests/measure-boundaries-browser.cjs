// OSMD 3.0.0 collapses wholly blank bars and interprets a segno at a
// barline as belonging to the containing measure. Exercise the app reader.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const blank = '<measure number="2"> \n </measure>';
const note = step => '<note><pitch><step>'+step+'</step><octave>4</octave></pitch>' +
    '<duration>6</duration><voice>1</voice><type>half</type><dot/></note>';
const source = '<?xml version="1.0"?><score-partwise version="4.0"><part-list>' +
    '<score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
    '<measure number="1"><attributes><divisions>2</divisions><time><beats>3</beats><beat-type>4</beat-type></time>' +
    '<clef><sign>G</sign><line>2</line></clef></attributes>' +
    '<direction><direction-type><words>Presto</words></direction-type><sound tempo="180"/></direction>' +
    note('G')+'</measure>'+blank+'<measure number="3">'+note('B')+'</measure></part></score-partwise>';

function dalSegno(misplaced) {
    const marker = (type, sound) => '<direction><direction-type>'+type+'</direction-type><sound '+sound+'/></direction>';
    const segno = marker('<segno/>','segno="S"');
    const toCoda = marker('<words>To Coda</words>','tocoda="C"');
    const jump = marker('<words>D.S. al Coda</words>','dalsegno="S"');
    const coda = marker('<coda/>','coda="C"');
    const quarter = step => note(step).replace('duration>6','duration>2').replace('half</type><dot/>','quarter</type>');
    return source.slice(0,source.indexOf('<direction>')).replace('<beats>3','<beats>1') +
        quarter('C') + quarter('E').replace('<note>','<note><chord/>') + (misplaced ? segno : '') + '</measure>' +
        '<measure number="2">'+(misplaced ? '' : segno)+quarter('D')+'</measure>' +
        '<measure number="3">'+quarter('E')+(misplaced ? '' : toCoda)+'</measure>' +
        '<measure number="4">'+(misplaced ? toCoda : '')+quarter('F')+'</measure>' +
        '<measure number="5">'+quarter('G')+jump+'</measure>' +
        '<measure number="6">'+coda+quarter('A')+'</measure></part></score-partwise>';
}

async function play(page, expected, duration) {
    for (const mode of ['realtime','wait','follow']) {
        await page.locator('#btn-reset').click();
        await page.locator('#mode-'+mode).evaluate(el=>el.click());
        await page.evaluate(() => { window.steps = []; });
        await page.locator('#btn-play').click();
        await page.waitForFunction(()=>steps.length && !AppState.isPlaying,null,{timeout:15000});
        const {steps,score} = await page.evaluate(()=>({steps,score:AppState.score}));
        assert.deepEqual(steps.map(row=>row.slice(0,2)),expected,mode);
        assert.deepEqual(score,{correct:expected.flatMap(row=>row[1]).length,wrong:0},mode);
        if (mode==='realtime' && duration) assert(steps.every(row=>row[2]===duration));
        console.log(mode,steps.map(row=>row[0]),score);
    }
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror',error=>errors.push(error.message));
        await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_playCountInEnabled','false');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const ds = dalSegno(true);
        const controls = [
            source.replace(blank,'<measure number="2" implicit="yes"/>'),
            source.replace(blank,'<measure number="2" non-controlling="yes"/>'),
            source.replace(blank,'<measure number="2"><barline/></measure>'),
            source.replace(blank,blank+blank),
            source.replace(blank,'').replace('</part>',blank+'</part>'),
            source.replace(blank,'').replace('<measure number="1">',blank+'<measure number="1">'),
            source.replace('<beats>3','<beats>3+2'),
            source.replace('<time>','<time number="1">'),
            source.replace('<time>','<staves>2</staves><time>'),
            source.replace('</part>', '</part><part id="P2">'+blank+'</part>'),
            source.replace('<divisions>2</divisions>', ''),
            source.replace('<measure number="3">','<measure number="3"><attributes><time/></attributes>'),
            source.replace('<duration>6','<duration>5'),
            dalSegno(false),
            ds.replace('<sound segno','<offset>0</offset><sound segno'),
            ds.replace('<sound tocoda="C"','<sound tocoda="X"'),
            ds.replace('dalsegno="S"','dalsegno="X"'),
            ds.replace('dalsegno="S"','dalsegno="S" time-only="2"'),
            ds.replace('D.S. al Coda','D.S. al Fine'),
            ds.replace('<duration>2','<duration>1'),
            ds.replace('<chord/>',''),
            ds.replace('<measure number="2">','<measure number="2" implicit="yes">'),
            ds.replace('<direction>','<direction/><direction>'),
            ds.replace('<direction>','<barline><repeat direction="forward"/></barline><direction>'),
            ds.replace('<direction>','<backup><duration>2</duration></backup><direction>'),
            ds.replace('<part id="P1">','<part id="P2"/><part id="P1">')
        ];
        const changes = await page.evaluate(list => list.map(xml=>preserveMeasureBoundaries(xml)!==xml),controls);
        assert(!changes.some(Boolean),JSON.stringify(changes));
        for (const xml of [source, source.replace(blank,'<measure number="2"/>')]) {
            const result = await page.evaluate(async xml => {
                await loadScoreIntoApp(xml,{fileName:'blank.musicxml',notifyOnError:false});
                const middle = osmd.Sheet.SourceMeasures[1].VerticalSourceStaffEntryContainers[0];
                const rest = middle.StaffEntries[0].VoiceEntries[0].Notes[0];
                const adjusted = preserveMeasureBoundaries(xml);
                return {
                    original: AppState.currentScoreData === xml && AppState.currentScoreOriginalData === xml,
                    identity: HandAssignment.scoreIdentity() === await HandAssignment.sourceIdentity({rawData:xml,fileType:'musicxml'}),
                    once: preserveMeasureBoundaries(adjusted) === adjusted,
                    rest:[rest.isRest(),rest.PrintObject,rest.Length.RealValue],
                    starts:osmd.Sheet.SourceMeasures.map(m=>m.AbsoluteTimestamp.RealValue)
                };
            },xml);
            assert.deepEqual(result,{original:true,identity:true,once:true,rest:[true,false,.75],starts:[0,.75,1.5]});
        }
        await page.evaluate(() => {
            const loop = playbackLoop;
            playbackLoop = (...args) => {
                const running = AppState.isPlaying && !osmd.cursor.Iterator.EndReached;
                const output = loop(...args);
                if (running) {
                    const ctx = AppState.currentExpectedContext;
                    const pitches = AppState.expectedNotes.map(n=>n.midi).sort((a,b)=>a-b);
                    window.steps.push([ctx.measureIndex+1,pitches,Math.round(ctx.inputEnd-ctx.inputStart)]);
                    for (const pitch of pitches) setTimeout(() => {
                        triggerVirtualKey(pitch,true,'midi');
                        triggerVirtualKey(pitch,false,'midi');
                    },30);
                }
                return output;
            };
        });
        await play(page,[[1,[67]],[2,[]],[3,[71]]],1000);
        const dsResult = await page.evaluate(async xml => {
            await loadScoreIntoApp(xml,{fileName:'boundaries.musicxml',notifyOnError:false});
            const adjusted = preserveMeasureBoundaries(xml);
            const doc = new DOMParser().parseFromString(adjusted,'application/xml');
            return {
                original: AppState.currentScoreData === xml && AppState.currentScoreOriginalData === xml,
                identity: HandAssignment.scoreIdentity() === await HandAssignment.sourceIdentity({rawData:xml,fileType:'musicxml'}),
                once: preserveMeasureBoundaries(adjusted) === adjusted,
                markers: Array.from(doc.querySelectorAll('sound'), s=>s.closest('measure').getAttribute('number'))
            };
        },ds);
        assert.deepEqual(dsResult,{original:true,identity:true,once:true,markers:['2','3','5','6']});
        await play(page,[[1,[60,64]],[2,[62]],[3,[64]],[4,[65]],[5,[67]],[2,[62]],[3,[64]],[6,[69]]]);
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
