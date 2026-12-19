import {measureRows} from './pdf-row-repair.js';

const touching=.002;

// A shared barline belongs to two touching boxes. Their outside edges stay pinned.
export function sharedBarline(left,right) {
  if(!right || left.page!==right.page || Math.abs(left.x+left.w-right.x)>touching) return null;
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

// Preview while dragging and save once on release.
function edgeHandle(sheet,label,kind,range,value,preview,apply) {
  const vertical=kind==='height';
  const handle=document.createElement('button');
  handle.type='button';
  handle.className=kind==='barline' ? 'pdf-barline' : 'pdf-'+kind+'-handle';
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
    handle.style[axis]=kind==='barline' ? position : 'clamp(10px,'+position+',100% - 10px)';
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

// An independent edge can face the page margin or its neighbor across a gap.
function rowEdgeHandle(sheet,overlay,entry,edge,apply,gap) {
  const {box,el,index,label,area}=entry;
  const start=edge==='start';
  const end=box.x+box.w;
  const range=start
    ? {min:Math.min(box.x,gap?.limit ?? area?.x ?? 0),max:Math.max(box.x,end-.005)}
    : {min:Math.min(end,box.x+.005),max:Math.max(end,gap?.limit ?? (area ? area.x+area.w : 1))};
  const resize=x=>start ? {...box,x,w:end-x} : {...box,w:x-box.x};
  const handle=edgeHandle(sheet,'Move '+edge+' of measure '+label,edge,range,start ? box.x : end,x=>{
    const next=resize(x);
    el.style.left=next.x*100+'%';
    el.style.width=next.w*100+'%';
  },x=>{
    // Snap closed inside the scanner's tolerance. The first arrow-key step
    // away from a shared edge must clear that tolerance even at high zoom.
    if (gap && Math.abs(x-gap.limit)<=touching) {
      if (gap.open) x=gap.limit;
      else x=start ? Math.min(range.max,gap.limit+touching+.00001)
                   : Math.max(range.min,gap.limit-touching-.00001);
    }
    const focused=document.activeElement===handle;
    apply([{...entry,box:resize(x)}]);
    if (focused) {
      const replacement=overlay.querySelector('[data-row-edge="'+handle.dataset.rowEdge+'"]') ??
        (gap && overlay.querySelector('[data-boundary="'+gap.index+'"]'));
      replacement?.focus({preventScroll:true});
    }
  });
  handle.dataset.rowEdge=index+'-'+edge;
  if (gap) handle.dataset.gapEdge=edge;
  handle.style.top=(box.y+box.h/2)*100+'%';
  return handle;
}

function boundaryHandles(sheet,overlay,left,right,apply) {
  const a=left.box,b=right.box;
  const range=sharedBarline(a,b);
  const open=b.x-(a.x+a.w)>touching;
  function separate(shared) {
    const end=rowEdgeHandle(sheet,overlay,left,'end',apply,{index:right.index,limit:b.x,open});
    const start=rowEdgeHandle(sheet,overlay,right,'start',apply,{index:right.index,limit:a.x+a.w,open});
    if (!shared) { overlay.append(end,start); return; }
    // Separating the grips is a preview. Only moving an edge changes a box.
    end.onclick=start.onclick=()=>{
      end.replaceWith(shared);
      start.remove();
      shared.focus({preventScroll:true});
    };
    shared.replaceWith(end,start);
    end.focus({preventScroll:true});
  }
  if (open) { separate(); return; }
  if (!range) return;
  const handle=edgeHandle(sheet,'Move barline before measure '+right.label,'barline',range,b.x,x=>{
    const [first,second]=moveBarline(a,b,range,x);
    left.el.style.width=first.w*100+'%';
    right.el.style.left=second.x*100+'%';
    right.el.style.width=second.w*100+'%';
  },x=>{
    const focused=document.activeElement===handle;
    const [first,second]=moveBarline(a,b,range,x);
    apply([{...left,box:first},{...right,box:second}]);
    if (focused) overlay.querySelector('[data-boundary="'+right.index+'"]')?.focus({preventScroll:true});
  });
  handle.dataset.boundary=right.index;
  handle.style.top=range.y*100+'%';
  handle.title+=' · Tap or press Enter to open a gap';
  handle.setAttribute('aria-description','Press Enter to adjust the two edges separately.');
  handle.onclick=()=>separate(handle);
  overlay.append(handle);
}

export function boxHandles(sheet,overlay,entries,{wholeRow,draft},apply) {
  const rows=measureRows([...entries]);
  for (const row of rows) {
    overlay.append(rowEdgeHandle(sheet,overlay,row[0],'start',apply));
    for (let i=1;i<row.length;i++) {
      const left=row[i-1],right=row[i];
      if (draft ? right.index===left.index+1 : Number(right.number)===Number(left.number)+1)
        boundaryHandles(sheet,overlay,left,right,apply);
    }
    overlay.append(rowEdgeHandle(sheet,overlay,row.at(-1),'end',apply));
  }

  // Only the dragged edge is aligned across a row. Each opposite edge stays
  // at its own printed position, even when neighboring boxes differ in height.
  const groups=wholeRow ? rows : entries.map(entry=>[entry]);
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
      const handle=edgeHandle(sheet,label,'height',range,value,y=>{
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
