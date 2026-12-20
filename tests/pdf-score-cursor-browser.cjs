// This grand staff has repeats and a leading rest, but no printed MusicXML widths.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const {openCursorSetup} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => path.join(__dirname,'fixtures','piano-entrances.'+ext);

// Repeat only the first printed measure. Later measures must stay unplaced.
function firstMeasureMidi() {
  const track=[0,0xc0,0];
  for (let bar=0;bar<16;bar++) {
    let delay=48; // Opening eighth rest at 96 ticks per quarter
    for (const pitch of [50,52,53,55,53,52,50]) {
      track.push(delay,0x90,pitch,92,0,0x90,pitch+24,92,48,0x80,pitch,0,0,0x80,pitch+24,0);
      delay=0;
    }
  }
  track.push(0,0xff,0x2f,0);
  const buffer=Buffer.concat([Buffer.from('MThd'),Buffer.from([0,0,0,6,0,0,0,1,0,96]),
    Buffer.from('MTrk'),Buffer.from([0,0,track.length>>8,track.length&255]),Buffer.from(track)]);
  return {name:'first.mid',mimeType:'audio/midi',buffer};
}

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
    async function openPair(score=fixture('musicxml')) {
      await page.goto(origin);
      await page.evaluate(()=>window.__PT_READY__);
      await el('file-input').setInputFiles(score);
      // Imported MIDI is stored as a converted MusicXML file.
      const name=typeof score==='string' ? path.basename(score) : score.name.replace(/\.mid$/,'.musicxml');
      await page.waitForFunction(name=>AppState.currentScoreFileName===name && !document.querySelector('#pdf-attach').disabled,name);
      await el('pdf-file').setInputFiles(fixture('pdf'));
      await page.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    }
    async function fromScore(automatic=false) {
      await openCursorSetup(page);
      await el(automatic ? 'pdf-from-score' : 'pdf-place-manually').click();
      await review.waitFor();
      await field('bar').selectOption('1');
      await field('attack').selectOption('0');
      await field('auto-next-missing').uncheck();
    }
    await openPair();
    await openCursorSetup(page);
    assert(await el('pdf-from-score').isDisabled(),'Mark measures first');
    assert(await el('pdf-place-manually').isDisabled());
    assert.equal(await el('pdf-from-score').innerText(),'Find notes automatically');
    assert(await el('pdf-import-positions').isVisible());
    assert(await el('pdf-analyze').isHidden(),'An unavailable launcher must not offer a local scan');
    assert(await el('pdf-mask-scan').isHidden());
    await el('pdf-close-setup').click();
    await el('pdf-find').click();
    await el('pdf-use-score').click();
    const original = await snapshot();
    assert.equal(Object.keys(original.boxes).length,16);

    await fromScore(true);
    assert.match(await field('summary').textContent(),/Found 126 positions/);
    assert.equal(await field('markers').locator('i').count(),7);
    await field('cancel').click();
    assert.deepEqual(await snapshot(),original,'Automatic matches are a draft');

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
    assert.equal(await el('pdf-resume-positions').textContent(),'Edit note positions…');
    await fromScore(true);
    assert.match(await field('summary').textContent(),/Found 125 positions.*Kept 1 saved/);
    assert.equal(await field('markers').locator('i').count(),7);
    await field('cancel').click();
    assert.deepEqual(await snapshot(),saved,'Finding notes again retained the saved point');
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
    await el('btn-reset').click();

    // MIDI has no MusicXML layout. Use the live reader's printed head matches
    // and never promote time-only estimates to saved note positions.
    await openPair(firstMeasureMidi());
    const converted = await page.evaluate(() => AppState.currentScoreData);
    assert.match(converted, /<miscellaneous-field name="piano-trainer-import">midi<\/miscellaneous-field>/);
    assert.match(converted, /default-x=/, 'The renderer retains the generated notation layout');
    await el('pdf-find').click();
    await el('pdf-use-score').click();
    await fromScore(true);
    assert.match(await field('summary').textContent(),/Found 7 positions/);
    assert.equal(await field('markers').locator('i').count(),7);
    await field('save').click();
    await review.waitFor({state:'hidden'});
    const midi=(await snapshot()).boxes;
    assert.equal(midi[1].highlights.points.filter(p=>p.x!==null).length,7);
    assert(Math.abs(midi[1].highlights.points[0].x-x)<.01);
    assert(Object.values(midi).slice(1).every(box=>!box.highlights?.points.some(p=>p.x!==null)));
    await openPair({name:'reopened.musicxml',mimeType:'application/xml',buffer:Buffer.from(converted)});
    assert.deepEqual((await snapshot()).boxes,midi);
    await fromScore(true);
    assert.match(await field('summary').textContent(),/No new matches.*Kept 7 saved/);
    await field('cancel').click();
    assert.equal(analyses,0);
    console.log('Passed automatic and manual PDF marking, partial save, reopen and Wait for Me cursor without Audiveris.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error); process.exitCode=1;});
