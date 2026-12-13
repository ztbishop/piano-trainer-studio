// This grand staff has repeats and a leading rest, but no printed MusicXML widths.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const {openCursorSetup} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => path.join(__dirname,'fixtures','piano-entrances.'+ext);

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:820}});
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    let analyses = 0;
    await page.route('**/desktop/audiveris',r=>{
      if (r.request().method()==='POST') analyses++;
      return r.abort();
    });
    await page.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    const el = id => page.locator('#'+id);
    const review = el('pdf-highlight-review');
    const field = name => review.locator('[data-field="'+name+'"]');
    const snapshot = () => page.evaluate(()=>CompanionPDF.attachment().pdf);
    async function openPair() {
      await page.goto(origin);
      await page.evaluate(()=>window.__PT_READY__);
      await el('file-input').setInputFiles(fixture('musicxml'));
      await page.waitForFunction(()=>AppState.currentScoreFileName==='piano-entrances.musicxml' && !document.querySelector('#pdf-attach').disabled);
      await el('pdf-file').setInputFiles(fixture('pdf'));
      await page.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    }
    async function fromScore() {
      await openCursorSetup(page);
      await el('pdf-from-score').click();
      await review.waitFor();
      await field('bar').selectOption('1');
      await field('attack').selectOption('0');
      await field('auto-next-missing').uncheck();
    }
    await openPair();
    await openCursorSetup(page);
    assert(await el('pdf-from-score').isDisabled(),'Mark measures first');
    for (const id of ['pdf-analyze','pdf-import-positions']) assert(await el(id).isVisible());
    await el('pdf-close-setup').click();
    await el('pdf-find').click();
    await el('pdf-use-score').click();
    const original = await snapshot();
    assert.equal(Object.keys(original.boxes).length,16);

    await fromScore();
    assert.equal(await field('bar').locator('option').count(),16,'Repeats share written measures');
    assert.equal(await field('attack').locator('option').count(),7,'One attack per chord, none for the opening rest');
    assert.equal(await field('attack').locator('option').filter({hasText:'missing'}).count(),7);
    assert(await field('save').isDisabled());
    assert(await field('auto-suggest').isHidden());
    await field('picture').click();
    assert(await field('save').isEnabled());
    assert.equal(await field('markers').locator('i.selected').count(),1);
    await field('cancel').click();
    assert.deepEqual(await snapshot(),original,'Cancel discards new marks');

    await fromScore();
    // First printed chord at 352.5 on a 1440px page, inside x=174..554.
    const x = (352.5-174)/380;
    await page.waitForFunction(()=>!document.querySelector('#pdf-highlight-review [data-field=picture]').disabled);
    const {width,height} = await field('picture').boundingBox();
    await field('picture').click({position:{x:width*x,y:height/2}});
    await field('save').click();
    await review.waitFor({state:'hidden'});
    const saved = await snapshot();
    assert.deepEqual(saved.mapping,original.mapping);
    for (const [number,{page,x,y,w,h}] of Object.entries(original.boxes)) {
      const b = saved.boxes[number];
      assert.deepEqual([b.page,b.x,b.y,b.w,b.h],[page,x,y,w,h]);
    }
    const points = saved.boxes[1].highlights.points;
    assert.deepEqual(points.map(p=>p.t),Array.from({length:7},(_,i)=>(i+1)*12500000));
    assert(Math.abs(points[0].x-x)<.01);
    assert(points.slice(1).every(p=>p.x===null),'Unconfirmed suggestions stay missing');

    await openPair();
    assert.deepEqual(await snapshot(),saved,'Reopening the pair restores the partial save');
    await fromScore();
    assert.equal(await field('markers').locator('i.selected').count(),1,'Preparing again retains the manual position');
    await field('clear').click();
    await field('cancel').click();
    assert.deepEqual(await snapshot(),saved,'Discarding a second pass preserves saved marks');

    await el('mode-wait').evaluate(r=>r.click());
    await el('btn-play').click();
    const cursor = page.locator('.pdf-box.current .active-event[data-printed-position]');
    await cursor.waitFor();
    const column = await cursor.evaluate(mark=>{
      const line = getComputedStyle(mark,'::after');
      const r = mark.getBoundingClientRect(), box = mark.parentElement.getBoundingClientRect();
      if (line.content==='none' || line.display==='none' || parseFloat(line.width)<=0 ||
          line.backgroundColor==='rgba(0, 0, 0, 0)' || r.height<box.height*.8) return null;
      return (r.left+parseFloat(line.left)-box.left)/box.width;
    });
    assert(Math.abs(column-x)<.01,'Wait for Me paints the vertical line at the saved chord');
    assert.equal(analyses,0);
    console.log('Passed manual PDF note marking, partial save, reopen and Wait for Me cursor without Audiveris.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error); process.exitCode=1;});
