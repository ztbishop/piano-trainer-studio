// trainer-state.js
// Centralized app state and persisted settings (appLocalStorage).
// This file should NOT contain rendering, playback, or UI logic.
// Other modules should read/write shared state and preference helpers through here first.

// ==========================================
// STATE MANAGEMENT
// ==========================================
const APP_MANIFEST = window.__PT_APP_MANIFEST__ || {};
const APP_REPO_SLUG = 'ztbishop/piano-trainer-studio';
const APP_VERSION = String(window.__PT_ASSET_VERSION__ || APP_MANIFEST.version || 'dev').trim();
const DEFAULT_PIANO_QUALITY = 'enhanced';

const AppState = {
    mode: 'realtime',
    followAdvanceInfo: null,
    currentExpectedContext: null,
    earlyGraceReservations: new Map(),
    isPlaying: false,
    isAudioBusy: false, 
    zoom: 1.0,
    baseBpm: 120, 
    speedPercent: 1.0,
    waitTempo: null, // Session-only click setting, independent of played score steps.
    looper: { enabled: false, min: 1, max: 100 },
    followDynamic: { scale: 1, nominalClock: 0, groupPos: null, last: null },
    hands: { left: 2, right: 1 },
    practice: { left: true, right: true },
    playback: { left: true, right: true },
    modeSettings: {
        realtime: { practice: { left: true, right: true }, playback: { left: true, right: true } },
        wait: { practice: { left: true, right: true }, playback: { left: false, right: false } },
        follow: { practice: { left: false, right: true }, playback: { left: true, right: false } }
    },
    audioEnabled: { hands: true, other: false, instrument: false, virtual: true }, 
    midiOutEnabled: { hands: false, other: false, instrument: false, virtual: false }, 
    midiOutVolume: 65,
    midiInBoost: 100,
    expectedNotes: [], 
    pressedKeys: new Set(), 
    heldCorrectNotes: new Map(), 
    preExpectedHeldNotes: new Set(), 
    activeHeldIncorrectFeedback: new Map(),
    releasedIncorrectFeedback: [],
    feedbackMeasureWindow: null,
    // Only the current cursor group retains correct-note markers.
    correctFeedbackHistory: [],
    realtimeWrongPressInCurrentContext: false,
    previousRealtimeGroup: null,
    pendingAudio: [], 
    feedbackEnabled: true,
    measureHighlightEnabled: false,
    anchorTime: 0,
    score: { correct: 0, wrong: 0 },
    
    sustainedVisuals: [], 
    visualNotesToStart: [],
    activeTimeouts: [],
    hardwareLEDState: new Map(),
    recentMidiEchoes: [],
    debugPersistentAnchors: false,
    debugEventFlow: false,
    debugMatchLogs: false,
    debugAnchorResolution: false,
    debugStickyFrameLimit: 30,
    debugFrameSeq: 0,
    debugAnchorHistory: [],
    futurePreviewEnabled: true,
    futurePreviewDepth: 1,
    correctHighlightEnabled: false,
    wledDdpDebugEnabled: false,
    helperVersion: '',
    countInActive: false,
    resumePending: false,
    lastLedPreviewEvents: [],
    ledPreviewTimeline: [],
    ledPreviewTimelineDirty: true,
    ledPreviewTraversalIndex: -1,
    playerPianoType: 88,
    playerRange: null,
    outOfRangeCurrentNotes: [],
    ledOutputMode: 'none',
    midiInChannel: 0,
    midiOutChannel: 1,
    midiLightsChannel: 1,
    midiLedLowVelocity: false,
    ledReverse: false,
    ledBlackKeyColors: false,
    wledIp: '',
    wledTransport: 'http-json',
    wledActiveTransport: 'http-json',
    wledHelperAvailable: false,
    wledHelperStatus: 'Helper: Not detected.',
    wledStatus: 'WLED idle.',
    wledConnectionState: 'none',
    ledCalibrationMode: false,
    ledCalibrationSelectedMidi: null,
    visualPulseEnabled: true,
    accentedDownbeatEnabled: true,
    playCountInEnabled: true,
    resumeCountInEnabled: true,
    loopCountInEnabled: true,
    metronomeMidiOutEnabled: false,
    currentScoreData: null,
    currentScoreOriginalData: null,
    currentScoreFileName: '',
    currentScoreOriginalFileName: '',
    inputVelocityEnabled: true,
    liveLowLatencyMonitoringEnabled: true,
    pianoQuality: DEFAULT_PIANO_QUALITY,
    expressivePlaybackEnabled: false,
    staffDynamicsEnabled: false,
    currentScoreFileType: '',
    currentScoreOriginalFileType: '',
    currentScoreLibraryId: null,
    currentScoreCopyId: null,
    currentScoreTitle: '',
    fullscreenOnPlay: false,
    pseudoFullscreenActive: false,
    transpose: {
        available: false,
        sourceKeyLabel: 'No score loaded',
        sourceKeyFound: false,
        mode: 'key',
        semitones: 0,
        targetKey: 'sig-0',
        updateKeySignature: true,
        active: false,
        activeLabel: 'Original score',
        disableReason: 'Load a MusicXML-based score to enable transpose.'
    },
    scoreLibrarySelectedFolderId: '__all__',
    scoreLibraryView: 'folders',
    scoreLibraryManageMode: false,
    scoreLibrarySelectedScoreIds: []
};

const FULL_PIANO_MIDI_MIN = 21;
const FULL_PIANO_MIDI_MAX = 108;
const FULL_PIANO_KEY_COUNT = 88;
const PLAYER_PIANO_SIZES = [88, 76, 73, 61, 49, 37, 32, 25];
const PLAYER_PIANO_STORAGE_KEY = 'pt_playerPianoType';
const MIDI_IN_NAME_STORAGE_KEY = 'pt_savedMidiInName';
const MIDI_OUT_NAME_STORAGE_KEY = 'pt_savedMidiOutName';
const MIDI_LIGHTS_NAME_STORAGE_KEY = 'pt_savedMidiLightsName';

const LED_COUNT_STORAGE_KEY = 'pt_ledCount';
const LED_OUTPUT_MODE_STORAGE_KEY = 'pt_ledOutputMode';
const LED_REVERSE_STORAGE_KEY = 'pt_ledReverse';
const LED_BLACK_KEY_COLORS_STORAGE_KEY = 'pt_ledBlackKeyColors';
const LED_PALETTE_STORAGE_KEY = 'pt_ledPalette';
const DEFAULT_LED_PALETTE = Object.freeze({
    left: '#0000FF', right: '#00FF00', blackLeft: '#6000FF', blackRight: '#00FF80',
    active: '#B98219', wrong: '#FF0000', calibration: '#FFFFFF'
});

function parseLedPalette(raw) {
    const colors = JSON.parse(raw);
    if (!colors || typeof colors !== 'object' || Array.isArray(colors)) throw Error('Invalid LED palette');
    const palette = { ...DEFAULT_LED_PALETTE };
    for (const [key, value] of Object.entries(colors)) {
        if (!Object.hasOwn(palette, key) || typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
            throw Error('Expected a six-digit hex value for each LED color');
        }
        palette[key] = value.toUpperCase();
    }
    return palette;
}
const WLED_IP_STORAGE_KEY = 'pt_wledIp';
const WLED_TRANSPORT_STORAGE_KEY = 'pt_wledTransport';
const WLED_TRANSPORT_WARNING_ACCEPTED_STORAGE_KEY = 'pt_wledTransportWarningAccepted';
const WLED_DDP_DEBUG_STORAGE_KEY = 'pt_wledDdpDebugEnabled';
const LED_MASTER_BRIGHTNESS_STORAGE_KEY = 'pt_ledMasterBrightness';
const LED_FUTURE1_PCT_STORAGE_KEY = 'pt_ledFuture1Pct';
const LED_FUTURE2_PCT_STORAGE_KEY = 'pt_ledFuture2Pct';
const LED_FADE_OUT_MS = 0;
const LED_CALIBRATION_STORAGE_KEY = 'pt_ledCalibration';

const TRAINER_MODE_STORAGE_KEY = 'pt_trainerMode';
const TRAINER_FEEDBACK_STORAGE_KEY = 'pt_feedbackEnabled';
const TRAINER_MEASURE_HIGHLIGHT_STORAGE_KEY = 'pt_measureHighlightEnabled';
const TRAINER_FUTURE_PREVIEW_STORAGE_KEY = 'pt_futurePreviewEnabled';
const TRAINER_FUTURE_DEPTH_STORAGE_KEY = 'pt_futurePreviewDepth';
const TRAINER_CORRECT_HIGHLIGHT_STORAGE_KEY = 'pt_correctHighlightEnabled';
const TRAINER_PRACTICE_LH_STORAGE_KEY = 'pt_practiceLeft';
const TRAINER_PRACTICE_RH_STORAGE_KEY = 'pt_practiceRight';
const TRAINER_PLAYBACK_LH_STORAGE_KEY = 'pt_audioLeft';
const TRAINER_PLAYBACK_RH_STORAGE_KEY = 'pt_audioRight';
const TRAINER_AUDIO_HANDS_STORAGE_KEY = 'pt_audioHands';
const TRAINER_AUDIO_OTHER_STORAGE_KEY = 'pt_audioOther';
const TRAINER_AUDIO_INSTRUMENT_STORAGE_KEY = 'pt_audioInstrument';
const TRAINER_AUDIO_VIRTUAL_STORAGE_KEY = 'pt_audioVirtualKeyboard';
const TRAINER_MIDIOUT_HANDS_STORAGE_KEY = 'pt_midiOutHands';
const TRAINER_MIDIOUT_OTHER_STORAGE_KEY = 'pt_midiOutOther';
const TRAINER_MIDIOUT_INSTRUMENT_STORAGE_KEY = 'pt_midiOutInstrument';
const TRAINER_MIDIOUT_VIRTUAL_STORAGE_KEY = 'pt_midiOutVirtualKeyboard';
const TRAINER_INPUT_VELOCITY_STORAGE_KEY = 'pt_inputVelocityEnabled';
const TRAINER_LIVE_LOW_LATENCY_STORAGE_KEY = 'pt_liveLowLatencyMonitoringEnabled';
const TRAINER_PIANO_QUALITY_STORAGE_KEY = 'pt_pianoQuality';
const TRAINER_PIANO_QUALITIES = Object.freeze(['standard', 'enhanced', 'studio', 'concert']);
const LEGACY_ENHANCED_PIANO_STORAGE_KEY = 'pt_enhancedPianoEnabled';
const TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY = 'pt_expressivePlaybackEnabled';
const FOLLOW_DYNAMIC_STORAGE_KEY = 'pt_followDynamic';
const TRAINER_PIANO_VOL_STORAGE_KEY = 'pt_trainerPianoVolume';
const TRAINER_MIDIOUT_VOL_STORAGE_KEY = 'pt_trainerMidiOutVolume';
const TRAINER_MIDIIN_BOOST_STORAGE_KEY = 'pt_trainerMidiInBoost';
const TRAINER_ZOOM_STORAGE_KEY = 'pt_trainerZoom';
const NOTATION_LAYOUT_STORAGE_KEY = 'pt_notationLayout';
const NOTE_SPACING_STORAGE_KEY = 'pt_noteSpacing';
const AUTO_BEAM_STORAGE_KEY = 'pt_autoBeam';
const PDF_ZOOM_STORAGE_KEY = 'pt_pdfZoom';
const TRAINER_AUTOSCROLL_STORAGE_KEY = 'pt_autoScroll';
const TRAINER_KEYBOARD_STORAGE_KEY = 'pt_virtualKeyboardVisible';
const TRAINER_FULLSCREEN_ON_PLAY_STORAGE_KEY = 'pt_fullscreenOnPlay';
const HIDE_TOOLBAR_STORAGE_KEY = 'pt_hideToolbarDuringPlayback';
const SETTINGS_DEBUG_STORAGE_KEY = 'pt_debugEnabled';
const MIDI_IN_ID_STORAGE_KEY = 'pt_savedMidiIn';
const MIDI_OUT_ID_STORAGE_KEY = 'pt_savedMidiOut';
const MIDI_LIGHTS_ID_STORAGE_KEY = 'pt_savedMidiLights';
const MIDI_IN_CHANNEL_STORAGE_KEY = 'pt_savedMidiInChannel';
const MIDI_OUT_CHANNEL_STORAGE_KEY = 'pt_savedMidiOutChannel';
const MIDI_LIGHTS_CHANNEL_STORAGE_KEY = 'pt_savedMidiLightsChannel';
const MIDI_LED_LOW_VELOCITY_STORAGE_KEY = 'pt_midiLedLowVelocity';
const VISUAL_PULSE_STORAGE_KEY = 'pt_visualPulseEnabled';
const PLAY_COUNT_IN_STORAGE_KEY = 'pt_playCountInEnabled';
const RESUME_COUNT_IN_STORAGE_KEY = 'pt_resumeCountInEnabled';
const LOOP_COUNT_IN_STORAGE_KEY = 'pt_loopCountInEnabled';
const METRONOME_VOL_STORAGE_KEY = 'pt_metronomeVolume';
const METRONOME_MIDIOUT_STORAGE_KEY = 'pt_metronomeMidiOutEnabled';
const ACCENTED_DOWNBEAT_STORAGE_KEY = 'pt_accentedDownbeatEnabled';

const PERCENT_RANGE = [0, 100];
const LED_CALIBRATION_OFFSET_RANGE = [-40, 40];
const INTEGER_PREFERENCE_RANGES = {
    [LED_COUNT_STORAGE_KEY]: [1, 500],
    [LED_MASTER_BRIGHTNESS_STORAGE_KEY]: [1, 100],
    [LED_FUTURE1_PCT_STORAGE_KEY]: PERCENT_RANGE,
    [LED_FUTURE2_PCT_STORAGE_KEY]: PERCENT_RANGE,
    [TRAINER_PIANO_VOL_STORAGE_KEY]: PERCENT_RANGE,
    [TRAINER_MIDIOUT_VOL_STORAGE_KEY]: PERCENT_RANGE,
    [METRONOME_VOL_STORAGE_KEY]: PERCENT_RANGE,
    [TRAINER_MIDIIN_BOOST_STORAGE_KEY]: [50, 200],
    [TRAINER_ZOOM_STORAGE_KEY]: [50, 150],
    [PDF_ZOOM_STORAGE_KEY]: [50, 200],
    [MIDI_IN_CHANNEL_STORAGE_KEY]: [0, 16],
    [MIDI_OUT_CHANNEL_STORAGE_KEY]: [1, 16],
    [MIDI_LIGHTS_CHANNEL_STORAGE_KEY]: [1, 16],
    // Retained for older backups; the current preview depth is fixed at one.
    [TRAINER_FUTURE_DEPTH_STORAGE_KEY]: [0, Number.MAX_SAFE_INTEGER]
};

function clampToRange(value, [min, max]) {
    return Math.min(max, Math.max(min, value));
}

const DEFAULT_PREFERENCES = Object.freeze({
    playerPianoType: 88,
    pianoQuality: DEFAULT_PIANO_QUALITY,
    expressivePlaybackEnabled: true,
    autoBeam: true,
    ledCount: 88,
    trainerPianoVolume: 80,
    trainerMidiOutVolume: 65,
    trainerMidiInBoost: 100,
    metronomeVolume: 25,
    ledMasterBrightness: 25,
    ledFuture1Pct: 1,
    ledFuture2Pct: 1
});

const FIRST_RUN_INIT_STORAGE_KEY = 'pt_firstRunInit_20260321';
const SKIP_FIRST_RUN_ONCE_STORAGE_KEY = 'pt_skipFirstRunOnce';

function seedFirstRunDefaults() {
    const skipOnce = appSessionStorage.getItem(SKIP_FIRST_RUN_ONCE_STORAGE_KEY) === 'true';
    if (skipOnce) {
        appSessionStorage.removeItem(SKIP_FIRST_RUN_ONCE_STORAGE_KEY);
        appLocalStorage.setItem(FIRST_RUN_INIT_STORAGE_KEY, 'true');
        return;
    }

    if (appLocalStorage.getItem(FIRST_RUN_INIT_STORAGE_KEY) === 'true') return;

    // Seed only new profiles. Older profiles and imported backups without
    // this key retain the original, even score playback.
    if (appLocalStorage.getItem(TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY) === null) {
        setStoredBool(TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY, DEFAULT_PREFERENCES.expressivePlaybackEnabled);
    }
    if (appLocalStorage.getItem(PLAYER_PIANO_STORAGE_KEY) === null) appLocalStorage.setItem(PLAYER_PIANO_STORAGE_KEY, String(DEFAULT_PREFERENCES.playerPianoType));
    if (appLocalStorage.getItem(LED_COUNT_STORAGE_KEY) === null) appLocalStorage.setItem(LED_COUNT_STORAGE_KEY, String(DEFAULT_PREFERENCES.ledCount));
    if (appLocalStorage.getItem(TRAINER_PIANO_VOL_STORAGE_KEY) === null) appLocalStorage.setItem(TRAINER_PIANO_VOL_STORAGE_KEY, String(DEFAULT_PREFERENCES.trainerPianoVolume));
    if (appLocalStorage.getItem(TRAINER_MIDIOUT_VOL_STORAGE_KEY) === null) appLocalStorage.setItem(TRAINER_MIDIOUT_VOL_STORAGE_KEY, String(DEFAULT_PREFERENCES.trainerMidiOutVolume));
    if (appLocalStorage.getItem(TRAINER_MIDIIN_BOOST_STORAGE_KEY) === null) appLocalStorage.setItem(TRAINER_MIDIIN_BOOST_STORAGE_KEY, String(DEFAULT_PREFERENCES.trainerMidiInBoost));
    if (appLocalStorage.getItem(METRONOME_VOL_STORAGE_KEY) === null) appLocalStorage.setItem(METRONOME_VOL_STORAGE_KEY, String(DEFAULT_PREFERENCES.metronomeVolume));
    if (appLocalStorage.getItem(LED_MASTER_BRIGHTNESS_STORAGE_KEY) === null) appLocalStorage.setItem(LED_MASTER_BRIGHTNESS_STORAGE_KEY, String(DEFAULT_PREFERENCES.ledMasterBrightness));
    if (appLocalStorage.getItem(LED_FUTURE1_PCT_STORAGE_KEY) === null) appLocalStorage.setItem(LED_FUTURE1_PCT_STORAGE_KEY, String(DEFAULT_PREFERENCES.ledFuture1Pct));
    if (appLocalStorage.getItem(LED_FUTURE2_PCT_STORAGE_KEY) === null) appLocalStorage.setItem(LED_FUTURE2_PCT_STORAGE_KEY, String(DEFAULT_PREFERENCES.ledFuture2Pct));

    if (appLocalStorage.getItem(FIRST_RUN_INIT_STORAGE_KEY) === null) appLocalStorage.setItem(FIRST_RUN_INIT_STORAGE_KEY, 'true');
}

const RESETTABLE_PREFERENCE_KEYS = [
    'pt_keyboardSize',
    'pt_appearance',
    PLAYER_PIANO_STORAGE_KEY,
    MIDI_IN_NAME_STORAGE_KEY,
    MIDI_OUT_NAME_STORAGE_KEY,
    MIDI_LIGHTS_NAME_STORAGE_KEY,
    MIDI_IN_ID_STORAGE_KEY,
    MIDI_IN_CHANNEL_STORAGE_KEY,
    MIDI_OUT_ID_STORAGE_KEY,
    MIDI_LIGHTS_ID_STORAGE_KEY,
    MIDI_OUT_CHANNEL_STORAGE_KEY,
    MIDI_LIGHTS_CHANNEL_STORAGE_KEY,
    MIDI_LED_LOW_VELOCITY_STORAGE_KEY,
    LED_COUNT_STORAGE_KEY,
    LED_OUTPUT_MODE_STORAGE_KEY,
    LED_REVERSE_STORAGE_KEY,
    LED_BLACK_KEY_COLORS_STORAGE_KEY,
    LED_PALETTE_STORAGE_KEY,
    WLED_IP_STORAGE_KEY,
    WLED_TRANSPORT_STORAGE_KEY,
    WLED_TRANSPORT_WARNING_ACCEPTED_STORAGE_KEY,
    WLED_DDP_DEBUG_STORAGE_KEY,
    LED_MASTER_BRIGHTNESS_STORAGE_KEY,
    LED_FUTURE1_PCT_STORAGE_KEY,
    LED_FUTURE2_PCT_STORAGE_KEY,
    LED_CALIBRATION_STORAGE_KEY,
    TRAINER_MODE_STORAGE_KEY,
    TRAINER_FEEDBACK_STORAGE_KEY,
    TRAINER_MEASURE_HIGHLIGHT_STORAGE_KEY,
    TRAINER_FUTURE_PREVIEW_STORAGE_KEY,
    TRAINER_FUTURE_DEPTH_STORAGE_KEY,
    TRAINER_CORRECT_HIGHLIGHT_STORAGE_KEY,
    TRAINER_PRACTICE_LH_STORAGE_KEY,
    TRAINER_PRACTICE_RH_STORAGE_KEY,
    TRAINER_PLAYBACK_LH_STORAGE_KEY,
    TRAINER_PLAYBACK_RH_STORAGE_KEY,
    TRAINER_AUDIO_HANDS_STORAGE_KEY,
    TRAINER_AUDIO_OTHER_STORAGE_KEY,
    TRAINER_AUDIO_INSTRUMENT_STORAGE_KEY,
    TRAINER_AUDIO_VIRTUAL_STORAGE_KEY,
    TRAINER_MIDIOUT_HANDS_STORAGE_KEY,
    TRAINER_MIDIOUT_OTHER_STORAGE_KEY,
    TRAINER_MIDIOUT_INSTRUMENT_STORAGE_KEY,
    TRAINER_MIDIOUT_VIRTUAL_STORAGE_KEY,
    TRAINER_INPUT_VELOCITY_STORAGE_KEY,
    TRAINER_LIVE_LOW_LATENCY_STORAGE_KEY,
    TRAINER_PIANO_QUALITY_STORAGE_KEY,
    TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY,
    FOLLOW_DYNAMIC_STORAGE_KEY,
    TRAINER_PIANO_VOL_STORAGE_KEY,
    TRAINER_MIDIOUT_VOL_STORAGE_KEY,
    TRAINER_MIDIIN_BOOST_STORAGE_KEY,
    TRAINER_ZOOM_STORAGE_KEY,
    NOTATION_LAYOUT_STORAGE_KEY,
    NOTE_SPACING_STORAGE_KEY,
    AUTO_BEAM_STORAGE_KEY,
    PDF_ZOOM_STORAGE_KEY,
    TRAINER_AUTOSCROLL_STORAGE_KEY,
    TRAINER_KEYBOARD_STORAGE_KEY,
    TRAINER_FULLSCREEN_ON_PLAY_STORAGE_KEY,
    HIDE_TOOLBAR_STORAGE_KEY,
    SETTINGS_DEBUG_STORAGE_KEY,
    VISUAL_PULSE_STORAGE_KEY,
    PLAY_COUNT_IN_STORAGE_KEY,
    RESUME_COUNT_IN_STORAGE_KEY,
    LOOP_COUNT_IN_STORAGE_KEY,
    METRONOME_VOL_STORAGE_KEY,
    METRONOME_MIDIOUT_STORAGE_KEY,
    ACCENTED_DOWNBEAT_STORAGE_KEY
];

// Ignore the retired synth setting during normal use and in new backups.
// Only an explicit reset or settings import replaces obsolete preferences.
const REPLACED_PREFERENCE_KEYS = [...RESETTABLE_PREFERENCE_KEYS, LEGACY_ENHANCED_PIANO_STORAGE_KEY, 'pt_lowLatencyPlaybackEnabled'];

function legacyPianoQuality(value) {
    if (value === true || value === 'true') return 'enhanced';
    if (value === false || value === 'false') return 'standard';
    return null;
}

function canonicalPianoQuality(value) {
    // Preserve the eight-layer choice from the earlier desktop download.
    return value === 'lossless' ? 'studio' : value;
}

function getStoredPianoQuality() {
    const quality = appLocalStorage.getItem(TRAINER_PIANO_QUALITY_STORAGE_KEY);
    if (quality !== null) return canonicalPianoQuality(quality);
    const legacy = appLocalStorage.getItem(LEGACY_ENHANCED_PIANO_STORAGE_KEY);
    return legacy === null ? null : legacyPianoQuality(legacy) ?? 'standard';
}

function normalizeLedCount(value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return 88;
    return clampToRange(Math.round(numericValue), INTEGER_PREFERENCE_RANGES[LED_COUNT_STORAGE_KEY]);
}

function normalizeLedMasterBrightness(value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return 70;
    return clampToRange(Math.round(numericValue), INTEGER_PREFERENCE_RANGES[LED_MASTER_BRIGHTNESS_STORAGE_KEY]);
}

function normalizeLedFuturePct(value, fallback) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return fallback;
    return clampToRange(Math.round(numericValue), PERCENT_RANGE);
}

function getStoredBool(key, fallback) {
    const value = appLocalStorage.getItem(key);
    if (value === null) return fallback;
    if (value === 'true') return true;
    if (value === 'false') return false;
    return fallback;
}

function getStoredNumber(key, fallback) {
    const value = Number(appLocalStorage.getItem(key));
    return Number.isFinite(value) ? value : fallback;
}

function getClampedNumber(key, defaultVal) {
    const raw = appLocalStorage.getItem(key);
    const num = raw === null || raw === '' ? defaultVal : Number(raw);
    return clampToRange(Number.isFinite(num) ? num : defaultVal, INTEGER_PREFERENCE_RANGES[key]);
}

function setStoredBool(key, value) {
    appLocalStorage.setItem(key, value ? 'true' : 'false');
}

function clearSavedPreferences() {
    appSessionStorage.replace({}, [SKIP_FIRST_RUN_ONCE_STORAGE_KEY]);
    appLocalStorage.replace({}, [...REPLACED_PREFERENCE_KEYS, FIRST_RUN_INIT_STORAGE_KEY]);
}

const HAND_ASSIGNMENT_PREFERENCE_KEY = /^pt_handAssignment_v1_[a-f0-9]{32}$/;
const SCORE_LOOP_PREFERENCE_KEY = /^pt_scoreLoop_v1_[a-f0-9]{32}$/;
const INSTRUMENT_VIEW_KEY = /^pt_visibleInstruments_v1_[a-f0-9]{32}$/;
const STAFF_DYNAMICS_KEY = /^pt_staffDynamics_v1_[a-f0-9]{32}$/;

function validInstrumentView(saved) {
    if (!Array.isArray(saved?.indices)) return false;
    const {mode = 'custom', indices} = saved;
    // Before the first Custom selection there may be no saved checkboxes.
    return ['practice-only', 'all-tracks', 'custom'].includes(mode) &&
        (mode !== 'custom' || indices.length > 0) &&
        indices.every(i => Number.isSafeInteger(i) && i >= 0) &&
        new Set(indices).size === indices.length;
}

function scoreLoopKey(identity) {
    return HAND_ASSIGNMENT_PREFERENCE_KEY.test(identity) ? 'pt_scoreLoop_v1_' + identity.slice(-32) : null;
}

function isValidScoreLoop(value) {
    return typeof value?.enabled === 'boolean' && Number.isSafeInteger(value.min) && value.min >= 1 &&
        Number.isSafeInteger(value.max) && value.max >= value.min;
}

function buildSettingsBackupPayload() {
    appLocalStorage.requireStorage();
    const settings = {};
    RESETTABLE_PREFERENCE_KEYS.forEach((key) => {
        const value = key === TRAINER_PIANO_QUALITY_STORAGE_KEY ? getStoredPianoQuality() : appLocalStorage.getItem(key);
        if (value !== null) settings[key] = value;
    });

    for (const key of appLocalStorage.keys()) {
        if (HAND_ASSIGNMENT_PREFERENCE_KEY.test(key) || SCORE_LOOP_PREFERENCE_KEY.test(key) ||
            INSTRUMENT_VIEW_KEY.test(key) || STAFF_DYNAMICS_KEY.test(key)) {
            settings[key] = appLocalStorage.getItem(key);
        }
    }

    appLocalStorage.requireStorage();
    return {
        version: 1,
        exportedAt: new Date().toISOString(),
        appVersion: APP_VERSION,
        settings
    };
}

function downloadSettingsBackup() {
    try {
        const payload = buildSettingsBackupPayload();
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeDate = new Date().toISOString().slice(0, 10);
        link.href = url;
        link.download = `Piano-Trainer-Settings-Backup-${safeDate}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    } catch (err) {
        console.warn('Settings backup export failed', err);
        window.alert(err.message || 'Could not export settings backup.');
    }
}

// Pure validation: never read/write storage or touch the score library here.
function validateSettingsBackupPayload(payload) {
    const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const owns = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
    if (!record(payload)) throw new Error('Settings backup must be a JSON object.');
    if (owns(payload, 'version') && payload.version !== 1) throw new Error('Unsupported settings backup version. Expected version 1 or an older unversioned backup.');
    if (owns(payload, 'version') && !owns(payload, 'settings')) throw new Error('Settings backup is missing its settings object. Use Import Library for score backups.');
    const raw = owns(payload, 'settings') ? payload.settings : payload;
    if (!record(raw)) throw new Error('Settings backup settings must be an object.');
    const normalized = {};
    const invalid = (key, expectation) => { throw new Error(`Invalid setting "${key}": ${expectation}. Nothing was imported.`); };
    const integer = (value, key) => {
        if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') invalid(key, 'expected a number');
        const n = Number(value);
        if (!Number.isInteger(n)) invalid(key, 'expected an integer');
        return n;
    };
    const enums = {
        [TRAINER_PIANO_QUALITY_STORAGE_KEY]: TRAINER_PIANO_QUALITIES,
        pt_notationLayout: ['auto-fit', 'score-breaks', 'single-line'],
        pt_noteSpacing: ['compact', 'standard', 'spacious'],
        pt_keyboardSize: ['fit', 'large'],
        pt_appearance: ['light', 'soft-light', 'dark'], pt_playerPianoType: PLAYER_PIANO_SIZES.map(String),
        pt_ledOutputMode: ['none', 'midi', 'wled'], pt_wledTransport: ['http-json', 'ddp'],
        pt_trainerMode: ['realtime', 'wait', 'follow'], pt_wledTransportWarningAccepted: ['0', '1']
    };
    const strings = ['pt_savedMidiInName', 'pt_savedMidiOutName', 'pt_savedMidiLightsName',
        'pt_savedMidiIn', 'pt_savedMidiOut', 'pt_savedMidiLights', 'pt_wledIp'];
    const booleans = [
        'pt_midiLedLowVelocity', 'pt_ledReverse', 'pt_ledBlackKeyColors', 'pt_wledDdpDebugEnabled', 'pt_feedbackEnabled',
        'pt_measureHighlightEnabled', 'pt_futurePreviewEnabled', 'pt_correctHighlightEnabled', 'pt_practiceLeft', 'pt_practiceRight',
        'pt_audioLeft', 'pt_audioRight', 'pt_audioHands', 'pt_audioOther', 'pt_audioInstrument', 'pt_audioVirtualKeyboard',
        'pt_midiOutHands', 'pt_midiOutOther', 'pt_midiOutInstrument', 'pt_midiOutVirtualKeyboard',
        'pt_inputVelocityEnabled', 'pt_liveLowLatencyMonitoringEnabled',
        'pt_expressivePlaybackEnabled', FOLLOW_DYNAMIC_STORAGE_KEY,
        AUTO_BEAM_STORAGE_KEY, 'pt_autoScroll', 'pt_virtualKeyboardVisible', 'pt_fullscreenOnPlay', HIDE_TOOLBAR_STORAGE_KEY, 'pt_debugEnabled',
        PLAY_COUNT_IN_STORAGE_KEY, RESUME_COUNT_IN_STORAGE_KEY, LOOP_COUNT_IN_STORAGE_KEY,
        'pt_visualPulseEnabled', 'pt_metronomeMidiOutEnabled', 'pt_accentedDownbeatEnabled'
    ];
    const jsonObject = (value, key) => {
        if (typeof value !== 'string') invalid(key, 'expected a JSON object encoded as text');
        let parsed;
        try { parsed = JSON.parse(value); } catch (_) { invalid(key, 'invalid JSON'); }
        if (!record(parsed)) invalid(key, 'expected a JSON object');
        return parsed;
    };
    // Earlier Enhanced piano backups used a checkbox. An explicit quality wins.
    if (owns(raw, LEGACY_ENHANCED_PIANO_STORAGE_KEY) && raw[LEGACY_ENHANCED_PIANO_STORAGE_KEY] !== null) {
        const quality = legacyPianoQuality(raw[LEGACY_ENHANCED_PIANO_STORAGE_KEY]);
        if (!quality) invalid(LEGACY_ENHANCED_PIANO_STORAGE_KEY, 'expected true or false');
        normalized[TRAINER_PIANO_QUALITY_STORAGE_KEY] = quality;
    }
    for (const key of RESETTABLE_PREFERENCE_KEYS) {
        if (!owns(raw, key) || raw[key] === null) continue; // Legacy null entries mean absent.
        const value = key === TRAINER_PIANO_QUALITY_STORAGE_KEY ? canonicalPianoQuality(raw[key]) : raw[key];
        if (owns(enums, key)) {
            if (!['string', 'number'].includes(typeof value) || !enums[key].includes(String(value))) invalid(key, 'unsupported choice');
            normalized[key] = String(value);
        } else if (owns(INTEGER_PREFERENCE_RANGES, key)) {
            normalized[key] = String(clampToRange(integer(value, key), INTEGER_PREFERENCE_RANGES[key]));
        } else if (strings.includes(key)) {
            if (typeof value !== 'string') invalid(key, 'expected text');
            normalized[key] = value;
        } else if (booleans.includes(key)) {
            if (![true, false, 'true', 'false'].includes(value)) invalid(key, 'expected true or false');
            normalized[key] = String(value);
        } else if (key === LED_PALETTE_STORAGE_KEY) {
            try { normalized[key] = JSON.stringify(parseLedPalette(value)); }
            catch { invalid(key, 'expected a palette of six-digit hex colors'); }
        } else if (key === LED_CALIBRATION_STORAGE_KEY) {
            const parsed = jsonObject(value, key), calibration = {};
            for (const [midi, offset] of Object.entries(parsed)) {
                if (!/^(0|[1-9]\d*)$/.test(midi) || Number(midi) > 127) invalid(key, 'invalid MIDI note key');
                calibration[midi] = clampToRange(integer(offset, key), LED_CALIBRATION_OFFSET_RANGE);
            }
            normalized[key] = JSON.stringify(calibration);
        } else invalid(key, 'no supported validation rule');
    }
    for (const key of Object.keys(raw).filter(key => HAND_ASSIGNMENT_PREFERENCE_KEY.test(key))) {
        if (raw[key] === null) continue;
        const saved = jsonObject(raw[key], key), assignment = {};
        if (!['mode', 'staff', 'voice', 'playAccompaniment', 'overrides'].some(field => owns(saved, field))) invalid(key, 'missing hand-assignment fields');
        if (owns(saved, 'mode')) {
            if (!['staff', 'voice'].includes(saved.mode)) invalid(key, 'unsupported assignment mode');
            assignment.mode = saved.mode;
        }
        if (owns(saved, 'playAccompaniment')) {
            if (typeof saved.playAccompaniment !== 'boolean') invalid(key, 'accompaniment must be true or false');
            assignment.playAccompaniment = saved.playAccompaniment;
        }
        for (const field of ['staff', 'voice']) if (owns(saved, field)) {
            if (!record(saved[field])) invalid(key, `${field} assignments must be an object`);
            const roles = {};
            for (const [id, role] of Object.entries(saved[field])) {
                if (!['left', 'right', 'accompaniment', 'ignore'].includes(role)) invalid(key, 'unsupported hand role');
                if (field === 'staff') {
                    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) invalid(key, 'invalid staff number');
                } else {
                    let pair; try { pair = JSON.parse(id); } catch (_) { invalid(key, 'invalid voice identity'); }
                    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(value => typeof value === 'string')) invalid(key, 'invalid voice identity');
                }
                roles[id] = role;
            }
            assignment[field] = roles;
        }
        if (owns(saved, 'overrides')) {
            if (!record(saved.overrides)) invalid(key, 'hand overrides must be an object');
            for (const [id, hand] of Object.entries(saved.overrides)) {
                if (hand !== 'left' && hand !== 'right') invalid(key, 'unsupported hand override');
                // Written measure and optional note indices follow the part and voice IDs.
                let location;
                try { location = JSON.parse(id); } catch { invalid(key, 'invalid hand override identity'); }
                if (!Array.isArray(location) || ![3, 4].includes(location.length) ||
                    !location.slice(0, 2).every(value => typeof value === 'string' && value.trim()) ||
                    !location.slice(2).every(index => Number.isSafeInteger(index) && index >= 0) ||
                    JSON.stringify(location) !== id) invalid(key, 'invalid hand override identity');
            }
            assignment.overrides = saved.overrides;
        }
        normalized[key] = JSON.stringify(assignment);
    }
    for (const key of Object.keys(raw).filter(key => STAFF_DYNAMICS_KEY.test(key))) {
        if (raw[key] === null) continue;
        if (![true, false, 'true', 'false'].includes(raw[key])) invalid(key, 'expected true or false');
        normalized[key] = String(raw[key]);
    }
    for (const key of Object.keys(raw).filter(key => INSTRUMENT_VIEW_KEY.test(key))) {
        if (raw[key] === null) continue;
        const saved = jsonObject(raw[key], key);
        if (!validInstrumentView(saved)) invalid(key, 'expected a track view and valid instrument indices');
        normalized[key] = JSON.stringify({ mode: saved.mode, indices: saved.indices });
    }
    for (const key of Object.keys(raw).filter(key => SCORE_LOOP_PREFERENCE_KEY.test(key))) {
        if (raw[key] === null) continue;
        const saved = jsonObject(raw[key], key);
        if (!isValidScoreLoop(saved)) invalid(key, 'expected a loop switch and ordered positive measure bounds');
        const { enabled, min, max } = saved;
        normalized[key] = JSON.stringify({ enabled, min, max });
    }
    if (!Object.keys(normalized).length) throw new Error('No supported settings found in backup. Nothing was imported.');
    return normalized;
}

function importSettingsBackupPayload(payload) {
    const normalizedSettings = validateSettingsBackupPayload(payload);

    appSessionStorage.replace({}, [SKIP_FIRST_RUN_ONCE_STORAGE_KEY]);
    appLocalStorage.replace({ ...normalizedSettings, [FIRST_RUN_INIT_STORAGE_KEY]: 'true' }, REPLACED_PREFERENCE_KEYS);
}

function handleSettingsBackupImportFile(file) {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        try {
            const payload = JSON.parse(String(reader.result || '{}'));
            importSettingsBackupPayload(payload);
            window.alert('Settings imported. The app will now reload to apply them.');
            window.location.reload();
        } catch (err) {
            console.warn('Settings backup import failed', err);
            window.alert(err.message || 'Could not import settings backup.');
        }
    };
    reader.onerror = () => window.alert('Could not read settings backup. Nothing was imported.');
    reader.onabort = () => window.alert('Settings backup reading was cancelled. Nothing was imported.');
    reader.readAsText(file);
}


function normalizeMidiChannel(value, fallback = 1) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return fallback;
    return clampToRange(Math.round(numericValue), INTEGER_PREFERENCE_RANGES[MIDI_OUT_CHANNEL_STORAGE_KEY]);
}

function normalizeMidiInputChannel(value, fallback = 0) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return fallback;
    if (numericValue <= 0) return 0;
    return normalizeMidiChannel(numericValue, fallback);
}

seedFirstRunDefaults();

AppState.midiInChannel = normalizeMidiInputChannel(appLocalStorage.getItem(MIDI_IN_CHANNEL_STORAGE_KEY), 0);
AppState.midiOutChannel = normalizeMidiChannel(appLocalStorage.getItem(MIDI_OUT_CHANNEL_STORAGE_KEY), 1);
AppState.midiLightsChannel = normalizeMidiChannel(appLocalStorage.getItem(MIDI_LIGHTS_CHANNEL_STORAGE_KEY), 1);

AppState.midiLedLowVelocity = getStoredBool(MIDI_LED_LOW_VELOCITY_STORAGE_KEY, false);
AppState.ledReverse = getStoredBool(LED_REVERSE_STORAGE_KEY, false);
AppState.inputVelocityEnabled = true;
AppState.liveLowLatencyMonitoringEnabled = true;
const storedPianoQuality = getStoredPianoQuality() ?? DEFAULT_PREFERENCES.pianoQuality;
AppState.pianoQuality = TRAINER_PIANO_QUALITIES.includes(storedPianoQuality) ? storedPianoQuality : 'standard';
AppState.expressivePlaybackEnabled = getStoredBool(TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY, false);
AppState.followDynamicEnabled = getStoredBool(FOLLOW_DYNAMIC_STORAGE_KEY, false);
setStoredBool(TRAINER_INPUT_VELOCITY_STORAGE_KEY, true);
setStoredBool(TRAINER_LIVE_LOW_LATENCY_STORAGE_KEY, true);


