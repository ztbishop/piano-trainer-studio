// Exercise the local launcher contract without installing or running a converter.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {handleAudiveris} = require('../desktop-audiveris');

async function main() {
  let host = '127.0.0.1';
  const server = http.createServer((req,res) => handleAudiveris(req,res,host,server.address().port));
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  const headers = {'X-Piano-Trainer':'audiveris', Origin:origin, 'Content-Type':'application/pdf'};
  try {
    process.env.PIANO_TRAINER_AUDIVERIS = path.join(__dirname,'absent-audiveris');
    const probe = await fetch(origin,{headers});
    assert.deepEqual(await probe.json(),{desktop:true,installed:false,liveProgress:true,pageResolution:true});
    const idle = await fetch(origin,{headers:{...headers,'X-Piano-Trainer-Job':'unused'}});
    assert.deepEqual(await idle.json(),{progress:null});
    const unavailable = await fetch(origin,{method:'POST',headers,body:'%PDF-'});
    assert.equal(unavailable.status,503);
    assert.match((await unavailable.json()).error,/Install Audiveris/);
    assert.equal((await fetch(origin)).status,403);
    assert.equal((await fetch(origin,{method:'POST',headers:{...headers, Origin:'null'},body:'%PDF-'})).status,403);
    host = '0.0.0.0';
    assert.equal((await fetch(origin,{headers})).status,403);
    host = '127.0.0.1';
    process.env.PIANO_TRAINER_AUDIVERIS = process.execPath;
    for (const dpi of ['0','301','150.5','text']) {
      const bad = await fetch(origin,{method:'POST',headers:{...headers,'X-Piano-Trainer-PDF-DPI':dpi},body:'%PDF-'});
      assert.equal(bad.status,400);
    }
    assert.equal((await (await fetch(origin,{headers})).json()).installed,true);
    const malformed = await fetch(origin,{method:'POST',headers,body:'This is not a PDF'});
    assert.equal(malformed.status,400);
    console.log('Passed launcher availability, missing installation, desktop-only access and PDF input checks.');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => {console.error(error);process.exitCode=1;});
