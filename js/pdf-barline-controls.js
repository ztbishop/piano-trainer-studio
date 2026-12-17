import {measureRows} from './pdf-row-repair.js';

// A handle belongs to two touching boxes. Their outside edges stay pinned.
export function sharedBarline(left,right) {
  if(!right || left.page!==right.page || Math.abs(left.x+left.w-right.x)>.002) return null;
  const top=Math.max(left.y,right.y), bottom=Math.min(left.y+left.h,right.y+right.h);
  const end=Math.min(1,right.x+right.w);
  const min=Math.max(0,left.x)+.005, max=end-.005;
  if(bottom-top<=Math.min(left.h,right.h)*.5 || min>=max || right.x<min || right.x>max) return null;
  return {min,max,end,y:(top+bottom)/2};
}

export function moveBarline(left,right,range,x) {
  const edge=Math.min(range.max,Math.max(range.min,x));
  return [{...left,w:edge-left.x},{...right,x:edge,w:range.end-edge}];
}

// Both kinds of handle preview while dragging and save once on release.
function edgeHandle(sheet,label,vertical,range,value,preview,apply) {
  const handle=document.createElement('button');
  handle.type='button';
  handle.className=vertical ? 'pdf-height-handle' : 'pdf-barline';
  handle.setAttribute('role','slider');
  handle.setAttribute('aria-label',label);
  handle.setAttribute('aria-orientation',vertical ? 'vertical' : 'horizontal');
  const keys=vertical ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight'];
  handle.title=label+(vertical ? ' · Drag or use ↑ and ↓' : ' · Drag or use ← and →');
  const percent=n=>(n*100).toFixed(3);
  handle.setAttribute('aria-valuemin',percent(range.min));
  handle.setAttribute('aria-valuemax',percent(range.max));
  const axis=vertical ? 'top' : 'left';
  const size=vertical ? 'height' : 'width';
  const coordinate=e=>{
    const rect=sheet.getBoundingClientRect();
    return vertical ? e.clientY-rect.top : e.clientX-rect.left;
  };
  let pointer=null, start;
  function display(n) {
    const position=percent(n)+'%';
    // Leave enough of the grip inside the sheet even at the page boundary.
    handle.style[axis]=vertical ? 'clamp(10px,'+position+',100% - 10px)' : position;
    handle.setAttribute('aria-valuenow',percent(n));
    handle.setAttribute('aria-valuetext',percent(n)+'% '+(vertical?'from top':'from left'));
  }
  function update(delta,commit) {
    const length=sheet.getBoundingClientRect()[size];
    if (!length) return;
    const next=Math.max(range.min,Math.min(range.max,value+delta/length));
    display(next);
    preview(next);
    if (commit && next!==value) apply(next);
  }
  display(value);
  handle.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary)return;
    e.stopPropagation();
    pointer=e.pointerId;
    start=coordinate(e);
    handle.setPointerCapture(pointer);
  };
  handle.onpointermove=e=>{
    if(e.pointerId===pointer)update(coordinate(e)-start,false);
  };
  handle.onpointerup=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;
    update(coordinate(e)-start,true);
  };
  handle.onlostpointercapture=handle.onpointercancel=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;
    display(value);
    preview(value);
  };
  handle.onkeydown=e=>{
    if(pointer!==null || !keys.includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    update(e.key===keys[0] ? -1 : 1,true);
  };
  return handle;
}

export function barlineHandle(sheet,left,right,leftEl,rightEl,label,apply) {
  const range=sharedBarline(left,right);
  if(!range)return null;
  const handle=edgeHandle(sheet,label,false,range,right.x,x=>{
    const [a,b]=moveBarline(left,right,range,x);
    leftEl.style.width=a.w*100+'%';
    rightEl.style.left=b.x*100+'%';
    rightEl.style.width=b.w*100+'%';
  },x=>apply(...moveBarline(left,right,range,x)));
  handle.style.top=range.y*100+'%';
  return handle;
}

// Only the dragged edge is aligned across a row. Each opposite edge stays
// at its own printed position, even when neighboring boxes differ in height.
export function heightHandles(sheet,overlay,entries,wholeRow,apply) {
  const groups=wholeRow ? measureRows(entries) : entries.map(entry=>[entry]);
  for (const group of groups) {
    const middle=group[Math.floor(group.length/2)];
    const name=wholeRow ? 'row starting at measure '+group[0].label : 'measure '+middle.label;
    const top=Math.min(...group.map(({box})=>box.y));
    const bottom=Math.max(...group.map(({box})=>box.y+box.h));
    for (const edge of ['top','bottom']) {
      const fromTop=edge==='top';
      const range=fromTop
        ? {min:0,max:Math.min(...group.map(({box})=>box.y+box.h))-.005}
        : {min:Math.max(...group.map(({box})=>box.y))+.005,max:1};
      const value=fromTop ? top : bottom;
      const resized=(box,y)=>{
        if (y===value) return box;
        return fromTop ? {...box,y,h:box.y+box.h-y} : {...box,h:y-box.y};
      };
      const label='Move '+edge+' of '+name;
      const handle=edgeHandle(sheet,label,true,range,value,y=>{
        for (const {box,el} of group) {
          const next=resized(box,y);
          el.style.top=next.y*100+'%';
          el.style.height=next.h*100+'%';
        }
      },y=>{
        const focused=document.activeElement===handle;
        apply(group.map(entry=>({...entry,box:resized(entry.box,y)})));
        if (focused) overlay.querySelector('[data-height-edge="'+handle.dataset.heightEdge+'"]')?.focus({preventScroll:true});
      });
      handle.dataset.heightEdge=middle.index+'-'+edge;
      handle.style.left=(middle.box.x+middle.box.w/2)*100+'%';
      overlay.append(handle);
    }
  }
}
