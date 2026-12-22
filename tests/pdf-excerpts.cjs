// Run by library-pdf-browser.cjs with the six-measure MIDI and annotated PDF open.
const assert = require('node:assert/strict');
const path = require('node:path');
const {openPdfMenu,scrollToPdfPage} = require('./pdf-menu.cjs');

module.exports = async function checkExcerpts(page, save, openScore, attachOriginal) {
    const el = id => page.locator('#' + id);
    const upper = [.08,.22,.95,.38], lower = [.08,.66,.95,.82];
    const closingLeft = [.04,.34,.173,.49], closingRight = [.171,.34,.26,.49];
    const snapshot = () => page.evaluate(() => CompanionPDF.attachment().pdf);
    const preview = () => page.locator('.pdf-reading-page').evaluateAll(pages =>
        pages.map(p => Array.from(p.querySelectorAll('.pdf-boxes .pdf-box'), b => Number(b.textContent))));
    async function draw(number, [left,top,right,bottom]) {
        await el('pdf-page').selectOption(String(number));
        const paper = page.locator('.pdf-reading-page[data-page="' + number + '"]');
        // Bring the entire gesture into the reader before sending real pointer input.
        await paper.evaluate((p,y) => {
            const scroll = document.querySelector('#pdf-scroll');
            const rect = p.getBoundingClientRect();
            scroll.scrollTop += rect.top + y*rect.height - scroll.getBoundingClientRect().top - scroll.clientHeight/2;
        }, (top+bottom)/2);
        const rect = await paper.boundingBox();
        await page.mouse.move(rect.x+rect.width*left,rect.y+rect.height*top);
        await page.mouse.down();
        await page.mouse.move(rect.x+rect.width*right,rect.y+rect.height*bottom,{steps:4});
        await page.mouse.up();
    }
    async function mark() {
        await openPdfMenu(page);
        await el('pdf-start-marking').click();
    }
    await page.setViewportSize({width:390,height:844});
    for (const control of ['pdf-find-area','pdf-select-areas']) {
        const rect = await el(control).boundingBox();
        assert(rect && rect.x >= 0 && rect.x+rect.width <= 390);
    }
    await el('pdf-find-area').click();
    await draw(1,[.08,.24,.95,.28]); // Only the treble staff.
    await page.waitForFunction(() => document.querySelector('#pdf-status').textContent.startsWith('No measures found'));
    await draw(2,closingRight);
    await el('pdf-use-score').waitFor({state:'visible'});
    assert.equal(await page.locator('#pdf-boxes .pdf-box').count(),1);
    await el('pdf-measure').selectOption('6');
    await el('pdf-use-score').click();
    await page.setViewportSize({width:1160,height:800});
    await openPdfMenu(page);
    await el('pdf-start-order').click();
    await el('pdf-from').selectOption('5');
    await el('pdf-first').selectOption('6');
    await el('pdf-apply-range').click();
    await page.locator('#pdf-order-done').click();
    const single = await snapshot();
    assert.deepEqual(single.mapping,[1,2,3,4,6,null]);
    assert.deepEqual(Object.keys(single.boxes),['6']);
    assert(single.boxes[6].x >= .17 && single.boxes[6].h > .10);
    await save('Excerpt study');
    await mark();
    await el('pdf-select-areas').click();
    await draw(2,closingLeft);
    await draw(1,upper);
    await el('pdf-undo-area').click();
    await draw(1,lower);
    await draw(1,lower);
    assert.match(await el('pdf-status').textContent(),/overlap/);
    await draw(1,upper);
    assert.equal(await el('pdf-scan-areas').textContent(),'Find measures in 3 areas');
    await el('pdf-measure').selectOption('3');
    await el('pdf-scan-areas').click();
    await el('pdf-correct-page').waitFor({state:'visible'});
    assert(await el('pdf-use-score').isDisabled());
    assert.match(await el('pdf-status').textContent(),/past the last written measure/);
    await el('pdf-measure').selectOption('2');
    assert.match(await el('pdf-status').textContent(),/Measure 6 is already marked/);
    await el('pdf-measure').selectOption('1');
    assert.deepEqual(await preview(),[[1,2,3,4],[5]]);
    await page.setViewportSize({width:390,height:844});
    assert((await el('pdf-scroll').boundingBox()).height > 100);
    const use = await el('pdf-use-score').boundingBox();
    assert(use.x >= 0 && use.x+use.width <= 390);
    if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'excerpt-review.png')});
    await page.setViewportSize({width:1160,height:800});
    await el('pdf-correct-page').click();
    await el('pdf-action').selectOption('remove');
    const extra = page.locator('#pdf-boxes .pdf-box').nth(1);
    await extra.scrollIntoViewIfNeeded();
    const rect = await extra.boundingBox();
    await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
    await el('pdf-use').click();
    assert.deepEqual(await preview(),[[1,2,3],[4]]);
    assert.deepEqual(await snapshot(),single);
    assert.deepEqual(await page.evaluate(async () => (await ScoreLibrary.getAllScores())[0].pdf),single);
    await el('pdf-use-score').click();
    const accepted = await snapshot();
    assert.deepEqual(accepted.mapping,single.mapping);
    assert.deepEqual(accepted.boxes[6],single.boxes[6]);
    assert.deepEqual(Object.keys(accepted.boxes),['1','2','3','4','6']);
    assert.deepEqual(Object.values(accepted.boxes).map(b => b.page),[1,1,1,2,2]);
    for (const [n,staff] of [[1,[.69,.78]],[2,[.255,.34]],[3,[.255,.34]],[4,[.369,.455]],[6,[.369,.455]]]) {
        const b = accepted.boxes[n];
        assert(b.y < staff[0] && b.y+b.h > staff[1], 'Both hands in measure ' + n);
    }
    await mark();
    await el('pdf-select-areas').click();
    await draw(1,lower);
    await el('pdf-measure').selectOption('6');
    await el('pdf-scan-areas').click();
    await el('pdf-cancel').waitFor({state:'visible'});
    assert(await el('pdf-use-score').isDisabled());
    await el('pdf-cancel').click();
    assert.deepEqual(await snapshot(),accepted);
    await el('pdf-map').click();
    await openPdfMenu(page);
    const space = el('pdf-scroll-space');
    assert.equal(await space.inputValue(),'standard');
    const geometry = () => page.locator('.pdf-boxes .current').evaluate(box => {
        const scroll = document.querySelector('#pdf-scroll'), frame = scroll.getBoundingClientRect();
        const paper = box.closest('[data-page]').getBoundingClientRect(), rect = box.getBoundingClientRect();
        return {gap:rect.top-frame.top,width:paper.width,room:scroll.clientHeight-rect.height,
            annotation:paper.top + (1-334/792)*paper.height - frame.top};
    });
    async function expectSpace(fraction) {
        const g = await geometry();
        assert(Math.abs(g.gap-Math.min(g.width*fraction,g.room))<2,JSON.stringify(g));
        return g;
    }
    for (const [choice,fraction] of [['compact',.06],['standard',.15],['extra',.24]]) {
        await space.selectOption(choice);
        const g = await expectSpace(fraction);
        if (choice === 'extra') assert(g.annotation >= 0,'Annotation above the lower passage stays visible');
    }
    await el('btn-scores').click();
    await el('scores-panel').waitFor({state:'hidden'});
    await scrollToPdfPage(page,2);
    await el('btn-reset').click();
    await expectSpace(.24);
    if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'annotated-passage.png')});
    await page.setViewportSize({width:1160,height:490});
    await el('pdf-scroll').evaluate(s => s.scrollTop=s.scrollHeight);
    await el('btn-reset').click();
    const short = await expectSpace(.24);
    assert(short.room < short.width*.24,'The entire box fits in the short viewport');
    await page.setViewportSize({width:1160,height:800});
    await el('btn-play').click();
    await page.waitForFunction(() => document.querySelector('.pdf-boxes [data-measure="2"].current .pdf-beat-mark'));
    await el('btn-play').click();
    await expectSpace(.24);
    await el('btn-reset').click();
    await el('check-autoscroll').evaluate(input => input.click());
    await scrollToPdfPage(page,2);
    const scrollTop = () => el('pdf-scroll').evaluate(s => s.scrollTop);
    const before = await scrollTop();
    await openPdfMenu(page);
    await space.selectOption('compact');
    await el('btn-reset').click();
    assert.equal(await scrollTop(),before);
    await el('btn-play').click();
    await page.waitForFunction(() => document.querySelector('.pdf-boxes [data-measure="2"].current .pdf-beat-mark'));
    await el('btn-play').click();
    assert.equal(await scrollTop(),before);
    await el('check-autoscroll').evaluate(input => input.click());
    await el('btn-reset').click();
    await page.reload();
    await page.evaluate(() => window.__PT_READY__);
    await openScore('Excerpt study');
    assert.deepEqual(await snapshot(),accepted);
    await openPdfMenu(page);
    assert.equal(await space.inputValue(),'compact');
    await el('btn-scores').click();
    await el('scores-panel').waitFor({state:'hidden'});
    await attachOriginal();
    await el('pdf-map').click();
    await openPdfMenu(page);
    assert.equal(await space.inputValue(),'standard');
};
