// Arguments: the Träumerei study's independent MusicXML, uncropped PDF and first Audiveris MXL.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openPdfMenu} = require('./pdf-menu.cjs');
const [score,pdf,mxl] = process.argv.slice(2);
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const truth = fs.readFileSync(path.join(__dirname,'../docs/diagnostics/fixtures/traumerei-position-study.csv'),'utf8')
  .trim().split(/\r?\n/).slice(1).map(line=>{
    const [bar,attack,,left,right,x,,,,,,,visits]=line.split(',');
    return {bar:+bar,attack:+attack,x:+x,width:right-left,u:(x-left)/(right-left),visits:+visits};
  });

async function main() {
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const p=await browser.newPage({viewport:{width:1360,height:900}});
    p.setDefaultTimeout(12000);
    const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.addInitScript(()=>{localStorage.setItem('pt_firstRunIntroSeen','true');localStorage.setItem('pt_fullscreenOnPlay','false');});
    await p.goto(origin);
    await p.evaluate(() => window.__PT_READY__);
    const el=id=>p.locator('#'+id), field=k=>p.locator('#pdf-highlight-review [data-field="'+k+'"]');
    const snapshot=()=>p.evaluate(()=>CompanionPDF.attachment().pdf);
    await el('file-input').setInputFiles(score);
    await p.waitForFunction(()=>!document.querySelector('#pdf-attach').disabled);
    await el('pdf-file').setInputFiles(pdf);
    await el('pdf-map').waitFor();
    const unedited=await snapshot();
    async function analyze() {
      const endpoint = new URL('/desktop/audiveris',origin).href;
      await p.route(endpoint,route => route.fulfill({status:503,json:{error:'Install Audiveris on this computer and try again.'}}));
      await require('./pdf-menu.cjs').openCursorSetup(p);
      await el('pdf-analyze').click();
      await el('pdf-analysis').getByText('Desktop setup instructions').waitFor();
      await el('pdf-analysis').getByRole('button',{name:'Cancel'}).click();
      assert.deepEqual(await snapshot(),unedited);
      await p.unroute(endpoint);
      await require('./pdf-menu.cjs').openCursorSetup(p);
      await el('pdf-analyze').click();
      const analysis = el('pdf-analysis');
      const movement = analysis.locator('[data-field="movements"]');
      await movement.waitFor({timeout:300000});
      assert.equal(await movement.locator('option').count(),2);
      if (process.env.PT_TEST_SCREENSHOTS) await analysis.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'analysis-movements.png')});
      await analysis.getByRole('button',{name:'Review movement'}).click();
      await field('save').waitFor();
      assert.equal(await field('bar').locator('option').count(),25);
      console.log('Desktop PDF conversion:',await field('status').textContent());
    }
    await el('pdf-position-file').setInputFiles({name:'invalid.mxl',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')});
    await p.waitForFunction(()=>document.querySelector('#pdf-status').textContent.includes('Could not import'));
    assert.deepEqual(await snapshot(),unedited);
    const pick=async()=>{
      const chooser=p.waitForEvent('filechooser');
      await require('./pdf-menu.cjs').openCursorSetup(p);
      await el('pdf-import-positions').click();
      await (await chooser).setFiles(mxl);await field('save').waitFor();
    };
    await pick();
    assert.match(await field('status').textContent(),/11 missing/);
    await p.waitForFunction(()=>!document.querySelector('[data-field="picture"]').disabled);
    if (process.env.PT_TEST_SCREENSHOTS) await el('pdf-highlight-review').screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'highlight-desktop.png')});
    await field('missing').click();
    await field('suggest').click();
    assert.match(await field('attack').locator('option:checked').textContent(),/missing/);
    const dashed = await field('markers').locator('.suggestion').evaluate(tick=>parseFloat(tick.style.left)/100);
    assert(Math.abs(Number(await field('slider').inputValue())-dashed)<=0.001);
    if (process.env.PT_TEST_SCREENSHOTS) await el('pdf-highlight-review').screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'suggestion.png')});
    await field('cancel').click();assert.deepEqual(await snapshot(),unedited);
    if (process.env.PT_TEST_DESKTOP_AUDIVERIS) await analyze();
    else await pick();
    let offered=0, firstCorrect=0, accepted=0;
    for(let i=0;i<11;i++){
      await field('missing').click();
      const bar=Number(await field('bar').inputValue())-1, attack=Number(await field('attack').inputValue())+1;
      const {u,width}=truth.find(e=>e.bar===bar && e.attack===attack);
      await p.waitForFunction(()=>!document.querySelector('[data-field="picture"]').disabled);
      const bounds=await field('picture').boundingBox();
      let used=false;
      if (await field('suggest').isVisible()) {
        offered++;
        await field('suggest').click();
        const count=Number((await field('status').textContent()).match(/of (\d+)/)[1]);
        for (let n=0;n<count;n++) {
          const x=await field('markers').locator('.suggestion').evaluate(tick=>parseFloat(tick.style.left)/100);
          if (Math.abs(x-u)*width*820/1024<=4) {
            await field('accept').click();
            if (!n) firstCorrect++;
            used=true;accepted++;break;
          }
          if (n+1<count) await field('suggest').click();
        }
      }
      if (!used) await field('picture').click({position:{x:u*bounds.width,y:bounds.height/2}});
    }
    console.log('Position suggestions:',{offered,firstCorrect,accepted,manual:11-accepted});
    assert(accepted>=9);
    if (!process.env.PT_TEST_DESKTOP_AUDIVERIS) assert.equal(accepted,9);
    assert.match(await field('status').textContent(),/Every attack/);
    await p.setViewportSize({width:390,height:844});
    const rect=await el('pdf-highlight-review').boundingBox();assert(rect.x>=0 && rect.x+rect.width<=391);
    if (process.env.PT_TEST_SCREENSHOTS) await el('pdf-highlight-review').screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'highlight-phone.png')});
    await field('save').click();await p.setViewportSize({width:1360,height:900});
    const saved=await snapshot();
    assert.equal(Object.keys(saved.boxes).length,25);assert.deepEqual(saved.mapping,unedited.mapping);
    const boxed = await p.evaluate(async () => {
      const {resizeHighlightBox}=await import('./js/pdf-audiveris.js');
      const box={page:1,x:0.1,y:0.1,w:0.4,h:0.1,highlights:{source:1,points:[{t:0,x:0.5},{t:5e7,x:0.9}]}};
      return resizeHighlightBox(box,{...box,w:0.3}).highlights.points;
    });
    assert(Math.abs(boxed[0].x-2/3)<1e-8);assert.equal(boxed[1].x,null);
    await el('btn-scores').click();await el('btn-scores-save-current').click();
    await p.getByLabel('Score title').fill('Reviewed photo');
    await p.getByRole('button',{name:'Save',exact:true}).click();
    await p.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    await p.reload();
    await p.evaluate(() => window.__PT_READY__);
    await el('btn-scores').click();
    await p.locator('.scores-item-button').filter({has:p.getByText('Reviewed photo',{exact:true})}).click();
    await el('pdf-view').waitFor();
    assert.deepEqual(await snapshot(),saved);
    assert.equal((await p.evaluate(()=>AppState.currentScoreData)).trim(),fs.readFileSync(score,'utf8').trim());
    await openPdfMenu(p);await el('pdf-start-marking').click();
    await require('./pdf-menu.cjs').openCursorSetup(p);
    await el('pdf-edit-positions').click();
    const [written,box]=Object.entries(saved.boxes).find(([,b])=>b.highlights.points.some(p=>p.candidates?.includes(p.x)));
    const index=box.highlights.points.findIndex(p=>p.candidates?.includes(p.x));
    await field('bar').selectOption(written);
    await field('attack').selectOption(String(index));
    await field('clear').click();await field('suggest').click();
    assert.match(await field('status').textContent(),/Suggestion/);
    await field('cancel').click();
    assert.deepEqual(await snapshot(),saved);
    await require('./pdf-menu.cjs').openCursorSetup(p);
    await el('pdf-edit-positions').click();
    await field('enabled').uncheck();await field('save').click();
    assert(Object.values((await snapshot()).boxes).every(b=>b.highlights.enabled===false));
    await openPdfMenu(p);await el('pdf-start-marking').click();
    await require('./pdf-menu.cjs').openCursorSetup(p);
    await el('pdf-edit-positions').click();await field('enabled').check();await field('save').click();
    assert.deepEqual(await snapshot(),saved);
    await el('btn-practice').click();await el('mode-realtime').check();await el('btn-practice').click();
    await p.evaluate(()=>{
      window.measured=[];
      const begin=CompanionPDF.beginBeat;
      CompanionPDF.beginBeat=(m,t,len)=>{
        begin(m,t,len);
        const mark=document.querySelector('.pdf-beat-mark.active-event:not(.pdf-tie-cursor)');if(!mark)return;
        const box=mark.parentElement,page=mark.closest('.pdf-reading-page').getBoundingClientRect();
        const rect=mark.getBoundingClientRect();
        measured.push({bar:Number(box.dataset.measure)-1,x:(rect.left+rect.width/2-page.left)*1024/page.width});
      };
      updateTempo('percent',200);
    });
    await el('btn-play').click();await p.waitForFunction(()=>measured.filter(e=>e.bar===24).length>=5,null,{timeout:150000});
    const events=await p.evaluate(()=>measured);
    const order=[0,1,2,3,4,5,6,7,8,...Array.from({length:24},(_,i)=>i+1)];
    const expected=order.flatMap(b=>truth.filter(e=>e.bar===b));
    assert.equal(events.length,expected.length);
    events.forEach((e,i)=>{assert.equal(e.bar,expected[i].bar);assert(Math.abs(e.x-expected[i].x)<4*1024/820,JSON.stringify([e,expected[i]]));});
    await el('btn-reset').click();
    await el('mode-wait').evaluate(radio=>radio.click());
    await el('btn-play').click();
    await p.waitForFunction(()=>AppState.isAudioBusy && AppState.expectedNotes.some(n=>n.midi===60));
    await p.evaluate(()=>{triggerVirtualKey(60,true,'midi');triggerVirtualKey(60,false,'midi');});
    assert(await p.evaluate(()=>AppState.score.correct>0),'The original pickup earns practice credit');
    assert.deepEqual(errs,[]);
    console.log('151 automatic positions, 11 reviewed, 25 saved boxes and all 215 sounding visits verified after library reopen.');
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
