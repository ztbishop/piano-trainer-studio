import assert from 'node:assert/strict';
import test from 'node:test';
import {detectMeasureBoxes} from '../js/pdf-measure-detection.js';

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
