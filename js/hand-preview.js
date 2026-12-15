// Temporary assignment editor. Only Done commits the draft to HandAssignment.
window.HandPreview = (() => {
    const el = id => document.getElementById(id);
    const panel = el('hand-preview');
    const header = el('hand-preview-header');
    const mode = el('hand-preview-mode');
    const fill = el('hand-preview-fill');
    const reset = el('hand-preview-reset');
    const strip = el('hand-preview-items');
    const scope = el('hand-preview-scope');
    const clear = el('hand-preview-clear');
    const review = el('hand-overrides');
    const reviewButton = el('hand-overrides-open');
    const reviewList = el('hand-overrides-list');
    const savedHint = 'Changes saved for this score.';
    const resetHint = 'Hands reset for this score.';
    const temporaryHint = 'Hand assignments applied for this session only.';
    let editor, pinned, hovered, selectedNote, location, localKey;

    function paint() {
        const key = hovered ?? pinned;
        const matches = localKey && hovered == null
            ? note => editor.locationOf(note)?.[scope.value + 'Key'] === localKey
            : key == null ? null : note => editor.keyForNote(note) === key;
        HandPreviewNotes.paint(editor, matches, selectedNote);
    }

    // Zoom and notation reflow replace the SVG. Ordinary edits only change ink.
    function refresh() {
        if (!editor || !strip.childElementCount) return;
        HandPreviewNotes.bind();
        paint();
    }

    function pitchName(note) {
        const pitch = note.TransposedPitch ?? note.Pitch;
        if (!pitch) return getSamplerNoteName(note.halfTone + 12);
        const { Pitch } = opensheetmusicdisplay;
        const alter = pitch.AccidentalHalfTones;
        const accidental = Number.isInteger(alter) ? (alter < 0 ? '♭' : '♯').repeat(Math.abs(alter)) : '';
        return Pitch.getNoteEnumString(pitch.FundamentalNote) + accidental + (pitch.Octave + Pitch.OctaveXmlDifference);
    }

    function updateScope() {
        el('hand-preview-context').hidden = !location;
        localKey = location && scope.value !== 'entire' ? location[scope.value + 'Key'] : null;
        if (!location) return;
        scope.options[0].textContent = editor.mode === 'voice' ? 'Entire voice' : 'Entire staff';
        const { bar, voice, note } = location;
        el('hand-preview-location').textContent = 'M. ' + (bar + 1) + ' · V' + voice.voice + ' · ' + pitchName(note);
        const kind = localKey ? scope.value : editor.overrideScope(note);
        const key = kind && location[kind + 'Key'];
        clear.hidden = !key || !editor.overrideHand(key);
        clear.textContent = kind === 'measure' ? 'Clear measure' : 'Clear note';
        clear.onclick = () => { editor.setOverride(key, ''); update(); };
    }

    function update() {
        updateScope();
        const count = editor.overrideCount;
        reviewButton.hidden = !count;
        reviewButton.textContent = 'Overrides (' + count + ')';
        if (review.matches(':popover-open')) renderReview();
        fill.hidden = editor.mode !== 'voice' || (!editor.canUndo && !editor.canFill);
        fill.disabled = !!localKey;
        fill.textContent = editor.canUndo ? 'Undo fill' : 'Fill from staff';
        const resetting = editor.resetPending;
        reset.textContent = resetting ? 'Undo reset' : 'Reset hands';
        reset.title = resetting ? 'Restore your choices from before the reset'
            : 'Restore default staves and clear voice assignments and overrides when you choose Done';
        for (const row of strip.children) {
            const label = row.querySelector('button');
            const choice = row.querySelector('select');
            const local = !!localKey && pinned === row.assignmentKey;
            if (local !== choice.hasAttribute('data-local')) {
                choice.toggleAttribute('data-local', local);
                if (local) choice.replaceChildren(new Option('No override', ''), new Option('Left hand', 'left'), new Option('Right hand', 'right'));
                else choice.replaceChildren(...row.wholeOptions);
            }
            choice.disabled = !!localKey && !local;
            choice.value = local ? editor.overrideHand(localKey) || '' : editor.choice(row.assignmentKey);
            choice.setAttribute('aria-label', label.textContent + (local ? ' · ' + scope.selectedOptions[0].textContent : '') + ' assignment');
            label.dataset.role = choice.value;
            label.setAttribute('aria-pressed', String(pinned === row.assignmentKey));
        }
        paint();
    }

    function showPinnedAssignment() {
        strip.querySelector('[aria-pressed="true"]')?.parentElement.scrollIntoView({
            block:'nearest', inline:'nearest'
        });
    }
    new ResizeObserver(showPinnedAssignment).observe(strip);

    function selectNote(note, range = 'entire') {
        selectedNote = note;
        hovered = null;
        location = note && editor.locationOf(note);
        scope.value = location ? range : 'entire';
        pinned = note && editor.keyForNote(scope.value === 'entire' ? note : location.note);
        update();
        showPinnedAssignment();
    }

    scope.onchange = () => selectNote(selectedNote, scope.value);

    function renderReview() {
        const items = editor.overrides.sort((a, b) => a.at.bar - b.at.bar || a.at.index - b.at.index);
        if (!items.length) { review.hidePopover(); return; }
        reviewList.replaceChildren();
        for (const { key, hand, at, scope } of items) {
            const row = document.createElement('div');
            const jump = document.createElement('button');
            const remove = document.createElement('button');
            jump.type = remove.type = 'button';
            const target = scope === 'measure' ? 'Whole measure' : pitchName(at.note) + ' · Note ' + (at.index + 1);
            jump.textContent = 'M. ' + (at.bar + 1) + ' · ' + at.voice.name + ' · Voice ' + at.voice.voice;
            const detail = document.createElement('span');
            detail.textContent = target + ' → ' + (hand === 'left' ? 'Left hand' : 'Right hand');
            jump.append(detail);
            jump.onclick = () => {
                review.hidePopover();
                selectNote(at.note, scope);
                HandPreviewNotes.reveal(at.note);
            };
            remove.textContent = 'Clear';
            remove.setAttribute('aria-label', 'Clear ' + jump.textContent);
            remove.onclick = () => { editor.setOverride(key, ''); update(); };
            row.append(jump, remove);
            reviewList.append(row);
        }
    }
    review.addEventListener('beforetoggle', event => {
        if (event.newState === 'open') renderReview();
    });
    el('hand-overrides-all').onclick = () => {
        if (!window.confirm('Clear all note and measure overrides for this score?')) return;
        editor.clearOverrides();
        update();
    };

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
        // On phones the scope controls take another line below the score.
        if (selectedNote) el('osmd-container').querySelector('[data-hand-selected]')?.scrollIntoView({block:'nearest', inline:'nearest'});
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
                selectedNote = location = hovered = null;
                scope.value = 'entire';
                pinned = pinned === key ? null : key;
                update();
            };
            const select = HandAssignment.makeSelect(editor.choice(key), role => {
                if (localKey) editor.setOverride(localKey, role);
                else editor.assign(key, role);
                update();
            }, voice);
            row.wholeOptions = [...select.options];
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
        if ([savedHint, resetHint, temporaryHint].includes(el('score-file-hint').textContent)) showScoreFileHint('');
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
        editor = selectedNote = location = null;
        for (const popup of [review, el('hand-preview-help')]) {
            if (popup.matches(':popover-open')) popup.hidePopover();
        }
        reviewList.replaceChildren();
        HandPreviewNotes.clear();
        strip.replaceChildren();
        panel.hidden = header.hidden = true;
        document.body.classList.remove('previewing-hands');
        const saved = save ? draft.commit() : null;
        InstrumentVisibility.sync();
        window.CompanionPDF?.refreshView();
        el('btn-practice').focus({preventScroll:true});
        if (saved) showScoreFileHint(draft.resetPending ? resetHint : savedHint, 2500);
        else if (saved === false) showScoreFileHint(temporaryHint);
    }

    mode.onchange = () => { editor.setMode(mode.value); buildItems(); };
    fill.onclick = () => { editor.toggleFill(); update(); };
    reset.onclick = () => {
        editor.toggleReset();
        selectedNote = null;
        mode.value = editor.mode;
        buildItems();
    };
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
        if (editor && event.key === 'Escape' && !event.defaultPrevented && !header.querySelector(':popover-open')) {
            event.preventDefault();
            close(false);
        }
    });
    return { get active() { return !!editor; }, refresh, cancel: () => close(false) };
})();
