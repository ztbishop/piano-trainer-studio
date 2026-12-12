// Presentation only. The trainer owns grading, resetting and starting another attempt.
(() => {
    const byId = id => document.getElementById(id);
    const status = byId('practice-status');
    const review = byId('practice-review');
    const retry = byId('retry-practice');
    const summary = byId('session-detail');
    const grade = byId('live-score');

    function updateResults() {
        const {correct, wrong} = AppState.score;
        byId('review-correct').textContent = correct;
        byId('review-wrong').textContent = wrong;
        byId('review-accuracy').textContent = grade.textContent;
    }

    function sync() {
        const {mode, practice, looper, score, isPlaying, speedPercent, baseBpm} = AppState;
        status.hidden = !hasPlayableScore;
        byId('btn-play').setAttribute('aria-busy', String(playbackStartPending && !isPlaying));
        if (status.hidden) {
            if (review.matches(':popover-open')) review.hidePopover();
            return;
        }
        const hand = practice.left && practice.right ? 'Both' : practice.left ? 'Left' : practice.right ? 'Right' : 'Listen';
        const label = mode === 'follow' ? 'Follow' : mode === 'wait' ? 'Wait' : 'Realtime';
        const loop = byId('check-looper').checked ? `${looper.min}–${looper.max}` : '';
        const tempo = `${Math.round(baseBpm * speedPercent)} BPM`;
        const setup = [label, hand, tempo, Math.round(speedPercent * 100) + '% speed'];
        if (loop) setup.push('Loop ' + loop);
        byId('session-mode').textContent = label;
        byId('review-setup').textContent = setup.join(' · ');
        status.title = setup.join(' · ') + ' — View practice results';
        const results = score.correct + score.wrong > 0;
        summary.textContent = !isPlaying && results
            ? `✓ ${score.correct}  × ${score.wrong}  ▾`
            : `${hand} · ${loop ? '↻ ' + loop : tempo} ▾`;
        retry.disabled = isPlaying || playbackStartPending || !results;
        retry.textContent = loop ? 'Retry loop' : 'Retry score';
        byId('review-hint').textContent = isPlaying ? 'Pause to retry.' : results
            ? 'Retry starts a fresh attempt and clears these results.'
            : 'Your accuracy will appear after the first graded note.';
        updateResults();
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
    retry.addEventListener('click', () => {
        if (retry.disabled) return;
        review.hidePopover();
        byId('btn-reset').click();
        byId('btn-play').click();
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
    const size = byId('keyboard-size');
    const lower = byId('keys-lower');
    const higher = byId('keys-higher');
    function updateKeyRange() {
        lower.disabled = keyboard.scrollLeft <= 1;
        higher.disabled = keyboard.scrollLeft + keyboard.clientWidth >= keyboard.scrollWidth - 1;
    }
    function setKeySize() {
        const large = size.value === 'large';
        size.disabled = !byId('check-keyboard').checked;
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
    byId('check-keyboard').addEventListener('change', setKeySize);
    setKeySize();
    function resetKeySize() {
        size.value = 'fit';
        setKeySize();
    }
    window.PracticeUI = {sync, scoreChanged, refreshRecent, resetKeySize};
    refreshRecent();
    sync();
})();
