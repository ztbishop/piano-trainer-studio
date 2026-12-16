// Usage: node tests/lossless-piano-browser.cjs <SalamanderGrandPiano checkout>
// Uses a disposable Chrome profile and the actual recordings. No external traffic or MIDI devices.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { revision, samples } = require('../assets/audio/salamander-lossless.json');
const source = process.argv[2] || process.env.PT_SALAMANDER_SOURCE;
const site = new URL(process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500');
assert(source, 'Provide the SalamanderGrandPiano checkout as an argument or PT_SALAMANDER_SOURCE.');
assert(['localhost', '127.0.0.1', '[::1]'].includes(site.hostname), 'Use a loopback test origin.');
const base = 'https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/' + revision + '/Samples/';
const files = new Map(Object.keys(samples).map(name => {
    assert.match(name, /^(A|C|D#|F#)[0-8]v([13579]|1[135])\.flac$/);
    return [base + encodeURIComponent(name), name];
}));
assert.equal(files.size, 240);

function installMidi() {
    const input = { id: 'keys', name: 'Keys', state: 'connected' };
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => ({
        inputs: new Map([[input.id, input]]), outputs: new Map()
    }) });
    localStorage.setItem('pt_savedMidiIn', input.id);
    window.key = (note, velocity = 0, channel = 0) => input.onmidimessage({
        data: Uint8Array.of((velocity ? 144 : 128) + channel, note, velocity), timeStamp: performance.now()
    });
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    const errors = [], served = [], unexpected = [];
    let mode = 'offline', unblock;
    const blocked = new Promise(resolve => { unblock = resolve; });
    async function intercept(route) {
        const url = new URL(route.request().url());
        if (url.origin === site.origin) return route.continue();
        const name = files.get(url.href);
        if (!name || mode === 'offline') {
            if (url.hostname === 'raw.githubusercontent.com') unexpected.push(url.href);
            return route.abort();
        }
        if (mode === 'partial' && served.length >= 4) {
            await blocked;
            return route.abort();
        }
        served.push(name);
        const body = await readFile(path.join(source, 'Samples', name));
        assert.equal(createHash('sha256').update(body).digest('base64'), samples[name].sha256, name);
        return route.fulfill({ body, contentType: 'audio/flac', headers: { 'Access-Control-Allow-Origin': '*' } });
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
        const page = await profile();
        const select = page.locator('#piano-quality'), action = page.locator('#piano-quality-action');
        const openAudio = async () => {
            await page.locator('#btn-audio').click();
            await page.locator('#playback-sound > summary').click();
        };
        async function state(expected) {
            await page.waitForFunction(s => [s, 'error'].includes(pianoSampler.status.state), expected, { timeout: 240000 });
            const status = await page.evaluate(() => pianoSampler.status);
            assert.equal(status.state, expected, JSON.stringify(status));
            return status;
        }
        await openAudio();
        assert.equal(await select.inputValue(), 'standard');
        await select.selectOption('lossless');
        assert.equal((await state('available')).saved, 0);
        assert.match(await action.innerText(), /Download/i);
        assert.deepEqual(unexpected, [], 'Selecting Lossless must not fetch any recordings');

        // A low quota should stop before the first network request.
        await page.evaluate(() => {
            navigator.storage.estimate = async () => ({ quota: 1000, usage: 0 });
        });
        await action.click();
        assert.match((await state('error')).message, /storage/);
        assert.deepEqual(unexpected, []);
        await page.evaluate(() => { delete navigator.storage.estimate; });

        mode = 'partial';
        await action.click();
        await page.waitForFunction(() => pianoSampler.status.saved === 4);
        assert.match(await action.innerText(), /Cancel/i);
        await action.click();
        unblock();
        mode = 'offline';
        assert.equal((await state('available')).saved, 4);
        assert.equal(await page.evaluate(() => pianoSampler.active), 'standard');
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await openAudio();
        assert.equal((await state('available')).saved, 4);
        assert.match(await action.innerText(), /Resume/i);
        assert.deepEqual(unexpected, [], 'A partial bank must wait for explicit resume');

        mode = 'resume';
        await action.click();
        assert.equal((await state('ready')).loaded, 240);
        mode = 'offline';
        assert.equal(served.length, 240, 'Resume must skip previously saved files');
        assert.equal(new Set(served).size, 240);
        // Measure a soft first note through the actual bus in muted Chrome.
        await page.evaluate(async () => {
            await ensureLiveAudioReady();
            const meter = new Tone.Waveform(512);
            masterPianoVolume.connect(meter);
            window.heardNote = () => meter.getValue().some(value => Math.abs(value) > .001);
            playLocalPianoNote(60, 28, 700);
        });
        await page.waitForFunction(() => heardNote(), null, {timeout: 3000});
        await page.evaluate(() => pianoSampler.releaseAll());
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
        const bytes = Object.values(samples).reduce((sum, s) => sum + s.frames * 8, 0);
        assert.deepEqual(stats, { active: 'lossless', count: 240, stereo: true, bytes, distinct: 8 });
        const played = await page.evaluate(() => {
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

        // A complete cache can restore the piano with all external requests blocked.
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.equal((await state('ready')).active, 'lossless');
        await openAudio();
        assert.equal(await select.inputValue(), 'lossless');
        // Damage one cached take. Nothing else may be discarded or downloaded
        // automatically. Explicit repair should fetch just that recording.
        const damaged = await page.evaluate(async () => {
            const cache = await caches.open(LosslessPiano.cacheName);
            const first = (await cache.keys())[0];
            await cache.put(first, new Response('damaged'));
            return first.url;
        });
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await openAudio();
        assert.equal((await state('error')).saved, 239);
        assert.deepEqual(unexpected, []);
        mode = 'resume';
        await action.click();
        await state('ready');
        assert.deepEqual(served.slice(240), [files.get(damaged)]);
        mode = 'offline';
        const backup = await page.evaluate(() => {
            // Chrome reserves pointer 1 for the mouse that clicks Remove.
            pressVirtualPointer(8, 60);
            return buildSettingsBackupPayload();
        });
        await page.locator('#remove-piano-download').click();
        await state('off');
        assert.equal(await select.inputValue(), 'standard');
        await page.waitForFunction(async () => !(await caches.has(LosslessPiano.cacheName)));
        assert(await page.evaluate(() => {
            const held = pianoSampler.retired.has(pianoSampler.voices.get('C4')?.sampler);
            releaseVirtualPointer(8);
            return held && !pianoSampler.voices.size && !pianoSampler.retired.size;
        }));
        await page.close();

        const tablet = await profile({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15' });
        await tablet.evaluate(payload => importSettingsBackupPayload(payload), backup);
        await tablet.reload();
        await tablet.evaluate(() => window.__PT_READY__);
        assert.deepEqual(await tablet.evaluate(() => [
            localStorage.getItem('pt_pianoQuality'), document.getElementById('piano-quality').value,
            document.querySelector('#piano-quality option[value=lossless]') === null, pianoSampler.active, pianoSampler.status.state
        ]), ['lossless', 'standard', true, 'standard', 'off']);
        assert.deepEqual(unexpected, []);
        assert.deepEqual(errors, []);
        console.log('Lossless opt-in, cancel/resume, 240 stereo FLACs (' + bytes + ' decoded bytes), eight layers, chords, offline cache, removal and simulated iPad import passed.');
    } finally {
        unblock();
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
