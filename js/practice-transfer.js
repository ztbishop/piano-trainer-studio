// Practice preferences live outside IndexedDB. Never write them until the library commits.
window.PracticeTransfer = (() => {
    function loopFields({enabled, min, max}) { return {enabled, min, max}; }

    // Use the settings backup rules for both directions. Only pass a key
    // derived from the score itself, never a storage key supplied by a file.
    function assignmentFields(identity, json) {
        const settings = validateSettingsBackupPayload({[identity]:json});
        return JSON.parse(settings[identity]);
    }

    async function collect(scores, folder, warn) {
        const practice = {scope:folder ? 'folder' : 'library', loops:[], handAssignments:[]};
        if (!folder) {
            practice.history = PracticeHistory.recent();
            if (PracticeHistory.temporary) warn('Only practice history available in this tab could be included.');
        }
        let skipped = 0;
        try {
            const storage = appLocalStorage.requireStorage();
            const keys = new Set(Object.keys(storage).filter(k =>
                SCORE_LOOP_PREFERENCE_KEY.test(k) || HAND_ASSIGNMENT_PREFERENCE_KEY.test(k)));
            for (const score of scores) {
                if (!keys.size) break;
                let identity;
                try { identity = await HandAssignment.sourceIdentity(score); }
                catch { skipped++; continue; }
                // Legacy entries can share a preference. New copies carry their own identity.
                const key = scoreLoopKey(identity);
                if (keys.delete(key)) {
                    try {
                        const loop = JSON.parse(storage.getItem(key));
                        if (isValidScoreLoop(loop)) practice.loops.push({scoreId:score.id, identity, ...loopFields(loop)});
                        else skipped++;
                    } catch { skipped++; }
                }
                if (keys.delete(identity)) {
                    try {
                        const assignment = assignmentFields(identity, storage.getItem(identity));
                        practice.handAssignments.push({scoreId:score.id, identity, assignment});
                    } catch { skipped++; }
                }
            }
        } catch { warn('Saved loops and hand assignments unavailable in browser storage.'); }
        if (skipped) warn('Could not verify some saved loops or hand assignments. Entries skipped: ' + skipped + '.');
        return practice;
    }

    async function prepare(data, scores, identify = score=>HandAssignment.sourceIdentity(score)) {
        const prepared = {loops:new Map(), handAssignments:new Map(), skipped:0};
        if (!data || !['library','folder'].includes(data.scope)) {
            prepared.skipped++;
            return prepared;
        }
        if (data.scope === 'library' && data.history !== undefined) prepared.history = data.history;
        const byId = new Map(scores.map(score => [score.id, score]));
        const verified = new Map();
        async function verifiedIdentity(entry) {
            const score = byId.get(entry?.scoreId);
            if (!score) return null;
            if (!verified.has(score)) {
                try { verified.set(score, await identify(score)); }
                catch { verified.set(score, null); }
            }
            const identity = verified.get(score);
            return identity === entry.identity && HAND_ASSIGNMENT_PREFERENCE_KEY.test(identity) ? identity : null;
        }
        function entries(value) {
            if (Array.isArray(value)) return value;
            prepared.skipped++;
            return [];
        }
        for (const entry of entries(data.loops)) {
            if (!isValidScoreLoop(entry)) { prepared.skipped++; continue; }
            const key = scoreLoopKey(await verifiedIdentity(entry));
            if (!key || prepared.loops.has(key)) { prepared.skipped++; continue; }
            prepared.loops.set(key, loopFields(entry));
        }
        if (data.handAssignments === undefined) return prepared; // Older library backups.
        for (const entry of entries(data.handAssignments)) {
            const identity = await verifiedIdentity(entry);
            if (!identity || prepared.handAssignments.has(identity)) { prepared.skipped++; continue; }
            try {
                const assignment = assignmentFields(identity, JSON.stringify(entry.assignment));
                prepared.handAssignments.set(identity, assignment);
            } catch { prepared.skipped++; }
        }
        return prepared;
    }

    // All score rows in the identity-aware plan are either added or matched to
    // identical source data. Check local conflicts again after the preview.
    function merge(prepared, commit = false) {
        const messages = [];
        let skipped = prepared.skipped;
        function addMissing(preferences, label, localLabel, failure) {
            if (!preferences.size) return;
            try {
                const storage = appLocalStorage.requireStorage();
                const entries = {};
                for (const [key, value] of preferences) {
                    if (prepared.replaceKeys?.has(key) || storage.getItem(key) === null) entries[key] = JSON.stringify(value);
                }
                const count = Object.keys(entries).length;
                if (commit && count) appLocalStorage.replace(entries);
                messages.push(label + (commit ? ' added: ' : ' to add: ') + count +
                    '. Local ' + localLabel + ' kept: ' + (preferences.size - count) + '.');
            } catch { messages.push(failure); }
        }
        addMissing(prepared.loops, 'Saved loops', 'loops', 'Loop storage unavailable or full. Saved loops skipped.');
        addMissing(prepared.handAssignments, 'Hand assignments', 'assignments',
            'Assignment storage unavailable or full. Hand assignments skipped.');
        if (prepared.history !== undefined) {
            const result = PracticeHistory.merge(prepared.history, commit);
            skipped += result.skipped;
            messages.push((commit ? 'Practice attempts added: ' : 'Practice attempts to add: ') + result.added + '.');
            if (result.temporary) messages.push('History storage unavailable or full. Changes last only in this tab.');
        }
        if (skipped) messages.push('Invalid practice entries skipped: ' + skipped + '.');
        return messages.join(' ');
    }

    async function copyPreferences(source, copy) {
        try {
            const from = await HandAssignment.sourceIdentity(source);
            const to = await HandAssignment.sourceIdentity(copy);
            if (!from || !to || from === to) throw Error('No independent copy identity.');
            const entries = {};
            const assignment = appLocalStorage.getItem(from);
            const loop = appLocalStorage.getItem(scoreLoopKey(from));
            if (assignment) entries[to] = JSON.stringify(assignmentFields(from, assignment));
            if (loop && isValidScoreLoop(JSON.parse(loop))) entries[scoreLoopKey(to)] = loop;
            appLocalStorage.replace(entries);
            return '';
        } catch {
            return ' The copy was saved, but its loop or hand assignments could not be copied.';
        }
    }

    return {collect, prepare, merge, copyPreferences};
})();
