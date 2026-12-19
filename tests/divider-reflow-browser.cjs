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
        await page.evaluate(() => window.__PT_READY__);
        const demo = process.env.PT_DIVIDER_DEMO;
        const title = demo || 'Wide measure study';
        // Keep a long two-staff score and a two-note opening for held-key checks.
        const fixture = require('node:fs').readFileSync(path.join(__dirname, 'fixtures/wide-measure.musicxml'), 'utf8');
        const measures = await page.evaluate(async ({demo, fixture, title}) => {
            let score;
            if (demo) {
                score = (await ScoreLibrary.getDemoScores()).find(s => s.title === demo);
                if (!score) throw new Error('Unknown demo ' + demo);
            } else {
                const doc = new DOMParser().parseFromString(fixture, 'application/xml');
                const part = doc.querySelector('part');
                const opening = part.querySelector('measure');
                part.replaceChildren(opening);
                const bar = opening.cloneNode(true);
                bar.querySelector('attributes').remove();
                bar.querySelector('direction').remove();
                for (let number = 2; number <= 69; number++) {
                    bar.setAttribute('number', number);
                    part.append(bar.cloneNode(true));
                }
                score = {title, fileName:'wide-measure.musicxml', fileType:'musicxml',
                    rawData:new XMLSerializer().serializeToString(doc)};
            }
            await loadScoreIntoApp(score.rawData, score);
            return osmd.Sheet.SourceMeasures.length;
        }, {demo, fixture, title});
        if (!demo) assert.equal(measures, 69);
        await page.locator('#pdf-file').setInputFiles(path.join(__dirname, 'fixtures/wide-measure.pdf'));
        await page.locator('#pdf-view').waitFor();
        await page.locator('#pdf-toggle').click();
        await page.locator('[data-view="split"]').click();
        const report = [];
        for (const layout of ['auto-fit', 'single-line']) {
            await page.locator('#btn-display').click();
            const notation = page.getByLabel('Notation layout');
            if (!await notation.isVisible()) await page.locator('#display-layout > summary').click();
            await notation.selectOption(layout);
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
                        window.firstFrameMs = performance.now() - start;
                        window.firstFrameWidth = document.getElementById('music-area').offsetWidth;
                        window.firstFrameRenders = osmd.EngravingRules.RenderCount - dividerBefore.renders;
                        function settled() {
                            if (scoreRenderWidthChanged()) requestAnimationFrame(settled);
                            else window.dividerMs = performance.now() - start;
                        }
                        settled();
                    });
                }, { once: true, capture: true });
                window.dividerMs = null;
            });
            const divider = page.locator('#pdf-divider');
            const box = await divider.boundingBox();
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.down();
            await page.mouse.move(box.x + (layout === 'auto-fit' ? 250 : -250), box.y + box.height / 2, { steps: 8 });
            assert.equal(await page.evaluate(() => osmd.EngravingRules.RenderCount - dividerBefore.renders), 0);
            await page.mouse.up();
            await page.waitForFunction(() => dividerMs !== null);
            const result = await page.evaluate(() => ({
                firstFrameMs, firstFrameRenders, settledMs: dividerMs, fullReflowMs,
                panesResized: firstFrameWidth === document.getElementById('music-area').offsetWidth,
                renders: osmd.EngravingRules.RenderCount - dividerBefore.renders,
                sameSvg: GeometryEngine.getSvg() === dividerBefore.svg,
                sameAnchor: AppState.expectedNotes[0].anchor === dividerBefore.anchor,
                currentAnchor: !!dividerBefore.target.anchor && dividerBefore.target.anchor ===
                    GeometryEngine.getNoteAnchor(dividerBefore.target.sourceNotes[0], dividerBefore.target.mIdx, dividerBefore.target.staffId - 1),
                intact: AppState.expectedNotes[0] === dividerBefore.target &&
                    dividerBefore.target.hit && osmd.cursor.Iterator === dividerBefore.iterator &&
                    JSON.stringify(AppState.score) === dividerBefore.score,
                widthRecorded: !scoreRenderWidthChanged()
            }));
            assert(result.intact && result.widthRecorded && result.panesResized && result.currentAnchor);
            assert.equal(result.firstFrameRenders, 0);
            assert.equal(result.renders, layout === 'single-line' ? 0 : 1);
            if (layout === 'single-line') assert(result.sameSvg && result.sameAnchor);
            report.push({ layout, ...result });
            if (layout === 'auto-fit') {
                if (!demo) {
                    await page.locator('#mode-wait').evaluate(input => input.click());
                    await page.locator('#btn-reset').click();
                    await page.locator('#btn-play').click();
                    await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length > 1);
                }
                const before = await page.evaluate(() => osmd.EngravingRules.RenderCount);
                await divider.evaluate((d, playing) => {
                    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) {
                        d.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles:true }));
                    }
                    if (!playing) return;
                    const target = AppState.expectedNotes[0], iterator = osmd.cursor.Iterator;
                    window.held = {target, iterator, anchor:target.anchor, visit:iterator.CurrentEnrolledTimestamp.RealValue};
                    triggerVirtualKey(target.midi, true, 'ui');
                }, !demo);
                await page.waitForFunction(() => !scoreRenderWidthChanged());
                assert.equal(await page.evaluate(() => osmd.EngravingRules.RenderCount) - before, 1);
                if (!demo) {
                    assert(await page.evaluate(() => {
                        const {target, iterator, anchor, visit} = held;
                        return AppState.expectedNotes[0] === target && target.hit &&
                            target.anchor !== anchor && !!target.anchor &&
                            target.anchor === GeometryEngine.getNoteAnchor(target.sourceNotes[0], target.mIdx, target.staffId-1) &&
                            osmd.cursor.Iterator === iterator && iterator.CurrentEnrolledTimestamp.RealValue === visit &&
                            AppState.score.correct === 1 && AppState.score.wrong === 0;
                    }), 'A key pressed before reflow keeps its original credit and follows its rendered notehead');
                    await page.evaluate(() => triggerVirtualKey(held.target.midi, false, 'ui'));
                    await page.locator('#btn-play').click();
                    await page.locator('#btn-reset').click();
                }
            }
        }
        if (!demo) {
            // At 25% the desktop notation pane is narrower than this bar.
            await page.setViewportSize({width:1280, height:900});
            await page.evaluate(() => {
                notationLayout.value = 'auto-fit';
                notationLayout.dispatchEvent(new Event('change'));
                applyZoom(150);
            });
            await page.locator('#pdf-divider').press('Home');
            await page.locator('#pdf-divider').press('ArrowRight');
            await page.waitForFunction(() => !scoreRenderWidthChanged());
            assert(await page.evaluate(() => {
                const heads = Array.from(document.querySelectorAll('#osmd-m0-0 .vf-notehead'),
                    node => node.getBoundingClientRect());
                const svg = GeometryEngine.getSvg().getBoundingClientRect();
                return heads.length === 8 && heads.every((head, i) => !i || head.left > heads[i-1].right)
                    && heads.at(-1).right < svg.right && svg.width > document.getElementById('music-area').clientWidth;
            }), 'A narrow split pane preserves the full measure and note spacing');
        }
        assert.deepEqual(errors, []);
        console.log(JSON.stringify({title, measures, report}, null, 2));
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
