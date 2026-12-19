// Run against local-web-server.js in an isolated Chrome profile. No hardware or remote requests.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function checkGuideLinks(page, touch) {
    const state = () => page.evaluate(() => [
        AppState.currentScoreFileName, hasPlayableScore && osmd.cursor.Iterator.CurrentMeasureIndex,
        AppState.score, document.querySelector('#score-stage').className,
        document.querySelector('#check-looper').checked, AppState.ledOutputMode
    ]);
    for (const [button, panel, name, path, heading] of [
        ['#btn-scores', '#scores-panel', 'Open Built-in PDF tools in a new tab', '/README.html#built-in-pdf-tools', '#built-in-pdf-tools'],
        ['#btn-options', '#options-overlay', 'Open the LED setup guide in a new tab', '/docs/LED-Setup.html', 'article h1']
    ]) {
        const before = await state();
        const menu = page.locator(panel + ' .menu-with-guide > details');
        const summary = menu.locator('> summary');
        const link = page.getByRole('link', {name, exact:true});
        if (touch) {
            await page.locator(button).tap();
            await summary.tap();
        } else {
            await page.locator(button).press('Enter');
            await page.locator(panel + '.is-open').waitFor();
            await summary.press('Tab');
            assert(await link.evaluate(a => a.matches(':focus-visible') && getComputedStyle(a).outlineStyle !== 'none'));
        }
        assert.equal(await link.getAttribute('title'), name);
        assert.equal(await link.getAttribute('target'), '_blank');
        assert.equal(await link.getAttribute('rel'), 'noopener');
        // Measure after the drawer's entrance transform has settled.
        await link.click({trial:true});
        const rect = await link.boundingBox();
        assert(rect.width >= 44 && rect.height >= 44, name + ' ' + JSON.stringify(rect));
        assert((await summary.boundingBox()).width >= 44);
        const [guide] = await Promise.all([page.waitForEvent('popup'), touch ? link.tap() : page.keyboard.press('Enter')]);
        await guide.locator(heading).waitFor();
        assert.equal(guide.url(), origin + path);
        assert(await guide.evaluate(() => window.opener === null));
        await guide.close();
        assert(await page.locator(panel + '.is-open').isVisible());
        assert.equal(await menu.evaluate(details => details.open), touch);
        assert.deepEqual(await state(), before);
        if (touch) await summary.tap();
        await page.keyboard.press('Escape');
        await page.locator(panel).waitFor({state:'hidden'});
    }
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1194,height:834}, hasTouch:true});
        page.setDefaultTimeout(15000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.context().route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
            Object.defineProperty(navigator,'platform',{value:'MacIntel'});
            Object.defineProperty(navigator,'maxTouchPoints',{value:5});
            localStorage.setItem('pt_firstRunIntroSeen','true');
        });
        const el = id => page.locator('#' + id);
        const tap = id => el(id).tap();
        const load = async () => {
            await page.evaluate(() => window.__PT_READY__);
            await el('file-input').setInputFiles(path.join(__dirname,'fixtures','grand-staff-repeat.musicxml'));
            await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        };
        const play = el('btn-play'), pause = el('btn-floating-pause'), bar = el('static-menu');
        const hide = el('check-hide-toolbar');
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await checkGuideLinks(page, false); // Keyboard, before a score or LED device is present.
        await load();
        assert(!await hide.isChecked());
        assert(await page.evaluate(() => matchMedia('(pointer:coarse) and (hover:none)').matches));
        await el('pdf-file').setInputFiles(path.join(__dirname,'fixtures','grand-staff-repeat.pdf'));
        await el('pdf-toggle').waitFor();
        await tap('pdf-toggle');
        await page.locator('#pdf-view-menu [data-view="split"]').tap();
        await page.locator('#score-stage.pdf-split').waitFor();
        const loopWidth = async () => (await el('btn-looper').boundingBox()).width;
        const range = el('btn-looper').locator('.loop-range');
        assert.equal(await loopWidth(), (await el('btn-tempo').boundingBox()).width);
        assert.equal(await range.textContent(),'');
        await tap('btn-looper');
        await el('check-looper').check();
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.getElementById('btn-looper').classList.contains('is-loop-enabled'));
        assert.match(await range.textContent(),/\d+–\d+/);
        assert(await loopWidth() > 44);
        await tap('btn-looper');
        await el('check-looper').uncheck();
        await page.keyboard.press('Escape');
        assert.equal(await loopWidth(),44);
        assert.equal(await range.textContent(),'');
        assert.equal(await el('btn-more-loop').locator('.loop-range').textContent(),'');
        await tap('btn-looper');
        await el('check-looper').check();
        await page.keyboard.press('Escape');
        // Reserve the maximum toolbar content with a companion file and a four-digit loop.
        await page.evaluate(() => {
            document.querySelector('#btn-looper .loop-range').textContent = '1001–1100';
        });
        const order = ['transpose','help','display','sound','tempo','loop'];
        const tablets = [[1194,0,834],[834,4,1194],[1366,0,1024],[1024,0,1366],[1376,0,1032],[1032,0,1376]];
        for (const [width,n,height=834] of [...tablets,[1440,0],[1050,0],[990,0],[989,2],[940,2],[939,3],
            [890,3],[889,4],[770,4],[769,5],[730,5],[729,6],[690,6],[621,6],[620,6],[390,6],[320,6]]) {
            await page.setViewportSize({width,height});
            await page.waitForFunction(n => document.querySelectorAll('#more-popup button:not([hidden])').length === n,n);
            assert.deepEqual(await page.locator('#more-popup button:not([hidden])').evaluateAll(buttons =>
                buttons.map(b => b.dataset.tool).sort()), order.slice(0,n).sort());
            assert.equal(await el('btn-more').isVisible(), n > 0);
            if (n < 6) {
                assert(await loopWidth() > 44);
                assert(await el('btn-looper').evaluate(b => b.scrollWidth <= b.clientWidth));
            }
            assert.equal(await el('session-loop').isVisible(), n === 6);
            assert.equal((await bar.boundingBox()).height, width <= 620 ? 106 : 66, 'Toolbar height at ' + width);
            assert(await bar.locator('button:visible').evaluateAll(buttons => buttons.every(b => {
                const r = b.getBoundingClientRect();
                return r.left >= 0 && r.right <= innerWidth && r.width >= 44 && r.height >= 44 &&
                    document.elementFromPoint(r.x+r.width/2, r.y+r.height/2) === b;
            })), 'Touch target at ' + width);
        }
        await checkGuideLinks(page, true); // 320px touch, with Split view and a loop still active.
        await el('btn-more').press('Enter');
        await page.locator('#more-popup.is-open').waitFor();
        assert(await page.locator('#more-popup button:visible').evaluateAll(buttons =>
            buttons.length === 6 && buttons.every(b => b.offsetHeight >= 44)));
        await el('btn-more-display').press('Enter');
        await page.locator('#display-popup.is-open').waitFor();
        await page.setViewportSize({width:1194,height:834});
        await page.keyboard.press('Escape');
        assert(await el('btn-display').evaluate(b => document.activeElement === b));
        await page.locator('#display-popup').waitFor({state:'hidden'});
        await tap('btn-display');
        await hide.check();
        assert(!await el('check-fullscreen-on-play').isChecked());
        // Rotate a loaded Split view. Use taps for the menu, transport and floating control.
        for (const [width,n,height] of tablets) {
            await page.setViewportSize({width,height});
            await page.waitForFunction(() => !scoreRenderWidthChanged());
            if (n) {
                await tap('btn-more');
                await page.locator('#more-popup.is-open').waitFor();
                assert(await page.locator('#more-popup button:visible').evaluateAll(buttons =>
                    buttons.length === 4 && buttons.every(b => b.offsetHeight >= 44)));
                await tap('btn-more-display');
            } else if (!await page.locator('#display-popup.is-open').count()) await tap('btn-display');
            await page.locator('#display-popup.is-open').waitFor();
            const theme = Math.max(width,height) === 1194 ? 'light' : Math.max(width,height) === 1366 ? 'soft-light' : 'dark';
            await el('appearance').selectOption(theme);
            await page.waitForFunction(expected => {
                const result = getComputedStyle(document.getElementById('practice-status'));
                return document.documentElement.dataset.appearance === expected &&
                    [...document.querySelectorAll('#btn-scores,#pdf-toggle,#btn-practice,#btn-options')].every(b => {
                        const style = getComputedStyle(b);
                        return style.backgroundColor === result.backgroundColor && style.color === result.color &&
                            style.borderTopColor === result.borderTopColor;
                    }) &&
                    [...document.querySelectorAll('#btn-reset,#btn-tempo,#btn-audio,#btn-transpose,#btn-help')].every(b => {
                        const style = getComputedStyle(b);
                        return style.borderTopColor === result.borderTopColor && style.backgroundColor === 'rgba(0, 0, 0, 0)';
                    });
            },theme);
            await play.tap();
            await pause.waitFor();
            assert(await bar.isHidden());
            assert(await pause.evaluate(b => {
                const r = b.getBoundingClientRect();
                return r.height >= 44 && r.width >= 44 && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2) === b;
            }));
            await pause.tap();
            assert(await bar.isVisible() && await pause.isHidden());
            assert(await page.locator('#score-stage.pdf-split').isVisible());
        }
        await page.setViewportSize({width:1194,height:834});
        await page.reload();
        await load();
        assert(await hide.isChecked());
        await tap('btn-looper');
        await el('check-looper').uncheck();
        await tap('btn-reset');
        await play.press('Enter');
        await pause.waitFor();
        assert(await bar.isHidden() && await page.evaluate(() => AppState.countInActive));
        assert(await pause.evaluate(b => b === document.activeElement));
        await pause.press('Enter');
        assert(await play.evaluate(b => b === document.activeElement));
        assert(await bar.isVisible() && await pause.isHidden());
        await tap('btn-tempo');
        await el('check-play-countin').uncheck();
        await el('check-resume-countin').uncheck();
        const area = () => el('score-stage').evaluate(e => e.clientHeight);
        for (const mode of ['wait','follow','realtime']) {
            await tap('btn-practice');
            await el('mode-'+mode).check();
            await tap('btn-reset');
            const before = await area();
            await play.tap();
            await pause.waitFor();
            await page.waitForFunction(() => AppState.expectedNotes.length > 0);
            assert(await bar.isHidden());
            assert.equal(await area(),before + 66);
            assert(await pause.evaluate(b => {
                const r = b.getBoundingClientRect();
                return r.right <= document.getElementById('btn-score-fullscreen').getBoundingClientRect().left &&
                    document.elementFromPoint(r.x+r.width/2,r.y+r.height/2) === b;
            }));
            const position = () => page.evaluate(() => [osmd.cursor.Iterator.CurrentMeasureIndex, AppState.score]);
            const cue = await position();
            await pause.tap();
            assert.deepEqual(await position(),cue);
            assert(!await page.evaluate(() => AppState.isPlaying));
            assert.equal(await area(),before);
            assert(await play.isVisible() && await pause.isHidden());
        }
        await play.tap();
        await pause.waitFor();
        await page.waitForFunction(() => !AppState.isPlaying && osmd.cursor.Iterator.EndReached);
        assert(await bar.isVisible() && await pause.isHidden());
        await tap('btn-display');
        await hide.uncheck();
        await play.tap();
        await page.waitForFunction(() => AppState.isPlaying);
        assert.equal(await play.getAttribute('aria-label'),'Pause');
        assert(await bar.isVisible() && await pause.isHidden());
        await play.tap();
        assert.deepEqual(errors, []);
        console.log('Icon toolbar, contextual guides, breakpoint transitions, touch, focus, saved visibility, count-in, three modes and completion passed.');
    } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
