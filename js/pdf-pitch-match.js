import {profile} from './pdf-beat-placement.js';

// The SMuFL clef origin sits on its reference line. Read the clef in
// effect at this note, including a change partway through the system.
function printedBottom(clefs,staff,x,height) {
  let bottom, last=-Infinity;
  for (const glyph of clefs) {
    if (glyph.x>=x || glyph.x<last) continue;
    const line=(staff.bottom-glyph.y*height)/staff.gap;
    if (line<-.2 || line>4.2 || Math.abs(line-Math.round(line))>.2) continue;
    bottom=({'\uE050':32,'\uE05C':28,'\uE062':24})[glyph.text]-2*Math.round(line);
    last=glyph.x;
  }
  return bottom;
}

// Sample only around the predicted note at the expected staff height.
// This also works when PDF text extraction grouped several heads together.
function rasterHead(page,staff,step,x,threshold=.68,headScale=1) {
  const {width,height}=page, {gap}=staff;
  const y=staff.bottom-step*gap/2;
  const start=Math.round(x*width-.35*gap), size=Math.ceil(.7*gap)+1;
  if (start<gap || start+size+gap>=width || y<gap || y+gap>=height) return;
  const values=profile(page,staff,step,start,size,headScale);
  const best=Math.max(...values);
  if (best>=threshold) return (start+values.indexOf(best)+.5)/width;
}

// For staggered chords use a verified head close to the middle of the
// expected column, keeping the cursor on a note even for adjacent seconds.
function chordCenter(xs,notes,project) {
  const centers=notes.map(n=>project(n.x)).sort((a,b)=>a-b);
  const mid=(centers[(centers.length-1)>>1]+centers[centers.length>>1])/2;
  return xs.reduce((a,b)=>Math.abs(a-mid)<=Math.abs(b-mid) ? a : b);
}

// Return undefined only when staff geometry is unavailable. A contradiction
// on a readable staff must not fall through to an x-only match.
export function matchPrintedPitches(box,bar,attacks,unit,glyphs,page) {
  const {width,height}=page, right=box.x+box.w;
  const staves=page.staves.filter(s=>s.lines===5 && s.top>=box.y*height-1 &&
    s.bottom<=(box.y+box.h)*height+1 && s.left<=box.x*width+2*s.gap && s.right>=right*width-2*s.gap);
  const ensemble=bar.staffCount===3;
  if (ensemble && staves.length!==3) return null;
  if (!staves.length || (!ensemble && staves.length>2) || staves.some(s=>s.gap<6 || s.gap>32)) return;
  const clefs=glyphs.filter(g=>/^[\uE050\uE05C\uE062]$/u.test(g.text));
  if (!clefs.length && !bar.points.some(p=>p.notes.some(n=>Number.isFinite(n.bottom)))) return;
  const heads=glyphs.filter(g=>/^[\uE0A2-\uE0A4]$/u.test(g.text) && g.x>box.x && g.x<right);
  const runs=glyphs.filter(g=>g.grouped && g.end>box.x && g.x<right);
  const project=x=>right-(bar.width-x)*unit;
  let verified=0, prior=-Infinity;
  const matches=bar.points.map(column=>{
    const index=attacks.findIndex(a=>Math.abs(a.start-column.start)<.001);
    if (index<0) return null;
    const xs=[];
    let conflict=false, compatible=false, runEdge;
    for (const note of column.notes) {
      const expected=attacks[index].pitches;
      if (expected?.size && !expected.has(note.midi) && !expected.has(note.sounding)) continue;
      compatible=true;
      const predicted=project(note.x);
      for (const [i,staff] of staves.entries()) {
        if (ensemble && i!==note.staff) continue;
        const bottom=printedBottom(clefs,staff,predicted,height) ?? (i===note.staff ? note.bottom : undefined);
        if (!Number.isFinite(bottom)) continue;
        let step=note.pitch-bottom;
        // An octave line changes the drawing, not the sounding note.
        if (i===0 && note.staff===0 && note.y!=null) {
          // The top staff in a duet can be printed at a reduced size.
          const scale=staff.gap/(unit*width*10);
          const reducedStep=8+note.y/(5*scale);
          if (ensemble && scale>.55 && scale<.92 && Math.abs(Math.abs(step-reducedStep)-7)<.16)
            step=Math.round(reducedStep);
          else if (Math.abs(Math.abs(step-8-note.y/5)-7)<.1) step=8+note.y/5;
        }
        const y=staff.bottom-step*staff.gap/2;
        if (step < -12 || step>20 || page.staves.some(s=>s!==staff &&
            y+staff.gap>=s.top && y-staff.gap<=s.bottom)) continue;
        const near=heads.filter(g=>Math.abs(g.x-predicted)<4*unit);
        const head=near.find(g=>Math.abs(g.y*height-y)<.23*staff.gap);
        const center=head?.x ?? (i===note.staff ? rasterHead(page,staff,step,predicted,
          note.small ? .62 : .68, note.small ? .7 : 1) : null);
        if (center!=null) {
          xs.push(center);
          break;
        }
        // For a group, estimate only the outer head and only at a
        // corroborated height. Do not divide its width into equal steps.
        for (const run of runs) {
          const offset=Math.abs(run.y*height-y)/staff.gap;
          if (offset>.6) continue;
          const half=.63*staff.gap/width;
          for (const [side,edge] of [run.x+half,run.end-half].entries()) {
            if (Math.abs(edge-predicted)>=3*unit || edge<=box.x || edge>=right) continue;
            // The run's baseline describes its first character. Require
            // ink at the expected pitch before accepting a shifted end.
            const confirmed=(ensemble || (side && offset>.23)) && rasterHead(page,staff,step,edge,.5);
            if (offset>.23 && (!side || !confirmed)) continue;
            if (ensemble && confirmed) xs.push(edge);
            else runEdge=Math.min(runEdge ?? Infinity,edge);
          }
        }
        if (near.length) conflict=true;
      }
    }
    if (!compatible) return null;
    if (xs.length) verified++;
    const x=ensemble && xs.length>1 ? chordCenter(xs,column.notes,project)
      : xs.length ? Math.min(...xs) : runEdge ?? project(column.x);
    if (x<=box.x || x>=right || x-prior<8*unit) return null;
    prior=x;
    return {index,x,estimated:!xs.length,conflict:conflict && runEdge==null};
  });
  const required=Math.ceil(bar.points.length*.7);
  if (verified<required || matches.some(m=>!m)) return null;
  // Never synthesize a printed cursor stop for a playback-only voice.
  const strips=Array(attacks.length).fill(null);
  for (const [i,{index,x,estimated,conflict}] of matches.entries()) {
    if (estimated && (conflict || verified<2 || !heads.length)) continue;
    const radius=Math.min(9*unit,x-box.x,right-x,
      i ? (x-matches[i-1].x)/2 : Infinity,
      i+1<matches.length ? (matches[i+1].x-x)/2 : Infinity);
    strips[index]={start:(x-box.x-radius)/box.w,end:(x-box.x+radius)/box.w,estimated};
  }
  return strips;
}
