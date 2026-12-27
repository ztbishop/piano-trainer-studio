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
        const autoBeam = page.getByRole('checkbox', {name:'Auto Beam', exact:true});
        const ink = () => page.evaluate(() => {
            const svg = GeometryEngine.getSvg();
            return [svg.querySelectorAll('path.vf-beam').length, svg.querySelectorAll('.vf-flag').length];
        });
        const summary = page.locator('details#display-layout > summary');
        async function openDisplay(expectedSummary) {
            if (await page.locator('#btn-display').isVisible()) await page.locator('#btn-display').click();
            else {
                await page.locator('#btn-more').click();
                await page.locator('#btn-more-display').click();
            }
            if (expectedSummary) {
                assert(await summary.isVisible() && await layout.isHidden() && await spacing.isHidden());
                assert.match(await summary.innerText(), expectedSummary);
            }
            if (!await layout.isVisible()) await summary.click();
            assert(await layout.isVisible() && await spacing.isVisible());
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
        await page.evaluate(() => window.__PT_READY__);
        await openDisplay(/Layout & spacing.*Auto-fit.*Standard/is);
        assert(await autoBeam.isChecked());
        await autoBeam.uncheck();
        const zoom = page.locator('#val-zoom');
        const setZoom = async value => {
            await zoom.fill(String(value));
            await zoom.press('Tab');
        };
        const renderedScale = () => page.evaluate(() => GeometryEngine.getSvg().getScreenCTM().a);
        await setZoom(125);
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await openScore(fixture, 'saved-zoom.musicxml');
        assert(Math.abs(await renderedScale() - 1.25) < 0.005, 'First score uses saved 125% zoom');
        await openDisplay();
        assert(!await autoBeam.isChecked());
        assert.deepEqual(await ink(), [0, 8], 'Saved opt-out survives a reload');
        await autoBeam.check();
        assert.deepEqual(await ink(), [4, 0]);
        assert.equal(await page.evaluate(() => localStorage.getItem('pt_autoBeam')), 'true');
        // A single marked pair protects the deliberately separate flags in the rest of the score.
        let index = 0;
        const partial = fixture.replace(/<staff>1<\/staff>/g, staff => {
            const edge = ['begin', 'end'][index++];
            return edge ? staff + '<beam number="1">' + edge + '</beam>' : staff;
        });
        await openScore(partial, 'partial.musicxml');
        assert.deepEqual(await ink(), [1, 6]);
        if (!await layout.isVisible()) await openDisplay();
        await autoBeam.uncheck();
        await autoBeam.check();
        assert.deepEqual(await ink(), [1, 6]);
        await setZoom(75);
        await openScore(fixture, 'next-score.musicxml');
        assert(Math.abs(await renderedScale() - 0.75) < 0.005, 'Next score keeps 75% zoom');
        if (!await layout.isVisible()) await openDisplay();
        await setZoom(100);
        assert.equal(await layout.inputValue(), 'auto-fit');
        assert.equal(await spacing.inputValue(), 'standard');

        async function checkTitle() {
            const title = await page.evaluate(() => {
                const svg = GeometryEngine.getSvg();
                const label = svg.querySelector('.osmd-title');
                const box = label.getBoundingClientRect(), sheet = document.getElementById('osmd-container').getBoundingClientRect();
                return {text:label.textContent, width:box.width, left:box.left - sheet.left, right:sheet.right - box.right};
            });
            assert.equal(title.text, 'Wide measure study');
            assert(title.width > 0 && title.left >= 0 && title.right >= 0, JSON.stringify(title));
            assert(Math.abs(title.left - title.right) < 2, 'Title stays centered');
            return title.width;
        }
        const fullTitle = await checkTitle();
        // At 100% this study fits. A second layer of mobile padding used to
        // push the full-width canvas 24px beyond the scroll pane.
        for (const width of [761, 760, 744, 390, 320]) {
            await page.setViewportSize({width, height:844});
            await page.waitForFunction(() => !scoreRenderWidthChanged());
            const overflow = await page.locator('#music-area').evaluate(area => area.scrollWidth - area.clientWidth);
            assert.equal(overflow, 0, 'Unexpected horizontal scrolling at ' + width + 'px');
        }
        const fitted = await checkTitle();
        assert(fitted < fullTitle);
        await page.evaluate(() => applyZoom(150));
        assert(Math.abs(await checkTitle() - fitted) < 2, 'Zoomed title still fits the same page');
        assert(Math.abs(await renderedScale() - 1.5) < .005, 'Fitting the title preserves notation zoom');

        async function checkOpeningBar() {
            const bar = await page.evaluate(() => {
                const svg = GeometryEngine.getSvg(), first = svg.querySelector('#osmd-m0-0');
                const staff = first.querySelector('.vf-stave').getBoundingClientRect();
                const heads = Array.from(first.querySelectorAll('.vf-notehead'), node => node.getBoundingClientRect());
                return {
                    count: heads.length,
                    gaps: heads.slice(1).map((head, i) => head.left - heads[i].right),
                    clearance: staff.right - heads.at(-1).right,
                    fits: staff.right <= svg.getBoundingClientRect().right,
                    beams: Array.from(first.querySelectorAll('path.vf-beam'), beam => beam.getAttribute('d'))
                };
            });
            assert.equal(bar.count, 8);
            assert(bar.gaps.every(gap => gap > 0), 'Opening eighth notes overlap: ' + bar.gaps);
            assert(bar.clearance > 0 && bar.fits, 'The final note and closing barline fit inside the page');
            return bar.beams;
        }
        const narrowBeams = await checkOpeningBar();
        assert.equal(narrowBeams.length, 4);
        await autoBeam.evaluate(input => input.click());
        assert.deepEqual(await checkOpeningBar(), []);
        await autoBeam.evaluate(input => input.click());
        assert.deepEqual(await checkOpeningBar(), narrowBeams);
        await page.evaluate(() => applyZoom(100));
        await checkOpeningBar();
        const turn = await page.evaluate(() => {
            const area = document.getElementById('music-area');
            for (let i = 0; i < 7; i++) osmd.cursor.next();
            applyZoom(150);
            const last = [...document.querySelectorAll('#osmd-m0-0 .vf-notehead')].at(-1).getBoundingClientRect();
            const left = area.getBoundingClientRect().left + area.clientLeft;
            const visible = last.left >= left && last.right <= left + area.clientWidth;
            osmd.cursor.next();
            handleAutoScroll();
            const nextRow = area.scrollLeft;
            osmd.cursor.reset();
            osmd.cursor.update();
            handleAutoScroll();
            return {visible, nextRow};
        });
        assert(turn.visible, 'Zooming in keeps the active note in view');
        assert.equal(turn.nextRow, 0, 'Auto Scroll returns to the clefs on the next row');
        assert.deepEqual(await checkOpeningBar(), narrowBeams, 'Returning to 150% preserves beam geometry');
        await page.evaluate(() => applyZoom(100));
        await page.setViewportSize({width:1440, height:900});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        assert.equal(await checkTitle(), fullTitle, 'Roomy layouts restore the original title size');

        const withBreaks = fixture.replace('<measure number="3">', '<measure number="3"><print new-system="yes"/>');
        await openScore(withBreaks, 'both-breaks.musicxml');
        if (!await layout.isVisible()) await openDisplay();
        const auto = await staffRows();
        assert.equal(new Set(auto).size, 1);
        await layout.selectOption('score-breaks');
        await summary.filter({hasText:/Book mode.*Standard/is}).waitFor();
        const marked = await staffRows();
        assert(marked[0] < marked[1] && marked[1] < marked[2]);
        await layout.selectOption('auto-fit');
        assert.deepEqual(await staffRows(), auto);
        await layout.selectOption('score-breaks');
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await openDisplay();
        assert.equal(await layout.inputValue(), 'score-breaks');
        await openScore(withBreaks, 'reopened.musicxml');
        assert.deepEqual(await staffRows(), marked);

        // Keep the dense opening bar and bar two together; only bar three starts a line.
        await openScore(withBreaks.replace('<print new-page="yes"/>', ''), 'two-lines.musicxml');
        const boxes = () => page.evaluate(() => [0,1,2].map(i => GeometryEngine.getMeasureBox(i)));
        const wide = await boxes();
        const svgWidth = await page.evaluate(() => GeometryEngine.getSvgViewBox().width);
        assert(wide.every(bar => bar.x + bar.width <= svgWidth), 'Centered rows fit inside the rendered SVG');
        assert.equal(wide[0].y, wide[1].y);
        assert(wide[2].y > wide[1].y && wide[2].x > wide[0].x);
        await page.setViewportSize({width:390,height:844});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        const phone = await boxes();
        assert.equal(phone[0].y, phone[1].y);
        assert(phone[2].y > phone[1].y);
        assert.deepEqual(phone.map(box => box.width), wide.map(box => box.width));
        assert(phone[0].x < wide[0].x);
        const phoneWidth = await page.evaluate(() => GeometryEngine.getSvgViewBox().width);
        assert(phone.every(bar => bar.x + bar.width <= phoneWidth), 'Book mode keeps the whole row in the narrow SVG');
        if (!await layout.isVisible()) await openDisplay();
        await spacing.selectOption('spacious');
        const spacious = await boxes();
        assert(spacious[0].width > phone[0].width && spacious[0].y === spacious[1].y);
        await spacing.selectOption('standard');
        await page.evaluate(() => {
            for (const index of [1,2]) {
                while (osmd.cursor.Iterator.CurrentMeasureIndex < index) osmd.cursor.Iterator.moveToNext();
                osmd.cursor.update();
                handleAutoScroll();
                const left = document.querySelector('#music-area').scrollLeft;
                if (index === 1 ? left <= 0 : left !== 0) throw Error('Incorrect authored line turn: ' + left);
            }
        });
        await page.setViewportSize({width:1440,height:900});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await openScore(withBreaks, 'held-chord.musicxml');

        await page.locator('#mode-wait').evaluate(input => input.click());
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length === 2);
        await page.evaluate(() => triggerVirtualKey(60, true, 'ui'));
        await openDisplay();
        const live = await page.evaluateHandle(() => osmd.cursor.Iterator);
        for (const enabled of [false, true]) {
            await autoBeam.setChecked(enabled);
            assert.deepEqual(await ink(), enabled ? [4, 0] : [0, 8]);
            assert(await page.evaluate(it => it === osmd.cursor.Iterator && !osmd.cursor.Hidden &&
                osmd.cursor.cursorElement.getBoundingClientRect().width > 0, live), 'Cursor stays visible at the same step');
        }
        await live.dispose();
        await layout.selectOption('single-line');
        await spacing.selectOption('compact');
        await layout.selectOption('auto-fit');
        await spacing.selectOption('standard');
        assert.deepEqual(await staffRows(), auto);
        assert(await page.evaluate(() => {
            const target = AppState.expectedNotes.find(note => note.midi === 60);
            const marker = AppState.correctFeedbackHistory.find(note => note.midi === 60);
            const source = target?.sourceNotes[0];
            const display = GeometryEngine.feedbackAnchorCache?.get(source) ?? target?.anchor;
            return AppState.isPlaying && AppState.score.correct === 1 && target?.hit &&
                target.anchor === GeometryEngine.noteAnchorCache.get(source) &&
                display && marker?.sourceNote === source && marker.anchor === display &&
                Math.hypot(display.x - target.anchor.x, display.y - target.anchor.y) < .01;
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
        await autoBeam.scrollIntoViewIfNeeded();
        const box = await autoBeam.boundingBox();
        assert(box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 844);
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
        await page.evaluate(() => window.__PT_READY__);
        await openDisplay(/Single line.*Spacious/is);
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
        async function practiceThroughRepeat(mode) {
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
            assert.equal(samples[10].left, samples[0].left, mode + ' follows the repeat back');
            return samples;
        }
        for (const mode of ['wait', 'follow', 'realtime']) {
            const samples = await practiceThroughRepeat(mode);
            assert.equal(new Set(samples.map(s => s.top)).size, 1, mode + ' holds the staff at the same height');
            assert(samples[8].left > samples[7].left, mode + ' reveals the next bar');
            assert.equal(samples[9].left, samples[8].left, mode + ' keeps the next visible bar still');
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
        await page.setViewportSize({width:390,height:844});
        await openScore(repeated.replace('<print new-page="yes"/>', ''), 'authored-repeat.musicxml');
        await page.locator('#check-looper').evaluate(input => { if (input.checked) input.click(); });
        if (!await layout.isVisible()) await openDisplay();
        await layout.selectOption('score-breaks');
        for (const mode of ['wait', 'follow', 'realtime']) {
            const samples = await practiceThroughRepeat(mode);
            assert(samples[8].left > samples[7].left, mode + ' reveals the clipped second measure');
            assert.equal(samples[9].left, 0, mode + ' returns to the start of the next authored row');
        }
        assert.deepEqual(errors, []);
        console.log('Notation layout and spacing passed at desktop and phone widths, including barline scrolls in all three practice modes, repeats, loops and manual panning.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
