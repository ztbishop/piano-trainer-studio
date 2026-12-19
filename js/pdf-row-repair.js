import {editPageBoxes} from './pdf-box-review.js';

// Direct edits use the same numbering checks as the single-row preview.
export function planBoxClick(saved,page,point,action,limit,label=String) {
  const hits=[];
  for (const row of savedRows(saved,page)) {
    row.forEach(({box:b},index)=>{
      if(point.x>=b.x && point.x<=b.x+b.w && point.y>=b.y && point.y<=b.y+b.h)hits.push({row,index});
    });
  }
  if(hits.length!==1)return {error:'Click inside one drawn box.'};
  const {row,index}=hits[0],first=row[0].number;
  if(row.some((entry,i)=>entry.number!==first+i))return {error:'This row has a numbering gap. Use Repair a row to review it first.'};
  const draft=editPageBoxes(row.map(entry=>entry.box),index,action,point.x);
  if(draft.length===row.length)return {error:action==='split'?'Click farther from the edge of the box.':'Choose the left box of two on the same row.'};
  return {...planRowRepair(saved,row,draft,first,limit,label),first};
}

// Start from saved page geometry. A repair never needs another recognition pass.
export function savedRows(boxes,page) {
  const entries=Object.entries(boxes).filter(([,box])=>box.page===page)
    .map(([key,box])=>({number:Number(key),box}));
  return measureRows(entries);
}

export function measureRows(entries) {
  entries.sort((a,b)=>a.box.y-b.box.y || a.box.x-b.box.x);
  const rows=[];
  for (const entry of entries) {
    const b=entry.box;
    const row=rows.find(group=>{
      if (group[0].group!==entry.group) return false;
      const a=group[0].box;
      return Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>Math.min(a.h,b.h)*.5;
    });
    if (row) row.push(entry);
    else rows.push([entry]);
  }
  return rows.map(row=>row.sort((a,b)=>a.box.x-b.box.x));
}

// Keep a correctly numbered later passage pinned when a gap absorbs the edit.
// Contiguous successors follow a shortened or extended row across page breaks.
export function planRowRepair(saved,row,draft,first,limit,label=String) {
  const original=row.map(entry=>entry.number);
  const oldFirst=original[0], oldLast=original.at(-1);
  const rowNumbers=new Set(original);
  const anchor=row[0].box;
  const outOfOrder=Object.entries(saved).some(([key,box])=>{
    const n=Number(key);
    if (rowNumbers.has(n)) return false;
    const earlier=box.page<anchor.page || (box.page===anchor.page && box.y+box.h/2<anchor.y+anchor.h/2);
    return earlier ? n>=oldFirst : n<=oldLast;
  });
  if (outOfOrder || original.some((n,i)=>i && n<=original[i-1]))
    return {error:'The saved numbers on this row overlap another passage or run out of order. Check the measure boxes first.'};
  if (!draft.length || !Number.isSafeInteger(first) || first<1)
    return {error:'Choose the first measure of this row.'};
  const next={}, moved=[], affected=new Set();
  function put(number,box) {
    if (saved[number]===box) { next[number]=box; return; }
    // A Piano box can contain reviewed notes. Keep those in their original
    // score slot when the host accepts the plan, never copy them to a new bar.
    const {highlights,...geometry}=box;
    next[number]=geometry;
    affected.add(number);
  }
  for (const [key,box] of Object.entries(saved)) {
    if (+key>=oldFirst) continue;
    if (+key>=first) return {error:'First measure would overwrite an earlier box. Choose a later number.'};
    next[key]=box;
  }
  draft.forEach((box,i)=>put(first+i,box));
  let previous=oldLast, end=first+draft.length-1;
  for (const [key,box] of Object.entries(saved)) {
    const old=Number(key);
    if (old<=oldLast) continue;
    const number=old===previous+1 ? end+1 : Math.max(old,end+1);
    if (number!==old) moved.push({old,number,page:box.page});
    put(number,box);
    previous=old;
    end=number;
  }
  if (end>limit) return {error:'This repair would go past the last score measure ('+label(limit)+'). Check the first measure and dividers.'};
  for (const key of Object.keys(saved)) if (saved[key]!==next[key]) affected.add(Number(key));
  const range=(a,b)=>a===b ? label(a) : label(a)+'–'+label(b);
  let summary='Row covers '+(draft.length===1?'measure ':'measures ')+range(first,first+draft.length-1)+'. ';
  if (moved.length) {
    const a=moved[0], b=moved.at(-1);
    summary+=moved.length+' later '+(moved.length===1?'box moves':'boxes move')+' from '+
      range(a.old,b.old)+' to '+range(a.number,b.number)+
      (a.page===b.page?' (page '+a.page: ' (pages '+a.page+'–'+b.page)+').';
  } else summary+='Later boxes keep their numbers.';
  return {boxes:next,moved,affected,summary};
}


export function chooseRepairRow(rows,page,label,choose) {
  if (!rows.length) return;
  const dialog=document.createElement('dialog');
  dialog.className='pdf-row-picker';
  dialog.setAttribute('aria-labelledby','pdf-row-title');
  const title=document.createElement('h2');
  title.id='pdf-row-title';
  title.textContent='Repair a row on page '+page;
  dialog.append(title);
  for (const [i,row] of rows.entries()) {
    const button=document.createElement('button');
    button.type='button';
    const first=label(row[0].number),last=label(row.at(-1).number);
    button.textContent='Row '+(i+1)+' · '+(row.length===1?'measure '+first:'measures '+first+'–'+last);
    button.onclick=()=>{dialog.close();choose(row);};
    dialog.append(button);
  }
  const cancel=document.createElement('button');
  cancel.type='button';cancel.textContent='Cancel';
  cancel.onclick=()=>dialog.close();
  dialog.append(cancel);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
}
