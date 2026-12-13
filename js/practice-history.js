// Observe existing grades. No score data, MIDI events or feedback geometry are saved.
window.PracticeHistory = (() => {
    const key = 'pts.practiceHistory.v1';
    const limit = 50;
    let rows = [], temporary = false, pending = [], timer;
    const errors = new Map();
    let started, eligible, gradedMidi, missed;

    function reset() {
        started = eligible = gradedMidi = false;
        missed = 0;
        errors.clear();
    }
    reset();

    function begin(measureIndex) {
        if (started) return; // Resume keeps the current pass.
        started = true;
        const {looper} = AppState;
        eligible = measureIndex === (looper.enabled ? looper.min - 1 : 0);
    }

    function interrupt() {
        // A jump or a change of targets can leave mixed totals on the live display.
        eligible = false;
    }

    function addErrors(index, count) {
        if (!Number.isInteger(index) || index < 0) return;
        const measure = index + 1;
        const total = (errors.get(measure) || 0) + count;
        if (total > 0) errors.set(measure, total);
        else errors.delete(measure);
    }

    function input(source, wrong = false) {
        if (source === 'midi' && started && !AppState.countInActive) gradedMidi = true;
        if (wrong) addErrors(AppState.currentExpectedContext?.measureIndex, 1);
    }

    function misses(index, count) {
        // A delayed timestamped attack can reverse a previously graded miss.
        missed += count;
        addErrors(index, count);
    }

    function reviewMeasures() {
        return [...errors].sort(([a,x], [b,y]) => y - x || a - b)
            .slice(0, 3).map(([measure]) => measure).sort((a,b) => a - b);
    }

    const count = n => Number.isSafeInteger(n) && n >= 0;
    function validLoop(loop) {
        if (loop === '') return true;
        if (typeof loop !== 'string' || !/^[1-9]\d{0,14}–[1-9]\d{0,14}$/.test(loop)) return false;
        const [start,end] = loop.split('–').map(Number);
        return start <= end;
    }

    function validated(row) {
        if (!row || typeof row !== 'object') return null;
        const {at, title, mode, hands, speed, loop, accuracy, correct, wrong, missed} = row;
        if (!count(at) || !Number.isFinite(new Date(at).getTime()) ||
            typeof title !== 'string' || !title.trim() || title.length > 160 ||
            !['realtime','wait','follow'].includes(mode) || !['Both','Left','Right'].includes(hands) ||
            !count(speed) || !speed || !validLoop(loop) ||
            ![correct, wrong, missed, accuracy].every(count) || !(correct + wrong) ||
            accuracy !== practiceAccuracy({correct, wrong:wrong + missed})) return null;
        const result = {at, title, mode, hands, speed, loop, accuracy, correct, wrong, missed};
        const {identity, measures, attemptId} = row;
        if (attemptId !== undefined) {
            if (typeof attemptId !== 'string' || !/^[a-f0-9-]{36}$/.test(attemptId)) return null;
            result.attemptId = attemptId;
        }
        if (identity !== undefined) {
            if (typeof identity !== 'string' || !/^pt_handAssignment_v1_[a-f0-9]{32}$/.test(identity)) return null;
            result.identity = identity;
        }
        if (measures !== undefined) {
            if (!identity || !Array.isArray(measures) || measures.length > 3 || measures.length > wrong + missed ||
                !measures.every((m,i) => count(m) && m > (measures[i-1] || 0))) return null;
            result.measures = measures;
        }
        return result;
    }

    function read() {
        if (temporary) return rows;
        let raw;
        try { raw = localStorage.getItem(key); }
        catch { temporary = true; return rows; }
        let saved;
        try { saved = JSON.parse(raw); } catch { saved = []; }
        rows = Array.isArray(saved) ? saved.slice(0, limit).map(validated).filter(Boolean) : [];
        return rows;
    }

    function save(next) {
        clearTimeout(timer);
        rows = next;
        pending = [];
        if (!temporary) {
            try { localStorage.setItem(key, JSON.stringify(rows)); }
            catch { temporary = true; }
        }
        window.PracticeUI?.historyChanged(rows);
    }

    function recent() {
        return pending.concat(read()).slice(0, limit);
    }

    function flush() {
        if (pending.length) save(recent());
    }

    // Preview and commit use the same rules. Re-read at commit to keep intervening attempts.
    function merge(incoming, commit = false) {
        if (!Array.isArray(incoming)) return {added:0, skipped:1, temporary};
        const existing = recent();
        const seen = new Set();
        const merged = [];
        let skipped = 0;
        for (const [i,row] of existing.concat(incoming).entries()) {
            const clean = validated(row);
            if (!clean) { skipped++; continue; }
            const signature = JSON.stringify(clean);
            if (seen.has(signature)) continue;
            seen.add(signature);
            merged.push({row:clean, local:i < existing.length});
        }
        const latest = merged.sort((a,b) => b.row.at - a.row.at).slice(0, limit);
        const added = latest.filter(entry => !entry.local).length;
        if (commit && added) save(latest.map(entry => entry.row));
        return {added, skipped, temporary};
    }

    function finish() {
        if (!eligible) return;
        eligible = false; // Settle once, even if the final group remains visible.
        const {score, practice, mode, looper, speedPercent, currentScoreTitle, currentScoreFileName} = AppState;
        if (!gradedMidi || !(practice.left || practice.right) || !(score.correct + score.wrong)) return;
        const title = String(currentScoreTitle || currentScoreFileName || '').trim().slice(0, 160);
        const identity = window.HandAssignment?.scoreIdentity();
        const attemptId = window.crypto?.randomUUID?.();
        pending.unshift({
            at:Date.now(), title:title || 'Untitled score', mode,
            ...(attemptId && {attemptId}),
            ...(identity && {identity, measures:reviewMeasures()}),
            hands:practice.left && practice.right ? 'Both' : practice.left ? 'Left' : 'Right',
            speed:Math.round(speedPercent * 100),
            loop:looper.enabled ? looper.min + '–' + looper.max : '',
            accuracy:practiceAccuracy(score), correct:score.correct, wrong:score.wrong - missed, missed
        });
        // Snapshot before Speed Trainer steps up. Do storage work after transport handoff.
        if (pending.length === 1) timer = setTimeout(flush, 0);
    }

    function clear() {
        clearTimeout(timer);
        pending = [];
        rows = [];
        try { localStorage.removeItem(key); temporary = false; }
        catch { temporary = true; }
    }

    window.addEventListener('pagehide', flush);
    return {
        reset, begin, interrupt, input, misses, reviewMeasures, finish, clear,
        recent, merge,
        get missed() { return missed; },
        get temporary() { return temporary; }
    };
})();
