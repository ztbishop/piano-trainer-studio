import assert from 'node:assert/strict';
import test from 'node:test';
import {detectMeasureBoxes} from '../js/pdf-measure-detection.js';

test('interrupted TAB strings corroborate barlines below a dense chord staff',()=>{
  const width=680,height=190,left=20,right=640;
  const pixels=new Uint8Array(width*height).fill(255);
  const line=(y,x,end)=>pixels.fill(0,y*width+x,y*width+end+1);
  const stroke=(x,top,bottom)=>{for (let y=top;y<=bottom;y++) pixels[y*width+x]=0;};
  // A run of ledger lines resembles a sixth staff line away from the margins.
  line(32,67,601);
  for(let y=40;y<=72;y+=8) line(y,left,right);
  for(let y=108;y<=163;y+=11) {
    line(y,left,80);line(y,590,right);
    for(let x=100;x<574;x+=38) line(y,x,x+18);
  }
  for(const x of [left,210,425,right]) {stroke(x,40,72);stroke(x,108,163);}
  stroke(333,32,79); // An unrelated chord stem.
  const boxes=detectMeasureBoxes(pixels,width,height,5);
  assert.deepEqual(boxes.map(b=>Math.round(b.x*width)),[left,210,425]);
  assert.ok(boxes.every(b=>(b.y+b.h)*height>=163));
  // With no closing TAB barline the fallback has insufficient evidence.
  for(let y=108;y<=163;y++) pixels[y*width+right]=255;
  assert.ok(detectMeasureBoxes(pixels,width,height,5).every(b=>(b.y+b.h)*height<108));
});

// Small grayscale systems exercise the scanner without a particular PDF or score length.
function system(lowerLines=5,withBrace=true) {
  const width=480, height=180, gap=10, pixels=new Uint8Array(width*height).fill(255);
  const vertical=(x,top,bottom)=>{for(let y=top;y<=bottom;y++) pixels[y*width+x]=0;};
  for(const [top,count] of [[20,5],[110,lowerLines]]) {
    for(let i=0;i<count;i++) pixels.fill(0,(top+i*gap)*width+10,(top+i*gap)*width+471);
  }
  const bar=x=>vertical(x,20,lowerLines ? 110+(lowerLines-1)*gap : 60);
  const divided=(x,b=x)=>{vertical(x,20,60);vertical(b,110,110+(lowerLines-1)*gap);};
  const starts=()=>detectMeasureBoxes(pixels,width,height,1).map(box=>Math.round(box.x*width));
  if(withBrace) bar(10);
  return {bar,divided,vertical,starts};
}

test('aligned stems are not bars, even with ink halfway across the gap',()=>{
  const {bar,vertical,divided,starts}=system();
  divided(105,106);
  vertical(105,60,75);
  vertical(106,96,110);
  divided(175);
  vertical(175,95,110); // Only one of the two strokes is clean.
  bar(240);
  divided(340,341); // Separately printed, clean barlines.
  bar(470);
  assert.deepEqual(starts(),[10,240,340]);
});

// A smaller solo part can be far above the piano. Its barlines stop at
// the staff, except for the common opening stroke. Use unequal bar widths.
function ensemble(tops,joinedPair,opening=true,lines=tops.map(()=>5)) {
  const width=500, height=tops.at(-1)+85, pixels=new Uint8Array(width*height).fill(255);
  const bottom=tops.map((y,i)=>y+(lines[i]-1)*(i===0?7:10));
  const stroke=(x,y,end)=>{for(;y<=end;y++) pixels[y*width+x]=0;};
  tops.forEach((top,i)=>{
    for(let n=0;n<lines[i];n++) {
      const offset=(top+n*(i===0?7:10))*width;
      pixels.fill(0,offset+12,offset+489);
    }
    for(const x of [12,187,368,488]) stroke(x,top,bottom[i]);
  });
  if(opening) stroke(12,tops[0],bottom.at(-1));
  if(joinedPair!=null) {
    for(const x of [12,187,368,488]) stroke(x,tops[joinedPair],bottom[joinedPair+1]);
  }
  const scan=()=>detectMeasureBoxes(pixels,width,height,2).map(b=>({
    x:Math.round(b.x*width),top:Math.round(b.y*height),bottom:Math.round((b.y+b.h)*height)
  }));
  return {scan,stroke};
}

test('one box spans soloist and piano, even with a wide gap and a piano-only stroke',()=>{
  const {scan,stroke}=ensemble([30,220,315],1);
  stroke(282,220,355);
  assert.deepEqual(scan(),[12,187,368].map(x=>({x,top:16,bottom:372})));
});

test('a shared double bar ends at its second stroke, a local stem does not move it',()=>{
  const {scan,stroke}=ensemble([30,118,215],1);
  stroke(371,118,255);
  assert.deepEqual(scan().map(b=>b.x),[12,187,368]);
  stroke(371,30,58);
  assert.deepEqual(scan().map(b=>b.x),[12,187,371]);
});

test('the connected pair may be above the other players or all instruments may use separate bars',()=>{
  for(const pair of [0,null]) {
    const {scan}=ensemble([30,118,215,315],pair);
    assert.deepEqual(scan(),[12,187,368].map(x=>({x,top:16,bottom:372})));
  }
});

test('aligned piano and solo rows without a common opening keep their separate boxes',()=>{
  const {scan}=ensemble([30,220,315],1,false);
  assert.deepEqual(scan().map(b=>b.x),[12,187,368,12,187,368]);
});

test('a linked notation and TAB pair stays separate from the piano above',()=>{
  const {scan}=ensemble([30,118,215,315],0,true,[5,5,5,6]);
  assert.deepEqual(scan().map(b=>b.x),[12,187,368,12,187,368]);
});

test('a continuous bar wins over a nearby stem and survives a small break',()=>{
  const {bar,vertical,divided,starts}=system();
  divided(192);
  vertical(192,60,70);
  vertical(198,20,82);
  vertical(198,86,150);
  bar(470);
  assert.deepEqual(starts(),[10,198]);
});

test('a trailing key change after a double bar stays in the last box',()=>{
  const {bar,starts}=system();
  bar(206);
  bar(409);
  bar(414);
  assert.deepEqual(starts(),[10,206]);
  bar(470); // A real ending stroke closes a short final measure.
  assert.deepEqual(starts(),[10,206,409]);
});

test('an opening forward repeat is inside the first measure',()=>{
  const {bar,vertical,starts}=system();
  bar(110);
  bar(116);
  for(const top of [20,110]) {
    vertical(122,top+14,top+16);
    vertical(122,top+24,top+26);
  }
  bar(250);
  bar(470);
  assert.deepEqual(starts(),[10,250]);
});

test('on a single staff only a dotted opening repeat is skipped',()=>{
  const {bar,vertical,starts}=system(0);
  bar(110);
  bar(116);
  bar(250);
  bar(470);
  assert.deepEqual(starts(),[10,110,250]);
  vertical(122,34,36);
  vertical(122,44,46);
  assert.deepEqual(starts(),[10,250]);
});

test('two distinct connecting bars recover a system with a cropped left edge',()=>{
  const {bar,starts}=system(5,false);
  bar(190);
  bar(310);
  bar(470);
  assert.deepEqual(starts(),[10,190,310]);
});

test('matching bars on independent rows do not pair the staves',()=>{
  const {divided,starts}=system(5,false);
  divided(190);
  divided(310);
  divided(470);
  assert.deepEqual(starts(),[10,190,310,10,190,310]);
});

test('notation with TAB keeps separate barlines even where a symbol touches one',()=>{
  const {divided,vertical,starts}=system(6);
  divided(240);
  vertical(240,60,70);
  divided(470);
  assert.deepEqual(starts(),[10,240]);
});
