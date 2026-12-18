// Issue #11. Compare written letters, printed signs and sounding pitches independently.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const {scores} = require('../assets/Starter_Scores.json');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function setup() {
    localStorage.setItem('pt_firstRunIntroSeen','true');
    localStorage.setItem('pt_trainerMode','wait');
    localStorage.setItem('pt_playCountInEnabled','false');
    localStorage.setItem('pt_savedMidiIn','test');
    const port = {id:'test',name:'Test piano',state:'connected',type:'input'};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
        inputs:new Map([[port.id,port]]),outputs:new Map()
    })});
    window.strike = midi=>{
        for (const status of [144,128]) port.onmidimessage({
            data:Uint8Array.of(status,midi,90),timeStamp:performance.now()
        });
    };
}

// Raised seventh in A harmonic minor. Transposing it to G-sharp minor
// requires F-double-sharp even when the original signature stays on paper.
function minorLeadingTone(updateKeySignature) {
    const xml = '<score-partwise><part><measure><attributes><key><fifths>0</fifths><mode>minor</mode></key></attributes>' +
        '<note><pitch><step>G</step><alter>1</alter><octave>4</octave></pitch>' +
        '<accidental cautionary="yes">sharp</accidental></note></measure></part></score-partwise>';
    const result = TransposeEngine.transposeXml(xml, {mode:'key',targetKey:'sig-5',updateKeySignature});
    const doc = TransposeEngine.parseXml(result.xmlString);
    const fields = ['fifths','mode','step','alter','octave','accidental'];
    return [...fields.map(s=>doc.querySelector(s).textContent),doc.querySelector('accidental').getAttribute('cautionary')];
}

// VexFlow applies key signatures separately. Check the letter and accidental
// modifier on each individual head alongside the pitch the trainer receives.
function staffNotes([bar,staff]) {
    const columns = osmd.Sheet.SourceMeasures[bar-1].VerticalSourceStaffEntryContainers;
    const entries = columns.flatMap(c=>c.StaffEntries[staff-1]?.VoiceEntries || []);
    return entries.flatMap(e=>e.Notes).filter(n=>n.Pitch).map(n=>{
        const g = getGraphicalNote(n,bar-1,staff-1);
        const chord = g.vfnote[0], index = g.vfnoteIndex;
        const signs = chord.getModifiers().filter(m=>m.getCategory()==='accidentals' && m.getIndex()===index);
        return [n.halfTone+12,chord.keys[index][0],signs.map(m=>m.type).join('')];
    });
}

async function playMeasure13(page) {
    const [x,y] = await page.evaluate(()=>{
        const r = GeometryEngine.getMeasureBox(12);
        const p = new DOMPoint(r.x+r.width/2,r.y+r.height/2).matrixTransform(GeometryEngine.getSvg().getScreenCTM());
        return [p.x,p.y];
    });
    await page.mouse.click(x,y);
    assert.equal(await page.evaluate(()=>osmd.cursor.Iterator.CurrentMeasureIndex),12);
    await page.locator('#btn-play').click();
    for (const pair of [[77,41],[76,53],[65,41],[75,53]]) {
        await page.waitForFunction(()=>AppState.isPlaying && AppState.isAudioBusy &&
            AppState.expectedNotes.some(n=>!n.hit),null,{timeout:5000});
        const targets = await page.evaluate(pair=>{
            const notes = AppState.expectedNotes.map(n=>n.midi);
            pair.forEach(strike);
            return notes.sort((a,b)=>b-a);
        },pair);
        assert.deepEqual(targets,pair);
    }
    assert.deepEqual(await page.evaluate(()=>AppState.score),{correct:8,wrong:0});
    await page.locator('#btn-reset').click();
}

(async()=>{
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:1200},serviceWorkers:'block'});
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
        await page.addInitScript(setup);
        const el = id=>page.locator('#'+id);
        const notes = (bar,staff=1)=>page.evaluate(staffNotes,[bar,staff]);
        async function open(name) {
            const demo = scores.find(s=>s.fileName===name);
            await el('file-input').setInputFiles(demo ? {
                name,mimeType:demo.rawData.text ? 'application/xml' : 'application/vnd.recordare.musicxml',
                buffer:Buffer.from(demo.rawData.text || demo.rawData.bytes)
            } : path.join(__dirname,'../docs/diagnostics/fixtures',name));
            await page.waitForFunction(name=>AppState.currentScoreFileName===name && !activeScoreLoads,name);
        }
        async function apply(mode,value) {
            await el('btn-transpose').click();
            await el('transpose-mode').selectOption(mode);
            if (mode==='key') await el('transpose-target-key').selectOption('sig-'+value);
            else await el('transpose-semitones').fill(String(value));
            await el('btn-transpose-apply').click();
            await page.waitForFunction(()=>AppState.transpose.active && !activeScoreLoads);
            await el('btn-transpose').click();
            await el('transpose-popup').waitFor({state:'hidden'});
        }
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        for (const update of [true,false]) {
            assert.deepEqual(await page.evaluate(minorLeadingTone,update),
                [update ? '5' : '0','minor','F','2','4','double-sharp','yes']);
        }
        await open('bach-musette-in-d-bwv-anh-126.mxl');
        await apply('semitone',1);
        for (const bar of [13,15,18]) assert.deepEqual((await notes(bar)).at(-1),[75,'e','b'],'Musette m.'+bar);
        assert.deepEqual((await notes(13))[1],[76,'e','n']);
        await playMeasure13(page);
        await apply('key',-1); // D to F major
        assert.deepEqual((await notes(17))[1],[78,'f','#']);
        await apply('semitone',4); // D to F-sharp major
        assert.deepEqual((await notes(13))[1],[79,'f','##']);

        await open('c-major-scale.musicxml');
        // No local accidentals are needed for the ascending octave in either hand.
        for (const [fifths,tonic,letters] of [
            [7,61,'cdefgabc'], [6,66,'fgabcdef'], [-6,66,'gabcdefg'], [-7,59,'cdefgabc']
        ]) {
            await apply('key',fifths);
            for (const staff of [1,2]) {
                const base = tonic-(staff-1)*12;
                const expected = [0,2,4,5,7,9,11,12].map((offset,i)=>[base+offset,letters[i],'']);
                const ascending = [...await notes(1,staff),...await notes(2,staff)];
                assert.deepEqual(ascending,expected,'Scale in '+fifths+' fifths, staff '+staff);
            }
        }
        await open('accidentals-and-dots.musicxml');
        await apply('semitone',12);
        assert.deepEqual((await notes(2)).slice(-2),[[86,'c','##'],[81,'b','bb']]);
        await apply('semitone',1);
        // No written key. A sharp on the original A must not force a natural on B.
        assert.deepEqual((await notes(1))[1],[71,'b','']);
        assert.equal((await notes(1))[2][0],70);
        assert.deepEqual(errors,[]);
        console.log('Musette Wait grading, scale spelling on both staves and printed double accidentals passed.');
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
