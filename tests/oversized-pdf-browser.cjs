// Run with the six-page author edition of Arirang and a local Audiveris installation.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openPdfMenu} = require('./pdf-menu.cjs');
const pdf = process.argv[2];
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage();
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
    await page.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await openPdfMenu(page);
    const response = page.waitForResponse(r=>r.url()===origin+'/desktop/audiveris' &&
      r.request().method()==='POST',{timeout:30*60*1000});
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#pdf-open').click();
    await page.getByRole('button',{name:'Choose files…'}).click();
    await (await chooser).setFiles(pdf);
    await page.locator('#pdf-analysis [data-field=engine]').selectOption('audiveris');
    await page.locator('#pdf-analysis [data-field=use]').click();
    const result = await response;
    await page.locator('#pdf-analysis').getByRole('button',{name:'Open practice score'}).click({timeout:60000});
    const dpi = Number(result.request().headers()['x-piano-trainer-pdf-dpi']);
    assert.equal(dpi,160);
    assert.equal(result.status(),200);
    await page.waitForFunction(()=>!!window.CompanionPDF?.attachment(),{},{timeout:60000});
    const opened = await page.evaluate(async()=>{
      const file = CompanionPDF.attachment().file;
      const xml = await extractMusicXmlFromMxl(AppState.currentScoreData);
      const doc = new DOMParser().parseFromString(xml,'application/xml');
      return {measures:osmd.Sheet.SourceMeasures.length,
        pageBreaks:doc.querySelector('score-partwise > part').querySelectorAll('print[new-page="yes"]').length,
        hash:LibraryPDF.hash(await file.arrayBuffer()), name:AppState.currentScoreFileName};
    });
    const originalHash = await page.evaluate(data=>LibraryPDF.hash(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer),
      fs.readFileSync(pdf).toString('base64'));
    assert.equal(opened.hash,originalHash);
    assert.equal(opened.pageBreaks,5);
    assert.equal(opened.name,path.parse(pdf).name+'.mxl');
    assert(opened.measures>0);
    await page.locator('#pdf-highlight-review').getByRole('button',{name:'Save positions'}).click();
    await page.locator('#mode-wait').evaluate(button=>button.click());
    await page.locator('#btn-play').click();
    await page.waitForFunction(()=>AppState.isAudioBusy && AppState.expectedNotes.length>0);
    await page.evaluate(()=>{
      const keys=[...new Set(AppState.expectedNotes.map(n=>n.midi))];
      for (const key of keys) triggerVirtualKey(key,true,'midi');
      for (const key of keys) triggerVirtualKey(key,false,'midi');
    });
    await page.waitForFunction(()=>AppState.score.correct>0);
    if (process.env.PT_TEST_MXL_OUTPUT) {
      const bytes = await page.evaluate(async()=>Array.from(new Uint8Array(await rawDataToArrayBuffer(AppState.currentScoreData))));
      fs.writeFileSync(process.env.PT_TEST_MXL_OUTPUT,Buffer.from(bytes),{flag:'wx'});
    }
    console.log('Opened',opened.measures,'recognized measures at',dpi,'DPI, attached the original PDF and credited the opening input.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
