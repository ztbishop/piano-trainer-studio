// Actual keyboard listeners and practice engine in a disposable Chrome context.
// Web MIDI ports and delayed sample readiness are simulated. No hardware access.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function installPorts() {
    // The deferred single-key checks below exercise Standard's lazy sampler.
    localStorage.setItem('pt_pianoQuality', 'standard');
    localStorage.setItem('pt_firstRunIntroSeen', 'true');
    localStorage.setItem('pt_savedMidiIn', 'piano');
    window.ports = { inputs: new Map(), outputs: new Map() };
    window.sent = [];
    window.port = id => ({ id, name: id, state: 'connected', send: bytes => sent.push([id, ...bytes]) });
    for (const id of ['piano', 'other']) {
        ports.inputs.set(id, port(id));
        ports.outputs.set(id, port(id));
    }
    Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => ports });
    window.note = (midi, channel, down) => ports.inputs.get('piano').onmidimessage({
        data: Uint8Array.of((down ? 144 : 128) + channel - 1, midi, down ? 75 : 0), timeStamp: performance.now()
    });
    window.select = (id, value) => {
        const el = document.getElementById(id);
        el.value = value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    window.pointer = (midi, pointerId, type) => document.querySelector('.key[data-midi="' + midi + '"]')
        .dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true, cancelable: true }));
}

async function checkKeyboard(page) {
    const down = () => page.evaluate(() => [...AppState.pressedKeys]);
    const requests = await page.evaluate(async () => {
        let calls = 0;
        const load = ensurePianoSamplerLoaded;
        ensurePianoSamplerLoaded = async () => { calls++; };
        AppState.audioEnabled.virtual = false;
        await pressVirtualPointer(1, 60);
        releaseVirtualPointer(1);
        AppState.audioEnabled.virtual = true;
        ensurePianoSamplerLoaded = load;
        return calls;
    });
    assert.equal(requests, 0, 'Virtual input without local monitoring skips sample loading');
    const onset = await page.evaluate(async () => {
        // Hold audio startup long enough to release one contact and reuse its ID.
        await ensureLiveAudioReady();
        const load = ensurePianoSamplerLoaded;
        const attack = pianoSampler.triggerAttack;
        const played = [];
        pianoSampler.triggerAttack = note => played.push(note);
        pianoSamplerReady = false;
        let finish;
        const pending = new Promise(resolve => { finish = resolve; });
        ensurePianoSamplerLoaded = () => pending;
        pointer(60, 1, 'pointerdown');
        const immediate = AppState.pressedKeys.has(60);
        pointer(60, 1, 'pointerup');
        pointer(62, 1, 'pointerdown');
        pointer(64, 2, 'pointerdown');
        pointer(64, 2, 'pointercancel');
        ensurePianoSamplerLoaded = load;
        pianoSamplerReady = true;
        finish(true);
        await pending;
        pianoSampler.triggerAttack = attack;
        return { immediate, played };
    });
    assert.deepEqual(onset, { immediate:true, played:['D4'] }, 'Input is immediate and only the held key sounds after loading');
    assert.deepEqual(await down(), [62], 'No delayed presses for released or cancelled fingers');
    await page.evaluate(() => {
        pointer(62, 3, 'pointerdown');
        pointer(62, 1, 'pointerup');
    });
    assert.deepEqual(await down(), [62], 'Second finger still holds the same key');
    await page.evaluate(() => pointer(62, 3, 'lostpointercapture'));
    assert.deepEqual(await down(), []);

    // Use Chrome's touch dispatcher to exercise pointer capture and native event ordering.
    const cdp = await page.context().newCDPSession(page);
    const point = async (midi, id) => {
        const box = await page.locator('.key[data-midi="' + midi + '"]').boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height - 10, id };
    };
    const c = await point(60, 1), e = await point(64, 2);
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', c);
    await touch('touchStart', c, e);
    assert.deepEqual(await down(), [60, 64]);
    await touch('touchEnd');
    assert.deepEqual(await down(), []);
    await touch('touchStart', c);
    assert.deepEqual(await down(), [60], 'C4 can immediately play again');
    await touch('touchEnd');
    await page.evaluate(() => { pointer(60, 1, 'pointerdown'); pointer(64, 2, 'pointerdown'); });
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    assert.deepEqual(await down(), []);
    await page.evaluate(() => pointer(60, 1, 'pointerdown'));
    assert.deepEqual(await down(), [60]);
    await page.evaluate(() => pointer(60, 1, 'pointerup'));
}

async function checkPorts(page) {
    const down = () => page.evaluate(() => [...AppState.pressedKeys]);
    const status = page.locator('#toolbar-midi');
    const toolbar = () => page.locator('#static-menu, #static-menu button').evaluateAll(nodes =>
        nodes.map(node => [node.id,node.offsetLeft,node.offsetTop,node.offsetWidth,node.offsetHeight]));
    const original = await toolbar();
    assert.equal(await status.innerText(), 'MIDI ready');
    assert.equal(await page.evaluate(() => {
        select('midi-in-channel','2');
        note(65,1,true);
        select('midi-in-channel','0');
        return document.getElementById('toolbar-midi').textContent;
    }), 'MIDI ready', 'Filtered MIDI does not light the indicator');
    await page.evaluate(() => {
        note(60, 1, true);
        note(60, 2, true);
        note(62, 1, true);
        select('midi-in-channel', '2');
        note(60, 1, false);
        note(62, 1, false);
    });
    assert.deepEqual(await down(), [60], 'Channel switch keeps only listened-to holds');
    assert.equal(await status.innerText(), 'MIDI active');
    assert.deepEqual(await toolbar(), original);
    await page.evaluate(() => {
        select('midi-in-channel', '0');
        note(60, 2, false);
        note(62, 1, true);
        note(62, 2, true);
        note(62, 1, false);
    });
    assert.deepEqual(await down(), [62], 'Same pitch still held on a second channel');
    await page.evaluate(() => {
        pointer(62, 1, 'pointerdown');
        note(64, 1, true);
    });
    await page.evaluate(() => {
        const oldListener = ports.inputs.get('piano').onmidimessage;
        select('midi-in', 'other');
        oldListener({ data: [144, 72, 80] });
    });
    assert.deepEqual(await down(), [62], 'Switch keeps the virtual key and ignores stale input');
    await page.evaluate(() => {
        pointer(62, 1, 'pointerup');
        select('midi-in', 'piano');
        note(60, 1, true);
        ports.inputs.get('piano').state = 'disconnected';
        ports.onstatechange();
    });
    assert.deepEqual(await down(), []);
    assert.equal(await page.evaluate(() => localStorage.getItem('pt_savedMidiIn')), 'piano');
    assert.equal(await status.innerText(), 'MIDI offline');
    assert.deepEqual(await toolbar(), original);
    await page.evaluate(() => {
        ports.inputs.set('piano', port('piano'));
        ports.onstatechange();
        note(67, 1, true);
    });
    assert.deepEqual(await down(), [67], 'Same ID, new port instance receives input');
    await page.evaluate(() => {
        ports.inputs.delete('piano');
        ports.onstatechange();
    });
    assert.deepEqual(await down(), []);
    const output = await page.evaluate(() => {
        ports.inputs.set('piano', port('piano'));
        ports.onstatechange();
        select('midi-out', 'piano');
        AppState.midiOutEnabled.instrument = true;
        note(67, 1, true);
        note(67, 2, true);
        note(67, 2, false);
        select('midi-out', 'other');
        select('midi-out-channel', '3');
        note(67, 1, false);
        AppState.midiOutEnabled.instrument = false;
        select('midi-out', 'none');
        return sent.filter(([, status]) => status < 160);
    });
    assert.deepEqual(output.map(bytes => bytes.slice(0, 3)), [['piano', 144, 67], ['piano', 128, 67]]);
    const attacks = await page.evaluate(async () => {
        let calls = 0, finish;
        const attack = pianoSampler.triggerAttack, load = ensurePianoSamplerLoaded;
        pianoSampler.triggerAttack = () => { calls++; };
        const pending = new Promise(resolve => { finish = resolve; });
        pianoSamplerReady = false;
        ensurePianoSamplerLoaded = () => pending;
        AppState.audioEnabled.instrument = true;
        note(61, 1, true);
        note(61, 1, false);
        pianoSamplerReady = true;
        finish(true);
        await pending;
        pianoSampler.triggerAttack = attack;
        ensurePianoSamplerLoaded = load;
        AppState.audioEnabled.instrument = false;
        return calls;
    });
    assert.equal(attacks, 0, 'Releasing before sample readiness cancels the pending attack');
}

async function checkPractice(page) {
    await page.locator('#file-input').setInputFiles(path.join(__dirname, 'fixtures', 'grand-staff-repeat.musicxml'));
    await page.waitForFunction(() => AppState.currentScoreFileName === 'grand-staff-repeat.musicxml');
    for (const mode of ['wait', 'follow', 'realtime']) {
        await page.locator('#btn-reset').click();
        await page.locator('#btn-practice').click();
        await page.locator('#mode-' + mode).check();
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length > 0);
        await page.evaluate(() => {
            if (AppState.mode !== 'follow') note(48, 1, true);
            pointer(60, 1, 'pointerdown');
        });
        const result = await page.evaluate(() => {
            note(48, 1, false);
            pointer(60, 1, 'pointerup');
            return [AppState.score.correct, AppState.score.wrong, AppState.pressedKeys.size];
        });
        assert.deepEqual(result, [mode === 'follow' ? 1 : 2, 0, 0], mode);
        await page.locator('#btn-play').click();
    }
}

async function checkHelp(page) {
    const message = () => page.locator('#midi-permission-help').textContent();
    await page.locator('#btn-options').click();
    await page.evaluate(() => { ports.inputs.clear(); ports.onstatechange(); });
    assert.match(await message(), /No MIDI inputs/);
    await page.evaluate(async () => {
        Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined });
        await setupMIDI();
    });
    assert.match(await message(), /Web MIDI is unavailable/);
    for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const warning = page.locator('#midi-permission-help');
        await warning.scrollIntoViewIfNeeded();
        assert(await warning.evaluate(el => {
            const r = el.getBoundingClientRect();
            return r.height > 0 && r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth;
        }), 'MIDI setup help fits at ' + width);
    }
    await page.evaluate(async () => {
        Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => { throw Error('Denied'); } });
        await setupMIDI();
    });
    assert.match(await message(), /Allow MIDI/);
}

(async () => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(installPorts);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => typeof ports.inputs.get('piano').onmidimessage === 'function');
        await checkKeyboard(page);
        await checkPorts(page);
        await checkPractice(page);
        await checkHelp(page);
        assert.deepEqual(errors, []);
        console.log('Live input passed for virtual chords, cancellation, channel changes, reconnect, monitoring, practice modes and MIDI setup help.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
