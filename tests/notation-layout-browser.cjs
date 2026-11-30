const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/wide-measure.musicxml'), 'utf8');

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort());
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined });
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
        });
        const layout = page.getByLabel('Notation layout');
        const spacing = page.getByLabel('Note spacing');
        async function openDisplay() {
            await page.locator('#btn-more').click();
            await page.locator('#btn-more-display').click();
            assert(await layout.isVisible());
        }
        async function openScore(xml, name) {
            await page.locator('#file-input').setInputFiles({
                name, mimeType: 'application/xml', buffer: Buffer.from(xml)
            });
            await page.waitForFunction(name => AppState.currentScoreFileName === name && osmd.GraphicSheet?.MeasureList.length === 3, name);
        }
        const staffRows = () => page.evaluate(() => osmd.GraphicSheet.MeasureList.map(
            measure => measure[0].PositionAndShape.AbsolutePosition.y));

        await page.goto(origin);
        await openDisplay();
        assert.equal(await layout.inputValue(), 'auto-fit');
        assert.equal(await spacing.inputValue(), 'standard');
        const withBreaks = fixture.replace('<measure number="3">', '<measure number="3"><print new-system="yes"/>');
        await openScore(withBreaks, 'both-breaks.musicxml');
        if (!await layout.isVisible()) await openDisplay();
        const auto = await staffRows();
        assert.equal(new Set(auto).size, 1);
        await layout.selectOption('score-breaks');
        const marked = await staffRows();
        assert(marked[0] < marked[1] && marked[1] < marked[2]);
        await layout.selectOption('auto-fit');
        assert.deepEqual(await staffRows(), auto);
        await layout.selectOption('score-breaks');
        await page.reload();
        await openDisplay();
        assert.equal(await layout.inputValue(), 'score-breaks');
        await openScore(withBreaks, 'reopened.musicxml');
        assert.deepEqual(await staffRows(), marked);

        await page.locator('#mode-wait').evaluate(input => input.click());
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length === 2);
        await page.evaluate(() => triggerVirtualKey(60, true, 'ui'));
        await openDisplay();
        await layout.selectOption('single-line');
        await spacing.selectOption('compact');
        await layout.selectOption('auto-fit');
        await spacing.selectOption('standard');
        assert.deepEqual(await staffRows(), auto);
        assert(await page.evaluate(() => {
            const target = AppState.expectedNotes.find(note => note.midi === 60);
            const marker = AppState.correctFeedbackHistory.find(note => note.midi === 60);
            return AppState.isPlaying && AppState.score.correct === 1 && target?.hit &&
                target.anchor && marker?.anchor === target.anchor;
        }), 'A partially played chord and its feedback survive the layout switch');
        await page.evaluate(() => {
            triggerVirtualKey(60, false, 'ui');
            triggerVirtualKey(48, true, 'ui');
            triggerVirtualKey(48, false, 'ui');
        });
        await page.waitForFunction(() => AppState.expectedNotes.some(note => note.midi === 62));
        assert.equal(await page.evaluate(() => AppState.score.correct), 2);
        await page.locator('#btn-play').click();
        if (!await layout.isVisible()) await openDisplay();
        await layout.selectOption('score-breaks');

        await openScore(fixture.replace('<print new-page="yes"/>', ''), 'no-breaks.musicxml');
        assert.deepEqual(await staffRows(), auto);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        if (!await layout.isVisible()) await openDisplay();
        const bounds = await layout.boundingBox();
        assert(bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.y >= 0 && bounds.y + bounds.height <= 844);
        const narrow = await staffRows();
        await layout.selectOption('auto-fit');
        assert.deepEqual(await staffRows(), narrow);

        await layout.selectOption('single-line');
        assert.equal(new Set(await staffRows()).size, 1);
        assert(new Set(narrow).size > 1, 'The same score wraps in Auto-fit');
        const noteGap = () => page.evaluate(() => {
            const entries = osmd.GraphicSheet.MeasureList[0][0].staffEntries;
            return entries[1].PositionAndShape.AbsolutePosition.x - entries[0].PositionAndShape.AbsolutePosition.x;
        });
        const standard = await noteGap();
        await spacing.selectOption('compact');
        assert(await noteGap() < standard);
        await spacing.selectOption('spacious');
        assert(await noteGap() > standard);
        assert.equal(await page.locator('#val-zoom').inputValue(), '100');
        await page.reload();
        await openDisplay();
        assert.equal(await layout.inputValue(), 'single-line');
        assert.equal(await spacing.inputValue(), 'spacious');
        const repeated = withBreaks.replace(/<\/measure>(\s*<\/part>)/,
            '<barline location="right"><repeat direction="backward"/></barline></measure>$1');
        await openScore(repeated, 'single-line-repeat.musicxml');
        assert.equal(new Set(await staffRows()).size, 1);
        const scroll = page.locator('#music-area');
        const left = () => scroll.evaluate(el => el.scrollLeft);
        const trace = () => page.evaluate(() => {
            const area = document.getElementById('music-area');
            const samples = [];
            const beginBeat = CompanionPDF.beginBeat;
            CompanionPDF.beginBeat = (...args) => {
                beginBeat(...args);
                samples.push({ bar: AppState.currentExpectedContext.measureIndex, left: area.scrollLeft, top: area.scrollTop });
            };
            window.notationSamples = samples;
        });
        await trace();
        for (const mode of ['wait', 'follow', 'realtime']) {
            await page.locator('#mode-' + mode).evaluate(input => input.click());
            await page.locator('#btn-reset').click();
            await page.evaluate(() => { notationSamples.length = 0; });
            await page.locator('#btn-play').click();
            if (mode !== 'realtime') {
                for (let event = 0; event < 10; event++) {
                    await page.waitForFunction(index => notationSamples.length > index, event);
                    await page.evaluate(() => {
                        for (const note of AppState.expectedNotes.filter(note => !note.hit)) {
                            triggerVirtualKey(note.midi, true, 'ui');
                            triggerVirtualKey(note.midi, false, 'ui');
                        }
                    });
                }
            }
            await page.waitForFunction(() => notationSamples.length >= 11);
            const samples = await page.evaluate(() => notationSamples.slice(0, 11));
            await page.locator('#btn-play').click();
            assert.deepEqual(samples.map(s => s.bar), [0,0,0,0,0,0,0,0,1,2,0], mode);
            assert.equal(new Set(samples.slice(0,8).map(s => s.left)).size, 1, mode + ' holds the wide bar still');
            assert.equal(new Set(samples.map(s => s.top)).size, 1, mode + ' holds the staff at the same height');
            assert(samples[8].left > samples[7].left, mode + ' reveals the next bar');
            assert.equal(samples[9].left, samples[8].left, mode + ' keeps the next visible bar still');
            assert.equal(samples[10].left, samples[0].left, mode + ' follows the repeat back');
        }
        await page.locator('#mode-wait').evaluate(input => input.click());
        await page.locator('#btn-reset').click();
        await openDisplay();
        await page.locator('#check-autoscroll').uncheck();
        await scroll.evaluate(el => { el.scrollLeft = 50; });
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length === 2);
        assert.equal(await left(), 50, 'Auto Scroll off preserves the manual pan');
        await openDisplay();
        await page.locator('#check-autoscroll').check();
        assert(await left() > 50, 'Re-enabling Auto Scroll reveals the current bar');
        await page.locator('#btn-play').click();
        await page.locator('#mode-realtime').evaluate(input => input.click());
        await page.locator('#btn-more').click();
        await page.locator('#btn-more-loop').click();
        await page.locator('#val-loop-max').fill('1');
        await page.locator('#val-loop-max').press('Tab');
        await page.locator('#check-looper').check();
        await page.locator('#check-loop-countin').uncheck();
        await page.locator('#btn-reset').click();
        await page.evaluate(() => { notationSamples.length = 0; });
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => notationSamples.length > 0);
        await scroll.evaluate(el => { el.scrollLeft = 220; });
        await page.waitForFunction(() => notationSamples.length >= 9);
        const loop = await page.evaluate(() => notationSamples.slice(0, 9));
        assert(loop.every(sample => sample.bar === 0));
        assert.equal(loop[7].left, 220, 'Manual pan is respected until the barline');
        assert.equal(loop[8].left, loop[0].left, 'A one-bar loop reveals its start again');
        await page.locator('#btn-play').click();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        assert(await scroll.evaluate(area => {
            const cursor = osmd.cursor.cursorElement.getBoundingClientRect();
            const pane = area.getBoundingClientRect();
            return cursor.top < pane.top + area.clientHeight && cursor.bottom > pane.top;
        }), 'The staff is visible in a short landscape viewport');
        assert.deepEqual(errors, []);
        console.log('Notation layout and spacing passed at desktop and phone widths, including barline scrolls in all three practice modes, repeats, loops and manual panning.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
