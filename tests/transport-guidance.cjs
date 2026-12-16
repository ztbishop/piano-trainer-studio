// Exercise the real frame builder, queue, visual timers and pause path. Capture
// MIDI lights and WLED sends in memory without opening hardware or storage.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const core = fs.readFileSync('js/trainer-core.js', 'utf8');
const led = fs.readFileSync('js/led.js', 'utf8');
const notes = [60, 64, 67, 72];
function section(start, end) {
    const a = core.indexOf(start), b = core.indexOf(end, a);
    assert(a >= 0 && b > a, start);
    return core.slice(a, b);
}

async function test(mode) {
    const lights = [], sent = [], frames = [], timers = new Map();
    let id = 0, keyVisits = 0, pianoReleases = 0;
    const noop = () => {};
    const frame = callback => frames.push(callback);
    async function tick() {
        frames.splice(0).forEach(callback => callback());
        await new Promise(setImmediate);
    }
    const state = {
        isPlaying: true, mode: 'realtime', ledOutputMode: mode, wledIp: 'dummy',
        expectedNotes: [], visualNotesToStart: [], sustainedVisuals: [], activeTimeouts: [],
        preExpectedHeldNotes: new Set(), pressedKeys: new Set(), heldCorrectNotes: new Map(),
        hardwareLEDState: new Map(), earlyGraceReservations: new Map()
    };
    const ctx = vm.createContext({
        AppState: state, window: {requestAnimationFrame:frame}, requestAnimationFrame: frame, performance,
        currentLedRgb: {right:[0,255,0]}, defaultLedRgb: {right:[0,255,0]}, normalizeWledTransport: () => 'http-json',
        isMidiInPlayerRange: () => true, getFuturePreviewDepth: () => 0,
        midiAccess: {outputs:new Map([['lights',{send:msg => lights.push(Array.from(msg))}]])},
        document: {getElementById: id => ({value:id === 'midi-lights' ? 'lights' : 'none'})},
        setTimeout(fn, ms) { timers.set(++id,{fn,ms}); return id; }, clearTimeout: id => timers.delete(id),
        rememberOutgoingMidiMessage: noop, clearScheduledMetronomeEvents: noop, stopWaitModeMetronome: noop,
        clearTempoVisualPulse: noop, applyToneLatencyProfileForMode: noop, updatePlayPauseButton: noop,
        renderFeedbackOverlay: noop, Tone: {Transport:{pause:noop}}, pianoSampler: { releaseAll() { pianoReleases++; } }
    });
    vm.runInContext([
        led.slice(led.indexOf('const LedEngine =')),
        section('const virtualKeys =', 'function clearFeedbackVisualStatePreserveScoring('),
        section('function isMidiLedRenderableState(', 'function getSelectedMidiOutOutput('),
        section('// Stop invalidates callbacks', 'function schedulePlaybackTimeout('),
        section('function silencePlaybackOutputsImmediately(', 'function resetPlaybackForLoadedScore('),
        section('function startLedPulseLoop(', 'window.syncTrainerRoutingUiState')
    ].join('\n'), ctx);
    const {engine,controller} = vm.runInContext('({engine:LedEngine,controller:WLEDController})', ctx);
    engine.init();
    notes.forEach(m => engine.keyToLed.set(m, m - 21));
    controller.ensureSolidMode = async () => true;
    controller.markConnected = noop;
    controller.sendHexFrame = async colors => sent.push(Array.from(colors).flatMap((c,i) => c === '000000' ? [] : [i+21]));
    const update = ctx.updateVirtualKeyVisual;
    ctx.updateVirtualKeyVisual = (...args) => { keyVisits++; update(...args); };
    const attack = measure => {
        state.visualNotesToStart = notes.map((midi, i) => ({midi, staffId:1, handRole:'right', durationMs:200+i*50, mIdx:measure}));
        ctx.renderVirtualKeyboard();
        ctx.startVisualSustains();
    };
    attack(0);
    assert.equal(keyVisits, 88, 'exactly one full keyboard pass for four simultaneous notes');
    if (mode === 'midi') assert.deepEqual(lights, notes.map(m => [144,m,100]));
    await tick(); await tick();
    if (mode === 'wled') assert.deepEqual(sent, [notes]);
    const pending = Array.from(timers.values());
    ctx.pausePlaybackFromToolbar();
    assert.equal(pianoReleases, 1, 'Pause releases all voices on the selected piano');
    assert.equal(state.activeTimeouts.length, 0);
    assert.equal(state.sustainedVisuals.length, 0);
    assert.equal(timers.size, 0);
    if (mode === 'midi') assert.deepEqual(lights.slice(4), notes.map(m => [128,m,0]));
    await tick(); await tick();
    pending.forEach(timer => timer.fn());
    await tick(); await tick();
    if (mode === 'midi') assert.equal(lights.length, 8);
    if (mode === 'wled') {
        assert(sent.length >= 2);
        assert(sent.slice(1).every(frame => !frame.length), 'animation ticks must keep the paused strip dark');
    }
    state.isPlaying = true;
    attack(0); attack(1);
    assert.equal(state.sustainedVisuals.length, 0);
    const gaps = [...timers.values()].filter(timer => timer.ms === 35);
    assert.equal(gaps.length, 1, 'one shared gap for simultaneous repeated pitches');
    gaps[0].fn();
    assert.deepEqual(Array.from(state.sustainedVisuals, v => v.midi), notes);
    for (const timer of timers.values()) if (timer.ms !== 35) timer.fn();
    assert.equal(state.activeTimeouts.length, 0, 'expired timer IDs removed');
    assert.equal(state.sustainedVisuals.length, 0);
}
Promise.all(['midi','wled'].map(test)).then(() => console.log('Chord starts, retriggers, timer cleanup and paused light output passed.'))
    .catch(error => { console.error(error); process.exitCode = 1; });
