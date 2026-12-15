import test from 'node:test';
import assert from 'node:assert/strict';
import {readBeatGlyphs} from '../js/pdf-beat-anchors.js';
import {fillTabGaps} from '../js/pdf-tab-beats.js';

const box={x:.1,y:.1,w:.8,h:.8};
const page={width:1000,height:400,staves:[
  {lines:5,left:100,right:900,top:100,bottom:140,gap:10},
  {lines:6,left:100,right:900,top:240,bottom:290,gap:10}
]};
const attacks=[38,59,66].map((pitch,i)=>({start:i/3,span:3,pitches:new Set([pitch])}));
// A trailing hidden rest changes the source span, never the player's clock.
const bar={tab:true,duration:4,points:attacks.map(({pitches},i)=>({
  start:i/4,notes:[{staff:0,sounding:[...pitches][0]}]
}))};
const digit=(x,string,fret)=>({str:String(fret),transform:[1,0,0,1,x-3,243.4+(string-1)*10],height:10,width:6});
const glyphs=await readBeatGlyphs({getTextContent:async()=>({items:[
  digit(200,6,0),digit(500,2,0),digit(800,1,2),digit(420,-3,4)
]})},{width:1000,height:400,scale:1,rotation:0,convertToViewportPoint:(x,y)=>[x,y]});
const centers=strips=>strips.map(s=>Math.round(1000*(box.x+box.w*(s.start+s.end)/2)));

test('use complete matching fret chords only to fill holes between verified notes',()=>{
  const anchor={start:.119,end:.129};
  const strips=fillTabGaps(page,box,glyphs,bar,attacks,[anchor,null,null]);
  assert.equal(strips[0],anchor);
  assert.deepEqual(centers(strips),[199,500,800]);
  assert.deepEqual(centers(fillTabGaps(page,box,glyphs,bar,attacks,null)),[200,500,800]);
  const disagreement=[{start:.2,end:.3},null,null];
  assert.equal(fillTabGaps(page,box,glyphs,bar,attacks,disagreement),disagreement);
});

test('refuse missing, ambiguous or conflicting text, unrelated staves and changed times',()=>{
  const gap=(changes={})=>fillTabGaps(changes.page??page,box,changes.glyphs??glyphs,
    changes.bar??bar,changes.attacks??attacks,null);
  assert.equal(gap({bar:{...bar,tab:false}}),null);
  assert.equal(gap({page:{...page,staves:page.staves.slice(1)}}),null);
  assert.equal(gap({glyphs:glyphs.slice(1)}),null);
  assert.equal(gap({glyphs:[...glyphs,glyphs[0]]}),null);
  assert.equal(gap({glyphs:[...glyphs.slice(0,-1),{...glyphs.at(-1),tokens:['4']}]}),null);
  assert.equal(gap({attacks:attacks.map(a=>({...a,span:4}))}),null);
  assert.equal(gap({attacks:attacks.map(a=>({...a,pitches:new Set([63])}))}),null);
  assert.equal(gap({attacks:[...attacks.slice(0,2),{...attacks[2],start:1}]}),null);
});

test('overprinted TAB keeps separate attacks and rejects isolated or conflicting copies',()=>{
  const read=text=>fillTabGaps(page,box,text,bar,attacks,null);
  const overprint=text=>text.flatMap(g=>[g,{...g,x:g.x+.0004}]).sort((a,b)=>a.x-b.x);
  const doubled=overprint(glyphs);
  // Two text positions can give the same printed width a tiny rounding difference.
  doubled[1].span+=1e-16;
  assert.deepEqual(centers(read(doubled)),[200,500,800]);
  assert.equal(read([...glyphs,{...glyphs[0],x:glyphs[0].x+.0004}].sort((a,b)=>a.x-b.x)),null);
  for (const change of [{tokens:['1']},{x:glyphs[0].x+.002},{height:.011},{span:.007},{y:glyphs[0].y+.001}]) {
    const conflict=doubled.map((g,i)=>i===1?{...g,...change}:g);
    assert.equal(read(conflict),null);
  }
  // A later attack on the same string and fret still needs its own column.
  const repeat={...glyphs[0],x:.267};
  const four=[attacks[0],{...attacks[0],start:1/6},...attacks.slice(1)];
  const points=[bar.points[0],{...bar.points[0],start:1/8},...bar.points.slice(1)];
  const text=overprint([...glyphs,repeat]);
  assert.equal(read(text),null);
  assert.deepEqual(centers(fillTabGaps(page,box,text,{...bar,points},four,null)),[200,270,500,800]);
});

test('a single onset requires a corroborated chord, never a lone fret',()=>{
  const shared=glyphs.map(g=>({...g,x:.497}));
  const chord={start:0,pitches:new Set([38,59,66])};
  const point={start:0,notes:[...chord.pitches].map(sounding=>({staff:0,sounding}))};
  const matches=fillTabGaps(page,box,shared,{tab:true,points:[point]},[chord],null);
  assert.deepEqual(centers(matches),[500]);
  assert.equal(fillTabGaps(page,box,[glyphs[0]],{...bar,points:[bar.points[0]]},[attacks[0]],null),null);
});
