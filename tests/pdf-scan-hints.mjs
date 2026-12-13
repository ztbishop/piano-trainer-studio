import test from 'node:test';
import assert from 'node:assert/strict';
import {findScanHint} from '../js/pdf-scan-hints.js';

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
