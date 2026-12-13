import assert from 'node:assert/strict';
import test from 'node:test';
import {match} from '../js/pdf-column-match.js';
import {recoverOmissions,projectColumns} from '../js/pdf-omr-layout.js';

const attack = (t,...pitches) => ({key:Math.round(t*1e8),t,pitches:new Set(pitches)});
const column = (x,t,...pitches) => pitches.map(midi=>({x,t,midi}));
const xs = points => points.map(p=>p.x);

test('recover omitted bars across a lost page break only with independent layout agreement',async()=>{
  const bar=n=>({getAttribute:key=>String(key==='number'?n:200)});
  const bars=[1,2,3,4,7,8,9,10].map(bar);
  const layout={pageWidth:1250,pages:[1,2].map(()=>[{widths:Array(5).fill(200)}])};
  const detect=async page=>Array.from({length:5},(_,i)=>({page,w:.16,x:.1+.16*i}));
  const first={page:1,w:.16,x:.1}, boxes={1:first};
  const result=await recoverOmissions(bars,boxes,1,10,{layout,detect});
  assert.deepEqual(result.bars.map(b=>b?.getAttribute('number')??null),['1','2','3','4',null,null,'7','8','9','10']);
  assert.equal(result.boxes[1],first);
  assert.equal(result.boxes[6].page,2);
  assert.deepEqual(Object.keys(boxes),['1']);
  assert.equal(await recoverOmissions(bars,{},3,10,{layout,detect}),undefined);
  assert.equal(await recoverOmissions(bars,{},1,10,{layout,detect:async()=>[]}),undefined);
  assert.equal(await recoverOmissions(bars,{1:{...first,w:.28}},1,10,{layout,detect}),undefined);
  assert.equal(await recoverOmissions([bar(2),...bars.slice(1)],{},1,10,{layout,detect}),undefined);
});

test('preserve the printed center across a brace, but reject a different page layout',()=>{
  const groups=[column(.25,0,60)];
  projectColumns(groups,{x:.09,w:.41},100,400,1000);
  assert.ok(Math.abs(.09+.41*groups[0][0].x-.2)<1e-8);
  const x=groups[0][0].x;
  projectColumns(groups,{x:.09,w:.41},180,400,1000);
  assert.equal(groups[0][0].x,x);
  const last=[column(.75,0,60)];
  projectColumns(last,{x:.1,w:.4},100,355,1000,{endSystem:true});
  assert.ok(Math.abs(.1+.4*last[0][0].x-.36625)<1e-8);
  const orphan=[column(.5,0,60)];
  projectColumns(orphan,{x:.1,w:.4},75,400,1000,{afterGap:true});
  assert.ok(Math.abs(orphan[0][0].x-.5)<1e-8);
});

test('equal counts can hide both a missing note and an extra column',()=>{
  const notes = [attack(0,60),attack(.25,62),attack(.5,64),attack(.75,65)];
  const groups = [column(.1,0,60),column(.3,.25,58),column(.45,.375,62),column(.85,.75,65)];
  const points = match(notes,groups);
  assert.deepEqual(xs(points),[.1,.45,null,.85]);
  assert.deepEqual(points.map(p=>p.t),notes.map(n=>n.key));
});

test('a matching rhythm with wrong pitches stays available for review',()=>{
  const notes = [attack(0,60),attack(.25,62),attack(.5,64)];
  const groups = [column(.1,0,60),column(.4,.25,66),column(.7,.5,64)];
  const points = match(notes,groups);
  assert.deepEqual(xs(points),[.1,null,.7]);
  assert.deepEqual(points[1].candidates,[.4]);
});

test('full chords outrank shared bass notes despite voice order and duplicate pitches',()=>{
  const groups = [column(.12,0,48),column(.27,0,67,48,64,48),column(.69,.5,65)];
  assert.deepEqual(xs(match([attack(0,48,64,67),attack(.5,65)],groups)),[.27,.69]);
  assert.deepEqual(xs(match([attack(0,48,64,67)],[column(.3,0,48,63,69)])),[null]);
});

test('a pitch sequence can recover after a rhythmic misread but an isolated hit cannot',()=>{
  const notes = [attack(0,60),attack(.25,64),attack(.5,67)];
  const groups = [column(.08,0,60),column(.2,.125,42),column(.4,.375,64),column(.7,.625,67)];
  assert.deepEqual(xs(match(notes,groups)),[.08,.4,.7]);
  const isolated = match([notes[1]],[groups[2]]);
  assert.equal(isolated[0].x,null);
  assert.deepEqual(isolated[0].candidates,[.4]);
});

test('a one-beat drift in partially recognized chords cannot shift the whole sequence',()=>{
  const notes = [.25,.5,.75].map(t=>attack(t,60,64,67,72));
  const groups = [0,.25,.5].map(t=>column(t+.1,t,60,64,66,71));
  assert.deepEqual(xs(match(notes,groups)),[.1,.35,.6]);
});

test('repeated pitches, competing columns and crossing matches need unambiguous evidence',()=>{
  const repeated = [attack(0,60),attack(.25,60)];
  assert.deepEqual(xs(match(repeated,[column(.3,.125,60)])),[null,null]);
  assert.deepEqual(xs(match(repeated,[column(.3,.25,60)])),[null,.3]);
  assert.deepEqual(xs(match([repeated[0]],[column(.2,0,60),column(.4,0,60)])),[null]);
  assert.deepEqual(xs(match([attack(0,60),attack(.25,62)],[column(.2,.25,62),column(.5,0,60)])),[null,null]);
});

test('rests and excessive comparisons cannot invent marks or change the expected attacks',()=>{
  const notes = [attack(.125,67)];
  assert.deepEqual(match([],[]),[]);
  assert.deepEqual(xs(match(notes,[])),[null]);
  assert.deepEqual(xs(match(notes,Array(257).fill(column(.4,.125,67)))),[null]);
});
