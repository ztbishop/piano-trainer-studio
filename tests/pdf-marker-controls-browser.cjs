// An optional library backup exercises the same controls on a real saved Audiveris score.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => fs.readFileSync(path.join(__dirname,'fixtures','grand-staff-repeat.'+ext));

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  async function profile() {
    const p = await browser.newPage({viewport:{width:1240,height:820}});
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      localStorage.setItem('pt_fullscreenOnPlay','false');
    });
    await p.goto(origin);
    return p;
  }
  try {
    let p = await profile();
    const data = fixture('pdf').toString('base64');
    const hash = await p.evaluate(d=>LibraryPDF.hash(Uint8Array.from(atob(d),c=>c.charCodeAt(0)).buffer),data);
    const backup = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2],'utf8')) :
      {version:2,folders:[],pdfs:[{hash,data}],scores:[{id:'legacy-markers',title:'Repeat study',fileName:'study.musicxml',
        rawData:{kind:'text',text:fixture('musicxml').toString()},pdf:{hash,fileName:'study.pdf',pageCount:2,
          mapping:[1,2,1,2,3,4],boxes:{1:{page:1,x:.15,y:.2,w:.4,h:.12,highlights:{source:1,points:[{t:0,x:.4}]}}}}}]};
    const title = backup.scores[0].title;
    async function open(name) {
      await p.reload();
      await p.locator('#btn-scores').click();
      await p.locator('.scores-item-button').filter({has:p.getByText(name,{exact:true})}).click();
      await p.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    }
    const snapshot = () => p.evaluate(()=>CompanionPDF.attachment().pdf);
    const menu = async () => {
      if (!await p.locator('#pdf-marker-controls').isVisible()) await openPdfMenu(p);
    };
    async function clear(kind, accept=true) {
      await menu();
      p.once('dialog',d=>accept?d.accept():d.dismiss());
      await p.locator('#pdf-clear-'+kind).click();
    }
    async function play() {
      if (await p.locator('#scores-panel').isVisible()) await p.locator('#btn-scores').click();
      await p.locator('#mode-wait').evaluate(r=>r.click());
      await p.locator('#btn-play').click();
      await p.locator('.active-event[data-printed-position]').waitFor();
    }
    await p.evaluate(b=>ScoreLibrary.importBackup(b),backup);
    await open(title);
    const initial = await snapshot();
    await play();
    await menu();
    const bounds = () => p.locator('.active-event[data-printed-position]').boundingBox();
    const first = await bounds();
    await p.locator('#pdf-show-boxes').uncheck();
    const activeBox = p.locator('button.pdf-box.current');
    assert.equal(await activeBox.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
    assert.equal((await bounds()).x,first.x);
    await p.locator('#pdf-show-notes').uncheck();
    assert(await p.locator('.active-event').isHidden());
    await p.locator('#pdf-show-boxes').check();
    assert(await p.locator('.active-event:not([data-printed-position])').isVisible());
    await p.locator('#pdf-show-notes').check();
    assert.equal((await bounds()).x,first.x);
    await p.locator('#btn-reset').click();
    await menu();
    await p.locator('#pdf-show-boxes').uncheck();
    await p.locator('#pdf-show-notes').uncheck();
    const hidden = await snapshot();
    await p.locator('#btn-scores-save-copy').click();
    await p.getByLabel('Score title').fill('Marker copy');
    await p.getByRole('button',{name:'Save copy',exact:true}).click();
    await p.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    await open('Marker copy');
    assert.deepEqual(await snapshot(),hidden);
    await menu();
    await p.locator('#pdf-show-boxes').check();
    await p.locator('#pdf-show-notes').check();
    const both = await snapshot();
    assert.deepEqual(both.mapping,initial.mapping);
    await clear('boxes',false);
    assert.deepEqual(await snapshot(),both);
    await clear('boxes');
    const notesOnly = await snapshot();
    assert.deepEqual(notesOnly.boxes,{});
    assert.deepEqual(notesOnly.noteAnchors['1'],both.boxes['1']);
    assert.deepEqual(notesOnly.mapping,initial.mapping);
    await open('Marker copy');
    assert.deepEqual(await snapshot(),notesOnly);
    await play();
    const frame = p.locator('.pdf-note-frame.current');
    assert.equal(await frame.evaluate(el=>getComputedStyle(el).borderLeftWidth),'0px');
    assert(Math.abs((await bounds()).x-first.x)<1);
    await p.locator('#btn-reset').click();
    const exported = await p.evaluate(()=>ScoreLibrary.exportBackup());
    await p.close();
    p = await profile();
    await p.evaluate(b=>ScoreLibrary.importBackup(b),exported);
    await open('Marker copy');
    assert.deepEqual(await snapshot(),notesOnly);
    await menu();
    await p.locator('#pdf-start-marking').click();
    await p.locator('#pdf-measure').selectOption('1');
    const sheet = await p.locator('#pdf-sheet').boundingBox();
    await p.mouse.move(sheet.x+sheet.width*.10,sheet.y+sheet.height*.12);
    await p.mouse.down();
    await p.mouse.move(sheet.x+sheet.width*.35,sheet.y+sheet.height*.21);
    await p.mouse.up();
    await p.locator('#pdf-map').click();
    const redrawn = await snapshot();
    assert(redrawn.boxes['1']);
    assert.deepEqual(redrawn.noteAnchors,notesOnly.noteAnchors);
    await play();
    assert(Math.abs((await bounds()).x-first.x)<1);
    await p.locator('#btn-reset').click();
    await clear('notes');
    assert.deepEqual((await snapshot()).noteAnchors,{});
    assert.deepEqual((await snapshot()).boxes,redrawn.boxes);
    await open(title);
    await p.setViewportSize({width:390,height:844});
    await menu();
    for (const id of ['pdf-show-boxes','pdf-show-notes','pdf-clear-boxes','pdf-clear-notes']) {
      const rect = await p.locator('#'+id).boundingBox();
      assert(rect && rect.x>=0 && rect.x+rect.width<=390);
    }
    await clear('notes',false);
    await clear('notes');
    const boxesOnly = await snapshot();
    assert.deepEqual(boxesOnly.mapping,initial.mapping);
    assert.deepEqual(Object.keys(boxesOnly.boxes),Object.keys(initial.boxes));
    for (const [number,box] of Object.entries(initial.boxes)) {
      const {highlights,...geometry} = box;
      assert.deepEqual(boxesOnly.boxes[number],geometry);
    }
    await p.setViewportSize({width:1240,height:820});
    await open(title);
    assert.deepEqual(await snapshot(),boxesOnly);
    console.log('Verified four marker combinations, independent clears, repeat mappings, Save a copy, reopen and backup restore.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
