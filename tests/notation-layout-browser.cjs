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
        await layout.selectOption('auto-fit');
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
        assert.deepEqual(errors, []);
        console.log('Notation layout passed at desktop and phone widths. Authored system/page breaks, Auto-fit, unmarked scores and persistence verified.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
