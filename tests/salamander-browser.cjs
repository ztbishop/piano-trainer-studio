// The real Tone samplers and local assets, in a disposable muted Chrome page.
// Only MIDI devices and deliberately slow or broken responses are simulated.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function installPorts() {
    if (localStorage.getItem('pt_pianoQuality') === null) localStorage.setItem('pt_pianoQuality', 'standard');
    // An older profile could use synth playback with a separate live piano.
    localStorage.setItem('pt_lowLatencyPlaybackEnabled', 'true');
    window.sent = [];
    const input = { id: 'keys', name: 'Keys', state: 'connected' };
    const output = { id: 'out', name: 'Out', state: 'connected', send: bytes => sent.push([...bytes]) };
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => ({
        inputs: new Map([[input.id, input]]), outputs: new Map([[output.id, output]])
    }) });
    window.key = (pitch, velocity, channel = 2) => input.onmidimessage({
        data: Uint8Array.of((velocity ? 144 : 128) + channel - 1, pitch, velocity),
        timeStamp: performance.now()
    });
    localStorage.setItem('pt_savedMidiIn', 'keys');
    localStorage.setItem('pt_savedMidiOut', 'out');
    localStorage.setItem('pt_midiOutInstrument', 'true');
    localStorage.setItem('pt_playCountInEnabled', 'false');
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
        const errors = [], files = [];
        let block, broken = false, holdStandard;
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(installPorts);
        await page.route(/^https?:/, async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname.includes('/salamander-studio/')) {
                files.push(url.pathname);
                if (block) await block;
                if (broken && url.pathname.endsWith('/C1v3.mp3')) return route.fulfill({ status: 404 });
            }
            if (holdStandard && url.pathname.includes('/salamander/')) await holdStandard;
            return route.continue();
        });
        const el = id => page.locator('#' + id);
        const toggle = el('piano-quality');
        const state = value => page.waitForFunction(s => pianoSampler.status.state === s, value);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('btn-audio').click();
        await el('playback-sound').locator('summary').click();
        assert.equal(await toggle.inputValue(), 'standard');
        await page.evaluate(() => ensureLiveAudioReady());
        assert.equal(files.length, 0, 'Standard never requests layered recordings');

        let unblock;
        block = new Promise(resolve => { unblock = resolve; });
        await toggle.selectOption('enhanced');
        await state('loading');
        assert(await page.evaluate(() => {
            pressVirtualPointer(1, 60);
            const standard = pianoSampler.voices.get('C4').sampler === pianoSampler.standard;
            releaseVirtualPointer(1);
            return standard;
        }));
        await toggle.selectOption('standard');
        unblock();
        block = null;
        await state('off');
        broken = true;
        await toggle.selectOption('enhanced');
        await state('error');
        assert(await el('piano-quality-action').isVisible());
        assert(await page.evaluate(() => !pianoSampler.layeredReady && pianoSampler.loaded));
        broken = false;
        files.length = 0;
        await el('piano-quality-action').click();
        await state('ready');
        assert.equal(new Set(files).size, 120);
        assert.equal(files.length, 120);
        assert.match(await el('playback-sound-summary').innerText(), /Enhanced/);

        // Even score playback must leave the player's own touch sensitive.
        const expression = el('check-expressive-playback');
        assert(await expression.isChecked(), 'Expression is enabled on a new installation');
        await expression.uncheck();
        assert.equal(await page.evaluate(() => localStorage.getItem('pt_expressivePlaybackEnabled')), 'false');
        assert.equal(await toggle.inputValue(), 'enhanced');
        assert(await toggle.isEnabled());
        // Check per-layer attacks, including boundaries and unboosted MIDI Thru.
        const audio = await page.evaluate(async () => {
            const buffers = pianoSampler.layers.flatMap(sampler => Array.from({length:30},
                (_, i) => sampler._buffers.get(21 + 3 * i).get()));
            const bytes = buffers.reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0);
            const roots = buffers.filter((_, i) => i % 30 === 13);
            const meter = new Tone.Waveform(2048);
            masterPianoVolume.connect(meter);
            const attacks = [];
            pianoSampler.layers.forEach((sampler, layer) => {
                const attack = sampler.triggerAttack;
                sampler.triggerAttack = function (note, time, gain) {
                    attacks.push([layer, Math.round(gain * 127), this.release]);
                    return attack.apply(this, arguments);
                };
            });
            AppState.audioEnabled.instrument = true;
            AppState.midiInBoost = 150;
            sent.length = 0;
            for (const velocity of [1, 44, 45, 68, 69, 100, 101, 127]) {
                key(60, velocity);
                key(60, 0);
            }
            key(64, 56);
            await new Promise(resolve => setTimeout(resolve, 175));
            const sounded = meter.getValue().some(value => Math.abs(value) > .001);
            key(64, 0);
            masterPianoVolume.disconnect(meter);
            meter.dispose();
            playLocalPianoNote(64, 104, 100, { staccato: true });
            playLocalPianoNote(64, 104, 100);
            return { bytes, stereo: buffers.every(b => b.sampleRate === 24000 && b.numberOfChannels === 2),
                different: new Set(roots.map(b => b.getChannelData(0)[1200])).size, attacks, sounded,
                output: sent.filter(([s]) => (s & 0xf0) === 0x90).map(message => message[2]) };
        });
        assert(audio.stereo && audio.sounded && Math.abs(audio.bytes / 2**20 - 189) < 2);
        assert.equal(audio.different, 4);
        assert.deepEqual(audio.output, [1, 44, 45, 68, 69, 100, 101, 127, 56]);
        assert.deepEqual(audio.attacks.map(a => a[0]), [0,0,1,1,2,2,3,3,1,3,3]);
        assert.deepEqual(audio.attacks.slice(-3), [[1,84,1],[3,104,.08],[3,104,1]]);
        await expression.check();

        const releases = await page.evaluate(async () => {
            // A retrigger may move a pitch to a different layer in either direction.
            playLocalPianoNote(60, 116, 40);
            key(60, 40);
            await new Promise(resolve => setTimeout(resolve, 100));
            const held = pianoSampler.voices.get('C4')?.sampler === pianoSampler.layers[0];
            playLocalPianoNote(60, 116, 2000);
            key(60, 0);
            const score = pianoSampler.voices.get('C4')?.sampler === pianoSampler.layers[3];
            key(62, 40);
            key(62, 116, 3);
            key(62, 0);
            const chord = pianoSampler.voices.has('D4');
            key(62, 0, 3);
            const released = !pianoSampler.voices.has('D4');
            silencePlaybackOutputsImmediately();
            return [held, score, chord, released, pianoSampler.voices.size];
        });
        assert.deepEqual(releases, [true, true, true, true, 0]);

        // The selected piano handles live keys in all modes and score audio
        // in Follow and Realtime, even if an old profile enabled the synth.
        assert.equal(await toggle.locator('option[value="synth"]').count(), 0);
        for (const mode of ['follow', 'wait', 'realtime']) {
            await el('mode-' + mode).evaluate(control => control.click());
            const routing = await page.evaluate(() => {
                pressVirtualPointer(2, 67);
                const voice = pianoSampler.voices.get('G4');
                releaseVirtualPointer(2);
                if (AppState.mode !== 'wait') {
                    // Scheduled attacks are accepted only in a running session.
                    AppState.isPlaying = true;
                    playScheduledPlaybackNote(60, 45, 100);
                    AppState.isPlaying = false;
                }
                const score = pianoSampler.voices.get('C4')?.sampler === pianoSampler.layers[1];
                silencePlaybackOutputsImmediately();
                return [AppState.mode, score, voice?.sampler === pianoSampler.layers[2]];
            });
            assert.deepEqual(routing, [mode, mode !== 'wait', true]);
        }
        assert.match(await el('playback-sound-summary').innerText(), /Enhanced/);
        assert.equal(files.length, 120, 'Practice changes reuse the existing bank');

        // On reload the saved piano can become ready before a single Standard
        // file has been requested. Delay the switch back during a real score.
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.equal(await page.evaluate(() => localStorage.getItem('pt_pianoQuality')), 'enhanced');
        await page.evaluate(() => ensurePianoSamplerLoaded());
        await state('ready');
        assert.equal(await toggle.inputValue(), 'enhanced');
        await el('welcome-demo').click();
        await page.getByText('Expressive Playback Demo', {exact:true}).first().click();
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        assert(await page.evaluate(() => !pianoSamplerReadyPromise));
        assert(await expression.isChecked(), 'The saved expression choice survives reload');
        await page.evaluate(() => {
            window.scoreLayers = [];
            const original = pianoSampler.triggerAttack;
            pianoSampler.triggerAttack = function (...args) {
                const voice = original.apply(this, args);
                scoreLayers.push(this.layers ? this.layers.indexOf(voice.sampler) : -1);
                return voice;
            };
        });
        await el('btn-play').click();
        await page.waitForFunction(() => new Set(scoreLayers).size === 4);
        let resume;
        holdStandard = new Promise(resolve => { resume = resolve; });
        await toggle.evaluate(control => {
            const choose = value => {
                control.value = value;
                control.dispatchEvent(new Event('change', { bubbles: true }));
                if (value === 'concert') document.getElementById('piano-quality-apply').click();
            };
            // Standard is still loading when we return to a canceled piano.
            choose('concert');
            const first = pianoSampler.request, canceled = pianoSampler.pending;
            choose('standard');
            choose('concert');
            window.restarted = first?.signal.aborted && canceled !== pianoSampler.pending && !!pianoSampler.request;
            choose('standard');
        });
        assert(await page.evaluate(() => window.restarted), 'A canceled upgrade must restart when reselected');
        const count = await page.evaluate(() => scoreLayers.length);
        await page.waitForFunction(previous => scoreLayers.length > previous, count);
        assert(await page.evaluate(() => pianoSampler.layeredReady && !scoreLayers.includes(-1)));
        await page.evaluate(() => {
            window.outgoingLayers = pianoSampler.layers.slice();
            // The demo repeatedly retriggers C5. Hold an independent bass key.
            pressVirtualPointer(3, 45);
        });
        resume();
        holdStandard = null;
        await state('off');
        assert(await page.evaluate(() => {
            const held = pianoSampler.retired.has(pianoSampler.voices.get('A2')?.sampler);
            releaseVirtualPointer(3);
            return held && !pianoSampler.voices.has('A2');
        }), 'A key held across a piano switch releases on its original sampler');
        await page.waitForFunction(() => scoreLayers.includes(-1));
        await el('btn-play').click();
        assert(await page.evaluate(() => !AppState.isPlaying && !pianoSampler.voices.size));
        await el('btn-reset').click();
        await page.waitForFunction(() => !pianoSampler.retired.size && outgoingLayers.every(sampler => sampler.disposed));
        assert.deepEqual(errors, []);
        console.log('Salamander loading, retry, 120 stereo samples, live velocity, MIDI Thru, releases, score layers and Standard handoff passed.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
