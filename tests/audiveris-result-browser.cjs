// Exercise the handoff after recognition. Optional arguments replay a real rejected export.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fixtures = path.join(__dirname,'fixtures');
const [score=path.join(fixtures,'grand-staff-repeat.musicxml'), pdf=path.join(fixtures,'grand-staff-repeat.pdf'),
  mxl=path.join(fixtures,'pickup-labels.mxl')] = process.argv.slice(2);
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
  const bytes = fs.readFileSync(mxl);
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const p = await browser.newPage();
    await p.route(/^https?:/,r => new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
    const move = {name:'score.mxl',data:bytes.toString('base64')};
    let movements = [move];
    let finish, job;
    await p.route('**/desktop/audiveris',async route => {
      const request=route.request(), id=request.headers()['x-piano-trainer-job'];
      if (request.method()==='POST') {
        assert.equal(request.headers()['x-piano-trainer-pdf-dpi'],undefined);
        job=id;
        await new Promise(resolve=>{finish=resolve;});
        return route.fulfill({json:{movements}});
      }
      const progress=id===job ? {page:2,total:8,finished:1,step:'HEADS'} : null;
      return route.fulfill({json:id ? {progress} : {desktop:true,installed:true,liveProgress:true}});
    });
    await p.addInitScript(() => localStorage.setItem('pt_firstRunIntroSeen','true'));
    await p.goto(origin);
    await p.evaluate(() => window.__PT_READY__);
    await p.locator('#file-input').setInputFiles(score);
    await p.waitForFunction(() => !document.querySelector('#pdf-attach').disabled);
    await p.locator('#pdf-file').setInputFiles(pdf);
    const analyze = p.locator('#pdf-analyze');
    await p.locator('#pdf-map').waitFor();
    assert.equal(await p.locator('#pdf-tools #pdf-analyze').count(),0);
    const snapshot = () => p.evaluate(() => CompanionPDF.attachment().pdf);
    const before = await snapshot();
    for (const count of [1,2]) {
      movements = Array(count).fill(move);
      await require('./pdf-menu.cjs').openCursorSetup(p);
      await analyze.click();
      const dialog = p.locator('#pdf-analysis');
      await dialog.getByText('Page 2 of 8 · Finding noteheads · 12% of pages processed').waitFor();
      assert(await dialog.getByRole('progressbar').isVisible());
      assert(await dialog.getByText(/^Elapsed /).isVisible());
      finish();
      if (count===2) {
        await dialog.locator('[data-field="movements"]').selectOption('1');
        await dialog.getByRole('button',{name:'Review movement'}).click();
      }
      const recovery = dialog.getByRole('link',{name:'Save Audiveris MXL'});
      await recovery.waitFor();
      assert(!await dialog.getByRole('progressbar').isVisible());
      const status = await dialog.getByRole('status').textContent();
      assert.match(status,/Audiveris finished, but Piano Trainer could not open the highlight review\. .+/);
      console.log(status);
      const pending = p.waitForEvent('download');
      await recovery.click();
      const download = await pending;
      assert.deepEqual(fs.readFileSync(await download.path()),bytes);
      assert.equal(download.suggestedFilename(),path.parse(pdf).name+(count===2?' - Movement 2':'')+'.mxl');
      assert(await dialog.isVisible());
      await dialog.getByRole('button',{name:'Close'}).click();
      assert.deepEqual(await snapshot(),before);
      await p.setViewportSize({width:390,height:844});
    }
    await p.unroute('**/desktop/audiveris');
    let submissions = 0, probes = 0;
    await p.route('**/desktop/audiveris',r=>{
      if (r.request().method()==='POST') submissions++;
      else if (++probes===1) return r.fulfill({json:{desktop:true,installed:true}});
      return r.fulfill({status:404,body:'Not found'});
    });
    await require('./pdf-menu.cjs').openCursorSetup(p);
    await analyze.click();
    await p.locator('#pdf-analysis').getByText(/Restart Piano Trainer with the Desktop launcher/).waitFor();
    assert.equal(submissions,0);
    await p.locator('#pdf-analysis').getByRole('button',{name:'Cancel'}).click();
    await require('./pdf-menu.cjs').openCursorSetup(p);
    assert(await analyze.isHidden());
    assert(await p.locator('#pdf-import-positions').isVisible());
    assert.deepEqual(await snapshot(),before);
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
