// Run against the local app with PT_TEST_ORIGIN and an isolated browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

async function dragHandle(page,handle,dx,dy) {
  await handle.scrollIntoViewIfNeeded();
  const b=await handle.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();
  await page.mouse.move(b.x+b.width/2+dx,b.y+b.height/2+dy,{steps:4});
  await page.mouse.up();
}

async function checkRowEdges(page,readBoxes) {
  const el=id=>page.locator('#pdf-'+id);
  const starts=page.locator('#pdf-boxes .pdf-start-handle');
  const ends=page.locator('#pdf-boxes .pdf-end-handle');
  const first=page.getByRole('slider',{name:'Move start of measure 1',exact:true});
  const end=n=>page.getByRole('slider',{name:'Move end of measure '+n,exact:true});
  await el('page').selectOption('2');
  assert.equal(await starts.count(),3,'one start per printed row, even with gaps in numbering');
  assert.equal(await ends.count(),3,'one end per printed row, even with gaps in numbering');
  await el('page').selectOption('1');
  const before=await readBoxes();

  // Dragging either edge past the shared divider must leave its neighbor alone.
  await el('find-page').click();
  await el('use').waitFor();
  const draft=page.locator('#pdf-boxes .pdf-box');
  assert.equal(await draft.count(),2);
  assert.equal(await starts.count(),1);
  assert.equal(await ends.count(),1);
  await page.locator('#pdf-boxes .pdf-barline').first().press('Enter');
  const draftEdge=page.locator('#pdf-boxes [data-gap-edge="end"]');
  const widthBeforeGap=await draft.first().evaluate(el=>parseFloat(el.style.width));
  await draftEdge.press('ArrowLeft');
  assert(await draftEdge.evaluate(el=>el===document.activeElement));
  assert((await draft.first().evaluate(el=>parseFloat(el.style.width)))<widthBeforeGap);
  assert.deepEqual(await readBoxes(),before,'a gap preview must not change saved boxes');
  await el('cancel').click();
  await el('find-page').click();
  await el('use').waitFor();
  const neighbor=await draft.nth(1).getAttribute('style');
  await dragHandle(page,first,(await draft.first().boundingBox()).width+10,0);
  assert.equal(await draft.first().evaluate(el=>parseFloat(el.style.width)),.5);
  assert.equal(await draft.nth(1).getAttribute('style'),neighbor);
  const trimmed=await draft.first().getAttribute('style');
  const divider=await draft.last().evaluate(el=>el.style.left);
  await dragHandle(page,end(2),-(await draft.last().boundingBox()).width-10,0);
  assert.equal(await draft.last().evaluate(el=>parseFloat(el.style.width)),.5);
  assert.equal(await draft.last().evaluate(el=>el.style.left),divider);
  assert.equal(await draft.first().getAttribute('style'),trimmed);
  assert.deepEqual(await readBoxes(),before,'a draft must not change saved boxes');
  const height=await draft.first().evaluate(el=>parseFloat(el.style.height));
  await page.locator('#pdf-boxes [data-height-edge$="-bottom"]').first().press('ArrowDown');
  assert((await draft.first().evaluate(el=>parseFloat(el.style.height)))>height);
  assert.deepEqual(await readBoxes(),before,'a height preview must not change saved boxes');
  await el('action').selectOption('split');
  assert.equal(await starts.count(),0);
  assert.equal(await ends.count(),0);
  await el('cancel').click();
  assert.deepEqual(await readBoxes(),before);

  // A one-measure line supports both handles. Keep the reviewed note in place.
  const width=(await el('sheet').boundingBox()).width;
  await first.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert(await first.evaluate(el=>el===document.activeElement));
  assert(Math.abs(((await readBoxes())[1].x-before[1].x)*width-2)<1e-8);
  await dragHandle(page,first,8,0);
  const after=await readBoxes();
  const noteX=box=>box.x+box.w*box.highlights.points[0].x;
  assert(after[1].x>before[1].x+2/width);
  assert.equal(after[1].automatic,false);
  assert(Math.abs(after[1].x+after[1].w-before[1].x-before[1].w)<1e-8);
  assert(Math.abs(noteX(after[1])-noteX(before[1]))<1e-8);
  await end(1).press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  assert(await end(1).evaluate(el=>el===document.activeElement));
  assert(Math.abs((after[1].w-(await readBoxes())[1].w)*width-2)<1e-8);
  await dragHandle(page,end(1),-8,0);
  const resized=await readBoxes();
  assert.equal(resized[1].x,after[1].x);
  assert(resized[1].w<after[1].w-2/width);
  assert(Math.abs(noteX(resized[1])-noteX(before[1]))<1e-8);
  for (const n of [2,3,7]) assert.deepEqual(resized[n],before[n]);
  return resized[1];
}

async function checkGap(page,readBoxes) {
  const divider=page.locator('#pdf-boxes .pdf-barline');
  const end=page.locator('#pdf-boxes [data-gap-edge="end"]');
  const start=page.locator('#pdf-boxes [data-gap-edge="start"]');
  const before=await readBoxes();
  const rightEdge=box=>box.x+box.w;
  await divider.click();
  assert.equal(await divider.count(),0);
  assert.deepEqual(await readBoxes(),before,'selecting the divider alone must not change either box');
  await dragHandle(page,end,-6,0);
  const left=await readBoxes();
  assert.equal(left[1].x,before[1].x);
  assert(left[1].w<before[1].w);
  assert.deepEqual(left[2],before[2]);
  await dragHandle(page,start,6,0);
  const apart=await readBoxes();
  assert.deepEqual(apart[1],left[1]);
  assert(apart[2].x>before[2].x);
  assert(Math.abs(rightEdge(apart[2])-rightEdge(before[2]))<1e-8);

  // Rebuild the editor from saved geometry, then overshoot to close the gap.
  await page.locator('#pdf-page').selectOption('2');
  await page.locator('#pdf-page').selectOption('1');
  assert.deepEqual(await readBoxes(),apart);
  await dragHandle(page,start,-24,0);
  const closed=await readBoxes();
  assert.deepEqual(closed[1],apart[1]);
  assert(Math.abs(closed[2].x-rightEdge(closed[1]))<1e-8);
  assert(Math.abs(rightEdge(closed[2])-rightEdge(before[2]))<1e-8);
  assert.equal(await divider.count(),1);
  assert.equal(await page.locator('#pdf-boxes [data-gap-edge]').count(),0);
  for (const n of [3,4,7]) assert.deepEqual(closed[n],before[n]);
}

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
  await dragHandle(page,handle('bottom'),0,12);
  const single=await readBoxes();
  assert(single[1].h>forward[1].h);
  assert.equal(single[1].y,forward[1].y);
  assert.deepEqual(single[2],forward[2]);
  await el('height-scope').selectOption('row');
  await dragHandle(page,handle('bottom'),0,8);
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
  await checkGap(page,readBoxes);
  await row();
  await el('action').selectOption('join');
  await split();
  assert.match(await el('status').textContent(),/2 later boxes move from 3–4 to 2–3/);
  await el('use').click();
  const joined=await readBoxes();
  assert.deepEqual(Object.keys(joined),Object.keys(before));
  for (const n of [2,3,7]) assert.deepEqual(joined[n],before[n]);
  // Direct edits work on any drawn row, persist immediately and keep the
  // current tool when moving between pages. No scan or row picker required.
  await el('tool').selectOption('split');
  await split();
  assert.match(await el('progress').textContent(),/Saved in this browser · 5 boxes/);
  assert.deepEqual((await readBoxes())[3],before[2]);
  await el('page').selectOption('2');
  assert.equal(await el('tool').inputValue(),'split');
  await split();
  const multiple=await readBoxes();
  assert.equal(Object.keys(multiple).length,6);
  assert.deepEqual(multiple[5],before[3]);
  assert.deepEqual(multiple[7],before[7]);
  assert.equal(await el('review').isVisible(),false);
  await el('tool').selectOption('join');
  await split();
  await el('page').selectOption('1');
  await split();
  assert.deepEqual(Object.keys(await readBoxes()),Object.keys(before));
  await el('tool').selectOption('draw');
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
    const readBoxes=()=>page.evaluate(()=>CompanionPDF.attachment().pdf.boxes);
    const adjusted=await checkRowEdges(page,readBoxes);
    await checkRowRepair(page,readBoxes);
    const saved=await page.evaluate(()=>CompanionPDF.attachment().pdf);
    assert.equal(saved.boxes[1].x,adjusted.x);
    assert(Math.abs(saved.boxes[1].w-adjusted.w)<1e-8);
    assert.equal(saved.noteAnchors[1].highlights.needsReview,true);
    assert.deepEqual(saved.noteAnchors[1].highlights.points,adjusted.highlights.points);
    assert.equal(saved.noteAnchors[24].highlights.needsReview,undefined);
    await page.setViewportSize({width:1100,height:700});
    await page.reload();
    await page.evaluate(()=>window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({hasText:'Split navigation'}).click();
    await page.waitForFunction(()=>CompanionPDF.attachment());
    assert.deepEqual(await readBoxes(),saved.boxes);
    assert.deepEqual(await page.evaluate(()=>CompanionPDF.attachment().pdf.noteAnchors),saved.noteAnchors);
    console.log('Checked line edges, gaps and row repair at phone width, then reopened the saved boxes and notes.');
    console.log('Both panes reveal measure boxes and note-only measures, including repeat clicks with Auto-scroll on and off.');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
