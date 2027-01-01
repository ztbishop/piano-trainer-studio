const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function openTrainer(browser, options, errors) {
    const page = await browser.newPage(options);
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await page.addInitScript(() => Object.defineProperty(navigator, 'requestMIDIAccess', { value:undefined }));
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    return page;
}

async function checkCompactMenus(browser, errors) {
    const page = await openTrainer(browser, { viewport: {width:320, height:760} }, errors);
    const el = id => page.locator('#' + id);
    const click = id => el(id).click();
    const expand = id => el(id).locator(':scope > summary').click();
    const checkPlaybackRow = async () => {
        const labels = el('practice-popup').getByText('App plays', {exact:true}).filter({visible:true});
        assert.equal(await labels.count(), 1, 'Show only the current mode’s App plays row');
    };
    const fits = async id => assert(await el(id).evaluate(node => {
        const r = node.getBoundingClientRect();
        return r.x >= 0 && r.right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1;
    }), id + ' fits at 320px');
    await click('btn-practice');
    await el('mode-realtime').check();
    await checkPlaybackRow();
    await el('enable-staff-rh').uncheck();
    await el('mode-follow').check();
    await checkPlaybackRow();
    assert(await el('follow-hand-right').isChecked());
    assert(await el('practice-lh').isHidden());
    assert(!await el('check-follow-dynamic').isChecked());
    assert.match(await el('practice-wait-note').innerText(), /Left hand/);
    await el('follow-hand-left').check();
    assert.match(await el('practice-wait-note').innerText(), /Right hand/);
    await el('follow-hand-both').check();
    assert.match(await el('practice-wait-note').innerText(), /enabled accompaniment/);
    assert.equal(await page.locator('input[name="follow-hand"]:checked').count(), 1);
    await el('check-follow-dynamic').check();
    const boxes = async () => [await el('follow-hand-both').boundingBox(), await el('check-follow-dynamic').boundingBox()];
    const [mobileHands, mobileTempo] = await boxes();
    assert(mobileTempo.y > mobileHands.y, 'Tempo wraps below the hand choices at 320px');
    await page.setViewportSize({width:1280,height:820});
    const [wideHands, wideTempo] = await boxes();
    assert(Math.abs(wideTempo.y - wideHands.y) < 10 && wideTempo.x > wideHands.x);
    await page.setViewportSize({width:320,height:760});
    await el('follow-hand-right').check();
    assert.match(await el('practice-wait-note').innerText(), /Left hand/);
    await el('mode-wait').check();
    assert(await el('check-follow-dynamic').isHidden());
    await checkPlaybackRow();
    assert(await el('enable-staff-rh').isHidden());
    assert.match(await el('practice-wait-note').innerText(), /off/i);
    assert(await el('check-feedback').isHidden());
    await expand('practice-feedback');
    await el('check-feedback').uncheck();
    await page.waitForFunction(() => !document.getElementById('practice-feedback-summary').textContent.includes('Staff'));
    await fits('practice-popup');
    await el('mode-realtime').check();
    await checkPlaybackRow();
    assert(await el('enable-staff-rh').isVisible());
    assert(!await el('enable-staff-rh').isChecked(), 'mode changes preserve the Realtime playback choice');
    await click('btn-options');
    assert(await el('midi-in').isVisible());
    for (const id of ['settings-led','settings-backup','settings-advanced']) await expand(id);
    for (const id of ['led-output-mode','btn-import-settings','btn-reset-preferences']) assert(await el(id).isVisible());
    await fits('options-overlay');
    await click('btn-more');
    await click('btn-more-audio');
    assert(await el('slider-piano-vol').isVisible());
    assert(await el('slider-midiout-vol').isHidden());
    await page.locator('.routing-options > summary').first().click();
    await expand('playback-sound');
    assert(await el('enable-hand-staves').isVisible());
    assert(await el('check-expressive-playback').isVisible());
    assert(await el('check-expressive-playback').isChecked());
    assert(await el('check-staff-dynamics').isVisible());
    assert(await el('check-staff-dynamics').isDisabled(), 'No score to associate with staff dynamics');
    assert.match(await el('expressive-playback-note').innerText(), /Layered pianos.*tone/);
    await fits('audio-popup');
    await click('btn-more');
    await click('btn-more-tempo');
    assert(await el('check-play-countin').isChecked());
    assert(await el('check-resume-countin').isChecked());
    // Measure both controls in the same frame while the menu slides into place.
    const [playY, resumeY] = await page.locator('.tempo-count-in input').evaluateAll(
        controls => controls.map(input => input.getBoundingClientRect().y));
    assert(Math.abs(playY - resumeY) < 1, 'Count-in choices fit on one line');
    await el('check-metronome').check();
    await expand('metronome-options');
    await fits('tempo-popup');
    const toggle = await page.locator('.metro-enable').boundingBox();
    const label = await el('tempo-metro-volume-label').boundingBox();
    assert(toggle.x + toggle.width < label.x, 'Metronome and Volume labels do not overlap');
    await el('check-metronome').uncheck();
    assert(await el('metronome-options').isVisible());
    assert(await el('slider-metro-vol').isEnabled());
    await el('check-play-countin').uncheck();
    await el('check-resume-countin').uncheck();
    assert(await el('metronome-options').isHidden());
    assert(await el('slider-metro-vol').isDisabled());
    await page.close();
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const errors = [];
        await checkCompactMenus(browser, errors);
        const page = await openTrainer(browser, { viewport: {width:1280, height:800} }, errors);
        const el = id => page.locator('#' + id);
        const samples = () => page.evaluate(() => performance.getEntriesByType('resource')
            .filter(entry => entry.name.includes('/audio/salamander')).length);
        assert.equal(await el('piano-quality').inputValue(), 'enhanced');
        assert(await el('welcome-open').isVisible());
        assert(await el('btn-play').isDisabled() && await el('btn-reset').isDisabled());
        await el('btn-practice').press('Enter');
        await page.waitForFunction(() => document.querySelector('#practice-popup').contains(document.activeElement));
        await page.keyboard.press('Escape');
        assert(await el('btn-practice').evaluate(b => b === document.activeElement));
        for (const [width, height] of [[1440,850],[1280,800],[768,800],[844,390],[568,320],[390,800],[320,800]]) {
            await page.setViewportSize({width, height});
            const keys = await el('virtual-keyboard').boundingBox();
            const close = await el('btn-hide-keyboard').boundingBox();
            assert.equal(keys.width, width, 'Fit all keys uses the full width');
            assert.equal(close.x + close.width, width);
            assert(close.y <= keys.y && close.y + close.height > keys.y);
            const reachable = await page.locator('#virtual-keyboard .key').evaluateAll(keys =>
                keys.filter(key => {
                    const r = key.getBoundingClientRect();
                    return key.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height * .85));
                }).length);
            assert.equal(reachable, 88, 'key targets at width ' + width);
        }
        assert.equal(await samples(), 0);
        await el('welcome-demo').click();
        await page.getByText('Bach Musette in D BWV anh 126', {exact:true}).first().click();
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads && pianoSampler.active === 'enhanced');
        assert.equal(await samples(), 120);
        await page.setViewportSize({width:1280, height:800});
        const hide = el('btn-hide-keyboard');
        const show = el('btn-show-keyboard');
        assert.equal(await page.locator('#static-menu [aria-controls="virtual-keyboard-container"]').count(), 0);
        assert(await hide.isVisible() && await show.isHidden());
        await hide.press('Enter');
        assert(await show.evaluate(b => b === document.activeElement));
        await show.press('Enter');
        assert(await hide.evaluate(b => b === document.activeElement));
        await el('btn-tempo').click();
        await el('val-speed').fill('80');
        await el('val-speed').press('Tab');
        assert.equal(await el('btn-tempo').getAttribute('aria-label'), 'Tempo');
        assert.match(await el('session-detail').innerText(), /96 BPM/);
        await page.keyboard.press('Escape');
        await el('btn-looper').click();
        await el('check-looper').check();
        await el('val-loop-max').fill('2');
        await el('val-loop-max').press('Tab');
        await page.waitForFunction(() => document.querySelector('#btn-looper .loop-range').textContent === '1–2');
        assert(await el('session-loop').isHidden());
        assert.match(await el('session-detail').innerText(), /96 BPM/);
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:700, height:390});
        assert(await el('session-loop').isVisible());
        const area = () => el('music-area').evaluate(n => n.clientHeight);
        const before = await area();
        await hide.click();
        assert(await show.isVisible() && await hide.isHidden());
        assert(await area() > before && !await el('check-keyboard').isChecked());
        await el('btn-more').click();
        assert.equal(await el('btn-more-tempo').innerText(), 'Tempo');
        assert.match(await el('btn-more-loop').innerText(), /1–2/);
        await el('btn-more-display').click();
        await el('check-keyboard').check();
        assert(await hide.isVisible() && await show.isHidden());
        assert.equal(await area(), before);
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:320, height:800});
        await el('btn-practice').click();
        await el('mode-wait').check();
        await el('btn-more').click();
        await el('btn-more-loop').click();
        await el('check-looper').uncheck();
        await el('session-loop').waitFor({state:'hidden'});
        assert.equal(await page.locator('#btn-more-loop .loop-range').textContent(), '');
        await el('check-looper').check();
        await el('session-loop').waitFor();
        const nav = el('static-menu');
        const top = (await nav.boundingBox()).height;
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length);
        assert.equal((await nav.boundingBox()).height, top);
        assert.equal(await el('session-mode').innerText(), 'Wait');
        const key = await page.locator('.key[data-midi="60"]').boundingBox();
        await page.mouse.click(key.x + key.width / 2, key.y + key.height * .85);
        await page.waitForFunction(() => AppState.score.wrong === 1);
        await el('btn-play').click();
        assert.match(await el('session-detail').innerText(), /96 BPM/);
        assert(await el('session-loop').isVisible());
        await el('practice-status').click();
        assert.match(await el('review-setup').innerText(), /96 BPM · 80% speed · Loop 1–2/);
        assert.equal(await el('review-accuracy').innerText(), '0%');
        assert.equal(await el('review-wrong').innerText(), '1');
        assert.equal(await el('reset-practice').innerText(), 'Reset loop');
        await el('reset-practice').click();
        assert.deepEqual(await page.evaluate(() => [AppState.isPlaying, playbackStartPending,
            AppState.score.wrong, osmd.cursor.Iterator.CurrentMeasureIndex]), [false,false,0,0]);
        assert(await el('check-looper').isChecked());
        assert.equal(await samples(), 120);
        await el('btn-reset').click();
        await el('btn-more').click();
        await el('btn-more-display').click();
        await el('keyboard-size').selectOption('large');
        await page.keyboard.press('Escape');
        const lower = await el('keys-lower').boundingBox();
        const higher = await el('keys-higher').boundingBox();
        const close = await hide.boundingBox();
        assert.equal(lower.width, higher.width);
        assert(close.y + close.height <= higher.y, 'close button leaves the right arrow clear');
        const offset = () => el('virtual-keyboard').evaluate(element => element.scrollLeft);
        const center = await offset();
        await el('keys-higher').click();
        assert(await offset() > center);
        await el('keys-lower').click();
        assert.equal(await offset(), center);
        await page.setViewportSize({width:844, height:390});
        await hide.click();
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.equal(await el('keyboard-size').inputValue(), 'large');
        assert(await show.isVisible() && !await el('check-keyboard').isChecked());
        assert(await el('virtual-keyboard').isHidden());
        await show.click();
        assert(await el('check-keyboard').isChecked() && await show.isHidden());
        assert(await el('keys-higher').isVisible());
        // Chrome may redirect a touch to a nearby button even when elementFromPoint returns the key.
        const touch = await openTrainer(browser, { viewport: {width:568, height:320}, hasTouch:true }, errors);
        await touch.evaluate(() => {
            window.keyTaps = [];
            document.addEventListener('pointerdown', e => window.keyTaps.push(e.target.dataset.midi), true);
        });
        for (const midi of [106,108]) {
            const key = await touch.locator('.key[data-midi="' + midi + '"]').boundingBox();
            await touch.touchscreen.tap(key.x + key.width / 2, key.y + key.height * .85);
            assert.equal(await touch.evaluate(() => window.keyTaps.at(-1)), String(midi));
        }
        await touch.locator('#btn-hide-keyboard').tap();
        await touch.locator('#btn-show-keyboard').waitFor({state:'visible'});
        console.log('Welcome, keyboard focus, 88 key targets, touch near close, deferred samples, mobile controls, loop results and keyboard sizing passed.');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
