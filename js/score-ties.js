// Practice-only links for explicit ties that OSMD did not join. Keep the
// renderer's source objects and the order of the original XML/MXL intact.
const ScoreTies = (() => {
    const recovered = new WeakMap();
    const near = (a, b) => Math.abs(a - b) < 1e-7;
    const step = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };

    function findNote(measure, staff, time, midi, voice, length) {
        const column = measure.VerticalSourceStaffEntryContainers.find(c => near(c.Timestamp.RealValue, time));
        const entries = column?.StaffEntries[staff]?.VoiceEntries || [];
        const notes = entries.flatMap(entry => entry.Notes).filter(n =>
            !n.isRest() && !n.IsGraceNote && !isPlaybackOnlyNote(n) && n.halfTone + 12 === midi);
        // A unison, a different interpretation of the rhythm or an existing
        // multi-note chain is never safe to replace.
        if (notes.length !== 1) return;
        const note = notes[0];
        if (String(note.ParentVoiceEntry.ParentVoice.VoiceId) !== voice ||
            !near(note.Length.RealValue, length) || note.NoteTie?.Notes?.length > 1) return;
        return note;
    }

    function readPart(sheet, instrument, part) {
        const bars = part.querySelectorAll(':scope > measure');
        if (bars.length !== sheet.SourceMeasures.length) return;
        const starts = new Map(), stops = new Map();
        const staffIds = instrument.Staves.map(staff => sheet.Staves.indexOf(staff));
        let divisions;
        for (const [index, bar] of bars.entries()) {
            const measure = sheet.SourceMeasures[index];
            const hasTies = !!bar.querySelector('tie, tied');
            let cursor = 0, onset = 0;
            for (const el of bar.children) {
                const tag = el.localName;
                if (tag === 'attributes') {
                    const value = el.querySelector('divisions');
                    if (value) divisions = Number(value.textContent);
                    continue;
                }
                if (!hasTies || !['note','backup','forward'].includes(tag) || el.querySelector('grace')) continue;
                const length = Number(el.querySelector('duration')?.textContent) / (4 * divisions);
                if (!Number.isFinite(length) || length <= 0) return;
                if (tag === 'backup') { cursor -= length; continue; }
                if (!el.querySelector('chord')) { onset = cursor; cursor += length; }
                if (tag !== 'note') continue;
                const ties = el.querySelectorAll('tie, tied');
                if (!ties.length || el.querySelector('tie[time-only],cue') || el.getAttribute('print-object') === 'no' ||
                    el.querySelector('notehead')?.textContent.trim() === 'none') continue;
                const types = new Set(Array.from(ties, t => t.getAttribute('type')));
                if (types.size !== 1 || (!types.has('start') && !types.has('stop'))) continue;
                const voice = el.querySelector('voice')?.textContent.trim();
                const staff = staffIds[Number(el.querySelector('staff')?.textContent || 1)-1];
                const pitch = el.querySelector('pitch');
                if (!voice || !(staff >= 0) || !pitch) continue;
                const letter = pitch.querySelector('step')?.textContent.trim();
                const octave = Number(pitch.querySelector('octave')?.textContent);
                const alter = Number(pitch.querySelector('alter')?.textContent || 0);
                const midi = (octave + 1)*12 + step[letter] + alter;
                const note = findNote(measure,staff,onset,midi,voice,length);
                if (!note) continue;
                const start = types.has('start');
                const boundary = measure.AbsoluteTimestamp.RealValue + onset + (start ? length : 0);
                const number = el.querySelector('tied')?.getAttribute('number') ?? '1';
                const key = [staff,letter,octave,alter,number,Math.round(boundary*1e7)].join('/');
                const map = start ? starts : stops;
                map.set(key, map.has(key) ? null : {note,voice,index});
            }
        }
        // The stop may precede its start in XML order after a voice backup.
        for (const [key, from] of starts) {
            const to = stops.get(key);
            if (!from || !to || from.voice === to.voice || to.note.NoteTie ||
                (from.note.NoteTie && from.note.NoteTie.StartNote !== from.note)) continue;
            if (from.index !== to.index) {
                const jump = 'repeat,ending,segno,coda,sound[dacapo],sound[dalsegno],sound[tocoda],sound[fine]';
                if (from.index + 1 !== to.index || bars[from.index].querySelector(jump) || bars[to.index].querySelector(jump)) continue;
            }
            const tie = {StartNote:from.note, Notes:[from.note,to.note]};
            recovered.set(from.note,tie);
            recovered.set(to.note,tie);
        }
    }

    function bindSource(sheet, xml) {
        if (typeof xml !== 'string' || !/<tied?\b/.test(xml)) return;
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        if (doc.querySelector('parsererror')) return;
        const parts = Array.from(doc.querySelectorAll('score-partwise > part'));
        for (const part of parts) {
            const id = part.getAttribute('id');
            const matches = sheet.Instruments.filter(instrument => instrument.IdString === id);
            if (!id || matches.length !== 1 || parts.filter(p => p.getAttribute('id') === id).length !== 1) continue;
            try { readPart(sheet, matches[0], part); }
            catch (_) { /* An unsupported part keeps its native ties. */ }
        }
    }

    return {bindSource, get: note => recovered.get(note) ?? note.NoteTie};
})();
