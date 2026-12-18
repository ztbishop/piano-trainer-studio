// Optional argument: a local positioned Clair de Lune library export. Never upload the fixture.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {openCursorSetup} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => fs.readFileSync(path.join(__dirname,'fixtures','grand-staff-repeat.'+ext));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function lesson(score, pdf, boxes, mapping) {
  return {format:'pts-lesson', version:1,
    score:{fileName:'study.musicxml',base64:score.toString('base64')},
    pdf:{fileName:'study.pdf',base64:pdf.toString('base64')},
    pdfPositions:{version:1,scoreSha256:sha256(score),pdfSha256:sha256(pdf),
      pageCount:2,measureCount:Object.keys(boxes).length,boxes,mapping}};
}

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:850}});
    const errors = [];
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>{ errors.push(d.message()); d.dismiss(); });
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
    await page.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      localStorage.setItem('pt_playCountInEnabled','false');
      localStorage.setItem('pt_fullscreenOnPlay','false');
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    await page.goto(origin);
    await page.evaluate(()=>window.__PT_READY__);
    const request = (type,payload) => page.evaluate(({type,payload})=>new Promise((resolve,reject)=>{
      const id = crypto.randomUUID();
      const timer = setTimeout(()=>reject(Error('No reply to '+type)),3000);
      function receive({data}) {
        if (data?.id !== id || data.type === type) return;
        clearTimeout(timer);
        window.removeEventListener('message',receive);
        resolve(data);
      }
      window.addEventListener('message',receive);
      window.postMessage({type,id,payload},location.origin);
    }),{type,payload});
    const caps = await request('pts-lesson-capabilities-request');
    assert.equal(caps.type,'pts-lesson-capabilities');
    assert.equal(caps.version,1);
    assert(caps.capabilities.includes('pdf-positions-v1'));
    const snapshot = () => page.evaluate(()=>CompanionPDF.attachment()?.pdf);
    async function send(payload, editor) {
      const reply = await request('pts-lesson-offer',payload);
      assert.equal(reply.type,'pts-lesson-reply');
      assert(reply.ok,reply.message);
      await page.waitForFunction(()=>!activeScoreLoads);
      assert.equal(await page.locator('#score-file-hint').textContent(),'');
      assert.equal(await page.locator('dialog[open]').count(),0);
      assert.equal(await page.evaluate(()=>AppState.isPlaying),false);
      if (payload.pdf) {
        assert(await page.locator('#pdf-view').isVisible());
        assert.equal(await page.locator('#pdf-map').isVisible(),editor);
      }
      return snapshot();
    }

    const boxes = {};
    for (let n=1;n<=4;n++) boxes[n] = {page:n<=2 ? 1 : 2,x:n%2 ? .15 : .55,y:.2,w:.4,h:.12,
      highlights:{source:n,points:[{t:0,x:.4}],enabled:true}};
    const study = lesson(fixture('musicxml'),fixture('pdf'),boxes,[1,2,1,2,3,4]);
    const {score,pdf,pdfPositions, ...header} = study;
    assert.equal((await request('pts-lesson-offer',{...study,play:true})).ok,false);
    assert.equal((await request('pts-lesson-offer',{...header,pdf})).ok,false);
    assert.equal(await send({...header,score}),undefined);
    assert.deepEqual((await send({...header,pdf,pdfPositions},true)).boxes,{});
    assert.deepEqual((await send({...header,score,pdf},true)).boxes,{});
    for (const change of [
      m=>m.version++, m=>m.scoreSha256=m.pdfSha256, m=>m.pdfSha256=m.scoreSha256,
      m=>m.pageCount++, m=>m.measureCount--, m=>delete m.boxes[4], m=>m.mapping[2]=3,
      m=>m.boxes[4].page=3, m=>m.boxes[4].x=.9, m=>m.boxes[4].h=0,
      m=>m.boxes[4].highlights.source=1, m=>m.boxes[4].highlights.points[0].t++,
      m=>m.boxes[4].highlights.points[0].x=1.1, m=>m.boxes[4].highlights.points.length=2,
      m=>m.boxes[4].highlights.points[0].candidates=[.1]
    ]) {
      const bad = structuredClone(study);
      change(bad.pdfPositions);
      assert.deepEqual((await send(bad,true)).boxes,{},String(change));
    }
    const rectangles = structuredClone(study);
    delete rectangles.pdfPositions.mapping;
    for (const box of Object.values(rectangles.pdfPositions.boxes)) delete box.highlights;
    const simple = await send(rectangles,false);
    assert.deepEqual(simple.boxes,rectangles.pdfPositions.boxes);
    assert.deepEqual(simple.mapping,[1,2,1,2,3,4]);
    const valid = await send(study,false);
    assert.deepEqual(valid.boxes,boxes);
    assert.deepEqual(valid.mapping,[1,2,1,2,3,4]);
    assert.equal(valid.showAutomaticNotes,true);
    await openCursorSetup(page);
    await page.locator('#pdf-edit-positions').click();
    const field = name=>page.locator('#pdf-highlight-review [data-field="'+name+'"]');
    await field('slider').press('ArrowRight');
    await field('save').click();
    await page.locator('#pdf-highlight-review').waitFor({state:'hidden'});
    const edited = await snapshot();
    assert.notEqual(edited.boxes[1].highlights.points[0].x,.4);
    assert.deepEqual((await send(study,false)).boxes,edited.boxes);
    assert.deepEqual((await send({...study,pdfPositions:null},false)).boxes,edited.boxes);
    console.log('Bridge handshake, legacy sends, rejected maps, repeats and manual corrections passed.');

    let lastOffer = study;
    if (process.argv[2]) {
      const backup = JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
      const reference = backup.scores[0];
      const asset = backup.pdfs.find(row=>row.hash===reference.pdf.hash);
      const offer = lesson(Buffer.from(reference.rawData.text),Buffer.from(asset.data,'base64'),
        reference.pdf.boxes,reference.pdf.mapping);
      lastOffer = offer;
      const received = await send(offer,false);
      assert.deepEqual(received.boxes,reference.pdf.boxes);
      assert.deepEqual(received.mapping,reference.pdf.mapping);
      assert.equal(received.hash,reference.pdf.hash);
      assert(await page.evaluate(()=>osmd.Sheet.SourceMeasures.length===26 &&
        osmd.Sheet.SourceMeasures.every(m=>m.ActiveTimeSignature.Numerator===9 && m.ActiveTimeSignature.Denominator===8)));
      const points = Object.values(received.boxes).flatMap(b=>b.highlights.points);
      assert.equal(points.length,175);
      assert.equal(points.filter(p=>p.x!==null).length,150);
      await page.locator('#mode-wait').evaluate(r=>r.click());
      await page.locator('#btn-play').click();
      await page.locator('.active-event[data-printed-position="saved"]').waitFor();
      const result = await page.evaluate(async ()=>{
        let steps=0, notes=0, printed=0;
        const deadline=performance.now()+30000;
        while (AppState.isPlaying && performance.now()<deadline) {
          if (AppState.isAudioBusy && AppState.expectedNotes.length && AppState.expectedNotes.every(n=>!n.hit)) {
            const keys=AppState.expectedNotes.map(n=>n.midi);
            steps++;
            notes+=keys.length;
            if (document.querySelector('.active-event[data-printed-position="saved"]')) printed++;
            for (const key of keys) triggerVirtualKey(key,true,'ui');
            for (const key of keys) triggerVirtualKey(key,false,'ui');
          }
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        return {steps,notes,printed,playing:AppState.isPlaying,score:AppState.score};
      });
      assert.deepEqual(result,{steps:175,notes:545,printed:150,playing:false,score:{correct:545,wrong:0}});
      console.log('Clair de Lune, 26 bars in 9/8',result);
    }
    assert.deepEqual(await page.evaluate(()=>ScoreLibrary.getScoreCatalog()),[]);
    const beforeSave = await snapshot();
    await page.locator('#btn-scores').click();
    await page.locator('#btn-scores-save-current').click();
    await page.getByLabel('Score title').fill('Bridge study');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.locator('dialog').getByRole('button',{name:'Unfiled',exact:true}).click();
    await page.waitForFunction(()=>AppState.currentScoreLibraryId);
    await page.reload();
    await page.evaluate(()=>window.__PT_READY__);
    await page.locator('#btn-scores').click();
    await page.locator('.scores-item-button').filter({has:page.getByText('Bridge study',{exact:true})}).click();
    await page.waitForFunction(()=>!!window.CompanionPDF?.attachment());
    assert.deepEqual(await snapshot(),beforeSave);
    const changed = structuredClone(lastOffer);
    changed.pdfPositions.boxes[1].highlights.points[0].x /= 2;
    assert.deepEqual((await send(changed,false)).boxes,beforeSave.boxes);
    assert.equal(await page.evaluate(()=>AppState.currentScoreLibraryId),null);
    assert.deepEqual(await page.evaluate(async ()=>(await ScoreLibrary.getAllScores()).map(row=>row.pdf)),[beforeSave]);
    console.log('Explicit Save to Library, reopen and resend without overwriting passed.');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
