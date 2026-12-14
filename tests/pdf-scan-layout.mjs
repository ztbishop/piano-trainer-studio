import test from 'node:test';
import {ScanLayoutError,withScanLayout} from '../js/pdf-generated-scan.js';
import assert from 'node:assert/strict';
import {planScanLayout,scanNumberWarning} from '../js/pdf-scan-layout.js';

function sample() {
  const frames=Array.from({length:10},(_,i)=>({
    page:1+Math.floor(i/5),x:.04+(i%5)*.18,y:.1,w:.18,h:.1
  }));
  const bars=frames.map(({w},i)=>({number:String(i+1),width:w,newPage:i===5}));
  return {frames,bars};
}

test('number warnings distinguish a pickup, a gap, a duplicate and invalid labels',()=>{
  assert.equal(scanNumberWarning(['0','1','2']),'');
  assert.equal(scanNumberWarning(['1','2']),'');
  assert.match(scanNumberWarning(['1','4']),/2, 3/);
  assert.match(scanNumberWarning(['1','2','2']),/2 appears twice/);
  assert.match(scanNumberWarning(['1','2','1']),/goes back/);
  assert.match(scanNumberWarning(['3','4']),/starts at measure 3/);
  assert.match(scanNumberWarning(['1','9000000000']),/2–8999999999/);
  for (const label of ['','-1','1e1','2a',null,undefined,'9007199254740992']) {
    assert.match(scanNumberWarning(['1',label]),/unreadable/);
  }
});

test('surviving measures keep their ordinal keys when a gap takes a page break',()=>{
  const {frames,bars}=sample();
  bars.splice(4,2);
  const before=structuredClone({frames,bars});
  const {boxes,warning}=planScanLayout(bars,frames);
  assert.match(warning,/5, 6/);
  assert.equal(Object.keys(boxes).length,8);
  assert.equal(boxes[4],frames[3]);
  assert.equal(boxes[5],frames[6]);
  assert.equal(boxes[8],frames[9]);
  assert.deepEqual({frames,bars},before);
});

test('a missing or misplaced page break cannot shift the remaining boxes',()=>{
  const {frames,bars}=sample();
  assert.equal(planScanLayout(bars,frames).warning,'');
  bars[5].newPage=false;
  assert.match(planScanLayout(bars,frames).warning,/page break near measure 6/);
  bars[5].newPage=true;
  bars[4].newPage=true;
  assert.equal(planScanLayout(bars,frames).boxes,null);
  bars.splice(4,2);
  bars[4].newPage=true;
  for (const frame of frames.slice(6)) frame.page=3;
  assert.equal(planScanLayout(bars,frames).boxes,null,'a whole omitted page is ambiguous');
});

test('a merged measure or malformed frame never yields a partial mapping',()=>{
  for (const bad of [0,NaN,Infinity,.18*1.141,.18*.859]) {
    const {frames,bars}=sample();
    bars[7].width=bad;
    const {boxes,warning}=planScanLayout(bars,frames);
    assert.equal(boxes,null);
    assert.match(warning,/width of measure 8/);
  }
  for (const changed of [{w:0},{h:NaN},{y:.99},{x:.02},{page:3}]) {
    const {frames,bars}=sample();
    Object.assign(frames[3],changed);
    assert.equal(planScanLayout(bars,frames).boxes,null);
  }
  const {frames,bars}=sample();
  bars[1].width*=1.14;
  assert.ok(planScanLayout(bars,frames).boxes);
});

test('ambiguous numbering, excessive gaps and unknown endpoints cannot be guessed',()=>{
  const {frames,bars}=sample();
  for (const candidate of [[],bars.slice(1),bars.slice(0,-1),bars.toSpliced(2,3),
    bars.toSpliced(2,1,bars[1]),bars.toSpliced(0,1,{...bars[0],number:'0'})]) {
    const result=planScanLayout(candidate,frames);
    assert.equal(result.boxes,null);
    assert.ok(result.warning);
  }
  assert.equal(planScanLayout(bars,[]).boxes,null);
});

test('only a failed first-page generated layout may request new boxes', async()=>{
  const bars=['1','3'].map(number=>({getAttribute:()=>number}));
  const scanReview={check(){},pdf:{numPages:1,getPage(){assert.fail('unexpected page read');}}};
  const options={scanReview,score:bars,boxes:{},firstPage:1,sourceFor:n=>n};
  const success=await withScanLayout(null,bars,options,async input=>input);
  assert.equal(success,options);
  assert.match(scanReview.warning,/number 2/);
  const layoutError=new ScanLayoutError('layout');
  for (const override of [{scanReview:null},{guide:{}},{firstPage:2},{scanLayout:'manual'},
    {score:[]},{boxes:{1:{}}},{sourceFor:()=>2}]) {
    await assert.rejects(withScanLayout(null,bars,{...options,...override},async()=>{throw layoutError;}),
      error=>error===layoutError);
  }
  const other=new Error('unreadable score');
  await assert.rejects(withScanLayout(null,bars,options,async()=>{throw other;}),error=>error===other);
  const stale={...scanReview,check(){throw Error('stale draft');}};
  await assert.rejects(withScanLayout(null,bars,{...options,scanReview:stale},async()=>{throw layoutError;}),/stale draft/);
});
