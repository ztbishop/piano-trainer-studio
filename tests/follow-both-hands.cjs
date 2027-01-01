const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = fs.readFileSync('js/trainer-core.js', 'utf8');
// Standalone deterministic regression: no browser, storage or MIDI devices.
function section(start, end) { const a = core.indexOf(start), b = core.indexOf(end, a); assert(a >= 0 && b > a, start); return core.slice(a, b); }

function makeContext(mode, followLeft, followRight) {
    let syncs = 0;
    const AppState = {
        mode,
        practice: { left: true, right: true },
        playback: { left: true, right: true },
        modeSettings: {
            realtime: { practice: { left: true, right: true }, playback: { left: true, right: true } },
            wait: { practice: { left: true, right: true }, playback: { left: false, right: false } },
            follow: { practice: { left: followLeft, right: followRight }, playback: { left: false, right: false } }
        }
    };
    const context = vm.createContext({ AppState, window: { InstrumentVisibility: { sync() { syncs++; } } } });
    vm.runInContext(section('function normalizeFollowModeSettings(', 'function applyPersistedTrainerAndSettingsPreferences('), context);
    return { context, AppState, syncs: () => syncs };
}
const hands = state => [state.practice.left, state.practice.right, state.playback.left, state.playback.right];

// Follow Me: practiced hands -> [practice left, practice right, playback left, playback right].
// Playback always covers the hands that are not practiced; one hand always stays selected.
for (const [left, right, expected] of [
    [true, false, [true, false, false, true]],
    [false, true, [false, true, true, false]],
    [true, true, [true, true, false, false]],
    [false, false, [false, true, true, false]]
]) {
    const { context, AppState } = makeContext('follow', left, right);
    context.syncActiveHandStateFromMode();
    assert.deepEqual(hands(AppState), expected, `follow left=${left} right=${right}`);
}

// The setter keeps at least one hand and syncs the active state only in Follow Me.
{
    const { context, AppState, syncs } = makeContext('follow', false, true);
    context.setFollowPracticeHands(true, true);
    assert.deepEqual(hands(AppState), [true, true, false, false]);
    assert.equal(syncs(), 1);
    context.setFollowPracticeHands(true, false);
    assert.deepEqual(hands(AppState), [true, false, false, true]);
    context.setFollowPracticeHands(false, false);
    assert.deepEqual(hands(AppState), [false, true, true, false], 'no hand falls back to the right hand');
}
{
    const { context, AppState, syncs } = makeContext('realtime', false, true);
    context.setFollowPracticeHands(true, true);
    assert.equal(syncs(), 0, 'Realtime is not re-synced');
    assert.deepEqual(hands(AppState), [true, true, true, true], 'Realtime keeps its own hands');
}

// Realtime and Wait for Me keep their independent settings.
{
    const { context, AppState } = makeContext('wait', false, true);
    context.syncActiveHandStateFromMode();
    assert.deepEqual(hands(AppState), [true, true, false, false]);
    AppState.mode = 'realtime';
    context.syncActiveHandStateFromMode();
    assert.deepEqual(hands(AppState), [true, true, true, true]);
}

// The "App plays" text follows a score load or assignment change.
{
    const note = { textContent: '' };
    let assigned = false;
    let enabled = true;
    const AppState = { mode: 'follow', playback: { left: false, right: false },
        audioEnabled: { other: false }, midiOutEnabled: { other: false }, midiOutVolume: 65 };
    const context = vm.createContext({
        AppState, getSelectedMidiOutOutput: () => null,
        HandAssignment: { ready: () => true, hasAccompaniment: () => assigned, playAccompaniment: () => enabled },
        document: { getElementById: id => id === 'slider-piano-vol' ? {value: 80} : note }
    });
    vm.runInContext(section('function followModeNote(', 'function syncFollowOptions('), context);
    context.refreshFollowModeNote();
    assert.match(note.textContent, /No accompaniment.*Wait for Me/);
    assigned = true;
    context.refreshFollowModeNote();
    assert.match(note.textContent, /Accompaniment muted/);
    AppState.audioEnabled.other = true;
    context.refreshFollowModeNote();
    assert.equal(note.textContent, 'Accompaniment only');
    AppState.playback.left = true;
    context.refreshFollowModeNote();
    assert.equal(note.textContent, 'Left hand + accompaniment');
    AppState.playback.left = false;
    AppState.playback.right = true;
    context.refreshFollowModeNote();
    assert.equal(note.textContent, 'Right hand + accompaniment');
    enabled = false;
    context.refreshFollowModeNote();
    assert.equal(note.textContent, 'Right hand · accompaniment off');
    AppState.playback.right = false;
    context.refreshFollowModeNote();
    assert.match(note.textContent, /Accompaniment off/);
    assert.match(fs.readFileSync('js/hand-assignment.js', 'utf8'), /refreshFollowModeNote/);
}
console.log('Follow Me practice hands regressions passed: left, right, both, no-hand fallback, setter sync, other modes and accompaniment status.');
