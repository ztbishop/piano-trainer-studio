const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const origin=process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const study=path.join(__dirname,'fixtures','piano-entrances');
// The fixture omits widths. Supply the printed widths at a 1440px page size.
const widths=[381,264,265,256,351,300,301,301,364,296,296,297,365,296,296,297];
const xml=fs.readFileSync(study+'.musicxml','utf8').replace(/<measure number="(\d+)">/g,
  (_,n)=>'<measure number="'+n+'" width="'+widths[n-1]+'">');

async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    // Inject two offsetting detection errors. The total alone still looks correct.
    await page.route(/\/js\/pdf-measure-detection\.js(?:\?v=[^#]+)?$/,r=>r.fulfill({contentType:'application/javascript',body:`
      export * from './pdf-measure-detection.js?original';
      import {detectPdfScore as scan} from './pdf-measure-detection.js?original';
      export async function detectPdfScore(...args){
        const result=await scan(...args);
        const boxes=result[0][0].boxes, sixth=boxes[5];
        boxes.splice(9,2,{...boxes[9],w:boxes[9].w+boxes[10].w});
        boxes.splice(5,1,{...sixth,w:sixth.w/2},{...sixth,x:sixth.x+sixth.w/2,w:sixth.w/2});
        return result;
      }`}));
    await page.addInitScript(()=>{
      localStorage.setItem('pt_firstRunIntroSeen','true');
      Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
    });
    const el=id=>page.locator('#pdf-'+id);
    const saved=()=>page.evaluate(()=>Object.values(CompanionPDF.attachment().pdf.boxes));
    const counts=()=>page.locator('.pdf-boxes .pdf-box').evaluateAll(boxes=>
      Object.values(Object.groupBy(boxes,b=>b.style.top)).map(row=>row.length));
    await page.goto(origin);
    await page.evaluate(()=>window.__PT_READY__);
    await page.locator('#file-input').setInputFiles({name:'layout.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)});
    await page.waitForFunction(()=>AppState.currentScoreFileName==='layout.musicxml'&&!document.querySelector('#pdf-attach').disabled);
    await el('file').setInputFiles(study+'.pdf');
    await el('find').click();
    await el('use-score').waitFor();
    assert.deepEqual(await counts(),[4,4,4,4]);
    assert.equal(await page.locator('.pdf-scan-change').count(),2);
    assert(await el('show-issue').isHidden());
    await el('show-change').click();
    assert.match(await el('status').innerText(),/removed divider inside measure 6/);
    await el('toggle-corrections').click();
    assert.deepEqual(await counts(),[4,5,3,4]);
    assert.match(await el('status').innerText(),/extra divider in measure 6/);
    await el('toggle-corrections').click();
    assert.deepEqual(await counts(),[4,4,4,4]);
    assert.equal(await page.locator('.pdf-scan-change.selected').getAttribute('data-kind'),'extra');
    await el('show-change').click();
    assert.match(await el('status').innerText(),/added divider before measure 11/);
    assert.deepEqual(await saved(),[]);
    await el('cancel').click();
    assert.deepEqual(await saved(),[]);
    assert.equal(await page.locator('.pdf-scan-change').count(),0);
    await el('find').click();
    await el('use-score').click();
    const boxes=await saved();
    assert.equal(boxes.length,16);
    assert(Math.abs(boxes[5].w*1440-300)<3);
    assert(Math.abs(boxes[10].x*1440-747)<3);
    assert.equal(await page.locator('.pdf-scan-change').count(),0);
    console.log('MusicXML corrected both offsetting errors. Only the accepted preview was saved.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
