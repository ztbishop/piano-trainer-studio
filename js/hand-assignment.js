/* Score-local performance roles. Display staff remains owned by OSMD. */
window.HandAssignment = (() => {
    const roles = ['left', 'right', 'accompaniment', 'ignore'];
    const roleLabels = ['Left hand', 'Right hand', 'Accompaniment', 'Ignore'];
    let state = null;
    let storageKey = null;
    let musicKey = null;
    function copyIdentity(base, copyId) {
        return base && copyId ? 'pt_handAssignment_v1_' + scoreContentFingerprint(base + ':' + copyId, 'library-copy-v1') : base;
    }
    function bindCopy(copyId) {
        storageKey = copyIdentity(musicKey, copyId);
    }
    let staffInfo = [];
    let voices = [];
    let voicesBeforeFill = null;
    let defaults = {};
    let noteVoices = new WeakMap();
    const tabPairs = new Map();
    const handParts = new Map();
    // Even a single attack can make an otherwise ignored instrument active.
    const partAttacks = new Set();
    let locations = new WeakMap();
    const targets = new Map();
    let storageWarning = '';
    const el = id => document.getElementById(id);
    const validRole = role => roles.includes(role);
    const voiceKey = (part, voice) => JSON.stringify([part, voice]);

    async function assignmentStorageKey(xml, rawSource) {
        // Keep all existing canonical-XML keys byte-for-byte compatible.
        if (typeof xml === 'string' && xml.trim()) return 'pt_handAssignment_v1_' + scoreContentFingerprint(xml);
        let source = rawSource;
        if (typeof Blob !== 'undefined' && source instanceof Blob) source = await source.arrayBuffer();
        if (typeof source === 'string' && source.trim()) return 'pt_handAssignment_v1_' + scoreContentFingerprint(source, 'raw-text-v1\0');
        const bytes = source instanceof ArrayBuffer ? new Uint8Array(source)
            : ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : null;
        if (bytes?.length) return 'pt_handAssignment_v1_' + scoreContentFingerprint(bytes, 'raw-bytes-v1\0');
        return null;
    }

    function validScoreXml(xml, doc) {
        return typeof xml === 'string' && !!xml.trim() && !doc.querySelector('parsererror')
            && ['score-partwise', 'score-timewise'].includes(doc.documentElement?.localName);
    }

    // Some guitar exporters give TAB a regular G clef but mark the tuned
    // staff as alternate. Never infer a pair from names or unisons alone.
    function tabPartner(part, ids) {
        const attrs = part.querySelector('measure > attributes');
        if (!attrs || ids.length !== 2) return null;
        const tab = ids.map((_, i) => {
            const number = `[number="${i + 1}"]`;
            const details = attrs.querySelector('staff-details' + number);
            return attrs.querySelector('clef' + number + ' > sign')?.textContent.trim() === 'TAB' ||
                (details?.querySelector('staff-type')?.textContent.trim() === 'alternate' &&
                !!details.querySelector('staff-tuning'));
        });
        if (tab[0] === tab[1]) return null;
        return tab[0] ? ids : [ids[1], ids[0]];
    }

    // Call only on playable groups for one iterator stop, after filtering
    // by practice role, visibility, cues and ties. A lone copy still counts.
    function mergeTabCopies(groups, combine) {
        if (!state || !tabPairs.size || groups.size < 2) return;
        const targets = [...groups.values()];
        for (const [key, copy] of groups) {
            const staff = tabPairs.get(copy.staffId);
            if (!staff) continue;
            const same = targets.filter(n => n.midi === copy.midi &&
                (n.staffId === staff || n.staffId === copy.staffId));
            const original = same.find(n => n.staffId === staff);
            if (same.length !== 2 || !original) continue; // Ambiguous voice roles stay separate.
            combine?.(original, copy);
            groups.delete(key);
        }
    }

    // One physical attack can belong to both hands in a single part.
    // Keep separate instruments, same-hand staves and ambiguous TAB copies independent.
    function mergePracticeUnisons(groups, combine, combineTab = combine) {
        if (!state || groups.size < 2) return;
        mergeTabCopies(groups, combineTab);
        if (!AppState.practice.left || !AppState.practice.right || groups.size < 2) return;
        const byPitch = new Map();
        for (const [key, note] of groups) {
            const part = handParts.get(note.staffId);
            if (!part) continue;
            const id = part + '|' + note.midi;
            if (!byPitch.has(id)) byPitch.set(id, []);
            byPitch.get(id).push({ key, note });
        }
        for (const matches of byPitch.values()) {
            const first = matches[0].note;
            if (!matches.some(item => item.note.handRole !== first.handRole)) continue;
            for (const { key, note } of matches.slice(1)) {
                combine?.(first, note);
                groups.delete(key);
            }
        }
    }

    // Derive transfer identities without touching the loaded sheet or its assignments.
    async function sourceIdentity(score) {
        const xml = await getCanonicalMusicXmlForTranspose(score.rawData, score);
        const doc = xml && new DOMParser().parseFromString(xml, 'application/xml');
        return copyIdentity(await assignmentStorageKey(validScoreXml(xml, doc) ? xml : null, score.rawData), score.copyId);
    }

    function defaultAssignment() {
        return { mode: 'staff', staff: { ...defaults }, voice: {}, playAccompaniment: true };
    }

    async function initialize(xml, rawSource = null, copyId = null) {
        state = null;
        musicKey = storageKey = null;
        storageWarning = '';
        staffInfo = [];
        voices = [];
        voicesBeforeFill = null;
        noteVoices = new WeakMap();
        tabPairs.clear();
        handParts.clear();
        partAttacks.clear();
        locations = new WeakMap();
        targets.clear();
        const doc = new DOMParser().parseFromString(xml || '', 'application/xml');
        const hasXml = validScoreXml(xml, doc);
        const parts = Array.from(doc.querySelectorAll('score-partwise > part'));
        const instruments = osmd.Sheet.Instruments || [];
        const partMetadata = [];
        let globalStaff = 1;
        instruments.forEach((instrument, index) => {
            const part = parts[index];
            const partId = part?.getAttribute('id') || `part-${index + 1}`;
            const declaration = Array.from(doc.querySelectorAll('score-part')).find(p => p.getAttribute('id') === partId);
            const name = declaration?.querySelector('part-name')?.textContent?.trim() || `Part ${index + 1}`;
            const program = Number(declaration?.querySelector('midi-program')?.textContent || 0);
            const staves = instrument.Staves || [];
            const ids = staves.map((staff, localIndex) => {
                const id = globalStaff++;
                staffInfo.push({ id, name, partId, local: localIndex + 1 });
                return id;
            });
            const pair = part && part.getAttribute('id') === instrument.IdString && tabPartner(part, ids);
            if (pair) tabPairs.set(...pair);
            else for (const id of ids) handParts.set(id, partId);
            const stats = new Map();
            part?.querySelectorAll('measure > note').forEach(note => {
                if (!note.querySelector('pitch')) return;
                const voice = note.querySelector('voice')?.textContent?.trim();
                if (!voice) return;
                const localStaff = Number(note.querySelector('staff')?.textContent || 1);
                const staffId = ids[localStaff - 1];
                if (!staffId) return;
                if (!stats.has(voice)) stats.set(voice, {
                    key: voiceKey(partId, voice), partId, voice, name, counts: {}, total: 0, visibleCounts: {}
                });
                const item = stats.get(voice);
                item.counts[staffId] = (item.counts[staffId] || 0) + 1;
                item.total++;
                // Keep the existing Staff prompt's counts. For a manual fill, count
                // written pitches once, without hidden notes or optional decorations.
                if (note.getAttribute('print-object') === 'no' || note.querySelector('cue, grace, type[size="cue"]') ||
                    note.querySelector('notehead')?.textContent.trim() === 'none') return;
                item.visibleCounts[staffId] = (item.visibleCounts[staffId] || 0) + 1;
            });
            partMetadata.push({ partId, ids, stats, piano: /piano|grand|klavier/i.test(name) || (program >= 1 && program <= 8) });
        });
        defaults = Object.fromEntries(staffInfo.map(s => [s.id, 'ignore']));
        const pianoParts = partMetadata.filter(p => p.piano && p.ids.length === 2);
        const selected = staffInfo.length > 2 && pianoParts.length === 1 ? pianoParts[0].ids : staffInfo.map(s => s.id).slice(0, 2);
        if (selected[0]) defaults[selected[0]] = 'right';
        if (selected[1]) defaults[selected[1]] = 'left';

        // Match exposed OSMD voice IDs within their instrument, never globally.
        osmd.cursor.reset();
        const iterator = osmd.cursor.Iterator;
        while (!iterator.EndReached) {
            (iterator.CurrentVoiceEntries || []).forEach(entry => (entry.Notes || []).forEach(note => {
                const staffId = getResolvedStaffAssignmentIdFromNote(note);
                const info = staffInfo.find(s => s.id === staffId);
                const part = partMetadata.find(p => p.partId === info?.partId);
                const id = String(note.ParentVoiceEntry?.ParentVoice?.VoiceId ?? '');
                const matches = part ? [...part.stats.values()].filter(v => v.voice === id || (/^\d+$/.test(v.voice) && String(Number(v.voice)) === id)) : [];
                if (matches.length === 1) {
                    noteVoices.set(note, matches[0].key);
                    matches[0].available = true;
                }
                if (instruments.length > 1 && isRenderableAttackNote(note)) {
                    partAttacks.add(note);
                }
            }));
            iterator.moveToNext();
        }
        osmd.cursor.reset();
        voices = partMetadata.flatMap(p => [...p.stats.values()]).filter(v => v.available);
        indexAttacks(parts);
        state = defaultAssignment();
        try {
            musicKey = await assignmentStorageKey(hasXml ? xml : null, rawSource);
            bindCopy(copyId);
            if (!hasXml) storageWarning = storageKey
                ? 'XML metadata unavailable. Staff assignments use this exact source file; voice mapping is unavailable.'
                : 'Score identity unavailable. Assignments apply only until another score is loaded.';
            // Never read the old shared empty-XML key or guess its owner.
            const saved = storageKey ? JSON.parse(appLocalStorage.getItem(storageKey) || 'null') : null;
            if (saved) {
                state.mode = saved.mode === 'voice' && voices.length ? 'voice' : 'staff';
                for (const s of staffInfo) if (validRole(saved.staff?.[s.id])) state.staff[s.id] = saved.staff[s.id];
                for (const v of voices) if (validRole(saved.voice?.[v.key])) state.voice[v.key] = saved.voice[v.key];
                for (const [key, hand] of Object.entries(saved.overrides || {})) {
                    if (targets.has(key) && (hand === 'left' || hand === 'right')) {
                        (state.overrides ??= {})[key] = hand;
                    }
                }
                state.playAccompaniment = saved.playAccompaniment !== false;
            }
        } catch (error) {
            storageWarning = 'Assignments work for this load; source identity or saved settings could not be read.';
        }
        syncLegacyHands();
        render();
    }

    function practicedInstruments() {
        const active = new Set();
        for (const note of partAttacks) {
            if (AppState.practice[roleForNote(note)]) {
                active.add(osmd.Sheet.Staves[getResolvedStaffAssignmentIdFromNote(note) - 1]?.ParentInstrument);
            }
        }
        return active;
    }

    function* writtenAttacks(measure) {
        for (const column of measure.VerticalSourceStaffEntryContainers || []) {
            for (const staff of column.StaffEntries) {
                for (const entry of staff?.VoiceEntries || []) {
                    for (const note of entry.Notes) {
                        if (!locations.has(note) && isRenderableAttackNote(note)) yield note;
                    }
                }
            }
        }
    }

    // 1.9.7 kept split chords in XML order. 3 gives each staff its own
    // entry, so staff traversal can silently move a saved note override.
    // Reorder only a temporary list of attacks, never the score or iterator.
    function writtenVoiceOrder(notes, voice, bar, parts) {
        const column = note => note.ParentStaffEntry?.VerticalContainerParent;
        const sameColumn = i => i > 0 && column(notes[i]) && column(notes[i]) === column(notes[i - 1]);
        if (!notes.some((note, i) => sameColumn(i) && note.ParentStaff !== notes[i - 1].ParentStaff)) return notes;
        const matches = parts.filter(part => part.getAttribute('id') === voice.partId);
        if (matches.length !== 1 || matches[0].children.length !== osmd.Sheet.SourceMeasures.length) return notes;
        const measure = matches[0].children[bar];
        if (measure.localName !== 'measure') return notes;
        const written = Array.from(measure.querySelectorAll(':scope > note')).filter(n =>
            n.querySelector('voice')?.textContent.trim() === voice.voice && n.querySelector('pitch') &&
            n.getAttribute('print-object') !== 'no' && n.querySelector('notehead')?.textContent.trim() !== 'none' &&
            !n.querySelector('cue, grace, type[size="cue"], tie[type="stop"], tied[type="stop"]'));
        if (written.length !== notes.length) return notes;
        // Match whole chord boundaries and staff sequences before accepting
        // the order. Staff IDs stay stable when the score is transposed.
        const localStaff = note => staffInfo[getResolvedStaffAssignmentIdFromNote(note) - 1]?.local;
        const ordered = [];
        for (let start = 0; start < notes.length;) {
            let end = start + 1;
            while (end < notes.length && sameColumn(end)) end++;
            const chord = notes.slice(start, end);
            for (let i = start; i < end; i++) {
                if (!!written[i].querySelector('chord') !== (i > start)) return notes;
                const id = Number(written[i].querySelector('staff')?.textContent || 1);
                const index = chord.findIndex(note => localStaff(note) === id);
                if (index < 0) return notes;
                ordered.push(chord.splice(index, 1)[0]);
            }
            start = end;
        }
        return ordered;
    }

    // A written measure and the attack order within a part's voice stay the
    // same across repeats, transposition, and reordered graphical noteheads.
    function indexAttacks(parts) {
        if (!voices.length) return;
        const byVoice = new Map(voices.map(v => [v.key, v]));
        for (const [bar, measure] of (osmd.Sheet.SourceMeasures || []).entries()) {
            const groups = new Map();
            for (const note of writtenAttacks(measure)) {
                const voice = byVoice.get(noteVoices.get(note));
                if (!voice) continue;
                if (!groups.has(voice)) groups.set(voice, new Set());
                groups.get(voice).add(note);
            }
            for (const [voice, group] of groups) {
                const notes = writtenVoiceOrder([...group], voice, bar, parts);
                const measureKey = JSON.stringify([voice.partId, voice.voice, bar]);
                notes.forEach((note, index) => {
                    const noteKey = JSON.stringify([voice.partId, voice.voice, bar, index]);
                    const at = {note, voice, bar, index, measureKey, noteKey};
                    locations.set(note, at);
                    targets.set(noteKey, at);
                    if (!index) targets.set(measureKey, at);
                });
            }
        }
    }

    // A continuation has no attack of its own, even across measures or voices.
    function locationOf(note) {
        return locations.get(note) || locations.get(ScoreTies.get(note)?.StartNote);
    }
    function overrideScope(note, assignment) {
        if (!assignment.overrides) return;
        const at = locationOf(note);
        if (!at) return;
        if (assignment.overrides[at.noteKey]) return 'note';
        if (assignment.overrides[at.measureKey]) return 'measure';
    }

    function suggestion(v) {
        const ranked = Object.entries(v.counts).sort((a, b) => b[1] - a[1]);
        const [staff, count] = ranked[0] || [];
        // Conservative suggestion only; never silently switches assignment mode.
        return count >= 8 && count / v.total >= 0.9 ? state.staff[staff] : null;
    }
    function hasCrossingSuggestion() {
        return state?.mode === 'staff' && voices.some(voice => {
            const staves = Object.keys(voice.counts);
            if (staves.length < 2) return false;
            const hand = suggestion(voice);
            return (hand === 'left' || hand === 'right') && staves.some(id => state.staff[id] !== hand);
        });
    }
    function useSuggestedVoices() {
        if (!hasCrossingSuggestion()) return;
        for (const voice of voices) {
            if (state.voice[voice.key]) continue;
            const role = suggestion(voice);
            if (validRole(role)) state.voice[voice.key] = role;
        }
        state.mode = 'voice';
        // Undo only the additional fill, keeping the suggestions and prior choices.
        const beforeFill = fillFromStaff();
        saveAndRefresh(beforeFill);
        // The suggestion disappears. Leave the player at the resulting choices.
        const mode = el('assignment-mode');
        const assignment = mode.closest('details');
        assignment.open = true;
        mode.focus({ preventScroll: true });
        assignment.scrollIntoView({ block: 'nearest' });
    }
    function fillHand({ key, visibleCounts }, assignment) {
        if (assignment.voice[key]) return null;
        const total = Object.values(visibleCounts).reduce((sum, count) => sum + count, 0);
        const staff = Object.keys(visibleCounts).find(id => visibleCounts[id] > total / 2);
        const role = assignment.staff[staff];
        return role === 'left' || role === 'right' ? role : null;
    }
    function fillFromStaff(assignment = state) {
        const changes = {};
        for (const voice of voices) {
            const hand = fillHand(voice, assignment);
            if (hand) changes[voice.key] = hand;
        }
        if (!Object.keys(changes).length) return null;
        const previous = assignment.voice;
        assignment.voice = { ...previous, ...changes };
        return previous;
    }
    function toggleVoiceFill() {
        if (state?.mode !== 'voice') return;
        if (voicesBeforeFill) {
            state.voice = voicesBeforeFill;
            saveAndRefresh();
            return;
        }
        const beforeFill = fillFromStaff();
        if (beforeFill) saveAndRefresh(beforeFill);
    }
    function roleForStaff(id) { return state ? (state.staff[id] || 'ignore') : null; }
    function resolveRole(note, assignment) {
        if (assignment.overrides) {
            const at = locationOf(note);
            const hand = at && (assignment.overrides[at.noteKey] || assignment.overrides[at.measureKey]);
            if (hand) return hand;
        }
        const key = noteVoices.get(note);
        if (assignment.mode === 'voice' && key && validRole(assignment.voice[key])) return assignment.voice[key];
        return assignment.staff[getResolvedStaffAssignmentIdFromNote(note)] || 'ignore';
    }
    function roleForNote(note) { return state && resolveRole(note, state); }
    function hasAccompaniment() {
        return !!state && (Object.values(state.staff).includes('accompaniment') ||
            (state.mode === 'voice' && Object.values(state.voice).includes('accompaniment')));
    }

    // Keep edits local to the preview. Grading, output and backups only see
    // the committed roles, including while a different mode is being tried.
    function beginPreview() {
        if (!state) return null;
        const original = state;
        let draft = { ...state, staff: { ...state.staff }, voice: { ...state.voice } };
        if (state.overrides) draft.overrides = { ...state.overrides };
        let undo = voicesBeforeFill && { ...voicesBeforeFill };
        let beforeReset = null;
        // If the player customizes the defaults again, save the new choices normally.
        const resetPending = () => !!beforeReset && JSON.stringify(draft) === JSON.stringify(defaultAssignment());
        return {
            get mode() { return draft.mode; },
            hasVoices: voices.length > 0,
            get items() { return draft.mode === 'voice' ? voices : staffInfo; },
            roleForNote: note => resolveRole(note, draft),
            locationOf,
            overrideScope: note => overrideScope(note, draft),
            get overrideCount() { return Object.keys(draft.overrides || {}).length; },
            get overrides() {
                return Object.entries(draft.overrides || {}).map(([key, hand]) => {
                    const at = targets.get(key);
                    return {key, hand, at, scope: key === at.noteKey ? 'note' : 'measure'};
                });
            },
            overrideHand: key => draft.overrides?.[key],
            setOverride(key, hand) {
                if (!targets.has(key)) return;
                if (hand === 'left' || hand === 'right') (draft.overrides ??= {})[key] = hand;
                else if (draft.overrides) {
                    delete draft.overrides[key];
                    if (!Object.keys(draft.overrides).length) delete draft.overrides;
                }
            },
            clearOverrides() { delete draft.overrides; },
            get resetPending() { return resetPending(); },
            toggleReset() {
                if (resetPending()) {
                    ({draft, undo} = beforeReset);
                    beforeReset = null;
                } else {
                    beforeReset = {draft, undo};
                    draft = defaultAssignment();
                    undo = null;
                }
            },
            keyForNote: note => draft.mode === 'voice' ? noteVoices.get(note)
                : getResolvedStaffAssignmentIdFromNote(note),
            setMode(mode) { draft.mode = mode; },
            choice: key => draft[draft.mode][key] || '',
            assign(key, role) {
                if (validRole(role)) draft[draft.mode][key] = role;
                else if (draft.mode === 'voice') delete draft.voice[key];
                undo = null;
            },
            get canFill() { return voices.some(v => fillHand(v, draft)); },
            get canUndo() { return !!undo; },
            toggleFill() {
                if (undo) {
                    draft.voice = undo;
                    undo = null;
                } else undo = fillFromStaff(draft);
            },
            commit() {
                if (state !== original) return null;
                // Even a record matching the defaults prevents a library merge
                // from restoring this score's assignments until it is removed.
                const reset = resetPending();
                if (!reset && JSON.stringify(draft) === JSON.stringify(original)) return null;
                state = draft;
                return saveAndRefresh(undo, reset);
            }
        };
    }
    function syncLegacyHands() {
        if (!state) return;
        for (const role of ['left', 'right']) {
            AppState.hands[role] = staffInfo.find(s => state.staff[s.id] === role)?.id ?? null;
            if (el(role === 'left' ? 'assign-lh' : 'assign-rh')) el(role === 'left' ? 'assign-lh' : 'assign-rh').value = AppState.hands[role] ?? '';
        }
    }
    function saveAndRefresh(previousVoices = null, removeSaved = false) {
        // Undo covers just the last fill. Later assignment edits take precedence.
        voicesBeforeFill = previousVoices;
        let saved = false;
        try {
            if (storageKey) saved = removeSaved
                ? appLocalStorage.removeItem(storageKey)
                : appLocalStorage.setItem(storageKey, JSON.stringify(state));
        } catch (_) { storageWarning = 'Assignments work for this session; browser storage is unavailable.'; }
        syncLegacyHands();
        // Stop queued notes and clear old hand colors before rebuilding the current frame.
        if (AppState.isPlaying) pausePlaybackFromToolbar();
        AppState.pendingAudio = [];
        clearVisuals();
        AppState.currentExpectedContext = null;
        AppState.ledPreviewTraversalIndex = -1;
        AppState.ledPreviewTimeline = [];
        AppState.ledPreviewTimelineDirty = true;
        AppState.lastLedPreviewEvents = [];
        AppState.earlyGraceReservations.clear();
        const it = osmd?.cursor?.Iterator;
        if (it) {
            buildExpectedNotesFromEntries(it.CurrentVoiceEntries || [], it.CurrentMeasureIndex, it.currentTimeStamp?.RealValue ?? null);
            renderVirtualKeyboard(it.CurrentVoiceEntries || [], it.CurrentMeasureIndex, it.currentTimeStamp?.RealValue ?? null);
        }
        window.InstrumentVisibility?.sync();
        render();
        return saved;
    }
    function setCompact(left, right) {
        if (!state) return;
        state.staff = Object.fromEntries(staffInfo.map(s => [s.id, s.id === right ? 'right' : s.id === left ? 'left' : 'ignore']));
        saveAndRefresh();
    }
    function makeSelect(value, onChange, fallback = false) {
        const select = document.createElement('select');
        if (fallback) select.add(new Option('Follow staff', ''));
        roles.forEach((role, i) => select.add(new Option(roleLabels[i], role)));
        select.value = value || '';
        select.addEventListener('change', () => onChange(select.value));
        return select;
    }
    function render() {
        const host = el('assignment-details');
        if (!host) return;
        host.replaceChildren();
        el('assignment-mode').disabled = !state;
        el('assignment-mode').value = state?.mode || 'staff';
        el('assignment-mode').querySelector('[value="voice"]').disabled = !voices.length;
        const cross = hasCrossingSuggestion();
        el('cross-staff-notice').hidden = !cross;
        const practice = el('btn-practice');
        if (cross) {
            practice.setAttribute('aria-describedby', 'cross-staff-message');
            practice.title = el('cross-staff-message').textContent;
        } else {
            practice.removeAttribute('aria-describedby');
            practice.title = 'Practice';
        }
        const fill = el('assignment-fill');
        el('assignment-preview').hidden = !state;
        fill.hidden = state?.mode !== 'voice' || (!voicesBeforeFill && !voices.some(v => fillHand(v, state)));
        fill.textContent = voicesBeforeFill ? 'Undo fill' : 'Fill from staff';
        fill.title = voicesBeforeFill ? 'Restore the voice choices from before this fill'
            : 'Use the hand assigned to the staff with most of each voice’s notes';
        const compact = !state || (state.mode === 'staff' && staffInfo.length <= 2 && !Object.values(state.staff).includes('accompaniment') && new Set(Object.values(state.staff)).size === staffInfo.length);
        el('assignment-compact').hidden = !compact;
        el('assignment-advanced').hidden = !state || state.mode !== 'staff' || !compact;
        window.refreshFollowModeNote?.();
        if (!state) return;
        const advanced = el('assignment-advanced').getAttribute('aria-expanded') === 'true';
        if (!compact || advanced) {
            el('assignment-compact').hidden = true;
            const items = state.mode === 'voice' ? voices : staffInfo;
            for (const item of items) {
                const label = document.createElement('label');
                label.className = 'assignment-item';
                const text = document.createElement('span');
                text.textContent = state.mode === 'voice' ? `${item.name} — Voice ${item.voice}` : `${item.name} — Staff ${item.local}`;
                const key = state.mode === 'voice' ? item.key : item.id;
                label.append(text, makeSelect(state[state.mode][key], value => {
                    if (value) state[state.mode][key] = value;
                    else delete state[state.mode][key];
                    saveAndRefresh();
                }, state.mode === 'voice'));
                host.append(label);
            }
            if (state.mode === 'voice') {
                const help = document.createElement('p');
                help.className = 'assignment-help';
                help.textContent = !fill.hidden && !voicesBeforeFill
                    ? 'Fill changes only voices set to Follow staff. It uses the staff with more than half of each voice’s notes.'
                    : 'Assigned voices keep the same hand across staves. Follow staff uses the hand assigned to each note’s staff.';
                host.append(help);
            }
        }
        const notice = el('assignment-notice');
        notice.hidden = state.mode !== 'staff' || cross || staffInfo.length <= 2;
        notice.textContent = notice.hidden ? '' : 'Review assignments for this score. Extra staves default to Ignore.';
        const accompanimentAssigned = hasAccompaniment();
        el('assignment-accompaniment').hidden = !accompanimentAssigned;
        el('play-accompaniment').checked = state.playAccompaniment;
        const output = el('assignment-output');
        output.replaceChildren();
        output.hidden = !accompanimentAssigned || !state.playAccompaniment || AppState.audioEnabled.other || AppState.midiOutEnabled.other;
        if (!output.hidden) {
            output.append(document.createTextNode('Accompaniment output is muted. '));
            const enable = document.createElement('button');
            enable.type = 'button'; enable.className = 'assignment-link'; enable.textContent = 'Enable sound';
            enable.onclick = () => {
                const control = el('enable-other');
                control.checked = true;
                control.dispatchEvent(new Event('change'));
                render();
            };
            output.append(enable);
        }
        el('assignment-storage').textContent = storageWarning;
        el('assignment-storage').hidden = !storageWarning;
    }
    // The ordered loader runs after the control markup is present.
    if (el('assignment-mode')) {
        el('use-suggested-voices').addEventListener('click', useSuggestedVoices);
        el('assignment-fill').addEventListener('click', toggleVoiceFill);
        el('assignment-mode').addEventListener('change', event => { if (state) { state.mode = event.target.value; saveAndRefresh(); } });
        el('assignment-advanced').addEventListener('click', event => {
            const expanded = event.target.getAttribute('aria-expanded') !== 'true';
            event.target.setAttribute('aria-expanded', String(expanded));
            event.target.textContent = expanded ? 'Simple assignments' : 'Edit all assignments';
            render();
        });
        el('play-accompaniment').addEventListener('change', event => { state.playAccompaniment = event.target.checked; saveAndRefresh(); });
        ['enable-other', 'enable-midiout-other'].forEach(id => el(id)?.addEventListener('change', render));
        render();
    }
    return { deactivate: () => { state = null; }, initialize, roleForStaff, roleForNote, setCompact, ready: () => !!state,
        scoreIdentity: () => storageKey, sourceIdentity, copyIdentity, bindCopy, practicedInstruments, mergePracticeUnisons, beginPreview, makeSelect,
        hasAccompaniment, playAccompaniment: () => state?.playAccompaniment !== false,
        snapshot: () => JSON.parse(JSON.stringify({ state, voices, staffInfo })) };
})();
