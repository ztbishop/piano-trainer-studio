// Standalone Wait click in a disposable Chrome profile. Measure channel 10
// sends while a simulated MIDI player moves unevenly through a written repeat.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const study = fs.readFileSync(path.join(__dirname,'fixtures/osmd-tempo-steps.musicxml'),'utf8')
    .replace('</attributes>','</attributes><barline location="left"><repeat direction="forward"/></barline>')
    .replace(/<\/measure>\s*<measure number="3">/,
        '<barline location="right"><repeat direction="backward"/></barline></measure><measure number="3">');

function devices() {
    localStorage.setItem('pt_firstRunIntroSeen','true');
    localStorage.setItem('pt_pianoQuality','standard');
    localStorage.setItem('pt_trainerMode','wait');
    localStorage.setItem('pt_playCountInEnabled','false');
    localStorage.setItem('pt_resumeCountInEnabled','false');
    localStorage.setItem('pt_savedMidiIn','keys');
    localStorage.setItem('pt_savedMidiOut','out');
    window.keys = {id:'keys',type:'input',name:'Test piano',state:'connected'};
    window.clicks = [];
    const out = {id:'out',type:'output',name:'Recorder',state:'connected',send(data) {
        if (data[0] === 0x99 && data[2]) clicks.push({pitch:data[1],ms:performance.now()});
    }};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map([['keys',keys]]),outputs:new Map([['out',out]])
    })});
}

function check(clicks, bpm, label) {
    const gaps = [];
    for (const [i,beat] of clicks.entries()) {
        assert.equal(beat.pitch,i % 2 ? 76 : 75,label + ' accent ' + i);
        if (!i) continue;
        const ms = beat.ms - clicks[i-1].ms;
        assert(Math.abs(ms - 60000 / bpm) < 85,label + ' click ' + i + ' followed after ' + ms + ' ms');
        gaps.push(Math.round(ms));
    }
    console.log(label,bpm,'BPM, measured gaps in ms',gaps);
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.setDefaultTimeout(10000);
        page.on('pageerror',e => errors.push(e.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(devices);
        const el = id => page.locator('#' + id);
        const displays = [];
        let setBpm = 120;
        const target = async (pitch,bpm) => {
            await page.waitForFunction(p => AppState.isPlaying && AppState.expectedNotes.some(n => n.midi === p),pitch);
            assert.equal(await page.evaluate(() => AppState.baseBpm),bpm,'score tempo at MIDI ' + pitch);
            displays.push({pitch,setBpm,field:Number(await el('val-bpm').inputValue()),
                summary:await el('session-summary').textContent()});
        };
        const hit = pitch => page.evaluate(p => {
            for (const status of [0x91,0x81]) {
                keys.onmidimessage({data:Uint8Array.of(status,p,90),timeStamp:performance.now()});
            }
        },pitch);
        const beats = n => page.waitForFunction(count => clicks.length >= count,n);
        const silence = async () => {
            const prior = await page.evaluate(() => clicks.length);
            await page.waitForTimeout(800);
            assert.equal(await page.evaluate(() => clicks.length),prior,'a pending click escaped');
            await page.evaluate(() => { clicks.length = 0; });
        };
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles({name:'wait.musicxml',mimeType:'application/xml',buffer:Buffer.from(study)});
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads && typeof keys.onmidimessage === 'function');
        await el('btn-tempo').click();
        await el('check-metronome').check();
        await page.locator('#metronome-options > summary').click();
        await el('check-metronome-midiout').check();
        await el('val-speed').fill('75');
        await el('val-speed').press('Tab');
        await el('btn-play').click();

        // Start at 160 × 75% = 120. Play two fast notes and a wrong key,
        // then wait at the slow eighth for several ticks before playing on.
        await target(60,160);
        await beats(1);
        await hit(60);
        await target(64,160);
        await hit(64);
        await target(65,80.5);
        await hit(73);
        await beats(4);
        await target(65,80.5);
        await hit(65);
        await target(69,80.5);
        await hit(69);
        await target(67,180);
        await beats(7);
        check(await page.evaluate(() => clicks),setBpm,'Fast input, wrong key, silence and tempo changes');

        // The user changes the pulse. The repeat returns to 160 BPM.
        await el('btn-tempo').click();
        await el('val-bpm').evaluate(input => input.addEventListener('change',() => { clicks.length = 0; },{once:true}));
        setBpm = 97;
        await el('val-bpm').fill(String(setBpm));
        await el('val-bpm').press('Tab');
        await beats(2);
        await hit(67);
        await target(60,160);
        await beats(5);
        check(await page.evaluate(() => clicks),setBpm,'Manual BPM and backward repeat');
        await el('check-metronome').uncheck();
        await hit(60);
        await target(64,160);
        await hit(64);
        await target(65,80.5);
        await silence();
        await el('check-metronome').check();
        await beats(3);
        check(await page.evaluate(() => clicks),setBpm,'Re-enabled on slow eighth');
        await el('btn-play').click();
        await silence();
        await el('btn-play').click();
        await target(69,80.5);
        await beats(3);
        await el('btn-play').click();
        check(await page.evaluate(() => clicks),setBpm,'Resume');
        assert.deepEqual(await page.evaluate(() => AppState.score),{correct:7,wrong:1});
        for (const {pitch,setBpm,field,summary} of displays) {
            assert.equal(field,setBpm,'Wait tempo at MIDI ' + pitch);
            assert(summary.endsWith(' ' + setBpm + ' BPM'),'Wait status at MIDI ' + pitch + ' was ' + summary);
        }
        // Switching away returns to score tempo. Entering Wait after editing
        // BPM must preserve the typed rate even if its percentage was rounded.
        await el('btn-practice').click();
        await el('mode-realtime').check();
        assert.equal(await el('val-bpm').inputValue(),'49'); // 80.5 × 61%
        await el('btn-reset').click();
        await el('btn-tempo').click();
        await el('val-bpm').fill('97');
        await el('val-bpm').press('Tab');
        await el('btn-practice').click();
        await el('mode-wait').check();
        assert.equal(await el('val-bpm').inputValue(),'97');
        assert(Math.abs(await page.evaluate(() => AppState.waitTempo.bpm) - 97) < 1e-8);
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1;});
