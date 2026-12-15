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
const popupPanels = [scoresPanel, optionsOverlay, tempoPopup, practicePopup, looperPopup, morePopup, audioPopup, displayPopup, transposePopup, helpOverlay].filter(Boolean);
const POPUP_ANIMATION_MS = 180;
const panelButtonMap = new Map([
    [scoresPanel, document.getElementById('btn-scores')],
    [optionsOverlay, document.getElementById('btn-options')],
    [tempoPopup, document.getElementById('btn-tempo')],
    [practicePopup, document.getElementById('btn-practice')],
    [looperPopup, document.getElementById('btn-looper')],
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
    const openedByKeyboard = launcher?.matches(':focus-visible');
    toolbarReturnFocus = morePopup.contains(launcher) ? panelButtonMap.get(morePopup) : launcher;
    const review = document.getElementById('practice-review');
    if (review?.matches(':popover-open')) review.hidePopover();
    popupPanels.forEach(other => {
        if (other !== panel) closeToolbarPanel(other, true);
    });

    if (!panel.classList.contains('hidden') && panel.classList.contains('is-open')) return;

    panel.classList.remove('hidden', 'is-closing');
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

function toggleToolbarPanel(panel) {
    if (!panel) return;
    const shouldShow = panel.classList.contains('hidden') || !panel.classList.contains('is-open');
    if (shouldShow) {
        showToolbarPanel(panel);
    } else {
        closeToolbarPanel(panel);
    }
}

const btnScores = document.getElementById('btn-scores');
function closeScoreTools() {
    scoresPanel?.querySelectorAll('.scores-tools[open]').forEach(menu => { menu.open = false; });
}

document.addEventListener('click', event => {
    if (!event.target.closest('.scores-tools')) closeScoreTools();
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
    if (demos) {
        setFolderLibraryManageMode(false);
        setScoreLibraryManageMode(false);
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

document.getElementById('btn-options').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleToolbarPanel(optionsOverlay);
});

function dismissToolbarPanel(panel) {
    closeToolbarPanel(panel);
    if (toolbarReturnFocus?.isConnected) toolbarReturnFocus.focus({preventScroll:true});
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


const btnTempo = document.getElementById('btn-tempo');
if (btnTempo && tempoPopup) {
    btnTempo.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleToolbarPanel(tempoPopup);
    });
}



const btnPractice = document.getElementById('btn-practice');
if (btnPractice && practicePopup) {
    btnPractice.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleToolbarPanel(practicePopup);
    });
}

const btnLooper = document.getElementById('btn-looper');
if (btnLooper && looperPopup) {
    btnLooper.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleToolbarPanel(looperPopup);
    });
}

const btnMore = document.getElementById('btn-more');
if (btnMore && morePopup) {
    btnMore.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleToolbarPanel(morePopup);
    });
}

function launchFromMore(targetPanel) {
    if (!targetPanel) return;
    showToolbarPanel(targetPanel);
}

const btnMoreTempo = document.getElementById('btn-more-tempo');
if (btnMoreTempo && tempoPopup) {
    btnMoreTempo.addEventListener('click', (e) => {
        e.stopPropagation();
        launchFromMore(tempoPopup);
    });
}

const btnMoreLoop = document.getElementById('btn-more-loop');
if (btnMoreLoop && looperPopup) {
    btnMoreLoop.addEventListener('click', (e) => {
        e.stopPropagation();
        launchFromMore(looperPopup);
    });
}

const btnMoreAudio = document.getElementById('btn-more-audio');
if (btnMoreAudio && audioPopup) {
    btnMoreAudio.addEventListener('click', (e) => {
        e.stopPropagation();
        launchFromMore(audioPopup);
    });
}

const btnMoreDisplay = document.getElementById('btn-more-display');
if (btnMoreDisplay && displayPopup) {
    btnMoreDisplay.addEventListener('click', (e) => {
        e.stopPropagation();
        launchFromMore(displayPopup);
    });
}

const btnMoreTranspose = document.getElementById('btn-more-transpose');
if (btnMoreTranspose && transposePopup) {
    btnMoreTranspose.addEventListener('click', (e) => {
        e.stopPropagation();
        launchFromMore(transposePopup);
    });
}

const btnMoreHelp = document.getElementById('btn-more-help');
if (btnMoreHelp && helpOverlay) {
    btnMoreHelp.addEventListener('click', (e) => {
        e.stopPropagation();
        launchFromMore(helpOverlay);
    });
}

function isAnyToolbarPanelOpen() {
    return popupPanels.some(panel => !panel.classList.contains('hidden'));
}

document.addEventListener('click', (e) => {
    if (
        e.target.matches('input[type=file]') ||
        e.target.closest('#scores-panel') ||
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
        e.target.closest('.scores-save-dialog')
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
    positionScoresPanel
};

function updateLayoutSummary() {
    const layout = document.getElementById('notation-layout').selectedOptions[0];
    const spacing = document.getElementById('note-spacing').selectedOptions[0];
    document.getElementById('display-layout-summary').textContent =
        (layout.dataset.short || layout.textContent) + ' · ' + spacing.textContent;
}
document.getElementById('display-layout').addEventListener('change', updateLayoutSummary);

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
    const sound = checked('check-low-latency-playback') ? 'Simple synth' : 'Piano';
    setSummary('playback-sound-summary', checked('check-expressive-playback') ? sound + ' · Expressive' : sound);
    window.PracticeUI?.sync();
}
document.addEventListener('change', () => requestAnimationFrame(updatePracticeSummary));
document.addEventListener('click', () => requestAnimationFrame(updatePracticeSummary));

// Wrapped mobile toolbars must not cover the first menu controls.
if (typeof ResizeObserver !== 'undefined') {
    const toolbar = document.getElementById('static-menu');
    if (toolbar) new ResizeObserver(positionScoresPanel).observe(toolbar);
}
