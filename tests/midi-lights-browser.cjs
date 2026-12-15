// Simulate a MIDI light bar independently of the instrument and WLED transports.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:900}});
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            window.messages = [];
            window.ports = {inputs:new Map(),outputs:new Map()};
            window.connect = (id, name = id) => ports.outputs.set(id, {
                id, name, state:'connected', send:bytes => messages.push([name,...bytes])
            });
            connect('strip');
            connect('other');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ports});
            Object.assign(localStorage, {pt_ledOutputMode:'midi', pt_savedMidiLights:'strip',
                pt_savedMidiLightsChannel:'3', pt_playCountInEnabled:'false', pt_firstRunIntroSeen:'true'});
        });
        const select = (id, value) => page.selectOption('#' + id, value);
        const take = () => page.evaluate(() => messages.splice(0));
        const notes = [48,52,55,60,64,67];
        const chord = (name, ch, velocity) =>
            notes.map(n => [name, (velocity ? 0x90 : 0x80) + ch - 1, n, velocity]);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.click('#welcome-demo');
        await page.getByText('C Major Chords', {exact:true}).first().click();
        await page.waitForFunction(() => !activeScoreLoads && hasPlayableScore && HandAssignment.ready());
        await page.click('#btn-practice');
        await page.check('#mode-wait');
        await page.click('#btn-practice');
        await take();
        await page.click('#btn-play');
        await page.waitForFunction(() => AppState.expectedNotes.length === 6);
        assert.deepEqual(await take(), chord('strip',3,100));
        await page.click('#btn-options');
        if (!await page.locator('#led-output-mode').isVisible()) await page.click('#settings-led > summary');

        await select('midi-lights-channel','8');
        assert.deepEqual(await take(), [...chord('strip',3,0), ...chord('strip',8,100)]);
        await select('midi-lights','other');
        assert.deepEqual(await take(), [...chord('strip',8,0), ...chord('other',8,100)]);
        await page.check('#check-midi-led-low-velocity');
        assert.deepEqual(await take(), [...chord('other',8,0), ...chord('other',8,1)]);
        await select('midi-lights','none');
        assert.deepEqual(await take(), chord('other',8,0));
        await select('midi-lights','strip');
        assert.deepEqual(await take(), chord('strip',8,1));
        for (const mode of ['none','wled']) {
            await select('led-output-mode',mode);
            assert.deepEqual(await take(), chord('strip',8,0));
            await select('led-output-mode','midi');
            assert.deepEqual(await take(), chord('strip',8,1));
        }
        await page.evaluate(() => {
            ports.outputs.get('strip').state = 'disconnected';
            ports.outputs.delete('strip');
            ports.onstatechange();
            connect('strip','replacement');
            ports.onstatechange();
            ports.onstatechange();
        });
        assert.deepEqual(await take(), chord('replacement',8,1), 'Repaint once on the new port');
        await page.keyboard.press('Escape');
        await page.click('#btn-play');
        assert.deepEqual(await take(), chord('replacement',8,0), 'Pause');

        // Switch inside the 55 ms test note with a synchronous change event.
        await page.evaluate(() => {
            document.getElementById('btn-test-midi-led').click();
            const channel = document.getElementById('midi-lights-channel');
            channel.value = '4';
            channel.dispatchEvent(new Event('change', {bubbles:true}));
        });
        await page.waitForTimeout(140);
        assert.deepEqual(await take(), [
            ['replacement',0x97,21,1], ['replacement',0x87,21,0], ['replacement',0xb7,123,0]
        ], 'Stop sweep on its original channel without clearing the new channel');
        assert.deepEqual(errors, []);
        console.log('MIDI lights passed chord, channel, port, velocity, mode, reconnect, Pause and sweep cleanup checks.');
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
