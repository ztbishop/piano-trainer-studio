// Presentation only. The trainer owns grading, resetting and starting another attempt.
(() => {
    const byId = id => document.getElementById(id);
    const status = byId('practice-status');
    const review = byId('practice-review');
    const reset = byId('reset-practice');
    const summary = byId('session-summary');
    const grade = byId('live-score');
    const loopRanges = document.querySelectorAll('.loop-range');
    const history = byId('practice-history');
    const list = byId('history-list');
    const modes = {realtime:'Realtime', wait:'Wait', follow:'Follow'};
    let dates;
    let historyControls = [];

    function selectedHands() {
        const {left, right} = AppState.practice;
        return left && right ? 'Both' : left ? 'Left' : right ? 'Right' : 'Listen';
    }

    function reviewBlocker(row) {
        if (!hasPlayableScore || row.identity !== HandAssignment.scoreIdentity()) return 'Open the matching score to review.';
        if (row.hands !== selectedHands()) return 'Choose ' + ({Both:'both hands',Left:'the left hand',Right:'the right hand'})[row.hands] + ' in Practice.';
        if (row.measures.some(m => m < 1 || m > osmd.Sheet.SourceMeasures.length)) return 'Measures unavailable for this score.';
        if (AppState.isPlaying || playbackStartPending) return 'Pause to review.';
        return '';
    }

    function syncHistoryControls() {
        if (!history.open) return;
        for (const {row, group, reason} of historyControls) {
            const message = reviewBlocker(row);
            if (message === reason.textContent && reason.hidden === !message) continue;
            reason.textContent = message;
            reason.hidden = !message;
            for (const button of group.children) button.disabled = !!message;
        }
    }

    function historyChanged(rows) {
        if (!history.open) return;
        historyControls = [];
        rows ??= PracticeHistory.recent();
        dates ??= new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short'});
        list.replaceChildren(...rows.map(row => {
            const item = document.createElement('li');
            const title = document.createElement('strong');
            const result = document.createElement('strong');
            const setup = document.createElement('span');
            const counts = document.createElement('span');
            title.title = title.textContent = row.title;
            result.textContent = row.accuracy + '%';
            setup.textContent = [dates.format(row.at), modes[row.mode], row.hands, row.speed + '% speed',
                row.loop && 'Loop ' + row.loop].filter(Boolean).join(' · ');
            counts.textContent = `${row.correct} correct · ${row.wrong} wrong · ${row.missed} missed`;
            item.append(title, result, setup, counts);
            if (row.measures?.length) {
                const group = document.createElement('div');
                group.className = 'review-loop-options';
                group.setAttribute('role','group');
                group.setAttribute('aria-label','Loop to review');
                group.append(...loopButtons(row.measures, row));
                const reason = document.createElement('span');
                item.append(group, reason);
                historyControls.push({row, group, reason});
            }
            return item;
        }));
        syncHistoryControls();
        list.hidden = byId('history-clear').hidden = !rows.length;
        byId('history-empty').hidden = !!rows.length;
        byId('history-storage').textContent = PracticeHistory.temporary
            ? 'Storage unavailable. Changes last only until you reload or close this tab.'
            : 'Last 50 completed MIDI attempts in this browser.';
    }

    history.addEventListener('toggle', () => {
        if (!history.open) return;
        historyChanged();
        list.scrollTop = 0;
        history.scrollIntoView({block:'nearest'});
    });
    byId('review-history').addEventListener('click', event => {
        event.stopPropagation();
        showToolbarPanel(byId('practice-popup'), status);
        history.open = true;
        requestAnimationFrame(() => history.querySelector('summary').focus({preventScroll:true}));
    });
    byId('history-clear').addEventListener('click', () => {
        if (!window.confirm('Clear all practice history in this browser? Scores, saved loops and current results will stay.')) return;
        PracticeHistory.clear();
        historyChanged();
        history.querySelector('summary').focus();
    });

    const suggestions = byId('review-measures');
    const options = byId('review-loop-options');
    function loopButtons(measures, row) {
        const buttons = measures.map(m => loopButton(m, m, row));
        if (measures.length > 1) buttons.push(loopButton(measures[0], measures.at(-1), row));
        return buttons;
    }

    function loopButton(min, max, row) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = min === max ? String(min) : `${min}–${max}`;
        button.title = min === max ? `Loop measure ${min}` : `Loop measures ${min} through ${max}`;
        button.setAttribute('aria-label', button.title);
        button.addEventListener('click', () => {
            if (row && reviewBlocker(row)) return syncHistoryControls();
            if (!setReviewLoop(min, max)) return;
            if (review.matches(':popover-open')) review.hidePopover();
            byId('btn-play').focus({preventScroll:true});
        });
        return button;
    }

    function updateResults() {
        const {correct, wrong} = AppState.score;
        byId('review-correct').textContent = correct;
        byId('review-wrong').textContent = wrong - PracticeHistory.missed;
        byId('review-missed').textContent = PracticeHistory.missed;
        byId('review-accuracy').textContent = grade.textContent;
        const measures = correct || wrong > PracticeHistory.missed ? PracticeHistory.reviewMeasures() : [];
        suggestions.hidden = !measures.length;
        const key = measures.join(',');
        if (options.dataset.measures !== key) {
            options.dataset.measures = key;
            options.replaceChildren(...loopButtons(measures));
        }
        for (const button of options.children) button.disabled = AppState.isPlaying || playbackStartPending;
    }

    function sync() {
        const {mode, looper, score, isPlaying, speedPercent, baseBpm} = AppState;
        syncHistoryControls();
        const loop = hasPlayableScore && looper.enabled ? `${looper.min}–${looper.max}` : '';
        for (const range of loopRanges) {
            if (range.textContent !== loop) range.textContent = loop;
        }
        const loopButton = byId('btn-looper');
        loopButton.title = loop ? 'Loop · Measures ' + loop : 'Loop';
        loopButton.setAttribute('aria-label', loopButton.title);
        loopButton.classList.toggle('is-loop-enabled', !!loop);
        byId('btn-more-loop').classList.toggle('is-loop-enabled', !!loop);
        byId('btn-more').classList.toggle('has-enabled-loop', !!loop);
        byId('session-loop').hidden = !loop;
        status.hidden = !hasPlayableScore;
        byId('btn-play').setAttribute('aria-busy', String(playbackStartPending && !isPlaying));
        if (status.hidden) {
            if (review.matches(':popover-open')) review.hidePopover();
            return;
        }
        const hand = selectedHands();
        const label = modes[mode];
        const tempo = Math.round(AppState.waitTempo?.bpm ?? baseBpm * speedPercent) + ' BPM';
        const setup = [label, hand, tempo, Math.round(speedPercent * 100) + '% speed'];
        if (loop) setup.push('Loop ' + loop);
        byId('session-mode').textContent = label;
        byId('review-setup').textContent = setup.join(' · ');
        status.title = setup.join(' · ') + ' — View practice results';
        const results = score.correct + score.wrong > 0;
        summary.textContent = `${hand} · ${tempo}`;
        reset.disabled = byId('btn-reset').disabled;
        reset.textContent = loop ? 'Reset loop' : 'Reset score';
        updateResults();
        byId('review-hint').textContent = isPlaying ? 'Pause to set a review loop.' : !results
            ? 'Your accuracy will appear after the first graded note.'
            : suggestions.hidden ? 'Reset clears these results and keeps your saved history.'
            : 'Choose a temporary loop, then press Play. Save or return in Loop.';
    }

    function scoreChanged() {
        // Live grading only needs the toolbar percentage unless the review is visible.
        if (!AppState.isPlaying) sync();
        else if (review.matches(':popover-open')) updateResults();
    }
    review.addEventListener('beforetoggle', event => {
        if (event.newState === 'open') {
            hideToolbarPanels(true);
            sync();
        }
    });
    reset.addEventListener('click', () => {
        review.hidePopover();
        byId('btn-reset').click();
    });

    let recentRequest = 0;
    async function refreshRecent() {
        if (AppState.currentScoreData != null) return;
        const version = ++recentRequest;
        try {
            const [scores, folders] = await Promise.all([ScoreLibrary.getRecentScores(3), ScoreLibrary.getAllFolders()]);
            if (recentRequest !== version || AppState.currentScoreData != null) return;
            const list = byId('recent-list');
            list.replaceChildren();
            for (const {id, title, fileName, folderId} of scores) {
                const button = document.createElement('button');
                button.type = 'button';
                const name = document.createElement('span');
                const folder = document.createElement('small');
                name.textContent = title || fileName;
                folder.textContent = folders.find(f => f.id === folderId)?.name || 'Unfiled';
                button.title = name.textContent + ' · ' + folder.textContent;
                button.append(name, folder);
                button.addEventListener('click', () => ScoresUI.openScore({id}));
                list.append(button);
            }
            byId('recent-scores').hidden = !scores.length;
        } catch {
            // No library access is required for Open File or demos.
            byId('recent-scores').hidden = true;
        }
    }

    const keyboard = byId('virtual-keyboard');
    const visible = byId('check-keyboard');
    const showKeyboard = byId('btn-show-keyboard');
    const hideKeyboard = byId('btn-hide-keyboard');
    const size = byId('keyboard-size');
    const lower = byId('keys-lower');
    const higher = byId('keys-higher');
    function updateKeyRange() {
        lower.disabled = keyboard.scrollLeft <= 1;
        higher.disabled = keyboard.scrollLeft + keyboard.clientWidth >= keyboard.scrollWidth - 1;
    }
    function setKeySize() {
        const large = size.value === 'large';
        size.disabled = !visible.checked;
        showKeyboard.hidden = visible.checked;
        keyboard.classList.toggle('large-keys', large);
        lower.hidden = higher.hidden = !large;
        if (!size.disabled) {
            keyboard.scrollLeft = large ? (keyboard.scrollWidth - keyboard.clientWidth) / 2 : 0;
            updateKeyRange();
        }
    }
    function shiftKeys(direction) {
        const step = keyboard.querySelector('.white').offsetWidth;
        keyboard.scrollLeft += direction * Math.max(1, Math.min(7, Math.floor(keyboard.clientWidth / step) - 1)) * step;
    }
    lower.addEventListener('click', () => shiftKeys(-1));
    higher.addEventListener('click', () => shiftKeys(1));
    keyboard.addEventListener('scroll', updateKeyRange);
    new ResizeObserver(updateKeyRange).observe(keyboard);
    size.value = appLocalStorage.getItem('pt_keyboardSize') === 'large' ? 'large' : 'fit';
    size.addEventListener('change', () => {
        appLocalStorage.setItem('pt_keyboardSize', size.value);
        setKeySize();
    });
    // Share the Display preference and return keyboard focus to the opposite action.
    for (const [button, next] of [[hideKeyboard, showKeyboard], [showKeyboard, hideKeyboard]]) {
        button.addEventListener('click', event => {
            visible.click();
            if (event.detail === 0) {
                const target = [next, byId('btn-display'), byId('btn-more')].find(b => b.offsetWidth);
                target?.focus({preventScroll:true});
            }
        });
    }
    visible.addEventListener('change', setKeySize);
    setKeySize();
    function resetKeySize() {
        size.value = 'fit';
        setKeySize();
    }
    window.PracticeUI = {sync, scoreChanged, refreshRecent, resetKeySize, historyChanged};
    refreshRecent();
    updatePracticeSummary();
})();
