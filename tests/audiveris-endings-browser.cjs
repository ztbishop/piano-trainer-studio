// Pass the Essentials PDF, its uncorrected Audiveris MXL and the repeat-corrected MXL.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openPdfMenu} = require('./pdf-menu.cjs');
const [pdf, raw, corrected] = process.argv.slice(2);
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const range = (a,b) => Array.from({length:b-a+1},(_,i)=>a+i);

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  async function newPage() {
    const p = await browser.newPage();
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await p.goto(origin);
    await p.evaluate(() => window.__PT_READY__);
    return p;
  }
  try {
    const p = await newPage();
    const data = fs.readFileSync(raw).toString('base64');
    let scans = 0;
    await p.route('**/desktop/audiveris',r=>{
      if (r.request().method()==='GET') return r.fulfill({json:{desktop:true,installed:true,pageResolution:true}});
      scans++;
      return r.fulfill({json:{movements:[{name:'score.mxl',data}]}});
    });
    await openPdfMenu(p);
    await p.locator('#pdf-score-file').setInputFiles(pdf);
    await p.locator('#pdf-analysis [data-field=engine]').selectOption('audiveris');
    await p.locator('#pdf-analysis [data-field=use]').click();
    await p.locator('#pdf-analysis').getByRole('button',{name:'Open practice score'}).click();
    const review = p.locator('#pdf-highlight-review');
    const skipped = review.locator('[data-field=skipped]');
    await skipped.waitFor();
    assert.match(await skipped.textContent(),/skips 24 of the measures/);
    assert.equal(await review.locator('[data-field=bar] option').count(),36);
    await review.getByRole('button',{name:'Save positions'}).click();
    assert.equal(scans,1);
    await p.close();

    const q = await newPage();
    await q.locator('#file-input').setInputFiles(corrected);
    await q.waitForFunction(()=>!document.querySelector('#pdf-attach').disabled);
    await q.locator('#pdf-file').setInputFiles(pdf);
    await require('./pdf-menu.cjs').openCursorSetup(q);
    await q.locator('#pdf-analyze').click();
    const result = q.locator('#pdf-highlight-review');
    await result.waitFor({timeout:300000});
    assert(await result.locator('[data-field=skipped]').isHidden());
    console.log(await result.locator('[data-field=status]').innerText());
    await result.getByRole('button',{name:'Save positions'}).click();
    const attachment = await q.evaluate(()=>CompanionPDF.attachment().pdf);
    const boxes = Object.values(attachment.boxes);
    assert.equal(boxes.length,36);
    assert.equal(boxes.filter(b=>b.page===1).length,16);
    assert.equal(boxes.filter(b=>b.page===2).length,20);
    assert.deepEqual(attachment.mapping,[...range(1,32),...range(1,28),...range(33,36)]);
    await q.locator('#mode-wait').evaluate(r=>r.click());
    const bar = Object.keys(attachment.boxes).find(n=>attachment.boxes[n].highlights.points.length>=2);
    assert(bar);
    await q.locator('.pdf-box[data-measure="'+bar+'"]').click();
    await q.locator('#btn-play').click();
    const cursor = q.locator('.pdf-box.current .active-event[data-printed-position]');
    await cursor.waitFor();
    const first = await cursor.boundingBox();
    await q.evaluate(()=>{
      const keys = [...new Set(AppState.expectedNotes.map(n=>n.midi))];
      for (const key of keys) triggerVirtualKey(key,true,'midi');
      for (const key of keys) triggerVirtualKey(key,false,'midi');
    });
    await q.waitForFunction(({x,bar})=>{
      const el = document.querySelector('.pdf-box.current .active-event[data-printed-position]');
      return el?.parentElement.dataset.measure===bar && el.getBoundingClientRect().left>x+1;
    },{x:first.x,bar});
    await q.locator('#btn-reset').click();
    await q.locator('#btn-scores').click();
    await q.locator('#btn-scores-save-current').click();
    const title = 'Some Day My Prince Will Come - Essentials';
    await q.getByLabel('Score title').fill(title);
    await q.getByRole('button',{name:'Save',exact:true}).click();
    await q.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await q.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    const backup = await q.evaluate(()=>ScoreLibrary.exportBackup());
    await q.close();
    const reopened = await newPage();
    await reopened.evaluate(value=>ScoreLibrary.importBackup(value),backup);
    await reopened.reload();
    await reopened.evaluate(() => window.__PT_READY__);
    await reopened.locator('#btn-scores').click();
    await reopened.locator('.scores-item-button').filter({hasText:title}).click();
    await reopened.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    assert.deepEqual(await reopened.evaluate(()=>CompanionPDF.attachment().pdf),attachment);
    if (process.env.PT_TEST_BACKUP_OUTPUT)
      fs.writeFileSync(process.env.PT_TEST_BACKUP_OUTPUT,JSON.stringify(backup),{flag:'wx'});
    console.log('Verified 36 printed measures, two cursor positions in bar',bar+', 64 ordered visits and a portable backup.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
