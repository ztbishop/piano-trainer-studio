// Pass a digital score, the six-page single-staff Arirang PDF and its Audiveris MXL.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const [score,pdf,mxl] = process.argv.slice(2);
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1400,height:900},deviceScaleFactor:1.5});
    const data = fs.readFileSync(mxl).toString('base64');
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.route('**/desktop/audiveris',r=>r.fulfill({json:r.request().method()==='GET' ?
      {desktop:true,installed:true,pageResolution:true} : {movements:[{name:'score.mxl',data}]}}));
    await page.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#file-input').setInputFiles(score);
    await page.waitForFunction(()=>!document.querySelector('#pdf-attach').disabled);
    await page.locator('#pdf-file').setInputFiles(pdf);
    await require('./pdf-menu.cjs').openCursorSetup(page);
    await page.locator('#pdf-analyze').click();
    const review = page.locator('#pdf-highlight-review');
    await Promise.race([
      review.waitFor(),
      page.locator('#pdf-analysis [role="status"]').filter({hasText:'could not open the highlight review'}).waitFor().then(async()=>{
        throw Error(await page.locator('#pdf-analysis [role="status"]').innerText());
      })
    ]);
    await review.getByRole('button',{name:'Save positions'}).click();
    const boxes = await page.evaluate(()=>CompanionPDF.attachment().pdf.boxes);
    assert.equal(new Set(Object.values(boxes).map(b=>b.page)).size,6);
    await page.locator('#mode-wait').evaluate(r=>r.click());
    await page.locator('#btn-play').click();
    const selector='.pdf-box.current .active-event[data-printed-position]';
    const cursor=page.locator(selector);
    // Realtime can turn a previously located cursor into a feedback strip
    // between Playwright calls. Locate and measure it in the same frame.
    const position=async()=> (await page.waitForFunction(selector=>{
      const mark=document.querySelector(selector);
      if (!mark) return false;
      const rect=mark.getBoundingClientRect(), box=mark.parentElement.getBoundingClientRect();
      const paint=getComputedStyle(mark,'::after');
      const x=rect.left+parseFloat(paint.left);
      return {x, column:(x-box.left)/box.width, measure:mark.parentElement.dataset.measure,
        inside:rect.top>=box.top && rect.bottom<=box.bottom && rect.height>box.height*.8,
        visible:paint.content!=='none' && parseFloat(paint.width)>0 && paint.backgroundColor!=='rgba(0, 0, 0, 0)'};
    },selector)).jsonValue();
    const first=await position();
    assert(first.inside && first.visible);
    assert(Math.abs(first.column-boxes[first.measure].highlights.points[0].x)<.01);
    await page.evaluate(()=>{
      const keys=[...new Set(AppState.expectedNotes.map(n=>n.midi))];
      for (const key of keys) triggerVirtualKey(key,true,'midi');
      for (const key of keys) triggerVirtualKey(key,false,'midi');
    });
    await page.waitForFunction(x=>{
      const next=document.querySelector('.pdf-box.current .active-event[data-printed-position]');
      return next && next.getBoundingClientRect().left+parseFloat(getComputedStyle(next,'::after').left)>x+1;
    },first.x);
    const second=await position();
    assert(second.inside && second.visible && first.measure===second.measure);
    if (process.env.PT_CURSOR_SCREENSHOT)
      await cursor.locator('..').screenshot({path:process.env.PT_CURSOR_SCREENSHOT});
    await page.locator('#btn-reset').click();
    await page.locator('#btn-scores').click();
    await page.locator('#btn-scores-save-current').click();
    await page.getByLabel('Score title').fill('Arirang cursor check');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    await page.reload();
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({hasText:'Arirang cursor check'}).click();
    await page.locator('#pdf-view').waitFor();
    assert.deepEqual(await page.evaluate(()=>CompanionPDF.attachment().pdf.boxes),boxes);
    await page.setViewportSize({width:390,height:844});
    await page.locator('#mode-realtime').evaluate(r=>r.click());
    await page.locator('#btn-play').click();
    const reopened=await position();
    assert(reopened.inside && reopened.visible);
    console.log('Verified six pages, two note positions in measure '+first.measure+' and the cursor after library reopen.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
