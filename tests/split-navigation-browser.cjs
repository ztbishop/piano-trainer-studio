// Run against the local app with PT_TEST_ORIGIN and an isolated browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

// Exercise row repair using the visible editor, including cancellation, a page
// break and an existing gap before a correctly numbered later passage.
async function checkRowRepair(page,readBoxes) {
  const el=id=>page.locator('#pdf-'+id);
  const row=async()=>{
    await el('repair-row').click();
    await page.getByRole('dialog').getByRole('button',{name:/^Row 1 ·/}).click();
  };
  const split=async()=>{
    const box=page.locator('#pdf-boxes .pdf-box').first();
    await box.scrollIntoViewIfNeeded();
    const b=await box.boundingBox();
    await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  };
  await el('page').selectOption('1');
  const before=await readBoxes();
  const handle=edge=>page.locator('#pdf-boxes [data-height-edge$="-'+edge+'"]').first();
  await row();await split();
  await el('action').selectOption('draw');
  const draft=page.locator('#pdf-boxes .pdf-box').first();
  const originalHeight=(await draft.boundingBox()).height;
  await handle('bottom').press('ArrowDown');
  assert((await draft.boundingBox()).height>originalHeight);
  assert.deepEqual(await readBoxes(),before,'a height preview must not change saved boxes');
  assert.match(await el('status').textContent(),/2 later boxes move from 2–3 to 3–4/);
  await el('cancel').click();
  assert.deepEqual(await readBoxes(),before);
  await row();await split();
  await el('measure').selectOption('32');
  assert(await el('use').isDisabled(),'block overflow before saving');
  await el('measure').selectOption('1');
  await el('use').click();
  const forward=await readBoxes();
  assert.deepEqual(forward[3],before[2]);
  assert.deepEqual(forward[4],before[3]);
  assert.deepEqual(forward[7],before[7]);
  assert.equal(await el('height-scope').inputValue(),'measure');
  async function dragBottom(pixels) {
    await handle('bottom').scrollIntoViewIfNeeded();
    const b=await handle('bottom').boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await page.mouse.down();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2+pixels,{steps:4});
    await page.mouse.up();
  }
  await dragBottom(12);
  const single=await readBoxes();
  assert(single[1].h>forward[1].h);
  assert.equal(single[1].y,forward[1].y);
  assert.deepEqual(single[2],forward[2]);
  await el('height-scope').selectOption('row');
  await dragBottom(8);
  const aligned=await readBoxes();
  assert(aligned[1].h>single[1].h);
  assert.equal(aligned[2].h,aligned[1].h);
  await handle('top').press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  assert(await handle('top').evaluate(el=>el===document.activeElement));
  const taller=await readBoxes();
  for (const n of [1,2]) {
    assert(taller[n].y<aligned[n].y);
    assert(Math.abs(taller[n].y+taller[n].h-aligned[n].y-aligned[n].h)<1e-8);
    assert.equal(taller[n].x,forward[n].x);
    assert.equal(taller[n].w,forward[n].w);
  }
  for (const n of [3,4,7]) assert.deepEqual(taller[n],forward[n]);
  await el('height-scope').selectOption('measure');
  await row();
  await el('action').selectOption('join');
  await split();
  assert.match(await el('status').textContent(),/2 later boxes move from 3–4 to 2–3/);
  await el('use').click();
  const joined=await readBoxes();
  assert.deepEqual(Object.keys(joined),Object.keys(before));
  for (const n of [2,3,7]) assert.deepEqual(joined[n],before[n]);
  await el('map').click();
}

async function run() {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({viewport:{width:1100,height:700}});
    await page.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await page.goto(process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500');
    await page.evaluate(()=>window.__PT_READY__);
    const data=fs.readFileSync(path.join(__dirname,'fixtures/grand-staff-repeat.pdf')).toString('base64');
    await page.evaluate(async data=>{
      const hash=await LibraryPDF.hash(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
      const box={page:1,x:.15,y:.2,w:.5,h:.12};
      const anchor={...box,page:2,highlights:{source:24,points:[{t:0,x:.5}]}};
      const bars=Array.from({length:32},(_,i)=>'<measure number="'+(i+1)+'">'+
        (i===0?'<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>':'')+
        '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure>');
      const xml='<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'+bars.join('')+'</part></score-partwise>';
      await ScoreLibrary.importBackup({version:2,folders:[],pdfs:[{hash,data}],scores:[{id:'nav',title:'Split navigation',
        fileName:'nav.musicxml',rawData:{kind:'text',text:xml},pdf:{hash,fileName:'nav.pdf',pageCount:2,
          mapping:bars.map((_,i)=>i+1),boxes:{1:{...box,highlights:{source:1,points:[{t:0,x:.3}]}},
            2:{...box,page:2,y:.45},3:{...box,page:2,y:.65},7:{...box,page:2,y:.85}},noteAnchors:{24:anchor}}}]});
    },data);
    await page.reload();
    await page.evaluate(()=>window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({hasText:'Split navigation'}).click();
    await page.locator('#pdf-toggle').click();
    await page.locator('[data-view="split"]').click();
    for (const follow of [true,false]) {
      await page.evaluate(on=>{
        const checkbox=document.querySelector('#check-autoscroll');
        if (checkbox.checked!==on) checkbox.click();
      },follow);
      for (const number of [24,1]) {
        const button=page.getByRole('button',{name:'Go to measure '+number,exact:true});
        for (let i=0;i<2;i++) {
          await page.evaluate(n=>{
            const pane=document.querySelector('#music-area');
            pane.scrollTop=n===1 ? pane.scrollHeight : 0;
            pane.scrollLeft=n===1 ? pane.scrollWidth : 0;
          },number);
          await button.click();
          await page.waitForFunction(n=>{
            const pane=document.querySelector('#music-area').getBoundingClientRect();
            const c=osmd.cursor.cursorElement.getBoundingClientRect();
            return osmd.cursor.Iterator.CurrentMeasureIndex===n-1 && c.top>=pane.top-1 && c.bottom<=pane.bottom+1 &&
              c.left>=pane.left-1 && c.left<pane.right;
          },number,{timeout:5000});
        }
        const point=await page.evaluate(n=>{
          const pane=document.querySelector('#pdf-scroll');
          pane.scrollTop=n===1 ? pane.scrollHeight : 0;
          const box=GeometryEngine.getMeasureBox(n-1);
          const point=new DOMPoint(box.x+box.width/2,box.y+box.height/2).matrixTransform(GeometryEngine.getSvg().getScreenCTM());
          return [point.x,point.y];
        },number);
        await page.mouse.click(...point);
        await page.waitForFunction(n=>{
          const pane=document.querySelector('#pdf-scroll').getBoundingClientRect();
          const b=document.querySelector('#pdf-pages button[data-measure="'+n+'"]').getBoundingClientRect();
          return b.top>=pane.top-1 && b.bottom<=pane.bottom+1;
        },number,{timeout:5000});
        assert.equal(await page.locator('#check-autoscroll').isChecked(),follow);
      }
    }
    await page.setViewportSize({width:390,height:844});
    await require('./pdf-menu.cjs').openPdfMenu(page);
    await page.locator('#pdf-start-marking').click();
    await checkRowRepair(page,()=>page.evaluate(()=>CompanionPDF.attachment().pdf.boxes));
    const saved=await page.evaluate(()=>CompanionPDF.attachment().pdf);
    assert.equal(saved.noteAnchors[1].highlights.needsReview,true);
    assert.deepEqual(saved.noteAnchors[1].highlights.points,[{t:0,x:.3}]);
    assert.equal(saved.noteAnchors[24].highlights.needsReview,undefined);
    await page.setViewportSize({width:1100,height:700});
    await page.reload();
    await page.evaluate(()=>window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({hasText:'Split navigation'}).click();
    await page.waitForFunction(()=>CompanionPDF.attachment());
    assert.deepEqual(await page.evaluate(()=>CompanionPDF.attachment().pdf.boxes),saved.boxes);
    console.log('Both panes reveal measure boxes and note-only measures, including repeat clicks with Auto-scroll on and off.');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
