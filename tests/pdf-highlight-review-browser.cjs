// Regression for crossed attacks, library failures and preview-only PDF padding.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => fs.readFileSync(path.join(__dirname,'fixtures','piano-entrances.'+ext));

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    const data = fixture('pdf').toString('base64');
    const hash = await page.evaluate(d=>LibraryPDF.hash(Uint8Array.from(atob(d),c=>c.charCodeAt(0)).buffer),data);
    const box = {page:1,x:174/1440,y:275/1864,w:380/1440,h:212/1864};
    const points = [.25,null,.7].map((x,i)=>({t:(i+1)*12500000,x}));
    const longer = [.1,null,null,.48,null,null,.9,null].map((x,i)=>({t:i*12500000,x}));
    longer[1].candidates = [.24,.52];
    longer[2].candidates = [.34];
    const boxes = {1:{...box,highlights:{source:1,points}},
      9:{...box,x:87/1440,y:1084/1864,w:364/1440,highlights:{source:9,points:longer}}};
    await page.evaluate(b=>ScoreLibrary.importBackup(b),{version:2,folders:[],pdfs:[{hash,data}],
      scores:[{id:'review',title:'Review test',fileName:'study.musicxml',rawData:{kind:'text',text:fixture('musicxml').toString()},
        pdf:{hash,fileName:'study.pdf',pageCount:1,boxes,mapping:[]}}]});
    const dialog = page.locator('#pdf-highlight-review');
    const field = name=>dialog.locator('[data-field="'+name+'"]');
    const snapshot = ()=>page.evaluate(()=>CompanionPDF.attachment().pdf);
    async function edit() {
      await openPdfMenu(page);
      await page.locator('#pdf-resume-positions').click();
      await page.locator('#pdf-edit-positions').click();
      await page.waitForFunction(()=>!document.querySelector('#pdf-highlight-review [data-field=picture]').disabled);
    }
    async function reopen() {
      await page.reload();
      await page.evaluate(() => window.__PT_READY__);
      await page.locator('#btn-scores').click();
      if (page.viewportSize().width<500) await page.locator('.scores-folder-list-item').filter({hasText:'All Scores'}).click();
      await page.locator('.scores-item-button').filter({hasText:'Review test'}).click();
      await page.waitForFunction(()=>!!window.CompanionPDF?.attachment());
      await edit();
    }
    async function save() {
      await field('save').click();
      await dialog.waitFor({state:'hidden',timeout:4000});
    }
    async function moveSlider(x) {
      await field('slider').evaluate((el,x)=>{
        el.value=x;
        el.dispatchEvent(new Event('input'));
      },x);
    }
    async function inspect(name) {
      for (const action of ['status','undo','save','cancel','warning']) {
        const target = field(action);
        if (action==='warning' && await target.isHidden()) continue;
        assert(await target.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          return rect.top>=0 && rect.bottom<=innerHeight && rect.x>=0 && rect.right<=innerWidth;
        }),action+' stays in view');
      }
      if (process.env.PT_TEST_SCREENSHOTS) {
        await dialog.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'review-'+name+'.png')});
      }
    }
    await reopen();
    const before = await snapshot();
    assert.equal(await field('reference-staff').locator('[data-pitch]').count(),2);
    const aspect = await field('picture').locator('canvas').evaluate(c=>c.width/c.height);
    assert(Math.abs(aspect-380/212)<.01,'keep the ordinary grand staff at its original scale');
    await field('auto-next-missing').check();
    await field('attack').selectOption({index:1});
    const originalStatus = await field('status').textContent();
    await field('picture').click({position:{x:5,y:30}});
    assert.match(await field('warning').innerText(),/Measure 1 .*attack 2 after attack 1/);
    assert(await field('placed').isHidden());
    for (const x of [.25,.7,.91]) {
      await moveSlider(x);
      assert.match(await field('warning').innerText(),x===.25?/after attack 1/:/before attack 3/);
      assert.equal(await field('slider').inputValue(),'0.5');
      assert.equal(await field('attack').inputValue(),'1');
      assert.equal(await field('status').textContent(),originalStatus);
    }
    assert(await field('undo').isDisabled(),'rejected placements leave no undo steps');
    await inspect('grand');
    await page.setViewportSize({width:1366,height:695});
    await inspect('laptop');
    assert.match(await field('status').innerText(),/6 missing positions · 1 in this measure/);
    await field('slider').scrollIntoViewIfNeeded();
    const slider=await field('slider').boundingBox();
    await page.mouse.move(slider.x+slider.width/2,slider.y+slider.height/2);
    await page.mouse.down();
    await page.mouse.move(slider.x+slider.width*.61,slider.y+slider.height/2,{steps:8});
    await page.mouse.up();
    assert(await field('undo').isEnabled());
    await field('undo').click();
    assert(await field('undo').isDisabled(),'one slider drag takes one Undo');
    assert.match(await field('attack').locator('option:checked').innerText(),/missing/);
    await moveSlider(.25);
    await page.setViewportSize({width:390,height:680});
    const scroll = dialog.locator('.pdf-review-scroll');
    assert(await scroll.evaluate(el=>el.scrollHeight>el.clientHeight));
    await inspect('grand-phone');
    await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
    await inspect('scrolled');
    await save();
    await reopen();
    assert.deepEqual((await snapshot()).boxes[1].highlights.points,points);
    await field('missing').click();
    await field('picture').click();
    const placed = Number(await field('slider').inputValue());
    assert(Math.abs(placed-.5)<.01);
    await moveSlider(.7);
    assert.equal(Number(await field('slider').inputValue()),placed);
    await save();
    await page.setViewportSize({width:1280,height:720});
    await reopen();
    assert(await field('undo').isDisabled(),'saved changes are outside the new draft');
    const corrected = await snapshot();
    assert(Math.abs(corrected.boxes[1].highlights.points[1].x-placed)<.001);
    assert.deepEqual(corrected.mapping,before.mapping);
    const {highlights,...geometry} = corrected.boxes[1];
    assert.deepEqual(geometry,box);
    await field('bar').selectOption('9');
    await field('auto-next-missing').check();
    await field('auto-suggest').check();
    await field('attack').selectOption('1');
    await moveSlider(.48);
    assert.match(await field('warning').innerText(),/before attack 4/);
    assert.equal(await field('slider').inputValue(),'0.24');
    await page.waitForFunction(()=>!document.querySelector('#pdf-highlight-review [data-field=picture]').disabled);
    const width = (await field('picture').boundingBox()).width;
    await field('picture').click({position:{x:width/4,y:30}});
    assert.equal(await field('attack').inputValue(),'2');
    assert.equal(await field('slider').inputValue(),'0.34');
    await field('markers').locator('.suggestion').waitFor();
    await field('cancel').click();
    await reopen();
    assert.deepEqual(await snapshot(),corrected);
    await field('missing').click();
    await field('auto-suggest').check();
    await field('markers').locator('.suggestion').waitFor();
    await field('accept').click();
    assert.equal(await field('attack').inputValue(),'1','automatic previews alone do not advance');
    await field('clear').click();
    await field('auto-next-missing').check();
    await field('accept').click();
    assert.equal(await field('attack').inputValue(),'2','accepting advances to the next gap in this measure');
    assert.equal(await field('markers').locator('.suggestion').evaluate(line=>line.style.left),'34%');
    assert.match(await field('attack').locator('option:checked').textContent(),/missing/);
    await save();
    await reopen();
    corrected.boxes[9].highlights.points[1].x=.24;
    assert.deepEqual(await snapshot(),corrected,'only the accepted suggestion survives reload');
    await field('clear').click();
    await page.evaluate(()=>{ScoreLibrary.updatePdfMapping=async()=>{throw Error('Test write failed');};});
    await field('save').click();
    assert.match(await field('warning').innerText(),/Test write failed/);
    assert(await field('undo').isEnabled(),'failed save keeps the draft history');
    assert.match(await field('attack').locator('option:checked').textContent(),/missing/);
    assert.deepEqual(await snapshot(),corrected);
    await field('cancel').click();
    await reopen();
    assert.deepEqual(await snapshot(),corrected);
    // A failed transaction can also be retried without redrawing the position.
    await moveSlider(.21);
    await page.evaluate(()=>{
      const write=ScoreLibrary.updatePdfMapping;
      ScoreLibrary.updatePdfMapping=async()=>{
        ScoreLibrary.updatePdfMapping=write;
        throw Error('Retry this write');
      };
    });
    await field('save').click();
    assert.match(await field('warning').innerText(),/Retry this write/);
    assert.equal(await field('slider').inputValue(),'0.21');
    await save();
    await reopen();
    assert.equal((await snapshot()).boxes[1].highlights.points[0].x,.21);
    // Simulate an edit elsewhere while the old review is still open.
    await page.evaluate(()=>document.querySelector('#pdf-show-boxes').onchange());
    await field('save').click();
    assert.match(await field('warning').innerText(),/markings changed/);
    await field('cancel').click();

    const imported = await page.evaluate(async box=>{
      const {importPositions} = await import('./js/pdf-audiveris.js');
      // The entrance fixture has an eighth rest, then seven octave chords.
      const notes = [...'DEFGFED'].map((step,i)=>[5,3].map(octave=>
        '<note default-x="'+(i*10+4)+'">'+(octave===3?'<chord/>':'')+
        '<pitch><step>'+step+'</step><octave>'+octave+'</octave></pitch><duration>1</duration></note>').join(''));
      const xml = '<score-partwise><part><measure width="100"><attributes><divisions>2</divisions></attributes>'+
        '<note><rest/><duration>1</duration></note>'+notes.join('')+'</measure></part></score-partwise>';
      const points = [null,null,.2,null,.65,null,null].map((x,i)=>({t:(i+1)*12500000,x}));
      const [row] = await importPositions(xml,{boxes:{1:{...box,highlights:{source:1,points}}},
        score:osmd.Sheet.SourceMeasures,first:1,firstPage:1,sourceFor:n=>n});
      return row.points.map(p=>p.x);
    },box);
    assert.deepEqual(imported,[.1,null,.2,.4,.65,null,.7]);

    // Render known ledger notes on a short staff and a second staff flush with
    // the bottom of the page. A neighboring system ends just above the first.
    await page.evaluate(async()=>{
      const {highlightReview} = await import('./js/pdf-highlight-review.js');
      const {mountPdfEditor} = await import('./js/pdf-editor-layout.js');
      const root = document.createElement('div');
      mountPdfEditor(root);
      const review = root.querySelector('#pdf-highlight-review');
      document.querySelector('#pdf-highlight-review').replaceWith(review);
      const rows = [390,1340,280].map((y,i)=>({number:i+1,labels:new Map(),referenceNotes:new Map(),
        box:{page:1,x:.2,w:.32,y:y/1400,h:60/1400},points:[{t:0,x:null},{t:1,x:.75}]}));
      const pdf = {getPage:async()=>({
        getViewport:({scale})=>({width:1000*scale,height:1400*scale}),
        render({canvas,viewport,transform}) {
          const ctx=canvas.getContext('2d'), scale=viewport.width/1000;
          ctx.setTransform(scale,0,0,scale,transform[4],transform[5]);
          for (const y of [290,400,1350]) {
            for (let i=0;i<5;i++) ctx.fillRect(200,y+i*10,320,1);
            for (const [x,dy] of [[280,-20],[440,y===1350?40:60]]) {
              ctx.beginPath();
              ctx.ellipse(x,y+dy,7,5,-.35,0,Math.PI*2);
              ctx.fill();
              for (let d=10;d<=Math.abs(dy-20)-20;d+=10) ctx.fillRect(x-11,y+(dy<0?-d:40+d),22,1);
            }
          }
          return {promise:Promise.resolve(),cancel(){}};
        }
      })};
      highlightReview(review)(rows,pdf,String,()=>{});
    });
    for (const width of [1280,390]) {
      await page.setViewportSize({width,height:width===390?680:720});
      for (const [bar,height] of [['1',119.5],['2',94.5]]) {
        await field('bar').selectOption(bar);
        const picture = field('picture');
        await picture.evaluate(el=>el.scrollIntoView({block:'center'}));
        const crop = await picture.locator('canvas').evaluate(c=>320*c.height/c.width);
        assert(Math.abs(crop-height)<.5,'crop stops at page edge or halfway to the next system');
        const rect = await picture.boundingBox();
        await picture.click({position:{x:rect.width/4,y:rect.height/2}});
        assert(Math.abs(Number(await field('slider').inputValue())-.25)<.005);
        await inspect((bar==='1'?'single':'edge')+width);
      }
    }
    console.log('Verified crossed and equal marks, partial save, reload, stale/error drafts, chord timing, reimport and preview bounds.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
