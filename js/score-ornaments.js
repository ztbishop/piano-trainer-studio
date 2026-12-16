// Optional decorations affect practice input only. Keep OSMD's engraving,
// voices, playback notes and iterator untouched.
const ScoreOrnaments = (() => {
    const marked = new WeakMap();
    const semitones = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};
    const alterations = new Map([['sharp',1], ['flat',-1], ['natural',0],
        ['double-sharp',2], ['sharp-sharp',2], ['flat-flat',-2]]);

    // OSMD attaches the trill to an entire voice entry. Resolve the marked
    // pitch within a chord, and recover MusicXML's explicit trill-step.
    function bindSource(sheet, xml) {
        if (typeof xml !== 'string' || !xml.includes('trill-mark')) return;
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        for (const part of doc.querySelectorAll('score-partwise > part')) {
            const instrument = sheet.Instruments.find(i => i.IdString === part.getAttribute('id'));
            const bars = part.querySelectorAll(':scope > measure');
            if (!instrument || bars.length !== sheet.SourceMeasures.length) continue;
            const staffIds = instrument.Staves.map(s => sheet.Staves.indexOf(s));
            let divisions;
            for (const [idx, bar] of bars.entries()) {
                const hasTrill = bar.querySelector('trill-mark');
                let cursor = 0, onset = 0;
                for (const item of bar.children) {
                    const tag = item.localName;
                    if (tag === 'attributes') {
                        divisions = Number(item.querySelector('divisions')?.textContent) || divisions;
                        continue;
                    }
                    if (!hasTrill || !['note','backup','forward'].includes(tag) || item.querySelector('grace')) continue;
                    const length = Number(item.querySelector('duration')?.textContent) / (4 * divisions);
                    if (tag === 'backup') { cursor -= length; continue; }
                    if (!item.querySelector('chord')) { onset = cursor; cursor += length; }
                    const trill = item.querySelector('ornaments > trill-mark');
                    if (!trill || !item.querySelector('pitch') || item.querySelector('cue') ||
                        item.getAttribute('print-object') === 'no' || item.querySelector('notehead')?.textContent.trim() === 'none') continue;
                    const column = sheet.SourceMeasures[idx].VerticalSourceStaffEntryContainers
                        .find(c => Math.abs(c.Timestamp.RealValue - onset) < 1e-7);
                    const staff = staffIds[Number(item.querySelector('staff')?.textContent || 1) - 1];
                    const entries = column?.StaffEntries[staff]?.VoiceEntries || [];
                    const letter = item.querySelector('pitch > step')?.textContent.trim();
                    const octave = Number(item.querySelector('pitch > octave')?.textContent);
                    const midi = (octave+1)*12 + semitones[letter] + Number(item.querySelector('pitch > alter')?.textContent || 0);
                    const voice = item.querySelector('voice')?.textContent.trim();
                    const notes = entries.flatMap(e => e.Notes).filter(n => !n.isRest() && !isPlaybackOnlyNote(n) &&
                        n.halfTone + 12 === midi && (!voice || String(n.ParentVoiceEntry.ParentVoice.VoiceId) === voice));
                    if (notes.length !== 1) continue;
                    const mark = trill.parentElement.querySelector('accidental-mark:not([placement="below"])');
                    marked.set(notes[0], {step:trill.getAttribute('trill-step'), accidental:mark?.textContent.trim()});
                }
            }
        }
    }

    function neighbor(note, staff, index) {
        const entry = note.ParentVoiceEntry;
        const ornament = entry?.OrnamentContainer;
        const mark = marked.get(note);
        // If XML could not be extracted, only a single-note trill is unambiguous.
        if (!mark && (!ornament || entry.Notes.length !== 1 ||
            ornament.GetOrnament !== opensheetmusicdisplay.OrnamentEnum.Trill)) return;
        const base = note.halfTone + 12;
        if (mark?.step === 'half') return base + 1;
        if (mark?.step === 'whole') return base + 2;
        if (mark?.step === 'unison') return;
        const above = note.Pitch?.getTransposedPitch(1);
        if (!above) return;
        let alter;
        if (mark?.accidental) alter = alterations.get(mark.accidental);
        else if (ornament && ornament.AccidentalAbove !== opensheetmusicdisplay.AccidentalEnum.NONE) {
            alter = opensheetmusicdisplay.Pitch.HalfTonesFromAccidental(ornament.AccidentalAbove);
        } else {
            let key;
            for (let i=index; i>=0 && !key; i--) key = osmd.Sheet.SourceMeasures[i].getKeyInstruction(staff);
            alter = key?.willAlterateNote(above.FundamentalNote) ? Math.sign(key.Key) : 0;
        }
        const upper = base + above.getHalfTone() - note.Pitch.getHalfTone() + alter;
        if (Number.isInteger(upper) && upper > base && upper <= base + 3) return upper;
    }

    function graceNotes(entries, hidden = null) {
        const notes = [];
        for (const entry of entries || []) {
            for (const note of entry.Notes) {
                // Lookahead only applies to grace notes. Collect hidden attacks
                // at their own step, even if there are no printed targets there.
                if (!note.IsGraceNote && (!hidden || !hasHiddenNotehead(note))) continue;
                if (note.isRest()) continue;
                if (!AppState.practice[HandAssignment.roleForNote(note)]) continue;
                (note.IsGraceNote ? notes : hidden).push(note.halfTone + 12);
            }
        }
        return notes;
    }

    function open(entries, previous) {
        const ctx = AppState.currentExpectedContext;
        ctx.hidden = [];
        ctx.graces = graceNotes(entries, ctx.hidden);
        if (AppState.mode === 'wait') {
            // Wait passes a hidden-only step in 10 ms. Keep those pitches
            // through the approach to the next chord, never into a later one.
            ctx.hasTargets = AppState.expectedNotes.length > 0;
            if (previous && !previous.loopBoundary && !osmd.cursor.Iterator.JumpOccurred &&
                ctx.timestamp > previous.timestamp && ctx.measureIndex <= previous.measureIndex + 1) {
                if (!previous.hasTargets && previous.hidden?.length) {
                    ctx.approach = [...new Set([...previous.hidden, ...(previous.approach || [])])];
                    ctx.chordTail = previous.chordTail;
                } else if (previous.hasTargets && previous.hidden?.length) {
                    // The other fingers of a rolled chord can land after Wait advances.
                    ctx.chordTail = {pitches:previous.hidden, until:performance.now() + 120};
                }
            }
        }
        ctx.trills = [];
        // A held trill may span other voices' shorter attacks. Never carry
        // it across a structural jump, a loop restart, a seek or a pause.
        if (previous?.trills && ctx.timestamp > previous.timestamp &&
            ctx.measureIndex <= previous.measureIndex + 1) {
            for (const trill of previous.trills) {
                if (ctx.timestamp < trill.end - 1e-7) ctx.trills.push(trill);
                else if (!trill.tail && performance.now() < trill.waitUntil) ctx.trills.push({...trill, tail:true});
            }
        }
        for (const target of AppState.expectedNotes) {
            for (const note of target.sourceNotes || []) {
                const staffId = target.sourceStaffIds?.get(note) ?? target.staffId;
                const upper = neighbor(note, staffId - 1, ctx.measureIndex);
                if (!upper) continue;
                const length = note.Length.RealValue;
                ctx.trills.push({target, upper, end:ctx.timestamp + length,
                    durationMs:240000 * length / (AppState.baseBpm * AppState.speedPercent)});
                if (target.hit) hit(target);
            }
        }
    }

    function hit(target) {
        if (AppState.mode !== 'wait') return;
        for (const trill of AppState.currentExpectedContext?.trills || []) {
            if (target === trill.target) trill.waitUntil = performance.now() + Math.min(trill.durationMs, 1000);
        }
    }

    function match(midi) {
        const ctx = AppState.currentExpectedContext;
        if (!ctx) return;
        if (ctx.hidden?.includes(midi)) return true;
        if ((ctx.approach?.includes(midi) ||
            (ctx.chordTail?.pitches.includes(midi) && performance.now() < ctx.chordTail.until)) &&
            !AppState.expectedNotes.some(n => n.hit)) return true;
        for (const trill of ctx.trills || []) {
            if (trill.tail && (performance.now() >= trill.waitUntil || AppState.expectedNotes.some(n => n.hit))) continue;
            if (midi === trill.upper) {
                trill.returnAllowed = trill.target.hit;
                return true;
            }
            // Once Wait moves on, a plain reattack isn't a trill. Only a
            // sounded neighbor can lead back to the previous principal.
            if (midi === trill.target.midi && trill.returnAllowed) {
                trill.returnAllowed = false;
                return true;
            }
        }
        const now = performance.now();
        if ((AppState.mode !== 'realtime' || now - ctx.inputStart <= 180) && ctx.graces?.includes(midi)) return true;
        // OSMD groups a grace run with its principal. Allow a short lead-in
        // just before that group opens, without reserving credit for it.
        if (ctx.loopBoundary || osmd.cursor.Iterator.EndReached) return;
        if (AppState.mode !== 'realtime' && AppState.expectedNotes.some(n => !n.hit)) return;
        const remaining = AppState.mode === 'realtime' ? ctx.inputEnd - now : (AppState.anchorTime - Tone.now()) * 1000;
        if (AppState.mode === 'wait' || remaining <= 120) {
            return graceNotes(osmd.cursor.Iterator.CurrentVoiceEntries).includes(midi);
        }
    }

    return {bindSource, open, hit, match};
})();
