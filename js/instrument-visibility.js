// Visibility belongs to the engraving. Keep the original parts, staff IDs,
// hand roles and playback iterator intact, even when only one part is shown.
window.InstrumentVisibility = (() => {
    const panel = document.getElementById('visible-instruments');
    const modes = panel.querySelectorAll('input[name="view-mode"]');
    const custom = document.getElementById('custom-track-selection');
    const choices = document.getElementById('instrument-choices');
    let currentSheet, storageKey, mode, indices, items = [];

    // Only an explicit edit changes the saved mode or Custom list.
    // The active instruments may change when switching hands mid-practice.
    function sync({loading = false, edited = false} = {}) {
        if (!items.length || currentSheet !== osmd.Sheet || !HandAssignment.ready()) return;
        const practiced = HandAssignment.practicedInstruments();
        if (mode === 'custom' && !indices.length) {
            indices = items.flatMap(({part}, i) => !practiced.size || practiced.has(part) ? [i] : []);
        }
        // Keep the score readable when both practice hands are switched off.
        const showAll = window.HandPreview?.active || mode === 'all-tracks' || (mode === 'practice-only' && !practiced.size);
        const visible = items.map(({part}, i) =>
            showAll || practiced.has(part) || (mode === 'custom' && indices.includes(i)));
        const changed = items.some(({part}, i) => part.Visible !== visible[i]);
        if (changed) {
            items.forEach(({part}, i) => { part.Visible = visible[i]; });
            const redraw = loading ? renderScoreAndRefreshGeometry : reflowNotation;
            try {
                redraw();
            } catch (error) {
                mode = 'all-tracks';
                items.forEach(({part}) => { part.Visible = true; });
                redraw();
                showScoreFileHint('Could not display this selection. Showing all instruments.');
                console.warn('Instrument view failed', error);
            }
        }
        for (const radio of modes) {
            radio.checked = radio.value === mode;
            if (radio.checked) document.getElementById('track-view-summary').textContent = radio.labels[0].textContent.trim();
        }
        custom.hidden = mode !== 'custom';
        const onlyOne = items.filter(({part}) => part.Visible).length === 1;
        for (const {part, input, status} of items) {
            const locked = practiced.has(part);
            input.checked = part.Visible;
            input.disabled = locked || (onlyOne && input.checked);
            status.textContent = locked ? ' (practice)' : '';
        }
        if (edited && storageKey) appLocalStorage.setItem(storageKey, JSON.stringify({mode, indices}));
    }

    for (const radio of modes) radio.addEventListener('change', () => {
        if (!radio.checked) return;
        mode = radio.value;
        sync({edited:true});
        if (!custom.hidden) panel.scrollIntoView({block:'nearest'});
    });

    choices.addEventListener('change', ({target}) => {
        if (mode !== 'custom' || target.disabled) return;
        // A track forced on by practice isn't necessarily in the Custom list.
        const index = Number(target.value);
        if (target.checked) indices.push(index);
        else indices = indices.filter(i => i !== index);
        sync({edited:true});
    });

    function bind(renderer) {
        currentSheet = renderer.Sheet;
        choices.replaceChildren();
        items = [];
        const parts = currentSheet.Instruments;
        panel.open = false;
        panel.hidden = parts.length < 2;
        if (panel.hidden) return;
        preparePedals(renderer);
        // Hand assignment already identified the original score, including
        // transpositions and raw imports. Restore only once roles are known.
        const identity = HandAssignment.scoreIdentity();
        storageKey = identity && 'pt_visibleInstruments_v1_' + identity.slice(-32);
        let saved;
        try { saved = storageKey && JSON.parse(appLocalStorage.getItem(storageKey)); }
        catch { /* Ignore a malformed preference. */ }
        const restore = validInstrumentView(saved) && saved.indices.every(i => i < parts.length);
        // The previous checkbox-only picker saved just the visible indices.
        mode = restore ? saved.mode ?? 'custom' : 'practice-only';
        indices = restore ? saved.indices : [];
        parts.forEach((part, i) => {
            const name = part.Name?.trim() || 'Instrument ' + (i + 1);
            const label = document.createElement('label');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.value = String(i);
            input.setAttribute('aria-describedby', 'instrument-visibility-hint');
            const text = document.createElement('span');
            const status = document.createElement('span');
            text.append((i + 1) + '. ' + name, status);
            label.append(input, text);
            choices.append(label);
            items.push({part, input, status});
        });
        sync({loading:true});
    }

    // For a pedal continuing on another system OSMD indexes visible lines
    // by the original staff number. Provide that lookup just to this sheet's
    // pedal pass. Leave the real systems and their engraved lines intact.
    function preparePedals(renderer) {
        const calculator = renderer.GraphicSheet?.GetCalculator;
        const calculate = calculator?.calculatePedals;
        if (!calculate) return;
        const staves = renderer.Sheet.Staves;
        calculator.calculatePedals = function (...args) {
            if (staves.every(staff => staff.isVisible())) return calculate.apply(this, args);
            const view = Object.create(this);
            view.musicSystems = this.musicSystems.map(system => {
                const lines = new Map(system.StaffLines.map(line => [line.ParentStaff, line]));
                return { StaffLines: staves.map(staff => lines.get(staff)) };
            });
            return calculate.apply(view, args);
        };
    }

    // With consecutive hidden-only entries OSMD otherwise jumps to the end
    // of the bar and back. Let it draw the previous visible entry (or the
    // first one in this bar) without moving the iterator used for practice.
    const wrapped = new WeakSet();
    function prepareCursor(renderer) {
        const cursor = renderer.cursor;
        if (!cursor || wrapped.has(cursor) || !renderer.Sheet.Instruments.some(i => !i.Visible)) return;
        wrapped.add(cursor);
        const update = cursor.update;
        cursor.update = function (...args) {
            const it = this.Iterator;
            if (!it || it.EndReached || it.FrontReached || !renderer.Sheet.Instruments.some(i => !i.Visible) ||
                it.CurrentVisibleVoiceEntries().length) return update.apply(this, args);
            const measure = it.CurrentMeasure;
            const columns = measure.VerticalSourceStaffEntryContainers;
            const time = it.currentTimeStamp.RealValue - measure.AbsoluteTimestamp.RealValue;
            const start = columns.findLastIndex(c => c.Timestamp.RealValue <= time + 1e-7);
            const visual = Object.create(it);
            for (let offset = 0; offset < columns.length; offset++) {
                const index = offset <= start ? start - offset : offset;
                visual.currentVoiceEntries = columns[index].StaffEntries.flatMap(staff => staff?.VoiceEntries || []);
                if (!visual.CurrentVisibleVoiceEntries().length) continue;
                this.iterator = visual;
                try { return update.apply(this, args); }
                finally { this.iterator = it; }
            }
            return update.apply(this, args);
        };
    }

    return {bind, sync, prepareCursor, preparePedals};
})();
