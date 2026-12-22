// Run against the normal app server with Playwright and a local Chrome install.
// Uses a disposable browser context, no device permissions or external requests.
const assert = require('node:assert/strict');
const {openPdfMenu,scrollToPdfPage} = require('./pdf-menu.cjs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => path.join(__dirname, 'fixtures', 'grand-staff-repeat.' + ext);

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    let page;
    try {
        page = await browser.newPage({viewport:{width:1160, height:800}, hasTouch:true});
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
        page.on('dialog', async d => {
            if (d.message().startsWith('Remove all repeat and ending corrections?')) await d.accept();
            else { console.error(d.message()); await d.dismiss(); }
        });
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ?
            route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            localStorage.setItem('pt_trainerZoom', '110');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value: undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const el = id => page.locator('#' + id);
        const toggle = el('pdf-toggle');
        async function chooseView(view, key) {
            if (key) await toggle.press(key);
            else await toggle.click();
            await page.locator('[data-view="' + view + '"]').press('Enter');
        }
        async function checkSwitch() {
            const label = 'View';
            const button = page.getByRole('button', {name:label, exact:true});
            assert.equal(await button.count(), 1);
            assert(await button.evaluate(b => {
                const rect = b.getBoundingClientRect();
                const scores = document.querySelector('#btn-scores').getBoundingClientRect();
                return b.previousElementSibling?.id === 'btn-scores' && b.closest('#static-menu') &&
                    rect.left >= scores.right && Math.abs(rect.top - scores.top) <= 2 &&
                    rect.right <= innerWidth && rect.bottom <= document.querySelector('#music-area').getBoundingClientRect().top &&
                    [rect.left + 2, rect.right - 2].every(x => document.elementFromPoint(x, rect.top + rect.height/2) === b);
            }), label + ' must be reachable beside Scores and above the music');
            assert(await el('static-menu').locator('button:visible').evaluateAll(buttons => buttons.every(b => {
                const rect = b.getBoundingClientRect();
                return rect.left >= 0 && rect.right <= innerWidth &&
                    document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === b;
            })), 'toolbar controls must stay on screen and clickable');
            return button.boundingBox();
        }
        const box = n => page.locator('.pdf-boxes [data-measure="' + n + '"]');
        async function attach() {
            await el('btn-scores').click();
            await page.locator('.scores-tools summary', {hasText:/^PDF$/}).click();
            const [chooser] = await Promise.all([page.waitForEvent('filechooser'), el('pdf-attach').click()]);
            await chooser.setFiles(fixture('pdf'));
            await page.waitForFunction(() => !document.getElementById('pdf-view').hidden ||
                document.getElementById('pdf-attach-status').textContent.startsWith('Could not'));
            assert.equal(await el('pdf-view').isVisible(), true, await el('pdf-attach-status').textContent());
        }
        async function range(from, through, first) {
            await el('pdf-from').selectOption(String(from));
            await el('pdf-through').selectOption(String(through));
            await el('pdf-unmap').setChecked(first === null);
            if (first !== null) await el('pdf-first').selectOption(String(first));
            await el('pdf-apply-range').click();
        }
        async function expectBlankEditor() {
            assert.equal(await el('pdf-map').isVisible(), true);
            assert.equal(await el('pdf-find').isVisible(), true);
            assert.equal(await el('pdf-measure').inputValue(), '1');
            assert.equal(await page.locator('#pdf-view .pdf-box').count(), 0);
        }
        async function scanFromPageTwo() {
            await el('pdf-page').selectOption('2');
            assert.equal(await el('pdf-page').inputValue(), '2');
            await page.evaluate(() => {
                window.scanPages = [];
                const observer = new MutationObserver(records => {
                    for (const record of records) for (const node of record.addedNodes) {
                        const match = /^Finding boxes on page (\d+)/.exec(node.textContent);
                        if (match) window.scanPages.push(Number(match[1]));
                    }
                    if (!document.getElementById('pdf-use-score').hidden) observer.disconnect();
                });
                observer.observe(document.getElementById('pdf-status'), {childList:true});
            });
            await el('pdf-find').click();
            await el('pdf-use-score').waitFor({state:'visible'});
            assert.equal(await el('pdf-page').inputValue(), '1');
            assert.deepEqual(await page.evaluate(() => window.scanPages), [1,2]);
        }
        async function correctProposal(index, action) {
            await el('pdf-action').selectOption(action);
            const proposal = page.locator('#pdf-boxes .pdf-box').nth(index);
            await proposal.scrollIntoViewIfNeeded();
            const rect = await proposal.boundingBox();
            await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
        }
        const savedMap = () => page.evaluate(() => {
            const key = Object.keys(localStorage).find(k => k.startsWith('pt_companionPDF_v1_'));
            return JSON.parse(localStorage.getItem(key));
        });
        async function mode(id) {
            await el('btn-practice').click();
            await el('mode-' + id).check();
            await el('btn-practice').click();
            await el('practice-popup').waitFor({state:'hidden'});
        }
        const active = () => page.locator('.pdf-boxes .current').getAttribute('data-measure');
        async function expectVisit(n, printed) {
            await page.waitForFunction(([visit, print]) =>
                document.querySelector('#pdf-target').textContent.startsWith('Playback measure ' + visit + ' ') &&
                (document.querySelector('.pdf-boxes .current')?.dataset.measure ?? null) === print,
                [n, printed === null ? null : String(printed)]);
        }
        await el('file-input').setInputFiles(fixture('mid'));
        await page.waitForFunction(() => !document.getElementById('pdf-attach').disabled);
        assert(await toggle.isHidden());
        await attach();
        await expectBlankEditor();
        await el('btn-hide-keyboard').tap();
        assert(await el('btn-show-keyboard').isHidden(), 'Keep the PDF editor unobstructed');
        assert.equal(await savedMap(), null);
        await scanFromPageTwo();
        const previewNumbers = () => page.locator('.pdf-reading-page').evaluateAll(pages =>
            pages.map(p => [...p.querySelectorAll('.pdf-boxes .pdf-box')].map(b => Number(b.textContent))));
        assert.deepEqual(await previewNumbers(), [[1,2],[3,4]]);
        await chooseView('notation', 'Enter');
        assert(await el('pdf-view').isHidden());
        await chooseView('pdf', 'Space');
        assert(await el('pdf-use-score').isVisible());
        assert.deepEqual(await previewNumbers(), [[1,2],[3,4]]);
        assert.equal(await el('pdf-sheet').isVisible(), false);
        await page.locator('.pdf-reading-page[data-page="2"] .pdf-boxes .pdf-box').first().scrollIntoViewIfNeeded();
        await page.waitForFunction(()=>document.querySelector('#pdf-page').value==='2');
        assert.equal(await savedMap(), null);
        // Edit the later page first. Its explicit numbering survives an earlier correction.
        await el('pdf-correct-page').click();
        await el('pdf-measure').selectOption('4');
        await el('pdf-page').selectOption('1');
        await correctProposal(1, 'remove');
        await el('pdf-use').click();
        assert.deepEqual(await previewNumbers(), [[1],[4,5]]);
        await el('pdf-cancel').click();
        assert.equal(await savedMap(), null);
        await scanFromPageTwo();
        assert.deepEqual(await previewNumbers(), [[1,2],[3,4]]);
        await el('pdf-use-score').click();
        assert.match(await el('pdf-status').innerText(), /Beat markers.*Scores → PDF/);
        const restore = el('btn-show-keyboard');
        await restore.waitFor();
        const shortcut = await restore.boundingBox();
        assert(shortcut.height >= 44 && shortcut.y + shortcut.height < (await page.locator('.pdf-zoom-control').boundingBox()).y);
        await restore.tap();
        assert.equal(await el('pdf-resume-positions').textContent(), 'Add note positions…');
        assert.equal(await page.locator('.pdf-boxes .current').evaluate(b => getComputedStyle(b).backgroundColor),
            'rgba(61, 164, 226, 0.14)');
        console.log('MIDI import and PDF box geometry', await page.evaluate(() => ({
            measures: osmd.Sheet.SourceMeasures.length, visits: document.querySelector('#pdf-from').length,
            boxes: [...document.querySelectorAll('.pdf-boxes .pdf-box')].map(b => [b.style.left,b.style.top,b.style.width,b.style.height])
        })));
        assert.equal(await el('pdf-from').locator('option').count(), 6);
        for (const width of [320,390,621,768,1061,1160,1280]) {
            await page.setViewportSize({width,height:width <= 390 ? 844 : 800});
            await el('btn-scores').focus();
            await page.keyboard.press('Tab');
            assert(await toggle.evaluate(b => b === document.activeElement));
            const before = await checkSwitch();
            if (width <= 390) await toggle.tap();
            else await toggle.click();
            await page.locator('[data-view=notation]').click();
            assert(await el('pdf-view').isHidden() && await el('canvas-wrapper').isVisible());
            const after = await checkSwitch();
            assert.equal(after.x, before.x);
            assert.equal(after.width, before.width);
            assert(Math.abs(after.y - before.y) <= 1);
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'notation-'+width+'.png')});
            await chooseView('pdf', 'Enter');
            assert(await el('pdf-view').isVisible() && await el('canvas-wrapper').isHidden());
            await checkSwitch();
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'pdf-'+width+'.png')});
        }
        await page.setViewportSize({width:320, height:640});
        await el('btn-hide-keyboard').tap();
        await chooseView('split');
        await el('pdf-divider').press('End');
        await page.waitForFunction(() => {
            const b = document.getElementById('btn-show-keyboard').getBoundingClientRect();
            return b.left >= 0 && b.right < document.getElementById('pdf-divider').getBoundingClientRect().left;
        });
        await el('pdf-divider').press('Home');
        await page.waitForFunction(() => {
            const b = document.getElementById('btn-show-keyboard').getBoundingClientRect();
            return b.left > document.getElementById('pdf-divider').getBoundingClientRect().right && b.right <= innerWidth;
        });
        await restore.tap();
        await openPdfMenu(page);
        await el('pdf-start-order').click();
        await el('pdf-order-done').click();
        assert(await el('pdf-divider').isVisible());
        assert.equal(await el('pdf-divider').getAttribute('aria-valuenow'),'20');
        for (let n = 0; n < 6; n++) await el('pdf-divider').press('ArrowRight');
        await chooseView('pdf');
        for (const width of [1160,390]) {
            await page.setViewportSize({width,height:800});
            const pane = await el('pdf-view').boundingBox();
            const paper = await el('pdf-scroll').boundingBox();
            const zoomBar = await page.locator('.pdf-zoom-control').boundingBox();
            assert(Math.abs(pane.height-paper.height-zoomBar.height)<1 && Math.abs(pane.y-paper.y)<1);
            assert(!await el('pdf-target').isVisible());
            await scrollToPdfPage(page,2);
            await openPdfMenu(page);
            assert(!await el('pdf-page').isVisible());
            assert.equal(await page.locator('#pdf-menu #pdf-page').count(),0);
            const button = await el('pdf-start-marking').boundingBox();
            assert(button.x>=0 && button.x+button.width<=width);
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'pt-pdf-menu-'+width+'.png')});
            await el('pdf-start-marking').click();
            assert(await el('pdf-page').isVisible());
            assert.equal(await el('pdf-page').inputValue(),'2');
            assert.equal(await el('pdf-sheet').evaluate(s=>s.closest('[data-page]').dataset.page),'2');
            assert.equal(await el('pdf-mark-positions').innerText(),'Add note positions…');
            await el('pdf-mark-positions').click();
            assert(await el('pdf-cursor-setup').isVisible());
            await el('pdf-close-setup').click();
            await el('pdf-tool').selectOption('split');
            await el('pdf-correct').click();
            assert(await el('pdf-tools').isHidden());
            assert(await el('pdf-divider').isVisible());
            assert(await el('pdf-sheet').isHidden());
            assert(await el('pdf-restore-order').isHidden());
            await el('pdf-from').selectOption('3');
            await el('pdf-through').selectOption('4');
            await page.waitForFunction(()=>document.querySelectorAll('.pdf-repeat-bar').length===2);
            assert.deepEqual(await page.locator('.pdf-repeat-selected').evaluateAll(els=>els.map(e=>e.dataset.measure)),['3','4']);
            await box(1).click();
            assert.equal(await el('pdf-first').inputValue(),'1');
            assert.equal(await el('pdf-last').innerText(),'2');
            assert.equal(await page.evaluate(()=>osmd.cursor.Iterator.CurrentMeasureIndex),0);
            assert.deepEqual((await savedMap()).mapping,[1,2,3,4,5,6]);
            const panel = await el('pdf-order').boundingBox();
            assert(panel.height <= pane.height*.46 && panel.width >= width-80);
            const fullscreen = await el('btn-score-fullscreen').boundingBox();
            if (fullscreen) assert(panel.x + panel.width <= fullscreen.x);
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'pt-correct-'+width+'.png')});
            assert(await el('pdf-order').isVisible());
            if (width === 1160) {
                await range(3,4,1);
                assert(!await el('pdf-order-saved').evaluate(e=>e.open));
                await page.locator('#pdf-order-saved summary').click();
                await el('pdf-restore-order').click();
                assert.deepEqual((await savedMap()).mapping,[1,2,3,4,5,6]);
                assert.equal(Object.keys((await savedMap()).boxes).length,4);
            }
            await el('pdf-order-done').click();
            assert.equal(await el('pdf-tool').inputValue(),'split');
            assert.equal(await el('pdf-page').inputValue(),'2');
            assert(await el('pdf-divider').isHidden());
            assert.equal(await page.locator('.pdf-repeat-bar').count(),0);
            await el('pdf-map').click();
            assert(!await el('pdf-tools').isVisible());
            await scrollToPdfPage(page,1);
        }
        await page.setViewportSize({width:1160,height:800});
        assert.equal(await page.locator('.pdf-boxes .pdf-box').count(), 4);
        assert.equal(await page.locator('.pdf-reading-page').count(), 2);
        // Staff extents measured on the rendered MuseScore pages.
        for (const b of await page.locator('.pdf-boxes .pdf-box').all()) {
            assert(await b.evaluate(e => {
                const first = e.closest('[data-page]').dataset.page === '1';
                return parseFloat(e.style.top) < (first ? 16.1 : 9.8) &&
                    parseFloat(e.style.top) + parseFloat(e.style.height) > (first ? 25 : 18.7);
            }));
        }
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
        // Correct the first page and carry its count to page two.
        await scanFromPageTwo();
        await page.setViewportSize({width:390,height:844});
        const accept = await el('pdf-use-score').boundingBox();
        assert(accept.x >= 0 && accept.x + accept.width <= 390);
        assert((await el('pdf-scroll').boundingBox()).height > 80);
        if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'pt-whole-score-phone.png')});
        await page.setViewportSize({width:1160,height:800});
        await el('pdf-correct-page').click();
        await correctProposal(1, 'remove');
        await el('pdf-use').click();
        assert.deepEqual(await previewNumbers(), [[1],[2,3]]);
        await el('pdf-page').selectOption('2');
        await el('pdf-correct-page').click();
        assert.equal(await el('pdf-measure').inputValue(), '2');
        await el('pdf-use').click();
        await el('pdf-use-score').click();
        assert.doesNotMatch(await el('pdf-status').textContent(), /Beat markers/);
        const corrected = await savedMap();
        assert.deepEqual(Object.values(corrected.boxes).map(b => b.page), [1,2,2]);
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles(fixture('mid'));
        await page.waitForFunction(() => !document.getElementById('pdf-attach').disabled);
        await attach();
        assert.equal(await el('pdf-map').isVisible(), false);
        assert.equal(await page.locator('.pdf-boxes .pdf-box').count(), 3);
        assert.equal(await box(2).evaluate(b => b.closest('[data-page]').dataset.page), '2');
        assert.deepEqual(await savedMap(), corrected);
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
        await scanFromPageTwo();
        await el('pdf-use-score').click();
        assert.equal(await page.locator('.pdf-boxes .pdf-box').count(), 4);
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
        const divider = page.locator('.pdf-barline').first();
        await el('pdf-page').selectOption('1');
        const original = await divider.getAttribute('aria-valuenow');
        await divider.press('ArrowRight');
        assert.notEqual(await divider.getAttribute('aria-valuenow'), original);
        await el('pdf-measure').selectOption('4');
        const lastBox = page.locator('#pdf-boxes .pdf-box', {hasText:/^4$/});
        await lastBox.scrollIntoViewIfNeeded();
        const last = await lastBox.boundingBox();
        await page.mouse.move(last.x + 2, last.y + 2);
        await page.mouse.down();
        await page.mouse.move(last.x + last.width - 2, last.y + last.height - 2);
        await page.mouse.up();
        const handMarked = await savedMap();
        assert(!handMarked.boxes[4].automatic);
        await el('pdf-find-page').click();
        await el('pdf-use').waitFor({state:'visible'});
        assert.equal(await el('pdf-page').inputValue(), '2');
        assert.equal(await el('pdf-use-score').isVisible(), false);
        await el('pdf-use').click();
        assert.deepEqual(await savedMap(), handMarked);
        await scanFromPageTwo();
        await el('pdf-correct-page').click();
        await correctProposal(0, 'join');
        assert.equal(await el('pdf-use-score').isDisabled(), true);
        assert.match(await el('pdf-status').textContent(), /Measure 2 belongs to page 1.*page 2/);
        await el('pdf-use').click();
        await el('pdf-page').selectOption('2');
        await el('pdf-correct-page').click();
        assert.equal(await el('pdf-measure').inputValue(), '2');
        assert.equal(await el('pdf-use-score').isDisabled(), true);
        assert.deepEqual(await savedMap(), handMarked);
        await el('pdf-cancel').click();
        await scanFromPageTwo();
        await el('pdf-use-score').click();
        assert.deepEqual((await savedMap()).boxes[1], handMarked.boxes[1]);
        assert.deepEqual((await savedMap()).boxes[2], handMarked.boxes[2]);
        assert.deepEqual((await savedMap()).boxes[4], handMarked.boxes[4]);
        await openPdfMenu(page);
        await el('pdf-start-order').click();
        await range(1,1,null);
        assert.deepEqual((await savedMap()).mapping,[null,1,2,3,4,5]);
        await range(1,1,2);
        await el('pdf-order-done').click();
        await box(1).click();
        assert.match(await el('pdf-order-status').textContent(), /PDF measure 1 has no matching music/);
        assert.equal(await el('pdf-from').inputValue(),'1');
        assert.equal(await el('pdf-through').inputValue(),'1');
        assert.equal(await el('pdf-first').inputValue(),'1');
        await el('pdf-apply-range').click();
        await el('pdf-order-done').click();
        await box(4).click(); await expectVisit(4,4);
        await el('btn-reset').click(); await expectVisit(1,1);
        await scrollToPdfPage(page,2);
        await el('btn-reset').click();
        await page.waitForFunction(()=>document.querySelector('#pdf-page').value==='1' &&
            document.querySelector('.pdf-boxes .current').getBoundingClientRect().top <
            document.querySelector('#pdf-scroll').getBoundingClientRect().bottom);
        await openPdfMenu(page); await el('pdf-start-order').click();
        assert(await el('pdf-apply-range').isDisabled());
        await el('pdf-from').selectOption('3');
        await el('pdf-through').selectOption('4');
        await el('pdf-first').selectOption('1');
        assert.equal(await el('pdf-last').innerText(),'2');
        assert.match(await el('pdf-order-preview').innerText(),/digital measure 5 will show PDF measure 3/);
        if (process.env.PT_TEST_SCREENSHOTS)
            await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'order-desktop.png')});
        await el('pdf-apply-range').click();
        assert.deepEqual((await savedMap()).mapping,[1,2,1,2,3,4]);
        assert.deepEqual((await savedMap()).corrections,[{from:3,through:4,first:1}]);
        await page.locator('#pdf-order-saved summary').click();
        await el('pdf-corrections').getByRole('button',{name:/^Edit Digital/}).click();
        await el('pdf-through').selectOption('2');
        assert(await el('pdf-apply-range').isDisabled());
        await el('pdf-cancel-edit').click();
        await range(4,4,3); // individual ending override
        await el('pdf-order-done').click();
        await box(3).click();
        await expectVisit(4,3);
        await openPdfMenu(page); await el('pdf-start-order').click();
        assert.equal(await el('pdf-from').inputValue(),'4');
        await range(4,4,null);
        await expectVisit(4,null);
        await range(4,4,2);
        await expectVisit(4,2);
        await page.locator('#pdf-order-done').click();
        await box(1).click();
        await expectVisit(3,1);
        await openPdfMenu(page);
        await el('pdf-visit').selectOption('0');
        await expectVisit(1,1);
        await box(1).click();
        await openPdfMenu(page);
        await el('pdf-visit').selectOption('2');
        await expectVisit(3,1);
        assert.equal(await el('check-feedback').isChecked(), true);
        assert.equal(await page.locator('.pdf-beat-mark').count(), 0);
        await mode('wait');
        await el('btn-looper').click();
        await el('val-loop-max').fill('4'); await el('val-loop-max').press('Tab');
        await el('val-loop-min').fill('3'); await el('val-loop-min').press('Tab');
        await el('check-looper').check(); await el('check-loop-countin').uncheck();
        await el('btn-looper').click();
        assert.equal(await box(3).evaluate(b => b.classList.contains('outside-loop')), true);
        await box(3).click();
        assert.match(await el('pdf-status').textContent(), /outside the current loop \(3–4\)/);
        await expectVisit(3,1);
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length > 0);
        const pitches = () => page.evaluate(() => AppState.expectedNotes.map(n => n.midi).sort());
        assert.deepEqual(await pitches(), [48,60]);
        const press = midi => page.evaluate(n => {
            triggerVirtualKey(n,true,'ui'); triggerVirtualKey(n,false,'ui');
        },midi);
        const strip = box(1).locator('.pdf-beat-mark.active-event');
        const stripColor = () => strip.evaluate(b => getComputedStyle(b).backgroundColor);
        assert((await strip.boundingBox()).y < (await box(1).boundingBox()).y);
        assert.equal((await strip.boundingBox()).height, 14);
        assert(await strip.evaluate(mark => {
            const bounds=mark.getBoundingClientRect(),box=mark.parentElement.getBoundingClientRect();
            return mark.hasAttribute('data-estimated') && getComputedStyle(mark).outlineStyle==='dashed' &&
                Math.abs(bounds.left-box.left)<1 && bounds.width>0 && bounds.width<box.width/4;
        }), 'An uncertain opening has a compact, dashed marker at the measure start');
        await el('check-feedback').evaluate(input => input.click());
        assert.equal(await stripColor(), 'rgba(15, 75, 155, 0.23)');
        await el('check-feedback').evaluate(input => input.click());
        await page.evaluate(() => triggerVirtualKey(71,true,'ui'));
        assert.equal(await stripColor(), 'rgba(193, 35, 44, 0.23)');
        await page.evaluate(() => triggerVirtualKey(71,false,'ui'));
        assert.equal(await stripColor(), 'rgba(15, 75, 155, 0.23)');
        await page.evaluate(() => triggerVirtualKey(60,true,'ui'));
        assert.equal(await stripColor(), 'rgba(16, 131, 63, 0.23)');
        await page.evaluate(() => triggerVirtualKey(71,true,'ui'));
        assert.equal(await stripColor(), 'rgba(193, 35, 44, 0.23)');
        await chooseView('split', 'Space');
        assert.equal(await stripColor(), 'rgba(193, 35, 44, 0.23)');
        assert(await page.locator('.key[data-midi="71"].wrong').isVisible());
        assert(await page.locator('.key[data-midi="60"].pressed-r').isVisible());
        assert(await page.evaluate(() => {
            const hit = AppState.expectedNotes.find(n => n.midi === 60);
            const wrong = AppState.activeHeldIncorrectFeedback.get(71);
            const painted = a => [...document.querySelectorAll('#pt-feedback-group circle')].some(c =>
                Math.abs(c.cx.baseVal.value-a.x)<.01 && Math.abs(c.cy.baseVal.value-a.y)<.01);
            return hit.hit && painted(hit.anchor) && wrong?.anchor && painted(wrong.anchor);
        }), 'the held chord and wrong note stay on the rendered staff after reflow');
        await page.evaluate(() => {
            triggerVirtualKey(71,false,'ui');
            triggerVirtualKey(60,false,'ui');
        });
        await expectVisit(3,1);
        assert.deepEqual(await page.evaluate(() => AppState.score), {correct:1,wrong:2});
        await press(48);
        await page.waitForFunction(() => document.querySelector('#pdf-target').textContent.startsWith('Playback measure 4 ·'));
        await chooseView('pdf', 'Enter');
        await expectVisit(4,2);
        assert.equal(await box(2).locator('.active-event').count(), 1);
        assert.equal(await box(1).locator('.missed-event').count(), 1);
        assert.deepEqual(await pitches(), [62]);
        const practiceState = () => page.evaluate(() => ({
            playing:AppState.isAudioBusy, position:osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue,
            score:AppState.score, zoom:AppState.zoom, expected:AppState.expectedNotes.map(n => [n.midi,n.hit]),
            visit:document.querySelector('#pdf-target').textContent,
            marks:[...document.querySelectorAll('.pdf-beat-mark')].map(m => m.className)
        }));
        const beforeSwitch = await practiceState();
        assert.equal(beforeSwitch.zoom, 1.1);
        const beforeMap = await savedMap();
        for (const view of ['notation','split','pdf']) {
            await chooseView(view, 'Space');
            assert.equal(await el('pdf-view').isVisible(), view !== 'notation');
            assert.deepEqual(await practiceState(), beforeSwitch);
        }
        assert.deepEqual(await savedMap(), beforeMap);
        await page.waitForTimeout(350);
        assert.equal(await active(), '2');
        await press(62);
        await expectVisit(3,1);
        assert.equal(await page.locator('.pdf-beat-mark:not(.active-event)').count(), 0);
        assert.deepEqual(await pitches(), [48,60]);
        await el('btn-play').click();
        await el('btn-looper').click(); await el('check-looper').uncheck(); await el('btn-looper').click();
        await el('looper-popup').waitFor({state:'hidden'});
        await mode('realtime');
        await box(1).click();
        await el('btn-tempo').click(); await el('val-speed').fill('150'); await el('val-speed').press('Tab');
        await el('btn-tempo').click();
        await el('btn-play').click();
        // Deliver the previous chord just after its window closes. Its PDF
        // strip should become correct only after both missed pitches recover.
        const recovered = await page.waitForFunction(() => {
            const group = AppState.previousRealtimeGroup;
            if (!group || !group.notes.some(n => !n.hit && n.midi === 48)) return false;
            const previous = document.querySelector('.pdf-boxes [data-measure="1"] .missed-event');
            if (!previous) return false;
            const colors = [];
            for (const midi of [48,60]) {
                triggerVirtualKey(midi,true,'midi',90,group.end-10);
                triggerVirtualKey(midi,false,'midi');
                colors.push(previous.className);
            }
            return colors;
        });
        assert.deepEqual(await recovered.jsonValue(),['pdf-beat-mark missed-event','pdf-beat-mark correct-event']);
        await expectVisit(4,2);
        await press(62);
        assert(await page.evaluate(() => AppState.score.correct > 0));
        await expectVisit(5,3);
        assert.equal(await box(2).locator('.correct-event').count(), 1);
        await page.waitForFunction(() => document.querySelector('#pdf-page').value === '2' &&
            document.querySelector('#pdf-scroll').scrollTop > document.querySelector('#pdf-scroll').clientHeight);
        await el('btn-play').click();
        assert.equal(await page.locator('.pdf-beat-mark').count(), 0,
            'Pausing hides clean beats, including corrected MIDI misses, and leaves unplayed notes ungraded');
        await mode('follow');
        await box(3).click();
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length > 0);
        assert.deepEqual(await pitches(), [64]); await press(64);
        await expectVisit(6,4);
        await el('btn-play').click();
        await chooseView('notation');
        assert.equal(await el('canvas-wrapper').isVisible(), true);
        await chooseView('pdf');
        await el('scores-panel').waitFor({state:'hidden'});
        await box(1).click();
        await expectVisit(3,1);
        await openPdfMenu(page);
        await el('pdf-position').locator('select').selectOption('0');
        if (process.env.PT_TEST_SCREENSHOTS)
            await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'qa-desktop.png')});
        await page.setViewportSize({width:390,height:844});
        await openPdfMenu(page);
        await el('pdf-start-order').click();
        const bounds = await el('pdf-apply-range').boundingBox();
        assert(bounds.x >= 0 && bounds.x + bounds.width <= 391);
        if (process.env.PT_TEST_SCREENSHOTS)
            await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'qa-phone.png')});
        await page.locator('#pdf-order-done').click();
        await page.setViewportSize({width:1160,height:800});
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles(fixture('mid'));
        await page.waitForFunction(() => !document.getElementById('pdf-attach').disabled);
        await attach();
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
        await scanFromPageTwo();
        await el('pdf-use-score').click();
        await box(1).click();
        await expectVisit(1,1);
        await box(1).click();
        await openPdfMenu(page);
        await el('pdf-visit').selectOption('2');
        await expectVisit(3,1);
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
        assert.notEqual(await divider.getAttribute('aria-valuenow'), original);
        await el('pdf-map').click();
        await el('file-input').setInputFiles(fixture('musicxml'));
        await page.waitForFunction(() => document.getElementById('pdf-view').hidden && !document.getElementById('pdf-attach').disabled);
        assert(await toggle.isHidden());
        await attach();
        // The same PDF paired with a different score starts blank. Hand-mark
        // the first grand-staff measure, then reopen this partial map.
        await expectBlankEditor();
        const sheet = await el('pdf-sheet').boundingBox();
        await page.mouse.move(sheet.x + sheet.width * .12, sheet.y + sheet.height * .145);
        await page.mouse.down();
        await page.mouse.move(sheet.x + sheet.width * .56, sheet.y + sheet.height * .26);
        await page.mouse.up();
        assert.equal(await el('pdf-measure').inputValue(), '2');
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles(fixture('musicxml'));
        await page.waitForFunction(() => !document.getElementById('pdf-attach').disabled);
        await attach();
        assert.equal(await el('pdf-map').isVisible(), false);
        assert.equal(await page.locator('.pdf-boxes .pdf-box').count(), 1);
        await box(1).click(); await expectVisit(1,1);
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
        await scanFromPageTwo();
        await el('pdf-correct-page').click();
        await el('pdf-measure').selectOption('2');
        assert.equal(await el('pdf-use-score').isDisabled(), true);
        assert.match(await el('pdf-status').textContent(), /last written measure \(4\)/);
        await el('pdf-measure').selectOption('1');
        await el('pdf-use-score').click();
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles(fixture('musicxml'));
        await page.waitForFunction(() => !document.getElementById('pdf-attach').disabled);
        await attach();
        await box(1).click(); await expectVisit(1,1);
        await box(1).click();
        await openPdfMenu(page);
        await el('pdf-visit').selectOption('2');
        await expectVisit(3,1);
        assert.equal(await page.evaluate(() => osmd.cursor.Iterator.CurrentMeasureIndex), 0);
        await mode('wait'); await el('btn-play').click();
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length > 0);
        await expectVisit(3,1);
        await press(60); await press(48); await expectVisit(4,2);
        await el('btn-play').click();
        await el('btn-reset').click();
        await el('btn-play').click(); await expectVisit(1,1);
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length === 2);
        await press(71); await press(60); await press(48); await expectVisit(2,2);
        assert.equal(await box(1).locator('.missed-event').count(), 1);
        await press(62); await expectVisit(3,1);
        assert.equal(await box(2).locator('.correct-event').count(), 1);
        await press(60); await press(48); await expectVisit(4,2);
        assert.equal(await box(1).locator('.correct-event').count(), 1, 'the repeat pass was clean');
        await press(62); await expectVisit(5,3);
        assert.equal(await box(1).locator('.pdf-beat-mark').count(), 0, 'the older visit expired');
        await chooseView('split');
        await press(71); // Already graded, even though this chord is unfinished at pause.
        await el('btn-play').click();
        const reviewMeasures = () => page.locator('.pdf-beat-mark').evaluateAll(marks => marks.map(mark => {
            if (!mark.classList.contains('missed-event')) throw Error('Unexpected clean or active strip in review');
            if (mark.offsetWidth>=mark.parentElement.offsetWidth/4) throw Error('Review marker extends across the beat');
            return Number(mark.parentElement.dataset.measure);
        }).sort());
        assert.deepEqual(await reviewMeasures(), [1,3]);
        await chooseView('pdf');
        assert.deepEqual(await reviewMeasures(), [1,3]);
        await el('btn-play').click();
        await expectVisit(6,4);
        assert.equal(await box(1).locator('.pdf-beat-mark').count(), 0);
        assert.equal(await box(3).locator('.missed-event').count(), 1);
        for (const midi of await pitches()) await press(midi);
        await page.waitForFunction(() => !AppState.isPlaying);
        assert.deepEqual(await reviewMeasures(), [1,3]);
        await el('btn-reset').click();
        assert.deepEqual(await reviewMeasures(), []);
        if (process.env.PT_BEAT_SCORE && process.env.PT_BEAT_PDF) {
            await el('file-input').setInputFiles(process.env.PT_BEAT_SCORE);
            await page.waitForFunction(() => osmd.Sheet?.SourceMeasures.length > 6 && !document.querySelector('#pdf-attach').disabled);
            await el('pdf-file').setInputFiles(process.env.PT_BEAT_PDF);
            await el('pdf-find').click();
            await el('pdf-use-score').click({timeout:120000});
            await page.waitForFunction(() => {
                const first = document.querySelector('#pdf-pages [data-measure="1"]');
                return parseFloat(first?.style.getPropertyValue('--pdf-beat-inset')) > 0;
            });
            assert(await box(11).evaluate(b => {
                const inset = parseFloat(b.style.getPropertyValue('--pdf-beat-inset'));
                return inset > 35 && inset < 50;
            }), 'Measure 11 uses its standalone first notehead even when later noteheads share a PDF text run');
            const starts = await page.evaluate(() => {
                const it = osmd.Sheet.MusicPartManager.getIterator();
                const starts = [];
                const measure = osmd.Sheet.SourceMeasures[0];
                while (!it.EndReached && it.CurrentMeasureIndex === 0) {
                    CompanionPDF.position(it);
                    const timestamp = it.currentTimeStamp.RealValue;
                    it.moveToNext();
                    const end = it.CurrentMeasureIndex === 0 ? it.currentTimeStamp.RealValue :
                        measure.AbsoluteTimestamp.RealValue + measure.Duration.RealValue;
                    CompanionPDF.beginBeat(measure, timestamp, 4 * (end - timestamp));
                    const mark = document.querySelector('.pdf-beat-mark.active-event');
                    const rect=mark.getBoundingClientRect(),frame=mark.parentElement.getBoundingClientRect();
                    starts.push((rect.left+rect.width/2-frame.left)/frame.width);
                }
                CompanionPDF.cancelBeat();
                return starts;
            });
            assert.equal(starts.length, 16);
            assert(starts[0] > 0.30 && starts[0] < 0.40, 'Start near the first printed Arirang note');
            assert(starts.every((start, i) => Math.abs(start - (starts[0] + (1 - starts[0]) * i / 16)) < 0.003));
            assert.equal(await box(2).evaluate(b => b.style.getPropertyValue('--pdf-beat-inset')), '');
        }
        assert.deepEqual(errors, []);
        console.log('Companion PDF browser acceptance passed.');
    } catch (error) {
        if (page) console.error('Last practice state', await page.evaluate(() => ({
            label: document.querySelector('#pdf-target')?.textContent,
            status: document.querySelector('#pdf-status')?.textContent,
            playing: AppState.isPlaying, mode: AppState.mode, score: AppState.score,
            expected: AppState.expectedNotes.map(n => [n.midi,n.hit])
        })));
        throw error;
    } finally { await browser.close(); }
}
main().catch(e => {console.error(e);process.exitCode = 1;});
