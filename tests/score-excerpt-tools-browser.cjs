// Only local fixtures. PT_TEST_AUDIVERIS=1 also runs one real recognition job.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {openPdfMenu,openCursorSetup} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const book = path.join(__dirname,'fixtures/grand-staff-excerpts.pdf');
const five = path.join(__dirname,'../docs/examples/five-white-keys.pdf');

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  const p = await browser.newPage({viewport:{width:1280,height:820},hasTouch:true});
  p.setDefaultTimeout(15000);
  const errors = [], posts = [];
  const el = id=>p.locator('#pdf-'+id);
  const ui = key=>p.locator('.excerpt-editor [data-el="'+key+'"]');
  const field = key=>el('analysis').locator('[data-field="'+key+'"]');
  const ready = () => ui('frame').locator('canvas').waitFor();
  const capture = async name=>{
    if (process.env.PT_TEST_SCREENSHOTS) await p.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,'excerpt-'+name+'.png')});
  };
  const attached = () => p.evaluate(async()=>Array.from(new Uint8Array(await CompanionPDF.attachment().file.arrayBuffer()))).then(Buffer.from);
  async function open(file) {
    await el('score-file').setInputFiles(file);
    await field('alternate').waitFor();
  }
  async function drag(x,y,right,bottom) {
    const rect = await ui('frame').boundingBox();
    await p.mouse.move(rect.x+x*rect.width,rect.y+y*rect.height);
    await p.mouse.down();
    await p.mouse.move(rect.x+right*rect.width,rect.y+bottom*rect.height,{steps:5});
    await p.mouse.up();
  }
  async function mask() {
    await field('exclude').check();
    await field('use').click();
    await ready();
    assert(await ui('build').isDisabled());
    assert(await ui('paste').isHidden());
    assert(await ui('tools').isHidden());
  }
  const real = !!process.env.PT_TEST_AUDIVERIS;
  let convert = false, installed = true;
  try {
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.route('**/desktop/audiveris',r=>{
      if (r.request().method()==='POST') {
        posts.push(r.request().postDataBuffer());
        if (!convert) return r.fulfill({status:400,json:{error:'Test copy received'}});
      }
      return convert ? r.continue() : r.fulfill({json:{desktop:true,installed}});
    });
    await p.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      localStorage.setItem('pt_fullscreenOnPlay','false');
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    await p.goto(origin);
    await p.evaluate(()=>window.__PT_READY__);
    const chooseBook = async file=>{
      const [picker] = await Promise.all([p.waitForEvent('filechooser'),field('resume').click()]);
      await picker.setFiles(file);
    };
    await openPdfMenu(p);
    await el('open').click();
    assert.equal(await field('resume').innerText(),'Continue selecting from a PDF…');
    assert(await field('forget').isHidden());
    await capture('resume-new');
    await chooseBook([]);
    assert(await field('resume').isVisible());
    await chooseBook(book);
    await ready();
    assert.equal(await ui('page').inputValue(),'1');
    await ui('cancel').click();
    await field('cancel').click();
    await open(book);
    await field('arrange').click();
    await ready();
    await ui('suggest').click();
    const green = ui('frame').locator('.ex-suggestion');
    assert.equal(await green.count(),2);
    assert.equal(await ui('paper').locator('.ex-clip').count(),0);
    await capture('suggest');
    await green.first().tap();
    assert.equal(await green.count(),1);
    await ui('accept').click();
    assert.equal(await ui('paper').locator('.ex-clip').count(),2);
    await ui('undo').click();
    await ui('redo').click();
    await ui('match').check();
    await ui('next').click();
    await ready();
    await ui('zoom').selectOption('2');
    await ui('cancel').click();
    await field('cancel').click();
    await openPdfMenu(p);
    await el('open').click();
    assert.match(await field('resume').innerText(),/grand-staff-excerpts.pdf/);
    await field('resume').click();
    await ready();
    assert.equal(await ui('page').inputValue(),'2');
    assert.equal(await ui('zoom').inputValue(),'2');
    assert(await ui('build').isDisabled());
    await ui('cancel').click();
    await field('cancel').click();
    await p.reload();
    await p.evaluate(()=>window.__PT_READY__);
    await openPdfMenu(p);
    await el('open').click();
    assert.equal(await field('resume').innerText(),'Continue selecting from a PDF…');
    assert.match(await field('progress').innerText(),/resume on page 2/);
    assert(await field('forget').isVisible());
    await p.setViewportSize({width:390,height:780});
    await capture('resume-reload');
    await chooseBook(book);
    await ready();
    assert.equal(await ui('page').inputValue(),'2');
    assert.equal(await ui('zoom').inputValue(),'2');
    await ui('cancel').click();
    await field('cancel').click();
    await openPdfMenu(p);
    await el('open').click();
    await field('forget').click();
    assert.equal(await field('resume').innerText(),'Continue selecting from a PDF…');
    assert(await field('forget').isHidden());
    assert.equal(await p.evaluate(()=>localStorage.getItem('pt_excerptBookPosition')),null);
    await p.setViewportSize({width:1280,height:820});
    await field('cancel').click();
    console.log('Grand staff suggestions, touch acceptance, undo and same-tab/reselected book positions passed.');

    await open(book);
    await mask();
    await drag(.03,.2,.96,.44);
    await ui('undo').click();
    assert(await ui('build').isDisabled());
    await ui('redo').click();
    await capture('mask');
    await ui('next').click();
    await ready();
    await drag(.02,.02,.9,.16);
    await p.setViewportSize({width:390,height:780});
    await ui('previewTab').tap();
    assert.equal(await ui('output').innerText(),'Page 2 of 2');
    await capture('mask-phone');
    await ui('sourceTab').tap();
    await ui('remove').tap();
    await ready();
    await ui('cancel').click();
    await field('use').waitFor();
    assert.equal(posts.length,0);
    assert(!await field('exclude').isChecked());
    await p.setViewportSize({width:1280,height:820});
    await mask();
    await drag(.03,.2,.96,.44);
    await ui('next').click();
    await ready();
    await drag(.02,.02,.9,.16);
    await ui('build').click();
    await field('progress').filter({hasText:'Test copy received'}).waitFor({timeout:45000});
    assert.equal(posts.length,1);
    const inspect = bytes=>p.evaluate(async data=>{
      const {sourcePages,previewPage} = await import('/js/score-excerpt-render.js');
      const file = new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'test.pdf');
      const sources = await sourcePages([file]);
      const stats = [];
      for (const source of sources) {
        const {canvas,width,height} = await previewPage(source);
        const ink = (top,bottom)=>{
          const pixels = canvas.getContext('2d').getImageData(canvas.width*.06,canvas.height*top,
            canvas.width*.8,canvas.height*(bottom-top)).data;
          return pixels.some((value,i)=>i%4===0 && value<150);
        };
        stats.push([Math.round(width),Math.round(height),ink(.22,.4),ink(.04,.14),ink(.65,.82)]);
      }
      await sources[0].doc.loadingTask.destroy();
      return stats;
    },bytes.toString('base64'));
    const original = await inspect(await fs.readFile(book)), masked = await inspect(posts[0]);
    assert.deepEqual(masked.map(s=>s.slice(0,2)),original.map(s=>s.slice(0,2)));
    assert(original[0][2] && original[1][3]);
    assert(!masked[0][2] && !masked[1][3] && masked[0][4]);
    await field('cancel').click();
    console.log('Two-page exclusions blanked the selected pixels, preserved other music and retained page sizes.');

    installed = false;
    await open(book);
    await field('arrange').click();
    await ready();
    for (const page of [1,2]) {
      if (page===2) { await ui('next').click(); await ready(); }
      await ui('suggest').click();
      assert.equal(await green.count(),page===1 ? 2 : 1);
      // The fixture prints the first line twice, but the MusicXML uses repeat signs.
      await green.first().click();
    }
    await ui('build').click();
    await field('alternate').waitFor();
    assert(await field('exclude').isHidden());
    assert(await field('use').isHidden());
    await p.setViewportSize({width:390,height:780});
    await el('analysis').locator('.pdf-alternatives summary').click();
    await field('savePdf').scrollIntoViewIfNeeded();
    await capture('handoff');
    assert(await el('analysis').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    const [download] = await Promise.all([p.waitForEvent('download'),field('savePdf').click()]);
    const sheet = await fs.readFile(await download.path());
    const [cancel] = await Promise.all([p.waitForEvent('filechooser'),field('alternate').click()]);
    await cancel.setFiles([]);
    await field('alternate').waitFor();
    await p.setViewportSize({width:1280,height:820});
    const [pick] = await Promise.all([p.waitForEvent('filechooser'),field('alternate').click()]);
    await pick.setFiles(path.join(__dirname,'fixtures/grand-staff-repeat.musicxml'));
    await el('find').waitFor();
    assert.deepEqual(await attached(),sheet);
    await el('find').click();
    await el('use-score').click();
    assert.equal(Object.keys(await p.evaluate(()=>CompanionPDF.attachment().pdf.boxes)).length,4);
    installed = true;
    await openCursorSetup(p);
    await el('scan-tools').evaluate(el=>el.open=true);
    await el('mask-scan').check();
    await el('analyze').click();
    await ready();
    await drag(.02,.01,.8,.14);
    await ui('build').click();
    await field('progress').filter({hasText:'Test copy received'}).waitFor({timeout:45000});
    assert.equal(posts.length,2);
    assert(!posts[1].equals(sheet));
    assert.deepEqual(await attached(),sheet);
    await field('cancel').click();
    console.log('Downloaded sheet paired byte-for-byte with MusicXML, found four written measures and survived masked analysis.');

    if (real) {
      convert = true;
      await open(five);
      await mask();
      await drag(.015,.015,.96,.18);
      await ui('build').click();
      await el('analysis').getByRole('button',{name:'Open practice score',exact:true}).click({timeout:180000});
      await p.waitForFunction(()=>CompanionPDF.attachment()?.file.name==='five-white-keys.pdf');
      assert.equal(await p.evaluate(()=>osmd.Sheet.SourceMeasures.length),8);
      const bytes = await fs.readFile(five);
      assert(!posts[2].equals(bytes));
      assert.deepEqual(await attached(),bytes);
      console.log('Installed Audiveris recognized eight measures from a masked copy and retained the original PDF.');
    }
    assert.deepEqual(errors,[]);
  } catch (error) {
    console.error(await p.locator('dialog[open]').allInnerTexts(),errors);
    await capture('tools-failure');
    throw error;
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
