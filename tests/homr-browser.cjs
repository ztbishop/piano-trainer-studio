// Run with the loopback server. PT_TEST_HOMR=1 also exercises an installed official CLI.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openCursorSetup} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const source = path.join(__dirname,'../docs/examples/five-white-keys.pdf');
const xml = fs.readFileSync(path.join(__dirname,'fixtures/grand-staff-repeat.musicxml'));

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const p = await browser.newPage({viewport:{width:390,height:844}});
    const dialog = p.locator('#pdf-analysis');
    const field = name=>dialog.locator('[data-field="'+name+'"]');
    const shots = process.env.PT_TEST_SCREENSHOTS;
    const shot = async name=>{ if (shots) await p.screenshot({path:path.join(shots,'homr-'+name+'.png')}); };
    await p.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    let status = 'static', posts = [];
    await p.route('**/desktop/*',r=>{
      const req = r.request(), engine = req.url().split('/').pop();
      if (status==='static') return r.fulfill({status:404});
      if (status==='real') return r.continue();
      if (req.method()==='GET') return r.fulfill({json:{desktop:true,engine,
        installed:status==='both' || status===engine,version:'1.0.0'}});
      posts.push([engine,req.postDataBuffer()]);
      if (engine==='audiveris') return r.fulfill({status:422,json:{error:'Scan failed'}});
      const data = posts.length===1 ? Buffer.from('<broken>') : xml;
      return r.fulfill({json:{movements:[{name:'score.musicxml',data:data.toString('base64')}]}});
    });
    await p.goto(origin);
    await p.evaluate(()=>window.__PT_READY__);
    await p.locator('#btn-scores').click();
    async function choose() {
      await p.locator('#pdf-score-file').setInputFiles(source);
      await field('alternate').waitFor();
      const exclude = dialog.getByRole('checkbox',{name:'Exclude non-music areas',exact:true});
      assert.equal(await exclude.getAttribute('aria-describedby'),'pdf-exclusion-hint');
      assert.equal(await dialog.locator('#pdf-exclusion-hint').innerText(),'Text and graphics can cause scan errors.');
      assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    for (status of ['static','missing','homr','audiveris','both']) {
      await choose();
      const options = await field('engine').locator('option').evaluateAll(list=>list.map(o=>o.value));
      const desktop = status==='both'?['homr','audiveris']:['static','missing'].includes(status)?[]:[status];
      assert.deepEqual(options,[...desktop,'browser']);
      assert.equal(await field('use').isVisible(),!!options.length);
      assert.equal(await field('setup').isVisible(),!['static','both'].includes(status));
      if (status!=='both') await field('cancel').click();
    }
    assert.equal(await field('engine').inputValue(),'homr');
    await shot('narrow');
    await field('use').click();
    await field('retry').waitFor();
    assert(await field('use').isHidden());
    assert.equal(await dialog.locator('h2').innerText(),'Couldn’t create a practice score');
    assert(await field('retryOptions').evaluate(el=>el.open));
    assert(await field('retryHint').isHidden());
    await shot('failed');
    await field('backToPdf').click();
    await field('alternate').waitFor();
    assert.equal(await field('progress').innerText(),path.basename(source));
    assert(await field('retryOptions').isHidden());
    await field('engine').selectOption('audiveris');
    await field('use').click();
    await field('progress').filter({hasText:'Scan failed'}).waitFor();
    await field('retry').click();
    await field('use').filter({hasText:'Open practice score'}).waitFor();
    await field('retryOptions').waitFor();
    assert.equal(await dialog.locator('h2').innerText(),'Practice score ready');
    assert.match(await field('progress').innerText(),/View → Side by side/);
    assert.equal(await field('cancel').innerText(),'Close');
    assert(await field('retry').isHidden());
    assert(await field('retrySecond').isHidden());
    assert(await field('backToPdf').isHidden());
    await shot('ready');
    await field('retryOptions').locator('summary').press('Enter');
    assert(await field('retryHint').isVisible());
    assert.equal(await field('retry').innerText(),'Audiveris');
    assert.match(await field('retrySecond').innerText(),/190 MB/);
    await shot('expanded');
    assert.deepEqual(posts.map(x=>x[0]),['homr','audiveris','homr']);
    posts.forEach(([,data])=>assert.deepEqual(data,fs.readFileSync(source)));
    await field('retry').click();
    await field('progress').filter({hasText:'Scan failed'}).waitFor();
    await field('retry').waitFor();
    assert(await field('retryOptions').evaluate(el=>el.open));
    assert(await field('download').isHidden());
    assert.deepEqual(posts[3],posts[1]);
    assert.equal(await p.evaluate(()=>!!osmd.Sheet),false);
    await field('cancel').click();
    status = process.env.PT_TEST_HOMR?'real':'both';
    await p.setViewportSize({width:1280,height:820});
    await choose();
    await shot('desktop');
    await field('exclude').check();
    await field('use').click();
    const frame = p.locator('.excerpt-editor [data-el="frame"]');
    await frame.locator('canvas').waitFor();
    const rect = await frame.boundingBox();
    await p.mouse.move(rect.x+.015*rect.width,rect.y+.015*rect.height);
    await p.mouse.down();
    await p.mouse.move(rect.x+.96*rect.width,rect.y+.18*rect.height,{steps:5});
    await p.mouse.up();
    const scan = p.waitForRequest(r=>r.url()===origin+'/desktop/homr' && r.method()==='POST');
    await p.locator('.excerpt-editor [data-el="build"]').click();
    assert(!(await scan).postDataBuffer().equals(fs.readFileSync(source)));
    await field('use').filter({hasText:'Open practice score'}).waitFor({timeout:180000});
    await field('retryOptions').waitFor();
    assert(await field('retry').isHidden());
    await shot('result');
    if (shots && status==='real') await dialog.screenshot({path:path.join(shots,'practice-score-ready.png')});
    const [download] = await Promise.all([p.waitForEvent('download'),field('download').click()]);
    assert(download.suggestedFilename().endsWith('.musicxml'));
    const result = fs.readFileSync(await download.path());
    if (status==='real') assert.match(result.toString(),/<score-partwise/);
    else assert.deepEqual(result,xml);
    if (status!=='real') {
      // Compare the same scan with another desktop converter, then recover
      // from its failure without losing the exclusions or the attached original.
      await field('retryOptions').locator('summary').click();
      await field('retry').click();
      await field('progress').filter({hasText:'Scan failed'}).waitFor();
      await field('retry').click();
      await field('use').filter({hasText:'Open practice score'}).waitFor();
      const masked = posts.slice(-3);
      assert.deepEqual(masked.map(([engine])=>engine),['homr','audiveris','homr']);
      for (const [,body] of masked) assert.deepEqual(body,masked[0][1]);
    }
    await field('use').click();
    await p.locator('#pdf-find').waitFor();
    const bars = await p.evaluate(()=>osmd.Sheet.SourceMeasures.length);
    assert.equal(bars,status==='real'?8:4);
    assert.deepEqual(Buffer.from(await p.evaluate(async()=>Array.from(new Uint8Array(await CompanionPDF.attachment().file.arrayBuffer())))),fs.readFileSync(source));
    assert(await p.locator('#pdf-highlight-review').isHidden());
    status = 'static';
    await openCursorSetup(p);
    await p.locator('#pdf-scan-tools').evaluate(el=>el.open=true);
    assert(await p.locator('#pdf-analyze').isHidden());
    assert(await p.locator('#pdf-reuse').isHidden());
    assert(await p.locator('#pdf-import-positions').isVisible());
    console.log('Passed converter gating, retry, invalid XML, masked export, '+bars+' measures, source attachment and manual positioning.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
