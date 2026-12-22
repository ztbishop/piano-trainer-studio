// Read-only score expression: output velocity and gate only, never cursor timing or engraving.
(function () {
    const velocities = Object.freeze({ ppp: 28, pp: 40, p: 56, mp: 72, mf: 88, f: 104, ff: 116, fff: 124 });
    // The bundled OSMD does not export DynamicEnum. Its fixed levels are ppp=3 through fff=10.
    const dynamicNames = Object.freeze({ 3: 'ppp', 4: 'pp', 5: 'p', 6: 'mp', 7: 'mf', 8: 'f', 9: 'ff', 10: 'fff' });
    const sheetCaches = new WeakMap();
    const sourceMetadata = new WeakMap();
    const epsilon = 1e-9;
    const defaultDynamicChange = 16;
    const accentBoost = 24;
    const forzandoBoost = 32;
    // Bundled OSMD dynamic IDs. Relative accents leave the current level intact.
    // Compound marks have a separate attack and a lasting level for later notes.
    const attackDynamics = new Map([
        [14, { boost: forzandoBoost }], // sf
        [21, { boost: forzandoBoost }], // sfz
        [23, { boost: forzandoBoost }], // fz
        [22, { boost: 40 }], // sffz
        [18, { velocity: velocities.f, after: velocities.p }], // fp
        [16, { velocity: velocities.ff, after: velocities.p }] // sfp
    ]);

    function bindSource(sheet, xml) {
        if (!sheet || typeof sheet !== 'object') return false;
        sheetCaches.delete(sheet);
        sourceMetadata.delete(sheet);
        try {
            const outerMarks = new WeakSet();
            const pedals = new Map();
            const spans = window.ScoreExpressionSource?.read(sheet, xml, outerMarks, pedals);
            if (!(spans instanceof Map) && !pedals.size) return false;
            sourceMetadata.set(sheet, { spans: spans || new Map(), outerMarks, pedals });
            return true;
        } catch (_) {
            // Expression metadata must never prevent loading/rendering the original score.
            return false;
        }
    }

    function dynamicVelocity(dynamic) {
        const name = dynamicNames[dynamic?.DynEnum];
        return Object.prototype.hasOwnProperty.call(velocities, name) ? velocities[name] : null;
    }

    function buildCache(sheet, staffDynamics) {
        const metadata = sourceMetadata.get(sheet);
        const outerMarks = staffDynamics && metadata?.outerMarks;
        const staffIndices = new Map((sheet.Staves || []).map((staff, index) => [staff, index]));
        const sourceEvents = [];
        const seenSpans = new Set();
        for (const measure of sheet.SourceMeasures || []) {
            (measure.StaffLinkedExpressions || []).forEach((expressions, staffIndex) => {
                for (const expression of expressions || []) {
                    const dynamic = expression.InstantaneousDynamic;
                    const attack = attackDynamics.get(dynamic?.DynEnum);
                    const velocity = attack?.after ?? dynamicVelocity(dynamic);
                    const timestamp = expression.AbsoluteTimestamp?.RealValue;
                    if ((velocity != null || attack) && Number.isFinite(timestamp)) {
                        sourceEvents.push({ timestamp, velocity, staffIndex, attack, staffOnly: outerMarks && outerMarks.has(dynamic) });
                    }
                    const span = expression.StartingContinuousDynamic;
                    if (!span || seenSpans.has(span)) continue;
                    seenSpans.add(span);
                    // Source XML recovers wedge timing; retain OSMD's separate text cresc./dim. expressions.
                    if (metadata?.spans.has(staffIndex) && !span.Label) continue;
                    const start = span.StartMultiExpression?.AbsoluteTimestamp?.RealValue;
                    const endBase = span.EndMultiExpression?.AbsoluteTimestamp?.RealValue;
                    // OSMD stores a wedge stop's MusicXML offset separately from its source timestamp.
                    const endOffset = span.EndMultiExpression?.EndOffsetFraction?.RealValue ?? 0;
                    const end = endBase + endOffset;
                    if ((span.DynamicType === 0 || span.DynamicType === 1) &&
                        Number.isFinite(start) && Number.isFinite(endBase) && Number.isFinite(endOffset) &&
                        Number.isFinite(end) && end > start + epsilon) {
                        sourceEvents.push({ timestamp: start, endTimestamp: end, staffIndex,
                            direction: span.DynamicType === 0 ? 1 : -1 });
                    }
                }
            });
        }
        for (const [staffIndex, spans] of metadata?.spans || []) {
            for (const span of spans) sourceEvents.push({ ...span, staffIndex, staffOnly: outerMarks && outerMarks.has(span) });
        }

        // A piano direction can move between staves. Share one timeline per instrument,
        // keeping simultaneous staff markings together so explicit differences survive.
        const instruments = new Map();
        const parts = (sheet.Staves || []).map(staff => {
            const key = staff?.ParentInstrument || staff;
            if (!instruments.has(key)) instruments.set(key, { events: [], split: false });
            return instruments.get(key);
        });
        sourceEvents.sort((a, b) => a.timestamp - b.timestamp);
        for (const event of sourceEvents) {
            const part = parts[event.staffIndex];
            if (!part) continue;
            part.events.push(event);
            if (event.staffOnly) part.split = true;
        }
        // Each staff needs its own history and ramp targets when an outside mark
        // changes just one staff. A later shared direction reaches both again.
        const timelines = parts.map((part, staffIndex) => {
            if (part.split) return buildTimeline(part.events, staffIndex);
            return part.timeline ||= buildTimeline(part.events);
        });
        return { staffIndices, timelines, staffDynamics };
    }

    function buildTimeline(events, staffIndex) {
        const timeline = [];
        for (const event of events) {
            if (event.staffOnly && event.staffIndex !== staffIndex) continue;
            let onset = timeline.at(-1);
            if (!onset || event.timestamp > onset.timestamp + epsilon) {
                onset = { timestamp: event.timestamp, levels: new Map(), ramps: [] };
                timeline.push(onset);
            }
            if (event.attack) (onset.attacks ||= new Map()).set(event.staffIndex, event.attack);
            // Ramp preparation writes the resolved start and end onto the event.
            if (event.direction) onset.ramps.push({ ...event });
            else if (event.velocity != null) onset.levels.set(event.staffIndex, event);
        }
        prepareRamps(timeline);
        return timeline;
    }

    function prepareRamps(timeline) {
        const fixed = timeline.filter(onset => onset.levels.size);
        let previous;
        for (const onset of timeline) {
            if (onset.attacks) {
                // A lone direction covers the instrument. Preserve explicit staff differences.
                const [staff, attack] = onset.attacks.entries().next().value;
                if (onset.attacks.size === 1 && (!onset.levels.size ||
                    (onset.levels.size === 1 && onset.levels.has(staff)))) {
                    onset.sharedAttack = attack;
                }
                if (!onset.levels.size && !onset.ramps.length) {
                    // Keep the original ramp so the next attack continues at its written position.
                    onset.levels = previous || onset.levels;
                    continue;
                }
            }
            // Resolve every ramp before replacing any fixed levels at this position.
            const start = onset.levels.size ? onset.levels : previous;
            for (const event of onset.ramps) {
                event.velocity = levelAt(start, event.staffIndex, event.timestamp) ?? 100;
                event.endVelocity = Math.max(28, Math.min(124, event.velocity + event.direction * defaultDynamicChange));
                const target = fixed[lastEventIndex(fixed, event.timestamp) + 1];
                if (!target || target.timestamp > event.endTimestamp + epsilon) continue;
                // A crescendo into fp reaches forte. Piano applies after that attack.
                const targetLevel = levelAt(target.levels, event.staffIndex, target.timestamp, true);
                if (targetLevel != null && (targetLevel - event.velocity) * event.direction >= 0) {
                    event.endTimestamp = target.timestamp;
                    event.endVelocity = targetLevel;
                }
            }
            // A lone start mark can sit on the opposite staff from its hairpin.
            if (onset.ramps.length && onset.levels.size === 1) onset.levels.clear();
            for (const event of onset.ramps) onset.levels.set(event.staffIndex, event);
            previous = onset.levels;
        }
    }

    function lastEventIndex(events, timestamp) {
        let low = 0;
        let high = events.length;
        // Query source position each time, so seeks and repeats never inherit a later dynamic.
        while (low < high) {
            const mid = (low + high) >>> 1;
            if (events[mid].timestamp <= timestamp + epsilon) low = mid + 1;
            else high = mid;
        }
        return low - 1;
    }

    function eventLevel(event, timestamp, target) {
        if (target && event.attack?.velocity != null) return event.attack.velocity;
        if (!event.direction) return event.velocity;
        const progress = Math.max(0, Math.min(1, (timestamp - event.timestamp) / (event.endTimestamp - event.timestamp)));
        return event.velocity + progress * (event.endVelocity - event.velocity);
    }

    function levelAt(byStaff, staffIndex, timestamp, target = false) {
        if (!byStaff) return null;
        if (byStaff.has(staffIndex)) return eventLevel(byStaff.get(staffIndex), timestamp, target);
        let shared = null;
        for (const event of byStaff.values()) {
            const level = eventLevel(event, timestamp, target);
            if (shared != null && Math.round(shared) !== Math.round(level)) return null;
            shared = level;
        }
        return shared;
    }

    function velocityAt(note, sheet, boost, staffDynamics) {
        if (!sheet || typeof sheet !== 'object') return Math.min(127, 100 + boost);
        let cache = sheetCaches.get(sheet);
        if (!cache || cache.staffDynamics !== staffDynamics) {
            cache = buildCache(sheet, staffDynamics);
            sheetCaches.set(sheet, cache);
        }
        const staffEntry = note?.ParentStaffEntry || note?.ParentVoiceEntry?.ParentSourceStaffEntry;
        const staffIndex = cache.staffIndices.get(staffEntry?.ParentStaff);
        const timestamp = staffEntry?.AbsoluteTimestamp?.RealValue;
        if (staffIndex == null || !Number.isFinite(timestamp)) return Math.min(127, 100 + boost);
        const timeline = cache.timelines[staffIndex];
        const onset = timeline[lastEventIndex(timeline, timestamp)];
        if (onset?.attacks && Math.abs(onset.timestamp - timestamp) <= epsilon) {
            const attack = onset.attacks.get(staffIndex) || onset.sharedAttack;
            if (attack?.velocity != null) return attack.velocity;
            boost = Math.max(boost, attack?.boost || 0);
        }
        return Math.min(127, Math.round(levelAt(onset?.levels, staffIndex, timestamp) ?? 100) + boost);
    }

    function resolve(note, sheet, staffDynamics = false, length = note?.Length?.RealValue) {
        const enums = window.opensheetmusicdisplay?.ArticulationEnum;
        const articulations = note?.ParentVoiceEntry?.Articulations || [];
        const has = name => enums?.[name] != null && articulations.some(item => item?.articulationEnum === enums[name]);
        // A tied attack retains the existing combined sustain, even if its first segment has a dot.
        const staccatissimo = !note?.NoteTie && has('staccatissimo');
        const staccato = staccatissimo || (!note?.NoteTie && has('staccato'));
        const marcato = has('strongaccent') || has('invertedstrongaccent') || has('marcatoup') || has('marcatodown');
        const velocity = velocityAt(note, sheet, marcato ? forzandoBoost : has('accent') ? accentBoost : 0, staffDynamics);
        const gate = staccatissimo ? 0.25 : staccato ? 0.5 : 0.9;
        const result = { velocity, gate, staccato };
        // The damper catches notes at key-up, including a key already held when
        // the pedal goes down. A change at key-up releases the old harmony.
        const entry = note?.ParentStaffEntry || note?.ParentVoiceEntry?.ParentSourceStaffEntry;
        const pedals = sourceMetadata.get(sheet)?.pedals.get(entry?.ParentStaff?.ParentInstrument);
        const start = entry?.AbsoluteTimestamp?.RealValue;
        if (pedals && Number.isFinite(start) && length > 0) {
            const keyUp = start + length * gate;
            const index = lastEventIndex(pedals, keyUp);
            const span = pedals[index];
            const retake = Math.abs(pedals[index - 1]?.endTimestamp - keyUp) <= epsilon;
            if (span && !retake && keyUp < span.endTimestamp - epsilon) {
                result.pedalEnd = span.endTimestamp;
                result.pedalLength = span.endTimestamp - start;
            }
        }
        return result;
    }

    function mergeOutputs(requests) {
        const groups = new Map();
        // Tone and MIDI release by pitch. Arbitrate only this onset's output requests,
        // independently for each destination and immediate/deferred accompaniment.
        for (const request of requests) {
            for (const destination of ['toLocalAudio', 'toMidiOut']) {
                if (!request[destination]) continue;
                const key = `${request.midi}|${!!request.deferred}|${destination}`;
                const existing = groups.get(key);
                if (existing) {
                    if (request.durationMs > existing.durationMs) {
                        existing.durationMs = request.durationMs;
                        existing.pedalEnd = request.pedalEnd;
                    }
                    existing.velocity = Math.max(existing.velocity, request.velocity);
                    existing.staccato = existing.staccato && !!request.staccato;
                } else {
                    groups.set(key, {
                        midi: request.midi, durationMs: request.durationMs, velocity: request.velocity,
                        staccato: !!request.staccato, deferred: !!request.deferred, pedalEnd: request.pedalEnd,
                        toLocalAudio: destination === 'toLocalAudio', toMidiOut: destination === 'toMidiOut'
                    });
                }
            }
        }
        const outputs = new Map();
        for (const request of groups.values()) {
            const key = `${request.midi}|${request.deferred}|${request.durationMs}|${request.velocity}|${request.staccato}|${request.pedalEnd}`;
            const existing = outputs.get(key);
            if (existing) {
                existing.toLocalAudio ||= request.toLocalAudio;
                existing.toMidiOut ||= request.toMidiOut;
            } else {
                outputs.set(key, request);
            }
        }
        return [...outputs.values()];
    }

    window.ScoreExpression = Object.freeze({ resolve, mergeOutputs, bindSource });
})();
