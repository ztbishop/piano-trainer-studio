// Paint only the noteheads VexFlow already drew. Leave engraving and feedback anchors intact.
window.HandPreviewNotes = (() => {
    const sourcesByHead = new Map();

    function bindNote(container, graphical) {
        const note = graphical?.sourceNote;
        if (!note || note.isRest?.() || isPlaybackOnlyNote(note) || note.ParentVoiceEntry?.IsGrace) return;
        // VexFlow sorts chord pitches before drawing, including displaced seconds.
        // Its index identifies the head even when two voices overlap on the page.
        const index = graphical.vfnoteIndex;
        const staveNote = graphical.vfnote?.[0];
        if (!Number.isInteger(index) || index !== graphical.vfnote?.[1] || !staveNote?.note_heads?.[index]) return;
        let heads;
        try {
            heads = graphical.getNoteheadSVGs?.();
        } catch (_) {
            // A hidden staff can have graphical notes without rendered SVG groups.
            return;
        }
        if (heads?.length !== staveNote.note_heads.length) return;
        const head = heads[index];
        if (!head?.classList.contains('vf-notehead') || !container.contains(head)) return;
        if (!sourcesByHead.has(head)) {
            head.setAttribute('data-hand-preview-note', '');
            sourcesByHead.set(head, []);
        }
        sourcesByHead.get(head).push(note);
    }

    // VexFlow may stack two heads for a unison. Only include actual heads
    // under the pointer, never another chord member just because it starts here.
    function notesAt(x, y) {
        const heads = new Set();
        for (const element of document.elementsFromPoint(x, y)) {
            const head = element.closest('[data-hand-preview-note]');
            if (head) heads.add(head);
        }
        return [...heads].flatMap(head => sourcesByHead.get(head));
    }

    function bind() {
        clear();
        const container = document.getElementById('osmd-container');
        if (!container) return;
        for (const bar of osmd?.GraphicSheet?.MeasureList || []) {
            for (const measure of bar || []) {
                for (const staff of measure?.staffEntries || []) {
                    for (const voice of staff?.graphicalVoiceEntries || []) {
                        for (const graphical of voice?.notes || []) bindNote(container, graphical);
                    }
                }
            }
        }
    }

    function reveal(note) {
        for (const [head, notes] of sourcesByHead) {
            if (notes.includes(note)) {
                head.scrollIntoView({block:'center', inline:'center'});
                break;
            }
        }
    }

    function paint(editor, matches, selectedNote) {
        for (const [head, notes] of sourcesByHead) {
            // If a single drawn head represents multiple voices, prefer the
            // highlighted voice and leave conflicting hand colors neutral.
            const selected = matches ? notes.filter(matches) : notes;
            const sources = selected.length ? selected : notes;
            const role = editor.roleForNote(sources[0]);
            if ((role === 'left' || role === 'right') &&
                (sources.length === 1 || sources.every(note => editor.roleForNote(note) === role))) {
                if (head.getAttribute('data-hand-preview-role') !== role) head.setAttribute('data-hand-preview-role', role);
            } else {
                head.removeAttribute('data-hand-preview-role');
            }
            const scope = editor.overrideScope(sources[0]);
            if (scope) head.setAttribute('data-hand-override', scope);
            else head.removeAttribute('data-hand-override');
            head.toggleAttribute('data-hand-selected', notes.includes(selectedNote));
            head.toggleAttribute('data-hand-preview-dim', !selected.length);
        }
    }

    function clear() {
        for (const head of sourcesByHead.keys()) {
            head.removeAttribute('data-hand-preview-note');
            head.removeAttribute('data-hand-selected');
            head.removeAttribute('data-hand-override');
            head.removeAttribute('data-hand-preview-role');
            head.removeAttribute('data-hand-preview-dim');
        }
        sourcesByHead.clear();
    }

    // The playback cursor may be many pages away. Keep a visible source
    // note near the center of the pane in place across a zoom redraw.
    function preservePosition(redraw) {
        const pane = document.getElementById('music-area');
        const area = pane.getBoundingClientRect();
        let note, before, closest = Infinity;
        if (pane.scrollTop || pane.scrollLeft) {
            for (const [head, notes] of sourcesByHead) {
                const rect = head.getBoundingClientRect();
                const x = rect.left - area.left, y = rect.top - area.top;
                if (x < 0 || y < 0 || x > area.width || y > area.height) continue;
                const distance = (x - area.width / 2) ** 2 + (y - area.height / 2) ** 2;
                if (distance >= closest) continue;
                closest = distance;
                note = notes[0];
                before = rect;
            }
        }
        redraw();
        if (!note) return;
        for (const [head, notes] of sourcesByHead) {
            if (!notes.includes(note)) continue;
            const after = head.getBoundingClientRect();
            pane.scrollBy(after.left - before.left, after.top - before.top);
            break;
        }
    }

    return { bind, paint, clear, preservePosition, notesAt, reveal };
})();
