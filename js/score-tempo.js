// OSMD's tempo lookup follows written timestamps. Learn the exceptions while
// the trainer already walks the played route to build its measure cache.
window.ScoreTempo = (() => {
    const bySheet = new WeakMap();
    const positive = n => Number.isFinite(n) && n > 0;

    // OSMD retains the sound's tempo but omits MusicXML's time-only attribute.
    // Match by source measure and BPM only when that combination is unique.
    function passLimits(sheet, xml) {
        const limits = new Map();
        if (!xml?.includes('time-only')) return limits;
        const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
        if (root.localName !== 'score-partwise') return limits;
        for (const part of root.children) {
            if (part.localName !== 'part') continue;
            const bars = Array.from(part.children).filter(el => el.localName === 'measure');
            if (bars.length !== sheet.SourceMeasures.length) return new Map();
            bars.forEach((bar, i) => {
                const measure = sheet.SourceMeasures[i];
                for (const sound of bar.getElementsByTagNameNS('*', 'sound')) {
                    const bpm = Number(sound.getAttribute('tempo'));
                    if (!positive(bpm)) continue;
                    if (!limits.has(measure)) limits.set(measure, new Map());
                    const rates = limits.get(measure);
                    const passes = sound.getAttribute('time-only')?.trim();
                    const unique = !rates.has(bpm) && /^[1-9]\d*(,\s*[1-9]\d*)*$/.test(passes);
                    rates.set(bpm, unique ? passes.split(',').map(Number) : null);
                }
            });
        }
        return limits;
    }

    function numericChanges(expressions, limits) {
        const changes = [];
        for (const expression of expressions) {
            const at = expression.AbsolutePlaybackTimestamp?.RealValue;
            if (!Number.isFinite(at)) continue;
            const sound = expression.PlaybackTempoInBpm;
            const mark = expression.InstantaneousTempo;
            let change;
            if (positive(sound)) {
                const passes = limits.get(expression.SourceMeasureParent)?.get(sound);
                change = {at, bpm:sound, sound:true, passes};
            } else if (mark?.isMetronomeMark) {
                // A note equation is relative to the tempo on this pass.
                if (mark.metronomeNoteGroupLeft && mark.metronomeNoteGroupRight) {
                    const factor = mark.getNoteEquationTempoFactor()?.RealValue;
                    if (positive(factor)) change = {at, factor};
                } else if (positive(mark.TempoInQuarterNotesPerMinute)) {
                    change = {at, bpm:mark.TempoInQuarterNotesPerMinute};
                }
            }
            // Ignore BPM estimates supplied for words without playback data.
            if (change) changes.push(change);
        }
        return changes;
    }

    const linearBySheet = new WeakMap();

    function begin(sheet, xml, linear = false) {
        const corrections = new Map();
        (linear ? linearBySheet : bySheet).set(sheet, corrections);
        const expressions = sheet.TimestampSortedTempoExpressionsList;
        if (!expressions?.length || !sheet.HasBPMInfo) return () => {};
        const changes = numericChanges(expressions, passLimits(sheet, xml));
        const measures = sheet.SourceMeasures;
        const entrances = new Map();
        let next = 0, bpm = 120, previousBar, previousTime, pass = 1;

        function applyNext() {
            // One rate per position. An applicable sound overrides a printed
            // metronome mark regardless of their order in the file.
            const at = changes[next].at;
            let change;
            while (changes[next]?.at === at) {
                const candidate = changes[next++];
                if (candidate.passes && !candidate.passes.includes(pass)) continue;
                if (!change?.sound || candidate.sound) change = candidate;
            }
            if (!change) return;
            const rate = change.bpm ?? bpm * change.factor;
            if (positive(rate)) bpm = rate;
        }

        return function observe(it) {
            const bar = it.CurrentMeasureIndex;
            const time = it.currentTimeStamp?.RealValue;
            if (!Number.isFinite(time)) return;
            if (bar !== previousBar || (it.JumpOccurred && time <= previousTime)) {
                if (bar <= previousBar && entrances.has(bar)) {
                    // Backward repeat or D.S. Restore the original entrance
                    // before applying any marking at the destination itself.
                    ({next, bpm} = entrances.get(bar));
                } else if (bar > previousBar) {
                    // Keep late markings in the bar we finished. Bypass those
                    // in a skipped ending or the passage before a coda.
                    const end = measures[previousBar + 1]?.AbsoluteTimestamp?.RealValue;
                    while (changes[next]?.at < end) applyNext();
                    if (it.JumpOccurred && bar > previousBar + 1) {
                        const start = measures[bar]?.AbsoluteTimestamp?.RealValue;
                        while (changes[next]?.at < start) next++;
                    }
                }
                if (!entrances.has(bar)) entrances.set(bar, {next, bpm});
                pass = it.CurrentRepetitionIteration || 1;
            }
            while (changes[next]?.at <= time) applyNext();
            previousBar = bar;
            previousTime = time;

            const raw = it.CurrentTempoChangingExpression ? it.CurrentBpm : 120;
            if (bpm === raw) return;
            // Enrolled time distinguishes passes through the same written note.
            const visit = it.CurrentEnrolledTimestamp?.RealValue;
            if (!Number.isFinite(visit)) return;
            if (!corrections.has(bar)) corrections.set(bar, new Map());
            corrections.get(bar).set(visit, bpm);
        };
    }

    function correction(sheet, it, linear = false) {
        const corrections = (linear && linearBySheet.get(sheet)) || bySheet.get(sheet);
        return corrections?.get(it.CurrentMeasureIndex)?.get(it.CurrentEnrolledTimestamp?.RealValue);
    }
    return {begin, correction};
})();
