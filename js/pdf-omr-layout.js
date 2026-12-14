// Some transcriptions omit measures, taking a page break with them. Only
// recover a full, increasing run with matching widths and independently
// located PDF frames. Never expand a selected passage or a custom mapping.
export async function recoverOmissions(bars,boxes,first,count,print) {
  if (!print || first!==1 || bars.length>=count || bars.length<count*.8) return;
  const {layout}=print;
  const numbers=bars.map(b=>Number(b.getAttribute('number')));
  if (numbers[0]!==1 || numbers.at(-1)!==count ||
      numbers.some((n,i)=>!Number.isSafeInteger(n) || (i && n<=numbers[i-1]))) return;
  const widths=layout.pages.flat().flatMap(row=>row.widths);
  if (widths.length!==count || !(layout.pageWidth>0) || widths.some(w=>!(w>0))) return;
  const ratios=bars.map((b,i)=>Number(b.getAttribute('width'))/widths[numbers[i]-1]);
  const median=ratios.slice().sort((a,b)=>a-b)[Math.floor(ratios.length/2)];
  if (!(median>0) || ratios.some(r=>!(Math.abs(r/median-1)<.14))) return;

  const frames={...boxes};
  let number=1;
  for (const [i,systems] of layout.pages.entries()) {
    const page=i+1, pageWidths=systems.flatMap(row=>row.widths);
    let detected;
    if (pageWidths.some((_,j)=>!frames[number+j])) {
      detected=await print.detect(page);
      if (detected.length!==pageWidths.length) return;
    }
    for (const [j,width] of pageWidths.entries()) {
      const box=frames[number] ??= detected[j];
      if (box.page!==page || Math.abs(box.w-width/layout.pageWidth)>Math.min(.02,.1*box.w)) return;
      number++;
    }
  }
  const expanded=Array(count).fill(null);
  bars.forEach((bar,i)=>{expanded[numbers[i]-1]=bar;});
  return {bars:expanded,boxes:frames};
}

// Printed offsets start at the barline. A box may also contain a left
// brace or extra end-of-system space for a courtesy key change.
export function projectColumns(groups,box,left,width,pw,{afterGap,endSystem}={}) {
  const w=width/pw;
  // An omitted measure may also have carried the next system's origin.
  // Trust the detected barline only when the two widths agree closely.
  const x=afterGap && Math.abs(w-box.w)<.005 ? box.x+box.w-w : left/pw;
  const tolerance=Math.min(.02,.1*box.w);
  const extra=endSystem && Math.abs(x-box.x)<.003 && w>=box.w*.85 && w<box.w;
  if (!extra && !(Math.abs(x-box.x)<tolerance && Math.abs(x+w-box.x-box.w)<tolerance)) return;
  const center=note=>(x+w*note.x-box.x)/box.w;
  if (groups.some(group=>group.some(note=>!(center(note)>=0 && center(note)<=1)))) return;
  for (const group of groups) for (const note of group) note.x=center(note);
}

// When both sources are available, use the original PDF's verified head
// centers. Retain Audiveris candidates for manual review of unresolved gaps.
export async function refineColumns(print,box,source,notes,points,restore) {
  if (!print) return;
  const strips=await print.read(box,source,notes.map(n=>({start:n.key/1e8,pitches:n.pitches})));
  if (!strips) return;
  const estimated=new Set(), confirmed=[];
  for (const [i,p] of points.entries()) {
    const strip=strips[i];
    if (!strip) {
      if (p.x!=null) p.candidates=[p.x];
      p.x=null;
      continue;
    }
    const x=(strip.start+strip.end)/2;
    if (!strip.estimated) confirmed.push({t:p.t,x});
    else if (p.x===null) {
      p.x=x;
      estimated.add(p.t);
    }
  }
  restore(points,confirmed);
  return estimated;
}

// A scan cannot independently confirm its own recognition. Keep every
// existing position and use only visible heads to fill holes in the draft.
export function fillScanGaps(points, printed, raster, headWidth) {
  const center = strip => strip && !strip.estimated ? (strip.start+strip.end)/2 : null;
  let left=0;
  for (const [i,point] of points.entries()) {
    if (point.x!==null) { left=point.x; continue; }
    const a=center(printed?.[i]), b=center(raster?.[i]);
    if (a!=null && b!=null && Math.abs(a-b)>headWidth/2) continue;
    const x=a ?? b;
    const right=points.slice(i+1).find(p=>p.x!==null)?.x ?? 1;
    if (x>left && x<right) {
      point.x=x;
      left=x;
    }
  }
}
