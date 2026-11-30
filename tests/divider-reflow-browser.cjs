const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ viewport: { width: 3440, height: 1440 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined });
        });
        await page.goto(origin);
        await page.evaluate(async () => {
            const score = (await ScoreLibrary.getDemoScores()).find(s => s.title === 'Moonlight Sonata 1st Movement');
            await loadScoreIntoApp(score.rawData, score);
        });
        await page.locator('#pdf-file').setInputFiles(path.join(__dirname, 'fixtures/wide-measure.pdf'));
        await page.locator('#pdf-view').waitFor();
        await page.locator('#pdf-toggle').click();
        await page.locator('[data-view="split"]').click();
        const report = [];
        for (const layout of ['auto-fit', 'single-line']) {
            await page.locator('#btn-more').click();
            await page.locator('#btn-more-display').click();
            await page.getByLabel('Notation layout').selectOption(layout);
            await page.evaluate(() => {
                hideToolbarPanels();
                const start = performance.now();
                resizePracticeNotation();
                window.fullReflowMs = performance.now() - start;
                const iterator = osmd.cursor.Iterator;
                buildExpectedNotesFromEntries(iterator.CurrentVoiceEntries,
                    iterator.CurrentMeasureIndex, iterator.currentTimeStamp.RealValue);
                const target = AppState.expectedNotes[0];
                target.hit = true;
                window.dividerBefore = {
                    svg: GeometryEngine.getSvg(), target, anchor: target.anchor,
                    iterator, score: JSON.stringify(AppState.score),
                    renders: osmd.EngravingRules.RenderCount
                };
                const divider = document.getElementById('pdf-divider');
                divider.addEventListener('pointerup', () => {
                    const start = performance.now();
                    requestAnimationFrame(() => {
                        window.dividerMs = performance.now() - start;
                    });
                }, { once: true, capture: true });
                window.dividerMs = null;
            });
            const divider = page.locator('#pdf-divider');
            const box = await divider.boundingBox();
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.down();
            await page.mouse.move(box.x + (layout === 'auto-fit' ? 250 : -250), box.y + box.height / 2, { steps: 8 });
            await page.mouse.up();
            await page.waitForFunction(() => dividerMs !== null);
            const result = await page.evaluate(() => ({
                ms: dividerMs,
                fullReflowMs,
                renders: osmd.EngravingRules.RenderCount - dividerBefore.renders,
                sameSvg: GeometryEngine.getSvg() === dividerBefore.svg,
                sameAnchor: AppState.expectedNotes[0].anchor === dividerBefore.anchor,
                intact: AppState.expectedNotes[0] === dividerBefore.target &&
                    dividerBefore.target.hit && osmd.cursor.Iterator === dividerBefore.iterator &&
                    JSON.stringify(AppState.score) === dividerBefore.score,
                widthRecorded: !scoreRenderWidthChanged()
            }));
            assert(result.intact && result.widthRecorded);
            assert.equal(result.renders, layout === 'single-line' ? 0 : 1);
            if (layout === 'single-line') assert(result.sameSvg && result.sameAnchor);
            report.push({ layout, ...result });
        }
        assert.deepEqual(errors, []);
        console.log(JSON.stringify(report, null, 2));
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
