import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import {repairScanOctaves} from '../js/pdf-scan-octaves.js';

const require=createRequire(import.meta.url);
let chromium;
try { ({chromium}=require('playwright')); }
catch (e) { if (e.code!=='MODULE_NOT_FOUND') throw e; }

test('scans without octave directions stay byte-identical without a DOM',()=>{
  const xml='<score-partwise><part id="p"><measure number="1"/></part></score-partwise>';
  assert.deepEqual(repairScanOctaves(xml),{xml,warning:''});
});

test('repair only unmatched octave starts in a generated practice copy',
  {skip:!chromium && 'requires Playwright and Chrome'},async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const code=readFileSync(new URL('../js/pdf-scan-octaves.js',import.meta.url),'base64');
  await page.evaluate(async source=>{
    window.repair=(await import('data:text/javascript;base64,'+source)).repairScanOctaves;
  },code);
  const direction=(type,staff=1,number=1)=>'<direction><direction-type><octave-shift type="'+type+
    '" number="'+number+'"/></direction-type><staff>'+staff+'</staff></direction>';
  const bar=(n,contents)=>'<measure number="'+n+'">'+contents+'</measure>';
  const score=(a,b='')=>'<score-partwise><part id="P1">'+a+'</part>'+
    (b?'<part id="P2">'+b+'</part>':'')+'</score-partwise>';
  const pair=bar(1,direction('down'))+bar(2,direction('continue'))+bar(3,direction('stop'));
  const repair=xml=>page.evaluate(text=>window.repair(text),xml);
  for(const xml of [score(pair),score(bar(1,direction('stop'))),'<broken><octave-shift type="up"/>']){
    assert.deepEqual(await repair(xml),{xml,warning:''});
  }

  const note='<note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration></note>';
  const words='<direction-type><words>dolce</words></direction-type>';
  const mixed='<direction>'+words+'<direction-type><octave-shift type="up"/></direction-type><staff>2</staff></direction>';
  const input=score(pair+bar(33,mixed+note)+bar(53,direction('down')+direction('up',1,2)),
    bar(54,direction('stop',2)+direction('stop',1,2)));
  const result=await repair(input);
  assert.match(result.warning,/measures 33, 53/);
  assert.equal(result.xml,score(pair+bar(33,'<direction>'+words+'<staff>2</staff></direction>'+note)+
    '<measure number="53"/>',bar(54,direction('stop',2)+direction('stop',1,2))));
  assert.deepEqual(await repair(result.xml),{xml:result.xml,warning:''});

  const shared=score(bar(4,direction('up',1,2)+direction('down',2)+direction('up'))+bar(5,direction('stop')));
  const onlyPair=score(bar(4,direction('up'))+bar(5,direction('stop')));
  const samePart=await repair(shared);
  assert.match(samePart.warning,/measure 4\./);
  assert.equal(samePart.xml,onlyPair);
});
