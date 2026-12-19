// Use the real OSMD renderer, practice clock and MIDI handler in isolated Chrome.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function note(step, alter = 0, chord = false) {
    return '<note>' + (chord ? '<chord/>' : '') +
        '<pitch><step>' + step + '</step><alter>' + alter + '</alter><octave>4</octave></pitch>' +
        '<duration>1</duration><voice>1</voice><type>quarter</type></note>';
}

const xml = '<score-partwise version="4.0"><part-list><score-part id="P1">' +
    '<part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1">' +
    '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>' +
    '<clef><sign>G</sign><line>2</line></clef></attributes>' +
    note('D',-.5) + note('C') + note('E',.5,true) + note('G',0,true) + note('A',1.5) + note('F') +
    '</measure></part></score-partwise>';

(async () => {
    const browser = await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
    try {
        const page = await browser.newPage({serviceWorkers:'block'});
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
        await page.addInitScript(()=>{
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_playCountInEnabled','false');
            localStorage.setItem('pt_savedMidiIn','bench');
            const port = {id:'bench',name:'Test piano',state:'connected',type:'input'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
                inputs:new Map([['bench',port]]),outputs:new Map()
            })});
            window.strike = midi=>{
                for (const status of [144,128]) port.onmidimessage({
                    data:Uint8Array.of(status,midi,90),timeStamp:performance.now()
                });
            };
        });
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        await page.locator('#file-input').setInputFiles({
            name:'microtones.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)
        });
        await page.waitForFunction(()=>hasPlayableScore && !activeScoreLoads);
        const written = await page.evaluate(()=>{
            const columns = osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers;
            const entries = columns.map(c=>c.StaffEntries[0].VoiceEntries);
            return {
                heads:GeometryEngine.getSvg().querySelectorAll('path.vf-notehead').length,
                notes:entries.map(group=>group.flatMap(e=>e.Notes.map(n=>n.halfTone+12))),
                preview:entries.map(group=>collectRenderablePreviewNotesFromEntries(group,1).map(n=>n.midi))
            };
        });
        assert.deepEqual(written,{heads:6,notes:[[61.5],[60,64.5,67],[70.5],[65]],preview:[[],[60,67],[],[65]]});
        for (const mode of ['wait','follow','realtime']) {
            await page.locator('#btn-reset').click();
            await page.locator('#mode-'+mode).evaluate(el=>el.click());
            await page.locator('#btn-play').click();
            await page.waitForFunction(()=>AppState.isPlaying && AppState.expectedNotes.length,null,{timeout:5000});
            if (mode!=='realtime') {
                const chord = await page.evaluate(()=>{
                    const targets = AppState.expectedNotes.map(n=>n.midi);
                    const visuals = AppState.visualNotesToStart.map(n=>n.midi);
                    strike(64); // Neighbor of 64.5 has no credit.
                    strike(60);
                    const remaining = AppState.expectedNotes.filter(n=>!n.hit).map(n=>n.midi);
                    strike(67);
                    return {targets,visuals,remaining};
                });
                assert.deepEqual(chord,{targets:[60,67],visuals:[60,67],remaining:[67]},mode);
                await page.waitForFunction(()=>AppState.expectedNotes.some(n=>n.midi===65),null,{timeout:5000});
                await page.evaluate(()=>strike(65));
            }
            await page.waitForFunction(()=>!AppState.isPlaying,null,{timeout:6000});
            const score = await page.evaluate(()=>AppState.score);
            assert.deepEqual(score,mode==='realtime' ? {correct:0,wrong:3} : {correct:3,wrong:1},mode);
            console.log(mode,score);
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
