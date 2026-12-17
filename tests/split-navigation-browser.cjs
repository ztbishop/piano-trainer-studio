// Run against the local app with PT_TEST_ORIGIN and an isolated browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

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
          mapping:bars.map((_,i)=>i+1),boxes:{1:box},noteAnchors:{24:anchor}}}]});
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
    console.log('Both panes reveal measure boxes and note-only measures, including repeat clicks with Auto-scroll on and off.');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
