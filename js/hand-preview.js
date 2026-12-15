// Temporary assignment editor. Only Done commits the draft to HandAssignment.
window.HandPreview = (() => {
    const el = id => document.getElementById(id);
    const panel = el('hand-preview');
    const header = el('hand-preview-header');
    const mode = el('hand-preview-mode');
    const fill = el('hand-preview-fill');
    const strip = el('hand-preview-items');
    let editor, pinned, hovered, selectedNote;

    function paint() {
        const key = hovered ?? pinned;
        HandPreviewNotes.paint(editor.roleForNote, key == null ? null : note => editor.keyForNote(note) === key);
    }

    // Zoom and notation reflow replace the SVG. Ordinary edits only change ink.
    function refresh() {
        if (!editor || !strip.childElementCount) return;
        HandPreviewNotes.bind();
        paint();
    }

    function update() {
        fill.hidden = editor.mode !== 'voice' || (!editor.canUndo && !editor.canFill);
        fill.textContent = editor.canUndo ? 'Undo fill' : 'Fill from staff';
        for (const row of strip.children) {
            const label = row.querySelector('button');
            const choice = row.querySelector('select');
            choice.value = editor.choice(row.assignmentKey);
            label.dataset.role = choice.value;
            label.setAttribute('aria-pressed', String(pinned === row.assignmentKey));
        }
        paint();
    }

    function selectNote(note) {
        selectedNote = note;
        hovered = null;
        pinned = note && editor.keyForNote(note);
        update();
        strip.querySelector('[aria-pressed="true"]')?.parentElement.scrollIntoView({
            block:'nearest', inline:'nearest'
        });
    }

    // The wrapper survives score replacement. The OSMD container does not.
    el('canvas-wrapper').addEventListener('click', event => {
        if (!editor) return;
        const notes = HandPreviewNotes.notesAt(event.clientX, event.clientY);
        if (!notes.length) return;
        // A second tap on a shared pitch steps through its distinct assignments,
        // then clears the pin. Never change modes or roles on a note click.
        const choices = new Map();
        for (const note of notes) {
            const key = editor.keyForNote(note);
            if (key != null && !choices.has(key)) choices.set(key, note);
        }
        const candidates = [...choices.values()];
        selectNote(candidates[candidates.indexOf(selectedNote) + 1]);
    });

    function buildItems() {
        strip.replaceChildren();
        const voice = editor.mode === 'voice';
        const names = editor.items.map(item => item.name + ' · ' +
            (voice ? 'Voice ' + item.voice : 'Staff ' + item.local));
        editor.items.forEach((item, index) => {
            const key = voice ? item.key : item.id;
            const row = document.createElement('div');
            row.className = 'hand-preview-item';
            row.assignmentKey = key;
            // MIDI conversion can give several different parts the same name.
            const name = names.indexOf(names[index]) === names.lastIndexOf(names[index])
                ? names[index] : (index + 1) + '. ' + names[index];
            const label = document.createElement('button');
            label.type = 'button';
            label.textContent = name;
            label.title = 'Highlight ' + name;
            label.onpointerenter = event => {
                if (event.pointerType !== 'mouse') return;
                hovered = key;
                paint();
            };
            label.onpointerleave = () => {
                if (hovered !== key) return;
                hovered = null;
                paint();
            };
            label.onclick = () => {
                selectedNote = hovered = null;
                pinned = pinned === key ? null : key;
                update();
            };
            const select = HandAssignment.makeSelect(editor.choice(key), role => {
                editor.assign(key, role);
                update();
            }, voice);
            select.setAttribute('aria-label', name + ' assignment');
            row.append(label, select);
            strip.append(row);
        });
        strip.scrollLeft = 0;
        selectNote(selectedNote);
    }

    function showZoom() {
        const value = Math.round(AppState.zoom * 100);
        el('hand-zoom-value').value = value + '%';
        el('hand-zoom-in').disabled = value >= 150;
        el('hand-zoom-out').disabled = value <= 50;
    }

    function open() {
        if (editor || activeScoreLoads || !hasPlayableScore || !HandAssignment.ready()) return;
        if (AppState.isPlaying || playbackStartPending) pausePlaybackFromToolbar();
        hideToolbarPanels(true);
        document.body.classList.add('previewing-hands');
        panel.hidden = header.hidden = false;
        // Include ignored tracks so that a newly assigned hand can be inspected
        // immediately. Keep both view preferences and live roles untouched.
        editor = HandAssignment.beginPreview();
        window.CompanionPDF?.refreshView();
        InstrumentVisibility.sync();
        mode.value = editor.mode;
        mode.querySelector('[value="voice"]').disabled = !editor.hasVoices;
        showZoom();
        HandPreviewNotes.bind();
        buildItems();
        mode.focus({preventScroll:true});
    }

    function close(save) {
        if (!editor) return;
        const draft = editor;
        editor = selectedNote = null;
        HandPreviewNotes.clear();
        strip.replaceChildren();
        panel.hidden = header.hidden = true;
        document.body.classList.remove('previewing-hands');
        if (save) draft.commit();
        InstrumentVisibility.sync();
        window.CompanionPDF?.refreshView();
        el('btn-practice').focus({preventScroll:true});
    }

    mode.onchange = () => { editor.setMode(mode.value); buildItems(); };
    fill.onclick = () => { editor.toggleFill(); update(); };
    el('assignment-preview').onclick = open;
    el('hand-preview-done').onclick = () => close(true);
    el('hand-preview-cancel').onclick = () => close(false);
    for (const [id, step] of [['hand-zoom-in', 10], ['hand-zoom-out', -10]]) {
        el(id).onclick = () => {
            HandPreviewNotes.preservePosition(() => applyZoom(Math.round(AppState.zoom * 100) + step));
            showZoom();
        };
    }
    document.addEventListener('keydown', event => {
        if (editor && event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            close(false);
        }
    });
    return { get active() { return !!editor; }, refresh, cancel: () => close(false) };
})();
