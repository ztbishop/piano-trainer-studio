// scores-ui.js
// UI for displaying and selecting available scores.
// Reads search metadata; rendering and playback stay in the existing score-loading path.

// ⚠️ WARNING:
// Preserve current score-opening behavior from the active baseline only.
// Do not reintroduce older score browser or open-score logic during future edits.

// Metadata is a read-only session cache; never rewrite old library titles or MXL payloads.
const scoreSearchTitles = new Map();
const scoresPerPage = 50;
let scorePage = { folderId: null, query: '', index: 0 };
let scoresDrawerRefreshGeneration = 0;
let scoreLibraryBusy = false;
let currentScoreStatusGeneration = 0;
const libraryDisabledControls = new Map();

function setLibraryStatus(message) {
    const status = document.getElementById('scores-status');
    if (status) status.textContent = message;
}

function syncLibraryBusyControls() {
    const panel = document.getElementById('scores-panel');
    if (!panel) return;
    panel.setAttribute('aria-busy', String(scoreLibraryBusy));
    if (scoreLibraryBusy) {
        panel.querySelectorAll('button, input, select').forEach(control => {
            if (!libraryDisabledControls.has(control)) libraryDisabledControls.set(control, control.disabled);
            control.disabled = true;
        });
    } else {
        libraryDisabledControls.forEach((disabled, control) => { control.disabled = disabled; });
        libraryDisabledControls.clear();
    }
}

async function runLibraryOperation(action) {
    if (scoreLibraryBusy) return;
    const previousFocus = document.activeElement;
    scoreLibraryBusy = true;
    syncLibraryBusyControls();
    try { await action(); }
    catch (error) { console.error('Library operation failed', error); setLibraryStatus(error?.message || 'Library operation failed.'); }
    finally {
        scoreLibraryBusy = false;
        syncLibraryBusyControls();
        await updateScoresActionButtonsState();
        if (previousFocus?.isConnected && document.activeElement === document.body) {
            const target = previousFocus.disabled ? document.getElementById('btn-scores-save-copy') : previousFocus;
            if (target && !target.disabled && !target.hidden) target.focus();
        }
    }
}

// A native modal dialog supplies focus containment, Escape, and focus restoration.
function requestLibraryTitle(defaultTitle, copy) {
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.className = 'scores-save-dialog';
        const form = document.createElement('form');
        form.method = 'dialog';
        const heading = document.createElement('h3');
        heading.id = 'scores-save-heading';
        heading.textContent = copy ? 'Save a copy' : 'Save to Library';
        dialog.setAttribute('aria-labelledby', heading.id);
        const label = document.createElement('label');
        label.textContent = 'Score title';
        const input = document.createElement('input');
        input.value = defaultTitle;
        input.required = true;
        label.appendChild(input);
        const cancel = document.createElement('button');
        cancel.type = 'button'; cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => dialog.close());
        const save = document.createElement('button');
        save.type = 'submit'; save.textContent = copy ? 'Save copy' : 'Save';
        let result = null;
        form.addEventListener('submit', event => {
            event.preventDefault();
            if (!input.value.trim()) { input.focus(); return; }
            result = input.value.trim(); dialog.close();
        });
        dialog.addEventListener('close', () => { dialog.remove(); resolve(result); }, { once: true });
        form.append(heading, label, cancel, save); dialog.appendChild(form);
        document.body.appendChild(dialog); dialog.showModal(); input.select();
    });
}

function chooseLibraryPdfDestination(matches, folders, incoming) {
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.className = 'scores-save-dialog scores-pdf-destination';
        const heading = document.createElement('h3');
        heading.id = 'pdf-destination-heading';
        heading.textContent = matches.length > 1 ? 'Choose a saved score' : 'Replace the saved PDF?';
        dialog.setAttribute('aria-labelledby', heading.id);
        const source = document.createElement('p');
        source.textContent = `New PDF · ${incoming.fileName}`;
        dialog.append(heading, source);

        const destination = score => `${getScoreLibraryFolderLabel(score.folderId, folders)} / ${score.title}`;
        const select = document.createElement('select');
        if (matches.length > 1) {
            const label = document.createElement('label');
            label.textContent = 'Matching library entries';
            select.add(new Option('Choose a score…', ''));
            matches.forEach((score, index) => {
                select.add(new Option(`${destination(score)} · ${score.pdf?.fileName || 'No PDF'}`, index));
            });
            label.appendChild(select);
            dialog.appendChild(label);
        }
        const details = document.createElement('p');
        details.setAttribute('role', 'status');
        const footer = document.createElement('footer');
        const cancel = document.createElement('button');
        cancel.textContent = 'Cancel';
        const copy = document.createElement('button');
        copy.textContent = 'Save a copy';
        const save = document.createElement('button');
        footer.append(cancel, copy, save);
        dialog.append(details, footer);
        let result = null;
        let selected;
        function updateChoice() {
            selected = matches.length === 1 ? matches[0] : matches[select.value];
            save.disabled = !selected;
            save.textContent = !selected ? 'Save PDF' : selected.pdf ? 'Replace PDF' : 'Attach PDF';
            details.textContent = !selected ? 'Choose which entry to update or save a separate copy.'
                : selected.pdf ? `${destination(selected)} currently uses “${selected.pdf.fileName}”. Replacing it also replaces its markings and repeat assignments.`
                : `Attach this PDF and its markings to ${destination(selected)}.`;
        }
        select.onchange = updateChoice;
        updateChoice();
        cancel.onclick = () => dialog.close();
        copy.onclick = () => { result = {copy: true}; dialog.close(); };
        save.onclick = () => { result = {match: selected}; dialog.close(); };
        dialog.addEventListener('close', () => { dialog.remove(); resolve(result); }, {once:true});
        document.body.appendChild(dialog);
        dialog.showModal();
        (matches.length > 1 ? select : cancel).focus();
    });
}

async function cacheScoreSearchTitle(score) {
    // The drawer can initialize before the core classic script has loaded.
    // Do not cache that temporary lack of an MXL extractor as missing metadata.
    if (score.fileType === 'mxl' && typeof extractMusicXmlFromMxl !== 'function') return;
    const cached = scoreSearchTitles.get(score.id);
    if (cached && cached.updatedAt === score.updatedAt) return;
    let title = '';
    try {
        const xml = score.fileType === 'mxl' ? await extractMusicXmlFromMxl(score.rawData) : score.rawData;
        if (typeof xml === 'string') {
            const doc = new DOMParser().parseFromString(xml, 'application/xml');
            if (!doc.querySelector('parsererror')) {
                title = ['work-title', 'movement-title'].map(tag => doc.getElementsByTagName(tag)[0]?.textContent || '').join(' ').trim();
            }
        }
    } catch (_) { /* A failed metadata read must not prevent opening the original score. */ }
    scoreSearchTitles.set(score.id, { updatedAt: score.updatedAt, title });
}

function downloadLibraryData(data, fileName, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = String(fileName || 'score.musicxml').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
    link.addEventListener('click', event => event.stopPropagation());
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function promptForLibraryFolderChoice({ allowAll = false, title = 'Choose a folder:', folders = null } = {}) {
    const availableFolders = Array.isArray(folders) ? folders : await ScoreLibrary.getAllFolders();
    const choices = [];

    if (allowAll) choices.push({ value: '__all__', label: 'All Scores' });
    choices.push({ value: null, label: 'Unfiled' });
    availableFolders.forEach(folder => {
        choices.push({ value: folder.id, label: folder.name || 'New Folder' });
    });

    return new Promise((resolve) => {
        const overlay = document.createElement('dialog');
        overlay.className = 'scores-folder-dialog';
        overlay.setAttribute('aria-label', title);

        const panel = document.createElement('div');
        panel.className = 'scores-folder-picker-panel';
        overlay.appendChild(panel);

        const heading = document.createElement('div');
        heading.className = 'scores-folder-picker-title';
        heading.textContent = title;
        panel.appendChild(heading);

        const list = document.createElement('div');
        list.className = 'scores-folder-picker-list';
        panel.appendChild(list);

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                finish('__cancel__');
            }
        };

        const finish = (value) => {
            document.removeEventListener('keydown', onKeyDown, true);
            overlay.close();
            overlay.remove();
            resolve(value);
        };

        choices.forEach(choice => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'scores-folder-picker-option';
            btn.textContent = choice.label;
            btn.addEventListener('click', () => finish(choice.value));
            list.appendChild(btn);
        });

        const footer = document.createElement('div');
        footer.className = 'scores-folder-picker-footer';
        panel.appendChild(footer);

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'scores-folder-picker-cancel';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => finish('__cancel__'));
        footer.appendChild(cancelBtn);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) finish('__cancel__');
        });

        document.addEventListener('keydown', onKeyDown, true);
        document.body.appendChild(overlay);
        overlay.addEventListener('cancel', event => { event.preventDefault(); finish('__cancel__'); });
        overlay.showModal();
    });
}



function closeScoresDrawer() {
    const panel = document.getElementById('scores-panel');
    if (!panel) return;
    if (window.ToolbarUI && typeof window.ToolbarUI.closeToolbarPanel === 'function') {
        window.ToolbarUI.closeToolbarPanel(panel);
        return;
    }
    panel.classList.remove('is-open', 'is-closing');
    panel.classList.add('hidden');
}

function openScoresImportPicker() {
    const input = document.getElementById('score-import-input');
    if (!input) return;
    input.value = '';
    input.click();
}

function ensureScoresDrawerOpen() {
    const panel = document.getElementById('scores-panel');
    if (!panel) return;
    if (window.ToolbarUI && typeof window.ToolbarUI.showToolbarPanel === 'function') {
        window.ToolbarUI.showToolbarPanel(panel);
        return;
    }
    panel.classList.remove('hidden', 'is-closing');
    requestAnimationFrame(() => {
        panel.classList.add('is-open');
    });
}

async function updateScoresActionButtonsState(scores = null, force = false) {
    const generation = ++currentScoreStatusGeneration;
    const rawData = AppState.currentScoreData;
    const emptyState = document.getElementById('score-empty-state');
    if (emptyState) emptyState.hidden = rawData != null;
    // Opening the drawer always supplies fresh records. Hidden status labels
    // should not trigger a full library read on a score or PDF change.
    if (!force && !scores && document.getElementById('scores-panel')?.classList?.contains('hidden')) return;

    const save = document.getElementById('btn-scores-save-current');
    const copy = document.getElementById('btn-scores-save-copy');
    const title = document.getElementById('scores-current-title');
    const status = document.getElementById('scores-current-state');
    if (!save) return;
    save.disabled = scoreLibraryBusy || rawData == null;
    if (copy) copy.disabled = scoreLibraryBusy || rawData == null;
    if (title) title.textContent = rawData == null ? 'No score loaded' : AppState.currentScoreTitle || AppState.currentScoreFileName;
    try {
        const match = rawData == null ? null : await ScoreLibrary.matchCatalogEntry(
            rawData, scores || await ScoreLibrary.getScoreCatalog(), AppState.currentScoreLibraryId);
        const demo = rawData == null || match ? null : (await ScoreLibrary.getDemoScores().catch(() => [])).find(item => ScoreLibrary.sameScoreData(item.rawData, rawData));
        if (generation !== currentScoreStatusGeneration || rawData !== AppState.currentScoreData) return;
        if (scores && match) {
            const row = scores.find(score => score.id === match.id);
            // A directly opened file has no saved ID. Only identify an unambiguous original.
            if (row) row.isLoaded = match.id === AppState.currentScoreLibraryId ||
                (!AppState.currentScoreLibraryId && !AppState.currentScoreCopyId && !match.copyId &&
                 !scores.some(other=>other!==row && !other.copyId && other.sourceKey===row.sourceKey));
        }
        const updatePdf = match && window.CompanionPDF?.needsLibrarySave(match.id);
        if (copy) copy.hidden = !match;
        if (title && match) title.textContent = match.title;
        save.hidden = !!match && !updatePdf;
        save.textContent = 'Save to Library';
        save.disabled = scoreLibraryBusy || rawData == null || save.hidden;
        save.title = updatePdf ? 'Save the attached PDF and markings with this library score.' :
            match ? 'This exact score is already saved. Use Save a copy for another entry.' : 'Save the current score to the library.';
        if (status) status.textContent = rawData == null ? 'Open a file or choose a demo to begin.' : match ? `Saved as ${match.title}${updatePdf ? ' · PDF changes to save' : ''}` : demo ? 'Demo · not saved to library' : 'Not saved to library';
    } catch (error) {
        if (generation !== currentScoreStatusGeneration) return;
        save.hidden = false; save.disabled = true;
        if (copy) { copy.hidden = true; copy.disabled = true; }
        if (status) status.textContent = 'Library unavailable · saved status unknown. Current score remains open.';
    }
}

function getFolderLibrarySelectionSet() {
    return new Set((AppState.scoreLibrarySelectedFolderIds || []).filter(Boolean));
}

function setFolderLibrarySelection(folderIds) {
    AppState.scoreLibrarySelectedFolderIds = Array.from(new Set((folderIds || []).filter(Boolean)));
}

function clearFolderLibrarySelection() {
    AppState.scoreLibrarySelectedFolderIds = [];
}

function isFolderLibraryManageMode() {
    return !!AppState.scoreLibraryFolderManageMode;
}

function setFolderLibraryManageMode(enabled) {
    AppState.scoreLibraryFolderManageMode = !!enabled;
    if (!AppState.scoreLibraryFolderManageMode) {
        clearFolderLibrarySelection();
    }
}

function toggleFolderLibrarySelection(folderId) {
    const next = getFolderLibrarySelectionSet();
    if (next.has(folderId)) next.delete(folderId);
    else next.add(folderId);
    setFolderLibrarySelection(Array.from(next));
    return next;
}

// Keep the active row mounted so keyboard focus and scroll position survive
// multi-selection. No database read or score metadata lookup is needed here.
function updateManagedRow(row, selected, count, emptyLabel) {
    paintManagedSelection(row, selected);
    const pane = row.closest('.scores-split-pane, .scores-browser-body');
    updateSelectionActions(pane, count, emptyLabel);
}

function paintManagedSelection(row, selected) {
    row.classList.toggle('is-selected', selected);
    row.setAttribute('aria-pressed', String(selected));
    row.querySelector('.scores-select-indicator').textContent = selected ? '✓' : '';
}

function updateSelectionActions(pane, count, emptyLabel) {
    const toolbar = pane.querySelector('.scores-library-toolbar');
    toolbar.querySelector('.scores-library-toolbar-info').textContent = count ? `${count} selected` : emptyLabel;
    toolbar.querySelectorAll('[data-needs-selection]').forEach(button => { button.disabled = !count; });
    const selectAll = toolbar.querySelector('[data-select-all]');
    if (selectAll.dataset.total) {
        const total = Number(selectAll.dataset.total);
        selectAll.textContent = scoreSelectionLabel(count === total, total);
    } else {
        selectAll.textContent = pane.querySelector('.scores-manage-row-button:not(.is-selected)') ? 'Select All' : 'Deselect All';
    }
}

function isSystemFolderOption(folderId) {
    return folderId === '__demos__' || folderId === '__all__' || folderId === '__unfiled__' || folderId == null;
}

function buildActionMenu({ titleText = '', items = [] } = {}) {
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'scores-action-menu-overlay';
        overlay.addEventListener('click', (e) => e.stopPropagation());

        const panel = document.createElement('div');
        panel.className = 'scores-action-menu-panel';
        panel.addEventListener('click', (e) => e.stopPropagation());
        overlay.appendChild(panel);

        const title = document.createElement('div');
        title.className = 'scores-action-menu-title';
        title.textContent = titleText;
        panel.appendChild(title);

        const actions = document.createElement('div');
        actions.className = 'scores-action-menu-actions';
        panel.appendChild(actions);

        const finish = (value) => {
            overlay.remove();
            document.removeEventListener('keydown', onKeyDown, true);
            resolve(value);
        };

        const onKeyDown = (e) => {
            if (e.key === 'Escape') finish('__cancel__');
        };

        items.forEach((item) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `scores-action-menu-button${item.danger ? ' scores-action-menu-button-danger' : ''}`;
            btn.textContent = item.label;
            btn.addEventListener('click', () => finish(item.value));
            actions.appendChild(btn);
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) finish('__cancel__');
        });

        document.addEventListener('keydown', onKeyDown, true);
        document.body.appendChild(overlay);
    });
}

function showFolderRowActionMenu(folder) {
    return buildActionMenu({
        titleText: String(folder?.name || 'New Folder').trim() || 'New Folder',
        items: [
            { value: 'rename', label: 'Rename' },
            { value: 'export', label: 'Export folder' },
            { value: 'delete', label: 'Delete', danger: true }
        ]
    });
}

function createFoldersLibraryToolbar({ folders = [], renderFolders } = {}) {
    const toolbar = document.createElement('div');
    const realFolders = (folders || []).filter(folder => folder && folder.id);
    const manageMode = isFolderLibraryManageMode();
    toolbar.className = `scores-library-toolbar${manageMode ? ' is-manage-mode folder-management' : ''}`;

    const info = document.createElement('div');
    info.className = 'scores-library-toolbar-info';
    if (manageMode) info.setAttribute('role', 'status');
    toolbar.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'scores-library-toolbar-actions';
    toolbar.appendChild(actions);
    const selectedSet = getFolderLibrarySelectionSet();
    const selectedCount = selectedSet.size;

    if (!manageMode) {
        info.textContent = 'Folders';

        const newFolderBtn = document.createElement('button');
        newFolderBtn.type = 'button';
        newFolderBtn.className = 'scores-toolbar-button';
        newFolderBtn.textContent = 'New Folder';
        newFolderBtn.addEventListener('click', createLibraryFolder);
        actions.appendChild(newFolderBtn);

        const manageBtn = document.createElement('button');
        manageBtn.type = 'button';
        manageBtn.className = 'scores-toolbar-button';
        manageBtn.textContent = 'Manage folders';
        manageBtn.addEventListener('click', () => {
            const wasManagingScores = isScoreLibraryManageMode();
            setScoreLibraryManageMode(false);
            setFolderLibraryManageMode(true);
            AppState.scoreLibraryView = 'folders';
            renderFolders();
            if (wasManagingScores) refreshScoresDrawer();
        });
        actions.appendChild(manageBtn);
        return toolbar;
    }

    info.textContent = selectedCount > 0
        ? `${selectedCount} selected`
        : '0 selected';

    const selectAllBtn = document.createElement('button');
    selectAllBtn.type = 'button';
    selectAllBtn.className = 'scores-toolbar-button';
    selectAllBtn.dataset.selectAll = '';
    selectAllBtn.disabled = !realFolders.length;
    if (!realFolders.length) {
        info.textContent = 'No custom folders yet. ';
        const create = document.createElement('button');
        create.type = 'button';
        create.className = 'scores-toolbar-button';
        create.textContent = 'New Folder';
        create.addEventListener('click', createLibraryFolder);
        info.appendChild(create);
    }
    const allVisibleSelected = selection => realFolders.length > 0 && realFolders.every(folder => selection.has(folder.id));
    selectAllBtn.textContent = allVisibleSelected(selectedSet) ? 'Deselect All' : 'Select All';
    selectAllBtn.addEventListener('click', () => {
        if (allVisibleSelected(getFolderLibrarySelectionSet())) {
            clearFolderLibrarySelection();
        } else {
            setFolderLibrarySelection(realFolders.map(folder => folder.id));
        }
        renderFolders();
    });
    actions.append(selectAllBtn, libraryExportButton('folders', selectedCount));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'scores-toolbar-button scores-toolbar-button-danger';
    deleteBtn.textContent = 'Delete';
    deleteBtn.dataset.needsSelection = '';
    deleteBtn.disabled = selectedCount === 0;
    deleteBtn.addEventListener('click', async () => {
        const selectedIds = Array.from(getFolderLibrarySelectionSet());
        if (!selectedIds.length) return;

        try {
            const selectedFolders = realFolders.filter(folder => selectedIds.includes(folder.id));
            const selectedScores = (await ScoreLibrary.getScoreCatalog()).filter(score => selectedIds.includes(score.folderId));
            const confirmed = window.confirm(
                `Delete ${selectedFolders.length} selected folder${selectedFolders.length === 1 ? '' : 's'}? ` +
                `This will also delete ${selectedScores.length} saved score${selectedScores.length === 1 ? '' : 's'} inside. This cannot be undone.`
            );
            if (!confirmed) return;

            await ScoreLibrary.deleteFoldersAndScores(selectedIds);
            if (AppState.currentScoreLibraryId && selectedScores.some(score => score.id === AppState.currentScoreLibraryId)) {
                AppState.currentScoreLibraryId = null;
            }
            if (selectedIds.includes(AppState.scoreLibrarySelectedFolderId)) {
                AppState.scoreLibrarySelectedFolderId = '__all__';
            }
            setFolderLibraryManageMode(false);
            await refreshScoresDrawer();
        } catch (err) {
            console.error('Could not delete selected folders', err);
            window.alert(err?.message || 'Could not delete the selected folders.');
        }
    });
    actions.appendChild(deleteBtn);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'scores-toolbar-button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
        setFolderLibraryManageMode(false);
        renderFolders();
    });
    actions.appendChild(cancelBtn);
    return toolbar;
}

function createFolderListRow(option, { activeFolderId = '__all__', folders = [], showQuickAction = true } = {}) {
    const isManageMode = isFolderLibraryManageMode();
    const isSystem = isSystemFolderOption(option.value);
    const isActive = String(activeFolderId) === String(option.value);

    if (isManageMode && !isSystem) {
        const selectedSet = getFolderLibrarySelectionSet();
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'scores-folder-list-item scores-manage-row-button';
        row.setAttribute('aria-pressed', selectedSet.has(option.value) ? 'true' : 'false');
        if (selectedSet.has(option.value)) row.classList.add('is-selected');

        const indicator = document.createElement('span');
        indicator.className = 'scores-select-indicator';
        indicator.textContent = selectedSet.has(option.value) ? '✓' : '';
        row.appendChild(indicator);

        const label = document.createElement('span');
        label.textContent = option.label;
        row.appendChild(label);

        row.addEventListener('click', () => {
            const next = toggleFolderLibrarySelection(option.value);
            updateManagedRow(row, next.has(option.value), next.size, '0 selected');
        });

        return row;
    }

    const row = document.createElement('div');
    row.className = 'scores-item-row';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scores-folder-list-item';
    if (isActive) btn.classList.add('is-active');
    btn.textContent = option.label;
    btn.addEventListener('click', async () => {
        AppState.scoreLibrarySelectedFolderId = option.value;
        setScoreLibraryManageMode(false);
        AppState.scoreLibraryView = 'scores';
        await refreshScoresDrawer();
    });
    row.appendChild(btn);

    if (!showQuickAction || isSystem || isManageMode) {
        return row;
    }

    const folder = (folders || []).find(item => item.id === option.value);
    if (!folder) return row;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'scores-row-action-button';
    actionBtn.setAttribute('aria-label', `Actions for folder ${option.label}`);
    actionBtn.textContent = '⋯';
    actionBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const action = await showFolderRowActionMenu(folder);
        if (action === 'export') return exportLibrarySelection(folder.id, folder.name + '.json');
        if (action === 'rename') {
            const nextName = window.prompt('Rename folder:', folder.name || 'New Folder');
            if (nextName == null) return;
            try {
                await ScoreLibrary.renameFolder(folder.id, nextName);
                await refreshScoresDrawer();
            } catch (err) {
                console.error('Could not rename folder', err);
                window.alert(err?.message || 'Could not rename that folder.');
            }
            return;
        }

        if (action === 'delete') {
            try {
                const folderScores = (await ScoreLibrary.getScoreCatalog()).filter(score => score.folderId === folder.id);
                const confirmed = window.confirm(
                    `Delete folder "${folder.name || 'New Folder'}"? ` +
                    `${folderScores.length ? `This will also delete ${folderScores.length} score${folderScores.length === 1 ? '' : 's'} inside it.` : 'This cannot be undone.'}`
                );
                if (!confirmed) return;
                await ScoreLibrary.deleteFolderAndScores(folder.id);
                if (AppState.currentScoreLibraryId && folderScores.some(score => score.id === AppState.currentScoreLibraryId)) {
                    AppState.currentScoreLibraryId = null;
                }
                if (AppState.scoreLibrarySelectedFolderId === folder.id) {
                    AppState.scoreLibrarySelectedFolderId = '__all__';
                }
                await refreshScoresDrawer();
            } catch (err) {
                console.error('Could not delete folder', err);
                window.alert(err?.message || 'Could not delete that folder.');
            }
        }
    });
    row.appendChild(actionBtn);

    return row;
}


function normalizeComparableScoreName(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/\.(musicxml|xml|mxl)$/i, '')
        .replace(/[^a-z0-9]+/g, '');
}

function shouldShowScoreFileName(title, fileName) {
    const normalizedTitle = normalizeComparableScoreName(title);
    const normalizedFile = normalizeComparableScoreName(fileName);

    if (!normalizedFile) return false;
    if (!normalizedTitle) return true;
    if (normalizedTitle === normalizedFile) return false;
    if (normalizedTitle.startsWith(normalizedFile) || normalizedFile.startsWith(normalizedTitle)) return false;

    return true;
}

function formatScorePaneSummary(folderId, folders, scoreCount) {
    const countLabel = `${scoreCount} score${scoreCount === 1 ? '' : 's'}`;
    const folderLabel = getScoreLibraryFolderLabel(folderId, folders);
    return `${countLabel} • ${folderLabel}`;
}

function getScoreLibrarySelectionSet() {
    return new Set((AppState.scoreLibrarySelectedScoreIds || []).filter(Boolean));
}

function setScoreLibrarySelection(scoreIds) {
    AppState.scoreLibrarySelectedScoreIds = Array.from(new Set((scoreIds || []).filter(Boolean)));
}

function clearScoreLibrarySelection() {
    AppState.scoreLibrarySelectedScoreIds = [];
}

function isScoreLibraryManageMode() {
    return !!AppState.scoreLibraryManageMode;
}

function setScoreLibraryManageMode(enabled) {
    AppState.scoreLibraryManageMode = !!enabled;
    if (!AppState.scoreLibraryManageMode) {
        clearScoreLibrarySelection();
    }
}

function toggleScoreLibrarySelection(scoreId) {
    const next = getScoreLibrarySelectionSet();
    if (next.has(scoreId)) next.delete(scoreId);
    else next.add(scoreId);
    setScoreLibrarySelection(Array.from(next));
    return next;
}

function getFilteredLibraryScores(scores, activeFolderId, search = AppState.scoreLibrarySearch) {
    const query = String(search || '').trim().toLowerCase();
    return (scores || []).filter(score => {
        if (query && ![score.title, score.fileName, scoreSearchTitles.get(score.id)?.title].join(' ').toLowerCase().includes(query)) return false;
        if (activeFolderId === '__all__') return !score.isDemo;
        if (activeFolderId === '__unfiled__' || activeFolderId == null) return !score.folderId;
        return score.folderId === activeFolderId;
    });
}

function scoreSelectionLabel(allSelected, total) {
    const action = allSelected ? 'Deselect All' : 'Select All';
    return total > scoresPerPage ? `${action} (${total.toLocaleString()})` : action;
}

function createScoresLibraryToolbar({ filteredScores = [], folders = [], activeFolderId = '__all__' } = {}) {
    const toolbar = document.createElement('div');
    const manageMode = isScoreLibraryManageMode();
    toolbar.className = `scores-library-toolbar${manageMode ? ' is-manage-mode' : ''}`;

    const info = document.createElement('div');
    info.className = 'scores-library-toolbar-info';
    if (manageMode) info.setAttribute('role', 'status');
    toolbar.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'scores-library-toolbar-actions';
    toolbar.appendChild(actions);
    const selectedSet = getScoreLibrarySelectionSet();
    const selectedCount = selectedSet.size;

    if (!manageMode) {
        info.textContent = '';

        const search = document.createElement('input');
        search.type = 'search';
        search.className = 'scores-search';
        search.placeholder = 'Search title or filename';
        search.setAttribute('aria-label', search.placeholder);
        search.value = AppState.scoreLibrarySearch || '';
        let searchTimer;
        search.addEventListener('input', async () => {
            AppState.scoreLibrarySearch = search.value;
            setScoreLibrarySelection([]);
            clearTimeout(searchTimer);
            searchTimer = setTimeout(async () => {
                if (!search.isConnected || !document.getElementById('scores-panel').classList.contains('is-open')) return;
                const focused = document.activeElement === search;
                const start = search.selectionStart, end = search.selectionEnd;
                await refreshScoresDrawer();
                const replacement = document.querySelector('.scores-search');
                if (focused && replacement) {
                    replacement.focus();
                    replacement.setSelectionRange(start, end);
                }
            }, 120);
        });
        actions.appendChild(search);
        if (activeFolderId === '__demos__') {
            const tip = document.createElement('div');
            tip.className = 'setting-note';
            tip.textContent = 'Learning the notes? Open a demo, then choose Practice → Wait for Me.';
            toolbar.appendChild(tip);
            return toolbar;
        }
        const addFilesBtn = document.createElement('button');
        addFilesBtn.type = 'button';
        addFilesBtn.className = 'scores-toolbar-button';
        addFilesBtn.textContent = 'Import to library…';
        addFilesBtn.addEventListener('click', openScoresImportPicker);
        actions.appendChild(addFilesBtn);

        const manageBtn = document.createElement('button');
        manageBtn.type = 'button';
        manageBtn.className = 'scores-toolbar-button';
        manageBtn.textContent = 'Manage scores';
        manageBtn.addEventListener('click', async () => {
            if (!filteredScores.length) {
                setLibraryStatus('No scores in this view. Check the search, choose another folder or import scores.');
                return;
            }
            setFolderLibraryManageMode(false);
            setScoreLibraryManageMode(true);
            await refreshScoresDrawer();
        });
        actions.appendChild(manageBtn);
        return toolbar;
    }

    info.textContent = selectedCount > 0
        ? `${selectedCount} selected`
        : 'Select scores to export, move or delete';

    const selectAllBtn = document.createElement('button');
    selectAllBtn.type = 'button';
    selectAllBtn.className = 'scores-toolbar-button';
    selectAllBtn.dataset.selectAll = '';
    selectAllBtn.dataset.total = filteredScores.length;
    const allMatchingSelected = selection => filteredScores.length > 0 && filteredScores.every(score => selection.has(score.id));
    selectAllBtn.textContent = scoreSelectionLabel(allMatchingSelected(selectedSet), filteredScores.length);
    selectAllBtn.addEventListener('click', () => {
        const next = getScoreLibrarySelectionSet();
        const select = !allMatchingSelected(next);
        if (!select) {
            filteredScores.forEach(score => next.delete(score.id));
        } else {
            filteredScores.forEach(score => next.add(score.id));
        }
        setScoreLibrarySelection(Array.from(next));
        const pane = toolbar.closest('.scores-split-pane, .scores-browser-body');
        pane.querySelectorAll('.scores-manage-row-button').forEach(row => paintManagedSelection(row, select));
        updateSelectionActions(pane, next.size, 'Select scores to export, move or delete');
    });
    actions.append(selectAllBtn, libraryExportButton('scores', selectedCount));

    const moveBtn = document.createElement('button');
    moveBtn.type = 'button';
    moveBtn.className = 'scores-toolbar-button';
    moveBtn.textContent = 'Move';
    moveBtn.dataset.needsSelection = '';
    moveBtn.disabled = selectedCount === 0;
    moveBtn.addEventListener('click', async () => {
        const selectedIds = Array.from(getScoreLibrarySelectionSet());
        if (!selectedIds.length) return;
        const selectedFolderId = await promptForLibraryFolderChoice({
            title: `Move ${selectedIds.length} selected score${selectedIds.length === 1 ? '' : 's'} to which folder?`,
            folders
        });
        if (selectedFolderId === '__cancel__') return;
        try {
            await ScoreLibrary.moveScoresToFolder(selectedIds, selectedFolderId);
            setScoreLibraryManageMode(false);
            AppState.scoreLibrarySelectedFolderId = selectedFolderId ?? '__unfiled__';
            AppState.scoreLibraryView = window.innerWidth >= 900 ? 'folders' : 'scores';
            if (AppState.currentScoreLibraryId && selectedIds.includes(AppState.currentScoreLibraryId)) {
                const moved = await ScoreLibrary.getScoreById(AppState.currentScoreLibraryId);
                if (moved) AppState.currentScoreTitle = moved.title || AppState.currentScoreTitle;
            }
            await refreshScoresDrawer();
        } catch (err) {
            console.error('Could not move selected scores', err);
            window.alert('Could not move the selected scores.');
        }
    });
    actions.appendChild(moveBtn);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'scores-toolbar-button scores-toolbar-button-danger';
    deleteBtn.textContent = 'Delete';
    deleteBtn.dataset.needsSelection = '';
    deleteBtn.disabled = selectedCount === 0;
    deleteBtn.addEventListener('click', async () => {
        const selectedIds = Array.from(getScoreLibrarySelectionSet());
        if (!selectedIds.length) return;
        const confirmed = window.confirm(`Delete ${selectedIds.length} selected score${selectedIds.length === 1 ? '' : 's'}? This cannot be undone.`);
        if (!confirmed) return;
        try {
            await ScoreLibrary.deleteScores(selectedIds);
            if (AppState.currentScoreLibraryId && selectedIds.includes(AppState.currentScoreLibraryId)) {
                AppState.currentScoreLibraryId = null;
            }
            setScoreLibraryManageMode(false);
            await refreshScoresDrawer();
        } catch (err) {
            console.error('Could not delete selected scores', err);
            window.alert('Could not delete the selected scores.');
        }
    });
    actions.appendChild(deleteBtn);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'scores-toolbar-button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', async () => {
        setScoreLibraryManageMode(false);
        await refreshScoresDrawer();
    });
    actions.appendChild(cancelBtn);

    return toolbar;
}



function showScoreRowActionMenu(score) {
    return buildActionMenu({
        titleText: String(score?.title || getScoreDisplayTitle(score?.fileName || '') || 'Untitled Score').trim() || 'Untitled Score',
        items: [
            { value: 'rename', label: 'Rename' },
            { value: 'move', label: 'Move' },
            { value: 'copy', label: 'Make a copy' },
            { value: 'download', label: score.fileType === 'mxl' ? 'Download saved MXL' : 'Download saved MusicXML' },
            { value: 'trainer', label: 'Download Trainer File' },
            { value: 'delete', label: 'Delete', danger: true }
        ]
    });
}


function createScoreRow(score, { compact = false, selectedSet = null } = {}) {
    const resolvedTitle = String(score.title || getScoreDisplayTitle(score.fileName || '') || 'Untitled Score').trim() || 'Untitled Score';
    const resolvedFileName = String(score.fileName || '').trim();
    const showFileNameMeta = shouldShowScoreFileName(resolvedTitle, resolvedFileName);
    const metaText = showFileNameMeta ? resolvedFileName : '';

    const buildRowContent = ({ includeLoadedBadge = false } = {}) => {
        const content = document.createElement('div');
        content.className = 'scores-item-content';

        const title = document.createElement('div');
        title.className = 'scores-item-title';
        title.textContent = resolvedTitle;
        content.appendChild(title);

        if (metaText) {
            const meta = document.createElement('div');
            meta.className = 'scores-item-meta';
            meta.textContent = metaText;
            content.appendChild(meta);
        }

        if (includeLoadedBadge) {
            const badge = document.createElement('div');
            badge.className = 'scores-item-badge';
            badge.textContent = 'Active';
            content.appendChild(badge);
        }

        return content;
    };

    if (selectedSet && !score.isDemo) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `${compact ? 'scores-item-button is-compact' : 'scores-item-button'} scores-manage-row-button`;
        row.setAttribute('aria-pressed', selectedSet.has(score.id) ? 'true' : 'false');
        if (selectedSet.has(score.id)) row.classList.add('is-selected');

        const indicator = document.createElement('span');
        indicator.className = 'scores-select-indicator';
        indicator.textContent = selectedSet.has(score.id) ? '✓' : '';
        row.appendChild(indicator);
        row.appendChild(buildRowContent({includeLoadedBadge:score.isLoaded}));

        row.addEventListener('click', () => {
            const next = toggleScoreLibrarySelection(score.id);
            updateManagedRow(row, next.has(score.id), next.size, 'Select scores to export, move or delete');
        });

        return row;
    }

    const row = document.createElement('div');
    row.className = 'scores-item-row';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = compact ? 'scores-item-button is-compact' : 'scores-item-button';
    const isLoaded = score.isDemo ? !AppState.currentScoreLibraryId && !AppState.currentScoreCopyId &&
        score.fileName===AppState.currentScoreFileName && ScoreLibrary.sameScoreData(score.rawData,AppState.currentScoreData) : !!score.isLoaded;
    if (isLoaded) {
        button.classList.add('is-loaded');
    }
    button.appendChild(buildRowContent({ includeLoadedBadge: isLoaded }));

    button.addEventListener('click', () => openLibraryScore(score));

    row.appendChild(button);
    if (score.isDemo) return row;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'scores-row-action-button';
    actionBtn.setAttribute('aria-label', `Actions for ${resolvedTitle}`);
    actionBtn.textContent = '⋯';
    actionBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();

        const action = await showScoreRowActionMenu(score);
        if (action === 'copy') {
            return runLibraryOperation(async () => {
                const {source,copy} = await ScoreLibrary.duplicateScore(score.id);
                const warning = await PracticeTransfer.copyPreferences(source,copy);
                await refreshScoresDrawer();
                setLibraryStatus('Created “'+copy.title+'”. Open it to edit independently.'+warning);
            });
        }
        if (action === 'trainer') {
            return exportLibrarySelection({kind:'scores', ids:[score.id]}, resolvedTitle.slice(0,120) + ' - Piano Trainer.json');
        }
        if (action === 'download') {
            try {
                const saved = await ScoreLibrary.getScoreById(score.id);
                if (!saved) throw new Error('Score no longer exists.');
                downloadLibraryData(saved.rawData, saved.fileName, saved.fileType === 'mxl' ? 'application/vnd.recordare.musicxml' : 'application/vnd.recordare.musicxml+xml');
            } catch (error) { window.alert(error.message || 'Could not download score.'); }
            return;
        }
        if (action === 'rename') {
            const nextTitle = window.prompt('Rename score:', resolvedTitle);
            if (nextTitle == null) return;
            try {
                await ScoreLibrary.renameScore(score.id, nextTitle);
                await refreshScoresDrawer();
            } catch (err) {
                console.error('Could not rename score', err);
                window.alert(err?.message || 'Could not rename that score.');
            }
            return;
        }

        if (action === 'move') {
            try {
                const folders = await ScoreLibrary.getAllFolders();
                const selectedFolderId = await promptForLibraryFolderChoice({
                    title: `Move "${resolvedTitle}" to which folder?`,
                    folders
                });
                if (selectedFolderId === '__cancel__') return;

                await ScoreLibrary.moveScoresToFolder([score.id], selectedFolderId);
                AppState.scoreLibrarySelectedFolderId = selectedFolderId ?? '__unfiled__';
                await refreshScoresDrawer();
            } catch (err) {
                console.error('Could not move score', err);
                window.alert(err?.message || 'Could not move that score.');
            }
            return;
        }

        if (action === 'delete') {
            const confirmed = window.confirm(`Delete score "${resolvedTitle}"?`);
            if (!confirmed) return;
            try {
                await ScoreLibrary.deleteScores([score.id]);
                if (AppState.currentScoreLibraryId === score.id) {
                    AppState.currentScoreLibraryId = null;
                }
                await refreshScoresDrawer();
            } catch (err) {
                console.error('Could not delete score', err);
                window.alert(err?.message || 'Could not delete that score.');
            }
        }
    });
    row.appendChild(actionBtn);

    return row;
}

function openLibraryScore(score) {
    return runScoreOpen(async () => {
        try {
            let fullScore = score.isDemo ? score : await ScoreLibrary.getScoreById(score.id);
            if (fullScore && !score.isDemo) fullScore = await ScoreLibrary.separateLegacyCopies(fullScore);
            if (!fullScore) throw new Error('That score is no longer in the library.');
            await loadScoreIntoApp(fullScore.rawData, {
                fileName: fullScore.fileName,
                fileType: fullScore.fileType,
                libraryScoreId: score.isDemo ? null : fullScore.id,
                libraryCopyId:fullScore.copyId,
                libraryPdf: fullScore.pdf,
                title: fullScore.title,
                notifyOnError: false
            });
            closeScoresDrawer();
        } catch (err) {
            console.error('Could not open library score', err);
            const message = `Could not open this score. ${err?.message || 'Check the file and try again.'}`;
            setLibraryStatus(message);
            if (!document.getElementById('scores-panel')?.classList.contains('is-open')) showScoreFileHint(message);
        }
    });
}

// Paging changes only the score rows. Keep search, bulk actions and their full
// result set mounted so moving between pages never reads the database again.
function renderLibraryScores(pane, filteredScores, folders, activeFolderId, split) {
    const list = document.createElement('div');
    list.className = split ? 'scores-split-list' : 'scores-browser-list';
    const total = filteredScores.length;
    const query = AppState.scoreLibrarySearch || '';
    if (scorePage.folderId !== activeFolderId || scorePage.query !== query) {
        scorePage = {folderId:activeFolderId, query, index:0};
    }
    const toolbar = createScoresLibraryToolbar({filteredScores, folders, activeFolderId});
    const paged = total > scoresPerPage;
    (split && !paged ? list : pane).appendChild(toolbar);
    function rows(index) {
        const selectedSet = isScoreLibraryManageMode() ? getScoreLibrarySelectionSet() : null;
        const start = index * scoresPerPage;
        return filteredScores.slice(start, start + scoresPerPage).map(score => createScoreRow(score, {selectedSet}));
    }
    if (paged) {
        const nav = document.createElement('nav');
        nav.className = 'scores-pages';
        nav.setAttribute('aria-label', 'Score pages');
        const previous = document.createElement('button');
        const next = document.createElement('button');
        previous.type = next.type = 'button';
        previous.className = next.className = 'scores-toolbar-button';
        previous.textContent = 'Previous';
        next.textContent = 'Next';
        const range = document.createElement('select');
        range.setAttribute('aria-label', 'Scores shown');
        for (let start = 0; start < total; start += scoresPerPage) {
            const end = Math.min(total, start + scoresPerPage);
            range.add(new Option(`${start+1}–${end}`, start / scoresPerPage));
        }
        function show(index) {
            const focused = document.activeElement;
            scorePage.index = Math.max(0, Math.min(index, range.length-1));
            range.selectedIndex = scorePage.index;
            previous.disabled = scorePage.index === 0;
            next.disabled = scorePage.index === range.length-1;
            list.replaceChildren(...rows(scorePage.index));
            list.scrollTop = 0;
            if ((focused === previous || focused === next) && focused.disabled) range.focus({preventScroll:true});
        }
        previous.onclick = () => show(range.selectedIndex-1);
        next.onclick = () => show(range.selectedIndex+1);
        range.onchange = () => show(range.selectedIndex);
        nav.append(previous, range, next);
        pane.appendChild(nav);
        show(scorePage.index);
    } else if (total) {
        scorePage.index = 0;
        list.append(...rows(0));
    } else {
        scorePage.index = 0;
        const empty = document.createElement('div');
        empty.className = 'scores-folder-empty';
        empty.textContent = query ? 'No scores match this search.' : activeFolderId === '__all__'
            ? 'No saved scores yet. Add files to the library or save the current score.'
            : `No scores in ${getScoreLibraryFolderLabel(activeFolderId, folders)} yet.`;
        list.appendChild(empty);
    }
    pane.appendChild(list);
}

async function refreshScoresDrawer() {
    const generation = ++scoresDrawerRefreshGeneration;
    const libraryList = document.getElementById('scores-library-list');
    if (!libraryList) return;

    try {
        await ScoreLibrary.init();
        const [folders, scores] = await Promise.all([
            ScoreLibrary.getAllFolders(),
            ScoreLibrary.getScoreCatalog()
        ]);

        await updateScoresActionButtonsState(scores);
        const validFolderIds = new Set(['__all__', '__unfiled__', '__demos__', ...folders.map(folder => folder.id)]);
        if (!validFolderIds.has(AppState.scoreLibrarySelectedFolderId)) {
            AppState.scoreLibrarySelectedFolderId = '__all__';
        }
        if (!['folders', 'scores'].includes(AppState.scoreLibraryView)) {
            AppState.scoreLibraryView = 'folders';
        }

        const isSplitView = window.innerWidth >= 900;
        const filterOptions = [
            { value: '__all__', label: 'All Scores' },
            { value: '__unfiled__', label: 'Unfiled' },
            ...folders.map(folder => ({ value: folder.id, label: folder.name || 'New Folder' })),
            { value: '__demos__', label: 'Demo Scores' }
        ];
        const activeFolderId = AppState.scoreLibrarySelectedFolderId;

        const displayedScores = activeFolderId === '__demos__' ? await ScoreLibrary.getDemoScores() : scores;
        // Embedded title searches need XML extraction. Ordinary browsing does not.
        if (AppState.scoreLibrarySearch?.trim() && (isSplitView || AppState.scoreLibraryView === 'scores')) {
            const folderScores = getFilteredLibraryScores(displayedScores, activeFolderId, '');
            // Read uncached sources in bounded batches only for the search scope.
            const pending = folderScores.filter(score => {
                const cached = scoreSearchTitles.get(score.id);
                return !cached || cached.updatedAt !== score.updatedAt;
            });
            for (let i = 0; i < pending.length; i += 50) {
                if (generation !== scoresDrawerRefreshGeneration) return;
                const batch = pending.slice(i, i + 50);
                const records = activeFolderId === '__demos__' ? batch :
                    await ScoreLibrary.getScoresByIds(batch.map(score => score.id));
                await Promise.all(records.filter(Boolean).map(cacheScoreSearchTitle));
            }
        }
        if (generation !== scoresDrawerRefreshGeneration) return;
        libraryList.innerHTML = '';
        const getFilteredScores = () => getFilteredLibraryScores(displayedScores, activeFolderId);

        // Switching folder tools only needs the data already visible in the drawer.
        function mountFolders(header, list) {
            function renderFolders() {
                const toolbar = createFoldersLibraryToolbar({ folders, renderFolders });
                header.replaceChildren(toolbar);
                list.replaceChildren(...filterOptions.map(option => createFolderListRow(option, { activeFolderId, folders })));
            }
            renderFolders();
        }

        if (isSplitView) {
            const shell = document.createElement('div');
            shell.className = 'scores-split-shell';
            libraryList.appendChild(shell);

            const foldersPane = document.createElement('div');
            foldersPane.className = 'scores-split-pane scores-split-folders';
            shell.appendChild(foldersPane);

            const foldersHeader = document.createElement('div');
            foldersHeader.className = 'scores-split-pane-header scores-split-pane-header-row';
            foldersPane.appendChild(foldersHeader);

            const foldersList = document.createElement('div');
            foldersList.className = 'scores-split-list';
            foldersPane.appendChild(foldersList);

            mountFolders(foldersHeader, foldersList);

            const scoresPane = document.createElement('div');
            scoresPane.className = 'scores-split-pane scores-split-scores';
            shell.appendChild(scoresPane);

            const filteredScores = getFilteredScores();

            const scoresHeader = document.createElement('div');
            scoresHeader.className = 'scores-split-pane-header scores-split-pane-header-summary';
            scoresHeader.textContent = formatScorePaneSummary(activeFolderId, folders, filteredScores.length);
            scoresPane.appendChild(scoresHeader);

            renderLibraryScores(scoresPane, filteredScores, folders, activeFolderId, true);
            return;
        }

        const browserShell = document.createElement('div');
        browserShell.className = 'scores-browser-shell';
        libraryList.appendChild(browserShell);

        const browserHeader = document.createElement('div');
        browserHeader.className = 'scores-browser-header';
        browserShell.appendChild(browserHeader);

        const browserBody = document.createElement('div');
        browserBody.className = 'scores-browser-body';
        browserShell.appendChild(browserBody);

        if (AppState.scoreLibraryView === 'folders') {
            const title = document.createElement('div');
            title.className = 'scores-browser-title';
            title.textContent = 'Folders';
            browserHeader.appendChild(title);

            const tools = document.createElement('div');
            browserBody.appendChild(tools);

            const folderList = document.createElement('div');
            folderList.className = 'scores-browser-list';
            browserBody.appendChild(folderList);

            mountFolders(tools, folderList);
            return;
        }

        const backButton = document.createElement('button');
        backButton.type = 'button';
        backButton.className = 'scores-browser-back';
        backButton.textContent = '← Back';
        backButton.addEventListener('click', async () => {
            AppState.scoreLibraryView = 'folders';
            await refreshScoresDrawer();
        });
        browserHeader.appendChild(backButton);

        const title = document.createElement('div');
        title.className = 'scores-browser-title';
        const filteredScores = getFilteredScores();
        title.textContent = filteredScores.length > scoresPerPage
            ? formatScorePaneSummary(activeFolderId, folders, filteredScores.length)
            : getScoreLibraryFolderLabel(activeFolderId, folders);
        browserHeader.appendChild(title);

        renderLibraryScores(browserBody, filteredScores, folders, activeFolderId, false);
    } catch (err) {
        console.error('Could not refresh scores drawer', err);
        if (generation !== scoresDrawerRefreshGeneration) return;
        libraryList.innerHTML = '';
        const message = document.createElement('p');
        message.textContent = 'Saved library unavailable. Your scores have not been cleared. You can still open a file or play a demo. Restore browser storage access and retry; do not clear site data.';
        libraryList.appendChild(message);
        const retry = document.createElement('button');
        retry.textContent = 'Retry library';
        retry.onclick = () => refreshScoresDrawer();
        libraryList.appendChild(retry);
        try {
            const demos = await ScoreLibrary.getDemoScores();
            if (generation !== scoresDrawerRefreshGeneration) return;
            for (const demo of demos) libraryList.appendChild(createScoreRow(demo));
        } catch (_) {
            message.textContent += ' Demo files could not be loaded; Open File remains available.';
        }
        await updateScoresActionButtonsState(null, true);
    }
}

async function importFilesToLibrary(files) {
    const incoming = Array.from(files || []).filter(Boolean);
    if (!incoming.length) return;
    await runLibraryOperation(async () => {
        const folders = await ScoreLibrary.getAllFolders();
        const active = AppState.scoreLibrarySelectedFolderId;
        const selectedFolderId = folders.some(folder => folder.id === active) ? active : null;
        const existing = await ScoreLibrary.getAllScores();
        let added = 0, skipped = 0;
        const failed = [];
        ensureScoresDrawerOpen();
        for (const [index, file] of incoming.entries()) {
            setLibraryStatus(`Adding ${index + 1} of ${incoming.length}: ${file.name}`);
            try {
                const useConverter = window.MidiImport && typeof window.MidiImport.isConverterImportFileName === 'function'
                    && window.MidiImport.isConverterImportFileName(file.name || '');
                const scoreFile = useConverter ? await window.MidiImport.convertFileToScore(file) : await readScoreFile(file);
                if (await ScoreLibrary.findMatchingScore(scoreFile.rawData, existing)) { skipped++; continue; }
                const saved = await ScoreLibrary.saveScore({ ...scoreFile, folderId: selectedFolderId });
                existing.push(saved);
                added++;
            } catch (error) {
                failed.push(`${file.name}: ${error?.message || 'Could not import file'}`);
            }
        }
        setScoreLibraryManageMode(false);
        setFolderLibraryManageMode(false);
        AppState.scoreLibrarySelectedFolderId = selectedFolderId ?? '__unfiled__';
        AppState.scoreLibraryView = 'scores';
        await refreshScoresDrawer();
        setLibraryStatus(`${added} added, ${skipped} already saved, ${failed.length} failed.${failed.length ? '\n' + failed.join('\n') : ''}`);
    });
}

async function saveCurrentScoreToLibrary({ copy = false } = {}) {
    if (AppState.currentScoreData == null) return;
    // Capture the source before awaiting dialogs; a later score load must not change what is saved.
    const source = { rawData: AppState.currentScoreData, fileName: AppState.currentScoreFileName,
        fileType: AppState.currentScoreFileType, title: AppState.currentScoreTitle,
        preferredId:AppState.currentScoreLibraryId, copyId:AppState.currentScoreCopyId, attachment:window.CompanionPDF?.attachment() };
    await runLibraryOperation(async () => {
        const scores = await ScoreLibrary.getAllScores();
        const matches = scores.filter(s => ScoreLibrary.sameScoreData(source.rawData, s.rawData));
        const preferred = matches.find(s => s.id === source.preferredId);
        let match = preferred || matches[0];
        if (match && !copy && !source.attachment) { setLibraryStatus(`Already saved as ${match.title}. Use Save a copy for another entry.`); return; }
        if (match && !copy && (match.pdf || (!preferred && matches.length > 1))) {
            const choice = await chooseLibraryPdfDestination(preferred ? [preferred] : matches,
                await ScoreLibrary.getAllFolders(), source.attachment.pdf);
            if (!choice) return;
            if (choice.copy) copy = true;
            else match = choice.match;
        }
        const defaultTitle = match?.title || source.title || getScoreDisplayTitle(source.fileName || 'Untitled Score');
        const updating = match && !copy;
        const title = updating ? match.title : await requestLibraryTitle(copy ? ScoreLibrary.copyTitle(defaultTitle,scores) : defaultTitle, copy);
        if (title == null) return;
        const selectedFolderId = updating ? match.folderId : await promptForLibraryFolderChoice({ title: 'Save into which folder?', folders:await ScoreLibrary.getAllFolders() });
        if (selectedFolderId === '__cancel__') return;
        const saved = await ScoreLibrary.saveScore({ copy, title, folderId: selectedFolderId,
            fileName: source.fileName || `${title}.xml`,
            fileType: source.fileType || getScoreFileTypeFromName(source.fileName || ''),
            rawData: source.rawData, lastOpenedAt: Date.now(), attachment:source.attachment, reuseMatching:!copy, expectedMatch:match });
        const warning = copy && saved.copyId ? await PracticeTransfer.copyPreferences(source,saved) : '';
        if (AppState.currentScoreData === source.rawData && AppState.currentScoreLibraryId === source.preferredId) {
            if ((saved.copyId || null) !== (source.copyId || null)) bindPracticeCopy(saved.copyId);
            AppState.currentScoreLibraryId = saved.id;
            AppState.currentScoreTitle = saved.title;
            if (source.attachment) window.CompanionPDF?.bindSaved(saved.id, source.attachment);
        }
        setScoreLibraryManageMode(false);
        setFolderLibraryManageMode(false);
        AppState.scoreLibrarySelectedFolderId = selectedFolderId ?? '__unfiled__';
        AppState.scoreLibraryView = 'scores';
        await refreshScoresDrawer();
        setLibraryStatus((source.attachment ? `Saved ${source.attachment.pdf.fileName} with ${saved.title}.` : `Saved ${saved.title}.`) + warning);
    });
}

async function createLibraryFolder() {
    const folderName = window.prompt('New folder name:');
    if (folderName == null) return;

    try {
        const folder = await ScoreLibrary.createFolder(folderName);
        setLibraryStatus('');
        setFolderLibraryManageMode(false);
        AppState.scoreLibrarySelectedFolderId = folder.id;
        AppState.scoreLibraryView = 'scores';
        await refreshScoresDrawer();
    } catch (err) {
        console.error('Could not create library folder', err);
        window.alert(err?.message || 'Could not create that folder.');
    }
}

function libraryExportButton(kind, count) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scores-toolbar-button';
    button.dataset.needsSelection = '';
    button.disabled = !count;
    button.textContent = 'Export';
    button.onclick = () => {
        const ids = Array.from(kind === 'folders' ? getFolderLibrarySelectionSet() : getScoreLibrarySelectionSet());
        return exportLibrarySelection({kind, ids}, 'piano-trainer-selected-' + kind + '.json');
    };
    return button;
}

function exportScoreLibraryBackup() {
    return exportLibrarySelection(null, 'Scores-Library-Backup.json');
}

function exportLibrarySelection(scope, fileName) {
    return runLibraryOperation(async () => {
        if (await window.CompanionPDF?.hasUnsavedPdf() && !window.confirm(
            'This backup will omit unsaved PDF changes. Cancel and choose Save to Library to include them. Back up saved items only?'
        )) return;
        const warnings = [];
        const payload = await ScoreLibrary.exportBackup(scope, message => warnings.push(message));
        downloadLibraryData(JSON.stringify(payload, null, 2), fileName, 'application/json');
        setLibraryStatus('Exported ' + payload.scores.length + ' scores. ' + warnings.join(' '));
    });
}

// Keep original identities for repeat restores. An explicit destination never
// gives an existing folder the incoming folder's aliases.
async function previewLibraryMerge(files, current, direct = false) {
    const snapshot = await ScoreLibrary.readMergeSnapshot();
    const snapshotKey = ScoreLibrary.mergeSnapshotKey(snapshot);
    const keys = new WeakMap();
    function key(row) {
        if (!keys.has(row)) keys.set(row,ScoreLibrary.sourceKey(row.rawData));
        return keys.get(row);
    }
    const local = new Map(), knownIds = new Set();
    for (const score of snapshot.scores) {
        knownIds.add(score.id);
        for (const id of score.mergeIds || []) knownIds.add(id);
        if (!local.has(key(score))) local.set(key(score),[]);
        local.get(key(score)).push(score);
    }
    function read(payload) {
        if (payload?.format === 'guitar-trainer-library') throw Error('Choose a Piano Trainer backup.');
        return ScoreLibrary.validateBackup(payload);
    }
    const identities = new WeakMap();
    function identity(row) {
        if (!identities.has(row)) identities.set(row,HandAssignment.sourceIdentity(row).catch(()=>null));
        return identities.get(row);
    }
    function indexBatch(batch) {
        if (batch.multiple) return;
        const sources = new Map();
        batch.multiple = new Set();
        for (const row of batch.data.scores) {
            if (row.copyId) continue;
            const first = sources.get(key(row));
            if (first) { batch.multiple.add(first); batch.multiple.add(row); }
            else sources.set(key(row),row);
        }
        const ids = entries=>new Set(Array.isArray(entries)?entries.map(e=>e?.scoreId):[]);
        batch.loopIds = ids(batch.practice?.loops);
        batch.handIds = ids(batch.practice?.handAssignments);
    }
    async function plan(groups,batches,options,choices = {folders:Object.create(null), scores:Object.create(null)}) {
        const folders = new Map(), scores = [], pdfs = new Map(), replacements = new Map(), empty = new Set();
        const titles = [...snapshot.scores,...groups.flatMap(g=>g.rows)];
        for (const batch of batches) indexBatch(batch);
        const byMusic = new Map(), ids = new Set(), copies = new Map();
        const selections = new Map(batches.map(b=>[b,new Map()]));
        const same = (a,b) => ScoreLibrary.sameScoreData(a.rawData,b.rawData);
        const incoming = {folders:[],scores,pdfs};
        for (const {destination,original,batch,rows} of groups) {
            let folderId = null;
            if (destination) {
                const folderKey = destination.id ? 'id:'+destination.id : 'new:'+destination.name.toLowerCase();
                if (!folders.has(folderKey)) {
                    const id = destination.id || makeLibraryId();
                    const folder = original ? destination : {id, name:destination.name, mergeIds:[id], createdAt:Date.now(), updatedAt:Date.now()};
                    folders.set(folderKey,folder);
                    incoming.folders.push(folder);
                }
                folderId = folders.get(folderKey).id;
            }
            if (!rows.length) empty.add(folderId);
            for (const row of rows) {
                if (row.copyId) {
                    if (copies.has(row.copyId) && !same(copies.get(row.copyId),row))
                        throw Error('Two files use one copy identity for different music. Select just one version.');
                    copies.set(row.copyId,row);
                }
                const music = key(row);
                if (!byMusic.has(music)) byMusic.set(music,[]);
                const versions = byMusic.get(music);
                const relatedId = item => row.mergeIds.some(id=>id===item.id || item.mergeIds?.includes(id));
                const candidates = (local.get(music) || []).filter(item=>same(item,row));
                const compatible = item => row.copyId ? row.copyId===item.copyId :
                    (!item.copyId || item.copyId.startsWith('legacy-')) && relatedId(item);
                let saved = candidates.find(item=>item.id===row.id && compatible(item)) || candidates.find(compatible);
                // A distinct copy is never a fallback match for its original.
                const originals = candidates.filter(item=>!item.copyId);
                const unique = !row.copyId && !batch.multiple.has(row) && !row.mergeIds.some(id=>knownIds.has(id));
                if (!saved && unique && originals.length===1) saved = originals[0];
                const related = versions.find(v=>same(row,v.row) && (saved ? v.saved===saved :
                    compatible(v.row) || (unique && !v.row.copyId && !v.batch.multiple.has(v.row))));
                const target = saved || related?.row;
                const details = [];
                if (options.loops && batch.loopIds.has(row.id)) details.push('Incoming saved loop');
                if (options.hands && batch.handIds.has(row.id)) details.push('Incoming hand assignments');
                const match = target && options.resolve(row,target,batch,saved?null:related.batch,details);
                if (match?.action==='skip') continue;
                const copy = match?.action==='copy', replace = match?.action==='replace';
                const pdf = options.pdf && row.pdf;
                if (pdf) {
                    const asset = batch.data.pdfs.get(pdf.hash);
                    if (pdfs.has(pdf.hash) && !ScoreLibrary.sameScoreData(pdfs.get(pdf.hash),asset))
                        throw Error('Different PDFs share a fingerprint. Select only one of the conflicting files.');
                    pdfs.set(pdf.hash,asset);
                }
                let score;
                if (related && !copy) {
                    score = related.score;
                    if (replace) score.title = row.title;
                    if (pdf && (replace || !score.pdf)) score.pdf = pdf;
                } else {
                    score = {...row,folderId};
                    if (!options.pdf) delete score.pdf;
                    if (copy) {
                        score.id = makeLibraryId();
                        score.copyId = makeLibraryId();
                        score.mergeIds = [score.id];
                        score.title = match.copyTitle = ScoreLibrary.copyTitle(row.title,titles);
                        titles.push(score);
                    } else {
                        if (saved) {
                            score.id = saved.id;
                            if (saved.copyId) score.copyId = saved.copyId;
                        }
                        versions.push({row,score,batch,saved});
                    }
                    if (ids.has(score.id)) score.id = makeLibraryId();
                    ids.add(score.id);
                    scores.push(score);
                }
                if (replace && saved) {
                    replacements.set(score.id,{target:saved.id,pdf:!!pdf || !!replacements.get(score.id)?.pdf});
                }
                selections.get(batch).set(row,{score,replace,saved:!copy && saved});
            }
        }
        const used = new Set([...selections.values()].flatMap(routes=>[...routes.values()].filter(r=>!r.saved).map(r=>r.score.folderId)));
        incoming.folders = incoming.folders.filter(folder=>used.has(folder.id) || empty.has(folder.id));
        const practice = {loops:new Map(),handAssignments:new Map(),replaceKeys:new Set(),skipped:0};
        for (const batch of batches) {
            const data = batch.practice;
            if (!data) continue;
            const routes = selections.get(batch), selected = new Set(routes.keys());
            const scope = new Set([...selected].map(s=>s.id));
            // Legacy entries can share hands and loops if the export
            // referenced a different copy in the same source backup.
            if (selected.size && selected.size < batch.data.scores.length) {
                const sources = new Map();
                for (const row of selected) {
                    if (row.copyId) continue;
                    if (!sources.has(key(row))) sources.set(key(row),[]);
                    sources.get(key(row)).push(row);
                }
                for (const row of batch.data.scores) {
                    if (!row.copyId && sources.get(key(row))?.some(s=>same(row,s))) scope.add(row.id);
                }
            }
            const onlySelected = entries => Array.isArray(entries) ? entries.filter(e=>scope.has(e?.scoreId)) : entries;
            const filtered = {...data,loops:options.loops ? onlySelected(data.loops) : [],
                handAssignments:options.hands ? onlySelected(data.handAssignments) : []};
            if (!options.history) delete filtered.history;
            const partial = await PracticeTransfer.prepare(filtered,batch.data.scores,identity);
            for (const field of ['loops','handAssignments']) {
                const values = partial[field];
                if (!values.size) continue;
                const storageKey = identity => field==='loops' ? scoreLoopKey(identity) : identity;
                for (const [row,{score,replace}] of routes) {
                    const from = storageKey(await identity(row));
                    if (!values.has(from)) continue;
                    const to = row.copyId===score.copyId ? from : storageKey(await identity(score));
                    if (!to) { practice.skipped++; continue; }
                    if (replace || !practice[field].has(to)) practice[field].set(to,values.get(from));
                    if (replace) practice.replaceKeys.add(to);
                }
            }
            if (Array.isArray(partial.history)) practice.history = (practice.history || []).concat(partial.history);
            practice.skipped += partial.skipped;
        }
        const prepared = {incoming,practice,snapshot,snapshotKey,replacements};
        const merge = ScoreLibrary.planBackupMerge(prepared,choices);
        const summary = 'Scores to add: '+merge.added+' · Already represented: '+merge.skipped+
            ' · Possible duplicates: '+merge.uncertain+' · New folders: '+merge.foldersAdded+
            ' · Reused folders: '+merge.foldersReused+' · PDFs to add: '+merge.pdfsAdded+'. '+PracticeTransfer.merge(practice);
        function review(parent,select,update) {
            for (const {incoming:folder,suggestion} of merge.folderRows) {
                if (suggestion) select(parent,'Folder · '+folder.name,[['reuse','Use existing folder · '+suggestion.name],
                    ['separate','Keep as a separate folder']],choices.folders[folder.id] || 'reuse',value=>{
                    choices.folders[folder.id] = value;
                    choices.scores = Object.create(null);
                    update(choices);
                });
            }
            for (const {incoming:row,candidates,changed} of merge.scoreRows) {
                if (changed) parent.append(document.createTextNode(row.title+' has different music. Add a separate version. '));
                if (candidates.length) select(parent,row.title+' · possible duplicate',
                    [['','Keep separate'],...candidates.map(c=>[c.id,'Use existing entry · '+c.title+' ('+c.id.slice(-8)+')'])],
                    choices.scores[row.id] || '',value=>{choices.scores[row.id]=value;update(choices);});
            }
        }
        return {prepared,choices,summary,review};
    }
    return window.previewTrainerImport(files,{folders:snapshot.folders,current,read,plan,direct,extras:[['hands','Hand assignments']]});
}

async function importScoreLibraryBackupFile(input, direct = false) {
    const files = Array.isArray(input) ? input : [input];
    if (!files[0]) return;
    await runLibraryOperation(async () => {
        ensureScoresDrawerOpen();
        setLibraryStatus('Checking library backups…');
        const preview = await previewLibraryMerge(files, AppState.scoreLibrarySelectedFolderId, direct);
        if (!preview) { setLibraryStatus('Import cancelled. No library changes.'); return; }
        const {prepared,choices} = preview;
        const result = await ScoreLibrary.applyBackupMerge(prepared, choices, preview.openAfterImport);
        setScoreLibraryManageMode(false);
        setFolderLibraryManageMode(false);
        AppState.scoreLibraryView = 'folders';
        await refreshScoresDrawer();
        setLibraryStatus(`Backup merged: ${result.added} scores added, ${result.skipped} already represented. ${result.foldersAdded} new folders, ${result.foldersReused} reused. Matches replaced: ${preview.overlaps?.filter(m=>m.action==='replace').length || 0}. ${result.practice || ''}`);
        if (result.openId) await openLibraryScore({id:result.openId});
    });
    if (document.activeElement === document.body) document.getElementById('scores-library-tools')?.focus();
}


function initScoresDrawerShell() {
    const btnOpenFile = document.getElementById('btn-scores-open-file');
    const btnImportFiles = document.getElementById('btn-scores-import-files');
    const btnSaveCurrent = document.getElementById('btn-scores-save-current');
    const btnExportLibrary = document.getElementById('btn-scores-export-library');
    const btnImportLibrary = document.getElementById('btn-scores-import-library');
    const importInput = document.getElementById('score-import-input');
    const backupInput = document.getElementById('library-backup-input');

    if (btnOpenFile && !btnOpenFile.dataset.boundScoresOpen) {
        btnOpenFile.dataset.boundScoresOpen = 'true';
        btnOpenFile.addEventListener('click', () => {
            if (typeof window.openScoreFilePicker === 'function') {
                window.openScoreFilePicker();
            } else {
                console.error('openScoreFilePicker is not available');
            }
        });
    }

    if (btnImportFiles && importInput && !btnImportFiles.dataset.boundScoresImport) {
        btnImportFiles.dataset.boundScoresImport = 'true';
        btnImportFiles.addEventListener('click', openScoresImportPicker);
    }

    if (importInput && !importInput.dataset.boundScoresImportInput) {
        importInput.dataset.boundScoresImportInput = 'true';
        importInput.addEventListener('change', async () => {
            try {
                await importFilesToLibrary(importInput.files);
            } finally {
                importInput.value = '';
            }
        });
    }

    if (btnSaveCurrent && !btnSaveCurrent.dataset.boundScoresSaveCurrent) {
        btnSaveCurrent.dataset.boundScoresSaveCurrent = 'true';
        btnSaveCurrent.addEventListener('click', saveCurrentScoreToLibrary);
    }

    if (btnExportLibrary && !btnExportLibrary.dataset.boundScoresExportLibrary) {
        btnExportLibrary.dataset.boundScoresExportLibrary = 'true';
        btnExportLibrary.addEventListener('click', exportScoreLibraryBackup);
    }

    if (btnImportLibrary && backupInput && !btnImportLibrary.dataset.boundScoresImportLibrary) {
        btnImportLibrary.dataset.boundScoresImportLibrary = 'true';
        btnImportLibrary.addEventListener('click', () => {
            backupInput.value = '';
            backupInput.click();
        });
    }

    if (backupInput && !backupInput.dataset.boundScoresBackupInput) {
        backupInput.dataset.boundScoresBackupInput = 'true';
        backupInput.addEventListener('change', async () => {
            try {
                await importScoreLibraryBackupFile(Array.from(backupInput.files || []));
            } finally {
                backupInput.value = '';
            }
        });
    }

    const copyButton = document.getElementById('btn-scores-save-copy');
    if (copyButton && !copyButton.dataset.boundSaveCopy) {
        copyButton.dataset.boundSaveCopy = 'true';
        copyButton.addEventListener('click', () => saveCurrentScoreToLibrary({ copy: true }));
    }
    const panel = document.getElementById('scores-panel');
    if (panel && !panel.dataset.busyBound) {
        panel.dataset.busyBound = 'true';
        panel.addEventListener('click', event => {
            if (scoreLibraryBusy) { event.preventDefault(); event.stopImmediatePropagation(); }
        }, true);
        new MutationObserver(syncLibraryBusyControls).observe(panel, { childList: true, subtree: true });
    }
    positionScoresPanel();
    window.addEventListener('resize', positionScoresPanel);
    let splitLayout = window.innerWidth >= 900;
    const handleScoresLayoutResize = () => {
        const split = window.innerWidth >= 900;
        if (split === splitLayout) return;
        splitLayout = split;
        if (panel?.classList.contains('is-open')) refreshScoresDrawer();
    };
    window.addEventListener('resize', handleScoresLayoutResize);
}

initScoresDrawerShell();
positionScoresPanel();

syncToolbarButtonStates();


window.ScoresUI = {
    openScore: openLibraryScore,
    promptForLibraryFolderChoice,
    refreshScoresDrawer,
    importFilesToLibrary,
    saveCurrentScoreToLibrary,
    createLibraryFolder,
    exportScoreLibraryBackup,
    importScoreLibraryBackupFile,
    initScoresDrawerShell,
    closeScoresDrawer,
    updateScoresActionButtonsState
};


