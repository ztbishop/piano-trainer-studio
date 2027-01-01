(function() {
    try {
        window.__PT_DEBUG_BOOT__ = (window.__PT_DEBUG_BOOT__ || 0) + 1;
    } catch (e) {}
})();


// trainer-core.js
// Central trainer orchestration, score render lifecycle coordination, and playback scheduling.
// This file remains the integration layer while repeat/jump timing and metronome behavior are being stabilized.

// State and persisted preference helpers now load from js/trainer-state.js.
// Keep trainer-core.js focused on orchestration and cross-module coordination.

// IMPORTANT:
// For rendering, pass original .mxl files directly to OSMD.
// Do NOT substitute normalized XML as the render source for .mxl.
// Normalized XML may still be used for other features, but not render.

// ===== Boot + persisted preferences =====

function getDefaultStaffAssignment() {
    const stavesCount = osmd?.GraphicSheet?.MeasureList?.[0]?.length || 2;
    return {
        left: stavesCount > 1 ? 2 : null,
        right: 1
    };
}

function parseStaffAssignmentValue(value) {
    if (value === '' || value === '-' || value == null) return null;
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatStaffAssignmentValue(value) {
    const parsed = parseStaffAssignmentValue(value);
    return parsed == null ? '' : String(parsed);
}

function getAssignedHandRoleForStaff(staffId) {
    if (window.HandAssignment?.ready()) return HandAssignment.roleForStaff(staffId);
    const sid = Number(staffId);
    if (!Number.isFinite(sid)) return null;
    if (sid === Number(AppState.hands.right)) return 'right';
    if (sid === Number(AppState.hands.left)) return 'left';
    return null;
}

function cloneModeRoutingState(state, fallback) {
    return {
        left: state?.left ?? fallback.left,
        right: state?.right ?? fallback.right
    };
}

function normalizeFollowModeSettings() {
    // Practice the left hand, the right hand or both. Score playback covers the hand(s)
    // that are not practiced, so with both practiced only the accompaniment role plays.
    // At least one hand stays selected; the right hand is the fallback.
    const follow = AppState.modeSettings.follow;
    const left = !!follow.practice.left;
    const right = !!follow.practice.right || !left;
    follow.practice.left = left;
    follow.practice.right = right;
    follow.playback.left = !left;
    follow.playback.right = !right;
}

function getCurrentModeSettings() {
    const modeKey = AppState.mode === 'wait' ? 'wait' : (AppState.mode === 'follow' ? 'follow' : 'realtime');
    if (!AppState.modeSettings[modeKey]) {
        AppState.modeSettings[modeKey] = {
            practice: { left: true, right: true },
            playback: { left: true, right: true }
        };
    }
    if (modeKey === 'follow') normalizeFollowModeSettings();
    return AppState.modeSettings[modeKey];
}

function syncActiveHandStateFromMode() {
    const settings = getCurrentModeSettings();
    if (AppState.practice.left !== !!settings.practice.left || AppState.practice.right !== !!settings.practice.right) {
        globalThis.PracticeHistory?.interrupt();
    }
    AppState.practice.left = !!settings.practice.left;
    AppState.practice.right = !!settings.practice.right;
    AppState.playback.left = !!settings.playback.left;
    AppState.playback.right = !!settings.playback.right;
    window.InstrumentVisibility?.sync();
}

function setFollowPracticeHands(left, right) {
    const follow = AppState.modeSettings.follow;
    follow.practice.left = !!left;
    follow.practice.right = !!right;
    normalizeFollowModeSettings();
    if (AppState.mode === 'follow') syncActiveHandStateFromMode();
}


function applyPersistedTrainerAndSettingsPreferences() {
    AppState.mode = appLocalStorage.getItem(TRAINER_MODE_STORAGE_KEY) || 'realtime';
    AppState.feedbackEnabled = getStoredBool(TRAINER_FEEDBACK_STORAGE_KEY, true);
    AppState.measureHighlightEnabled = getStoredBool(TRAINER_MEASURE_HIGHLIGHT_STORAGE_KEY, false);
    AppState.futurePreviewEnabled = getStoredBool(TRAINER_FUTURE_PREVIEW_STORAGE_KEY, true);
    AppState.futurePreviewDepth = 1;
    AppState.correctHighlightEnabled = getStoredBool(TRAINER_CORRECT_HIGHLIGHT_STORAGE_KEY, true);
    syncActiveHandStateFromMode();
    AppState.audioEnabled.hands = getStoredBool(TRAINER_AUDIO_HANDS_STORAGE_KEY, true);
    AppState.audioEnabled.other = getStoredBool(TRAINER_AUDIO_OTHER_STORAGE_KEY, false);
    AppState.audioEnabled.instrument = getStoredBool(TRAINER_AUDIO_INSTRUMENT_STORAGE_KEY, false);
    AppState.audioEnabled.virtual = getStoredBool(TRAINER_AUDIO_VIRTUAL_STORAGE_KEY, true);
    AppState.midiOutEnabled.hands = getStoredBool(TRAINER_MIDIOUT_HANDS_STORAGE_KEY, false);
    AppState.midiOutEnabled.other = getStoredBool(TRAINER_MIDIOUT_OTHER_STORAGE_KEY, false);
    AppState.midiOutEnabled.instrument = getStoredBool(TRAINER_MIDIOUT_INSTRUMENT_STORAGE_KEY, false);
    AppState.midiOutEnabled.virtual = getStoredBool(TRAINER_MIDIOUT_VIRTUAL_STORAGE_KEY, false);
    AppState.midiOutVolume = getClampedNumber(TRAINER_MIDIOUT_VOL_STORAGE_KEY, 65);
    AppState.midiInBoost = getClampedNumber(TRAINER_MIDIIN_BOOST_STORAGE_KEY, 100);
    AppState.inputVelocityEnabled = true;
    AppState.liveLowLatencyMonitoringEnabled = true;
    AppState.expressivePlaybackEnabled = getStoredBool(TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY, false);
    resetFollowDynamicState();
    syncExpressionControls();
    setStoredBool(TRAINER_INPUT_VELOCITY_STORAGE_KEY, true);
    setStoredBool(TRAINER_LIVE_LOW_LATENCY_STORAGE_KEY, true);
    AppState.visualPulseEnabled = getStoredBool(VISUAL_PULSE_STORAGE_KEY, true);
    AppState.accentedDownbeatEnabled = getStoredBool(ACCENTED_DOWNBEAT_STORAGE_KEY, true);
    AppState.playCountInEnabled = getStoredBool(PLAY_COUNT_IN_STORAGE_KEY, true);
    AppState.resumeCountInEnabled = getStoredBool(RESUME_COUNT_IN_STORAGE_KEY, true);
    AppState.loopCountInEnabled = getStoredBool(LOOP_COUNT_IN_STORAGE_KEY, true);
    AppState.metronomeMidiOutEnabled = getStoredBool(METRONOME_MIDIOUT_STORAGE_KEY, false);

    const realtimeRadio = document.getElementById('mode-realtime');
    const waitRadio = document.getElementById('mode-wait');
    const followRadio = document.getElementById('mode-follow');
    if (AppState.mode === 'wait') {
        if (waitRadio) waitRadio.checked = true;
    } else if (AppState.mode === 'follow') {
        if (followRadio) followRadio.checked = true;
    } else {
        if (realtimeRadio) realtimeRadio.checked = true;
    }

    const feedbackCheckbox = document.getElementById('check-feedback');
    if (feedbackCheckbox) feedbackCheckbox.checked = AppState.feedbackEnabled;
    document.getElementById('check-measure-highlight').checked = AppState.measureHighlightEnabled;

    const futurePreviewCheckbox = document.getElementById('check-future-preview');
    if (futurePreviewCheckbox) futurePreviewCheckbox.checked = AppState.futurePreviewEnabled;

    const correctHighlightCheckbox = document.getElementById('check-correct-highlight');
    if (correctHighlightCheckbox) correctHighlightCheckbox.checked = AppState.correctHighlightEnabled;

    const practiceLeftCheckbox = document.getElementById('practice-lh');
    if (practiceLeftCheckbox) practiceLeftCheckbox.checked = AppState.practice.left;

    const practiceRightCheckbox = document.getElementById('practice-rh');
    if (practiceRightCheckbox) practiceRightCheckbox.checked = AppState.practice.right;

    const playbackLeftCheckbox = document.getElementById('enable-staff-lh');
    if (playbackLeftCheckbox) playbackLeftCheckbox.checked = AppState.playback.left;

    const playbackRightCheckbox = document.getElementById('enable-staff-rh');
    if (playbackRightCheckbox) playbackRightCheckbox.checked = AppState.playback.right;

    const audioHandsCheckbox = document.getElementById('enable-hand-staves');
    if (audioHandsCheckbox) audioHandsCheckbox.checked = AppState.audioEnabled.hands;

    const audioOtherCheckbox = document.getElementById('enable-other');
    if (audioOtherCheckbox) audioOtherCheckbox.checked = AppState.audioEnabled.other;

    const audioInstrumentCheckbox = document.getElementById('enable-instrument');
    if (audioInstrumentCheckbox) audioInstrumentCheckbox.checked = AppState.audioEnabled.instrument;
    syncMidiInBoostUi();

    const audioVirtualCheckbox = document.getElementById('enable-virtual-keyboard');
    if (audioVirtualCheckbox) audioVirtualCheckbox.checked = AppState.audioEnabled.virtual;

    const midiOutHandsCheckbox = document.getElementById('enable-midiout-hand-staves');
    if (midiOutHandsCheckbox) midiOutHandsCheckbox.checked = AppState.midiOutEnabled.hands;

    const midiOutOtherCheckbox = document.getElementById('enable-midiout-other');
    if (midiOutOtherCheckbox) midiOutOtherCheckbox.checked = AppState.midiOutEnabled.other;

    const midiOutInstrumentCheckbox = document.getElementById('enable-midiout-instrument');
    if (midiOutInstrumentCheckbox) midiOutInstrumentCheckbox.checked = AppState.midiOutEnabled.instrument;

    const midiOutVirtualCheckbox = document.getElementById('enable-midiout-virtual-keyboard');
    if (midiOutVirtualCheckbox) midiOutVirtualCheckbox.checked = AppState.midiOutEnabled.virtual;


    const pianoVolume = getClampedNumber(TRAINER_PIANO_VOL_STORAGE_KEY, 80);
    updatePianoVolume(pianoVolume);

    const midiOutVolume = getClampedNumber(TRAINER_MIDIOUT_VOL_STORAGE_KEY, 65);
    updateMidiOutVolume(midiOutVolume, { save: false });

    const midiInBoost = getClampedNumber(TRAINER_MIDIIN_BOOST_STORAGE_KEY, 100);
    updateMidiInBoost(midiInBoost, { save: false });

    const zoomPercent = getClampedNumber(TRAINER_ZOOM_STORAGE_KEY, 100);
    if (appLocalStorage.getItem(TRAINER_ZOOM_STORAGE_KEY) === null || appLocalStorage.getItem(TRAINER_ZOOM_STORAGE_KEY) === '') {
        appLocalStorage.setItem(TRAINER_ZOOM_STORAGE_KEY, String(zoomPercent));
    }
    syncZoomControls(zoomPercent);
    setNotationLayout(appLocalStorage.getItem(NOTATION_LAYOUT_STORAGE_KEY));
    setNoteSpacing(appLocalStorage.getItem(NOTE_SPACING_STORAGE_KEY));
    autoBeam.checked = getStoredBool(AUTO_BEAM_STORAGE_KEY, DEFAULT_PREFERENCES.autoBeam);
    applyZoom(zoomPercent, { save: false });
    globalThis.CompanionPDF?.loadZoom();

    const autoScrollCheckbox = document.getElementById('check-autoscroll');
    if (autoScrollCheckbox) autoScrollCheckbox.checked = getStoredBool(TRAINER_AUTOSCROLL_STORAGE_KEY, true);

    const keyboardCheckbox = document.getElementById('check-keyboard');
    const keyboardVisible = getStoredBool(TRAINER_KEYBOARD_STORAGE_KEY, true);
    if (keyboardCheckbox) keyboardCheckbox.checked = keyboardVisible;
    const keyboardContainer = document.getElementById('virtual-keyboard-container');
    if (keyboardContainer) keyboardContainer.classList.toggle('hidden', !keyboardVisible);

    AppState.fullscreenOnPlay = getStoredBool(TRAINER_FULLSCREEN_ON_PLAY_STORAGE_KEY, false);
    const fullscreenOnPlayCheckbox = document.getElementById('check-fullscreen-on-play');
    if (fullscreenOnPlayCheckbox) fullscreenOnPlayCheckbox.checked = AppState.fullscreenOnPlay;
    document.getElementById('check-hide-toolbar').checked = getStoredBool(HIDE_TOOLBAR_STORAGE_KEY, false);
    syncFullscreenUi();

    const debugEnabled = getStoredBool(SETTINGS_DEBUG_STORAGE_KEY, false);
    setDebugEnabled(debugEnabled, { clearHistory: !debugEnabled, logChange: false, reason: 'startup-persisted' });

    const visualPulseCheckbox = document.getElementById('check-visual-pulse');
    if (visualPulseCheckbox) visualPulseCheckbox.checked = AppState.visualPulseEnabled;

    const accentedDownbeatCheckbox = document.getElementById('check-accented-downbeat');
    if (accentedDownbeatCheckbox) accentedDownbeatCheckbox.checked = AppState.accentedDownbeatEnabled;

    const loopCountInCheckbox = document.getElementById('check-loop-countin');
    if (loopCountInCheckbox) loopCountInCheckbox.checked = AppState.loopCountInEnabled;
    document.getElementById('check-play-countin').checked = AppState.playCountInEnabled;
    document.getElementById('check-resume-countin').checked = AppState.resumeCountInEnabled;

    const metronomeMidiOutCheckbox = document.getElementById('check-metronome-midiout');
    if (metronomeMidiOutCheckbox) metronomeMidiOutCheckbox.checked = AppState.metronomeMidiOutEnabled;

    const metronomeVolume = getClampedNumber(METRONOME_VOL_STORAGE_KEY, 25);
    updateMetroVolume(metronomeVolume, { save: false });
    syncTempoMetronomeDependentUi();
}

function restoreDefaultPreferences({ reloadDevices = true } = {}) {
    try { clearSavedPreferences(); } catch (error) { window.alert(error.message); return; }

    if (AppState.isPlaying || AppState.countInActive || playbackStartPending) pausePlaybackFromToolbar();
    AppState.expressivePlaybackEnabled = DEFAULT_PREFERENCES.expressivePlaybackEnabled;
    setStoredBool(TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY, AppState.expressivePlaybackEnabled);
    AppState.followDynamicEnabled = false;
    resetFollowDynamicState();
    syncExpressionControls();
    AppState.pianoQuality = DEFAULT_PREFERENCES.pianoQuality;
    syncPianoQualitySelection();
    syncPianoSound();

    AppState.mode = 'realtime';
    const realtimeRadio = document.getElementById('mode-realtime');
    const waitRadio = document.getElementById('mode-wait');
    if (realtimeRadio) realtimeRadio.checked = true;
    if (waitRadio) waitRadio.checked = false;

    AppState.feedbackEnabled = true;
    const feedbackCheckbox = document.getElementById('check-feedback');
    if (feedbackCheckbox) feedbackCheckbox.checked = true;
    AppState.measureHighlightEnabled = false;
    document.getElementById('check-measure-highlight').checked = false;
    GeometryEngine.renderMeasureHighlight();

    AppState.futurePreviewEnabled = true;
    const futurePreviewCheckbox = document.getElementById('check-future-preview');
    if (futurePreviewCheckbox) futurePreviewCheckbox.checked = true;

    AppState.correctHighlightEnabled = true;
    const correctHighlightCheckbox = document.getElementById('check-correct-highlight');
    if (correctHighlightCheckbox) correctHighlightCheckbox.checked = true;

    AppState.futurePreviewDepth = 1;

    AppState.modeSettings.realtime = { practice: { left: true, right: true }, playback: { left: true, right: true } };
    AppState.modeSettings.wait = { practice: { left: true, right: true }, playback: { left: false, right: false } };
    AppState.modeSettings.follow = { practice: { left: false, right: true }, playback: { left: true, right: false } };
    syncActiveHandStateFromMode();
    const practiceLeftCheckbox = document.getElementById('practice-lh');
    if (practiceLeftCheckbox) practiceLeftCheckbox.checked = true;
    const practiceRightCheckbox = document.getElementById('practice-rh');
    if (practiceRightCheckbox) practiceRightCheckbox.checked = true;

    AppState.audioEnabled.hands = true;
    AppState.audioEnabled.other = false;
    AppState.audioEnabled.instrument = false;
    AppState.audioEnabled.virtual = true;
    const playbackLeftCheckbox = document.getElementById('enable-staff-lh');
    if (playbackLeftCheckbox) playbackLeftCheckbox.checked = AppState.playback.left;
    const playbackRightCheckbox = document.getElementById('enable-staff-rh');
    if (playbackRightCheckbox) playbackRightCheckbox.checked = AppState.playback.right;
    const audioHandsCheckbox = document.getElementById('enable-hand-staves');
    if (audioHandsCheckbox) audioHandsCheckbox.checked = true;
    const audioOtherCheckbox = document.getElementById('enable-other');
    if (audioOtherCheckbox) audioOtherCheckbox.checked = false;
    const audioInstrumentCheckbox = document.getElementById('enable-instrument');
    if (audioInstrumentCheckbox) audioInstrumentCheckbox.checked = false;
    const audioVirtualCheckbox = document.getElementById('enable-virtual-keyboard');
    if (audioVirtualCheckbox) audioVirtualCheckbox.checked = true;
    updateMidiInBoost(getClampedNumber(TRAINER_MIDIIN_BOOST_STORAGE_KEY, 100));
    syncMidiInBoostUi();

    AppState.midiOutEnabled.hands = false;
    AppState.midiOutEnabled.other = false;
    AppState.midiOutEnabled.instrument = false;
    AppState.midiOutEnabled.virtual = false;
    const midiOutHandsCheckbox = document.getElementById('enable-midiout-hand-staves');
    if (midiOutHandsCheckbox) midiOutHandsCheckbox.checked = false;
    const midiOutOtherCheckbox = document.getElementById('enable-midiout-other');
    if (midiOutOtherCheckbox) midiOutOtherCheckbox.checked = false;
    const midiOutInstrumentCheckbox = document.getElementById('enable-midiout-instrument');
    if (midiOutInstrumentCheckbox) midiOutInstrumentCheckbox.checked = false;
    const midiOutVirtualCheckbox = document.getElementById('enable-midiout-virtual-keyboard');
    if (midiOutVirtualCheckbox) midiOutVirtualCheckbox.checked = false;

    updatePianoVolume(80);
    setNotationLayout('auto-fit');
    setNoteSpacing('standard');
    autoBeam.checked = DEFAULT_PREFERENCES.autoBeam;
    applyZoom(100);
    globalThis.CompanionPDF?.loadZoom();

    const autoScrollCheckbox = document.getElementById('check-autoscroll');
    if (autoScrollCheckbox) autoScrollCheckbox.checked = true;

    const keyboardCheckbox = document.getElementById('check-keyboard');
    if (keyboardCheckbox) keyboardCheckbox.checked = true;
    const keyboardContainer = document.getElementById('virtual-keyboard-container');
    if (keyboardContainer) keyboardContainer.classList.remove('hidden');
    globalThis.PracticeUI?.resetKeySize();

    AppState.visualPulseEnabled = true;
    const visualPulseCheckbox = document.getElementById('check-visual-pulse');
    if (visualPulseCheckbox) visualPulseCheckbox.checked = true;

    AppState.accentedDownbeatEnabled = true;
    const accentedDownbeatCheckbox = document.getElementById('check-accented-downbeat');
    if (accentedDownbeatCheckbox) accentedDownbeatCheckbox.checked = true;

    AppState.playCountInEnabled = true;
    AppState.resumeCountInEnabled = true;
    document.getElementById('check-play-countin').checked = true;
    document.getElementById('check-resume-countin').checked = true;
    AppState.loopCountInEnabled = true;
    const loopCountInCheckbox = document.getElementById('check-loop-countin');
    if (loopCountInCheckbox) loopCountInCheckbox.checked = true;

    AppState.metronomeMidiOutEnabled = false;
    const metronomeMidiOutCheckbox = document.getElementById('check-metronome-midiout');
    if (metronomeMidiOutCheckbox) metronomeMidiOutCheckbox.checked = false;

    updateMetroVolume(25, { save: true });
    syncTempoMetronomeDependentUi();

    setDebugEnabled(false, { clearHistory: true, logChange: false, reason: 'reset-defaults' });

    setPlayerPianoType(88);
    setLedCount(88);
    setLedMasterBrightness(25);
    setLedFuture1BrightnessPct(1);
    setLedFuture2BrightnessPct(1);
    setLedBlackKeyColors(false);
    applyLedPalette(DEFAULT_LED_PALETTE, { save: false });
    resetAllLedCalibration();

    setWledIp('');
    setLedOutputMode('none');

    const midiInSelect = document.getElementById('midi-in');
    if (midiInSelect) {
        midiInSelect.value = 'none';
        midiInSelect.dispatchEvent(new Event('change'));
    }

    const midiOutSelect = document.getElementById('midi-out');
    if (midiOutSelect) {
        midiOutSelect.value = 'none';
        midiOutSelect.dispatchEvent(new Event('change'));
    }
    const midiOutChannelSelect = document.getElementById('midi-out-channel');
    if (midiOutChannelSelect) {
        midiOutChannelSelect.value = '1';
        midiOutChannelSelect.dispatchEvent(new Event('change'));
    }

    const midiLightsSelect = document.getElementById('midi-lights');
    if (midiLightsSelect) {
        midiLightsSelect.value = 'none';
        midiLightsSelect.dispatchEvent(new Event('change'));
    }
    const midiLightsChannelSelect = document.getElementById('midi-lights-channel');
    if (midiLightsChannelSelect) {
        midiLightsChannelSelect.value = '1';
        midiLightsChannelSelect.dispatchEvent(new Event('change'));
    }

    const defaults = getDefaultStaffAssignment();
    const assignLeft = document.getElementById('assign-lh');
    if (assignLeft) assignLeft.value = formatStaffAssignmentValue(defaults.left);
    const assignRight = document.getElementById('assign-rh');
    if (assignRight) assignRight.value = formatStaffAssignmentValue(defaults.right);
    syncHandAssignmentFromControls();

    applyModeSettings();
    syncLedBrightnessControls();
    syncLedOutputModeControls();
    renderLooper();
    renderVirtualKeyboard();
    positionLedCalibrationPanel();

    if (reloadDevices) {
        populateMIDIDevices();
    }
}

// LED helpers, simulator, hardware protocol, and WLED transport now live in js/led.js.

// ==========================================
// INITIALIZE AUDIO ENGINES
// ==========================================

// ===== Score renderer + transport primitives =====

// OSMD 3 assigns directions to their containing measure. A segno at the very
// end of a full bar starts the next bar, and To Coda at beat one ends the
// previous one. Move the original directions only for a complete, matched
// D.S. al Coda with both boundary placements and no competing instructions.
function alignDalSegnoDirections(part, bars) {
    if (part.querySelector('offset, repeat, ending, barline > segno, barline > coda') ||
        part.querySelectorAll('sound').length !== 4) return false;
    const directions = part.querySelectorAll('direction');
    if (directions.length !== 4) return false;
    const [segno, toCoda, jump, coda] = directions;
    const ids = [];
    for (const [i, name] of ['segno', 'tocoda', 'dalsegno', 'coda'].entries()) {
        const direction = directions[i];
        const type = direction.querySelector(':scope > direction-type');
        const sound = direction.querySelector(':scope > sound');
        const id = sound?.getAttribute(name);
        if (!id?.trim() || sound.attributes.length !== 1 || sound.childElementCount ||
            direction.childElementCount !== 2 || type?.childElementCount !== 1) return false;
        ids.push(id);
    }
    if (ids[0] !== ids[2] || ids[1] !== ids[3] ||
        !segno.querySelector('direction-type > segno') || !coda.querySelector('direction-type > coda') ||
        toCoda.querySelector('direction-type > words')?.textContent.trim() !== 'To Coda' ||
        jump.querySelector('direction-type > words')?.textContent.trim() !== 'D.S. al Coda') return false;
    const [start, exit, back, tail] = Array.from(directions, d => bars.indexOf(d.parentElement));
    if (start < 0 || start + 1 >= exit - 1 || exit >= back || tail !== back + 1 ||
        segno.nextElementSibling || toCoda.previousElementSibling ||
        jump.nextElementSibling || coda.previousElementSibling) return false;
    bars[start + 1].querySelector('note').before(segno);
    bars[exit - 1].querySelector('note:last-of-type').after(toCoda);
    return true;
}

// The reader hook runs on OSMD's own copy, including after MXL unpack.
// Only infer bar boundaries for a single staff in a simple, steady meter.
function preserveMeasureBoundaries(xml) {
    if (typeof xml !== 'string') return xml;
    const blank = /<measure(?:\s[^>]*)?(?:\/>|>\s*<\/measure\s*>)/.test(xml);
    const dalSegno = /\bdalsegno\s*=/.test(xml) && /\btocoda\s*=/.test(xml);
    if (!blank && !dalSegno) return xml;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const root = doc.documentElement;
    if (root.nodeName !== 'score-partwise' || root.namespaceURI || doc.querySelector('parsererror')) return xml;
    const parts = root.querySelectorAll(':scope > part');
    if (parts.length !== 1) return xml;
    const part = parts[0], bars = Array.from(part.querySelectorAll(':scope > measure'));
    if (bars.length < 3 || part.querySelector('measure-style, backup, forward, grace, [implicit="yes"], [non-controlling="yes"]') ||
        part.querySelectorAll('attributes > time').length !== 1 ||
        part.querySelectorAll('attributes > divisions').length !== 1 ||
        Array.from(part.querySelectorAll('staves, staff')).some(s => s.textContent.trim() !== '1')) return xml;
    const time = bars[0].querySelector('attributes > time');
    if (time?.children.length !== 2 || time.hasAttribute('number')) return xml;
    const divisions = Number(bars[0].querySelector('attributes > divisions')?.textContent);
    const beats = Number(time.querySelector('beats')?.textContent);
    const unit = Number(time.querySelector('beat-type')?.textContent);
    const duration = 4 * divisions * beats / unit;
    if (![divisions, beats, unit, duration].every(n => Number.isSafeInteger(n) && n > 0) ||
        !Number.isInteger(Math.log2(unit))) return xml;

    function fullBar(bar) {
        let length = 0, last = 0;
        for (const note of bar.querySelectorAll(':scope > note')) {
            const n = Number(note.querySelector('duration')?.textContent);
            if (!Number.isSafeInteger(n) || n <= 0) return false;
            if (note.querySelector('chord')) {
                if (n > last) return false;
            } else {
                last = n;
                length += n;
            }
        }
        return length === duration;
    }

    if (dalSegno) {
        return bars.every(fullBar) && alignDalSegnoDirections(part, bars)
            ? new XMLSerializer().serializeToString(doc) : xml;
    }

    // OSMD 3 gives a wholly empty measure zero duration. A hidden full-bar
    // rest preserves the silence without introducing a visible or graded note.
    let changed = false;
    for (let i = 1; i < bars.length - 1; i++) {
        const bar = bars[i];
        if (bar.childElementCount || bar.textContent.trim() ||
            !fullBar(bars[i-1]) || !fullBar(bars[i+1])) continue;
        const rest = doc.createElement('note');
        rest.setAttribute('print-object', 'no');
        rest.innerHTML = '<rest measure="yes"/><duration>' + duration + '</duration>';
        bar.append(rest);
        changed = true;
    }
    return changed ? new XMLSerializer().serializeToString(doc) : xml;
}

function createScoreRenderer(container) {
    const renderer = new opensheetmusicdisplay.OpenSheetMusicDisplay(container, {
        onXMLRead: xml => preserveMeasureBoundaries(preserveHiddenRestTiming(xml)),
        followCursor: false, // The notation pane owns scrolling, including barline turns.
        autoResize: false,
        drawTitle: true,
        cursorsOptions: [{ type: 0, color: '#4DAEEA', alpha: 0.4, follow: true }]
    });
    // Match 1.9.7. OSMD 3's cross-staff curve runs through the rising heads
    // in Mozart K.397 m53. Keep ordinary slurs and the source data intact.
    renderer.EngravingRules.RenderSlursAcrossStaves = false;
    return renderer;
}
let osmd = createScoreRenderer('osmd-container');

// OSMD 3 selects the correct start for each pass, but on pass one it
// continues through the adjacent 2,3 ending before taking the only repeat.
// Use the first ending's own closing instruction as the playback jump.
const playbackEndingJumps = new WeakMap();
function getPlaybackEndingJumps(sheet) {
    if (playbackEndingJumps.has(sheet)) return playbackEndingJumps.get(sheet);
    const jumps = [];
    for (const repeat of sheet.Repetitions) {
        const back = repeat.BackwardJumpInstructions;
        if (repeat.FromWords || repeat.SkipRepetition || repeat.UserNumberOfRepetitions !== 3 ||
            back.length !== 1 || back[0].Times !== 3 || repeat.EndingParts.length !== 2) continue;
        const [first, last] = repeat.EndingParts;
        const end = back[0].measureIndex;
        if (first.endingIndices.join(',') !== '1' || last.endingIndices.join(',') !== '2,3' ||
            repeat.StartIndex >= end - 1 || first.part.StartIndex !== end - 1 || first.part.EndIndex !== end - 1 ||
            last.part.StartIndex !== end || last.part.EndIndex !== end) continue;
        const measure = sheet.SourceMeasures[end - 1];
        const instructions = measure.LastRepetitionInstructions;
        if (instructions.length !== 1 || measure.endsWithLineRepetition()) continue;
        const marker = instructions[0];
        if (marker.parentRepetition === repeat && marker.type === opensheetmusicdisplay.RepetitionInstructionEnum.Ending) {
            jumps.push({back, marker});
        }
    }
    playbackEndingJumps.set(sheet, jumps);
    return jumps;
}

// OSMD clears its previous sheet during load. Keep that renderer and its live
// iterator untouched until the replacement has also engraved successfully.
function prepareReplacement() {
    const previous = document.getElementById('osmd-container');
    const next = previous.cloneNode(false);
    const renderer = createScoreRenderer(next);
    function copyLayout() {
        for (const key of ['SheetMaximumWidth', 'RenderSingleHorizontalStaffline',
            'NewSystemAtXMLNewSystemAttribute', 'NewSystemAtXMLNewPageAttribute', 'VoiceSpacingMultiplierVexflow']) {
            renderer.EngravingRules[key] = osmd.EngravingRules[key];
        }
    }
    copyLayout();
    function install(resetSession) {
        copyLayout();
        const current = osmd;
        const stage = document.getElementById('score-stage');
        const area = document.getElementById('music-area');
        const divider = document.getElementById('pdf-divider');
        const split = stage.classList.contains('pdf-split');
        const {scrollLeft, scrollTop} = area;
        const authored = AppState.authoredSystemsActive;
        const scrolling = area.classList.contains('measure-scroll');
        // Render synchronously at the actual post-replacement width, before paint.
        if (split) {
            stage.classList.remove('pdf-split');
            divider.hidden = true;
        }
        previous.replaceWith(next);
        osmd = renderer;
        let width;
        try {
            width = engraveScore();
            if (!renderer.GraphicSheet?.MeasureList[0]?.length || !renderer.cursor?.Iterator ||
                renderer.cursor.Iterator.EndReached) throw Error('This score has no playable measures.');
        } catch (error) {
            osmd = current;
            next.replaceWith(previous);
            if (split) {
                stage.classList.add('pdf-split');
                divider.hidden = false;
            }
            AppState.authoredSystemsActive = authored;
            area.classList.toggle('measure-scroll', scrolling);
            area.scrollTo(scrollLeft, scrollTop);
            throw error;
        }
        resetSession();
        refreshRenderedGeometry(width);
    }
    return {renderer, install};
}

const FOLLOW_ME_TONE_LATENCY_PROFILE = Object.freeze({
    lookAhead: 0.005,
    updateInterval: 0.005,
    latencyHint: 0.001
});

function getToneContextHandle() {
    try {
        return typeof Tone?.getContext === 'function' ? Tone.getContext() : Tone?.context;
    } catch (_) {
        return null;
    }
}

function captureToneLatencyProfile() {
    const ctx = getToneContextHandle();
    return {
        lookAhead: Number.isFinite(Number(ctx?.lookAhead)) ? Number(ctx.lookAhead) : null,
        updateInterval: Number.isFinite(Number(ctx?.updateInterval)) ? Number(ctx.updateInterval) : null,
        latencyHint: ctx?.latencyHint ?? null
    };
}

const DEFAULT_TONE_LATENCY_PROFILE = captureToneLatencyProfile();

function applyToneLatencyProfileForMode(mode = AppState.mode) {
    const ctx = getToneContextHandle();
    if (!ctx) return;

    const useFollowProfile = mode === 'follow';
    const nextProfile = useFollowProfile ? FOLLOW_ME_TONE_LATENCY_PROFILE : DEFAULT_TONE_LATENCY_PROFILE;

    try {
        if (nextProfile.lookAhead != null && 'lookAhead' in ctx) {
            ctx.lookAhead = nextProfile.lookAhead;
        }
        if (nextProfile.updateInterval != null && 'updateInterval' in ctx) {
            ctx.updateInterval = nextProfile.updateInterval;
        }
        if (nextProfile.latencyHint != null && 'latencyHint' in ctx) {
            ctx.latencyHint = nextProfile.latencyHint;
        }
    } catch (err) {
        console.warn('Could not apply Tone.js latency profile for mode.', err);
    }
}

const FOLLOW_ME_MIN_WAIT_RATIO = 0.6;

function getPreferredPianoSampleExtension() {
    try {
        const probe = document.createElement('audio');
        const oggSupport = typeof probe.canPlayType === 'function'
            ? probe.canPlayType('audio/ogg; codecs="vorbis"')
            : '';
        return oggSupport && oggSupport !== 'no' ? 'ogg' : 'mp3';
    } catch (_) {
        return 'mp3';
    }
}


const PIANO_SAMPLE_EXTENSION = getPreferredPianoSampleExtension();
const masterPianoVolume = new Tone.Volume(0).toDestination();

const pianoSampleFiles = {
        "A0": `A0.${PIANO_SAMPLE_EXTENSION}`, "C1": `C1.${PIANO_SAMPLE_EXTENSION}`, "D#1": `Ds1.${PIANO_SAMPLE_EXTENSION}`, "F#1": `Fs1.${PIANO_SAMPLE_EXTENSION}`,
        "A1": `A1.${PIANO_SAMPLE_EXTENSION}`, "C2": `C2.${PIANO_SAMPLE_EXTENSION}`, "D#2": `Ds2.${PIANO_SAMPLE_EXTENSION}`, "F#2": `Fs2.${PIANO_SAMPLE_EXTENSION}`,
        "A2": `A2.${PIANO_SAMPLE_EXTENSION}`, "C3": `C3.${PIANO_SAMPLE_EXTENSION}`, "D#3": `Ds3.${PIANO_SAMPLE_EXTENSION}`, "F#3": `Fs3.${PIANO_SAMPLE_EXTENSION}`,
        "A3": `A3.${PIANO_SAMPLE_EXTENSION}`, "C4": `C4.${PIANO_SAMPLE_EXTENSION}`, "D#4": `Ds4.${PIANO_SAMPLE_EXTENSION}`, "F#4": `Fs4.${PIANO_SAMPLE_EXTENSION}`,
        "A4": `A4.${PIANO_SAMPLE_EXTENSION}`, "C5": `C5.${PIANO_SAMPLE_EXTENSION}`, "D#5": `Ds5.${PIANO_SAMPLE_EXTENSION}`, "F#5": `Fs5.${PIANO_SAMPLE_EXTENSION}`,
        "A5": `A5.${PIANO_SAMPLE_EXTENSION}`, "C6": `C6.${PIANO_SAMPLE_EXTENSION}`, "D#6": `Ds6.${PIANO_SAMPLE_EXTENSION}`, "F#6": `Fs6.${PIANO_SAMPLE_EXTENSION}`,
        "A6": `A6.${PIANO_SAMPLE_EXTENSION}`, "C7": `C7.${PIANO_SAMPLE_EXTENSION}`, "D#7": `Ds7.${PIANO_SAMPLE_EXTENSION}`, "F#7": `Fs7.${PIANO_SAMPLE_EXTENSION}`,
        "A7": `A7.${PIANO_SAMPLE_EXTENSION}`, "C8": `C8.${PIANO_SAMPLE_EXTENSION}`
};
const pianoSampler = new SalamanderPiano(masterPianoVolume, Object.keys(pianoSampleFiles), updatePianoQualityStatus);
const pianoSampleLoads = new Map();

function loadPianoSample(note) {
    if (!pianoSampleLoads.has(note)) {
        const url = 'assets/audio/salamander/' + pianoSampleFiles[note];
        const request = Tone.ToneAudioBuffer.fromUrl(url).then(buffer => {
            pianoSampler.add(note, buffer);
        }).catch(error => {
            pianoSampleLoads.delete(note);
            throw error;
        });
        pianoSampleLoads.set(note, request);
    }
    return pianoSampleLoads.get(note);
}

function prepareVirtualSample(midi, playing = false) {
    // The bundled 88-key bank samples every third semitone from A0 to C8.
    // Use the same nearest pitch as the full sampler, including both endpoints.
    const nearest = Math.round(midi / 3) * 3;
    const firstKey = loadPianoSample(getSamplerNoteName(nearest));
    // A first key can sound immediately while the selected piano prepares.
    if (playing && pianoSampler.status.state === 'idle') pianoSampler.setQuality(AppState.pianoQuality);
    return firstKey;
}

let pianoSamplerReady = false;
let pianoSamplerReadyPromise = null;

function ensurePianoSamplerLoaded({ standardOnly = false } = {}) {
    if (pianoSamplerReady || (!standardOnly && pianoSampler.layeredReady)) return Promise.resolve(true);
    if (!standardOnly && pianoSampler.status.state === 'idle') {
        // Keep the existing loading notice for the first score or MIDI session.
        const status = document.getElementById('piano-loading');
        status.textContent = 'Loading piano sounds…';
        status.hidden = false;
        pianoSampler.setQuality(AppState.pianoQuality);
        const pending = pianoSampler.pending;
        pending.then(() => {
            if (!pianoSamplerReadyPromise) status.hidden = true;
        });
    }
    if (!standardOnly && pianoSampler.status.state === 'loading') {
        // Share the pending bank across score loads, Play and MIDI input.
        // Recheck in case the user switched piano or loading failed.
        return pianoSampler.pending.then(() => ensurePianoSamplerLoaded());
    }
    if (!pianoSamplerReadyPromise) {
        const status = document.getElementById('piano-loading');
        status.textContent = 'Loading piano sounds…';
        status.hidden = false;
        pianoSamplerReadyPromise = Promise.all(Object.keys(pianoSampleFiles).map(loadPianoSample))
            .then(() => {
                if (!pianoSampler.loaded) throw new Error('Missing piano samples');
                pianoSamplerReady = true;
                status.hidden = true;
                return true;
            })
            .catch((err) => {
                status.hidden = true;
                showScoreFileHint('Piano sounds could not load. Check the connection and reload to retry.');
                console.warn('Piano sampler assets did not finish loading.', err);
                throw err;
            });
    }
    return pianoSamplerReadyPromise;
}

async function syncPianoSound() {
    const quality = AppState.pianoQuality;
    // Reuse only a live request. A canceled load may still say 'loading'
    // while Standard prepares its handoff.
    if (pianoSampler.request && pianoSampler.status.quality === quality) return pianoSampler.pending;
    pianoSampler.cancel();
    // A restored piano may have loaded before the first score. Keep
    // playing it until Standard is ready so attacks never queue up at the switch.
    if (quality === 'standard' && pianoSampler.layeredReady && !pianoSamplerReady &&
        (AppState.audioEnabled.instrument || (AppState.currentScoreData && needsSampledPlayback()))) {
        try {
            await ensurePianoSamplerLoaded({ standardOnly: true });
        } catch (_) {
            if (AppState.pianoQuality === 'standard' && (AppState.isPlaying || AppState.countInActive || playbackStartPending)) {
                pausePlaybackFromToolbar();
            }
        }
    }
    // A newer selection while we waited takes precedence.
    if (AppState.pianoQuality !== quality) return;
    pianoSampler.setQuality(quality);
    if (pianoSampler.request) return pianoSampler.pending;
}

function needsSampledPlayback() {
    return AppState.audioEnabled.other ||
        (AppState.audioEnabled.hands && (AppState.playback.left || AppState.playback.right));
}

function preparePianoSounds() {
    if (AppState.audioEnabled.instrument || needsSampledPlayback() ||
        (AppState.audioEnabled.virtual && document.getElementById('check-keyboard').checked)) {
        ensurePianoSamplerLoaded().catch(() => {});
    }
}

function getSamplerNoteName(midi) {
    const value = Number(midi);
    if (!Number.isFinite(value)) return null;
    try {
        return Tone.Frequency(value, 'midi').toNote();
    } catch (_) {
        return null;
    }
}

function playScheduledPlaybackNote(midi, velocity = 100, durationMs = null, options = {}) {
    const hold = Number.isFinite(options.pedalEnd) ? { pedalEnd: options.pedalEnd } : null;
    if (hold) activePedalNotes.add(hold);
    playLocalPianoNote(midi, velocity, durationMs, { playbackRunId, staccato: !!options.staccato, hold });
}

const metronomeSynth = new Tone.MembraneSynth({
    pitchDecay: 0.008,
    octaves: 1.5,
    oscillator: { type: "sine" },
    envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.01 }
}).toDestination();

let lastTempoPulseAtMs = -Infinity;
let tempoPulseTimeoutId = null;
let tempoPulseScheduleId = null;
let scheduledMetronomeEventIds = [];
let measureTimingCache = [];
let waitMetronomeTimeoutId = null;
let waitMetronomeBeatCounter = 0;
let waitMetronomeNumerator = 4;
let waitMetronomeNextClickAtSec = null;
let waitMetronomeActiveMeasureIndex = -1;

function getMetronomeClickSpec(isDownbeat) {
    if (isDownbeat && AppState.accentedDownbeatEnabled !== false) {
        return { note: 'G6', velocity: 0.95 };
    }
    return { note: 'C6', velocity: 0.7 };
}

function getMetronomeMidiClickSpec(isDownbeat) {
    if (isDownbeat && AppState.accentedDownbeatEnabled !== false) {
        return { note: 75, velocity: 118 };
    }
    return { note: 76, velocity: 92 };
}

function getMetronomeMidiVelocity(volumePercent, clickVelocity = 100) {
    const volumeScale = Math.max(0, Math.min(100, Number(volumePercent) || 0)) / 100;
    const baseVelocity = Math.max(1, Math.min(127, Math.round(Number(clickVelocity) || 100)));
    return Math.max(1, Math.min(127, Math.round(baseVelocity * volumeScale)));
}

function shouldUseMidiOutMetronome() {
    return !!AppState.metronomeMidiOutEnabled && !!getSelectedMidiOutOutput();
}

function sendMidiOutMetronomeClick(note, velocity = 100, durationMs = 80) {
    const output = getSelectedMidiOutOutput();
    if (!output) return false;
    const channel = 10;
    const noteNumber = Math.max(0, Math.min(127, Math.round(Number(note) || 0)));
    const finalVelocity = getMetronomeMidiVelocity(metroVolSlider?.value, velocity);
    const onStatus = getMidiStatus(0x90, channel);
    const offStatus = getMidiStatus(0x80, channel);
    rememberOutgoingMidiMessage(onStatus, noteNumber, finalVelocity);
    output.send([onStatus, noteNumber, finalVelocity]);
    window.setTimeout(() => {
        rememberOutgoingMidiMessage(offStatus, noteNumber, 0);
        output.send([offStatus, noteNumber, 0]);
    }, Math.max(20, Number(durationMs) || 80));
    return true;
}

function playMetronomeClick(isDownbeat, timeSec = null) {
    const pulseTime = Number.isFinite(timeSec) ? timeSec : null;
    if (shouldUseMidiOutMetronome()) {
        const clickSpec = getMetronomeMidiClickSpec(isDownbeat);
        const delayMs = pulseTime == null ? 0 : Math.max(0, ((pulseTime - Tone.now()) * 1000) - 2);
        schedulePlaybackTimeout(() => {
            if (!AppState.countInActive && !document.getElementById('check-metronome')?.checked) return;
            sendMidiOutMetronomeClick(clickSpec.note, clickSpec.velocity);
        }, delayMs);
        triggerTempoVisualPulse(pulseTime);
        return;
    }

    const clickSpec = getMetronomeClickSpec(isDownbeat);
    // Count-in and Wait callbacks are already due. Match the score's live audio clock.
    metronomeSynth.triggerAttackRelease(clickSpec.note, '64n', pulseTime ?? getLiveAudioTime(), clickSpec.velocity);
    triggerTempoVisualPulse(pulseTime);
}

function clearTempoVisualPulse() {
    const tempoButton = document.getElementById('btn-tempo');
    if (tempoButton) tempoButton.classList.remove('metronome-pulse');
    if (tempoPulseTimeoutId) {
        clearTimeout(tempoPulseTimeoutId);
        tempoPulseTimeoutId = null;
    }
    if (tempoPulseScheduleId) {
        clearTimeout(tempoPulseScheduleId);
        tempoPulseScheduleId = null;
    }
}

function triggerTempoVisualPulse(time = null) {
    if (!AppState.visualPulseEnabled) return;
    const tempoButton = document.getElementById('btn-tempo');
    if (!tempoButton) return;

    const firePulse = () => {
        tempoPulseScheduleId = null;
        const now = performance.now();
        if ((now - lastTempoPulseAtMs) < 120) return;
        lastTempoPulseAtMs = now;

        tempoButton.classList.remove('metronome-pulse');
        void tempoButton.offsetWidth;
        tempoButton.classList.add('metronome-pulse');

        if (tempoPulseTimeoutId) clearTimeout(tempoPulseTimeoutId);
        tempoPulseTimeoutId = window.setTimeout(() => {
            tempoButton.classList.remove('metronome-pulse');
            tempoPulseTimeoutId = null;
        }, 170);
    };

    if (typeof time === 'number') {
        const delayMs = Math.max(0, ((time - Tone.now()) * 1000) - 8);
        if (tempoPulseScheduleId) clearTimeout(tempoPulseScheduleId);
        tempoPulseScheduleId = window.setTimeout(firePulse, delayMs);
    } else {
        firePulse();
    }
}

function clearScheduledMetronomeEvents() {
    if (!scheduledMetronomeEventIds.length) return;
    scheduledMetronomeEventIds.forEach((id) => clearTimeout(id));
    scheduledMetronomeEventIds = [];
}

function stopWaitModeMetronome() {
    if (waitMetronomeTimeoutId) {
        clearTimeout(waitMetronomeTimeoutId);
        waitMetronomeTimeoutId = null;
    }
    waitMetronomeBeatCounter = 0;
    waitMetronomeNumerator = 4;
    waitMetronomeNextClickAtSec = null;
    waitMetronomeActiveMeasureIndex = -1;
}

function getMetronomeTimeSignatureNumerator(measureIndex) {
    const timing = getMeasureTimingInfo(Math.max(0, Number(measureIndex) || 0));
    return Math.max(1, Number(timing?.numerator) || 4);
}

function scheduleNextWaitModeMetronomeTick(referenceTimeSec = null) {
    if (waitMetronomeTimeoutId) {
        clearTimeout(waitMetronomeTimeoutId);
        waitMetronomeTimeoutId = null;
    }

    if (!AppState.isPlaying || AppState.countInActive || AppState.mode !== 'wait') return;
    if (!document.getElementById('check-metronome')?.checked) return;

    const nowSec = Tone.now();
    const targetTimeSec = Number.isFinite(referenceTimeSec)
        ? Math.max(nowSec, referenceTimeSec)
        : Math.max(nowSec, waitMetronomeNextClickAtSec ?? nowSec);

    waitMetronomeNextClickAtSec = targetTimeSec;

    const delayMs = Math.max(0, ((targetTimeSec - nowSec) * 1000) - 8);
    waitMetronomeTimeoutId = window.setTimeout(() => {
        waitMetronomeTimeoutId = null;

        if (!AppState.isPlaying || AppState.countInActive || AppState.mode !== 'wait') return;
        if (!document.getElementById('check-metronome')?.checked) return;

        // Let an imminent loop count-in own its first click. Sending both
        // within one audio block can stop the synth and strand the count-in.
        const countInAt = AppState.currentExpectedContext?.waitCountInAtSec;
        if (!AppState.loopCountInEnabled || countInAt == null || targetTimeSec < countInAt - 0.050) {
            playMetronomeClick(waitMetronomeBeatCounter === 0);
        }

        const beatDurationSec = 60 / Math.max(1, AppState.waitTempo.bpm);
        waitMetronomeBeatCounter = (waitMetronomeBeatCounter + 1) % Math.max(1, waitMetronomeNumerator || 4);
        waitMetronomeNextClickAtSec = targetTimeSec + beatDurationSec;
        scheduleNextWaitModeMetronomeTick(waitMetronomeNextClickAtSec);
    }, delayMs);
}

function startWaitModeMetronome(measureIndex) {
    if (!AppState.isPlaying || AppState.countInActive || AppState.mode !== 'wait') return;
    if (!document.getElementById('check-metronome')?.checked) {
        stopWaitModeMetronome();
        return;
    }

    AppState.waitTempo ??= {baseBpm:AppState.baseBpm, bpm:AppState.baseBpm * AppState.speedPercent};
    waitMetronomeActiveMeasureIndex = Math.max(0, Number(measureIndex) || 0);
    waitMetronomeNumerator = getMetronomeTimeSignatureNumerator(waitMetronomeActiveMeasureIndex);
    waitMetronomeBeatCounter = 0;
    waitMetronomeNextClickAtSec = Tone.now();
    scheduleNextWaitModeMetronomeTick(waitMetronomeNextClickAtSec);
}

function rebuildWaitModeMetronome(measureIndex = waitMetronomeActiveMeasureIndex) {
    stopWaitModeMetronome();
    if (!AppState.isPlaying || AppState.countInActive || AppState.mode !== 'wait') return;
    startWaitModeMetronome(measureIndex);
}

function getMeasureTimingInfo(measureIndex) {
    const measure = osmd?.Sheet?.SourceMeasures?.[measureIndex] || null;
    const cached = measureTimingCache[measureIndex] || null;
    const activeTimeSignature = measure?.ActiveTimeSignature || osmd?.Sheet?.SourceMeasures?.[0]?.ActiveTimeSignature || null;
    const numerator = Math.max(1, Number(activeTimeSignature?.Numerator) || 4);
    const denominator = Math.max(1, Number(activeTimeSignature?.Denominator) || 4);
    const beatLengthWhole = 1 / denominator;
    const nominalMeasureLengthWhole = numerator * beatLengthWhole;
    const startTimestamp = Number.isFinite(cached?.startTimestamp) ? cached.startTimestamp : 0;

    return {
        numerator,
        denominator,
        beatLengthWhole,
        nominalMeasureLengthWhole,
        actualLengthWhole: Number.isFinite(cached?.actualLengthWhole) ? cached.actualLengthWhole : nominalMeasureLengthWhole,
        startTimestamp
    };
}

function rebuildMeasureTimingCache(sourceMusicXml) {
    const cursor = osmd?.cursor;
    if (!cursor?.Iterator) {
        measureTimingCache = [];
        return measureTimingCache;
    }

    const savedMeasureIndex = cursor.Iterator.CurrentMeasureIndex;
    const savedTimestamp = cursor.Iterator.currentTimeStamp?.RealValue ?? null;
    const totalMeasures = osmd?.Sheet?.SourceMeasures?.length || 0;
    const nextStarts = new Array(totalMeasures).fill(null);
    const firstEvents = new Array(totalMeasures).fill(null);
    const safetyMax = 100000;
    const observeTempo = ScoreTempo.begin(osmd.Sheet, sourceMusicXml);
    if (osmd.Sheet.Repetitions.length) {
        const observeLinearTempo = ScoreTempo.begin(osmd.Sheet, sourceMusicXml, true);
        const linear = osmd.Sheet.MusicPartManager.getIterator();
        for (let step = 0; !linear.EndReached && step < safetyMax; step++) {
            observeLinearTempo(linear);
            advancePracticeIterator(linear, true);
        }
    }

    cursor.reset();
    let safety = 0;
    let previousMeasureIndex = null;

    while (!cursor.Iterator.EndReached && safety < safetyMax) {
        const measureIndex = cursor.Iterator.CurrentMeasureIndex;
        const timestamp = cursor.Iterator.currentTimeStamp?.RealValue ?? null;
        observeTempo(cursor.Iterator);

        if (firstEvents[measureIndex] == null && Number.isFinite(timestamp)) {
            firstEvents[measureIndex] = timestamp;
        }

        if (previousMeasureIndex != null && measureIndex !== previousMeasureIndex && nextStarts[previousMeasureIndex] == null && Number.isFinite(timestamp)) {
            nextStarts[previousMeasureIndex] = timestamp;
        }

        previousMeasureIndex = measureIndex;
        cursor.Iterator.moveToNext();
        safety += 1;
    }

    measureTimingCache = [];
    let runningStart = 0;
    for (let i = 0; i < totalMeasures; i++) {
        const measure = osmd?.Sheet?.SourceMeasures?.[i] || null;
        const activeTimeSignature = measure?.ActiveTimeSignature || osmd?.Sheet?.SourceMeasures?.[0]?.ActiveTimeSignature || null;
        const numerator = Math.max(1, Number(activeTimeSignature?.Numerator) || 4);
        const denominator = Math.max(1, Number(activeTimeSignature?.Denominator) || 4);
        const nominalMeasureLengthWhole = numerator / denominator;
        const firstTimestamp = Number.isFinite(firstEvents[i]) ? firstEvents[i] : null;
        const explicitStart = firstTimestamp != null ? firstTimestamp : runningStart;
        const nextStart = Number.isFinite(nextStarts[i]) ? nextStarts[i] : null;
        const actualLengthWhole = (nextStart != null && Number.isFinite(explicitStart))
            ? Math.max(0, nextStart - explicitStart)
            : nominalMeasureLengthWhole;

        measureTimingCache[i] = {
            startTimestamp: explicitStart,
            actualLengthWhole,
            nominalMeasureLengthWhole,
            numerator,
            denominator
        };

        runningStart = explicitStart + actualLengthWhole;
    }

    restoreCursorToMeasureAndTimestamp(savedMeasureIndex, savedTimestamp);
    return measureTimingCache;
}

function scheduleMetronomeForPlaybackWindow(startTimeSec, currentMeasureIdx, currentTimestamp, windowLengthSec, beatsToWait) {
    clearScheduledMetronomeEvents();

    if (!AppState.isPlaying || AppState.countInActive) {
        stopWaitModeMetronome();
        return;
    }
    if (!document.getElementById('check-metronome')?.checked) {
        stopWaitModeMetronome();
        return;
    }
    if (AppState.mode === 'wait') {
        if (waitMetronomeTimeoutId == null && waitMetronomeNextClickAtSec == null) {
            startWaitModeMetronome(currentMeasureIdx);
        }
        return;
    }
    stopWaitModeMetronome();
    if (!Number.isFinite(startTimeSec) || !Number.isFinite(currentTimestamp) || !Number.isFinite(windowLengthSec) || windowLengthSec < 0) return;

    if (!Number.isFinite(beatsToWait) || beatsToWait <= 0) return;
    const windowLengthWhole = beatsToWait / 4;
    const endTimestamp = currentTimestamp + windowLengthWhole;
    const epsilonWhole = 1e-7;

    let measureIndex = currentMeasureIdx;
    while (measureIndex < measureTimingCache.length) {
        const timing = getMeasureTimingInfo(measureIndex);
        const measureStart = timing.startTimestamp;
        const measureEnd = measureStart + Math.max(timing.actualLengthWhole || 0, timing.nominalMeasureLengthWhole || 0);

        if (measureEnd <= currentTimestamp + epsilonWhole) {
            measureIndex += 1;
            continue;
        }
        if (measureStart >= endTimestamp - epsilonWhole) {
            break;
        }

        const localStart = Math.max(currentTimestamp, measureStart);
        const localEnd = Math.min(endTimestamp, measureEnd);
        const firstBeatIndex = Math.max(0, Math.ceil(((localStart - measureStart) / timing.beatLengthWhole) - epsilonWhole));
        const maxBeatIndex = timing.numerator - 1;

        for (let beatIndex = firstBeatIndex; beatIndex <= maxBeatIndex; beatIndex++) {
            const beatTimestamp = measureStart + (beatIndex * timing.beatLengthWhole);
            if (beatTimestamp < localStart - epsilonWhole) continue;
            if (beatTimestamp >= localEnd - epsilonWhole) continue;

            // Both distances use whole notes, including beats inside a sustain or rest.
            const fraction = (beatTimestamp - currentTimestamp) / windowLengthWhole;
            const beatOffsetSec = fraction * windowLengthSec;
            const clickTimeSec = startTimeSec + Math.max(0, beatOffsetSec);
            const delayMs = Math.max(0, ((clickTimeSec - Tone.now()) * 1000) - 8);
            const isDownbeat = beatIndex === 0;
            const timeoutId = window.setTimeout(() => {
                if (!AppState.isPlaying || AppState.countInActive) return;
                if (!document.getElementById('check-metronome')?.checked) return;
                playMetronomeClick(isDownbeat, shouldUseMidiOutMetronome() ? null : getLiveAudioTime());
            }, delayMs);
            scheduledMetronomeEventIds.push(timeoutId);
        }

        measureIndex += 1;
    }
}


// ==========================================
// SCORING DISPLAY LOGIC
// ==========================================

// ===== Score loading + file entry points =====

function practiceAccuracy({correct, wrong}) {
    return correct + wrong ? Math.round(correct / (correct + wrong) * 100) : null;
}

function updateScoreDisplay() {
    const accuracy = practiceAccuracy(AppState.score);
    if (accuracy === null) globalThis.PracticeHistory?.reset();
    const value = accuracy === null ? '—' : `${accuracy}%`;
    const grade = document.getElementById('live-score');
    if (grade.textContent !== value) grade.textContent = value;
    globalThis.PracticeUI?.scoreChanged();
}


// ==========================================
// FILE LOADER & UI INIT
// ==========================================
function openScoreFilePicker() {
    if (Tone.context.state !== 'running') Tone.context.resume();
    document.getElementById('file-input').click();
}
window.openScoreFilePicker = openScoreFilePicker;

function getScoreFileTypeFromName(fileName = '') {
    const lowered = String(fileName || '').toLowerCase();
    if (lowered.endsWith('.mxl')) return 'mxl';
    if (lowered.endsWith('.musicxml')) return 'musicxml';
    return 'xml';
}

function getScoreDisplayTitle(fileName = '', fallback = 'Untitled Score') {
    const base = String(fileName || '').trim();
    if (!base) return fallback;
    return base.replace(/\.(musicxml|xml|mxl)$/i, '').trim() || fallback;
}

// XML declarations identify byte order even when an exporter omits the BOM.
// ASCII files can also *claim* UTF-16. Only trust the actual byte signature.
function utf16XmlEncoding(bytes) {
    if ((bytes[0] === 0xfe && bytes[1] === 0xff) ||
        (bytes[0] === 0 && bytes[1] === 60 && bytes[2] === 0 && bytes[3] === 63)) return 'utf-16be';
    if ((bytes[0] === 0xff && bytes[1] === 0xfe) ||
        (bytes[0] === 60 && bytes[1] === 0 && bytes[2] === 63 && bytes[3] === 0)) return 'utf-16le';
}

function readScoreFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error || new Error('Could not read score file.'));
        reader.onload = () => {
            resolve({
                rawData: reader.result,
                fileName: file.name || 'Untitled Score',
                fileType: getScoreFileTypeFromName(file.name || ''),
                title: getScoreDisplayTitle(file.name || '')
            });
        };

        if (/\.mxl$/i.test(file.name)) reader.readAsArrayBuffer(file);
        else file.slice(0, 4).arrayBuffer().then(prefix => {
            reader.readAsText(file, utf16XmlEncoding(new Uint8Array(prefix)));
        }).catch(reject);
    });
}



function cloneScoreRawData(rawData) {
    if (typeof rawData === 'string') return rawData;
    if (rawData instanceof ArrayBuffer) return rawData.slice(0);
    if (ArrayBuffer.isView(rawData)) {
        return rawData.buffer.slice(rawData.byteOffset, rawData.byteOffset + rawData.byteLength);
    }
    if (typeof Blob !== 'undefined' && rawData instanceof Blob) {
        return rawData.slice(0, rawData.size, rawData.type || '');
    }
    return rawData;
}

function readUint16LE(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes, offset) {
    return (
        bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)
    ) >>> 0;
}

function normalizeZipEntryPath(path) {
    return String(path || '').replace(/^\/+/, '').replace(/\\/g, '/');
}

function getZipEntryDepth(path) {
    const normalized = normalizeZipEntryPath(path);
    if (!normalized) return Number.MAX_SAFE_INTEGER;
    return normalized.split('/').length - 1;
}

async function rawDataToArrayBuffer(rawData) {
    if (rawData instanceof ArrayBuffer) return rawData;
    if (ArrayBuffer.isView(rawData)) {
        return rawData.buffer.slice(rawData.byteOffset, rawData.byteOffset + rawData.byteLength);
    }
    if (typeof Blob !== 'undefined' && rawData instanceof Blob) {
        return await rawData.arrayBuffer();
    }
    return null;
}

function listZipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const eocdSignature = 0x06054b50;
    const centralSignature = 0x02014b50;
    const minEocdSize = 22;
    const maxCommentLength = 0xffff;
    const searchStart = Math.max(0, bytes.length - (minEocdSize + maxCommentLength));

    let eocdOffset = -1;
    for (let offset = bytes.length - minEocdSize; offset >= searchStart; offset -= 1) {
        if (readUint32LE(bytes, offset) === eocdSignature) {
            eocdOffset = offset;
            break;
        }
    }

    if (eocdOffset < 0) {
        throw new Error('Could not find the ZIP directory in this MXL file.');
    }

    const entryCount = readUint16LE(bytes, eocdOffset + 10);
    const centralDirectoryOffset = readUint32LE(bytes, eocdOffset + 16);
    let offset = centralDirectoryOffset;
    const decoder = new TextDecoder('utf-8');
    const entries = [];

    for (let index = 0; index < entryCount; index += 1) {
        if (offset + 46 > bytes.length || readUint32LE(bytes, offset) !== centralSignature) {
            throw new Error('Could not read the ZIP entries from this MXL file.');
        }

        const compressionMethod = readUint16LE(bytes, offset + 10);
        const compressedSize = readUint32LE(bytes, offset + 20);
        const uncompressedSize = readUint32LE(bytes, offset + 24);
        const fileNameLength = readUint16LE(bytes, offset + 28);
        const extraFieldLength = readUint16LE(bytes, offset + 30);
        const fileCommentLength = readUint16LE(bytes, offset + 32);
        const localHeaderOffset = readUint32LE(bytes, offset + 42);
        const fileNameStart = offset + 46;
        const fileNameEnd = fileNameStart + fileNameLength;
        const fileName = decoder.decode(bytes.slice(fileNameStart, fileNameEnd));

        entries.push({
            fileName,
            compressionMethod,
            compressedSize,
            uncompressedSize,
            localHeaderOffset
        });

        offset = fileNameEnd + extraFieldLength + fileCommentLength;
    }

    return entries;
}

async function inflateZipEntryData(compressedBytes, compressionMethod) {
    if (compressionMethod === 0) {
        return compressedBytes;
    }

    if (compressionMethod !== 8) {
        throw new Error(`Unsupported MXL compression method: ${compressionMethod}.`);
    }

    if (typeof DecompressionStream !== 'function') {
        throw new Error('This browser does not support ZIP decompression for transpose.');
    }

    const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const inflatedBuffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(inflatedBuffer);
}

async function extractZipEntryText(arrayBuffer, entry, sourceInfo) {
    const bytes = new Uint8Array(arrayBuffer);
    const localSignature = 0x04034b50;
    const localOffset = entry.localHeaderOffset;

    if (localOffset + 30 > bytes.length || readUint32LE(bytes, localOffset) !== localSignature) {
        throw new Error(`Could not read ZIP entry "${entry.fileName}".`);
    }

    const fileNameLength = readUint16LE(bytes, localOffset + 26);
    const extraFieldLength = readUint16LE(bytes, localOffset + 28);
    const dataStart = localOffset + 30 + fileNameLength + extraFieldLength;
    const dataEnd = dataStart + entry.compressedSize;
    const compressedBytes = bytes.slice(dataStart, dataEnd);
    const inflatedBytes = await inflateZipEntryData(compressedBytes, entry.compressionMethod);
    // OSMD 3.0.0 decodes a UTF-16BE root as little-endian and rejects it before
    // onXMLRead. Leave extraction and saved identities for other archives alone.
    if (utf16XmlEncoding(inflatedBytes) === 'utf-16be') {
        const xml = new TextDecoder('utf-16be', {fatal:true}).decode(inflatedBytes);
        if (sourceInfo) sourceInfo.utf16be = true;
        return xml;
    }
    return new TextDecoder('utf-8').decode(inflatedBytes);
}

function chooseMusicXmlEntry(entries, containerPath = '') {
    const normalizedContainerPath = normalizeZipEntryPath(containerPath).toLowerCase();
    const xmlEntries = entries.filter((entry) => {
        const normalizedPath = normalizeZipEntryPath(entry.fileName);
        if (!normalizedPath) return false;
        if (normalizedPath.toLowerCase() === 'meta-inf/container.xml') return false;
        return /\.(xml|musicxml)$/i.test(normalizedPath);
    });

    if (!xmlEntries.length) return null;

    if (normalizedContainerPath) {
        const containerMatch = xmlEntries.find((entry) => normalizeZipEntryPath(entry.fileName).toLowerCase() === normalizedContainerPath);
        if (containerMatch) return containerMatch;
    }

    const rootLevelEntry = xmlEntries
        .filter((entry) => getZipEntryDepth(entry.fileName) === 0)
        .sort((left, right) => normalizeZipEntryPath(left.fileName).localeCompare(normalizeZipEntryPath(right.fileName)))[0];
    if (rootLevelEntry) return rootLevelEntry;

    return xmlEntries.sort((left, right) => {
        const depthDelta = getZipEntryDepth(left.fileName) - getZipEntryDepth(right.fileName);
        if (depthDelta !== 0) return depthDelta;
        return normalizeZipEntryPath(left.fileName).localeCompare(normalizeZipEntryPath(right.fileName));
    })[0];
}

async function extractMusicXmlFromMxl(rawData, sourceInfo) {
    const arrayBuffer = await rawDataToArrayBuffer(rawData);
    if (!arrayBuffer) return null;

    const entries = listZipEntries(arrayBuffer);
    const containerEntry = entries.find((entry) => normalizeZipEntryPath(entry.fileName).toLowerCase() === 'meta-inf/container.xml');
    let containerPath = '';

    if (containerEntry) {
        try {
            const containerText = await extractZipEntryText(arrayBuffer, containerEntry);
            const match = containerText.match(/full-path\s*=\s*["']([^"']+)["']/i);
            if (match && match[1]) {
                containerPath = match[1];
            }
        } catch (_) {}
    }

    const xmlEntry = chooseMusicXmlEntry(entries, containerPath);
    if (!xmlEntry) {
        throw new Error('Could not find the embedded MusicXML inside this MXL file.');
    }

    // An inferred fallback entry may differ from the root OSMD tried to open.
    return await extractZipEntryText(arrayBuffer, xmlEntry, xmlEntry.fileName === containerPath ? sourceInfo : null);
}

async function getCanonicalMusicXmlForTranspose(rawData, { fileName = 'Untitled Score', fileType = 'xml' } = {}) {
    const resolvedType = String(fileType || getScoreFileTypeFromName(fileName || '') || 'xml').toLowerCase();
    if (resolvedType === 'xml' || resolvedType === 'musicxml') {
        return typeof rawData === 'string' ? rawData : null;
    }

    if (resolvedType === 'mxl') {
        try {
            return await extractMusicXmlFromMxl(rawData);
        } catch (extractErr) {
            if (window.MidiImport && typeof window.MidiImport.normalizeScoreToMusicXml === 'function') {
                try {
                    return await window.MidiImport.normalizeScoreToMusicXml(rawData, { fileName, fileType: resolvedType });
                } catch (normalizeErr) {
                    console.warn('Could not normalize MXL to MusicXML for transpose support.', normalizeErr);
                    console.warn('Direct MXL XML extraction also failed.', extractErr);
                    return null;
                }
            }
            console.warn('Could not extract MXL to MusicXML for transpose support.', extractErr);
            return null;
        }
    }

    return null;
}

function getOsmdLoadPayload(rawData, fileType = 'xml', fileName = 'Untitled Score') {
    if (typeof rawData === 'string') return combineOpeningGrandStaffClefs(rawData);

    const resolvedType = String(fileType || getScoreFileTypeFromName(fileName || '') || 'xml').toLowerCase();
    if (resolvedType !== 'mxl') return rawData;

    const resolvedName = fileName || 'Untitled Score.mxl';

    // For reconstructed library MXL files, do not force a MIME type.
    // Browser-selected .mxl files usually arrive with an empty/neutral type,
    // and OSMD reliably identifies them by filename/contents.
    // Forcing an XML-ish MIME here can make compressed MXL payloads look like
    // invalid plain documents when reopening starter-library scores.
    if (rawData instanceof File) return rawData;
    if (rawData instanceof Blob) {
        if (typeof File === 'function') {
            return new File([rawData], resolvedName);
        }
        rawData.name = resolvedName;
        return rawData;
    }
    if (rawData instanceof ArrayBuffer) {
        if (typeof File === 'function') {
            return new File([rawData], resolvedName);
        }
        const blob = new Blob([rawData]);
        blob.name = resolvedName;
        return blob;
    }
    if (ArrayBuffer.isView(rawData)) {
        const slice = rawData.buffer.slice(rawData.byteOffset, rawData.byteOffset + rawData.byteLength);
        if (typeof File === 'function') {
            return new File([slice], resolvedName);
        }
        const blob = new Blob([slice]);
        blob.name = resolvedName;
        return blob;
    }

    return rawData;
}

function combineOpeningGrandStaffClefs(xml) {
    if (!/<staves\s*>\s*2\s*<\/staves\s*>/.test(xml)) return xml;
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    const attributeOrder = ['divisions', 'key', 'time', 'staves'];
    let changed = false;
    for (const measure of document.querySelectorAll('score-partwise > part > measure:first-of-type')) {
        const opening = [];
        for (const child of measure.children) {
            if (child.localName === 'attributes') opening.push(child);
            else if (opening.length || ['note', 'backup', 'forward'].includes(child.localName)) break;
        }
        if (opening.length < 2 || opening.some(block => block.hasAttributes())) continue;
        const attributes = opening.flatMap(block => Array.from(block.children));
        if (attributes.find(child => child.localName === 'staves')?.textContent.trim() !== '2') continue;
        const clefs = attributes.filter(child => child.localName === 'clef');
        if (clefs.length !== 2 || clefs[0].parentElement === clefs[1].parentElement) continue;
        const upper = clefs.find(clef => clef.getAttribute('number') === '1');
        const lower = clefs.find(clef => clef.getAttribute('number') === '2');
        if (!upper || !lower) continue;
        const settings = attributes.filter(child => child.localName !== 'clef');
        const names = settings.map(child => child.localName);
        if (names.some(name => !attributeOrder.includes(name)) || new Set(names).size !== names.length) continue;

        // OSMD initializes numbered clefs in staff order. Keep the opening instructions together.
        settings.sort((a, b) => attributeOrder.indexOf(a.localName) - attributeOrder.indexOf(b.localName));
        opening[0].append(...settings, upper, lower);
        for (const block of opening.slice(1)) block.remove();
        changed = true;
    }
    return changed ? new XMLSerializer().serializeToString(document) : xml;
}

// Explain renderer rejections without rewriting pitches, meter or beam groups.
function scoreNotationError(error, xml) {
    const reason = String(error);
    if (reason.includes('BadKeySignature')) return 'The notation reader cannot display this key signature. Check the key changes in the source score.';
    if (reason.includes('BadTimeSignature')) return 'The notation reader cannot display this time signature. Check the beats and beat type in the source score.';
    if (reason.includes('Beams can only be applied to notes shorter than a quarter note')) {
        return 'The notation reader cannot display beams on quarter notes or longer notes. Check the beaming and tremolo markings in the source score.';
    }
    if (reason === 'ArgumentOutOfRangeException' && xml?.includes('<octave-shift')) {
        const score = new DOMParser().parseFromString(xml, 'application/xml');
        for (const shift of score.querySelectorAll('direction-type > octave-shift[size]')) {
            const size = Number(shift.getAttribute('size'));
            if (size !== 8 && size !== 15) return 'The notation reader supports octave shifts of size 8 or 15. Check the octave markings in the source score.';
        }
    }
}

// Count preparation as well as rendering. Reads, conversion and library lookup can
// all yield while the notation pane still looks empty.
let activeScoreLoads = 0;

async function loadScoreIntoApp(rawData, { fileName = 'Untitled Score', fileType = 'xml', libraryScoreId = null, libraryCopyId = null, libraryPdf = null, title = null, originalRawData = undefined, originalFileName = undefined, originalFileType = undefined, skipTransposeReset = false, notifyOnError = true } = {}) {
    window.HandPreview?.cancel();
    activeScoreLoads++;
    let sourceMusicXml;
    try {
        const replacement = AppState.currentScoreData != null ? prepareReplacement() : null;
        const renderer = replacement?.renderer || osmd;
        function resetSession() {
            setPlaybackReady(false);
            resetPlaybackForLoadedScore();
            window.CompanionPDF?.reset();
            if (!skipTransposeReset && typeof updateTempo === 'function') updateTempo('percent', 100);
        }
        if (!replacement) resetSession();
        preparePianoSounds();

        const resolvedOriginalRawData = originalRawData !== undefined ? originalRawData : rawData;
        const resolvedOriginalFileName = originalFileName !== undefined ? originalFileName : (fileName || 'Untitled Score');
        const resolvedOriginalFileType = originalFileType !== undefined ? originalFileType : (fileType || getScoreFileTypeFromName(fileName));

        const transposeSourceRawData = cloneScoreRawData(resolvedOriginalRawData);
        const osmdSourceRawData = cloneScoreRawData(rawData);

        const canonicalOriginalMusicXml = await getCanonicalMusicXmlForTranspose(transposeSourceRawData, {
            fileName: resolvedOriginalFileName,
            fileType: resolvedOriginalFileType
        });

        const osmdLoadPayload = getOsmdLoadPayload(osmdSourceRawData, fileType, fileName);
        // Use the current source for expression timing, ornaments and ties, including after transposition.
        const sourceInfo = {};
        sourceMusicXml = typeof osmdLoadPayload === 'string' ? osmdLoadPayload : null;
        if (!sourceMusicXml && String(fileType).toLowerCase() === 'mxl') {
            try { sourceMusicXml = await extractMusicXmlFromMxl(osmdSourceRawData, sourceInfo); }
            catch (_) { /* Parsed OSMD metadata remains the fallback. */ }
        }
        // Leave intentional flags in partially beamed scores intact. Set the
        // rule before load so OSMD measures the first system with its beams.
        const canAutoBeam = typeof sourceMusicXml === 'string' && !/<beam[\s>]/.test(sourceMusicXml);
        renderer.EngravingRules.AutoBeamNotes = canAutoBeam && autoBeam.checked;
        try {
            await renderer.load(osmdLoadPayload).catch(error => {
                // Always try the original archive first. Recover only its declared
                // UTF-16BE root, never converter output or a different ZIP entry.
                if (sourceInfo.utf16be && sourceMusicXml?.trimStart().startsWith('<') &&
                    error?.message?.includes('The file is not MusicXML')) return renderer.load(sourceMusicXml);
                throw error;
            });
        } catch (cause) {
            // OSMD can interpret a short malformed XML file as a URL and report an unrelated HTTP error.
            throw new Error('The score could not be read. Try a fresh MusicXML or MXL export.', { cause });
        }
        if (canAutoBeam) scoresWithoutBeams.add(renderer.Sheet);
        // Apply the saved display scale even on a fresh replacement renderer.
        renderer.zoom = AppState.zoom;
        ScoreTies.bindSource(renderer.Sheet, sourceMusicXml);
        ScoreOrnaments.bindSource(renderer.Sheet, sourceMusicXml);
        window.ScoreExpression?.bindSource?.(renderer.Sheet, sourceMusicXml);
        if (replacement) replacement.install(resetSession);
        else renderScoreAndRefreshGeometry();
        HandAssignment.deactivate();
        if (!skipTransposeReset) {
            AppState.followDynamicEnabled = false;
            const hands = AppState.modeSettings.follow.practice;
            if (hands.left && hands.right) setFollowPracticeHands(false, true);
            syncFollowOptions();
        }
        initSongUI(sourceMusicXml);
        await HandAssignment.initialize(canonicalOriginalMusicXml, transposeSourceRawData, libraryCopyId);
        InstrumentVisibility.bind(osmd);

        osmd.cursor?.reset();
        restoreScoreLoop();
        if (osmd.cursor) {
            osmd.cursor.show();
            osmd.cursor.update();
            handleAutoScroll();
        }

        AppState.ledPreviewTimeline = [];
        AppState.ledPreviewTimelineDirty = true;
        AppState.ledPreviewTraversalIndex = -1;
        AppState.lastLedPreviewEvents = [];

        AppState.currentScoreData = rawData;
        AppState.currentScoreOriginalData = canonicalOriginalMusicXml || resolvedOriginalRawData;
        AppState.currentScoreFileName = fileName || 'Untitled Score';
        AppState.currentScoreOriginalFileName = resolvedOriginalFileName;
        AppState.currentScoreFileType = fileType || getScoreFileTypeFromName(fileName);
        AppState.currentScoreOriginalFileType = resolvedOriginalFileType;
        AppState.currentScoreLibraryId = libraryScoreId ?? null;
        AppState.currentScoreCopyId = libraryCopyId;
        AppState.currentScoreTitle = title || getScoreDisplayTitle(fileName || '');
        setPlaybackReady(!!osmd.cursor?.Iterator && !osmd.cursor.Iterator.EndReached);
        window.CompanionPDF?.scoreReady();
        if (libraryScoreId && libraryPdf) await window.CompanionPDF?.restoreLibrary(libraryScoreId, libraryPdf);

        if (libraryScoreId && window.ScoreLibrary) {
            try { await ScoreLibrary.markScoreOpened(libraryScoreId); }
            catch (error) { setLibraryStatus('Score opened, but its recent-open date could not be saved.', 'error'); }
        }

        if (window.TransposeUI && typeof window.TransposeUI.handleScoreLoaded === 'function') {
            if (!skipTransposeReset) {
                window.TransposeUI.handleScoreLoaded();
            } else {
                window.TransposeUI.refreshAvailabilityFromCurrentScore();
                window.TransposeUI.syncUiFromState();
            }
        }

        // Refresh presentation after every load, including direct files, demos and transpose.
        window.ScoresUI?.updateScoresActionButtonsState();
        if (typeof updatePracticeSummary === 'function') updatePracticeSummary();
        if (AppState.debugEventFlow || AppState.debugMatchLogs || AppState.debugAnchorResolution || AppState.debugPersistentAnchors) {
            console.error('[PianoTrainer debug LOAD] console logging active', {
                debugAnchors: AppState.debugPersistentAnchors,
                debugEventFlow: AppState.debugEventFlow,
                debugMatchLogs: AppState.debugMatchLogs,
                debugStickyFrames: AppState.debugStickyFrameLimit,
                expectedNotes: AppState.expectedNotes ? AppState.expectedNotes.length : null,
                ts: new Date().toISOString()
            });
        }
    } catch (err) {
        const message = scoreNotationError(err?.cause || err, sourceMusicXml);
        if (message) err = new Error(message, {cause:err});
        console.error('OSMD Load Error:', err);
        if (notifyOnError) alert(err?.message || 'Error loading score file.');
        throw err;
    } finally {
        activeScoreLoads--;
    }
}

async function handleDirectScoreFileSelection(file, dropTarget = null, onOpened = null) {
    if (!file) return;
    const warning = scoreFileTypeWarning(file);
    if (warning) return showScoreFileHint(warning);
    await runScoreOpen(async () => {
        if (dropTarget && AppState.currentScoreData == null && !document.getElementById('music-area').contains(dropTarget)) {
            return showScoreFileHint('Drop the score in the empty notation pane.');
        }
        try {
            if (isScorePdf(file)) {
                if (dropTarget && AppState.currentScoreData != null) {
                    await window.CompanionPDF.openDropped(file);
                } else {
                    await window.CompanionPDF.offerPracticePdf(file);
                }
                return;
            }
            const score = window.MidiImport?.isConverterImportFileName(file.name)
                ? await MidiImport.convertFileToScore(file) : await readScoreFile(file);
            await loadScoreIntoApp(score.rawData, { ...score, notifyOnError: false });
            window.ScoresUI?.closeScoresDrawer();
            if (onOpened) await onOpened();
        } catch (error) {
            showScoreFileHint(`Could not open ${file.name}. ${error?.message || 'Check the file and try again.'}`);
        }
    });
}

let scoreFileHintTimer;
function showScoreFileHint(message, duration = 6500) {
    const hint = document.getElementById('score-file-hint');
    clearTimeout(scoreFileHintTimer);
    hint.textContent = message;
    if (message) scoreFileHintTimer = setTimeout(() => { hint.textContent = ''; }, duration);
}

async function runScoreOpen(open) {
    if (activeScoreLoads) return showScoreFileHint('A score is opening. Please wait.');
    activeScoreLoads++;
    showScoreFileHint('');
    try { await open(); }
    finally { activeScoreLoads--; }
}

function isScorePdf(file) {
    return /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
}

function scoreFileTypeWarning(file) {
    const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
    if (extension==='.json') return 'Choose a Trainer JSON file through Scores → Open File.';
    if (document.getElementById('file-input').accept.split(',').includes(extension) || isScorePdf(file)) return '';
    if (/^(audio|video)\//.test(file.type)) return 'Audio and video cannot be opened as scores. Choose a digital score file.';
    return 'Unsupported file type. Choose a digital score such as MusicXML or MXL.';
}

function openScoreSelection(files, dropTarget = null) {
    const list = Array.from(files);
    if (!list.length) return;
    const trainerJson = file => /\.json$/i.test(file.name) || (!file.name.includes('.') && file.type==='application/json');
    if (list.some(trainerJson)) {
        if (!list.every(trainerJson)) return showScoreFileHint('Choose Trainer JSON files separately from music, PDFs and images.');
        if (activeScoreLoads) return showScoreFileHint('A score is opening. Please wait.');
        if (dropTarget && AppState.currentScoreData!=null) return showScoreFileHint('Use Scores → Open File to replace the current score.');
        if (dropTarget && !document.getElementById('music-area').contains(dropTarget))
            return showScoreFileHint('Drop the score in the empty notation pane.');
        showScoreFileHint('');
        return window.ScoresUI.importScoreLibraryBackupFile(list,true);
    }
    if (list.every(file => window.CompanionPDF?.isScoreImage(file))) {
        if (dropTarget && !document.getElementById('score-stage').contains(dropTarget)) {
            return showScoreFileHint('Drop images on the score.');
        }
        return runScoreOpen(() => window.CompanionPDF.offerImages(list));
    }
    if (list.length === 2 && list.some(isScorePdf)) {
        const pdf = list.find(isScorePdf);
        const score = list.find(file => !isScorePdf(file));
        const formats = document.getElementById('score-import-input').accept.split(',');
        if (score && formats.some(ext => score.name.toLowerCase().endsWith(ext))) {
            // A complete pair explicitly replaces the score. Attach only after successful engraving.
            return handleDirectScoreFileSelection(score, null, async () => {
                if (!await window.CompanionPDF.attachFile(pdf)) {
                    showScoreFileHint('The score is open, but the PDF could not be attached. Check the file and try again.');
                }
            });
        }
    }
    if (list.length !== 1) return showScoreFileHint('Choose one digital score file at a time, optionally with one matching PDF, or choose a set of images.');
    return handleDirectScoreFileSelection(list[0], dropTarget);
}

document.getElementById('file-input').addEventListener('change', async (e) => {
    try {
        await openScoreSelection(e.target.files);
    } finally {
        e.target.value = '';
    }
});

function bindScoreFileDrops() {
    const pane = document.getElementById('music-area');
    const stage = document.getElementById('score-stage');
    const hasFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');
    const clearCue = () => stage.classList.remove('score-drag-over');
    function dragOver(event) {
        if (!hasFiles(event)) return;
        // Allow the drop event even outside the pane so we can explain rejections.
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        const inTarget = AppState.currentScoreData != null || pane.contains(event.target);
        stage.classList.toggle('score-drag-over', inTarget && !activeScoreLoads && !document.querySelector('dialog[open]'));
    }
    document.addEventListener('dragenter', dragOver);
    document.addEventListener('dragover', dragOver);
    document.addEventListener('dragleave', event => {
        if (!event.relatedTarget) clearCue();
    });
    window.addEventListener('dragend', clearCue);
    window.addEventListener('blur', clearCue);
    document.addEventListener('drop', event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        clearCue();
        if (document.querySelector('dialog[open]')) return;
        const { items, files } = event.dataTransfer;
        const entries = Array.from(items || []).filter(item => item.kind === 'file');
        if (entries.some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
            return showScoreFileHint('Choose one digital score file from the folder.');
        }
        if (!files.length || entries.length > files.length) return showScoreFileHint('Drop a score with or without one PDF, or a set of images.');
        void openScoreSelection(files, event.target);
    });
    document.addEventListener('paste', event => {
        if (event.defaultPrevented || event.target.isContentEditable || event.target.closest?.('input, textarea, select') ||
            document.querySelector('dialog[open], .scores-action-menu-overlay')) return;
        const files = Array.from(event.clipboardData?.files || []);
        if (!files.length || !files.every(file => window.CompanionPDF?.isScoreImage(file))) return;
        event.preventDefault();
        void openScoreSelection(files);
    });
}
bindScoreFileDrops();

let globalStaffIdentityMap = new Map();

function rebuildGlobalStaffIdentityMap() {
    globalStaffIdentityMap = new Map();

    const instruments = osmd?.Sheet?.Instruments || osmd?.Sheet?.instruments || [];
    let nextGlobalStaffId = 1;

    instruments.forEach(instrument => {
        const staves = instrument?.Staves || instrument?.staves || instrument?.Staffs || instrument?.staffs || [];
        staves.forEach(staff => {
            if (staff && !globalStaffIdentityMap.has(staff)) {
                globalStaffIdentityMap.set(staff, nextGlobalStaffId++);
            }
        });
    });
}

function getResolvedStaffAssignmentIdFromNote(note) {
    const staffCandidates = [
        note?.ParentStaff,
        note?.parentStaff,
        note?.ParentVoiceEntry?.ParentSourceStaffEntry?.ParentStaff,
        note?.parentVoiceEntry?.parentSourceStaffEntry?.parentStaff,
        note?.SourceStaff,
        note?.sourceStaff
    ].filter(Boolean);

    for (const staff of staffCandidates) {
        if (globalStaffIdentityMap.has(staff)) {
            return globalStaffIdentityMap.get(staff);
        }
    }

    const fallbackId = Number(staffCandidates[0]?.id ?? note?.ParentStaff?.id ?? note?.parentStaff?.id);
    return Number.isFinite(fallbackId) ? fallbackId : null;
}

function getResolvedStaffAssignmentIdFromEntry(entry) {
    const firstNote = entry?.Notes?.[0] || entry?.notes?.[0] || null;
    return getResolvedStaffAssignmentIdFromNote(firstNote);
}

window.getResolvedStaffAssignmentIdFromNote = getResolvedStaffAssignmentIdFromNote;
window.getResolvedStaffAssignmentIdFromEntry = getResolvedStaffAssignmentIdFromEntry;
window.getAssignedHandRoleForStaff = getAssignedHandRoleForStaff;

function syncHandAssignmentFromControls({ refreshCurrentFrame = false } = {}) {
    const lhAssign = document.getElementById('assign-lh');
    const rhAssign = document.getElementById('assign-rh');
    if (!lhAssign || !rhAssign) return;

    const nextLeft = parseStaffAssignmentValue(lhAssign.value);
    const nextRight = parseStaffAssignmentValue(rhAssign.value);
    if (nextRight == null && !window.HandAssignment?.ready()) return;

    if (window.HandAssignment?.ready()) {
        HandAssignment.setCompact(nextLeft, nextRight);
        return;
    }

    AppState.hands.left = nextLeft;
    AppState.hands.right = nextRight;
    AppState.ledPreviewTimelineDirty = true;
    AppState.lastLedPreviewEvents = [];

    if (!refreshCurrentFrame || !osmd?.cursor?.Iterator) {
        renderVirtualKeyboard();
        return;
    }

    const entries = osmd.cursor.Iterator.CurrentVoiceEntries || [];
    const currentMeasureIdx = osmd.cursor.Iterator.CurrentMeasureIndex;
    const currentTimestamp = osmd.cursor.Iterator.currentTimeStamp?.RealValue ?? null;

    if (entries.length > 0 && currentMeasureIdx != null) {
        buildExpectedNotesFromEntries(entries, currentMeasureIdx, currentTimestamp);
        renderVirtualKeyboard(entries, currentMeasureIdx, currentTimestamp);
    } else {
        AppState.expectedNotes = [];
        AppState.visualNotesToStart = [];
        AppState.outOfRangeCurrentNotes = [];
        renderVirtualKeyboard();
    }
}

function bindHandAssignmentControls() {
    const lhAssign = document.getElementById('assign-lh');
    const rhAssign = document.getElementById('assign-rh');
    if (!lhAssign || !rhAssign || lhAssign.dataset.boundHandAssign === 'true') return;

    const handleChange = () => {
        syncHandAssignmentFromControls({ refreshCurrentFrame: true });
    };

    lhAssign.dataset.boundHandAssign = 'true';
    rhAssign.dataset.boundHandAssign = 'true';
    lhAssign.addEventListener('change', handleChange);
    rhAssign.addEventListener('change', handleChange);
}

function initSongUI(sourceMusicXml) {
    rebuildGlobalStaffIdentityMap();
    rebuildMeasureTimingCache(sourceMusicXml);

    const totalMeasures = osmd.GraphicSheet.MeasureList.length;
    for (const control of [loopMinSlider, loopMaxSlider, loopMinInput, loopMaxInput]) {
        control.min = 1;
        control.max = totalMeasures;
    }
    
    syncStepTempo(Math.round(AppState.speedPercent * 100));
    
    const stavesCount = osmd.GraphicSheet.MeasureList[0].length;
    const lhAssign = document.getElementById('assign-lh');
    const rhAssign = document.getElementById('assign-rh');
    lhAssign.innerHTML = ""; rhAssign.innerHTML = "";
    
    lhAssign.innerHTML = '<option value="">-</option>';
    rhAssign.innerHTML = '<option value="">-</option>';

    for(let i = 1; i <= stavesCount; i++) {
        lhAssign.innerHTML += `<option value="${i}">Staff ${i}</option>`;
        rhAssign.innerHTML += `<option value="${i}">Staff ${i}</option>`;
    }

    const defaults = getDefaultStaffAssignment();
    lhAssign.value = formatStaffAssignmentValue(defaults.left);
    rhAssign.value = formatStaffAssignmentValue(defaults.right);
    bindHandAssignmentControls();
    syncHandAssignmentFromControls();
    
    AppState.score.correct = 0;
    AppState.score.wrong = 0;
    updateScoreDisplay();
}

// feedback-engine.js owns feedback-note anchor resolution, expected-note matching,
// and overlay placement. Keep that subsystem isolated from playback/render refactors.


// ===== Virtual keyboard + LED preview coordination =====

function getLedPreviewHandStatePrefix(staffId) {
    return getAssignedHandRoleForStaff(staffId) === 'left' ? 'l' : 'r';
}

function isPracticeHandEnabledForStaff(staffId) {
    const handRole = getAssignedHandRoleForStaff(staffId);
    return (handRole === 'right' && AppState.practice.right) || (handRole === 'left' && AppState.practice.left);
}

function getSinglePracticedHandRole() {
    const left = !!AppState.practice.left;
    const right = !!AppState.practice.right;
    if (left === right) return null;
    return left ? 'left' : 'right';
}

// Early input is credited for one practiced hand, or for both hands in Follow Me.
function getEarlyNotePracticeRoles() {
    const single = getSinglePracticedHandRole();
    if (single) return [single];
    if (AppState.mode === 'follow' && AppState.practice.left && AppState.practice.right) return ['left', 'right'];
    return [];
}

function getRenderableNotesForHandFromTimelineEvent(event, handRole) {
    if (!event?.notes?.length || !handRole) return [];
    const roles = Array.isArray(handRole) ? handRole : [handRole];
    return event.notes.filter(note => roles.includes(note.handRole || getAssignedHandRoleForStaff(note.staffId)));
}

function findSingleHandPracticeTimelineWindow() {
    const earlyRoles = getEarlyNotePracticeRoles();
    const handRole = earlyRoles.length ? earlyRoles : null;
    const ctx = AppState.currentExpectedContext;
    if (!handRole || !ctx) return null;

    const timeline = ensureLedPreviewTimelineBuilt();
    if (!Array.isArray(timeline) || timeline.length === 0) return null;

    const currentIndex = findMatchingLedPreviewTimelineIndex(
        timeline,
        ctx.measureIndex,
        ctx.timestamp,
        ctx.signature,
        0
    );
    if (currentIndex < 0) return null;

    let referenceEvent = null;
    let referenceIndex = -1;
    for (let i = currentIndex; i >= 0; i--) {
        const notes = getRenderableNotesForHandFromTimelineEvent(timeline[i], handRole);
        if (notes.length > 0) {
            referenceEvent = {
                measureIndex: timeline[i].measureIndex,
                timestamp: timeline[i].timestamp,
                notes
            };
            referenceIndex = i;
            break;
        }
    }

    let nextEvent = null;
    let nextIndex = -1;
    for (let i = currentIndex + 1; i < timeline.length; i++) {
        const notes = getRenderableNotesForHandFromTimelineEvent(timeline[i], handRole);
        if (notes.length > 0) {
            nextEvent = {
                measureIndex: timeline[i].measureIndex,
                timestamp: timeline[i].timestamp,
                notes
            };
            nextIndex = i;
            break;
        }
    }

    return {
        handRole,
        timeline,
        currentIndex,
        referenceEvent,
        referenceIndex,
        nextEvent,
        nextIndex
    };
}

function findNextSingleHandPracticeTimelineEvent() {
    return findSingleHandPracticeTimelineWindow()?.nextEvent || null;
}

function getSingleHandPracticeBeatsUntilNextEvent(windowInfo) {
    const nextEvent = windowInfo?.nextEvent;
    if (!nextEvent) return Number.POSITIVE_INFINITY;

    const referenceEvent = windowInfo?.referenceEvent;
    if (!referenceEvent) {
        const ctx = AppState.currentExpectedContext;
        if (!ctx || !Number.isFinite(ctx.measureIndex) || !Number.isFinite(ctx.timestamp)) {
            return Number.POSITIVE_INFINITY;
        }
        return window.PTTiming.getTraversalBeatsToWait({
            currentMeasureIdx: ctx.measureIndex,
            currentTimestamp: ctx.timestamp,
            nextMeasureIdx: nextEvent.measureIndex,
            nextTimestamp: nextEvent.timestamp,
            fallbackLength: 0.25,
            getMeasureTimingInfo
        });
    }

    return window.PTTiming.getTraversalBeatsToWait({
        currentMeasureIdx: referenceEvent.measureIndex,
        currentTimestamp: referenceEvent.timestamp,
        nextMeasureIdx: nextEvent.measureIndex,
        nextTimestamp: nextEvent.timestamp,
        fallbackLength: 0.25,
        getMeasureTimingInfo
    });
}

function reserveEarlyAttack(reservation) {
    const { midi, staffId } = reservation;
    AppState.earlyGraceReservations.set(midi, reservation);
    AppState.heldCorrectNotes.set(midi, staffId);
    AppState.preExpectedHeldNotes.add(midi);
    return reservation;
}

function tryReserveSingleHandEarlyGrace(midi) {
    if (!AppState.isPlaying) return null;
    if (AppState.mode !== 'follow' && AppState.mode !== 'realtime') return null;
    if (getEarlyNotePracticeRoles().length === 0) return null;
    if (AppState.expectedNotes.length > 0 && !AppState.expectedNotes.every(n => n.hit)) return null;

    const practiceWindow = findSingleHandPracticeTimelineWindow();
    const nextEvent = practiceWindow?.nextEvent || null;
    if (!nextEvent) return null;

    const matched = nextEvent.notes.find(note => note.midi === midi);
    if (!matched) return null;

    const beatsUntilTarget = getSingleHandPracticeBeatsUntilNextEvent(practiceWindow);
    // In Follow Me, early grace should be based on the next cursor for the practiced hand only.
    // Once we have identified that next practiced-hand event, keep the reservation even if the user
    // releases before the app reaches any intervening playback-hand cursor steps.
    const allowTapCarry = AppState.mode === 'follow'
        ? true
        : (Number.isFinite(beatsUntilTarget) && beatsUntilTarget <= 1.05);
    return reserveEarlyAttack({
        midi,
        staffId: matched.staffId,
        handRole: matched.handRole,
        measureIndex: nextEvent.measureIndex,
        timestamp: nextEvent.timestamp,
        allowTapCarry,
        beatsUntilTarget: Number.isFinite(beatsUntilTarget) ? beatsUntilTarget : null
    });
}

function tryReserveRealtimeEarlyAttack(midi, eventTime) {
    const ctx = AppState.currentExpectedContext;
    if (AppState.mode !== 'realtime' || !ctx || ctx.loopBoundary || !Number.isFinite(ctx.inputEnd)) return null;

    // Use the scheduled interval, including tempo scaling and repeat jumps.
    // Keep short taps only near its end, even when the preceding note is long.
    const now = performance.now();
    const attack = Number.isFinite(eventTime) && eventTime > 0 ? eventTime : now;
    if (attack > now || now - attack > MAX_QUEUED_MIDI_AGE_MS) return null;
    const lead = ctx.inputEnd - attack;
    const allowance = Math.min(50, 0.4 * (ctx.inputEnd - ctx.inputStart));
    if (!(lead >= 0 && lead <= allowance && allowance > 0)) return null;

    // playbackLoop has already stepped to the next performed column. Only
    // a new press can reserve it, never a key held through a repeated pitch.
    const next = osmd.cursor.Iterator;
    if (next.EndReached) return null;
    const matched = collectRenderablePreviewNotesFromEntries(next.CurrentVoiceEntries, 1)
        .find(note => note.midi === midi);
    if (!matched) return null;

    return reserveEarlyAttack({
        midi, staffId: matched.staffId, handRole: matched.handRole,
        measureIndex: next.CurrentMeasureIndex, timestamp: next.currentTimeStamp.RealValue,
        allowTapCarry: true
    });
}

function tryReserveRealtimeUpcomingHeldNote(midi) {
    if (!AppState.isPlaying || AppState.mode !== 'realtime') return null;
    if (!Number.isFinite(midi)) return null;
    if (!AppState.currentExpectedContext) return null;

    const timeline = ensureLedPreviewTimelineBuilt();
    if (!Array.isArray(timeline) || timeline.length === 0) return null;

    const ctx = AppState.currentExpectedContext;
    const currentIndex = findMatchingLedPreviewTimelineIndex(
        timeline,
        ctx.measureIndex,
        ctx.timestamp,
        ctx.signature,
        AppState.ledPreviewTraversalIndex >= 0 ? AppState.ledPreviewTraversalIndex : 0
    );
    if (currentIndex < 0) return null;

    const maxLookaheadBeats = 1.1;

    for (let i = currentIndex + 1; i < timeline.length; i++) {
        const event = timeline[i];
        if (!event?.notes?.length) continue;

        const beatsUntilTarget = window.PTTiming.getTraversalBeatsToWait({
            currentMeasureIdx: ctx.measureIndex,
            currentTimestamp: ctx.timestamp,
            nextMeasureIdx: event.measureIndex,
            nextTimestamp: event.timestamp,
            fallbackLength: 0.25,
            getMeasureTimingInfo
        });

        if (!Number.isFinite(beatsUntilTarget)) continue;
        if (beatsUntilTarget > maxLookaheadBeats) break;

        const matched = event.notes.find(note => note.midi === midi && AppState.practice[note.handRole || getAssignedHandRoleForStaff(note.staffId)]);
        if (!matched) continue;

        return reserveEarlyAttack({
            midi,
            staffId: matched.staffId,
            handRole: matched.handRole,
            measureIndex: event.measureIndex,
            timestamp: event.timestamp,
            allowTapCarry: false,
            beatsUntilTarget
        });
    }

    return null;
}

function getFuturePreviewDepth() {
    if (!AppState.futurePreviewEnabled) return 0;
    return AppState.futurePreviewEnabled ? 1 : 0;
}

function isRenderableAttackNote(note) {
    if (!note || (note.isRest && note.isRest())) return false;

    if (isPlaybackOnlyNote(note)) return false;

    const tie = ScoreTies.get(note);
    const isTieContinuation = !!(tie && tie.StartNote && tie.StartNote !== note);
    if (isTieContinuation) return false;

    return true;
}

function describeEntryCollectionForLedDebug(entries, measureIndex = null, timestamp = null) {
    if (!entries || entries.length === 0) {
        return { measureIndex, timestamp, notes: [] };
    }

    const notes = [];
    entries.forEach(entry => {
        (entry.Notes || []).forEach(note => {
            const tie = note && ScoreTies.get(note);
            notes.push({
                staffId: getResolvedStaffAssignmentIdFromNote(note),
                midi: note?.halfTone != null ? note.halfTone + 12 : null,
                isRest: !!(note?.isRest && note.isRest()),
                isTieContinuation: !!(tie?.StartNote && tie.StartNote !== note)
            });
        });
    });

    return { measureIndex, timestamp, notes };
}

function collectRenderablePreviewNotesFromEntries(entries, previewDepthIndex) {
    const mergedNotes = new Map();

    (entries || []).forEach(entry => {
        (entry?.Notes || []).forEach(note => {
            const staffId = getResolvedStaffAssignmentIdFromNote(note);
            const handRole = HandAssignment.roleForNote(note);
            if (!AppState.practice[handRole]) return;
            if (!isRenderableAttackNote(note)) return;

            const midi = note.halfTone + 12;
            if (!isMidiInPlayerRange(midi)) return;
            const key = `${staffId}|${handRole}|${midi}`;
            if (!mergedNotes.has(key)) {
                mergedNotes.set(key, {
                    midi,
                    staffId,
                    handRole,
                    state: `future${previewDepthIndex}-${handRole === 'left' ? 'l' : 'r'}`
                });
            }
        });
    });

    HandAssignment.mergePracticeUnisons?.(mergedNotes);
    return Array.from(mergedNotes.values());
}

function makeLedPreviewEntrySignature(entries) {
    const parts = [];

    (entries || []).forEach(entry => {
        (entry?.Notes || []).forEach(note => {
            const staffId = Number(note?.ParentStaff?.id) || 0;
            const midi = note?.halfTone != null ? note.halfTone + 12 : 'rest';
            const length = note?.Length?.RealValue ?? 'na';
            const tie = note && ScoreTies.get(note);
            const tieState = tie?.StartNote && tie.StartNote !== note ? 'tiecont' : 'attack';
            const restFlag = (note?.isRest && note.isRest()) ? 'rest' : 'note';
            parts.push(`${staffId}:${midi}:${length}:${tieState}:${restFlag}`);
        });
    });

    parts.sort();
    return parts.join('|');
}

function buildLedPreviewTimelineEvent(entries, measureIndex, timestamp) {
    return {
        measureIndex,
        timestamp,
        signature: makeLedPreviewEntrySignature(entries),
        notes: collectRenderablePreviewNotesFromEntries(entries, 1)
    };
}


// Enrolled time identifies the specific visit when the route repeats a measure.
function restoreCursorToMeasureAndTimestamp(targetMeasureIndex, targetTimestamp, enrolledTime) {
    if (!osmd?.cursor) return;

    osmd.cursor.reset();

    const safetyMax = 100000;
    let safety = 0;
    while (!osmd.cursor.Iterator.EndReached && safety < safetyMax) {
        const measureIndex = osmd.cursor.Iterator.CurrentMeasureIndex;
        const timestamp = osmd.cursor.Iterator.currentTimeStamp?.RealValue ?? null;
        if (measureIndex === targetMeasureIndex && timestamp === targetTimestamp &&
            (enrolledTime == null || osmd.cursor.Iterator.CurrentEnrolledTimestamp?.RealValue === enrolledTime)) {
            break;
        }
        advancePracticeIterator();
        safety += 1;
    }

    osmd.cursor.update();
}

function ensureLedPreviewTimelineBuilt() {
    const linear = AppState.looper.enabled;
    if (AppState.ledPreviewLinear === linear && !AppState.ledPreviewTimelineDirty &&
        Array.isArray(AppState.ledPreviewTimeline) && AppState.ledPreviewTimeline.length > 0) {
        return AppState.ledPreviewTimeline;
    }

    const cursor = osmd?.cursor;
    if (!cursor?.Iterator) {
        AppState.ledPreviewTimeline = [];
        return AppState.ledPreviewTimeline;
    }

    const timeline = [];
    const safetyMax = 100000;
    const sheet = osmd.Sheet;
    const rhythm = sheet.SheetPlaybackSetting.rhythm;
    try {
        const preview = sheet.MusicPartManager.getIterator();
        preview.SkipInvisibleNotes = cursor.Iterator.SkipInvisibleNotes;
        for (let step = 0; !preview.EndReached && step < safetyMax; step++) {
            const entries = preview.CurrentVoiceEntries;
            if (entries?.length) {
                timeline.push(buildLedPreviewTimelineEvent(
                    entries,
                    preview.CurrentMeasureIndex,
                    preview.currentTimeStamp?.RealValue ?? null
                ));
            }
            advancePracticeIterator(preview, linear);
        }
    } finally {
        sheet.SheetPlaybackSetting.rhythm = rhythm;
    }

    AppState.ledPreviewTimeline = timeline;
    AppState.ledPreviewLinear = linear;
    AppState.ledPreviewTimelineDirty = false;
    AppState.ledPreviewTraversalIndex = -1;

    return timeline;
}

function findMatchingLedPreviewTimelineIndex(timeline, measureIndex, timestamp, signature, startIndex = 0) {
    if (!Array.isArray(timeline) || timeline.length === 0) return -1;

    for (let i = Math.max(0, startIndex); i < timeline.length; i++) {
        const event = timeline[i];
        if (event.measureIndex === measureIndex && event.timestamp === timestamp && event.signature === signature) {
            return i;
        }
    }

    return -1;
}


function resolveLedPreviewTraversalIndex(currentEntries, currentMeasureIdx, currentTimestamp) {
    const timeline = ensureLedPreviewTimelineBuilt();
    if (!timeline.length) return -1;

    const signature = makeLedPreviewEntrySignature(currentEntries);
    const currentIndex = AppState.ledPreviewTraversalIndex;

    if (currentIndex >= 0 && currentIndex < timeline.length) {
        const currentEvent = timeline[currentIndex];
        if (currentEvent.measureIndex === currentMeasureIdx && currentEvent.timestamp === currentTimestamp && currentEvent.signature === signature) {
            return currentIndex;
        }
    }

    const forwardIndex = findMatchingLedPreviewTimelineIndex(
        timeline,
        currentMeasureIdx,
        currentTimestamp,
        signature,
        currentIndex >= 0 ? currentIndex + 1 : 0
    );
    if (forwardIndex !== -1) {
        AppState.ledPreviewTraversalIndex = forwardIndex;
        return forwardIndex;
    }

    const restartIndex = findMatchingLedPreviewTimelineIndex(timeline, currentMeasureIdx, currentTimestamp, signature, 0);
    AppState.ledPreviewTraversalIndex = restartIndex;
    return restartIndex;
}

function collectFutureLedPreviewEvents(currentEntries, currentMeasureIdx, currentTimestamp, depth) {
    const requestedDepth = Math.max(0, Math.min(2, Number(depth) || 0));
    if (requestedDepth <= 0) return [];
    if (!AppState.isPlaying || AppState.countInActive) return [];

    debugLogEvent('LED_PREVIEW_CURSOR_EVENT', describeEntryCollectionForLedDebug(currentEntries, currentMeasureIdx, currentTimestamp));

    const timeline = ensureLedPreviewTimelineBuilt();
    const currentIndex = resolveLedPreviewTraversalIndex(currentEntries, currentMeasureIdx, currentTimestamp);

    if (!timeline.length || currentIndex < 0) {
        for (let i = 0; i < requestedDepth; i++) {
            debugLogEvent(`LED_FUTURE_${i + 1}_SELECTED`, { skipped: true, reason: 'timeline-index-unresolved' });
        }
        return [];
    }

    const currentEvent = timeline[currentIndex];
    if (!currentEvent?.notes?.length) {
        for (let i = 0; i < requestedDepth; i++) {
            debugLogEvent(`LED_FUTURE_${i + 1}_SELECTED`, { skipped: true, reason: 'current-event-has-no-renderable-attacks' });
        }
        return [];
    }

    const results = [];
    for (let i = currentIndex + 1; i < timeline.length && results.length < requestedDepth; i++) {
        const event = timeline[i];
        if (!event?.notes?.length) continue;

        const depthIndex = results.length + 1;
        const previewEvent = {
            measureIndex: event.measureIndex,
            timestamp: event.timestamp,
            notes: event.notes.map(note => ({
                ...note,
                state: `future${depthIndex}-${note.handRole === 'left' ? 'l' : 'r'}`
            }))
        };

        results.push(previewEvent);

        debugLogEvent(`LED_FUTURE_${depthIndex}_SELECTED`, {
            measureIndex: previewEvent.measureIndex,
            timestamp: previewEvent.timestamp,
            notes: previewEvent.notes.map(note => ({ midi: note.midi, staffId: note.staffId, handRole: note.handRole, state: note.state }))
        });
    }

    for (let i = results.length; i < requestedDepth; i++) {
        debugLogEvent(`LED_FUTURE_${i + 1}_SELECTED`, { skipped: true, reason: 'end-reached-or-no-playable-event' });
    }

    return results;
}

function getLedStatePriority(stateClass) {
    if (!stateClass) return 0;
    if (stateClass === 'expected-l' || stateClass === 'expected-r') return 5;
    if (stateClass === 'future1-l' || stateClass === 'future1-r' || stateClass === 'future2-l' || stateClass === 'future2-r') return 4;
    if (stateClass === 'pressed-l' || stateClass === 'pressed-r') return 2;
    if (stateClass === 'wrong' || stateClass === 'active') return 1;
    return 0;
}

function chooseHigherPriorityLedState(currentState, candidateState) {
    return getLedStatePriority(candidateState) > getLedStatePriority(currentState)
        ? candidateState
        : currentState;
}

function applyLedFuturePreviewStates(baseStates, previewEvents) {
    const ledStates = new Map(baseStates);

    (previewEvents || []).forEach(event => {
        event.notes.forEach(note => {
            const currentState = ledStates.get(note.midi) || null;
            const nextState = chooseHigherPriorityLedState(currentState, note.state);
            if (nextState && nextState !== currentState) {
                ledStates.set(note.midi, nextState);
            }
        });
    });

    return ledStates;
}

// ==========================================
// HARDWARE LED PROTOCOL & RENDERING ENGINE
// ==========================================

const LED_PROTOCOL = {
    'expected-l': 0, // Channel 1 (Blue)
    'expected-r': 1, // Channel 2 (Green)
    'pressed-l': 2,  // Channel 3 (Dark Blue)
    'pressed-r': 3,  // Channel 4 (Dark Green)
    'wrong': 4,      // Channel 5 (Red)
    'active': 5      // Channel 6 (Gold/Yellow)
};

const virtualKeys = new Map();

function releaseMidiLight(midi, { output, offStatus }) {
    // A selection change has already updated the controls. Release the actual
    // destination of this note, even when the new selection is None.
    AppState.hardwareLEDState.delete(midi);
    if (output.state === 'disconnected') return;
    rememberOutgoingMidiMessage(offStatus, midi, 0);
    output.send([offStatus, midi, 0]);
}

function updateLEDHardware(midi, state, output) {
    const active = AppState.hardwareLEDState.get(midi);
    const light = output && isMidiLedRenderableState(state);
    if (active && (!light || active.output !== output)) releaseMidiLight(midi, active);
    if (!light || active?.output === output) return;

    const status = getMidiLightsStatus(0x90);
    const velocity = LedEngine.getMidiVelocityForState(state);
    rememberOutgoingMidiMessage(status, midi, velocity);
    output.send([status, midi, velocity]);
    AppState.hardwareLEDState.set(midi, { output, offStatus:getMidiLightsStatus(0x80) });
}

function wipeHardwareLEDs() {
    AppState.hardwareLEDState.forEach((target, midi) => releaseMidiLight(midi, target));
}


function updateVirtualKeyVisual(midi, state) {
    const key = virtualKeys.get(midi);
    if (!key) return;
    const inRange = isMidiInPlayerRange(midi);
    if (key.inRange !== inRange) {
        key.element.classList.toggle('out-of-range', !inRange);
        key.inRange = inRange;
    }
    if (key.state === state) return;
    if (key.state) key.element.classList.remove(key.state);
    if (state) key.element.classList.add(state);
    key.state = state;
}

function findSatisfiedOrSustainedMatchForMidi(midi, midiTime = null) {
    const alreadyHit = AppState.expectedNotes.find(n => n.midi === midi && n.hit);
    if (alreadyHit) {
        return { midi, staffId: alreadyHit.staffId, mIdx: alreadyHit.mIdx, source: 'already-hit' };
    }

    // A delayed visual timer must not swallow a fresh Follow attack that
    // arrived after the visual sustain's original expiry.
    const sustained = AppState.sustainedVisuals.find(n => n.midi === midi &&
        !(midiTime != null && midiTime >= n.followReleaseMs))
        || AppState.visualNotesToStart.find(n => n.midi === midi);
    if (sustained) {
        return { midi, staffId: sustained.staffId, mIdx: sustained.mIdx ?? null, source: 'sustained-visual' };
    }

    return null;
}

function renderVirtualKeyboard(currentEntries = null, currentMeasureIdx = null, currentTimestamp = null) {
    globalThis.CompanionPDF?.updateBeatColor();
    const desiredStates = new Map();
    const previewStateMap = new Map();

    if (AppState.ledCalibrationMode) {
        if (AppState.ledCalibrationSelectedMidi != null && isMidiInPlayerRange(AppState.ledCalibrationSelectedMidi)) {
            desiredStates.set(AppState.ledCalibrationSelectedMidi, 'calibration');
        }

        LedEngine.renderFromStates(desiredStates);
        LedEngine.renderOutputs();

        for (let i = 21; i <= 108; i++) {
            const desiredClass = AppState.ledCalibrationSelectedMidi === i ? 'active' : null;
            updateVirtualKeyVisual(i, desiredClass);
        }

        return;
    }

    if ((AppState.mode === 'wait' || AppState.mode === 'follow') && Number.isFinite(currentTimestamp)) {
        AppState.sustainedVisuals = AppState.sustainedVisuals.filter(n => {
            return !Number.isFinite(n.endTimestamp) || currentTimestamp < n.endTimestamp;
        });
    }

    AppState.sustainedVisuals.forEach(n => {
        if (!isMidiInPlayerRange(n.midi)) return;
        const handRole = n.handRole || getAssignedHandRoleForStaff(n.staffId);
        desiredStates.set(n.midi, handRole === 'left' ? 'expected-l' : 'expected-r');
    });
    AppState.visualNotesToStart.forEach(n => {
        if (!isMidiInPlayerRange(n.midi)) return;
        const handRole = n.handRole || getAssignedHandRoleForStaff(n.staffId);
        desiredStates.set(n.midi, handRole === 'left' ? 'expected-l' : 'expected-r');
    });

    const previewDepth = getFuturePreviewDepth();
    let previewEvents = previewDepth > 0 ? (AppState.lastLedPreviewEvents || []) : [];

    if (currentEntries && currentMeasureIdx !== null && currentTimestamp !== null) {
        previewEvents = collectFutureLedPreviewEvents(
            currentEntries,
            currentMeasureIdx,
            currentTimestamp,
            previewDepth
        );
        AppState.lastLedPreviewEvents = previewEvents;
    }

    (previewEvents || []).forEach(event => {
        event.notes.forEach(note => {
            const currentState = previewStateMap.get(note.midi) || null;
            const nextState = chooseHigherPriorityLedState(currentState, note.state);
            if (nextState && nextState !== currentState) {
                previewStateMap.set(note.midi, nextState);
            }
        });
    });

    AppState.pressedKeys.forEach(midi => {
        // A held ornament is neutral. Leave the existing target or preview
        // visible if its pitch becomes required on the next beat.
        const owners = liveInputNotes.get(midi);
        if (owners && Array.from(owners.values()).every(press => press.ornament)) return;
        const previewState = previewStateMap.get(midi) || null;
        if (
            AppState.heldCorrectNotes.has(midi) &&
            (previewState === 'future1-l' || previewState === 'future1-r')
        ) {
            AppState.preExpectedHeldNotes.add(midi);
        }

        const currentState = desiredStates.get(midi) || null;
        const isCarryHeldIntoExpected =
            AppState.preExpectedHeldNotes.has(midi) &&
            (currentState === 'expected-l' || currentState === 'expected-r');

        if (isCarryHeldIntoExpected) {
            desiredStates.set(midi, currentState);
        } else if (currentState === 'expected-l' || currentState === 'expected-r') {
            if (AppState.correctHighlightEnabled) {
                desiredStates.set(midi, currentState === 'expected-l' ? 'pressed-l' : 'pressed-r');
            } else {
                desiredStates.set(midi, currentState);
            }
        } else if (previewState === 'future1-l' || previewState === 'future1-r') {
            desiredStates.set(midi, previewState);
        } else if (AppState.heldCorrectNotes.has(midi)) {
            const hasActiveSustainForMidi = AppState.sustainedVisuals.some(v => v.midi === midi)
                || AppState.visualNotesToStart.some(v => v.midi === midi)
                || AppState.expectedNotes.some(n => n.midi === midi);

            if (hasActiveSustainForMidi) {
                if (AppState.correctHighlightEnabled) {
                    const staffId = AppState.heldCorrectNotes.get(midi);
                    const active = [...AppState.expectedNotes, ...AppState.sustainedVisuals, ...AppState.visualNotesToStart].find(n => n.midi === midi);
                    desiredStates.set(midi, (active?.handRole || getAssignedHandRoleForStaff(staffId)) === 'left' ? 'pressed-l' : 'pressed-r');
                } else {
                    desiredStates.delete(midi);
                }
            } else {
                // Ignore keys that remain physically held after their musical/visual
                // lifespan has ended. They should not stay amber, but they also
                // should not fall through to wrong/red while still held.
                desiredStates.delete(midi);
            }
        } else {
            desiredStates.set(midi, AppState.isPlaying ? 'wrong' : 'active');
        }
    });

    const displayStates = previewDepth > 0
        ? applyLedFuturePreviewStates(desiredStates, previewEvents)
        : desiredStates;

    LedEngine.config.futurePreview = previewDepth;
    LedEngine.renderFromStates(displayStates);
    LedEngine.renderOutputs();

    const lightsId = AppState.ledOutputMode === 'midi' && !window.MidiLedTestController?.isRunning
        ? document.getElementById('midi-lights').value : 'none';
    const lights = lightsId !== 'none' ? midiAccess?.outputs.get(lightsId) : null;
    const output = lights?.state === 'disconnected' ? null : lights;
    for (let i = 21; i <= 108; i++) {
        const desiredClass = displayStates.get(i) || null;
        updateVirtualKeyVisual(i, desiredClass);
        if (output || AppState.hardwareLEDState.size) updateLEDHardware(i, desiredStates.get(i), output);
    }
}

function scheduleVisualTimeout(callback, delayMs) {
    const timers = AppState.activeTimeouts;
    const id = setTimeout(() => {
        if (timers !== AppState.activeTimeouts) return;
        timers.splice(timers.indexOf(id), 1);
        callback();
    }, delayMs);
    timers.push(id);
}

function clearSustainGuidance() {
    AppState.activeTimeouts.forEach(id => clearTimeout(id));
    AppState.activeTimeouts = [];
    AppState.sustainedVisuals = [];
    AppState.visualNotesToStart = [];
    AppState.heldCorrectNotes.clear();
}

function startVisualSustains() {
    const RETRIGGER_GAP_MS = 35;

    const pendingVisuals = AppState.visualNotesToStart;
    const retriggers = [];
    AppState.visualNotesToStart = [];

    const startOneVisual = (n) => {
        const vis = { midi: n.midi, handRole: n.handRole, staffId: n.staffId, mIdx: n.mIdx, endTimestamp: n.endTimestamp };
        if (AppState.mode === 'follow') vis.followReleaseMs = performance.now() + n.durationMs;
        AppState.sustainedVisuals.push(vis);

        if (!((AppState.mode === 'wait' || AppState.mode === 'follow') && Number.isFinite(n.endTimestamp))) {
            scheduleVisualTimeout(() => {
                const idx = AppState.sustainedVisuals.indexOf(vis);
                if (idx > -1) {
                    AppState.sustainedVisuals.splice(idx, 1);
                    renderVirtualKeyboard();
                }
            }, n.durationMs);
        }
    };

    pendingVisuals.forEach(n => {
        const sameMeasureAlreadyActive = AppState.sustainedVisuals.some(v =>
            v.midi === n.midi &&
            v.staffId === n.staffId &&
            v.mIdx === n.mIdx
        );

        if (sameMeasureAlreadyActive) {
            return;
        }

        const olderSamePitchActive = AppState.sustainedVisuals.some(v =>
            v.midi === n.midi &&
            v.staffId === n.staffId &&
            v.mIdx !== n.mIdx
        );

        if (olderSamePitchActive) {
            AppState.sustainedVisuals = AppState.sustainedVisuals.filter(v =>
                !(v.midi === n.midi && v.staffId === n.staffId)
            );
            retriggers.push(n);
        } else {
            startOneVisual(n);
        }
    });
    // The full pending chord was already painted when the target opened.
    // Only a retrigger gap changes that frame during the handoff to sustains.
    if (retriggers.length) {
        renderVirtualKeyboard();
        scheduleVisualTimeout(() => {
            retriggers.forEach(startOneVisual);
            renderVirtualKeyboard();
        }, RETRIGGER_GAP_MS);
    }
}

function clearFeedbackVisualStatePreserveScoring() {
    renderFeedbackOverlay({ newBeat: true });
    if (typeof window.clearStickyDebug === 'function') {
        window.clearStickyDebug();
    }
}

function clearVisuals() {
    AppState.pausedLoopHits = null;
    AppState.feedbackMeasureWindow = null;
    AppState.previousRealtimeGroup = null;
    AppState.activeHeldIncorrectFeedback.clear();
    AppState.releasedIncorrectFeedback.length = 0;
    clearFeedbackVisualStatePreserveScoring();
    clearSustainGuidance();
    AppState.expectedNotes = [];
    AppState.outOfRangeCurrentNotes = [];
    AppState.realtimeWrongPressInCurrentContext = false;
    AppState.preExpectedHeldNotes.clear();
    AppState.lastLedPreviewEvents = [];
    AppState.ledPreviewTraversalIndex = -1;
    AppState.followAdvanceInfo = null;
    AppState.currentExpectedContext = null;
    AppState.earlyGraceReservations.clear();
    wipeHardwareLEDs(); 
    renderVirtualKeyboard();
}


// ==========================================
// VIRTUAL KEYBOARD & DYNAMIC MIDI
// ==========================================
// Multiple fingers can share a pitch. Lifting the last one also invalidates a
// pending attack, even if the browser reuses its pointer ID before audio loads.
const virtualPointers = new Map();

async function ensureLiveAudioReady({ samples = true } = {}) {
    try {
        if (Tone.context.state !== 'running') {
            await Tone.start();
            if (Tone.context.state !== 'running') await Tone.context.resume();
        }
        if (samples) await ensurePianoSamplerLoaded().catch(() => false);
    } catch (err) {
        console.warn('Could not resume Tone.js audio context from user gesture.', err);
    }
}

function pressVirtualPointer(pointerId, midi) {
    if (virtualPointers.has(pointerId)) return;
    for (const press of virtualPointers.values()) {
        if (press.midi === midi) {
            press.contacts++;
            virtualPointers.set(pointerId, press);
            return;
        }
    }
    const press = { midi, contacts: 1 };
    virtualPointers.set(pointerId, press);
    // Grade at contact time. The sampler checks that the note is still held
    // before playing it, just as it does for a physical MIDI attack.
    ensureLiveAudioReady({ samples: false });
    triggerVirtualKey(midi, true, 'ui');
}

function releaseVirtualPointer(pointerId) {
    const press = virtualPointers.get(pointerId);
    if (!press) return;
    virtualPointers.delete(pointerId);
    if (--press.contacts === 0) triggerVirtualKey(press.midi, false, 'ui');
}

function releaseVirtualPointers() {
    for (const id of virtualPointers.keys()) releaseVirtualPointer(id);
}

function createKeyboard() {
    const kb = document.getElementById('virtual-keyboard');
    const blackIndices = [1, 3, 6, 8, 10];

    if (!kb) return;
    releaseVirtualPointers();
    kb.innerHTML = '';
    virtualKeys.clear();

    for (let i = 0; i < 88; i++) {
        const key = document.createElement('div');
        const midi = i + 21;
        const isBlack = blackIndices.includes((i + 9) % 12);

        key.className = `key ${isBlack ? 'black' : 'white'}`;
        const inRange = isMidiInPlayerRange(midi);
        key.classList.toggle('out-of-range', !inRange);
        virtualKeys.set(midi, {element:key, state:null, inRange});
        key.dataset.midi = midi;
        // Use only one event family per browser so a touch cannot also start a mouse note.
        if (window.PointerEvent) {
            key.addEventListener('pointerdown', event => {
                event.preventDefault();
                try { key.setPointerCapture(event.pointerId); } catch (_) {}
                pressVirtualPointer(event.pointerId, midi);
            });
            key.addEventListener('lostpointercapture', event => releaseVirtualPointer(event.pointerId));
            key.addEventListener('pointerleave', event => {
                if (event.pointerType === 'mouse') releaseVirtualPointer(event.pointerId);
            });
        } else {
            key.addEventListener('mousedown', event => {
                event.preventDefault();
                pressVirtualPointer('mouse', midi);
            });
            key.addEventListener('mouseleave', () => releaseVirtualPointer('mouse'));
            key.addEventListener('touchstart', event => {
                event.preventDefault();
                for (const touch of event.changedTouches) {
                    if (touch.target === key) pressVirtualPointer(touch.identifier, midi);
                }
            }, { passive: false });
        }

        kb.appendChild(key);
    }
}


function isMidiLedRenderableState(stateClass) {
    return stateClass === 'expected-l' || stateClass === 'expected-r';
}

function getMidiOutStatus(baseStatus) {
    return typeof getMidiStatus === 'function'
        ? getMidiStatus(baseStatus, AppState.midiOutChannel || 1)
        : (baseStatus + (Math.max(1, Math.min(16, Number(AppState.midiOutChannel) || 1)) - 1));
}

function getMidiLightsStatus(baseStatus) {
    return typeof getMidiStatus === 'function'
        ? getMidiStatus(baseStatus, AppState.midiLightsChannel || 1)
        : (baseStatus + (Math.max(1, Math.min(16, Number(AppState.midiLightsChannel) || 1)) - 1));
}

function getSelectedMidiOutOutput() {
    if (!midiAccess) return null;
    const outId = document.getElementById('midi-out')?.value || 'none';
    if (outId === 'none') return null;
    const output = midiAccess.outputs.get(outId);
    return (output && output.state !== 'disconnected') ? output : null;
}


function getLiveAudioTime() {
    if (typeof Tone?.immediate === 'function') return Tone.immediate();
    return Tone.now();
}

function normalizeLiveVelocity(velocity) {
    const numericVelocity = Number(velocity);
    const clampedMidi = Math.max(1, Math.min(127, Number.isFinite(numericVelocity) ? numericVelocity : 100));
    return {
        midi: clampedMidi,
        gain: Math.max(0.05, Math.min(1, clampedMidi / 127))
    };
}

function getLiveMonitoringVelocity(source, velocity = 100) {
    if (source !== 'midi') return velocity;
    const boostPercent = Math.max(50, Math.min(200, Number(AppState.midiInBoost) || 100));
    return Math.max(1, Math.min(127, Math.round((Number(velocity) || 100) * (boostPercent / 100))));
}

function playLocalPianoNote(midi, velocity = 100, durationMs = null, options = {}) {
    if (!Number.isFinite(midi) || midi < 0) return;
    const noteName = getSamplerNoteName(midi);
    if (!noteName) return;

    if (options.playbackRunId != null && (options.playbackRunId !== playbackRunId || !AppState.isPlaying)) return;
    if (options.hold && !activePedalNotes.has(options.hold)) return;

    if (!pianoSamplerReady && !pianoSampler.layeredReady && !options.livePress?.sampleReady) {
        // Restored desktop pianos wait for first use. Let a first monitored
        // MIDI key use the same quick Standard attack as a virtual key.
        const singleKey = (options.livePress?.source === 'ui' ||
            (options.livePress?.source === 'midi' && SalamanderPiano.isDesktopQuality(AppState.pianoQuality))) &&
            !pianoSamplerReadyPromise;
        const loading = singleKey ? prepareVirtualSample(midi, true) : ensurePianoSamplerLoaded();
        loading
            .then(() => {
                // A live note may already have ended or been replaced while samples loaded.
                if (options.livePress && (!options.livePress.active || !shouldRouteLiveSourceToLocalAudio(options.livePress.source))) return;
                if (options.livePress) options.livePress.sampleReady = true;
                if (!AppState.audioEnabled?.virtual && !AppState.audioEnabled?.instrument && !AppState.audioEnabled?.left && !AppState.audioEnabled?.right && !AppState.audioEnabled?.other) return;
                playLocalPianoNote(midi, velocity, durationMs, options);
            })
            .catch(() => {
                if (singleKey) showScoreFileHint('Could not load this piano sound. Check the connection and try again.');
            });
        return;
    }

    const normalized = normalizeLiveVelocity(velocity);
    const liveTime = getLiveAudioTime();
    if (options.lowLatencyLive || options.retrigger !== false) {
        pianoSampler.triggerRelease(noteName, liveTime);
    }
    // Tone captures release on each source at attack; restore the shared default
    // synchronously so ordinary score notes and live input keep their envelope.
    const savedRelease = pianoSampler.release;
    let voice;
    try {
        if (options.staccato) pianoSampler.release = Math.min(savedRelease, 0.08);
        voice = pianoSampler.triggerAttack(noteName, liveTime, normalized.gain,
            options.layerVelocity ?? normalized.midi, !!options.livePress);
    } finally {
        pianoSampler.release = savedRelease;
    }
    if (options.hold) {
        options.hold.release = () => pianoSampler.triggerRelease(noteName, getLiveAudioTime(), voice);
    } else if (Number.isFinite(durationMs) && durationMs > 0) {
        const scheduleRelease = options.playbackRunId != null ? schedulePlaybackTimeout : setTimeout;
        scheduleRelease(() => pianoSampler.triggerRelease(noteName, getLiveAudioTime(), voice), durationMs);
    }
}

function getRoutingEnabledForRole(bucket, roleKey) {
    return !!(bucket && bucket[roleKey]);
}

function getSourceRoleKey(source) {
    if (source === 'midi') return 'instrument';
    if (source === 'ui') return 'virtual';
    return null;
}

function syncTrainerRoutingUiState() {
    const hasMidiOut = !!getSelectedMidiOutOutput();
    const summary = document.getElementById('trainer-midi-out-summary');
    const midiOutCard = document.getElementById('trainer-midiout-card');
    const summaryHint = document.getElementById('trainer-midi-out-summary-hint');
    if (summary) {
        if (hasMidiOut) {
            const outName = document.getElementById('midi-out')?.selectedOptions?.[0]?.textContent?.replace(/\s*\(Disconnected\)\s*$/, '') || 'MIDI Out';
            summary.textContent = `Send playback and input to ${outName}.`;
            summary.classList.remove('is-disabled');
            summaryHint?.classList.add('hidden');
        } else {
            summary.textContent = 'No MIDI device selected.';
            summary.classList.add('is-disabled');
            summaryHint?.classList.remove('hidden');
        }
    }
    midiOutCard?.classList.toggle('is-disabled', !hasMidiOut);
    const midiOutVolumeSlider = document.getElementById('slider-midiout-vol');
    const midiOutVolumeInput = document.getElementById('val-midiout-vol');
    if (midiOutVolumeSlider) midiOutVolumeSlider.disabled = !hasMidiOut;
    if (midiOutVolumeInput) midiOutVolumeInput.disabled = !hasMidiOut;
    ['enable-midiout-hand-staves', 'enable-midiout-other', 'enable-midiout-instrument', 'enable-midiout-virtual-keyboard'].forEach((id) => {
        const input = document.getElementById(id);
        if (!input) return;
        const shouldDisable = !hasMidiOut || (id === 'enable-midiout-other' && AppState.mode === 'wait');
        input.disabled = shouldDisable;
        input.closest('label')?.classList.toggle('is-disabled', shouldDisable);
    });
    syncTempoMetronomeDependentUi();
    refreshFollowModeNote();
}

function shouldRouteLiveSourceToLocalAudio(source) {
    const roleKey = getSourceRoleKey(source);
    return roleKey ? getRoutingEnabledForRole(AppState.audioEnabled, roleKey) : false;
}

function shouldRouteLiveSourceToMidiOut(source) {
    const roleKey = getSourceRoleKey(source);
    return roleKey ? getRoutingEnabledForRole(AppState.midiOutEnabled, roleKey) : false;
}

function getMidiOutExpressionValue(value = AppState.midiOutVolume) {
    const percent = Math.max(0, Math.min(100, Number(value) || 0));
    return Math.max(0, Math.min(127, Math.round((percent / 100) * 127)));
}

function sendMidiOutExpressionLevel(value = AppState.midiOutVolume) {
    const output = getSelectedMidiOutOutput();
    if (!output) return false;
    const status = getMidiOutStatus(0xB0);
    output.send([status, 11, getMidiOutExpressionValue(value)]);
    return true;
}

function sendMidiOutNoteOn(midi, velocity = 100, output = getSelectedMidiOutOutput(), sustained = false) {
    if (!output) return false;
    // A live or score retrigger takes ownership of a sustained pitch. An old
    // ordinary timeout must also be unable to cut off a new sustained attack.
    if (sustained || activePedalNotes.size) {
        const offStatus = getMidiOutStatus(0x80);
        for (const prior of activeScoreMidiNotes) {
            if (prior.midi === midi && prior.output === output && prior.offStatus === offStatus &&
                (sustained || activePedalNotes.has(prior))) {
                activePedalNotes.delete(prior);
                prior.release();
            }
        }
    }
    const status = getMidiOutStatus(0x90);
    const finalVelocity = normalizeLiveVelocity(velocity).midi;
    rememberOutgoingMidiMessage(status, midi, finalVelocity);
    output.send([status, midi, finalVelocity]);
    return true;
}

function sendMidiOutNoteOff(midi, output = getSelectedMidiOutOutput(), status = getMidiOutStatus(0x80)) {
    if (!output || output.state === 'disconnected') return false;
    rememberOutgoingMidiMessage(status, midi, 0);
    output.send([status, midi, 0]);
    return true;
}

function schedulePlaybackForDestinations(midi, durationMs, velocity = 100, options = {}) {
    // The sampler and MIDI port both need a discrete note. Accompaniment
    // may still use valid pitches beyond the player's keyboard.
    if (!Number.isInteger(midi) || midi < 0 || midi > 127) return;
    if (durationMs <= 0) return;

    if (options.toLocalAudio) {
        playScheduledPlaybackNote(midi, velocity, durationMs, options);
    }

    if (options.toMidiOut) {
        // A route change applies to future attacks. This note still belongs
        // to the port and channel where it started.
        const output = getSelectedMidiOutOutput();
        const sustained = Number.isFinite(options.pedalEnd);
        if (!sendMidiOutNoteOn(midi, velocity, output, sustained)) return;
        const offStatus = getMidiOutStatus(0x80);
        const note = { midi, output, offStatus, pedalEnd: options.pedalEnd };
        activeScoreMidiNotes.add(note);
        note.release = () => {
            if (activeScoreMidiNotes.delete(note)) sendMidiOutNoteOff(midi, output, offStatus);
        };
        if (sustained) activePedalNotes.add(note);
        else schedulePlaybackTimeout(note.release, durationMs);
    }
}

// MIDI access, device population, and connection listeners now live in js/midi.js.

function triggerVirtualKey(midi, isPressed, source = 'midi', velocity = 100, eventTime = null, inputChannel = 0) {
    const owner = source === 'midi' ? inputChannel : source;
    if (isPressed) {
        const followAttackTime = AppState.isPlaying && AppState.mode === 'follow' ? Tone.now() : null;
        let gatedMidiTime = null;
        if (source === 'midi' && AppState.isPlaying && !AppState.countInActive && !AppState.ledCalibrationMode &&
            (AppState.mode === 'wait' || AppState.mode === 'follow') && Number.isFinite(eventTime) && eventTime > 0) {
            const age = performance.now() - eventTime;
            if (age >= 0 && age <= MAX_QUEUED_MIDI_AGE_MS) gatedMidiTime = eventTime;
        }
        AppState.pressedKeys.add(midi);
        const owners = liveInputNotes.get(midi) || new Map();
        if (owners.has(owner)) releaseLiveInputNote(midi, owner);
        const press = { source, active: true, local: shouldRouteLiveSourceToLocalAudio(source) };
        owners.set(owner, press);
        liveInputNotes.set(midi, owners);
        
        const liveVelocity = (source === 'midi' && AppState.inputVelocityEnabled) ? velocity : 100;
        const localAudioVelocity = getLiveMonitoringVelocity(source, liveVelocity);

        if (press.local) {
            playLocalPianoNote(midi, localAudioVelocity, null, {
                lowLatencyLive: source === 'ui' ? true : !!AppState.liveLowLatencyMonitoringEnabled,
                livePress: press,
                layerVelocity: liveVelocity,
                retrigger: true
            });
        }

        if (shouldRouteLiveSourceToMidiOut(source)) {
            press.output = getSelectedMidiOutOutput();
            press.offStatus = getMidiOutStatus(0x80);
            // A single output pitch/channel needs a balanced note-on/off pair
            // even when two input channels are holding that same note.
            if (press.output && !sharesLiveOutput(owners, press)) {
                sendMidiOutNoteOn(midi, normalizeLiveVelocity(liveVelocity).midi);
            }
        }

        if (AppState.ledCalibrationMode) {
            selectLedCalibrationMidi(midi);
            renderVirtualKeyboard();
            return;
        }
        
        // Keep monitoring and key releases live during the count, without grading.
        if (AppState.isPlaying && !AppState.countInActive) {
            if (source === 'midi' && AppState.mode === 'realtime' && Number.isFinite(eventTime) &&
                creditQueuedRealtimeAttack(midi, eventTime)) {
                renderVirtualKeyboard();
                return;
            }
            // A stalled page may deliver two real attacks before the first
            // chord's transition timer runs. Complete only a due transition.
            if (gatedMidiTime != null) AppState.currentExpectedContext?.advanceIfDue?.(gatedMidiTime);
            const expectedMatch = findExpectedMatchForMidi(midi);
            // A real target always wins. An optional ornament must not reserve
            // an attack that happens to have the same pitch on a later beat.
            if (!expectedMatch && ScoreOrnaments.match(midi)) {
                press.ornament = true;
                renderVirtualKeyboard();
                return;
            }
            const sustainMatch = !expectedMatch ? findSatisfiedOrSustainedMatchForMidi(midi, gatedMidiTime) : null;
            let earlyGraceReservation = null;
            if (!expectedMatch) {
                earlyGraceReservation = tryReserveRealtimeEarlyAttack(midi, eventTime);
                if (!earlyGraceReservation && !sustainMatch) {
                    earlyGraceReservation = tryReserveRealtimeUpcomingHeldNote(midi);
                }
                if (!earlyGraceReservation && (!sustainMatch || sustainMatch.source === 'already-hit')) {
                    earlyGraceReservation = tryReserveSingleHandEarlyGrace(midi);
                }
            }
            const isCorrect = !!expectedMatch;
            const isAcceptedRepeat = !expectedMatch && !!sustainMatch;
            const isEarlyGraceReserved = !!earlyGraceReservation;
            if (earlyGraceReservation) {
                earlyGraceReservation.inputSource = source;
                if (isFollowDynamicActive()) {
                    earlyGraceReservation.followAttackMs = gatedMidiTime ?? performance.now();
                }
            }
            const targetStaffId = expectedMatch ? expectedMatch.staffId : (sustainMatch ? sustainMatch.staffId : (earlyGraceReservation ? earlyGraceReservation.staffId : null));
            
            if (AppState.practice.left || AppState.practice.right) {
                const forceMIdx = expectedMatch ? expectedMatch.mIdx : null;
                const anchor = expectedMatch ? expectedMatch.anchor : null;

                debugLogEvent('KEY_PRESS_MATCH_RESULT', {
                    midi,
                    isCorrect,
                    isAcceptedRepeat,
                    isEarlyGraceReserved,
                    targetStaffId,
                    forceMIdx,
                    sustainMatch: sustainMatch ? {
                        midi: sustainMatch.midi,
                        staffId: sustainMatch.staffId,
                        mIdx: sustainMatch.mIdx,
                        source: sustainMatch.source
                    } : null,
                    anchor: anchor ? { x: anchor.x, y: anchor.y } : null,
                    expectedMatch: expectedMatch ? {
                        midi: expectedMatch.midi,
                        staffId: expectedMatch.staffId,
                        mIdx: expectedMatch.mIdx,
                        hit: expectedMatch.hit
                    } : null
                });

                if (isCorrect) {
                    drawExpectedNoteFeedback(expectedMatch, true, forceMIdx);
                    AppState.score.correct++;
                    globalThis.PracticeHistory?.input(source);
                    AppState.heldCorrectNotes.set(midi, targetStaffId);
                    updateScoreDisplay();
                } else if (isAcceptedRepeat || isEarlyGraceReserved) {
                    AppState.heldCorrectNotes.set(midi, targetStaffId);
                } else {
                    if (AppState.mode === 'realtime') {
                        AppState.realtimeWrongPressInCurrentContext = true;
                    }
                    registerHeldIncorrectFeedback(midi, targetStaffId, forceMIdx, anchor);
                    globalThis.CompanionPDF?.wrongBeat(midi);
                    AppState.score.wrong++;
                    globalThis.PracticeHistory?.input(source, true);
                    updateScoreDisplay();
                }
            }

            if (isCorrect) {
                expectedMatch.hit = true;
                ScoreOrnaments.hit(expectedMatch);
                if (AppState.mode === 'wait' || AppState.mode === 'follow') {
                    checkWaitModeAdvance(followAttackTime, gatedMidiTime);
                }
            }
        }
    } else {
        if (!releaseLiveInputNote(midi, owner)) return;
        AppState.pressedKeys.delete(midi);
        AppState.heldCorrectNotes.delete(midi); 
        AppState.preExpectedHeldNotes.delete(midi);
        const earlyReservation = AppState.earlyGraceReservations.get(midi);
        if (!earlyReservation || !earlyReservation.allowTapCarry) {
            AppState.earlyGraceReservations.delete(midi);
        }
        releaseHeldIncorrectFeedback(midi);
    }
    
    renderVirtualKeyboard();
}

// Grading and key highlights stay pitch-based. Track live sources separately
// so an input change or one finger lifting cannot release someone else's note.
const liveInputNotes = new Map();

function sharesLiveOutput(owners, press) {
    for (const other of owners.values()) {
        if (other !== press && other.output === press.output && other.offStatus === press.offStatus) return true;
    }
    return false;
}

function releaseLiveInputNote(midi, owner) {
    const owners = liveInputNotes.get(midi);
    const press = owners?.get(owner);
    if (!press) return false;
    press.active = false;
    owners.delete(owner);
    // A virtual contact may have sounded while a second owner still awaits
    // the full bank. Release the pitch when its last local owner leaves.
    if (press.local && ![...owners.values()].some(other => other.local)) {
        const noteName = getSamplerNoteName(midi);
        if (noteName) pianoSampler.releaseLive(noteName, getLiveAudioTime());
    }
    if (press.output && !sharesLiveOutput(owners, press)) {
        sendMidiOutNoteOff(midi, press.output, press.offStatus);
    }
    if (owners.size) return false;
    liveInputNotes.delete(midi);
    return true;
}

function releaseMidiInputNotes(keepChannel = null) {
    for (const [midi, owners] of liveInputNotes) {
        for (const [channel, press] of owners) {
            if (press.source === 'midi' && channel !== keepChannel) {
                triggerVirtualKey(midi, false, 'midi', 0, null, channel);
            }
        }
    }
}


// ==========================================
// WAIT MODE ENGINE
// ==========================================

// ===== Trainer mode flow =====

function checkWaitModeAdvance(attackTime = null, gatedMidiTime = null, alreadySatisfied = false) {
    if (!AppState.isPlaying || (AppState.mode !== 'wait' && AppState.mode !== 'follow') || !AppState.isAudioBusy) return;

    if (AppState.expectedNotes.length === 0) return; 

    const allHit = AppState.expectedNotes.every(n => n.hit);
    
    if (allHit) {
        AppState.isAudioBusy = false;
        const satisfiedAt = AppState.mode === 'follow' ? (attackTime ?? Tone.now()) : null;
        if (AppState.followDynamicEnabled && satisfiedAt != null) {
            const info = AppState.followAdvanceInfo;
            // A carried chord completes at its last real attack, independent of its opening callback.
            const hitMs = alreadySatisfied
                ? Math.max(...AppState.expectedNotes.map(note => note.followAttackMs))
                : gatedMidiTime ?? performance.now();
            recordFollowDynamicHit(hitMs / 1000, alreadySatisfied || hitMs <= info?.openedAtMs);
        }
        
        AppState.pendingAudio.forEach(audio => {
            schedulePlaybackForDestinations(audio.midi, audio.durationMs, audio.velocity ?? 100, audio);
        });
        AppState.pendingAudio = []; 

        // Keep practicing-hand sustain visuals active in wait/follow modes so notes that
        // legitimately ring across later beats remain visible until their visual
        // duration ends. We only clear stale held-correct states when a note is no
        // longer expected or visually sustained.
        startVisualSustains();

        const loopRestart = AppState.pendingLoopRestart;
        AppState.pendingLoopRestart = null;
        const advance = () => {
            globalThis.CompanionPDF?.finishBeat(AppState.expectedNotes);
            if (loopRestart) {
                loopRestart.callback();
            } else {
                updatePlaybackPosition();
                playbackLoop();
            }
        };
        const followInfo = AppState.followAdvanceInfo || null;
        const shouldFollow = AppState.mode === 'follow' && followInfo && Number.isFinite(followInfo.waitSeconds);
        if (shouldFollow) {
            const fullWaitSeconds = Math.max(0, followInfo.waitSeconds);
            // Exclude MIDI delivery delay from the player's response time.
            // Accompaniment, clicks and a genuinely late restart stay on Tone.
            const elapsed = gatedMidiTime == null ? satisfiedAt - followInfo.openedAt
                : Math.max(0, gatedMidiTime - followInfo.openedAtMs) / 1000;
            const playerRemaining = fullWaitSeconds - elapsed;
            if (playerRemaining < fullWaitSeconds * FOLLOW_ME_MIN_WAIT_RATIO) {
                AppState.anchorTime = satisfiedAt + fullWaitSeconds;
            }

            scheduleMetronomeForPlaybackWindow(
                satisfiedAt,
                followInfo.currentMeasureIdx,
                followInfo.currentTimestamp,
                Math.max(0, AppState.anchorTime - satisfiedAt),
                followInfo.beatsToWait
            );
            // The first chord may itself arrive after the deadline. Preserve
            // that deadline when comparing a second queued attack.
            const remainingMs = (AppState.anchorTime - Tone.now()) * 1000;
            schedulePedalWindow(AppState.currentExpectedContext, remainingMs);
            const due = !loopRestart && AppState.currentExpectedContext ? performance.now() + remainingMs : null;
            scheduleGatedAdvance(advance, Math.max(0, Math.round(remainingMs)), due);
            return;
        }

        if (loopRestart && AppState.mode === 'wait') {
            AppState.currentExpectedContext.waitCountInAtSec = Tone.now() + loopRestart.waitSeconds;
        }
        const delayMs = loopRestart ? Math.max(0, loopRestart.waitSeconds * 1000) : 10;
        const due = !loopRestart && gatedMidiTime != null ? gatedMidiTime + delayMs : null;
        scheduleGatedAdvance(advance, delayMs, due);
    }
}

function updatePlaybackPosition() {
    const it = osmd.cursor.Iterator;
    // At an early Fine, OSMD 3 walks back and forward to draw the end
    // barline. That can clear EndReached and restart in a skipped ending.
    // Leave the cursor on the last played entry in that case.
    if (it?.EndReached && it.CurrentMeasureIndex < osmd.Sheet.SourceMeasures.length) return;
    osmd.cursor.update();
    handleAutoScroll();
}

function scheduleGatedAdvance(advance, delayMs, dueMs) {
    const context = AppState.currentExpectedContext;
    const mode = AppState.mode;
    const finish = () => {
        if (context) delete context.advanceIfDue;
        if (AppState.mode === mode && AppState.currentExpectedContext === context) advance();
    };
    const timer = schedulePlaybackTimeout(finish, delayMs);
    if (dueMs == null || !context || osmd.cursor.Iterator.EndReached) return;

    // Never jump over an unsatisfied group, a loop hold or a rest. An early
    // Follow tap still uses the existing one-hand reservation path.
    context.advanceIfDue = stamp => {
        if (stamp < dueMs || mode !== AppState.mode || AppState.isAudioBusy ||
            (mode === 'follow' && Tone.now() < AppState.anchorTime)) return;
        if (!playbackTimeouts.delete(timer)) return; // cancelled or already consumed
        clearTimeout(timer);
        finish();
    };
}

function scheduleSatisfiedGroup() {
    // A carried attack satisfied this target as it opened, even if the
    // zero-delay callback that dispatches accompaniment runs later.
    const openedAt = AppState.followAdvanceInfo?.openedAtMs;
    schedulePlaybackTimeout(() => checkWaitModeAdvance(null, openedAt, true), 0);
}


// ==========================================
// UI LISTENERS & SYNC LOGIC
// ==========================================
function followModeNote() {
    const hand = AppState.playback.left ? 'Left hand' : AppState.playback.right ? 'Right hand' : '';
    const handOnly = hand ? hand + ' automatically' : '';
    if (!HandAssignment.ready()) return handOnly || 'Any enabled accompaniment';
    if (!HandAssignment.hasAccompaniment()) {
        return handOnly || 'No accompaniment. Try Wait for Me to play at your own pace.';
    }
    if (!HandAssignment.playAccompaniment()) {
        return hand ? hand + ' · accompaniment off' : 'Accompaniment off in Hand assignment';
    }
    const local = AppState.audioEnabled.other && Number(document.getElementById('slider-piano-vol').value) > 0;
    const midi = AppState.midiOutEnabled.other && AppState.midiOutVolume > 0 && getSelectedMidiOutOutput();
    if (local || midi) return hand ? hand + ' + accompaniment' : 'Accompaniment only';
    return hand ? hand + ' · accompaniment muted' : 'Accompaniment muted. Check Audio / Routing.';
}

// Called when a score loads or its hand assignment changes.
function refreshFollowModeNote() {
    if (AppState.mode !== 'follow') return;
    const note = document.getElementById('practice-wait-note');
    if (!note) return;
    const text = followModeNote();
    if (note.textContent !== text) note.textContent = text;
}

function syncFollowOptions() {
    const isFollow = AppState.mode === 'follow';
    document.getElementById('practice-hand-checkboxes').hidden = isFollow;
    document.getElementById('follow-options').hidden = !isFollow;
    const hand = AppState.practice.left ? (AppState.practice.right ? 'both' : 'left') : 'right';
    document.getElementById('follow-hand-' + hand).checked = true;
    document.getElementById('check-follow-dynamic').checked = AppState.followDynamicEnabled;
}

function applyModeSettings() {
    globalThis.SpeedTrainer?.sync();
    applyToneLatencyProfileForMode();
    const isWait = AppState.mode === 'wait';
    const isFollow = AppState.mode === 'follow';

    if (isWait && !AppState.waitTempo && hasPlayableScore) {
        // A typed BPM can be more precise than the displayed whole percent.
        AppState.waitTempo = {baseBpm:AppState.baseBpm, bpm:Tone.Transport.bpm.value};
    } else if (!isWait && AppState.waitTempo) {
        AppState.waitTempo = null;
        if (hasPlayableScore) updateTempo('percent', Math.round(AppState.speedPercent * 100), {fromScore:true});
    }
    syncActiveHandStateFromMode();

    const practiceLeftToggle = document.getElementById('practice-lh');
    const practiceRightToggle = document.getElementById('practice-rh');
    const playbackLeftToggle = document.getElementById('enable-staff-lh');
    const playbackRightToggle = document.getElementById('enable-staff-rh');
    const audioHandsToggle = document.getElementById('enable-hand-staves');
    const otherAudioToggle = document.getElementById('enable-other');
    const midiOutHandsToggle = document.getElementById('enable-midiout-hand-staves');
    const playbackRow = document.querySelector('.practice-playback-row');
    const waitNoteRow = document.getElementById('practice-wait-note-row');
    const waitNote = document.getElementById('practice-wait-note');

    if (practiceLeftToggle) practiceLeftToggle.checked = AppState.practice.left;
    if (practiceRightToggle) practiceRightToggle.checked = AppState.practice.right;
    syncFollowOptions();
    if (playbackLeftToggle) playbackLeftToggle.checked = AppState.playback.left;
    if (playbackRightToggle) playbackRightToggle.checked = AppState.playback.right;

    // Keep Audio/Routing hand-staff preferences untouched when switching modes.
    // Wait mode blocks score playback behaviorally, but it must not rewrite or visually
    // uncheck the user's saved routing choices in More -> Audio/Routing.

    if (practiceLeftToggle) {
        practiceLeftToggle.disabled = false;
        practiceLeftToggle.closest('label')?.classList.toggle('is-disabled', false);
    }
    if (practiceRightToggle) {
        practiceRightToggle.disabled = false;
        practiceRightToggle.closest('label')?.classList.toggle('is-disabled', false);
    }
    const playbackDisabled = isWait || isFollow;

    if (playbackLeftToggle) {
        playbackLeftToggle.disabled = playbackDisabled;
        playbackLeftToggle.closest('label')?.classList.toggle('is-disabled', playbackDisabled);
    }
    if (playbackRightToggle) {
        playbackRightToggle.disabled = playbackDisabled;
        playbackRightToggle.closest('label')?.classList.toggle('is-disabled', playbackDisabled);
    }
    playbackRow?.classList.toggle('is-disabled', playbackDisabled);
    if (audioHandsToggle) {
        audioHandsToggle.disabled = false;
        audioHandsToggle.closest('label')?.classList.toggle('is-disabled', false);
    }
    if (otherAudioToggle) otherAudioToggle.disabled = isWait;
    if (midiOutHandsToggle) {
        const disableMidiOutHands = !getSelectedMidiOutOutput();
        midiOutHandsToggle.disabled = disableMidiOutHands;
        midiOutHandsToggle.closest('label')?.classList.toggle('is-disabled', disableMidiOutHands);
    }

    let modeNote = '';
    if (isWait) modeNote = 'Score playback off';
    else if (isFollow) modeNote = followModeNote();
    waitNoteRow?.classList.toggle('is-hidden', !modeNote);
    waitNoteRow?.classList.toggle('is-disabled-context', playbackDisabled && !!modeNote);
    if (waitNote) {
        waitNote.textContent = modeNote;
        waitNote.classList.toggle('is-disabled', !modeNote);
    }
    syncTrainerRoutingUiState();
}

function initLedSimulatorToggleControl() {
    return;
}

(function ensureFuturePreviewControls() {
    const existingCheckbox = document.getElementById('check-future-preview');
    if (!existingCheckbox) return;

    const existingSelect = document.getElementById('select-future-depth');
    if (existingSelect && existingSelect.parentNode) {
        existingSelect.parentNode.removeChild(existingSelect);
    }

    AppState.futurePreviewDepth = 1;
    existingCheckbox.checked = AppState.futurePreviewEnabled;
    existingCheckbox.addEventListener('change', (e) => {
        AppState.futurePreviewEnabled = e.target.checked;
        AppState.futurePreviewDepth = 1;
        setStoredBool(TRAINER_FUTURE_PREVIEW_STORAGE_KEY, AppState.futurePreviewEnabled);
        AppState.lastLedPreviewEvents = [];
        renderVirtualKeyboard();
    });

    const correctHighlightCheckbox = document.getElementById('check-correct-highlight');
    if (correctHighlightCheckbox) {
        correctHighlightCheckbox.checked = AppState.correctHighlightEnabled;
        if (!correctHighlightCheckbox.dataset.boundCorrectHighlight) {
            correctHighlightCheckbox.dataset.boundCorrectHighlight = 'true';
            correctHighlightCheckbox.addEventListener('change', (e) => {
                AppState.correctHighlightEnabled = e.target.checked;
                setStoredBool(TRAINER_CORRECT_HIGHLIGHT_STORAGE_KEY, AppState.correctHighlightEnabled);
                renderVirtualKeyboard();
            });
        }
    }
})();


// ===== Toolbar shell + floating panel coordination =====
// Extracted to js/toolbar-ui.js

// ===== Score library + drawer workflow =====
// Extracted to js/score-library.js and js/scores-ui.js

document.getElementById('check-keyboard').addEventListener('change', (e) => {
    const kbContainer = document.getElementById('virtual-keyboard-container');
    setStoredBool(TRAINER_KEYBOARD_STORAGE_KEY, e.target.checked);
    if (e.target.checked) {
        kbContainer.classList.remove('hidden');
        renderVirtualKeyboard(); 
    } else {
        kbContainer.classList.add('hidden');
    }
    positionLedCalibrationPanel();
    window.dispatchEvent(new Event('resize')); 
});

document.getElementById('check-measure-highlight').addEventListener('change', (e) => {
    AppState.measureHighlightEnabled = e.target.checked;
    setStoredBool(TRAINER_MEASURE_HIGHLIGHT_STORAGE_KEY, AppState.measureHighlightEnabled);
    GeometryEngine.renderMeasureHighlight();
});

document.getElementById('check-feedback').addEventListener('change', (e) => {
    AppState.feedbackEnabled = e.target.checked;
    setStoredBool(TRAINER_FEEDBACK_STORAGE_KEY, AppState.feedbackEnabled);
    globalThis.CompanionPDF?.feedbackChanged();
    if (!e.target.checked) {
        GeometryEngine.clearSvgFeedback();
    } else {
        renderFeedbackOverlay();
    }
    if (typeof window.syncSettingsDebugVisibility === 'function') {
        window.syncSettingsDebugVisibility();
    }
});

document.querySelectorAll('input[name="practice-mode"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
        if (!e.target.checked) return;

        const nextMode = e.target.value;
        if (AppState.isPlaying || AppState.countInActive || playbackStartPending) {
            pausePlaybackFromToolbar();
        }
        globalThis.PracticeHistory?.interrupt();
        AppState.mode = nextMode;
        appLocalStorage.setItem(TRAINER_MODE_STORAGE_KEY, AppState.mode);
        clearScheduledMetronomeEvents();
        stopWaitModeMetronome();
        silencePlaybackOutputsImmediately();
        clearTransientPlaybackState({ clearVisualState: true });
        applyModeSettings();
        applyToneLatencyProfileForMode();
        updatePianoVolume(pianoVolSlider ? pianoVolSlider.value : 80);
        updateMetroVolume(metroVolSlider ? metroVolSlider.value : 50);
    });
});


// ===== Playback navigation + metronome scheduling =====

// Replaying iterator steps restores OSMD's own repeat/ending state.
function seekCompanionVisit(step, sourceMeasure) {
    pausePlaybackFromToolbar();
    AppState.resumePending = false;
    globalThis.PracticeHistory?.interrupt();
    if (AppState.looper.enabled && sourceMeasure != null) {
        seekPracticeMeasure(sourceMeasure - 1);
    } else {
        osmd.cursor.reset();
        for (let i = 0; i < step && !osmd.cursor.Iterator.EndReached; i++) {
            osmd.cursor.Iterator.moveToNext();
        }
    }
    globalThis.SpeedTrainer?.seek();
    syncStepTempo();
    osmd.cursor.update();
    clearVisuals();
    handleAutoScroll(true, true, 'pdf');
}


// WARNING:
// Count-in and metronome startup are timing-sensitive.
// Keep transport startup, visual pulse timing, and playback handoff aligned when adjusting this flow.
let ptNeedsImmediateResumeStart = false;

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && !AppState.isPlaying) {
        ptNeedsImmediateResumeStart = true;
    }
});

function consumeImmediateResumeStartFlag() {
    const shouldBypass = ptNeedsImmediateResumeStart;
    ptNeedsImmediateResumeStart = false;
    return shouldBypass;
}

// Stop invalidates callbacks even if another run starts before they dispatch.
let playbackRunId = 0;
const playbackTimeouts = new Set();
const playbackFrames = new Set();
const activeScoreMidiNotes = new Set();
const activePedalNotes = new Set();
let playbackStartPending = false;

// Delay score note-offs only. Channel-wide CC64 would also sustain live input
// and other instruments. The cursor owns exact boundaries and structural jumps.
function releasePedalNotesThrough(timestamp) {
    for (const note of activePedalNotes) {
        if (note.pedalEnd <= timestamp + 1e-9) {
            activePedalNotes.delete(note);
            note.release?.();
        }
    }
}

function schedulePedalWindow(step, durationMs) {
    if (!activePedalNotes.size || !step?.pedalWindow) return;
    // A lift can fall inside a long note or rest, between cursor positions.
    for (const note of activePedalNotes) {
        const offset = note.pedalEnd - step.timestamp;
        if (offset <= 0 || offset >= step.pedalWindow - 1e-9) continue;
        schedulePlaybackTimeout(() => {
            if (activePedalNotes.delete(note)) note.release?.();
        }, Math.max(0, durationMs) * offset / step.pedalWindow);
    }
}

// The scale represents the interval relative to the selected tempo. Larger is slower.
const FOLLOW_DYNAMIC = Object.freeze({
    smoothing: 0.1,
    sampleMin: 0.8,
    sampleMax: 1.5,
    recoverySmoothing: 0.55,
    recoveryMinChange: 0.02,
    recoveryTolerance: 0.08
});

function isFollowDynamicActive() {
    return AppState.mode === 'follow' && !!AppState.followDynamicEnabled;
}

function getFollowPlaybackBpm() {
    const nominal = AppState.baseBpm * AppState.speedPercent;
    return isFollowDynamicActive() ? nominal / AppState.followDynamic.scale : nominal;
}

function resetFollowDynamicState() {
    if (!AppState.followDynamic) return;
    Object.assign(AppState.followDynamic, { scale: 1, nominalClock: 0, groupPos: null, last: null, fasterSample: null });
}

function recordFollowDynamicHit(hitTime, early = false) {
    if (!isFollowDynamicActive()) return;
    const dyn = AppState.followDynamic;
    const previous = dyn.last;
    const fasterSample = dyn.fasterSample;
    dyn.fasterSample = null;
    if (dyn.groupPos == null || !Number.isFinite(hitTime)) {
        dyn.last = null;
        return;
    }
    dyn.last = { pos: dyn.groupPos, time: hitTime };
    const nominalSpan = previous ? dyn.groupPos - previous.pos : 0;
    if (nominalSpan <= 0.05) return;
    const sample = (hitTime - previous.time) / nominalSpan;
    if (sample < FOLLOW_DYNAMIC.sampleMin || sample > FOLLOW_DYNAMIC.sampleMax) return;
    let smoothing = FOLLOW_DYNAMIC.smoothing;
    if (early) {
        // Require two agreeing faster intervals before using carried input to catch up.
        if (sample > dyn.scale * (1 - FOLLOW_DYNAMIC.recoveryMinChange)) return;
        dyn.fasterSample = sample;
        if (!Number.isFinite(fasterSample) || Math.abs(fasterSample - sample) > FOLLOW_DYNAMIC.recoveryTolerance) return;
        smoothing = FOLLOW_DYNAMIC.recoverySmoothing;
    }
    dyn.scale += (sample - dyn.scale) * smoothing;
}

function cancelPlaybackRun() {
    playbackRunId++;
    playbackStartPending = false;
    playbackTimeouts.forEach(id => clearTimeout(id));
    playbackTimeouts.clear();
    playbackFrames.forEach(id => cancelAnimationFrame(id));
    playbackFrames.clear();
}

function schedulePlaybackTimeout(callback, delayMs) {
    const runId = playbackRunId;
    const id = setTimeout(() => {
        playbackTimeouts.delete(id);
        if (runId !== playbackRunId || !AppState.isPlaying) return;
        callback();
    }, delayMs);
    playbackTimeouts.add(id);
    return id;
}

function schedulePlaybackFrame(callback) {
    const runId = playbackRunId;
    const id = requestAnimationFrame(() => {
        playbackFrames.delete(id);
        if (runId !== playbackRunId || !AppState.isPlaying) return;
        callback();
    });
    playbackFrames.add(id);
}

// Read the outgoing step before playbackLoop advances the iterator. A measure's
// TempoInBPM can already contain the tempo of its final eighth note.
function currentStepBpm() {
    const it = osmd.cursor.Iterator;
    const corrected = globalThis.ScoreTempo?.correction(osmd.Sheet, it, AppState.looper.enabled);
    if (corrected != null) return corrected;
    const bpm = it.CurrentBpm;
    if (osmd.Sheet.HasBPMInfo && Number.isFinite(bpm) && bpm > 0) {
        // Before the first tempo instruction OSMD supplies its own default (100).
        return it.CurrentTempoChangingExpression ? bpm : 120;
    }
    // Keep the trainer's written/inherited tempo fallback for unmarked scores
    // and renderers that lack a usable iterator BPM. Never inherit from a seek.
    const measures = osmd.Sheet.SourceMeasures;
    for (let index = it.CurrentMeasureIndex; index >= 0; index--) {
        const written = measures[index]?.TempoInBPM;
        if (Number.isFinite(written) && written > 0) return written;
    }
    return 120;
}

// Loading a score and starting a training pass also set the speed, even if
// the new score position happens to have the same BPM as the previous one.
function syncStepTempo(percent) {
    const bpm = currentStepBpm();
    if (bpm === AppState.baseBpm && percent == null) return;
    AppState.baseBpm = bpm;
    // Keep the score rate for target lengths and playback. A Wait player's
    // input may move the cursor, but only a manual edit changes the click.
    if (AppState.mode === 'wait' && AppState.waitTempo && percent == null) return;
    updateTempo('percent', percent ?? Math.round(AppState.speedPercent * 100), {fromScore:true});
}

function doCountInAndStart(callback) {
    // On a loop the previous Wait pulse may still be pending. The first
    // score step will start a fresh pulse after the count-in.
    if (AppState.mode === 'wait') stopWaitModeMetronome();
    AppState.countInActive = true;
    syncStepTempo();
    const measures = osmd.Sheet.SourceMeasures;
    const measure = measures[osmd.cursor.Iterator.CurrentMeasureIndex];
    const meter = measure?.ActiveTimeSignature || measures[0]?.ActiveTimeSignature;
    const beats = Math.max(1, Number(meter?.Numerator) || 4);
    const denominator = Math.max(1, Number(meter?.Denominator) || 4);
    // Match the upcoming score beat. Wait ticks independently in quarter notes.
    const quartersPerClick = AppState.mode === 'wait' ? 1 : 4 / denominator;
    const currentRunningBpm = AppState.waitTempo?.bpm ?? AppState.baseBpm * AppState.speedPercent;
    const beatDurationSeconds = quartersPerClick * 60 / currentRunningBpm;
    let beatCount = 0;

    function tick() {
        if (!AppState.isPlaying) {
            AppState.countInActive = false;
            return; 
        }
        
        const isDownbeat = beatCount === 0;
        playMetronomeClick(isDownbeat);
        beatCount++;
        
        if (beatCount < beats) {
            schedulePlaybackTimeout(tick, beatDurationSeconds * 1000);
        } else {
            schedulePlaybackTimeout(() => {
                if (!AppState.isPlaying) {
                    AppState.countInActive = false;
                    AppState.lastLedPreviewEvents = [];
                    AppState.ledPreviewTraversalIndex = -1;
                    return;
                }
                AppState.countInActive = false;
                callback();
            }, beatDurationSeconds * 1000);
        }
    }
    
    tick(); 
}

document.getElementById('canvas-wrapper').addEventListener('click', (e) => {
    if (!osmd.GraphicSheet || (AppState.isPlaying && !window.CompanionPDF?.splitReading) || window.HandPreview?.active) return;
    if (isAnyToolbarPanelOpen()) return;

    const svgPoint = GeometryEngine.clientPointToSvg(e.clientX, e.clientY);
    if (!svgPoint) return;

    let targetMeasureIdx = -1;

    for (let i = 0; i < osmd.GraphicSheet.MeasureList.length; i++) {
        const box = GeometryEngine.getMeasureBox(i, 0);
        if (!box) continue;

        if (svgPoint.x >= box.x && svgPoint.x <= box.x + box.width && svgPoint.y >= box.y && svgPoint.y <= box.y + box.height) {
            targetMeasureIdx = i;
            break;
        }
    }

    if (targetMeasureIdx !== -1) {
        const isLoopEnabled = document.getElementById('check-looper').checked;
        if (isLoopEnabled && (targetMeasureIdx < AppState.looper.min - 1 || targetMeasureIdx > AppState.looper.max - 1)) {
            return;
        }

        if (AppState.isPlaying) pausePlaybackFromToolbar();
        Tone.Transport.stop();
        AppState.resumePending = false;

        seekPracticeMeasure(targetMeasureIdx);
        globalThis.PracticeHistory?.interrupt();
        window.SpeedTrainer.seek();
        syncStepTempo();
        osmd.cursor.update();
        handleAutoScroll(true, true, 'notation');
        clearVisuals();
    }
});


const playPauseButton = document.getElementById('btn-play');
const scoreFullscreenButton = document.getElementById('btn-score-fullscreen');

function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function isMidiWebBrowser() {
    return !!window.midiweb || /MIDIWeb/i.test(navigator.userAgent);
}

function isFullscreenActive() {
    return !!getFullscreenElement() || !!AppState.pseudoFullscreenActive;
}

function syncFullscreenUi() {
    const fullscreenActive = isFullscreenActive();
    const layoutChanged = fullscreenActive !== document.body.classList.contains('app-fullscreen-active');
    const fullscreenLabel = fullscreenActive ? 'Exit full screen' : 'Enter full screen';
    document.body.classList.toggle('app-fullscreen-active', fullscreenActive);
    document.body.classList.toggle('app-fullscreen-midiweb', fullscreenActive && isMidiWebBrowser());
    if (scoreFullscreenButton) {
        scoreFullscreenButton.classList.toggle('is-active', fullscreenActive);
        scoreFullscreenButton.textContent = fullscreenActive ? '🗗' : '⛶';
        scoreFullscreenButton.setAttribute('aria-label', fullscreenLabel);
        scoreFullscreenButton.setAttribute('aria-pressed', fullscreenActive ? 'true' : 'false');
        scoreFullscreenButton.title = fullscreenLabel;
        scoreFullscreenButton.dataset.tooltip = fullscreenLabel;
    }
    if (layoutChanged && fullscreenActive && AppState.isPlaying) handleAutoScroll(false, true);
}

async function requestAppFullscreen() {
    hideToolbarPanels();
    const target = document.documentElement;
    // iPadOS desktop-site mode reports a Mac. MIDIWeb has its own fullscreen UI.
    const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    try {
        if (isAppleMobile || isMidiWebBrowser()) {
            AppState.pseudoFullscreenActive = true;
        } else if (target.requestFullscreen) {
            await target.requestFullscreen();
            AppState.pseudoFullscreenActive = false;
        } else if (target.webkitRequestFullscreen) {
            target.webkitRequestFullscreen();
            AppState.pseudoFullscreenActive = false;
        } else {
            AppState.pseudoFullscreenActive = true;
        }
    } catch (err) {
        console.warn('Fullscreen request failed; using in-app fullscreen fallback.', err);
        AppState.pseudoFullscreenActive = true;
    }
    syncFullscreenUi();
}

async function exitAppFullscreen() {
    try {
        if (document.exitFullscreen && document.fullscreenElement) {
            await document.exitFullscreen();
        } else if (document.webkitExitFullscreen && document.webkitFullscreenElement) {
            document.webkitExitFullscreen();
        }
    } catch (err) {
        console.warn('Could not exit native fullscreen cleanly.', err);
    }
    AppState.pseudoFullscreenActive = false;
    syncFullscreenUi();
}

async function toggleAppFullscreen() {
    if (isFullscreenActive()) {
        await exitAppFullscreen();
        return;
    }
    await requestAppFullscreen();
}

document.addEventListener('fullscreenchange', syncFullscreenUi);
document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
if (scoreFullscreenButton) {
    scoreFullscreenButton.addEventListener('click', () => {
        toggleAppFullscreen();
    });
}

let hasPlayableScore = false;

function setPlaybackReady(ready) {
    hasPlayableScore = ready;
    bindStaffDynamics();
    playPauseButton.disabled = !ready;
    document.getElementById('btn-reset').disabled = !ready;
    window.SpeedTrainer?.setReady(ready);
    globalThis.PracticeUI?.sync();
}

function updatePlayPauseButton() {
    document.body.classList.toggle('app-playing', !!AppState.isPlaying);
    ToolbarUI.syncPlaybackToolbar(AppState.isPlaying);
    globalThis.PracticeUI?.sync();
}

async function startPlaybackFromToolbar() {
    if (globalThis.HandPreview?.active) return;
    if (!hasPlayableScore || !osmd.cursor?.Iterator || AppState.isPlaying || playbackStartPending) return;
    // Leave the finished attempt available for review until the player chooses Play.
    if (osmd.cursor.Iterator.EndReached) resetPlaybackToLoopStart(false);
    if (osmd.cursor.Iterator.EndReached) return;
    const runId = playbackRunId;
    playbackStartPending = true;
    globalThis.PracticeUI?.sync();
    try {

        if (AppState.fullscreenOnPlay && !isFullscreenActive()) {
            await requestAppFullscreen();
        }

        if (runId !== playbackRunId) return;
        await ensureLiveAudioReady({ samples: needsSampledPlayback() });
        if (runId !== playbackRunId) return;

        syncStepTempo();
        AppState.isPlaying = true;
        globalThis.CompanionPDF?.setBeatReview(false);
        renderFeedbackOverlay();
        updatePlayPauseButton();

        hideToolbarPanels();
        Tone.Transport.stop();
        clearScheduledMetronomeEvents();
        stopWaitModeMetronome();

        AppState.lastLedPreviewEvents = [];
        AppState.ledPreviewTraversalIndex = -1;

        ensureLedPreviewTimelineBuilt();

        applyToneLatencyProfileForMode();

        function startScore() {
            AppState.resumePending = false;
            osmd.cursor.show();
            handleAutoScroll(false, isFullscreenActive());
            Tone.Transport.bpm.value = AppState.waitTempo?.bpm ?? AppState.baseBpm * AppState.speedPercent;
            Tone.Transport.start();
            if (AppState.mode === 'wait' && document.getElementById('check-metronome')?.checked) {
                startWaitModeMetronome(osmd?.cursor?.Iterator?.CurrentMeasureIndex ?? 0);
            }
            globalThis.PracticeHistory?.begin(osmd.cursor.Iterator.CurrentMeasureIndex);
            playbackLoop(AppState.mode !== 'wait');
        }
        const countIn = AppState.resumePending ? AppState.resumeCountInEnabled : AppState.playCountInEnabled;
        if (countIn) doCountInAndStart(startScore);
        else startScore();
    } finally {
        if (runId === playbackRunId) playbackStartPending = false;
        globalThis.PracticeUI?.sync();
    }
}

function silencePlaybackOutputsImmediately() {
    activePedalNotes.clear();
    try {
        pianoSampler.releaseAll?.();
    } catch (err) {
        console.warn('Could not release Tone.js playback voices immediately.', err);
    }

    // Pause and Reset cancel the scheduled note-offs. The controller messages
    // below silence the current route only, so release any earlier routes too.
    if (activeScoreMidiNotes.size) {
        const output = getSelectedMidiOutOutput();
        const offStatus = getMidiOutStatus(0x80);
        for (const note of activeScoreMidiNotes) {
            if (note.output !== output || note.offStatus !== offStatus) {
                sendMidiOutNoteOff(note.midi, note.output, note.offStatus);
            }
        }
        activeScoreMidiNotes.clear();
    }
    if (midiAccess) {
        const outId = document.getElementById('midi-out')?.value;
        if (outId && outId !== 'none') {
            const output = midiAccess.outputs.get(outId);
            if (output && output.state !== 'disconnected') {
                const controlStatus = getMidiOutStatus(0xB0);
                output.send([controlStatus, 64, 0]);
                output.send([controlStatus, 123, 0]);
                output.send([controlStatus, 120, 0]);
            }
        }
    }
}

function clearTransientPlaybackState({ clearVisualState = false } = {}) {
    resetFollowDynamicState();
    AppState.previousRealtimeGroup = null;
    AppState.pendingAudio = [];
    AppState.pendingLoopRestart = null;
    AppState.followAdvanceInfo = null;
    AppState.currentExpectedContext = null;
    AppState.earlyGraceReservations.clear();
    AppState.isAudioBusy = false;
    AppState.expectedNotes = [];
    AppState.realtimeWrongPressInCurrentContext = false;
    AppState.preExpectedHeldNotes.clear();

    if (clearVisualState) {
        clearVisuals();
    }
}

function stopPlaybackState({ pauseTransport = true } = {}) {
    globalThis.CompanionPDF?.cancelBeat();
    cancelPlaybackRun();
    AppState.isPlaying = false;
    AppState.countInActive = false;
    AppState.lastLedPreviewEvents = [];
    AppState.ledPreviewTraversalIndex = -1;
    clearTransientPlaybackState();
    clearSustainGuidance();

    if (pauseTransport) {
        Tone.Transport.pause();
    } else {
        Tone.Transport.stop();
    }

    clearScheduledMetronomeEvents();
    stopWaitModeMetronome();
    silencePlaybackOutputsImmediately();
    clearTempoVisualPulse();
    applyToneLatencyProfileForMode();
    updatePlayPauseButton();
    renderVirtualKeyboard();

    if (AppState.ledOutputMode === 'midi') {
        wipeHardwareLEDs();
    }
    if (AppState.ledOutputMode === 'wled') {
        // The animation frame loop will resend the current framebuffer after
        // forceClear resets its dedupe signature. Drop pending output as well.
        LedEngine.clear();
        WLEDController.clearLastSignature();
        WLEDController.forceClear().catch(() => {});
    }
}

function pausePlaybackFromToolbar() {
    // Cancelling a count-in keeps the original Play or Resume choice.
    if (AppState.isPlaying && !AppState.countInActive) AppState.resumePending = true;
    const finalTime = globalThis.SpeedTrainer?.takePausedBoundary();
    const target = AppState.currentExpectedContext;
    const interruptedLoop = AppState.isPlaying && target?.loopBoundary && document.getElementById('check-looper').checked;
    if (interruptedLoop) {
        // Preserve credit for a partial chord when reopening this exact visit.
        AppState.pausedLoopHits = {
            enrolledTime: target.enrolledTime,
            notes: new Set(AppState.expectedNotes.filter(note => note.hit).flatMap(note => note.sourceNotes))
        };
    }
    // Preserve a wrong key already graded on this beat without grading its unplayed notes.
    if (AppState.isPlaying) globalThis.CompanionPDF?.finishBeat([]);
    stopPlaybackState({ pauseTransport: true });
    globalThis.CompanionPDF?.setBeatReview(true);
    renderFeedbackOverlay({ newBeat: true });
    // The live iterator is already past the group. Restore its actual repeat
    // visit before another count-in so the cancelled wrap can finish once.
    if (interruptedLoop) {
        restoreCursorToMeasureAndTimestamp(target.measureIndex, target.timestamp, target.enrolledTime);
        handleAutoScroll();
    } else if (finalTime != null) {
        osmd.cursor.reset();
        while (!osmd.cursor.Iterator.EndReached && osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue < finalTime) {
            advancePracticeIterator();
        }
        osmd.cursor.update();
        handleAutoScroll();
    }
}

function resetPlaybackForLoadedScore() {
    AppState.resumePending = false;
    stopPlaybackState({ pauseTransport: false });

    GeometryEngine.clearSvgFeedback();
    AppState.pendingAudio = [];
    AppState.score.correct = 0;
    AppState.score.wrong = 0;
    updateScoreDisplay();
    clearVisuals();
}

if (playPauseButton) {
    playPauseButton.onclick = async () => {
        if (AppState.isPlaying) pausePlaybackFromToolbar();
        else await startPlaybackFromToolbar();
    };
}

document.getElementById('btn-floating-pause').addEventListener('click', () => {
    if (AppState.isPlaying) pausePlaybackFromToolbar();
});
document.getElementById('check-hide-toolbar').addEventListener('change', event => {
    setStoredBool(HIDE_TOOLBAR_STORAGE_KEY, event.target.checked);
    ToolbarUI.syncPlaybackToolbar(AppState.isPlaying);
});

document.getElementById('btn-reset').onclick = () => resetPlaybackToLoopStart(true);
function seekPracticeMeasure(targetMeasureIndex) {
    osmd.cursor.reset();
    while (!osmd.cursor.Iterator.EndReached && osmd.cursor.Iterator.CurrentMeasureIndex < targetMeasureIndex) {
        advancePracticeIterator();
    }
}

function resetPlaybackToLoopStart(fromToolbar) {
    if (!hasPlayableScore || !osmd.cursor?.Iterator) return;
    AppState.resumePending = false;
    cancelPlaybackRun();
    AppState.isPlaying = false; 
    AppState.countInActive = false;

    Tone.Transport.stop();
    clearScheduledMetronomeEvents();
    stopWaitModeMetronome();
    silencePlaybackOutputsImmediately();
    clearTempoVisualPulse();
    applyToneLatencyProfileForMode();
    
    GeometryEngine.clearSvgFeedback(); 
    clearTransientPlaybackState();
    AppState.score.correct = 0;
    AppState.score.wrong = 0;
    updateScoreDisplay();

    seekPracticeMeasure(AppState.looper.enabled ? getLoopMeasure('min') - 1 : 0);
    osmd.cursor.update();
    globalThis.SpeedTrainer?.reset();
    syncStepTempo();
    globalThis.CompanionPDF?.resetBeats();
    handleAutoScroll(fromToolbar);
    AppState.ledPreviewTraversalIndex = -1;
    AppState.lastLedPreviewEvents = [];
    clearVisuals();
    if (AppState.ledOutputMode === 'wled') {
        // As on Pause, discard the held-key frame rebuilt by clearVisuals
        // before the animation loop can send it back to the strip.
        LedEngine.clear();
        WLEDController.clearLastSignature();
        WLEDController.forceClear().catch(() => {});
    }
    if (fromToolbar) hideToolbarPanels();
    updatePlayPauseButton();
}

const notationLayout = document.getElementById('notation-layout');
const noteSpacing = document.getElementById('note-spacing');
const autoBeam = document.getElementById('check-auto-beam');
const scoresWithoutBeams = new WeakSet();
const standardVoiceSpacing = osmd.EngravingRules.VoiceSpacingMultiplierVexflow;
// The SVG backend sizes the final strip to its contents. Its default layout
// ceiling of 32,767 px can wrap longer scores onto a second system.
osmd.EngravingRules.SheetMaximumWidth = 1_000_000;
function setNotationLayout(value) {
    const useScoreBreaks = value === 'score-breaks';
    const singleLine = value === 'single-line';
    AppState.authoredSystemsActive = false;
    notationLayout.value = singleLine || useScoreBreaks ? value : 'auto-fit';
    osmd.EngravingRules.RenderSingleHorizontalStaffline = singleLine;
    osmd.EngravingRules.NewSystemAtXMLNewSystemAttribute = useScoreBreaks;
    osmd.EngravingRules.NewSystemAtXMLNewPageAttribute = useScoreBreaks;
    document.getElementById('music-area').classList.toggle('measure-scroll', singleLine);
}

// OSMD admits the first bar on a line even if its clefs and signatures
// alone exceed the available width. Keep the formatter's measured spacing
// for a lone bar, allowing it to give up the optional per-measure padding.
function fitAutoSystems(builder, width) {
    const expanded = [];
    const stretch = builder.stretchMusicSystem;
    builder.stretchMusicSystem = function (last) {
        const row = this.currentSystemParams;
        if (row.systemMeasures.length !== 1) return stretch.call(this, last);
        const system = row.currentSystem;
        const staff = system.StaffLines[0].PositionAndShape;
        const padding = this.rules.VoiceSpacingAddendVexflow;
        const voices = Math.max(padding, row.currentSystemVarWidth - padding);
        // Compact already reduces the measured voice width. Keep at least
        // 90% of Standard here so flags and accidentals clear the last barline.
        const minimum = row.currentSystemFixWidth + voices *
            Math.max(1, .9 * standardVoiceSpacing / this.rules.VoiceSpacingMultiplierVexflow);
        if (minimum <= staff.Size.width) return stretch.call(this, last);

        // OSMD uses the first staff to scale all voices. Its last-line path
        // finishes every staff at the new barline before VexFlow draws it.
        staff.BorderRight = minimum;
        stretch.call(this, true);
        expanded.push(system);
    };
    const position = builder.calculateMusicSystemsRelativePositions;
    builder.calculateMusicSystemsRelativePositions = function () {
        position.call(this);
        const unit = osmd.zoom * GeometryEngine.unitsToPx;
        let pixels = width;
        for (const system of expanded) {
            const staff = system.StaffLines[0].PositionAndShape;
            const end = staff.RelativePosition.x + staff.BorderRight;
            // Use the side margins first, retaining room for the brace and
            // closing barline. Only the SVG grows, so other rows still wrap.
            const left = Math.max(2, (width / unit - end) / 2);
            system.PositionAndShape.RelativePosition.x = left;
            pixels = Math.max(pixels, Math.ceil((left + end + 1) * unit));
        }
        if (pixels > width) osmd.layoutContainerWidth = pixels;
    };
}

function renderWrappedScore(width) {
    const rules = osmd.EngravingRules;
    AppState.authoredSystemsActive = rules.NewSystemAtXMLNewSystemAttribute && osmd.Sheet.SourceMeasures.some((bar, i) =>
        i > 0 && (bar.printNewSystemXml || bar.printNewPageXml));
    document.getElementById('music-area').classList.toggle('measure-scroll', AppState.authoredSystemsActive);

    // OSMD creates a new builder inside each synchronous render. Configure only
    // this sheet's builder, before it formats notes and computes absolute positions.
    const prototype = opensheetmusicdisplay.MusicSystemBuilder.prototype;
    const initialize = prototype.initialize;
    const container = document.getElementById('osmd-container');
    const originalWidth = container.style.width;
    prototype.initialize = function (...args) {
        initialize.apply(this, args);
        if (this.rules !== rules) return;
        if (!AppState.authoredSystemsActive) return fitAutoSystems(this, width);
        this.getFullPageSystemWidth = () => rules.SheetMaximumWidth / (osmd.zoom * GeometryEngine.unitsToPx);
        const stretch = this.stretchMusicSystem;
        this.stretchMusicSystem = function () {
            // Use OSMD's natural last-line spacing and trim the staff to the last bar.
            stretch.call(this, true);
        };
        const position = this.calculateMusicSystemsRelativePositions;
        this.calculateMusicSystemsRelativePositions = function () {
            const unit = osmd.zoom * GeometryEngine.unitsToPx;
            const paneWidth = width / unit;
            let pageWidth = paneWidth;
            for (const system of this.musicSystems) {
                pageWidth = Math.max(pageWidth, system.PositionAndShape.Size.width +
                    rules.PageLeftMargin + rules.SystemLeftMargin + rules.PageRightMargin + rules.SystemRightMargin);
            }
            // OSMD 3 snapshots the container width before building systems.
            // Use the authored width for its SVG backend in this same render.
            const pixels = Math.ceil(pageWidth * unit);
            container.style.width = pixels + 'px';
            if (typeof osmd.layoutContainerWidth === 'number') osmd.layoutContainerWidth = pixels;
            osmd.Sheet.pageWidth = pageWidth;
            position.call(this);
            for (const system of this.musicSystems) {
                const shape = system.PositionAndShape;
                shape.RelativePosition.x = Math.max(shape.RelativePosition.x,
                    (paneWidth - shape.Size.width) / 2 - shape.BorderLeft);
            }
        };
    };
    try {
        osmd.render();
        // Keep Auto-fit divider reflow and cursor following independent of
        // the barline-based scrolling used by Book mode and Single line.
        document.getElementById('osmdCanvasPage1')?.classList.toggle('wide-measure',
            !AppState.authoredSystemsActive && osmd.layoutContainerWidth > width);
    } finally {
        container.style.width = originalWidth;
        prototype.initialize = initialize;
    }
}
function setNoteSpacing(value) {
    noteSpacing.value = value === 'compact' || value === 'spacious' ? value : 'standard';
    const scale = { compact: 0.8, standard: 1, spacious: 1.4 }[noteSpacing.value];
    osmd.EngravingRules.VoiceSpacingMultiplierVexflow = standardVoiceSpacing * scale;
}
function syncAutoBeam() {
    const enabled = autoBeam.checked && scoresWithoutBeams.has(osmd.Sheet);
    if (enabled === osmd.EngravingRules.AutoBeamNotes) return false;
    osmd.EngravingRules.AutoBeamNotes = enabled;
    // OSMD 3 retains generated beams and widths across redraws. Refresh its
    // graphic once per toggle, keeping the live score and practice step.
    const iterator = osmd.cursor.Iterator;
    const showCursor = !osmd.cursor.Hidden;
    osmd.updateGraphic();
    osmd.cursor.iterator = iterator;
    if (osmd.Sheet.Instruments.length > 1) InstrumentVisibility.preparePedals(osmd);
    return showCursor;
}
function reflowNotation() {
    if (osmd.IsReadyToRender()) {
        const context = AppState.currentExpectedContext;
        resizePracticeNotation(context?.enrolledTime ?? osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue);
        scrollNotationToCursor(context?.measureIndex);
    }
}
notationLayout.addEventListener('change', () => {
    setNotationLayout(notationLayout.value);
    appLocalStorage.setItem(NOTATION_LAYOUT_STORAGE_KEY, notationLayout.value);
    reflowNotation();
});
autoBeam.addEventListener('change', () => {
    setStoredBool(AUTO_BEAM_STORAGE_KEY, autoBeam.checked);
    if (scoresWithoutBeams.has(osmd.Sheet)) reflowNotation();
});
noteSpacing.addEventListener('change', () => {
    setNoteSpacing(noteSpacing.value);
    appLocalStorage.setItem(NOTE_SPACING_STORAGE_KEY, noteSpacing.value);
    reflowNotation();
});

let resizeTimer;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (osmd.IsReadyToRender()) {
            clearFeedbackVisualStatePreserveScoring();
            // Height-only/duplicate resize events must not re-engrave an unchanged score.
            if (scoreRenderWidthChanged()) {
                if (osmd.EngravingRules.RenderSingleHorizontalStaffline) {
                    resizePracticeNotation(undefined, {widthOnly:true});
                    scrollNotationToCursor(undefined, true);
                } else if (AppState.authoredSystemsActive || AppState.currentExpectedContext ||
                    AppState.releasedIncorrectFeedback.length) reflowNotation();
                else renderScoreAndRefreshGeometry();
            }
        }
        positionLedCalibrationPanel();
    }, 300);
});

const zoomSlider = document.getElementById('slider-zoom');
const zoomInput = document.getElementById('val-zoom');
const zoomRange = INTEGER_PREFERENCE_RANGES[TRAINER_ZOOM_STORAGE_KEY];
if (zoomSlider) [zoomSlider.min, zoomSlider.max] = zoomRange;
if (zoomInput) [zoomInput.min, zoomInput.max] = zoomRange;
function normalizeZoomValue(val) {
    const normalized = parseInt(val, 10);
    if (isNaN(normalized)) return null;
    return clampToRange(normalized, zoomRange);
}
function syncZoomControls(val) {
    const normalized = normalizeZoomValue(val);
    if (normalized == null) return;
    zoomSlider.value = normalized;
    zoomInput.value = normalized;
}
function applyZoom(val, { save = true } = {}) {
    const normalized = normalizeZoomValue(val);
    if (normalized == null) return;
    zoomSlider.value = normalized;
    zoomInput.value = normalized;
    AppState.zoom = normalized / 100;
    if (save) {
        appLocalStorage.setItem(TRAINER_ZOOM_STORAGE_KEY, String(normalized));
    }
    if (osmd.IsReadyToRender()) {
        osmd.zoom = AppState.zoom;
        clearFeedbackVisualStatePreserveScoring();
        if (osmd.EngravingRules.RenderSingleHorizontalStaffline || AppState.authoredSystemsActive ||
            AppState.currentExpectedContext || AppState.releasedIncorrectFeedback.length) reflowNotation();
        else renderScoreAndRefreshGeometry();
    }
}
zoomSlider.addEventListener('input', (e) => syncZoomControls(e.target.value));
zoomSlider.addEventListener('change', (e) => applyZoom(e.target.value));
zoomInput.addEventListener('input', (e) => syncZoomControls(e.target.value));
zoomInput.addEventListener('change', (e) => applyZoom(e.target.value));

const speedSlider = document.getElementById('slider-speed');
const speedInput = document.getElementById('val-speed');
const bpmInput = document.getElementById('val-bpm');

function syncTempoMetronomeDependentUi() {
    const clicksEnabled = document.getElementById('check-metronome').checked ||
        AppState.playCountInEnabled || AppState.resumeCountInEnabled ||
        (AppState.looper.enabled && AppState.loopCountInEnabled);
    document.getElementById('metronome-options').hidden = !clicksEnabled;
    const hasMidiOut = !!getSelectedMidiOutOutput();
    const midiOutModeEnabled = !!document.getElementById('check-metronome-midiout')?.checked;
    const metroVolumeLabel = document.getElementById('tempo-metro-volume-label');
    const metroControls = [
        document.getElementById('slider-metro-vol'),
        document.getElementById('val-metro-vol'),
        document.getElementById('check-accented-downbeat'),
        document.getElementById('check-visual-pulse'),
        document.getElementById('check-metronome-midiout')
    ];
    const midiOutHint = document.getElementById('tempo-midiout-metronome-hint');

    if (metroVolumeLabel) {
        metroVolumeLabel.textContent = midiOutModeEnabled ? 'Click level' : 'Click volume';
        metroVolumeLabel.setAttribute('aria-disabled', clicksEnabled ? 'false' : 'true');
    }

    for (const control of metroControls) {
        if (!control) continue;
        control.disabled = !clicksEnabled;
        control.closest('label')?.classList.toggle('is-disabled', !clicksEnabled);
    }

    if (midiOutHint) {
        midiOutHint.textContent = hasMidiOut
            ? 'Uses GM percussion on the selected MIDI Out device.'
            : 'Select a MIDI Out device to hear metronome clicks on Channel 10. Some keyboards require a drum (Ch 10) or multi-timbral mode to avoid piano sounds.';
        midiOutHint.classList.toggle('is-disabled', !clicksEnabled || !hasMidiOut);
    }
}

function syncTempoPreviewFromPercent(value) {
    const baseBpm = AppState.waitTempo?.baseBpm ?? (AppState.baseBpm || 120);
    const previewPercent = Math.max(10, Math.min(200, parseInt(value, 10) || 100));
    const previewBpm = Math.round(baseBpm * (previewPercent / 100));
    speedSlider.value = previewPercent;
    speedInput.value = previewPercent;
    bpmInput.value = previewBpm;
}

function updateTempo(source, value, {fromScore = false} = {}) {
    let newPercent, newBpm;
    const baseBpm = (!fromScore && AppState.waitTempo?.baseBpm) || AppState.baseBpm || 120;

    if (source === 'percent') {
        newPercent = Math.max(10, Math.min(200, parseInt(value) || 100));
        newBpm = Math.round(baseBpm * (newPercent / 100));
    } else if (source === 'bpm') {
        newBpm = Math.max(1, parseInt(value) || baseBpm);
        newPercent = Math.round((newBpm / baseBpm) * 100);
    }

    speedSlider.value = newPercent;
    speedInput.value = newPercent;
    bpmInput.value = newBpm;
    AppState.speedPercent = newPercent / 100;
    if (AppState.mode === 'wait') {
        // Keep typed BPM exact even if the associated percentage is rounded.
        AppState.waitTempo = {baseBpm, bpm:source === 'bpm' ? newBpm : baseBpm * AppState.speedPercent};
    }
    Tone.Transport.bpm.value = AppState.waitTempo?.bpm ?? (fromScore ? baseBpm * AppState.speedPercent : newBpm);
    globalThis.PracticeUI?.sync();

    if (!fromScore && AppState.isPlaying && !AppState.countInActive && AppState.mode === 'wait') {
        rebuildWaitModeMetronome(osmd?.cursor?.Iterator?.CurrentMeasureIndex ?? waitMetronomeActiveMeasureIndex);
    }
}
speedSlider.addEventListener('input', (e) => syncTempoPreviewFromPercent(e.target.value));
function changePracticeTempo(source, value) {
    if (window.SpeedTrainer.active) window.SpeedTrainer.end();
    updateTempo(source, value);
}
speedSlider.addEventListener('change', (e) => changePracticeTempo('percent', e.target.value));
speedInput.addEventListener('change', (e) => changePracticeTempo('percent', e.target.value));
bpmInput.addEventListener('change', (e) => changePracticeTempo('bpm', e.target.value));

const pianoVolSlider = document.getElementById('slider-piano-vol');
const pianoVolInput = document.getElementById('val-piano-vol');
const metroVolSlider = document.getElementById('slider-metro-vol');
const metroVolInput = document.getElementById('val-metro-vol');

function updatePianoVolume(value, { save = true } = {}) {
    const val = clampToRange(parseInt(value, 10) || 0, INTEGER_PREFERENCE_RANGES[TRAINER_PIANO_VOL_STORAGE_KEY]);
    if (pianoVolSlider) pianoVolSlider.value = val;
    if (pianoVolInput) pianoVolInput.value = val;
    if (save) {
        appLocalStorage.setItem(TRAINER_PIANO_VOL_STORAGE_KEY, String(val));
    }
    if (val === 0) masterPianoVolume.volume.value = -Infinity;
    else masterPianoVolume.volume.value = 20 * Math.log10(val / 100);
    refreshFollowModeNote();
}

const midiOutVolSlider = document.getElementById('slider-midiout-vol');
const midiOutVolInput = document.getElementById('val-midiout-vol');

function updateMidiOutVolume(value, { save = true } = {}) {
    const val = clampToRange(parseInt(value, 10) || 0, INTEGER_PREFERENCE_RANGES[TRAINER_MIDIOUT_VOL_STORAGE_KEY]);
    AppState.midiOutVolume = val;
    if (midiOutVolSlider) midiOutVolSlider.value = val;
    if (midiOutVolInput) midiOutVolInput.value = val;
    if (save) {
        appLocalStorage.setItem(TRAINER_MIDIOUT_VOL_STORAGE_KEY, String(val));
    }
    sendMidiOutExpressionLevel(val);
    refreshFollowModeNote();
}

const midiInBoostSlider = document.getElementById('slider-midiin-boost');
const midiInBoostInput = document.getElementById('val-midiin-boost');

function syncMidiInBoostUi() {
    const boostRow = document.getElementById('routing-midiin-boost-row');
    const showBoost = !!AppState.audioEnabled.instrument;
    boostRow?.classList.toggle('hidden', !showBoost);
}

function updateMidiInBoost(value, { save = true } = {}) {
    const val = clampToRange(parseInt(value, 10) || 100, INTEGER_PREFERENCE_RANGES[TRAINER_MIDIIN_BOOST_STORAGE_KEY]);
    AppState.midiInBoost = val;
    if (midiInBoostSlider) midiInBoostSlider.value = val;
    if (midiInBoostInput) midiInBoostInput.value = val;
    if (save) {
        appLocalStorage.setItem(TRAINER_MIDIIN_BOOST_STORAGE_KEY, String(val));
    }
    syncMidiInBoostUi();
}

function updateMetroVolume(value, { save = true } = {}) {
    const val = clampToRange(parseInt(value, 10) || 0, INTEGER_PREFERENCE_RANGES[METRONOME_VOL_STORAGE_KEY]);
    if (metroVolSlider) metroVolSlider.value = val;
    if (metroVolInput) metroVolInput.value = val;
    if (save) {
        appLocalStorage.setItem(METRONOME_VOL_STORAGE_KEY, String(val));
    }
    if (val === 0) metronomeSynth.volume.value = -Infinity;
    else metronomeSynth.volume.value = 20 * Math.log10(val / 100);
}

if (pianoVolSlider) pianoVolSlider.addEventListener('input', (e) => updatePianoVolume(e.target.value));
if (pianoVolInput) pianoVolInput.addEventListener('change', (e) => updatePianoVolume(e.target.value));
if (midiOutVolSlider) midiOutVolSlider.addEventListener('input', (e) => updateMidiOutVolume(e.target.value));
if (midiOutVolInput) midiOutVolInput.addEventListener('change', (e) => updateMidiOutVolume(e.target.value));
if (midiInBoostSlider) midiInBoostSlider.addEventListener('input', (e) => updateMidiInBoost(e.target.value));
if (midiInBoostInput) midiInBoostInput.addEventListener('change', (e) => updateMidiInBoost(e.target.value));
if (metroVolSlider) metroVolSlider.addEventListener('input', (e) => updateMetroVolume(e.target.value));
if (metroVolInput) metroVolInput.addEventListener('change', (e) => updateMetroVolume(e.target.value));

const autoScrollCheckbox = document.getElementById('check-autoscroll');
if (autoScrollCheckbox) {
    autoScrollCheckbox.addEventListener('change', (e) => {
        setStoredBool(TRAINER_AUTOSCROLL_STORAGE_KEY, e.target.checked);
        if (e.target.checked && !document.getElementById('music-area').inert) {
            scrollNotationToCursor(undefined, true);
        }
    });
}

const fullscreenOnPlayCheckbox = document.getElementById('check-fullscreen-on-play');
if (fullscreenOnPlayCheckbox) {
    fullscreenOnPlayCheckbox.addEventListener('change', (e) => {
        AppState.fullscreenOnPlay = e.target.checked;
        setStoredBool(TRAINER_FULLSCREEN_ON_PLAY_STORAGE_KEY, AppState.fullscreenOnPlay);
    });
}

const pianoQualitySelect = document.getElementById('piano-quality');
// Never start a desktop-sized decode from a backup imported on a tablet.
if (!SalamanderPiano.isDesktop()) {
    for (const option of Array.from(pianoQualitySelect.options)) {
        if (!SalamanderPiano.isDesktopQuality(option.value)) continue;
        if (AppState.pianoQuality === option.value) AppState.pianoQuality = DEFAULT_PREFERENCES.pianoQuality;
        option.remove();
    }
}

function syncPianoQualitySelection() {
    pianoQualitySelect.value = AppState.pianoQuality;
    updatePianoQualityDescription();
    updatePianoQualityStatus(pianoSampler.status);
}
syncPianoQualitySelection();

async function applyPianoQuality(quality) {
    const desktop = SalamanderPiano.isDesktopQuality(quality);
    AppState.pianoQuality = quality;
    if (!desktop) appLocalStorage.setItem(TRAINER_PIANO_QUALITY_STORAGE_KEY, quality);
    const ready = syncPianoSound();
    syncPianoQualitySelection();
    await ready;
    // A failed, canceled or superseded load must not become the startup choice.
    if (desktop && AppState.pianoQuality === quality && pianoSampler.active === quality &&
        pianoSampler.status.state === 'ready') {
        appLocalStorage.setItem(TRAINER_PIANO_QUALITY_STORAGE_KEY, quality);
    }
}

pianoQualitySelect.addEventListener('change', () => {
    if (SalamanderPiano.isDesktopQuality(pianoQualitySelect.value)) {
        updatePianoQualityDescription();
        updatePianoQualityStatus(pianoSampler.status);
        return;
    }
    applyPianoQuality(pianoQualitySelect.value);
});
document.getElementById('piano-quality-apply').addEventListener('click', () => {
    pianoQualitySelect.focus({ preventScroll: true });
    applyPianoQuality(pianoQualitySelect.value);
});
document.getElementById('piano-quality-action').addEventListener('click', () => {
    if (pianoSampler.status.state !== 'error') return;
    pianoQualitySelect.focus({ preventScroll: true });
    applyPianoQuality(AppState.pianoQuality);
});
document.getElementById('piano-quality-reset').addEventListener('click', () => {
    // Retire large buffers before loading anything else. A normal change to
    // Standard would keep the old piano until all Standard samples are ready.
    appLocalStorage.setItem(TRAINER_PIANO_QUALITY_STORAGE_KEY, 'standard');
    AppState.pianoQuality = 'standard';
    if (AppState.isPlaying || AppState.countInActive || playbackStartPending) pausePlaybackFromToolbar();
    else pianoSampler.releaseAll();
    pianoSampler.setQuality('standard');
    syncPianoQualitySelection();
    pianoQualitySelect.focus({ preventScroll: true });
});

const expressivePlaybackCheckbox = document.getElementById('check-expressive-playback');
const staffDynamicsCheckbox = document.getElementById('check-staff-dynamics');
let staffDynamicsKey = null;

function bindStaffDynamics() {
    const identity = hasPlayableScore && HandAssignment.scoreIdentity();
    const hasPair = identity && osmd.Sheet.Instruments.some(part => part.Staves.length === 2);
    staffDynamicsKey = hasPair ? 'pt_staffDynamics_v1_' + identity.slice(-32) : null;
    AppState.staffDynamicsEnabled = !!staffDynamicsKey && getStoredBool(staffDynamicsKey, false);
    syncExpressionControls();
}

function syncExpressionControls() {
    if (expressivePlaybackCheckbox) expressivePlaybackCheckbox.checked = AppState.expressivePlaybackEnabled;
    if (!staffDynamicsCheckbox) return;
    staffDynamicsCheckbox.checked = AppState.staffDynamicsEnabled;
    staffDynamicsCheckbox.disabled = !staffDynamicsKey || !AppState.expressivePlaybackEnabled;
    document.getElementById('staff-dynamics-note').textContent = staffDynamicsKey
        ? 'Marks above the top staff or below the bottom staff affect only that staff. Saved for this score.'
        : 'Open a two-staff score to set this option.';
}

staffDynamicsCheckbox?.addEventListener('change', () => {
    if (!staffDynamicsKey || staffDynamicsCheckbox.disabled) return;
    if (AppState.isPlaying || AppState.countInActive || playbackStartPending) pausePlaybackFromToolbar();
    AppState.staffDynamicsEnabled = staffDynamicsCheckbox.checked;
    setStoredBool(staffDynamicsKey, AppState.staffDynamicsEnabled);
});

if (expressivePlaybackCheckbox) {
    expressivePlaybackCheckbox.checked = AppState.expressivePlaybackEnabled;
    expressivePlaybackCheckbox.addEventListener('change', (e) => {
        // Finish active/deferred notes through the existing cancellation path.
        if (AppState.isPlaying || AppState.countInActive || playbackStartPending) pausePlaybackFromToolbar();
        AppState.expressivePlaybackEnabled = e.target.checked;
        setStoredBool(TRAINER_EXPRESSIVE_PLAYBACK_STORAGE_KEY, AppState.expressivePlaybackEnabled);
        syncExpressionControls();
    });
}

const followDynamicCheckbox = document.getElementById('check-follow-dynamic');
if (followDynamicCheckbox) {
    followDynamicCheckbox.checked = AppState.followDynamicEnabled;
    followDynamicCheckbox.addEventListener('change', (e) => {
        // Finish active/deferred notes through the existing cancellation path.
        if (AppState.isPlaying || AppState.countInActive || playbackStartPending) pausePlaybackFromToolbar();
        AppState.followDynamicEnabled = e.target.checked;
        resetFollowDynamicState();
    });
}

document.getElementById('practice-lh').addEventListener('change', (e) => {
    if (AppState.mode === 'follow') return;
    const settings = getCurrentModeSettings();
    settings.practice.left = e.target.checked;
    syncActiveHandStateFromMode();
});
document.getElementById('practice-rh').addEventListener('change', (e) => {
    if (AppState.mode === 'follow') return;
    const settings = getCurrentModeSettings();
    settings.practice.right = e.target.checked;
    syncActiveHandStateFromMode();
});

document.querySelectorAll('input[name="follow-hand"]').forEach(input => {
    input.addEventListener('change', () => {
        if (!input.checked || AppState.mode !== 'follow') return;
        if (AppState.isPlaying || AppState.countInActive || playbackStartPending) pausePlaybackFromToolbar();
        setFollowPracticeHands(input.value !== 'right', input.value !== 'left');
        applyModeSettings();
    });
});

const enableStaffLh = document.getElementById('enable-staff-lh');
if (enableStaffLh) {
    enableStaffLh.addEventListener('change', (e) => {
        if (AppState.mode === 'follow' || AppState.mode === 'wait') {
            e.target.checked = AppState.playback.left;
            return;
        }
        const settings = getCurrentModeSettings();
        settings.playback.left = e.target.checked;
        syncActiveHandStateFromMode();
    });
}
const enableStaffRh = document.getElementById('enable-staff-rh');
if (enableStaffRh) {
    enableStaffRh.addEventListener('change', (e) => {
        if (AppState.mode === 'follow' || AppState.mode === 'wait') {
            e.target.checked = AppState.playback.right;
            return;
        }
        const settings = getCurrentModeSettings();
        settings.playback.right = e.target.checked;
        syncActiveHandStateFromMode();
    });
}
const enableHandStaves = document.getElementById('enable-hand-staves');
if (enableHandStaves) {
    enableHandStaves.addEventListener('change', (e) => {
        AppState.audioEnabled.hands = e.target.checked;
        setStoredBool(TRAINER_AUDIO_HANDS_STORAGE_KEY, AppState.audioEnabled.hands);
    });
}
const enableOther = document.getElementById('enable-other');
if (enableOther) {
    enableOther.addEventListener('change', (e) => {
        AppState.audioEnabled.other = e.target.checked;
        setStoredBool(TRAINER_AUDIO_OTHER_STORAGE_KEY, AppState.audioEnabled.other);
        refreshFollowModeNote();
    });
}
const enableInstrument = document.getElementById('enable-instrument');
if (enableInstrument) {
    enableInstrument.addEventListener('change', (e) => {
        AppState.audioEnabled.instrument = e.target.checked;
        setStoredBool(TRAINER_AUDIO_INSTRUMENT_STORAGE_KEY, AppState.audioEnabled.instrument);
        syncMidiInBoostUi();
    });
}
const enableVirtualKeyboard = document.getElementById('enable-virtual-keyboard');
if (enableVirtualKeyboard) {
    enableVirtualKeyboard.addEventListener('change', (e) => {
        AppState.audioEnabled.virtual = e.target.checked;
        setStoredBool(TRAINER_AUDIO_VIRTUAL_STORAGE_KEY, AppState.audioEnabled.virtual);
    });
}
const enableMidiOutHandStaves = document.getElementById('enable-midiout-hand-staves');
if (enableMidiOutHandStaves) {
    enableMidiOutHandStaves.addEventListener('change', (e) => {
        AppState.midiOutEnabled.hands = e.target.checked;
        setStoredBool(TRAINER_MIDIOUT_HANDS_STORAGE_KEY, AppState.midiOutEnabled.hands);
    });
}
const enableMidiOutOther = document.getElementById('enable-midiout-other');
if (enableMidiOutOther) {
    enableMidiOutOther.addEventListener('change', (e) => {
        AppState.midiOutEnabled.other = e.target.checked;
        setStoredBool(TRAINER_MIDIOUT_OTHER_STORAGE_KEY, AppState.midiOutEnabled.other);
        refreshFollowModeNote();
    });
}
const enableMidiOutInstrument = document.getElementById('enable-midiout-instrument');
if (enableMidiOutInstrument) {
    enableMidiOutInstrument.addEventListener('change', (e) => {
        AppState.midiOutEnabled.instrument = e.target.checked;
        setStoredBool(TRAINER_MIDIOUT_INSTRUMENT_STORAGE_KEY, AppState.midiOutEnabled.instrument);
    });
}
const enableMidiOutVirtualKeyboard = document.getElementById('enable-midiout-virtual-keyboard');
if (enableMidiOutVirtualKeyboard) {
    enableMidiOutVirtualKeyboard.addEventListener('change', (e) => {
        AppState.midiOutEnabled.virtual = e.target.checked;
        setStoredBool(TRAINER_MIDIOUT_VIRTUAL_STORAGE_KEY, AppState.midiOutEnabled.virtual);
    });
}

const loopMinSlider = document.getElementById('slider-loop-min');
const loopMaxSlider = document.getElementById('slider-loop-max');
const loopMinInput = document.getElementById('val-loop-min');
const loopMaxInput = document.getElementById('val-loop-max');
const loopMinDecreaseBtn = document.getElementById('btn-loop-min-decrease');
const loopMinIncreaseBtn = document.getElementById('btn-loop-min-increase');
const loopMaxDecreaseBtn = document.getElementById('btn-loop-max-decrease');
const loopMaxIncreaseBtn = document.getElementById('btn-loop-max-increase');
const looperCheckbox = document.getElementById('check-looper');
let scoreLoopStorageKey = null;
let previousReviewLoop = null;
const reviewLoopActions = document.getElementById('review-loop-actions');
const reviewLoopMessage = document.getElementById('review-loop-message');

function endReviewLoop() {
    previousReviewLoop = null;
    reviewLoopActions.hidden = true;
    reviewLoopMessage.textContent = '';
}

function showLooperRange(min, max) {
    loopMinSlider.value = min;
    loopMaxSlider.value = max;
    loopMinInput.value = min;
    loopMaxInput.value = max;
}

function setLooperRange(min, max) {
    showLooperRange(min, max);
    AppState.looper.min = min;
    AppState.looper.max = max;
}

function setReviewLoop(min, max) {
    if (!hasPlayableScore || activeScoreLoads || AppState.isPlaying || playbackStartPending ||
        !isValidScoreLoop({enabled:true, min, max}) || max > osmd.Sheet.SourceMeasures.length) return false;

    previousReviewLoop ??= {...AppState.looper};
    reviewLoopActions.hidden = false;
    reviewLoopMessage.textContent = '';
    cueReviewRange({enabled:true, min, max});
    return true;
}

function cueReviewRange({enabled, min, max}) {
    // Resetting an active training run would overwrite the current speed.
    if (window.SpeedTrainer.active) window.SpeedTrainer.end();
    looperCheckbox.checked = AppState.looper.enabled = enabled;
    setLooperRange(min, max);
    renderLooper();
    syncLooperDependentUi();
    resetPlaybackToLoopStart(true);
    updatePracticeSummary();
}

document.getElementById('save-review-loop').addEventListener('click', () => {
    if (!previousReviewLoop || !hasPlayableScore || activeScoreLoads) return;
    try {
        if (!scoreLoopStorageKey) throw new Error('No score identity');
        appLocalStorage.replace({[scoreLoopStorageKey]: JSON.stringify(AppState.looper)});
    } catch {
        reviewLoopMessage.textContent = 'Could not save. This loop is still temporary.';
        return;
    }
    endReviewLoop();
    looperCheckbox.focus();
});

document.getElementById('return-review-loop').addEventListener('click', () => {
    if (!previousReviewLoop || !hasPlayableScore || activeScoreLoads) return;
    const previous = previousReviewLoop;
    endReviewLoop();
    cueReviewRange(previous);
    playPauseButton.focus({preventScroll:true});
});

function restoreScoreLoop() {
    endReviewLoop();
    const identity = HandAssignment.scoreIdentity();
    scoreLoopStorageKey = scoreLoopKey(identity);
    let saved;
    try {
        if (scoreLoopStorageKey) saved = JSON.parse(appLocalStorage.getItem(scoreLoopStorageKey));
    } catch {
        // Fall back to the full range for corrupt or missing data.
    }
    const total = Number(loopMaxSlider.max);
    const { enabled, min, max } = isValidScoreLoop(saved) ? saved : { enabled: false, min: 1, max: total };
    looperCheckbox.checked = AppState.looper.enabled = enabled;
    setLooperRange(Math.min(min, total), Math.min(max, total));
    renderLooper();
    enforceLooperBounds();
    syncLooperDependentUi();
}

// Save a copy keeps the live performance and loop range. Only future
// preference writes switch to the new edition.
function bindPracticeCopy(copyId) {
    AppState.currentScoreCopyId = copyId;
    HandAssignment.bindCopy(copyId);
    bindStaffDynamics();
    scoreLoopStorageKey = scoreLoopKey(HandAssignment.scoreIdentity());
}

function rememberScoreLoop() {
    if (!previousReviewLoop && scoreLoopStorageKey && hasPlayableScore && !activeScoreLoads) {
        appLocalStorage.setItem(scoreLoopStorageKey, JSON.stringify(AppState.looper));
    }
}

function syncLooperDependentUi() {
    window.SpeedTrainer.sync();
    const loopCountInCheckbox = document.getElementById('check-loop-countin');
    const loopCountInRow = document.getElementById('looper-countin-row');
    const loopEnabled = !!looperCheckbox?.checked;
    syncTempoMetronomeDependentUi();

    if (loopCountInCheckbox) {
        loopCountInCheckbox.disabled = !loopEnabled;
        loopCountInCheckbox.checked = !!AppState.loopCountInEnabled;
    }

    if (loopCountInRow) {
        loopCountInRow.classList.toggle('is-disabled', !loopEnabled);
        loopCountInRow.setAttribute('aria-disabled', String(!loopEnabled));
    }
}

looperCheckbox.addEventListener('change', () => {
    globalThis.PracticeHistory?.interrupt();
    AppState.looper.enabled = looperCheckbox.checked;
    const iterator = osmd.cursor?.Iterator;
    if (!AppState.isPlaying && osmd.Sheet?.Repetitions.length && iterator && !iterator.EndReached) {
        restoreCursorToMeasureAndTimestamp(iterator.CurrentMeasureIndex, iterator.currentTimeStamp.RealValue);
        if (osmd.cursor.Iterator.EndReached) seekPracticeMeasure(iterator.CurrentMeasureIndex);
        osmd.cursor.update();
        syncStepTempo();
    }
    renderLooper();
    enforceLooperBounds();
    syncLooperDependentUi();
    rememberScoreLoop();
});

for (const [id, field, key] of [
    ['check-play-countin', 'playCountInEnabled', PLAY_COUNT_IN_STORAGE_KEY],
    ['check-resume-countin', 'resumeCountInEnabled', RESUME_COUNT_IN_STORAGE_KEY],
    ['check-loop-countin', 'loopCountInEnabled', LOOP_COUNT_IN_STORAGE_KEY]
]) {
    document.getElementById(id).addEventListener('change', ({target}) => {
        if (target.disabled) return;
        AppState[field] = target.checked;
        setStoredBool(key, target.checked);
        syncTempoMetronomeDependentUi();
    });
}

const accentedDownbeatCheckbox = document.getElementById('check-accented-downbeat');
if (accentedDownbeatCheckbox) {
    accentedDownbeatCheckbox.addEventListener('change', (e) => {
        AppState.accentedDownbeatEnabled = e.target.checked;
        setStoredBool(ACCENTED_DOWNBEAT_STORAGE_KEY, AppState.accentedDownbeatEnabled);
    });
}

const visualPulseCheckbox = document.getElementById('check-visual-pulse');
if (visualPulseCheckbox) {
    visualPulseCheckbox.addEventListener('change', (e) => {
        AppState.visualPulseEnabled = e.target.checked;
        setStoredBool(VISUAL_PULSE_STORAGE_KEY, AppState.visualPulseEnabled);
        if (!AppState.visualPulseEnabled) clearTempoVisualPulse();
    });
}

const metronomeMidiOutCheckbox = document.getElementById('check-metronome-midiout');
if (metronomeMidiOutCheckbox) {
    metronomeMidiOutCheckbox.addEventListener('change', (e) => {
        AppState.metronomeMidiOutEnabled = e.target.checked;
        setStoredBool(METRONOME_MIDIOUT_STORAGE_KEY, AppState.metronomeMidiOutEnabled);
        syncTempoMetronomeDependentUi();
    });
}

syncLooperDependentUi();

const metronomeCheckbox = document.getElementById('check-metronome');
if (metronomeCheckbox) {
    metronomeCheckbox.addEventListener('change', (e) => {
        syncTempoMetronomeDependentUi();

        if (!e.target.checked) {
            clearScheduledMetronomeEvents();
            stopWaitModeMetronome();
            clearTempoVisualPulse();
            return;
        }
        if (AppState.isPlaying && !AppState.countInActive) {
            if (AppState.mode === 'wait') {
                rebuildWaitModeMetronome(osmd?.cursor?.Iterator?.CurrentMeasureIndex ?? waitMetronomeActiveMeasureIndex);
            }
        }
    });
}

syncTempoMetronomeDependentUi();

function syncLooper(source, changedId) {
    let minVal = Number.isInteger(loopMinInput.valueAsNumber) ? loopMinInput.valueAsNumber : AppState.looper.min;
    let maxVal = Number.isInteger(loopMaxInput.valueAsNumber) ? loopMaxInput.valueAsNumber : AppState.looper.max;
    const maxAllowed = parseInt(loopMaxSlider.max, 10) || 100;

    // Crossing the other handle and dragging back must restore its original value.
    if (changedId === 'slider-loop-min') {
        minVal = loopMinSlider.valueAsNumber;
        maxVal = AppState.looper.max;
    }
    if (changedId === 'slider-loop-max') {
        maxVal = loopMaxSlider.valueAsNumber;
        minVal = AppState.looper.min;
    }

    if (isNaN(minVal) || minVal < 1) minVal = 1;
    if (isNaN(maxVal) || maxVal < 1) maxVal = 1;
    if (minVal > maxAllowed) minVal = maxAllowed;
    if (maxVal > maxAllowed) maxVal = maxAllowed;

    if (minVal > maxVal) {
        if (changedId === 'slider-loop-min' || changedId === 'val-loop-min') maxVal = minVal;
        else if (changedId === 'slider-loop-max' || changedId === 'val-loop-max') minVal = maxVal;
    }

    if (source === 'preview') return showLooperRange(minVal, maxVal);
    const previousStart = AppState.looper.min;
    const changed = minVal !== previousStart || maxVal !== AppState.looper.max;
    setLooperRange(minVal, maxVal);

    if (!changed) return;
    if (AppState.looper.enabled) globalThis.PracticeHistory?.interrupt();
    AppState.pausedLoopHits = null;
    renderLooper();
    if (window.SpeedTrainer.active) resetPlaybackToLoopStart(false);
    else {
        // Keep a paused cursor at the loop entrance when the user moves that entrance earlier.
        const followStart = !AppState.isPlaying && minVal < previousStart &&
            osmd.cursor?.Iterator?.CurrentMeasureIndex === previousStart - 1;
        enforceLooperBounds(followStart);
    }
    rememberScoreLoop();
    // Holding a stepper can commit several changes before the next click.
    globalThis.PracticeUI?.sync();
}

function stepLooperValue(target, delta) {
    const input = target === 'min' ? loopMinInput : loopMaxInput;
    if (!input) return;
    const fallbackValue = target === 'min' ? AppState.looper.min : AppState.looper.max;
    const currentValue = parseInt(input.value, 10);
    input.value = (Number.isNaN(currentValue) ? fallbackValue : currentValue) + delta;
    syncLooper('input', target === 'min' ? 'val-loop-min' : 'val-loop-max');
}

for (const slider of [loopMinSlider, loopMaxSlider]) {
    slider.addEventListener('input', () => syncLooper('preview', slider.id));
    slider.addEventListener('change', () => syncLooper('slider', slider.id));
    slider.addEventListener('pointercancel', () => showLooperRange(AppState.looper.min, AppState.looper.max));
}
// Typing the first digit of a two-digit end measure must not move the start.
for (const [bound, field] of [['min', loopMinInput], ['max', loopMaxInput]]) {
    field.addEventListener('change', () => syncLooper('input', field.id));
    field.addEventListener('blur', () => syncLooper('input', field.id));
    field.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        if (event.key === 'Escape') field.value = AppState.looper[bound];
        field.blur();
    });
}
loopMinDecreaseBtn?.addEventListener('click', () => stepLooperValue('min', -1));
loopMinIncreaseBtn?.addEventListener('click', () => stepLooperValue('min', 1));
loopMaxDecreaseBtn?.addEventListener('click', () => stepLooperValue('max', -1));
loopMaxIncreaseBtn?.addEventListener('click', () => stepLooperValue('max', 1));

const LOOP_STEPPER_HOLD_DELAY_MS = 320;
const LOOP_STEPPER_HOLD_REPEAT_MS = 170;
let activeLooperHold = null;

function clearLooperHold() {
    if (!activeLooperHold) return;
    if (activeLooperHold.delayTimer) clearTimeout(activeLooperHold.delayTimer);
    if (activeLooperHold.repeatTimer) clearInterval(activeLooperHold.repeatTimer);
    if (activeLooperHold.button && activeLooperHold.button.releasePointerCapture && activeLooperHold.pointerId != null) {
        try {
            if (activeLooperHold.button.hasPointerCapture?.(activeLooperHold.pointerId)) {
                activeLooperHold.button.releasePointerCapture(activeLooperHold.pointerId);
            }
        } catch (_) {}
    }
    activeLooperHold.button?.classList.remove('is-holding');
    activeLooperHold = null;
}

function beginLooperHold(button, target, delta, pointerId) {
    clearLooperHold();
    activeLooperHold = { button, pointerId, delayTimer: null, repeatTimer: null };
    button.classList.add('is-holding');

    if (button.setPointerCapture && pointerId != null) {
        try { button.setPointerCapture(pointerId); } catch (_) {}
    }

    activeLooperHold.delayTimer = setTimeout(() => {
        if (!activeLooperHold || activeLooperHold.button !== button) return;
        activeLooperHold.repeatTimer = setInterval(() => {
            stepLooperValue(target, delta);
        }, LOOP_STEPPER_HOLD_REPEAT_MS);
    }, LOOP_STEPPER_HOLD_DELAY_MS);
}

function wireLooperHold(button, target, delta) {
    if (!button) return;
    button.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });
    button.addEventListener('dragstart', (e) => {
        e.preventDefault();
    });
    button.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        beginLooperHold(button, target, delta, e.pointerId);
    });
    button.addEventListener('pointerup', clearLooperHold);
    button.addEventListener('pointercancel', clearLooperHold);
    button.addEventListener('lostpointercapture', clearLooperHold);
    button.addEventListener('pointerleave', (e) => {
        if (activeLooperHold?.button !== button) return;
        if (e.buttons === 0) clearLooperHold();
    });
}

wireLooperHold(loopMinDecreaseBtn, 'min', -1);
wireLooperHold(loopMinIncreaseBtn, 'min', 1);
wireLooperHold(loopMaxDecreaseBtn, 'max', -1);
wireLooperHold(loopMaxIncreaseBtn, 'max', 1);

document.addEventListener('pointerup', clearLooperHold);
document.addEventListener('pointercancel', clearLooperHold);
window.addEventListener('blur', clearLooperHold);


// ==========================================
// PLAYBACK ENGINE
// ==========================================

// ===== Realtime playback loop =====


// WARNING:
// This loop coordinates cursor movement, repeat/jump behavior, trainer expectations, and timer-based playback.
// Change with regression testing for repeats, metronome drift, and complex score navigation.
// OSMD 3's CursorIgnoreRepetitions still permits forward jumps and Fine.
// Bypass measure-end routing for a practice step. OSMD still advances
// the entries, clocks, meter and tempo on the written route.
function advancePracticeIterator(iterator = osmd.cursor.Iterator, linear = AppState.looper.enabled) {
    if (!linear) return iterator.moveToNext();
    iterator.handleRepetitionsAtMeasureEnd = function () {
        this.currentMeasureIndex++;
    };
    try {
        iterator.moveToNext();
    } finally {
        delete iterator.handleRepetitionsAtMeasureEnd;
    }
}

function playbackLoop(startScoreClock = false) {
    if (!AppState.isPlaying) return;
    
    if (osmd.cursor.Iterator.EndReached) {
        // Ordinary loop wraps are scheduled from the preceding group. Never
        // leave the transport playing with no target or continuation.
        globalThis.PracticeHistory?.finish();
        pausePlaybackFromToolbar();
        updatePlaybackPosition();
        return;
    }
    
    renderFeedbackOverlay({ newBeat: true, iterator: osmd.cursor.Iterator });
    const entries = osmd.cursor.Iterator.CurrentVoiceEntries;
    if (!entries || entries.length === 0) {
        advancePracticeIterator();
        if (!osmd.cursor.Iterator.EndReached) osmd.cursor.update();
        schedulePlaybackFrame(() => playbackLoop(startScoreClock));
        return;
    }

    const currentTimestamp = osmd.cursor.Iterator.currentTimeStamp.RealValue;
    const currentMeasureIdx = osmd.cursor.Iterator.CurrentMeasureIndex;
    
    const currentMeasure = osmd.Sheet.SourceMeasures[currentMeasureIdx];
    window.CompanionPDF?.position(osmd.cursor.Iterator);
    syncStepTempo();

    const previousContext = AppState.currentExpectedContext;
    AppState.currentExpectedContext = {
        measureIndex: currentMeasureIdx,
        timestamp: currentTimestamp,
        enrolledTime: osmd.cursor.Iterator.CurrentEnrolledTimestamp?.RealValue,
        signature: makeLedPreviewEntrySignature(entries)
    };

    buildExpectedNotesFromEntries(entries, currentMeasureIdx, currentTimestamp);
    if (activePedalNotes.size) releasePedalNotesThrough(previousContext?.pedalJump ? Infinity : currentTimestamp);
    const priorHits = AppState.pausedLoopHits;
    AppState.pausedLoopHits = null;
    if (priorHits && priorHits.enrolledTime === AppState.currentExpectedContext.enrolledTime) {
        for (const note of AppState.expectedNotes) {
            if (note.hit || !note.sourceNotes.some(source => priorHits.notes.has(source))) continue;
            note.hit = true;
            drawExpectedNoteFeedback(note, true, currentMeasureIdx);
        }
    }
    ScoreOrnaments.open(entries, previousContext);
    renderVirtualKeyboard(entries, currentMeasureIdx, currentTimestamp);

    // Startup display work can take longer than a short pickup. Start its
    // interval at dispatch, then keep accumulating the normal score clock.
    if (startScoreClock) AppState.anchorTime = Tone.now();
    const expressionOutputs = [];
    entries.forEach(e => e.Notes.forEach(n => {
        const handRole = HandAssignment.roleForNote(n);
        const isRH = handRole === 'right';
        const isLH = handRole === 'left';
        // Wait switches both playback hands off. Apply its mute to accompaniment too.
        const isOther = AppState.mode !== 'wait' && handRole === 'accompaniment' && HandAssignment.playAccompaniment();
        const isPracticingThisHand = (isRH && AppState.practice.right) || (isLH && AppState.practice.left);
        const playbackLeftEnabled = !!AppState.playback.left;
        const playbackRightEnabled = !!AppState.playback.right;
        const isSelectedHandPlayback = (isRH && playbackRightEnabled) || (isLH && playbackLeftEnabled);

        const routeToLocalAudio = ((isRH || isLH) && isSelectedHandPlayback && AppState.audioEnabled.hands) || 
                                  (isOther && AppState.audioEnabled.other);
        const routeToMidiOut = ((isRH || isLH) && isSelectedHandPlayback && AppState.midiOutEnabled.hands) || 
                               (isOther && AppState.midiOutEnabled.other);

        if (routeToLocalAudio || routeToMidiOut) {
                if (!n.isRest()) {
                    const tie = ScoreTies.get(n);
                    const isTieContinuation = tie && tie.StartNote !== n;
                    if (!isTieContinuation) {
                        const m = n.halfTone + 12;

                        const combinedLength = (tie && tie.StartNote === n)
                            ? getCombinedTieLength(n)
                            : n.Length.RealValue;

                        const noteDurationSeconds = (combinedLength * 4) * (60 / getFollowPlaybackBpm());
                        const expression = AppState.expressivePlaybackEnabled
                            ? ScoreExpression.resolve(n, osmd.Sheet, AppState.staffDynamicsEnabled, combinedLength)
                            : { velocity: 100, gate: 0.9, staccato: false };
                        const durationMs = expression.pedalLength
                            ? expression.pedalLength * 240000 / getFollowPlaybackBpm()
                            : (noteDurationSeconds * 1000) * expression.gate;
                        
                        const deferred = (AppState.mode === 'wait' || AppState.mode === 'follow') && AppState.expectedNotes.length > 0 && !isPracticingThisHand;
                        if (AppState.expressivePlaybackEnabled) {
                            expressionOutputs.push({ midi: m, durationMs, pedalEnd: expression.pedalEnd, velocity: expression.velocity, staccato: expression.staccato, toLocalAudio: routeToLocalAudio, toMidiOut: routeToMidiOut, deferred });
                        } else if (deferred) {
                            AppState.pendingAudio.push({ midi: m, durationMs: durationMs, velocity: expression.velocity, staccato: expression.staccato, toLocalAudio: routeToLocalAudio, toMidiOut: routeToMidiOut });
                        } else {
                            schedulePlaybackForDestinations(m, durationMs, expression.velocity, { toLocalAudio: routeToLocalAudio, toMidiOut: routeToMidiOut, staccato: expression.staccato });
                        }
                    }
                }
        }
    }));

    // Tone and MIDI release by pitch: mixed-articulation unisons must share
    // the longest output gate. This does not merge source notes or feedback anchors.
    if (AppState.expressivePlaybackEnabled) {
        for (const output of ScoreExpression.mergeOutputs(expressionOutputs)) {
            if (output.deferred) AppState.pendingAudio.push(output);
            else schedulePlaybackForDestinations(output.midi, output.durationMs, output.velocity, output);
        }
    }

    const trainingEventTime = globalThis.SpeedTrainer?.active ? osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue : null;
    // OSMD clears the outgoing entries in place when the iterator advances.
    const noteLength = entries[0]?.Notes?.[0]?.Length?.RealValue;
    advancePracticeIterator();
    
    const nextMeasureIdx = osmd.cursor.Iterator.CurrentMeasureIndex;
    let nextTimestamp = osmd.cursor.Iterator.currentTimeStamp.RealValue;
    const isEndReached = osmd.cursor.Iterator.EndReached;
    
    if (isEndReached) {
        if (nextMeasureIdx < osmd.Sheet.SourceMeasures.length) {
            fineStops.set(osmd.cursor.Iterator, {
                measureIndex: currentMeasureIdx, enrolledTime: AppState.currentExpectedContext.enrolledTime
            });
        }
        // The final event runs to the written bar end, including any remaining
        // sustain in another voice. Use the note only if bar timing is absent.
        const barEnd = currentMeasure?.AbsoluteTimestamp?.RealValue + currentMeasure?.Duration?.RealValue;
        nextTimestamp = Number.isFinite(barEnd) && barEnd > currentTimestamp
            ? barEnd
            : currentTimestamp + (noteLength || 1);
    }

    const beatsToWait = window.PTTiming.getTraversalBeatsToWait({
        currentMeasureIdx,
        currentTimestamp,
        nextMeasureIdx,
        nextTimestamp,
        getMeasureTimingInfo
    });
    const currentRunningBpm = getFollowPlaybackBpm();
    const waitSeconds = beatsToWait * (60 / currentRunningBpm);
    if (isFollowDynamicActive()) {
        const dyn = AppState.followDynamic;
        if (AppState.expectedNotes.length > 0) dyn.groupPos = dyn.nominalClock;
        dyn.nominalClock += beatsToWait * (60 / (AppState.baseBpm * AppState.speedPercent));
    }
    const playbackWindowStartSec = AppState.mode === 'wait' ? Tone.now() : AppState.anchorTime;
    globalThis.CompanionPDF?.beginBeat(currentMeasure, currentTimestamp, beatsToWait,
        AppState.mode === 'wait' ? 0 : (playbackWindowStartSec + waitSeconds - Tone.now()) * 1000);
    if (AppState.mode === 'realtime') {
        // MIDIMessageEvent.timeStamp and performance.now() share a time origin.
        const start = performance.now() + (playbackWindowStartSec - Tone.now()) * 1000;
        AppState.currentExpectedContext.inputStart = start;
        AppState.currentExpectedContext.inputEnd = start + waitSeconds * 1000;
    }

    const shouldDeferFollowScheduling = AppState.mode === 'follow' && AppState.expectedNotes.length > 0;
    if (!shouldDeferFollowScheduling) {
        scheduleMetronomeForPlaybackWindow(
            playbackWindowStartSec,
            currentMeasureIdx,
            currentTimestamp,
            waitSeconds,
            beatsToWait
        );
    } else {
        clearScheduledMetronomeEvents();
        clearTempoVisualPulse();
    }

    let timeToWaitMs = waitSeconds * 1000;
    
    const isLoopEnabled = document.getElementById('check-looper').checked;
    const maxLoop = getLoopMeasure('max');
    const minLoop = getLoopMeasure('min');
    const step = AppState.currentExpectedContext;
    step.pedalWindow = beatsToWait / 4;
    step.pedalJump = nextTimestamp < currentTimestamp || nextMeasureIdx > currentMeasureIdx + 1;
    
    if (isLoopEnabled && (isEndReached || (osmd.cursor.Iterator.CurrentMeasureIndex + 1 > maxLoop))) {
        AppState.currentExpectedContext.loopBoundary = true;
        globalThis.SpeedTrainer?.pendingBoundary(trainingEventTime);
        
        const finishLoop = () => {
            if (!AppState.isPlaying) return;
            
            processMissedNotes();
            if (!AppState.looper.enabled) {
                if (osmd.Sheet.Repetitions?.length) {
                    restoreCursorToMeasureAndTimestamp(currentMeasureIdx, currentTimestamp);
                    advancePracticeIterator();
                }
                updatePlaybackPosition();
                AppState.anchorTime = Tone.now();
                playbackLoop();
                return;
            }
            releasePedalNotesThrough(Infinity);
            Tone.Transport.stop(); 
            globalThis.CompanionPDF?.resetBeats(true);

            seekPracticeMeasure(minLoop - 1);
            osmd.cursor.update();
            globalThis.PracticeHistory?.finish();
            globalThis.SpeedTrainer?.finishPass();
            handleAutoScroll(false, true);
            clearVisuals();

            const restartLoopPlayback = () => {
                if (isFollowDynamicActive()) {
                    AppState.followDynamic.last = null;
                    AppState.followDynamic.fasterSample = null;
                }
                GeometryEngine.clearSvgFeedback(); 
                AppState.pendingAudio = []; 
                AppState.score.correct = 0;
                AppState.score.wrong = 0;
                updateScoreDisplay();
                
                AppState.anchorTime = Tone.now(); 
                Tone.Transport.start(); 
                globalThis.PracticeHistory?.begin(osmd.cursor.Iterator.CurrentMeasureIndex);
                playbackLoop(AppState.loopCountInEnabled && AppState.mode !== 'wait');
            };

            if (AppState.loopCountInEnabled) {
                doCountInAndStart(restartLoopPlayback);
            } else {
                restartLoopPlayback();
            }
            
        };

        // Final practiced groups use the same input gate as interior groups.
        // Keep the final duration before restarting, including optional count-in.
        if ((AppState.mode === 'wait' || AppState.mode === 'follow') && AppState.expectedNotes.length > 0) {
            AppState.anchorTime = (AppState.mode === 'wait' ? Tone.now() : playbackWindowStartSec) + waitSeconds;
            AppState.isAudioBusy = true;
            AppState.pendingLoopRestart = { callback: finishLoop, waitSeconds };
            AppState.followAdvanceInfo = AppState.mode === 'follow' ? {
                currentMeasureIdx, currentTimestamp, waitSeconds, beatsToWait, openedAt: Tone.now(), openedAtMs: performance.now()
            } : null;
            if (AppState.expectedNotes.every(note => note.hit)) {
                scheduleSatisfiedGroup();
            }
        } else {
            const delayMs = AppState.mode === 'follow'
                ? Math.max(0, (playbackWindowStartSec + waitSeconds - Tone.now()) * 1000) : timeToWaitMs;
            if (AppState.mode === 'wait') AppState.currentExpectedContext.waitCountInAtSec = Tone.now() + delayMs / 1000;
            schedulePedalWindow(step, delayMs);
            schedulePlaybackTimeout(finishLoop, delayMs);
        }
        
        return; 
    }

    AppState.anchorTime = (AppState.mode === 'wait' ? Tone.now() : playbackWindowStartSec) + waitSeconds;
    
    timeToWaitMs = (AppState.anchorTime - Tone.now()) * 1000;
    
    if (timeToWaitMs < 0) {
        timeToWaitMs = 0; 
        if (AppState.mode === 'wait' || AppState.mode === 'follow') {
            AppState.anchorTime = Tone.now(); 
        }
    }

    if (AppState.mode === 'wait' || AppState.mode === 'follow') {
        AppState.isAudioBusy = true;
        AppState.followAdvanceInfo = AppState.mode === 'follow' ? {
            currentMeasureIdx,
            currentTimestamp,
            waitSeconds,
            beatsToWait,
            openedAt: Tone.now(),
            openedAtMs: performance.now()
        } : null;
        
        if (AppState.expectedNotes.length > 0) {
            const allExpectedAlreadyHit = AppState.expectedNotes.every(n => n.hit);
            if (allExpectedAlreadyHit) {
                // Early-grace reservations can satisfy targets as soon as
                // a new expected group is built. In wait/follow modes, that means this step
                // is already satisfied before any fresh keydown event occurs, so we need to
                // advance immediately instead of deadlocking on an already-hit group.
                scheduleSatisfiedGroup();
            }
            // Otherwise engine waits for user input.
        } else {
            startVisualSustains();
            const advanceDelayMs = AppState.mode === 'follow' ? Math.max(0, timeToWaitMs) : 10;
            schedulePedalWindow(step, advanceDelayMs);
            schedulePlaybackTimeout(() => {
                if (AppState.isPlaying && (AppState.mode === 'wait' || AppState.mode === 'follow')) {
                    processMissedNotes();
                    updatePlaybackPosition();
                    playbackLoop();
                }
            }, advanceDelayMs); 
        }
    } else {
        startVisualSustains(); 
        schedulePedalWindow(step, timeToWaitMs);
        schedulePlaybackTimeout(() => {
            if (AppState.isPlaying) {
                processMissedNotes();
                updatePlaybackPosition();
                playbackLoop();
            }
        }, timeToWaitMs);
    }
}

// An early Fine leaves OSMD's iterator in an unplayed bar. Keep the actual
// last visit available for redraws after clearing the practice context.
const fineStops = new WeakMap();

function getLoopMeasure(bound) {
    // Both typed values and slider positions can be drafts during playback.
    return AppState.looper[bound];
}

const backupSettingsButton = document.getElementById('btn-backup-settings');
if (backupSettingsButton) {
    backupSettingsButton.addEventListener('click', () => {
        downloadSettingsBackup();
    });
}

const importSettingsButton = document.getElementById('btn-import-settings');
const importSettingsInput = document.getElementById('input-settings-import');
if (importSettingsButton && importSettingsInput) {
    importSettingsButton.addEventListener('click', () => {
        importSettingsInput.value = '';
        importSettingsInput.click();
    });
    importSettingsInput.addEventListener('change', (event) => {
        const file = event.target.files && event.target.files[0];
        handleSettingsBackupImportFile(file);
        importSettingsInput.value = '';
    });
}

const resetPreferencesButton = document.getElementById('btn-reset-preferences');
if (resetPreferencesButton) {
    resetPreferencesButton.addEventListener('click', () => {
        const confirmed = window.confirm('Reset ALL saved Settings and Trainer preferences? This will erase all saved settings and restore defaults.');
        if (!confirmed) return;
        restoreDefaultPreferences();
    });
}

// INIT Call
initPlayerPianoTypeControl();
initLedCountControl();
initLedBrightnessControls();
initLedCalibrationControls();
if (window.PointerEvent) {
    window.addEventListener('pointerup', event => releaseVirtualPointer(event.pointerId), true);
    window.addEventListener('pointercancel', event => releaseVirtualPointer(event.pointerId), true);
} else {
    const releaseTouches = event => {
        for (const touch of event.changedTouches) releaseVirtualPointer(touch.identifier);
    };
    window.addEventListener('mouseup', () => releaseVirtualPointer('mouse'), true);
    window.addEventListener('touchend', releaseTouches, true);
    window.addEventListener('touchcancel', releaseTouches, true);
}
window.addEventListener('blur', releaseVirtualPointers);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        releaseVirtualPointers();
        return;
    }
    ensureLiveAudioReady({samples: false});
});
window.addEventListener('pageshow', () => {
    ensureLiveAudioReady({samples: false});
});
window.addEventListener('focus', () => {
    ensureLiveAudioReady({samples: false});
});
document.addEventListener('touchstart', () => {
    ensureLiveAudioReady({samples: false});
}, { passive: true });
document.addEventListener('pointerdown', () => {
    ensureLiveAudioReady({samples: false});
}, { passive: true });
document.addEventListener('mousedown', () => {
    ensureLiveAudioReady({samples: false});
}, { passive: true });

applyToneLatencyProfileForMode();
createKeyboard();
LedEngine.init();
WLEDController.clearLastSignature();
initLedOutputControls();
applyPersistedTrainerAndSettingsPreferences();
if (AppState.pianoQuality !== 'standard') pianoSampler.report('idle', AppState.pianoQuality);
// Always let a low-memory device reach Reset to Standard before loading a
// saved Studio or Concert piano, even with MIDI monitoring already enabled.
if (AppState.audioEnabled.instrument && !SalamanderPiano.isDesktopQuality(AppState.pianoQuality)) preparePianoSounds();
document.getElementById('virtual-keyboard').addEventListener('pointerover', event => {
    if (pianoSamplerReadyPromise || pianoSampler.layeredReady || !AppState.audioEnabled.virtual) return;
    const key = event.target.closest('.key');
    if (key) prepareVirtualSample(Number(key.dataset.midi)).catch(() => {});
});
document.addEventListener('change', event => {
    if (event.target === pianoQualitySelect) return;
    if (event.target.id === 'enable-instrument' && AppState.audioEnabled.instrument) preparePianoSounds();
    else if (AppState.currentScoreData && !pianoSamplerReady) preparePianoSounds();
});
setupMIDI();
updateLedKeyMapping();
LedEngine.renderOutputs();
positionLedCalibrationPanel();
updateConnectionStatuses();

applyModeSettings();

function pulseAnimationNeeded() {
    return false;
}

function startLedPulseLoop() {
    let rafId = null;

    function tick() {
        if (AppState.ledCalibrationMode) {
            renderVirtualKeyboard();
        } else {
            LedEngine.renderOutputs();
        }
        rafId = window.requestAnimationFrame(tick);
    }

    if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
    }
}

startLedPulseLoop();



window.syncTrainerRoutingUiState = syncTrainerRoutingUiState;
