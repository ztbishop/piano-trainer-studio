// Run against the local launcher with no internet or MIDI hardware.
// The full Concert piano needs roughly 2.4 GiB of decoded audio memory.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const site = new URL(process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500');
assert(['localhost', '127.0.0.1', '[::1]'].includes(site.hostname), 'Use a loopback test origin.');
const folder = '/assets/audio/salamander-studio/';
const expected = new Set();
const concert = new Set();
for (let midi = 21; midi <= 108; midi += 3) {
    const root = ['C', 'Ds', 'Fs', 'A'][(midi % 12) / 3] + (Math.floor(midi / 12) - 1);
    for (let take = 1; take <= 16; take++) {
        const name = folder + root + 'v' + take + '.mp3';
        concert.add(name);
        if (take % 2) expected.add(name);
    }
}

function installMidi() {
    const input = { id: 'keys', name: 'Keys', state: 'connected' };
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => ({
        inputs: new Map([[input.id, input]]), outputs: new Map()
    }) });
    localStorage.setItem('pt_savedMidiIn', input.id);
    if (!localStorage.getItem('pt_pianoQuality')) localStorage.setItem('pt_pianoQuality', 'standard');
    window.key = (note, velocity = 0, channel = 0) => input.onmidimessage({
        data: Uint8Array.of((velocity ? 144 : 128) + channel, note, velocity), timeStamp: performance.now()
    });
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    const errors = [], served = [], unexpected = [];
    let mode = 'hold', unblock, requests = 0;
    const blocked = new Promise(resolve => { unblock = resolve; });
    async function intercept(route) {
        const url = new URL(route.request().url());
        if (url.origin !== site.origin) {
            if (/salamander|githubusercontent|\.flac|\.mp3|\.ogg/i.test(url.href)) unexpected.push(url.href);
            return route.abort();
        }
        if (/salamander-lossless|\.flac$/i.test(url.pathname)) unexpected.push(url.href);
        if (url.pathname.startsWith(folder)) {
            requests++;
            if (mode === 'hold') {
                await blocked;
                return route.abort();
            }
            if (mode === 'fail' && url.pathname.endsWith('/A0v1.mp3')) return route.fulfill({ status: 404 });
            if (mode === 'fail-upgrade' && url.pathname.endsWith('/A0v2.mp3')) return route.fulfill({ status: 404 });
            if (mode === 'ready') served.push(url.pathname);
        }
        return route.continue();
    }
    async function profile(options = {}) {
        const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, serviceWorkers: 'block', ...options });
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(installMidi);
        await page.route(/^https?:/, intercept);
        await page.goto(site.href);
        await page.evaluate(() => window.__PT_READY__);
        return page;
    }
    try {
        // A saved desktop piano must leave a way back in even if MIDI
        // monitoring normally starts preparing samples at launch.
        const recovery = await profile();
        const recoveryReset = recovery.locator('#piano-quality-reset');
        for (const playKey of [false, true]) {
            const before = requests;
            await recovery.evaluate(() => {
                localStorage.setItem('pt_pianoQuality', 'concert');
                localStorage.setItem('pt_audioInstrument', 'true');
                localStorage.setItem('pt_expressivePlaybackEnabled', 'false');
            });
            await recovery.reload();
            await recovery.evaluate(() => window.__PT_READY__);
            await recovery.locator('#btn-audio').click();
            await recovery.locator('#playback-sound > summary').click();
            assert.equal(await recovery.locator('#piano-quality').inputValue(), 'concert');
            assert(await recovery.locator('#piano-quality-apply').isHidden());
            assert(await recoveryReset.isVisible());
            assert(await recovery.evaluate(() => AppState.audioEnabled.instrument && pianoSampler.status.state === 'idle'));
            assert.equal(requests, before, 'A saved Concert piano must stay idle on the welcome screen');
            if (playKey) {
                const first = recovery.waitForRequest(r => new URL(r.url()).pathname.startsWith(folder));
                await recovery.evaluate(() => key(60, 100));
                await first;
                await recovery.waitForFunction(() => pianoSampler.voices.get('C4')?.sampler === pianoSampler.standard);
                assert(await recovery.evaluate(() => pianoSampler.status.quality === 'concert' && !!pianoSampler.request));
                await recovery.evaluate(() => key(60));
            }
            await recoveryReset.click();
            if (!playKey) assert.equal(requests, before, 'Reset must not start a desktop load');
            assert.deepEqual(await recovery.evaluate(() => [
                pianoSampler.status.state, !!pianoSampler.request, pianoSampler.active,
                localStorage.getItem('pt_pianoQuality'), localStorage.getItem('pt_audioInstrument'),
                localStorage.getItem('pt_expressivePlaybackEnabled')
            ]), ['off', false, 'standard', 'standard', 'true', 'false']);
        }
        await recovery.reload();
        await recovery.evaluate(() => window.__PT_READY__);
        assert.equal(await recovery.locator('#piano-quality').inputValue(), 'standard');
        await recovery.close();

        const beforePreview = requests;
        const page = await profile();
        const select = page.locator('#piano-quality'), action = page.locator('#piano-quality-action');
        const apply = page.locator('#piano-quality-apply'), reset = page.locator('#piano-quality-reset');
        const saved = () => page.evaluate(() => localStorage.getItem('pt_pianoQuality'));
        async function preview(quality, current) {
            const before = requests;
            await select.selectOption(quality);
            assert(await apply.isVisible() && await apply.isEnabled());
            assert(await reset.isVisible());
            assert.deepEqual(await page.evaluate(() => [
                AppState.pianoQuality, pianoSampler.active, !!pianoSampler.request
            ]), [current, current, false]);
            assert.equal(await saved(), current);
            assert.equal(requests, before, 'Previewing ' + quality + ' must not request samples');
        }
        async function state(expectedState) {
            await page.waitForFunction(s => [s, 'error'].includes(pianoSampler.status.state), expectedState, { timeout: 120000 });
            const status = await page.evaluate(() => pianoSampler.status);
            assert.equal(status.state, expectedState, JSON.stringify(status));
            return status;
        }
        await page.locator('#btn-audio').click();
        await page.locator('#playback-sound > summary').click();
        assert.equal(await select.inputValue(), 'standard');
        assert(await apply.isHidden());
        assert.deepEqual(await select.locator('option').evaluateAll(options => options.map(o => o.value)),
            ['standard', 'enhanced', 'studio', 'concert']);
        assert.match(await select.locator('option[value="studio"]').innerText(), /Studio.*8 layers/);
        assert.match(await select.locator('option[value="concert"]').innerText(), /Concert.*16 layers/);
        await page.evaluate(() => ensureLiveAudioReady());
        await preview('studio', 'standard');
        assert.match(await page.locator('#piano-quality-size').innerText(), /1\.2\s*Gi?B.*RAM/i);
        assert.equal(await page.locator('#piano-quality-warning').innerText(), 'High memory');
        assert.doesNotMatch(await page.locator('#playback-sound').innerText(), /download|storage|lossless/i);
        assert.equal(await page.locator('#remove-piano-download').count(), 0);
        await select.selectOption('standard');
        assert(await apply.isHidden());
        assert.equal(requests, beforePreview, 'Dismissing a preview must not start a load');
        await preview('studio', 'standard');
        const first = page.waitForRequest(r => new URL(r.url()).pathname.startsWith(folder));
        await apply.click();
        await first;
        assert.equal((await state('loading')).total, 240);
        assert.equal(await saved(), 'standard');
        assert(await action.isHidden());
        await reset.click();
        unblock();
        await state('off');
        assert.equal(await select.inputValue(), 'standard');
        assert.equal(await saved(), 'standard');
        assert(await page.evaluate(() => !pianoSampler.request && pianoSampler.active === 'standard'));

        mode = 'fail';
        await preview('studio', 'standard');
        await apply.click();
        await state('error');
        assert.equal(await saved(), 'standard');
        assert.equal(await page.evaluate(() => pianoSampler.active), 'standard');
        assert.match(await action.innerText(), /retry/i);
        mode = 'ready';
        await action.click();
        assert.equal((await state('ready')).loaded, 240);
        assert.equal(await saved(), 'studio');
        assert(await apply.isHidden());
        assert(await action.isHidden());
        assert.equal(served.length, 240);
        assert.deepEqual(new Set(served), expected);
        const stats = await page.evaluate(() => {
            const buffers = pianoSampler.layers.flatMap(layer => Array.from({ length: 30 },
                (_, i) => layer._buffers.get(21 + 3 * i).get()));
            return {
                active: pianoSampler.active, count: buffers.length,
                stereo: buffers.every(b => b.sampleRate === 48000 && b.numberOfChannels === 2),
                bytes: buffers.reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0),
                distinct: new Set(pianoSampler.layers.map(layer => layer._buffers.get(60).get().getChannelData(0)[960])).size
            };
        });
        assert.equal(stats.active, 'studio');
        assert(stats.stereo && stats.count === 240 && stats.distinct === 8);
        assert(Math.abs(stats.bytes / 2**20 - 1202) < 5, JSON.stringify(stats));

        // Check a quiet strike on the real bus, all layer splits with boost,
        // and the last owner releasing a pitch played on multiple channels.
        await page.evaluate(() => {
            window.meter = new Tone.Waveform(512);
            masterPianoVolume.connect(meter);
            playLocalPianoNote(60, 28, 700);
        });
        await page.waitForFunction(() => meter.getValue().some(value => Math.abs(value) > .001), null, {timeout: 3000});
        const played = await page.evaluate(() => {
            masterPianoVolume.disconnect(meter);
            meter.dispose();
            pianoSampler.releaseAll();
            AppState.audioEnabled.instrument = true;
            AppState.midiInBoost = 150;
            const layer = name => pianoSampler.layers.indexOf(pianoSampler.voices.get(name)?.sampler);
            const hits = [1, 30, 31, 40, 41, 48, 49, 60, 61, 76, 77, 92, 93, 108, 109, 127].map(v => {
                key(60, v);
                const index = layer('C4');
                key(60);
                return index;
            });
            key(60, 28); key(64, 72); key(67, 116);
            const chord = ['C4', 'E4', 'G4'].map(layer);
            key(60, 127, 1); key(60);
            const held = layer('C4');
            key(60, 0, 1); key(64); key(67);
            return { hits, chord, held, left: pianoSampler.voices.size };
        });
        assert.deepEqual(played, { hits: [0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7], chord: [0,4,7], held: 7, left: 0 });

        for (const modeName of ['follow', 'wait', 'realtime']) {
            await page.locator('#mode-' + modeName).evaluate(control => control.click());
            assert(await page.evaluate(() => {
                pressVirtualPointer(8, 60);
                const voice = pianoSampler.voices.get('C4');
                releaseVirtualPointer(8);
                return voice?.sampler === pianoSampler.layers[6] && !pianoSampler.voices.size;
            }));
        }
        assert.equal(served.length, 240, 'Switching modes reuses Studio');

        // A failed Concert upgrade may dispose its new samplers only. The
        // eight borrowed Studio samplers must still play and handle note-offs.
        if (!await select.isVisible()) await page.locator('#btn-audio').click();
        await page.evaluate(() => {
            window.originalStudio = pianoSampler.layers.slice();
            key(60, 20);
        });
        mode = 'fail-upgrade';
        await preview('concert', 'studio');
        assert.equal(await page.locator('#piano-quality-warning').innerText(), 'WARNING');
        assert.match(await page.locator('#piano-quality-size').innerText(), /2\.4 GiB RAM/);
        await apply.click();
        await state('error');
        assert.equal(await saved(), 'studio');
        assert.match(await page.locator('#piano-quality-status').innerText(), /Concert.*Studio/);
        assert(await page.evaluate(() => pianoSampler.active === 'studio' &&
            originalStudio.every((layer, i) => !layer.disposed && layer === pianoSampler.layers[i])));
        mode = 'ready';
        await action.click();
        assert.equal((await state('ready')).loaded, 480);
        assert.equal(await saved(), 'concert');
        assert(await apply.isHidden());
        assert.equal(served.length, 480, 'Only the missing half should load on upgrade');
        assert.deepEqual(new Set(served), concert);
        const full = await page.evaluate(() => {
            const layers = pianoSampler.layers;
            const buffers = layers.flatMap(layer => Array.from({ length: 30 },
                (_, i) => layer._buffers.get(21 + i * 3).get()));
            const same = originalStudio.every((layer, i) => layer === layers[i * 2] && !layer.disposed);
            const held = pianoSampler.voices.get('C4')?.sampler === layers[0];
            key(60);
            const splits = [1, 27, 35, 37, 44, 47, 51, 57, 65, 73, 81, 89, 97, 105, 113, 121, 128];
            const hits = [];
            for (let i = 0; i < 16; i++) {
                for (const v of [splits[i], splits[i + 1] - 1]) {
                    key(60, v);
                    hits.push(layers.indexOf(pianoSampler.voices.get('C4')?.sampler));
                    key(60);
                }
            }
            key(60, 20); key(64, 127);
            window.evenHeld = layers[15];
            return {
                same, held, hits, stereo: buffers.every(b => b.sampleRate === 48000 && b.numberOfChannels === 2),
                bytes: buffers.reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0),
                distinct: new Set(layers.map(layer => layer._buffers.get(60).get().getChannelData(0)[960])).size
            };
        });
        assert(full.same && full.held && full.stereo && full.distinct === 16);
        assert(Math.abs(full.bytes / 2**20 - 2415) < 5, JSON.stringify(full));
        assert.deepEqual(full.hits, Array.from({ length: 32 }, (_, i) => i >> 1));
        const concertBackup = await page.evaluate(() => buildSettingsBackupPayload());
        assert.equal(concertBackup.settings.pt_pianoQuality, 'concert');
        await preview('studio', 'concert');
        await apply.click();
        assert.equal((await state('ready')).loaded, 240);
        assert.equal(await saved(), 'studio');
        assert.equal(served.length, 480, 'Returning to Studio must not reload any samples');
        assert(await page.evaluate(() => {
            const shared = originalStudio.every((layer, i) => layer === pianoSampler.layers[i] && !layer.disposed);
            const retired = pianoSampler.retired.has(evenHeld) && !pianoSampler.retired.has(originalStudio[0]);
            key(60); key(64);
            return shared && retired && !pianoSampler.voices.size && !pianoSampler.retired.size;
        }));
        await page.waitForFunction(() => evenHeld.disposed && originalStudio.every(layer => !layer.disposed));
        assert.equal(await page.locator('#piano-quality-warning').innerText(), 'High memory');
        await select.evaluate(control => {
            pressVirtualPointer(8, 60);
            control.value = 'standard';
            control.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await state('off');
        assert.equal(await saved(), 'standard');
        assert(await page.evaluate(() => {
            const held = pianoSampler.retired.has(pianoSampler.voices.get('C4')?.sampler);
            releaseVirtualPointer(8);
            return held && !pianoSampler.voices.size && !pianoSampler.retired.size;
        }));

        // Restore the former desktop preference without contacting the old host.
        await page.evaluate(() => localStorage.setItem('pt_pianoQuality', 'lossless'));
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.equal(await select.inputValue(), 'studio');
        assert.equal(served.length, 480);
        await page.locator('#welcome-demo').click();
        await page.getByText('Expressive Playback Demo', { exact: true }).first().click();
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        assert.equal((await state('ready')).loaded, 240);
        assert.equal(served.length, 720);
        const backup = await page.evaluate(() => buildSettingsBackupPayload());
        assert.equal(backup.settings.pt_pianoQuality, 'studio');
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.isPlaying && pianoSampler.voices.size > 0);
        await page.locator('#btn-audio').click();
        await page.locator('#playback-sound > summary').click();
        assert(await apply.isHidden());
        await reset.click();
        await state('off');
        assert(await page.evaluate(() => !AppState.isPlaying && !pianoSampler.voices.size && !pianoSampler.layeredReady));
        assert.equal(await saved(), 'standard', 'Reset must replace the saved desktop preference');
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.isPlaying &&
            Array.from(pianoSampler.voices.values()).some(voice => voice.sampler === pianoSampler.standard));
        assert.equal(served.length, 720, 'Resuming on Standard should not load Studio');
        await page.close();

        served.length = 0;
        const tablet = await profile({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15' });
        for (const saved of [backup, concertBackup]) {
            await tablet.evaluate(payload => importSettingsBackupPayload(payload), saved);
            await tablet.reload();
            await tablet.evaluate(() => window.__PT_READY__);
            assert.deepEqual(await tablet.evaluate(() => [
                AppState.pianoQuality, document.getElementById('piano-quality').value,
                Array.from(document.querySelectorAll('#piano-quality option'), option => option.value),
                localStorage.getItem('pt_pianoQuality')
            ]), ['enhanced', 'enhanced', ['standard', 'enhanced'], saved.settings.pt_pianoQuality]);
        }
        await tablet.evaluate(() => ensureLiveAudioReady());
        await tablet.waitForFunction(() => pianoSampler.active === 'enhanced', null, {timeout: 120000});
        const subset = [...expected].filter(name => /v(3|7|11|15)\.mp3$/.test(name));
        assert.deepEqual(new Set(served), new Set(subset), 'Tablet import uses only the four shared takes');
        assert.deepEqual(unexpected, []);
        assert.deepEqual(errors, []);
        console.log('Studio and Concert passed with 480 local 48 kHz stereo recordings (' + stats.bytes +
            ' and ' + full.bytes + ' decoded bytes), Apply, reset, retry, layer reuse, held notes and simulated iPad import.');
    } finally {
        unblock();
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
