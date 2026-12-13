// Practice preferences live outside IndexedDB. Never write them until the library commits.
window.PracticeTransfer = (() => {
    function loopFields({enabled, min, max}) { return {enabled, min, max}; }

    async function collect(scores, folder, warn) {
        const practice = {scope:folder ? 'folder' : 'library', loops:[]};
        if (!folder) {
            practice.history = PracticeHistory.recent();
            if (PracticeHistory.temporary) warn('Only practice history available in this tab could be included.');
        }
        let skipped = 0;
        try {
            const storage = appLocalStorage.requireStorage();
            const keys = new Set(Object.keys(storage).filter(k => SCORE_LOOP_PREFERENCE_KEY.test(k)));
            for (const score of scores) {
                if (!keys.size) break;
                try {
                    const identity = await HandAssignment.sourceIdentity(score);
                    const key = scoreLoopKey(identity);
                    if (!keys.delete(key)) continue; // Copies share the same preference.
                    const loop = JSON.parse(storage.getItem(key));
                    if (isValidScoreLoop(loop)) practice.loops.push({scoreId:score.id, identity, ...loopFields(loop)});
                    else skipped++;
                } catch { skipped++; }
            }
        } catch { warn('Saved loops unavailable in browser storage.'); }
        if (skipped) warn('Could not verify saved loops for ' + skipped + ' scores.');
        return practice;
    }

    async function prepare(data, scores) {
        const prepared = {loops:new Map(), skipped:0};
        if (!data || !['library','folder'].includes(data.scope)) {
            prepared.skipped++;
            return prepared;
        }
        if (data.scope === 'library' && data.history !== undefined) prepared.history = data.history;
        if (!Array.isArray(data.loops)) {
            prepared.skipped++;
            return prepared;
        }
        const byId = new Map(scores.map(score => [score.id, score]));
        const verified = new Map();
        for (const entry of data.loops) {
            const score = byId.get(entry?.scoreId);
            if (!score || !isValidScoreLoop(entry)) { prepared.skipped++; continue; }
            if (!verified.has(score)) {
                try { verified.set(score, await HandAssignment.sourceIdentity(score)); }
                catch { verified.set(score, null); }
            }
            const identity = verified.get(score);
            const key = scoreLoopKey(identity);
            if (!key || identity !== entry.identity || prepared.loops.has(key)) {
                prepared.skipped++;
                continue;
            }
            prepared.loops.set(key, loopFields(entry));
        }
        return prepared;
    }

    // All score rows in the identity-aware plan are either added or matched to
    // identical source data. Check local conflicts again after the preview.
    function merge(prepared, commit = false) {
        const messages = [];
        let skipped = prepared.skipped;
        if (prepared.loops.size) {
            try {
                const storage = appLocalStorage.requireStorage();
                const entries = {};
                for (const [key, loop] of prepared.loops) {
                    if (storage.getItem(key) === null) entries[key] = JSON.stringify(loop);
                }
                const count = Object.keys(entries).length;
                if (commit && count) appLocalStorage.replace(entries);
                messages.push((commit ? 'Saved loops added: ' : 'Saved loops to add: ') + count +
                    '. Local loops kept: ' + (prepared.loops.size - count) + '.');
            } catch { messages.push('Loop storage unavailable or full. Saved loops skipped.'); }
        }
        if (prepared.history !== undefined) {
            const result = PracticeHistory.merge(prepared.history, commit);
            skipped += result.skipped;
            messages.push((commit ? 'Practice attempts added: ' : 'Practice attempts to add: ') + result.added + '.');
            if (result.temporary) messages.push('History storage unavailable or full. Changes last only in this tab.');
        }
        if (skipped) messages.push('Invalid practice entries skipped: ' + skipped + '.');
        return messages.join(' ');
    }

    return {collect, prepare, merge};
})();
