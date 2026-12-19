// toolbar-ui.js
// Handles top toolbar interactions and menu visibility.
// Does not contain playback, rendering, or trainer engine logic.

// ⚠️ WARNING:
// Keep this layer limited to UI intent and menu state wiring.
// Do not trigger rendering, playback timing, or LED pipeline side effects directly here.

// ===== Toolbar shell + floating panel coordination =====

const scoresPanel = document.getElementById('scores-panel');
const optionsOverlay = document.getElementById('options-overlay');
const tempoPopup = document.getElementById('tempo-popup');
const practicePopup = document.getElementById('practice-popup');
const looperPopup = document.getElementById('looper-popup');
const morePopup = document.getElementById('more-popup');
const audioPopup = document.getElementById('audio-popup');
const displayPopup = document.getElementById('display-popup');
const transposePopup = document.getElementById('transpose-popup');
const helpOverlay = document.getElementById('help-overlay');
const connectionCheck = document.getElementById('connection-check');
const popupPanels = [scoresPanel, optionsOverlay, tempoPopup, practicePopup, looperPopup, morePopup, audioPopup, displayPopup, transposePopup, helpOverlay].filter(Boolean);
const POPUP_ANIMATION_MS = 180;
const panelButtonMap = new Map([
    [scoresPanel, document.getElementById('btn-scores')],
    [optionsOverlay, document.getElementById('btn-options')],
    [tempoPopup, document.getElementById('btn-tempo')],
    [practicePopup, document.getElementById('btn-practice')],
    [looperPopup, document.getElementById('btn-looper')],
    [audioPopup, document.getElementById('btn-audio')],
    [displayPopup, document.getElementById('btn-display')],
    [transposePopup, document.getElementById('btn-transpose')],
    [helpOverlay, document.getElementById('btn-help')],
    [morePopup, document.getElementById('btn-more')]
].filter(([panel, button]) => panel && button));

function syncToolbarButtonStates() {
    panelButtonMap.forEach((button, panel) => {
        const isOpen = !panel.classList.contains('hidden') && panel.classList.contains('is-open');
        button.classList.toggle('is-open', isOpen);
        button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
}

let toolbarReturnFocus;
function showToolbarPanel(panel, launcher = document.activeElement) {
    if (!panel) return;
    // A tap can arrive before the resize observer after rotation.
    if (panel === morePopup) syncToolbarOverflow();
    const openedByKeyboard = launcher?.matches(':focus-visible');
    toolbarReturnFocus = morePopup.contains(launcher) ? panelButtonMap.get(morePopup) : launcher;
    const review = document.getElementById('practice-review');
    if (review?.matches(':popover-open')) review.hidePopover();
    popupPanels.forEach(other => {
        if (other !== panel) closeToolbarPanel(other, true);
    });

    if (!panel.classList.contains('hidden') && panel.classList.contains('is-open')) return;

    panel.classList.remove('hidden', 'is-closing');
    if (panel === helpOverlay) {
        panel.scrollTop = 0;
        const steps = document.getElementById('quick-start-steps');
        import('./quick-start-content.js').then(help => help.showQuickStart(steps)).catch(() => {
            steps.textContent = 'Could not load Quick start. Open the player guide below.';
        });
    }
    if (panel === displayPopup) updateLayoutSummary();
    if (panel === practicePopup || panel === optionsOverlay || panel === audioPopup || panel === displayPopup) {
        panel.scrollTop = 0;
        updatePracticeSummary();
    }
    requestAnimationFrame(() => {
        if (panel.classList.contains('hidden') || panel.classList.contains('is-closing')) return;
        panel.classList.add('is-open');
        syncToolbarButtonStates();
        if (openedByKeyboard) {
            const controls = panel.querySelectorAll('input:not(:disabled), select:not(:disabled), button:not(:disabled), summary, a[href]');
            const first = [...controls].find(el => el.offsetWidth && (el.type !== 'radio' || el.checked));
            first?.focus({preventScroll:true});
        }
    });
}

function closeToolbarPanel(panel, immediate = false) {
    if (!panel || panel.classList.contains('hidden')) return;
    if (panel === practicePopup) document.getElementById('practice-history').open = false;
    if (panel === optionsOverlay) connectionCheck.open = false;
    if (panel === scoresPanel) {
        closeScoreTools();
        if (!AppState.currentScoreData) window.PracticeUI?.refreshRecent();
    }

    panel.classList.remove('is-open');

    if (immediate) {
        panel.classList.remove('is-closing');
        panel.classList.add('hidden');
        syncToolbarButtonStates();
        return;
    }

    panel.classList.add('is-closing');

    const finalizeClose = (event) => {
        if (event && event.target !== panel) return;
        panel.removeEventListener('transitionend', finalizeClose);
        if (!panel.classList.contains('is-closing')) return;
        panel.classList.remove('is-closing');
        panel.classList.add('hidden');
        syncToolbarButtonStates();
    };

    panel.addEventListener('transitionend', finalizeClose);
    window.setTimeout(() => finalizeClose(), POPUP_ANIMATION_MS + 40);
}

function hideToolbarPanels(immediate = false) {
    popupPanels.forEach(panel => closeToolbarPanel(panel, immediate));
}

function toggleToolbarPanel(panel, launcher) {
    if (!panel) return;
    const shouldShow = panel.classList.contains('hidden') || !panel.classList.contains('is-open');
    if (shouldShow) {
        showToolbarPanel(panel, launcher);
    } else {
        closeToolbarPanel(panel);
    }
}

const btnScores = document.getElementById('btn-scores');
function closeScoreTools() {
    scoresPanel?.querySelectorAll('.scores-tools[open]').forEach(menu => { menu.open = false; });
}

document.addEventListener('click', event => {
    if (!event.target.closest('.scores-tools, .guide-help')) closeScoreTools();
});
scoresPanel?.addEventListener('click', event => {
    // Clearing markings updates the open PDF menu, including on cancellation.
    if (event.target.closest('#pdf-clear-controls')) return;
    const menu = event.target.closest('.scores-tools-list button')?.closest('.scores-tools');
    if (menu) {
        menu.open = false;
        if (scoresPanel.classList.contains('is-open')) menu.querySelector('summary').focus();
    }
});
scoresPanel?.addEventListener('keydown', event => {
    const menu = event.target.closest('.scores-tools[open]');
    if (event.key === 'Escape' && menu) {
        event.stopPropagation();
        menu.open = false;
        menu.querySelector('summary').focus();
    }
});
async function openScoresPanel(launcher, demos = false) {
    AppState.scoreLibraryView = demos ? 'scores' : 'folders';
    // A fresh visit starts in browse mode, with individual actions available.
    setFolderLibraryManageMode(false);
    setScoreLibraryManageMode(false);
    if (demos) {
        AppState.scoreLibrarySelectedFolderId = '__demos__';
        AppState.scoreLibrarySearch = '';
    }
    await refreshScoresDrawer();
    showToolbarPanel(scoresPanel, launcher);
}
if (btnScores && scoresPanel) {
    btnScores.addEventListener('click', async (e) => {
        e.stopPropagation();
        const shouldShow = scoresPanel.classList.contains('hidden') || !scoresPanel.classList.contains('is-open');
        if (shouldShow) await openScoresPanel(btnScores);
        else closeToolbarPanel(scoresPanel);
    });
}

const btnMore = panelButtonMap.get(morePopup);
const toolbarNav = document.getElementById('static-menu');
const overflowItems = new Map();
for (const [panel, button] of panelButtonMap) {
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
    if (panel === scoresPanel) continue;
    button.addEventListener('click', event => {
        event.stopPropagation();
        toggleToolbarPanel(panel, button);
    });
    const shortcut = morePopup.querySelector('[data-tool="' + button.dataset.tool + '"]');
    if (!shortcut) continue;
    overflowItems.set(button, shortcut);
    shortcut.setAttribute('aria-controls', panel.id);
    shortcut.addEventListener('click', event => {
        event.stopPropagation();
        showToolbarPanel(panel, shortcut);
    });
}

// CSS chooses what fits. Preserve keyboard access when a launcher moves mid-menu.
function syncToolbarOverflow() {
    if (!toolbarNav.getClientRects().length) return;
    const focused = document.activeElement;
    for (const [button, shortcut] of overflowItems) {
        shortcut.hidden = !!button.getClientRects().length;
    }
    const moreOpen = morePopup.classList.contains('is-open');
    if (moreOpen && !btnMore.getClientRects().length) {
        const target = [...overflowItems].find(([, shortcut]) => shortcut === focused);
        closeToolbarPanel(morePopup, true);
        (target?.[0] || panelButtonMap.get(helpOverlay)).focus({preventScroll:true});
    } else if (moreOpen && morePopup.contains(focused) && focused.hidden) {
        morePopup.querySelector('button:not([hidden])')?.focus({preventScroll:true});
    }
}

function dismissToolbarPanel(panel) {
    closeToolbarPanel(panel);
    let target = toolbarReturnFocus;
    if (!target?.getClientRects().length) {
        const direct = panelButtonMap.get(panel);
        target = direct?.getClientRects().length ? direct : btnMore;
    }
    target.focus({preventScroll:true});
}
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open], :popover-open, .scores-action-menu-overlay')) return;
    const panel = popupPanels.find(item => item.classList.contains('is-open'));
    if (panel) {
        event.preventDefault();
        dismissToolbarPanel(panel);
    }
});
const btnHelpClose = document.getElementById('btn-help-close');
if (btnHelpClose && helpOverlay) {
    btnHelpClose.addEventListener('click', () => dismissToolbarPanel(helpOverlay));
}

const btnHelpGotIt = document.getElementById('btn-help-got-it');
if (btnHelpGotIt && helpOverlay) {
    btnHelpGotIt.addEventListener('click', () => dismissToolbarPanel(helpOverlay));
}


const floatingPause = document.getElementById('btn-floating-pause');
const hideToolbarCheckbox = document.getElementById('check-hide-toolbar');

function syncPlaybackToolbar(playing) {
    const hide = playing && hideToolbarCheckbox.checked;
    const play = document.getElementById('btn-play');
    const name = playing ? 'Pause' : 'Play';
    play.setAttribute('aria-label', name);
    play.title = name;
    if (toolbarNav.hidden === hide) return;
    const transferFocus = document.activeElement === (hide ? play : floatingPause) ||
        (hide && document.activeElement === hideToolbarCheckbox);
    if (hide) {
        hideToolbarPanels(true);
        for (const open of document.querySelectorAll('#practice-review:popover-open, #pdf-view-menu:popover-open')) {
            open.hidePopover();
        }
    }
    toolbarNav.hidden = hide;
    floatingPause.hidden = !hide;
    if (!hide) syncToolbarOverflow();
    if (transferFocus) (hide ? floatingPause : play).focus({preventScroll:true});
}

function isAnyToolbarPanelOpen() {
    return popupPanels.some(panel => !panel.classList.contains('hidden'));
}

document.addEventListener('click', (e) => {
    if (
        e.target.matches('input[type=file]') ||
        // A folder action may replace its button before this click reaches document.
        e.composedPath().includes(scoresPanel) ||
        e.target.closest('#options-overlay') ||
        e.target.closest('#tempo-popup') ||
        e.target.closest('#transpose-popup') ||
        e.target.closest('#practice-popup') ||
        e.target.closest('#looper-popup') ||
        e.target.closest('#more-popup') ||
        e.target.closest('#audio-popup') ||
        e.target.closest('#display-popup') ||
        e.target.closest('#help-overlay') ||
        e.target.closest('#led-calibration-panel') ||
        e.target.closest('.scores-action-menu-overlay') ||
        e.target.closest('.scores-folder-picker-overlay') ||
        e.target.closest('.scores-folder-dialog') ||
        e.target.closest('.scores-save-dialog, .trainer-import')
    ) {
        return;
    }

    if (isAnyToolbarPanelOpen()) {
        hideToolbarPanels();
        e.stopPropagation();
    }
});

function positionScoresPanel() {
    const panel = document.getElementById('scores-panel');
    if (!panel) return;

    const nav = document.getElementById('static-menu');

    let topPx = 58;
    if (nav) {
        const navRect = nav.getBoundingClientRect();
        topPx = Math.round(navRect.bottom + 10);
    }

    document.documentElement.style.setProperty('--toolbar-panel-top', `${topPx}px`);
    panel.style.top = `${topPx}px`;
    panel.style.bottom = `12px`;
}




document.getElementById('welcome-open').addEventListener('click', () => window.openScoreFilePicker());
document.getElementById('welcome-demo').addEventListener('click', event => {
    event.stopPropagation();
    openScoresPanel(event.currentTarget, true);
});
for (const [id, panel] of [['welcome-midi', optionsOverlay], ['welcome-guide', helpOverlay]]) {
    document.getElementById(id).addEventListener('click', event => {
        event.stopPropagation();
        showToolbarPanel(panel, event.currentTarget);
    });
}

window.ToolbarUI = {
    syncToolbarButtonStates,
    showToolbarPanel,
    closeToolbarPanel,
    hideToolbarPanels,
    toggleToolbarPanel,
    isAnyToolbarPanelOpen,
    positionScoresPanel,
    syncPlaybackToolbar
};

function updateLayoutSummary() {
    const layout = document.getElementById('notation-layout').selectedOptions[0];
    const spacing = document.getElementById('note-spacing').selectedOptions[0];
    document.getElementById('display-layout-summary').textContent =
        (layout.dataset.short || layout.textContent) + ' · ' + spacing.textContent;
}
document.getElementById('display-layout').addEventListener('change', updateLayoutSummary);

const PIANO_NAMES = { standard: 'Standard', enhanced: 'Enhanced', studio: 'Studio', concert: 'Concert' };

function updatePlaybackSoundSummary() {
    const status = document.getElementById('piano-quality-status');
    const bank = status.dataset.state === 'idle' ? status.dataset.quality : status.dataset.active;
    const sound = PIANO_NAMES[bank] ? PIANO_NAMES[bank] + ' piano' : 'Piano';
    const text = document.getElementById('check-expressive-playback').checked ? sound + ' · Expressive' : sound;
    const label = document.getElementById('playback-sound-summary');
    if (label.textContent !== text) label.textContent = text;
}

function updatePianoQualityDescription() {
    // A desktop piano may be previewed before the user commits to loading it.
    const quality = document.getElementById('piano-quality').value;
    // Standard follows the output device. Layered pianos have fixed rates.
    const standardRam = Math.round(Tone.getContext().sampleRate * 422.42 * 8 / 2 ** 20);
    const ram = { standard: standardRam + ' MiB', enhanced: '189 MiB', studio: '1.2 GiB', concert: '2.4 GiB' }[quality];
    const warning = document.getElementById('piano-quality-warning');
    warning.textContent = { studio: 'High memory', concert: 'WARNING' }[quality] || '';
    warning.hidden = !warning.textContent;
    warning.classList.toggle('is-concert', quality === 'concert');
    document.getElementById('piano-quality-size').textContent = '~' + ram + ' RAM';
    document.getElementById('piano-quality-note').textContent = {
        standard: 'Playing harder changes the volume.',
        enhanced: 'Playing harder changes both tone and volume.',
        studio: 'Full sustain. Choose Enhanced if memory is limited.',
        concert: 'Low memory can slow playback or crash this tab.'
    }[quality];
}

function updatePianoQualityStatus({ state, quality, active, loaded, total }) {
    const status = document.getElementById('piano-quality-status');
    const percent = total ? Math.floor(loaded * 10 / total) * 10 : 0;
    const current = PIANO_NAMES[active];
    const label = PIANO_NAMES[quality];
    const selection = document.getElementById('piano-quality').value;
    const preview = selection !== AppState.pianoQuality && SalamanderPiano.isDesktopQuality(selection);
    const text = preview && state !== 'loading' ? 'Currently using ' + (state === 'idle' ? label : current) + '.' : {
        loading: 'Loading ' + label + ' piano (' + percent + '%)…',
        ready: label + ' piano is ready.',
        error: 'Could not load the ' + label + ' piano. ' + current + ' is still available.'
    }[state] || '';
    if (status.dataset.quality === quality && status.dataset.state === state &&
        status.dataset.active === active && status.dataset.selection === selection &&
        status.textContent === text) return;

    status.dataset.quality = quality;
    status.dataset.active = active;
    status.dataset.selection = selection;
    status.dataset.state = state;
    status.hidden = !text;
    status.textContent = text;
    document.getElementById('piano-quality-apply').hidden = !preview;
    document.getElementById('piano-quality-action').hidden = preview || state !== 'error';
    document.getElementById('piano-quality-reset').hidden =
        !preview && !SalamanderPiano.isDesktopQuality(AppState.pianoQuality) && !SalamanderPiano.isDesktopQuality(active);
    updatePlaybackSoundSummary();
}

// Read control state only; this summary never writes practice or routing preferences.
function updatePracticeSummary() {
    const summary = document.getElementById('practice-summary');
    if (!summary) return;
    const checked = id => document.getElementById(id)?.checked;
    const mode = checked('mode-follow') ? 'Follow' : checked('mode-wait') ? 'Wait' : 'Realtime';
    const hands = checked('practice-lh') && checked('practice-rh') ? 'Both hands' : checked('practice-lh') ? 'Left hand' : checked('practice-rh') ? 'Right hand' : 'No hands';
    const loop = checked('check-looper') ? ` · Loop ${AppState.looper.min}–${AppState.looper.max}` : '';
    summary.textContent = `${mode} · ${hands}${loop}`;
    const setSummary = (id, text) => {
        const label = document.getElementById(id);
        if (label && label.textContent !== text) label.textContent = text;
    };
    const feedback = [checked('check-feedback') && 'Staff', checked('check-correct-highlight') && 'Keyboard',
        checked('check-future-preview') && 'Next notes'].filter(Boolean);
    setSummary('practice-feedback-summary', feedback.join(' · ') || 'Off');
    setSummary('practice-assignment-summary', document.getElementById('assignment-mode').selectedOptions[0]?.textContent || '');
    setSummary('led-setup-summary', document.getElementById('led-output-mode').selectedOptions[0]?.textContent || 'None');
    updatePlaybackSoundSummary();
    window.PracticeUI?.sync();
}
document.addEventListener('change', () => requestAnimationFrame(updatePracticeSummary));
document.addEventListener('click', () => requestAnimationFrame(updatePracticeSummary));

// Read existing device state only while the check is visible. Do not send
// test notes, start audio, contact a controller or write a storage probe.
let connectionTimer;
connectionCheck.addEventListener('toggle', async () => {
    clearInterval(connectionTimer);
    if (!connectionCheck.open) return;
    const show = (field, value) => {
        const row = document.getElementById('connection-' + field);
        if (row.textContent !== value) row.textContent = value;
    };
    const text = id => document.getElementById(id).textContent;
    function refresh() {
        const input = activeMidiInput;
        const output = getSelectedMidiOutOutput();
        const note = lastInputNote;
        show('in', input ? input.name + ' · ' + (AppState.midiInChannel ? 'Ch ' + AppState.midiInChannel : 'All channels') : 'No input selected');
        show('note', note ? (getSamplerNoteName(note.note) || note.note) + ' · Ch ' + note.channel + ' · Velocity ' + note.velocity
            : input ? 'Press a key on your piano' : 'Waiting for MIDI In');
        show('out', output ? output.name + ' · Ch ' + AppState.midiOutChannel : 'No output selected');
        const volume = document.getElementById('slider-piano-vol').value;
        show('audio', volume + '% · MIDI In monitoring ' + (AppState.audioEnabled.instrument ? 'on' : 'off'));
        let led = 'Off';
        if (AppState.ledOutputMode === 'wled') {
            led = AppState.wledIp ? text('wled-transport-runtime') : 'Enter a WLED IP address';
            if (AppState.wledIp && AppState.wledTransport === 'ddp') led += ' · ' + text('wled-helper-status');
        } else if (AppState.ledOutputMode === 'midi') {
            led = 'MIDI · ' + document.getElementById('midi-lights').selectedOptions[0].textContent;
        }
        show('led', led);
    }
    refresh();
    connectionTimer = setInterval(refresh, 500);
    let preferences = 'Settings available';
    try { appLocalStorage.requireStorage(); } catch { preferences = 'Settings are session-only'; }
    show('storage', preferences + ' · Checking library…');
    const db = await ScoreLibrary.dbPromise?.catch(() => null);
    show('storage', preferences + (db ? ' · Library open' : ' · Open Scores to check library'));
});

// Count only visible toolbar buttons, including after leaving hand preview.
new ResizeObserver(() => {
    syncToolbarOverflow();
    positionScoresPanel();
}).observe(toolbarNav);
syncToolbarOverflow();
window.addEventListener('resize', syncToolbarOverflow);
