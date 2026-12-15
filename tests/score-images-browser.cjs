// Use an isolated profile and rasterize the existing score fixture locally.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => path.join(__dirname, 'fixtures', 'piano-entrances.'+ext);

async function main() {
  const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
  try {
    const p = await browser.newPage({viewport:{width:1280, height:820}});
    const errors = [];
    p.on('pageerror', error => errors.push(error.message));
    await p.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await p.addInitScript(() => {
      localStorage.setItem('pt_firstRunIntroSeen','true');
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    const el = id => p.locator('#'+id);
    const dialog = p.locator('dialog.score-image-review');
    const field = name => dialog.locator('[data-field="'+name+'"]');
    const ready = () => field('result').locator('canvas').waitFor();
    const attachment = () => p.evaluate(()=>CompanionPDF.attachment()?.pdf);
    await p.goto(origin);
    await p.evaluate(()=>window.__PT_READY__);
    const payload = await p.evaluate(async b64 => {
      const lib = await import('./assets/vendor/pdfjs/build/pdf.min.mjs');
      lib.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/build/pdf.worker.min.mjs';
      const task = lib.getDocument({data:Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0)), isEvalSupported:false});
      const doc = await task.promise;
      const page = await doc.getPage(1);
      const viewport = page.getViewport({scale:3});
      const source = document.createElement('canvas');
      source.width = viewport.width;
      source.height = viewport.height;
      await page.render({canvasContext:source.getContext('2d'), viewport}).promise;
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.translate(canvas.width/2, canvas.height/2);
      ctx.rotate(Math.PI/180);
      ctx.drawImage(source, -canvas.width/2, -canvas.height/2);
      await task.destroy();
      return ['png','jpeg','webp'].map(type=>canvas.toDataURL('image/'+type,.97).split(',')[1]);
    },fs.readFileSync(fixture('pdf')).toString('base64'));
    const images = ['png','jpeg','webp'].map((type,i)=>({
      name:'Page '+(i+1)+'.'+type, mimeType:'image/'+type, buffer:Buffer.from(payload[i],'base64')
    }));
    await el('file-input').setInputFiles(images);
    await ready();
    assert.equal(await field('degrees').textContent(),'-1.0°');
    await field('down').click();
    assert.equal(await field('pages').locator('[aria-current]').getAttribute('data-index'),'1');
    await field('rotate').click();
    assert(await field('result').locator('canvas').evaluate(c=>c.width > c.height));
    await field('reset').click();
    assert.equal(await field('degrees').textContent(),'0.0°');
    await field('auto').click();
    assert.equal(await field('degrees').textContent(),'-1.0°');
    await field('pages').locator('[data-index="0"]').click();
    await ready();
    await field('remove').click();
    await ready();
    await field('pages').locator('[data-index="1"]').click();
    await ready();
    await field('remove').click();
    await ready();
    await field('build').click();
    const chooser = p.waitForEvent('filechooser');
    await el('pdf-analysis').getByRole('button',{name:'Open digital score…'}).click();
    await (await chooser).setFiles(fixture('musicxml'));
    await el('pdf-find').click();
    await el('pdf-use-score').waitFor();
    assert.match(await el('pdf-status').textContent(),/16 measure boxes/);
    await el('pdf-use-score').click();
    const marked = await attachment();
    assert.equal(Object.keys(marked.boxes).length,16);
    assert.equal(marked.pageCount,1);

    // The new attachment uses the normal library and marker storage.
    await el('btn-scores').click();
    await el('btn-scores-save-current').click();
    await p.getByLabel('Score title').fill('Imported images');
    await p.getByRole('button',{name:'Save',exact:true}).click();
    await p.locator('dialog[open]').getByRole('button',{name:'Unfiled',exact:true}).click();
    await p.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Saved '));
    const reopen = async () => {
      await p.reload();
      await p.evaluate(()=>window.__PT_READY__);
      await el('btn-scores').click();
      await p.locator('.scores-item-button').filter({hasText:'Imported images'}).click();
      await p.waitForFunction(()=>!!CompanionPDF.attachment());
      assert.deepEqual(await attachment(), marked);
    };
    await reopen();
    await p.setViewportSize({width:390,height:810});
    await openPdfMenu(p);
    await require('./pdf-menu.cjs').showAdvancedTools(p);
    await el('pdf-cleanup').click();
    await ready();
    assert(await field('warning').isVisible());
    assert(await dialog.evaluate(d=>d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().right <= innerWidth));
    await field('cancel').click();
    assert.deepEqual(await attachment(), marked);
    await p.setViewportSize({width:1280,height:820});
    await el('pdf-cleanup').evaluate(b=>b.click());
    await ready();
    await field('reset').click();
    const kept = p.waitForEvent('dialog').then(async d => {
      const message = d.message();
      await d.accept();
      return message;
    });
    await field('build').click();
    assert.match(await kept,/No page adjustments/);
    assert.deepEqual(await attachment(),marked);
    for (const accept of [false,true]) {
      await el('pdf-cleanup').evaluate(b=>b.click());
      await ready();
      await field('rotate').click();
      const confirm = p.waitForEvent('dialog');
      await field('build').click();
      const question = await confirm;
      assert.match(question.message(), /Replace the attached PDF/);
      if (accept) await question.accept();
      else await question.dismiss();
      await dialog.waitFor({state:'detached'});
      if (!accept) assert.deepEqual(await attachment(), marked);
    }
    await p.waitForFunction(hash=>CompanionPDF.attachment()?.pdf.hash!==hash,marked.hash);
    assert.deepEqual((await attachment()).boxes, {});
    await reopen();
    await el('pdf-file').setInputFiles(images.slice(1));
    await ready();
    await field('build').click();
    await p.waitForFunction(()=>CompanionPDF.attachment()?.pdf.pageCount===2);
    await el('pdf-file').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
    await field('status').filter({hasText:'Could not open'}).waitFor();
    assert(await field('build').isDisabled());
    await p.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    assert.equal((await attachment()).pageCount,2);
    for (const event of ['drop','paste']) {
      await p.evaluate(async ({event,b64})=>{
        const data = new DataTransfer();
        data.items.add(new File([Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0))],'music.png',{type:'image/png'}));
        const target = document.getElementById('pdf-view');
        target.dispatchEvent(event==='drop' ? new DragEvent(event,{dataTransfer:data,bubbles:true,cancelable:true}) :
          new ClipboardEvent(event,{clipboardData:data,bubbles:true,cancelable:true}));
      }, {event,b64:payload[0]});
      await ready();
      await field('cancel').click();
      await dialog.waitFor({state:'detached'});
      assert.equal((await attachment()).pageCount,2);
    }
    assert.deepEqual(errors,[]);
    console.log('Image review, deskew, pairing, scan, save/reopen, replacement, invalid image, drop and paste passed.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error); process.exitCode=1;});
