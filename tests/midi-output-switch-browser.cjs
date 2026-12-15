// Use two simulated Web MIDI destinations and the real score and transport controls.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1440, height:900}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            window.sent = [];
            const outputs = new Map(['piano','other'].map(id => [id, {
                id, name:id, state:'connected', send:bytes => sent.push([id, ...bytes])
            }]));
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:async () => ({inputs:new Map(), outputs})});
            localStorage.setItem('pt_midiOutHands', 'true');
            localStorage.setItem('pt_audioHands', 'false');
            localStorage.setItem('pt_playCountInEnabled', 'false');
        });
        const el = id => page.locator('#' + id);
        const select = (id, value) => el(id).selectOption(value);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles(path.join(__dirname,'fixtures','grand-staff-repeat.musicxml'));
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);

        // The first chord is C4 + C3. Change the route while both half notes
        // are sounding. The following bar has D4 alone.
        for (const [control, value, next] of [
            ['midi-out', 'other', ['other',0x96]],
            ['midi-out-channel', '6', ['piano',0x95]],
            ['midi-out', 'none', null],
            [null, null, ['piano',0x96]]
        ]) {
            for (const action of ['natural','btn-play','btn-reset']) {
                const label = (value || 'unchanged') + ' ' + action;
                await el('btn-reset').click();
                await el('btn-options').click();
                await select('midi-out','piano');
                await select('midi-out-channel','7');
                await page.evaluate(() => { sent.length = 0; });
                await el('btn-play').click();
                await page.waitForFunction(() => sent.some(([,status]) => status === 0x96));
                if (control) {
                    await el('btn-options').click();
                    await select(control,value);
                }
                assert.deepEqual(await page.evaluate(() => sent.filter(([,s]) => s < 0xb0)), [
                    ['piano',0x96,60,100], ['piano',0x96,48,100]
                ], label + ' starts on channel 7 and retains the original duration');
                if (action === 'natural') {
                    await page.waitForFunction(() => AppState.currentExpectedContext?.measureIndex === 1);
                } else {
                    await el(action).click();
                }
                const messages = await page.evaluate(() => sent);
                const releases = messages.filter(([,s]) => (s & 0xf0) === 0x80);
                if (action === 'natural' || control) {
                    assert.deepEqual(releases, [['piano',0x86,60,0], ['piano',0x86,48,0]], label);
                }
                if (action === 'natural') {
                    const attacks = messages.filter(([,s,k]) => (s & 0xf0) === 0x90 && k === 62);
                    assert.deepEqual(attacks, next ? [[...next,62,100]] : [], label + ' next attack');
                } else if (next) {
                    const status = next[1] + 0x20;
                    assert.deepEqual(messages.slice(-3), [64,123,120].map(cc => [next[0],status,cc,0]), label);
                }
            }
        }
        assert.deepEqual(errors, []);
        console.log('MIDI score notes released on their original ports and channels across natural ends, Pause and Reset.');
    } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
