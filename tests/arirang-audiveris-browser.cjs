// Pass the matching digital score, Yenne Lee eight-page PDF, and its Audiveris 5.11 MXL.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const [score,pdf,mxl] = process.argv.slice(2);
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage();
    const staticSite=!!process.env.PT_TEST_STATIC, site=staticSite?'https://trainer.test':origin;
    let desktopRequests=0;
    await page.route(/^https?:/,async route=>{
      const url=new URL(route.request().url());
      if (url.origin!==site) return route.abort();
      if (!staticSite) return route.continue();
      if (url.pathname==='/desktop/audiveris') { desktopRequests++; return route.abort(); }
      const response=await route.fetch({url:origin+url.pathname+url.search});
      return route.fulfill({response});
    });
    // Replay the converter response so this regression does not need to re-scan all eight pages.
    const data=fs.readFileSync(mxl).toString('base64');
    if (!staticSite) await page.route('**/desktop/audiveris',r=>r.fulfill({json:r.request().method()==='GET'
      ? {desktop:true,installed:true} : {movements:[{name:'score.mxl',data}]}}));
    await page.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await page.goto(site);
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#file-input').setInputFiles(score);
    await page.waitForFunction(()=>!document.querySelector('#pdf-attach').disabled);
    await page.locator('#pdf-file').setInputFiles(pdf);
    await require('./pdf-menu.cjs').openCursorSetup(page);
    await page.locator('#pdf-analyze').click();
    if (staticSite) {
      const setup=page.locator('#pdf-analysis');
      await setup.getByText(/Open Piano Trainer with the Desktop launcher/).waitFor();
      await setup.getByRole('button',{name:'Cancel'}).click();
      await page.locator('#pdf-position-file').setInputFiles(mxl);
    }
    const review=page.locator('#pdf-highlight-review');
    await review.getByRole('button',{name:'Save positions'}).waitFor();
    assert(!await page.locator('#pdf-analysis').isVisible());
    const count=await review.locator('[data-field="bar"] option').count();
    assert.equal(count,145);
    console.log(await review.getByRole('status').textContent());
    await review.getByRole('button',{name:'Save positions'}).click();
    const boxes=await page.evaluate(()=>CompanionPDF.attachment().pdf.boxes);
    assert.equal(Object.keys(boxes).length,145);
    assert.equal(new Set(Object.values(boxes).map(b=>b.page)).size,8);
    if (process.env.PT_TEST_BOX_OUTPUT) fs.writeFileSync(process.env.PT_TEST_BOX_OUTPUT,JSON.stringify(boxes));
    const layouts = await page.evaluate(async data=>{
      const {importPositions}=await import('/js/pdf-audiveris.js');
      const xml=await extractMusicXmlFromMxl(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      const [upper,lower]=doc.querySelectorAll('score-partwise > part');
      // Use measure one without saved highlights so an earlier import cannot mask TAB pitches.
      const box={...CompanionPDF.attachment().pdf.boxes[1]};
      delete box.highlights;
      const options={boxes:{1:box},score:[osmd.Sheet.SourceMeasures[0]],first:1,firstPage:1,pages:[],sourceFor:()=>1};
      for (const part of [upper,lower]) [...part.querySelectorAll('measure')].slice(1).forEach(m=>m.remove());
      const run=async()=> (await importPositions(new XMLSerializer().serializeToString(doc),options))[0].points;
      const original=await run();
      const upperBar=upper.querySelector('measure'), lowerBar=lower.querySelector('measure');
      const note=upperBar.querySelector('note:has(pitch)').cloneNode(true);
      note.setAttribute('default-x','1');
      lowerBar.append(note);
      let ambiguous;
      try { await run(); } catch (error) { ambiguous=error.message; }
      const tabClef=upperBar.querySelector('clef').cloneNode(true);
      tabClef.querySelector('sign').textContent='TAB';
      lowerBar.querySelector('attributes').append(tabClef);
      const separate=await run();
      const clef=lowerBar.querySelector('clef').cloneNode(true);
      clef.setAttribute('number','2');
      upperBar.querySelector('attributes').append(clef);
      for (const n of upperBar.querySelectorAll('note')) {
        const staff=n.querySelector('staff') || n.appendChild(doc.createElement('staff'));
        staff.textContent='1';
      }
      const tab=note.querySelector('staff') || note.appendChild(doc.createElement('staff'));
      tab.textContent='2'; upperBar.append(note); lower.remove();
      return {original,separate,combined:await run(),ambiguous};
    },data);
    assert.match(layouts.ambiguous,/separate parts/);
    assert.deepEqual(layouts.separate,layouts.original);
    assert.deepEqual(layouts.combined,layouts.original);
    if (staticSite) assert.equal(desktopRequests,0);
    console.log('Reviewed and applied all 145 written measures across eight pages.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
