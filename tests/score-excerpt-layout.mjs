import assert from 'node:assert/strict';
import test from 'node:test';
import {editRect, arrangePages, insertPassage, sheetWidth, sheetHeight} from '../js/score-excerpt-layout.js';

const box = {x:.25,y:.25,w:.5,h:.25};
const clip = (page, overrides={}) => ({page,aspect:1,box,scale:100,...overrides});

test('drag and all eight handles stop at page edges and never invert',()=>{
  assert.deepEqual(editRect(box,'move',4,-1),{...box,x:.5,y:0});
  for (const side of ['n','ne','e','se','s','sw','w','nw']) {
    for (const delta of [-2,2]) {
      const {x,y,w,h} = editRect(box,side,delta,delta);
      assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=1 && y+h<=1);
      if (!side.includes('w')) assert.equal(x,box.x);
      if (!side.includes('n')) assert.equal(y,box.y);
      if (!side.includes('e')) assert.equal(x+w,box.x+box.w);
      if (!side.includes('s')) assert.equal(y+h,box.y+box.h);
    }
  }
});

test('selections follow source page then drawing order without mutating earlier drafts',()=>{
  const first = clip(7), second = clip(3), third = clip(3,{box:{...box,y:.7}});
  const previous = insertPassage([first],second);
  assert.deepEqual(insertPassage(previous,third),[second,third,first]);
  assert.deepEqual(previous,[second,first]);
});

test('same page crops keep scale and new pages preserve proportions',()=>{
  const half = clip(1), full = clip(1,{box:{...box,x:0,w:1}});
  const pages = arrangePages([half,full,clip(2,{breakBefore:true}),clip(3,{scale:'fit'})],50);
  assert.equal(pages.length,2);
  assert.equal(pages[0][0].height,pages[0][1].height);
  assert.equal(pages[0][0].width*2,pages[0][1].width);
  assert.equal(pages[0][1].y,pages[0][0].y+pages[0][0].height+50);
  assert.equal(pages[1][1].width,pages[0][1].width);
  assert.equal(pages[1][1].height*2,pages[1][1].width);
});

test('automatic page breaks contain tall photographs and wide screenshots',()=>{
  const inputs = [clip(0,{aspect:.16}),clip(1,{aspect:.2}),clip(2,{aspect:15})];
  const pages = arrangePages(inputs,96);
  assert.deepEqual(pages.map(page=>page.map(c=>c.index)),[[0],[1,2]]);
  for (const {x,y,width,height} of pages.flat()) {
    assert(x>0 && y>0 && x+width<sheetWidth && y+height<sheetHeight);
  }
});

test('match Auto staff sizes without rescaling manual, undetected or fit-width passages',()=>{
  const inputs = [clip(0,{staffGap:.01}),clip(1,{staffGap:.02}),
    clip(2,{staffGap:.01,box:{...box,w:.25}}),clip(3),
    clip(4,{scale:80,staffGap:.003}),clip(5,{scale:'fit',staffGap:.025})];
  const widths = match=>arrangePages(inputs,96,match).flat().map(item=>item.width);
  const original = widths(false), matched = widths(true);
  assert.equal(matched[1]*2,matched[0]);
  assert.equal(matched[2],matched[1]);
  assert.deepEqual(matched.slice(2),original.slice(2));
  assert.deepEqual(widths(false),original);
});
