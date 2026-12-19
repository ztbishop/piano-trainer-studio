// Exercise real OSMD note objects and the practice loop in an isolated browser.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function note(step, options = {}) {
    const { hidden, chord, none, cue } = options;
    return '<note' + (hidden ? ' print-object="no"' : '') + '>' +
        (cue ? '<cue/>' : '') + (chord ? '<chord/>' : '') +
        '<pitch><step>' + step + '</step><octave>4</octave></pitch><duration>1</duration>' +
        '<voice>1</voice><type>quarter</type>' + (none ? '<notehead>none</notehead>' : '') + '</note>';
}

const xml = '<?xml version="1.0"?><score-partwise version="4.0">' +
    '<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>' +
    '<part id="P1"><measure number="1"><attributes><divisions>1</divisions>' +
    '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' +
    '<direction><direction-type><words>Presto</words></direction-type><sound tempo="180"/></direction>' +
    note('C') + note('E',{chord:true,hidden:true}) + note('G',{chord:true}) +
    note('D',{hidden:true}) + note('E',{none:true}) + note('F',{cue:true}) +
    '</measure><measure number="2">' + note('E') + '<note><rest/><duration>3</duration><type>half</type><dot/></note>' +
    '</measure></part></score-partwise>';

const optional = xml.slice(0,xml.indexOf('<note>')) +
    note('C') + note('E',{chord:true,hidden:true}) + note('D',{hidden:true}) +
    note('B',{none:true}) + note('F',{hidden:true}).replace('<pitch>', '<grace/><pitch>')
        .replace('<duration>1</duration>', '').replace('quarter','eighth') +
    note('G') + note('A',{chord:true,hidden:true}) +
    '</measure><measure number="2">' + note('D') + note('D',{chord:true,hidden:true}) +
    note('A') + note('F') + note('C') +
    '</measure></part></score-partwise>';

// Voice 2 is encoded first. Its C continues the C in voice 8, its E is new,
// and the third beat is an ordinary reattack on C.
const voice = (step, id, tie='', chord=false) => note(step,{chord})
    .replace('<voice>1', (tie ? '<tie type="'+tie+'"/>' : '')+'<voice>'+id)
    .replace('</note>', (tie ? '<notations><tied type="'+tie+'"/></notations>' : '')+'</note>');
const rest = id => '<note><rest/><duration>1</duration><voice>'+id+'</voice><type>quarter</type></note>';
const tied = xml.slice(0,xml.indexOf('<note>')) + rest(2) + voice('C',2,'stop') +
    voice('E',2,'',true) + voice('C',2) + rest(2) + '<backup><duration>4</duration></backup>' +
    voice('C',8,'start') + rest(8).repeat(3) + '</measure></part></score-partwise>';

(async () => {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_playCountInEnabled','false');
            localStorage.setItem('pt_savedMidiIn','bench');
            const port = {id:'bench',name:'Test piano',state:'connected',type:'input'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
                inputs:new Map([['bench',port]]),outputs:new Map()
            })});
            window.strike = midi => {
                for (const status of [144,128]) port.onmidimessage({
                    data:Uint8Array.of(status,midi,90),timeStamp:performance.now()
                });
            };
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.locator('#file-input').setInputFiles({
            name:'hidden.musicxml', mimeType:'application/xml', buffer:Buffer.from(xml)
        });
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        const written = await page.evaluate(async () => {
            const {writtenAttacks, printedColumnKind} = await import('./js/pdf-written-beats.js');
            const measure = osmd.Sheet.SourceMeasures[0];
            const columns = measure.VerticalSourceStaffEntryContainers;
            return {
                preview: columns.map(column => collectRenderablePreviewNotesFromEntries(
                    column.StaffEntries[0].VoiceEntries, 1).map(n=>n.midi)),
                printed: writtenAttacks(1).attacks.map(a=>a.notes.length),
                guides: columns.map(c=>printedColumnKind(measure,c.Timestamp.RealValue))
            };
        });
        assert.deepEqual(written, {preview:[[60,67],[],[],[]],printed:[2],
            guides:['attack','hidden','hidden','hidden']});
        const play = page.locator('#btn-play');
        const input = midi => page.evaluate(midi => {
            triggerVirtualKey(midi,true,'midi');
            triggerVirtualKey(midi,false,'midi');
        },midi);
        for (const mode of ['wait','follow','realtime']) {
            await page.locator('#btn-reset').click();
            await page.locator('#mode-'+mode).evaluate(el => el.click());
            await play.click();
            await page.waitForFunction(() => AppState.isPlaying && !AppState.countInActive && AppState.expectedNotes.length);
            if (mode !== 'realtime') {
                assert.deepEqual(await page.evaluate(()=>AppState.expectedNotes.map(n=>n.midi)),[60,67]);
                await input(60);
                assert.deepEqual(await page.evaluate(()=>AppState.expectedNotes.filter(n=>!n.hit).map(n=>n.midi)),[67]);
                await input(67);
                await page.waitForFunction(() => AppState.expectedNotes.some(n=>n.mIdx===1),null,{timeout:5000});
                assert.deepEqual(await page.evaluate(()=>AppState.expectedNotes.map(n=>n.midi)),[64]);
                await input(64);
            }
            await page.waitForFunction(()=>!AppState.isPlaying,null,{timeout:6000});
            const result = await page.evaluate(()=>[AppState.score.correct,AppState.score.wrong]);
            assert.deepEqual(result,mode==='realtime' ? [0,3] : [3,0],mode);
            console.log(mode, result);
        }
        await page.locator('#file-input').setInputFiles({
            name:'optional.musicxml',mimeType:'application/xml',buffer:Buffer.from(optional)
        });
        await page.waitForFunction(()=>AppState.currentScoreFileName==='optional.musicxml' && !activeScoreLoads);
        for (const mode of ['wait','follow','realtime']) {
            await page.locator('#btn-reset').click();
            await page.locator('#mode-'+mode).evaluate(el=>el.click());
            await play.click();
            const result = await page.evaluate(async () => {
                const seen = new Set(), steps = [];
                const start = performance.now();
                while (performance.now()-start < 6000) {
                    const ctx = AppState.currentExpectedContext;
                    if (AppState.isPlaying && !AppState.countInActive && ctx && !seen.has(ctx)) {
                        seen.add(ctx);
                        const beat = Math.round(ctx.timestamp*4);
                        const hits = [[64,60],[62],[71],[65,69,67],[62],[66,69],[65],[60]][beat];
                        if (beat===3 && AppState.mode==='wait') strike(62); // two automatic 10 ms steps
                        if (beat===4 && AppState.mode==='wait') strike(69); // previous chord's hidden A
                        for (const pitch of hits) strike(pitch);
                        steps.push([beat,AppState.score.correct,AppState.score.wrong,
                            AppState.correctFeedbackHistory.length,AppState.earlyGraceReservations.size]);
                    }
                    if (seen.size && !AppState.isPlaying) break;
                    await new Promise(resolve=>setTimeout(resolve,2));
                }
                return {steps,playing:AppState.isPlaying,score:AppState.score};
            });
            assert(!result.playing,mode);
            assert.deepEqual(result.steps.map(row=>row.slice(0,3)),[
                [0,1,0],[1,1,0],[2,1,0],[3,2,0],[4,3,0],[5,4,1],[6,5,1],[7,6,1]
            ],mode + ' hidden attacks, hidden grace, required reattack and unrelated wrong pitch');
            // The green feedback history is cleared at each step.
            assert(result.steps.every(([beat,,,marks,held])=>marks===Number(beat!==1 && beat!==2) && !held),mode);
            assert.deepEqual(result.score,{correct:6,wrong:1});
            console.log('Optional MIDI and wrong control',mode,result.score);
        }
        await page.locator('#file-input').setInputFiles({
            name:'voices.musicxml',mimeType:'application/xml',buffer:Buffer.from(tied)
        });
        await page.waitForFunction(()=>AppState.currentScoreFileName==='voices.musicxml' && !activeScoreLoads);
        const groups = await page.evaluate(async () => {
            const {writtenAttacks} = await import('./js/pdf-written-beats.js');
            const columns = osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers;
            const first = columns[0].StaffEntries[0].VoiceEntries.flatMap(e=>e.Notes).find(n=>!n.isRest());
            return [getCombinedTieLength(first),writtenAttacks(1).attacks.map(a=>a.notes.length)];
        });
        assert.deepEqual(groups,[.5,[1,1,1]]);
        // Keep native score objects unchanged, including when the source is
        // ambiguous or the nominally adjacent bar has a repeat boundary.
        const guards = await page.evaluate(source => {
            function check({duplicate, repeat, omitted, conflict, gap}={}) {
                const staff = {};
                const makeNote = id => ({ParentVoiceEntry:{ParentVoice:{VoiceId:id}},
                    isRest:()=>false, Length:{RealValue:.25}, halfTone:48});
                const a = makeNote(8), b = makeNote(2);
                const bar = (time, notes) => ({AbsoluteTimestamp:{RealValue:time},
                    VerticalSourceStaffEntryContainers:[{Timestamp:{RealValue:0},
                        StaffEntries:[{VoiceEntries:[{Notes:notes}]}]}]});
                const sheet = {Instruments:[{IdString:'P1',Staves:[staff]}],Staves:[staff],
                    SourceMeasures:[bar(0,[a]),bar(gap ? .5 : .25,duplicate ? [b,makeNote(3)] : [b])]};
                let text = source;
                if (repeat) text = text.replace('</measure>','<barline><repeat direction="backward"/></barline></measure>');
                if (omitted) text = text.replaceAll('type="stop"','type="other"');
                if (conflict) text = text.replace('<tied type="stop"','<tied number="2" type="stop"');
                ScoreTies.bindSource(sheet,text);
                return !a.NoteTie && !b.NoteTie && ScoreTies.get(b)?.StartNote===a;
            }
            return [check(),check({repeat:true}),check({duplicate:true}),check({omitted:true}),
                check({conflict:true}),check({gap:true})];
        },xml.slice(0,xml.indexOf('<note>')) + voice('C',8,'start') + '</measure><measure number="2">' +
            voice('C',2,'stop') + '</measure></part></score-partwise>');
        assert.deepEqual(guards,[true,false,false,false,false,false]);
        for (const mode of ['wait','follow','realtime']) {
            await page.locator('#btn-reset').click();
            await page.locator('#mode-'+mode).evaluate(el=>el.click());
            await play.click();
            await page.waitForFunction(()=>AppState.isPlaying && !AppState.countInActive && AppState.expectedNotes.length);
            if (mode!=='realtime') {
                for (const midi of [60,64,60]) {
                    await page.waitForFunction(m=>AppState.expectedNotes.some(n=>n.midi===m && !n.hit),midi,{timeout:5000});
                    assert.deepEqual(await page.evaluate(()=>AppState.expectedNotes.map(n=>n.midi)),[midi]);
                    await input(midi);
                }
            }
            await page.waitForFunction(()=>!AppState.isPlaying,null,{timeout:6000});
            const result = await page.evaluate(()=>[AppState.score.correct,AppState.score.wrong]);
            assert.deepEqual(result,mode==='realtime' ? [0,3] : [3,0],mode);
            console.log('Cross-voice tie',mode,result);
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
