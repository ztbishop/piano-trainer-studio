// Requires the desktop server and installed Audiveris. Pass the photographed
// Träumerei study for the two-movement case or use the bundled guide example.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
  const pdf = process.argv[2] || path.join(__dirname,'../docs/examples/five-white-keys.pdf');
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await page.route(/^https?:/,r => new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
    await page.addInitScript(() => {
      localStorage.setItem('pt_firstRunIntroSeen','true');
      localStorage.setItem('pt_fullscreenOnPlay','false');
    });
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#btn-scores').click();
    assert(await page.locator('#pdf-attach').isDisabled());
    const button = page.locator('#scores-panel').getByRole('button',{name:'Open File',exact:true});
    let scans = 0;
    page.on('request',req=>{ if (req.url()===origin+'/desktop/audiveris' && req.method()==='POST') scans++; });
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'),button.click()]);
    await chooser.setFiles(pdf);
    const dialog = page.locator('#pdf-analysis');
    const confirm = dialog.getByRole('button',{name:'Create practice score (experimental)',exact:true});
    await confirm.waitFor();
    await dialog.locator('[data-field="engine"]').selectOption('audiveris');
    assert.equal(scans,0);
    const prompt = await dialog.boundingBox();
    assert(prompt.x>=0 && prompt.x+prompt.width<=391);
    await confirm.click();
    if (!process.argv[2]) {
      const open = dialog.getByRole('button',{name:'Open practice score',exact:true});
      await open.waitFor({timeout:300000});
      assert.equal(scans,1);
      assert(await dialog.getByRole('link',{name:'Download MXL'}).isVisible());
      assert.equal(await dialog.locator('h2').innerText(),'Practice score ready');
      await open.click();
      await page.locator('#pdf-highlight-review').waitFor();
      assert.deepEqual(await page.evaluate(() => [
        AppState.currentScoreFileType, osmd.Sheet.SourceMeasures.length, CompanionPDF.attachment().pdf.fileName
      ]),['mxl',8,path.basename(pdf)]);
      await page.locator('#pdf-highlight-review [data-field="cancel"]').click();
      await page.locator('#pdf-toggle').click();
      await page.locator('[data-view="split"]').click();
      await page.locator('#score-stage.pdf-split').waitFor();
      console.log('Audiveris opened Five White Keys as an eight-measure score beside the original page.');
      return;
    }
    await dialog.getByRole('button',{name:'Open movement as score'}).waitFor({timeout:300000});
    assert.equal(scans,1);
    const bounds = await dialog.boundingBox();
    assert(bounds.x>=0 && bounds.x+bounds.width<=391);
    if (process.env.PT_TEST_SCREENSHOTS) await dialog.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'create-score-movements.png')});
    assert.equal(await dialog.locator('[data-field="movements"] option').count(),2);
    await dialog.getByRole('button',{name:'Open movement as score'}).click();
    await page.waitForFunction(() => !!window.CompanionPDF?.attachment());
    const snapshot = () => page.evaluate(async () => {
      const {file,pdf} = CompanionPDF.attachment();
      return {name:AppState.currentScoreFileName, type:AppState.currentScoreFileType,
        measures:osmd.Sheet.SourceMeasures.length, hash:LibraryPDF.hash(await file.arrayBuffer()),
        pdfName:pdf.fileName, ref:pdf.hash};
    });
    const before = await snapshot();
    assert.equal(before.name,path.parse(pdf).name+' - Movement 1.mxl');
    assert.equal(before.type,'mxl');
    assert.equal(before.measures,25);
    assert.equal(before.pdfName,path.basename(pdf));
    assert.equal(before.hash,before.ref);
    assert.equal(await page.evaluate(() => CompanionPDF.attachment().file.size),fs.statSync(pdf).size);
    const highlights = page.locator('#pdf-highlight-review');
    const field = name => highlights.locator('[data-field="'+name+'"]');
    await field('save').waitFor();
    const firstBar = await field('bar').inputValue();
    await field('clear').click();
    await highlights.getByRole('button',{name:'Save positions'}).click();
    assert.equal(await page.evaluate(()=>Object.keys(CompanionPDF.attachment().pdf.boxes).length),25);
    await page.setViewportSize({width:1280,height:820});
    await page.locator('#mode-wait').evaluate(r => r.click());
    await page.locator('#btn-play').click();
    await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.some(n => n.midi===60));
    await page.evaluate(() => {triggerVirtualKey(60,true,'midi');triggerVirtualKey(60,false,'midi');});
    assert(await page.evaluate(() => AppState.score.correct>0));
    await page.locator('#btn-reset').click();
    await page.locator('#scores-panel.is-closing').waitFor({state:'hidden'});
    if (!await page.locator('#scores-panel').isVisible()) await page.locator('#btn-scores').click();
    await page.locator('#btn-scores-save-current').click();
    await page.getByLabel('Score title').fill('Practice from print');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await page.waitForFunction(() => document.querySelector('#scores-status').textContent.startsWith('Saved '));
    await page.reload();
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({hasText:'Practice from print'}).click();
    await page.waitForFunction(() => !!window.CompanionPDF?.attachment());
    assert.deepEqual(await snapshot(),before);
    // The generated score already carries its scan. Reuse it offline after reopening.
    let submissions=0;
    await page.route('**/desktop/audiveris',r => {
      if (r.request().method()==='POST') submissions++;
      return r.fulfill({status:404,body:'Not found'});
    });
    await page.locator('#pdf-toggle').click();
    await page.locator('[data-view="notation"]').click();
    await openPdfMenu(page);
    await page.getByRole('button',{name:'Edit note positions…'}).click();
    await page.locator('#pdf-edit-positions').click();
    assert(!(await field('missing').isDisabled()));
    await field('missing').click();
    await field('bar').selectOption(firstBar);
    await field('attack').selectOption('0');
    assert.match(await field('attack').locator('option:checked').textContent(),/missing/);
    await page.waitForFunction(()=>!document.querySelector('#pdf-highlight-review [data-field="picture"]').disabled);
    await field('picture').click({position:{x:4,y:5}});
    await field('save').click();
    await page.reload();
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({hasText:'Practice from print'}).click();
    await page.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    assert(Number.isFinite(await page.evaluate(n=>CompanionPDF.attachment().pdf.boxes[n].highlights.points[0].x,firstBar)));
    assert.equal(submissions,0);
    await openPdfMenu(page);
    page.once('dialog',d=>d.accept());
    await page.locator('#pdf-forget').click();
    await require('./pdf-menu.cjs').openCursorSetup(page);
    await page.getByRole('button',{name:'Use existing scan'}).click();
    await highlights.getByRole('button',{name:'Save positions'}).waitFor();
    await highlights.getByRole('button',{name:'Cancel'}).click();
    assert.deepEqual(await snapshot(),before);
    assert.equal(submissions,0);
    await page.unroute('**/desktop/audiveris');
    // Exercise cancel and the single-movement preview without a second transcription.
    const fixture = fs.readFileSync(path.join(__dirname,'fixtures/pickup-labels.mxl')).toString('base64');
    const movement = {name:'score.mxl',data:fixture};
    let movements = [movement,movement];
    await page.route('**/desktop/audiveris',r => r.fulfill({json:r.request().method()==='GET'
      ? {desktop:true,installed:true} : {movements}}));
    await openPdfMenu(page);
    await page.locator('#pdf-score-file').setInputFiles(pdf);
    await dialog.locator('[data-field="engine"]').selectOption('audiveris');
    await confirm.click();
    await dialog.getByRole('button',{name:'Open movement as score'}).waitFor();
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    assert.deepEqual(await snapshot(),before);
    movements = [movement];
    await page.locator('#pdf-score-file').setInputFiles(pdf);
    await dialog.locator('[data-field="engine"]').selectOption('audiveris');
    await confirm.click();
    await dialog.locator('[data-field=download]').waitFor();
    assert.deepEqual(await snapshot(),before);
    const bytes=await dialog.locator('[data-field=download]').evaluate(async a=>{
      const content=new Uint8Array(await (await fetch(a.href)).arrayBuffer());
      return btoa(String.fromCharCode(...content));
    });
    assert.equal(bytes,fixture);
    await dialog.getByRole('button',{name:'Open practice score'}).click();
    await page.waitForFunction(name => AppState.currentScoreFileName===name && !!CompanionPDF.attachment(),
      path.parse(pdf).name+'.mxl');
    console.log('PDF alone produced two movements. Opened the first as a 25-measure MXL, graded middle C, and reopened the score with its source PDF.');
  } finally { await browser.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1;});
