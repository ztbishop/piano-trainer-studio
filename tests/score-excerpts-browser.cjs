// Isolated Chrome against the local launcher. Set PT_TEST_AUDIVERIS=1 to
// transcribe the assembled exercise with an installed desktop converter too.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// A small page tree with a large unreferenced stream between it and the
// trailer. Jumping into the book shouldn't have to read that stream.
async function openBook(page) {
  await page.evaluate(()=>{
    const chunks = [], offsets = [0];
    let length = 0;
    function write(part) { chunks.push(part); length += part.length; }
    function object(n,body) {
      offsets[n]=length;
      write(n+' 0 obj\n'+body+'\nendobj\n');
    }
    write('%PDF-1.4\n');
    object(1,'<< /Type /Catalog /Pages 2 0 R >>');
    const refs = Array.from({length:264},(_,i)=>(i+4)+' 0 R');
    object(2,'<< /Type /Pages /Count 264 /Kids ['+refs.join(' ')+'] >>');
    const lines='40 380 500 5 re f\n';
    object(3,'<< /Length '+lines.length+' >>\nstream\n'+lines+'endstream');
    refs.forEach((_,i)=>object(i+4,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources <<>> /Contents 3 0 R >>'));
    const padding = new Uint8Array(10*1024*1024);
    offsets[268] = length;
    write('268 0 obj\n<< /Length '+padding.length+' >>\nstream\n');
    write(padding);
    write('\nendstream\nendobj\n');
    const xref = length;
    write('xref\n0 269\n0000000000 65535 f \n');
    offsets.slice(1).forEach(offset=>write(String(offset).padStart(10,'0')+' 00000 n \n'));
    write('trailer\n<< /Size 269 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
    const book=new File(chunks,'Long book.pdf',{type:'application/pdf'});
    window.bookReads=0;
    const slice=book.slice.bind(book);
    book.slice=(start,end)=>{ window.bookReads+=end-start; return slice(start,end); };
    book.arrayBuffer=()=>{throw Error('Unexpected full book read');};
    return CompanionPDF.offerPracticePdf(book);
  });
}

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  const p = await browser.newPage({viewport:{width:1280,height:820},hasTouch:true});
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  const el = id=>p.locator('#'+id);
  const editor = p.locator('dialog.excerpt-editor');
  const ui = key=>editor.locator('[data-el="'+key+'"]');
  const choice = el('pdf-analysis');
  const field = name=>choice.locator('[data-field="'+name+'"]');
  const ready = () => ui('frame').locator('canvas').waitFor();
  const count = async n => ui('count').filter({hasText:n+' passage'}).waitFor();
  const capture = async name => {
    const dir = process.env.PT_TEST_SCREENSHOTS;
    if (dir) await p.screenshot({path:path.join(dir,'excerpt-'+name+'.png')});
  };
  async function drag(x,y,endX,endY) {
    const rect = await ui('frame').boundingBox();
    await p.mouse.move(rect.x+rect.width*x,rect.y+rect.height*y);
    await p.mouse.down();
    await p.mouse.move(rect.x+rect.width*endX,rect.y+rect.height*endY,{steps:6});
    await p.mouse.up();
  }
  const cdp=await p.context().newCDPSession(p);
  async function touchDrag(x,y,endX,endY) {
    const rect=await ui('frame').boundingBox();
    const touch=(type,a,b)=>cdp.send('Input.dispatchTouchEvent',{type,
      touchPoints:type==='touchEnd'?[]:[{x:rect.x+a*rect.width,y:rect.y+b*rect.height}]});
    await touch('touchStart',x,y);
    await touch('touchMove',endX,endY);
    await touch('touchEnd');
  }
  async function paste() {
    await editor.evaluate(dialog=>{
      const canvas=document.createElement('canvas');
      canvas.width=3200;
      canvas.height=240;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,3200,240);
      ctx.fillStyle='#000';
      for(let i=0;i<5;i++) ctx.fillRect(20,40+i*40,3100,4);
      const data = new DataTransfer();
      const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]),c=>c.charCodeAt(0));
      data.items.add(new File([bytes],'screenshot.png',{type:'image/png'}));
      dialog.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
  }
  try {
    await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    await p.goto(origin);
    await p.evaluate(()=>window.__PT_READY__);
    let scans=0;
    p.on('request',req=>{if(req.method()==='POST' && req.url().endsWith('/desktop/audiveris')) scans++;});
    await openPdfMenu(p);
    await el('pdf-open').click();
    const [picker]=await Promise.all([p.waitForEvent('filechooser'),field('arrange').click()]);
    await picker.setFiles(path.join(__dirname,'fixtures/grand-staff-excerpts.pdf'));
    await field('alternate').waitFor();
    await capture('offer');
    await field('arrange').click();
    await ready();
    await drag(.06,.22,.9,.38);
    await count(1);
    await drag(.9,.38,.95,.40);
    const box = ui('frame').locator('.ex-clip');
    assert((await box.evaluate(n=>parseFloat(n.style.width)))>87);
    await drag(.5,.29,.5,.28);
    assert((await box.evaluate(n=>parseFloat(n.style.top)))<21.9);
    await drag(.06,.65,.95,.83);
    await count(2);
    await ui('next').click();
    await ready();
    await drag(.04,.33,.3,.51);
    await count(3);
    await ui('up').click();
    await ui('down').click();
    await ui('size').selectOption('80%');
    await ui('break').check();
    assert.equal(await ui('output').innerText(),'Page 2 of 2');
    await ui('undo').click();
    await ui('redo').click();
    await ui('break').uncheck();
    await ui('size').selectOption('100');
    await ui('paper').locator('.ex-clip').first().click();
    await ready();
    assert.equal(await ui('page').inputValue(),'1');
    await capture('desktop');
    await paste();
    await count(4);
    await paste();
    await count(5);
    await ui('remove').click();
    await count(4);
    await ui('remove').click();
    await count(3);
    await ready();
    for (const width of [1024,768,390,320]) {
      await p.setViewportSize({width,height:760});
      for (const name of width>900 ? ['source'] : ['source','preview']) {
        if (width<=900) await ui(name+'Tab').click();
        assert(await editor.evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1));
        await capture(width+'-'+name);
      }
    }
    await ui('sourceTab').tap();
    await ui('zoom').selectOption('2');
    await ui('pan').click();
    await ui('pan').click();
    await ui('zoom').selectOption('1');
    await p.setViewportSize({width:1280,height:820});
    const [download] = await Promise.all([p.waitForEvent('download'),ui('download').click()]);
    const bytes = await fs.readFile(await download.path());
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    assert.equal((bytes.toString('latin1').match(/\/Type \/Page /g)||[]).length,1);
    await ui('build').click();
    await field('alternate').waitFor();
    assert.equal(scans,0);
    const [match] = await Promise.all([p.waitForEvent('filechooser'),field('alternate').click()]);
    await match.setFiles(path.join(__dirname,'fixtures/grand-staff-repeat.mid'));
    await el('pdf-find').waitFor();
    const attached=await p.evaluate(async()=>Array.from(new Uint8Array(await CompanionPDF.attachment().file.arrayBuffer())));
    assert.deepEqual(Buffer.from(attached),bytes);
    await el('pdf-find').click();
    await el('pdf-use-score').waitFor();
    await capture('boxes');
    await el('pdf-use-score').click();
    const before=await p.evaluate(()=>CompanionPDF.attachment().pdf);
    assert.equal(Object.keys(before.boxes).length,6);
    await el('btn-scores').click();
    await el('btn-scores-save-current').click();
    await p.getByLabel('Score title').fill('Book exercise');
    await p.getByRole('button',{name:'Save',exact:true}).click();
    await p.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    await p.reload();
    await p.evaluate(()=>window.__PT_READY__);
    await el('btn-scores').click();
    await p.locator('.scores-item-button').filter({hasText:'Book exercise'}).click();
    await p.waitForFunction(()=>!!CompanionPDF.attachment());
    assert.deepEqual(await p.evaluate(()=>CompanionPDF.attachment().pdf),before);
    await openPdfMenu(p);
    await el('pdf-open').click();
    await field('cleanup').click();
    await paste();
    await count(1);
    await ui('whole').click();
    await count(0);
    await drag(.1,.04,.9,.95);
    await count(1);
    await p.keyboard.press('Escape');
    await editor.waitFor({state:'detached'});
    assert.deepEqual(await p.evaluate(()=>CompanionPDF.attachment().pdf),before);
    assert.equal(scans,0);
    await openBook(p);
    await field('arrange').click();
    await ready();
    assert.equal(await ui('total').innerText(),'of 264');
    await ui('page').fill('264');
    await ui('page').press('Enter');
    await ready();
    await ui('suggest').click();
    assert.match(await ui('status').innerText(),/No additional passages/);
    await drag(.05,.4,.95,.6);
    await count(1);
    const read = await p.evaluate(()=>window.bookReads);
    assert(read>0 && read<5*1024*1024);
    await ui('cancel').click();
    await field('cancel').click();
    console.log('264-page local book, jump to final page, read',read,'bytes.');
    const picture=await p.evaluate(()=>{
      const c=document.createElement('canvas');
      c.width=1100; c.height=600;
      const ctx=c.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle='black';
      for(const y of [60,340]) for(let n=0;n<5;n++) ctx.fillRect(50,y+n*10,1000,2);
      return c.toDataURL().split(',')[1];
    });
    const image={name:'Two lines.png',mimeType:'image/png',buffer:Buffer.from(picture,'base64')};
    await el('file-input').setInputFiles(image);
    await p.locator('.score-image-review [data-field=excerpts]').click();
    await ready();
    await count(1);
    assert.match(await ui('status').innerText(),/Low detail/);
    await p.setViewportSize({width:390,height:800});
    await ui('suggest').tap();
    const proposed = ui('frame').locator('.ex-suggestion');
    assert.equal(await proposed.count(),2);
    await proposed.first().tap();
    assert.equal(await ui('frame').locator('.ex-clip').count(),1);
    assert.equal(await ui('whole').innerText(),'Use whole page');
    await ui('undo').tap();
    await ui('suggest').tap();
    await ui('whole').tap();
    await touchDrag(.03,.03,.96,.3);
    await touchDrag(.96,.3,.98,.37);
    assert(await ui('frame').locator('.ex-clip').evaluate(n=>parseFloat(n.style.height)>30));
    await touchDrag(.03,.48,.96,.8);
    assert.equal(await ui('previewTab').innerText(),'Preview (2)');
    await ui('previewTab').tap();
    await count(2);
    await p.setViewportSize({width:1280,height:820});
    await ui('images').setInputFiles(image);
    await count(3);
    await paste();
    await count(4);
    const lastWidth = ()=>ui('paper').locator('.ex-clip').last().evaluate(node=>parseFloat(node.style.width));
    const autoWidth = await lastWidth();
    await ui('match').check();
    assert(await lastWidth()<autoWidth*.8);
    await ui('undo').click();
    assert.equal(await lastWidth(),autoWidth);
    await ui('remove').click();
    await ready();
    await p.evaluate(()=>document.documentElement.dataset.appearance='dark');
    await capture('images');
    await ui('build').click();
    await field('matching').waitFor();
    await field('cancel').click();
    assert.deepEqual(await p.evaluate(()=>CompanionPDF.attachment().pdf),before);
    console.log('Reopen, image import, low-detail warning, touch crop and resize, Add images and cancel passed.');
    if (process.env.PT_TEST_AUDIVERIS) {
      await p.evaluate(()=>document.documentElement.dataset.appearance='light');
      await el('pdf-score-file').setInputFiles(path.join(__dirname,'../docs/examples/five-white-keys.pdf'));
      await field('arrange').click();
      await ready();
      await capture('five');
      await drag(.035,.21,.97,.54);
      await drag(.035,.58,.97,.89);
      await count(2);
      await capture('five-clips');
      await ui('build').click();
      const response=p.waitForResponse(r=>r.url().endsWith('/desktop/audiveris') && r.request().method()==='POST',{timeout:180000});
      await field('engine').selectOption('audiveris');
      await field('use').click();
      const res=await response;
      assert.equal(res.status(),200);
      await choice.getByRole('button',{name:'Open practice score',exact:true}).click();
      await p.waitForFunction(()=>CompanionPDF.attachment()?.file.name==='five-white-keys - excerpts.pdf');
      const [measures,same]=await p.evaluate(async posted=>[
        osmd.Sheet.SourceMeasures.length, await CompanionPDF.attachment().file.arrayBuffer().then(buffer=>
          new Uint8Array(buffer).every((n,i)=>n===posted[i]) && buffer.byteLength===posted.length)
      ],Array.from(res.request().postDataBuffer()));
      assert.equal(measures,8);
      assert(same);
      assert.equal(scans,1);
      console.log('Installed Audiveris recognized 8 measures and the submitted excerpt was attached.');
    }
    assert.deepEqual(errors,[]);
    console.log('Excerpt selection, arrangement, paste, export, MIDI pairing, six boxes and cancellation passed.');
  } catch(error) {
    await capture('failure');
    console.error(await p.locator('dialog[open]').allInnerTexts(),errors);
    throw error;
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
