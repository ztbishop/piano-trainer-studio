// A static HTTPS subdirectory with no launcher, CDN or remote recognition service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const site = 'https://trainer.test/piano/';
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const source = process.env.PT_WEB_PDF || path.join(__dirname,'../docs/examples/five-white-keys.pdf');
const expected = Number(process.env.PT_WEB_BARS || 8);
const shots = process.env.PT_TEST_SCREENSHOTS;

async function main() {
  const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try {
    const p = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [], models = [];
    const field = name=>p.locator('#pdf-analysis [data-field="'+name+'"]');
    const shot = async name=>{ if (shots) await p.screenshot({path:path.join(shots,'web-'+name+'.png')}); };
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
    await p.context().route(/^https?:/,async route=>{
      const req = route.request(), url = req.url();
      if (req.method()!=='GET' || url.includes('/desktop/')) errors.push(req.method()+' '+url);
      if (!url.startsWith(site)) {
        if (url.includes('homr') || req.resourceType()==='fetch') errors.push(url);
        return route.abort();
      }
      if (url.includes('.onnx')) models.push(url);
      if (process.env.PT_WEB_RANGE && url.includes('.onnx')) {
        const [,start,end] = /^bytes=(\d+)-(\d+)$/.exec(req.headers().range);
        const file = path.join(__dirname,'../assets/vendor/web-homr/models',path.basename(url));
        const data = fs.readFileSync(file);
        return route.fulfill({status:206,headers:{'Content-Range':'bytes '+start+'-'+end+'/'+data.length},
          body:data.subarray(Number(start),Number(end)+1)});
      }
      const response = await route.fetch({url:origin+'/'+url.slice(site.length)});
      if (!response.ok() && url.includes('web-homr')) console.log('Reader request failed',url,response.status());
      await route.fulfill({response});
    });
    async function load() {
      await p.goto(site);
      await p.evaluate(()=>window.__PT_READY__);
      await p.locator('#btn-scores').click();
    }
    async function choose() {
      await p.locator('#pdf-score-file').setInputFiles(source);
      await field('alternate').waitFor();
      assert.deepEqual(await field('engine').locator('option').allTextContents(),['homr in this browser']);
      assert(await field('setup').isHidden());
      assert(await field('webInfo').isVisible());
      assert(await p.locator('#pdf-analysis').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    async function convert() {
      await field('use').click();
      await field('elapsed').waitFor({state:'hidden',timeout:600000});
      await p.waitForFunction(()=>{
        const field = name=>document.querySelector('#pdf-analysis [data-field="'+name+'"]');
        return !field('use').hidden || !document.querySelector('#pdf-analysis .pdf-alternatives').hidden;
      },null,{timeout:600000});
      const outcome = await field('progress').innerText();
      console.log(outcome.slice(0,350));
      assert(await field('use').isVisible(),outcome);
      assert.equal(await p.locator('#pdf-analysis-heading').innerText(),'Practice score ready');
      assert(await field('retryOptions').isHidden());
      assert.equal(await field('download').innerText(),'Download MusicXML');
      assert.match(outcome,new RegExp(expected+' measures'));
    }
    await load();
    const checks = await p.evaluate(async()=>{
      const {assemble} = await import('./js/pdf-homr-pages.js');
      const make = (index,time,staff,tie) => ({index,body:
        '<score-partwise><part id="P1"><measure number="1"><attributes><divisions>1</divisions><time><beats>'+
        time+'</beats><beat-type>4</beat-type></time><staves>'+staff+'</staves></attributes>'+
        '<note><pitch><step>C</step><octave>4</octave></pitch><duration>'+time+'</duration><tie type="'+
        tie+'"/></note></measure></part></score-partwise>'});
      const first = make(1,4,2,'start'), second = make(2,3,2,'stop');
      const invalid = [{index:2,body:'<'},{index:3,body:second.body},make(2,4,1,'stop'),
        {index:2,body:second.body.replace('</part>','</part><part/>')}];
      return {joined:assemble([first,second]),bad:invalid.map(v=>assemble([first,v]).blocked)};
    });
    assert.deepEqual(checks.joined.flags,[{page:2,measure:2,kind:'Check meter change'}]);
    assert.match(checks.joined.xml,/<measure number="2"><print new-page="yes"/);
    assert.deepEqual(checks.bad,[2,2,2,2]);
    await choose();
    await shot('narrow');
    assert.equal(models.length,0);
    await field('use').click();
    await field('progress').filter({hasText:/Preparing models|Reading page/}).waitFor();
    await field('cancel').click();
    await p.setViewportSize({width:1280,height:820});
    await choose();
    await shot('desktop');
    await convert();
    await shot('result');
    const [download] = await Promise.all([p.waitForEvent('download'),field('download').click()]);
    const xml = fs.readFileSync(await download.path(),'utf8');
    assert.equal((xml.match(/<measure\b/g)||[]).length,expected);
    assert.equal(new Set(models).size,5);
    const count = models.length;
    await field('use').click();
    await p.locator('#pdf-find').waitFor();
    assert.equal(await p.evaluate(()=>osmd.Sheet.SourceMeasures.length),expected);
    assert.deepEqual(Buffer.from(await p.evaluate(async()=>Array.from(new Uint8Array(await CompanionPDF.attachment().file.arrayBuffer())))),fs.readFileSync(source));
    await load();
    await choose();
    await field('removeModels').waitFor();
    if (!process.env.PT_WEB_PDF) {
      await convert();
      assert.equal(models.length,count);
      await field('cancel').click();
      await p.evaluate(async()=>{
        const {MODEL_CACHE,hashes} = await import('./assets/vendor/web-homr/checkpoints.js');
        const cache = await caches.open(MODEL_CACHE);
        const model = Object.keys(hashes).find(k=>k.startsWith('segnet'));
        await cache.put('./assets/vendor/web-homr/models/'+model,new Response('corrupt'));
      });
      await choose();
      await field('use').click();
      await field('progress').filter({hasText:'Model verification failed'}).waitFor();
      assert(await field('use').isHidden());
      await field('cancel').click();
      await choose();
    }
    await p.evaluate(()=>caches.open('unrelated').then(()=>true));
    p.once('dialog',dialog=>dialog.accept());
    await field('removeModels').click();
    await field('removeModels').waitFor({state:'hidden'});
    assert.deepEqual(await p.evaluate(()=>caches.keys()),['unrelated']);
    await field('cancel').click();
    if (!process.env.PT_WEB_PDF) {
      // Force a bad first page at 300 DPI. Only a different render of that
      // page may replace it. Exercise both recovery and a persistent failure.
      for (const recover of [true,false]) {
        await p.route('**/web-homr/omr-worker.js',r=>r.fulfill({contentType:'application/javascript',body:
          'let size; self.onmessage=({data})=>{' +
          'if(data.type==="init") return postMessage({type:"ready"});' +
          'const xml = size && size!==data.image.byteLength && '+recover+' ? '+JSON.stringify(xml)+' : "<invalid/>";'+
          'size=data.image.byteLength; postMessage({type:"result",id:data.id,xml}); };'}));
        await choose();
        await field('use').click();
        await field('progress').filter({hasText:recover?'Retried at lower resolution':'Page 1 · Invalid MusicXML'}).waitFor();
        assert.equal(await field('use').isVisible(),recover);
        assert.equal(await field('backToPdf').isVisible(),!recover);
        await field('cancel').click();
        await p.unroute('**/web-homr/omr-worker.js');
      }
    }
    await p.evaluate(()=>Object.defineProperty(window,'OffscreenCanvas',{value:undefined}));
    await p.locator('#pdf-score-file').setInputFiles(source);
    await field('alternate').waitFor();
    assert(await field('use').isHidden());
    assert(await field('converters').isHidden());
    assert.deepEqual(errors,[]);
    console.log('Passed static browser recognition, cancel, download, OSMD, attachment and cache controls.');
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
