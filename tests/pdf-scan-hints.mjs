import test from 'node:test';
import assert from 'node:assert/strict';
import {findScanHint,proposeScanCorrections} from '../js/pdf-scan-hints.js';

const row=(first,...widths)=>({first,widths});
const boxes=(y,...edges)=>edges.slice(1).map((right,i)=>({x:edges[i],y,w:right-edges[i],h:.12}));
const center=hint=>hint.x+hint.w/2;

test('find the first extra divider, even when a later missing divider cancels the total',()=>{
  const layout={pages:[[row(1,40,60)],[row(3,25,75)]]};
  const pages=[boxes(.2,0,.4,.65,1),boxes(.1,0,1)];
  const before=structuredClone(pages);
  const hint=findScanHint(layout,pages,n=>['0','7a','7a','8'][n-1]);
  assert.equal(hint.kind,'extra');
  assert.match(hint.message,/Page 1, row 1 .*extra divider in measure 7a/);
  assert.equal(center(hint),.65);
  assert.deepEqual(pages,before);
  pages[0]=boxes(.2,0,.4,1);
  const next=findScanHint(layout,pages);
  assert.match(next.message,/Page 2, row 1 .*missing divider before measure 4/);
  assert.equal(center(next),.25);
  pages[1]=boxes(.1,0,.25,1);
  assert.equal(findScanHint(layout,pages),null);
});

test('use printed width to exclude a left brace and keep the nearest real divider',()=>{
  const layout={pageWidth:1000,pages:[[row(1,400,400)]]};
  const extra=findScanHint(layout,[boxes(.1,.085,.49,.5,.9)]);
  assert.equal(center(extra),.49);
  const missing=findScanHint(layout,[boxes(.1,.085,.9)]);
  assert.equal(center(missing),.5);
});

test('use only a row when widths are absent or the other dividers disagree',()=>{
  const layout={pages:[[row(1,1),row(2,0,0,0)]]};
  const pages=[[...boxes(.1,0,1),...boxes(.5,0,.2,1)]];
  const hint=findScanHint(layout,pages);
  assert.equal(hint.kind,'row');
  assert.match(hint.message,/Page 1, row 2 .*missing boxes.*2–4/);
  assert.equal(hint.y,.5);
  layout.pages[0][1]=row(2,1,1,1);
  assert.equal(findScanHint(layout,pages).kind,'row');
});

test('when only row breaks are present, require a matching total number of systems',()=>{
  const layout={pages:[[row(1,2),row(2,2,1)]]};
  const pages=[boxes(.2,0,1),boxes(.3,0,1)];
  assert.equal(findScanHint(layout,pages).page,2);
  assert.equal(findScanHint(layout,[...pages,boxes(.2,0,1)]),null);
  assert.equal(findScanHint(null,pages),null);
});

test('correct multiple extras and missing dividers without moving confirmed PDF edges',()=>{
  const layout={pageWidth:1000,pages:[[row(1,400,400),row(3,100,300,200,200)]]};
  const scan=[[...boxes(.1,.085,.49,.501,.55,.9),...boxes(.5,.085,.497,.9)]
    .map(b=>({...b,page:1,automatic:true}))];
  const before=structuredClone(scan);
  const {original,corrected,changes}=proposeScanCorrections(layout,scan);
  assert.deepEqual(original,before);
  assert.deepEqual(scan,before);
  assert.deepEqual(changes.map(c=>[c.kind,c.number,c.row]),[
    ['extra',1,1],['extra',2,1],['missing',4,2],['missing',6,2]
  ]);
  assert.deepEqual(corrected[0].map(b=>Math.round(b.x*1000)),[85,501,85,200,497,700]);
  assert.ok(corrected[0].every(b=>b.automatic && b.page===1));
  assert.equal(findScanHint(layout,corrected),null);
  assert.equal(proposeScanCorrections(layout,corrected),null);
});

test('allow a lone missing divider only with corroborating evidence on the same page',()=>{
  const layout={pages:[[row(1,1,1)],[row(3,1,1),row(5,1,3)]]};
  const pages=[boxes(.1,0,1),[...boxes(.1,0,.5,1),...boxes(.5,0,1)]];
  const result=proposeScanCorrections(layout,pages);
  assert.deepEqual(result.changes.map(c=>[c.page,c.number,c.at]),[[2,6,.25]]);
  assert.equal(findScanHint(layout,result.corrected).page,1);
  assert.equal(proposeScanCorrections(layout,pages,{3:{page:2}}),null);
  layout.pages[1][1]=row(5,1,1,1,1);
  assert.equal(proposeScanCorrections(layout,pages),null);
});

test('leave ambiguous, gapped, unaligned and widthless rows for manual review',()=>{
  const layout={pages:[[row(1,1,1)]]};
  const gap=boxes(.1,0,.2,.5,1);
  gap[0].w=.175;
  for(const page of [gap,boxes(.1,0,.499,.501,1),boxes(.1,0,.2,.52,1),
    [...boxes(.1,0,.2,.5,1),...boxes(.5,0,1)]]) {
    assert.equal(proposeScanCorrections(layout,[page]),null);
  }
  const scan=[boxes(.1,0,.2,.5,1)];
  assert.equal(proposeScanCorrections(null,scan),null);
  assert.equal(proposeScanCorrections({pages:[[row(1,0,0)]]},scan),null);
  assert.equal(proposeScanCorrections({...layout,pageWidth:10},scan),null);
});
