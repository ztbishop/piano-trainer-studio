// Adapted from Guitar Trainer Studio (AGPL-3.0), 2026-12-12. PDF display only.
// Sample a slanted oval at each possible horizontal center. Ignore horizontal
// staff and ledger lines. Compare the core and rim with the surrounding paper
// so both solid and hollow heads stand out more than stems or beams.
export function profile({pixels,width}, staff, step, first, size) {
  const g = staff.gap, center = staff.bottom - step * g / 2;
  const samples = [[],[],[]];
  for (let y=Math.round(center-.82*g); y<=center+.82*g; y++) {
    const line = (y-staff.bottom)/g;
    if (Math.abs(line-Math.round(line)) < .115) continue;
    for (let u=Math.ceil(-.85*g); u<=.85*g; u++) {
      const dx=u/g, dy=(y-center)/g;
      const r=(dx/.61)**2 + ((dy+.26*dx)/.46)**2;
      const group=r<.28 ? 0 : r<.88 ? 1 : r>1.48 && r<2.28 ? 2 : -1;
      if (group>=0) samples[group].push(y*width+u);
    }
  }
  const values=new Float32Array(size);
  if (samples.some(s=>!s.length)) return values;
  function darkness(x, offsets) {
    let sum=0;
    for (let i=0;i<offsets.length;i++) sum+=pixels[x+offsets[i]];
    return 1-sum/(255*offsets.length);
  }
  for (let i=0;i<size;i++) {
    const x=first+i;
    const core=darkness(x,samples[0]), rim=darkness(x,samples[1]), outside=darkness(x,samples[2]);
    values[i]=Math.max(.36*core+.64*rim,.95*rim-.17*core)-.84*outside;
  }
  return values;
}

function candidates(notes, getRow, first, size) {
  const rows=notes.map(({staff,step,alternate})=>[
    getRow(staff,step), alternate==null ? null : getRow(staff,alternate)
  ]);
  if (rows.some(([primary])=>!primary)) return [];
  const values=new Float32Array(size);
  for (let x=0;x<size;x++) {
    let sum=0, best=0;
    for (const [primary,alternative] of rows) {
      const value=Math.max(primary[x], alternative ? alternative[x]-.045 : 0);
      sum+=value;
      best=Math.max(best,value);
    }
    // Chord heads may be staggered by a second.
    values[x]=.52*best+.48*sum/rows.length;
  }
  const peaks=[];
  for (let x=1;x<size-1;x++) {
    if (values[x]>.20 && values[x]>=values[x-1] && values[x]>values[x+1])
      peaks.push({x:first+x, confidence:values[x]});
  }
  return peaks;
}

// Pick one ordered path through the peaks. Engravers compress long notes,
// so rhythmic distance is only a soft preference. Never force a match.
function sequence(attacks, getRow, left, right, gap, inset) {
  const first=Math.ceil(left+.56*gap), size=Math.floor(right-.46*gap)-first+1;
  if (size<3 || size<(attacks.length-1)*gap) return null;
  const spans=attacks.map(({start},i)=>((attacks[i+1]?.start ?? 1)-start)**.57);
  const unit=(right-left-Math.min((right-left)*.45,inset))/spans.reduce((a,b)=>a+b,0);
  let prior;
  for (const [i,attack] of attacks.entries()) {
    const peaks=candidates(attack.notes,getRow,first,size);
    if (!peaks.length || peaks.length>100) return null;
    for (const p of peaks) {
      if (!prior) {
        p.score=p.confidence-.025*Math.min(12,Math.abs(p.x-left-inset)/gap);
        continue;
      }
      p.score=-Infinity;
      for (const from of prior) {
        if (p.x-from.x<gap*1.04) continue;
        const err=Math.log((p.x-from.x)/(spans[i-1]*unit));
        const score=from.score+p.confidence-.53*Math.min(2.5,err*err);
        if (score>p.score) { p.score=score; p.from=from; }
      }
    }
    prior=peaks;
  }
  let best=-Infinity, last;
  for (const p of prior) {
    const score=p.score-.17*Math.abs(Math.log((right-p.x)/(unit*spans.at(-1))));
    if (score>best) { best=score; last=p; }
  }
  const path=[];
  for (let p=last;p;p=p.from) path.push(p);
  if (path.length!==attacks.length || path.some(p=>p.confidence<.35) ||
      path.reduce((sum,p)=>sum+p.confidence,0)<.75*path.length) return null;
  return path.reverse();
}

// box is page-relative. Attacks use measure fractions and zero-based notation
// staff indices. A step is one diatonic step up from that staff's bottom line.
export function locateBeatStrips(page, box, attacks, staffCount=1) {
  if (!attacks || attacks.length<2 || attacks.length>64 ||
      attacks.some(({start,notes},i)=>!(start>=0 && start<1) || (i && start<=attacks[i-1].start) ||
        !notes?.length || notes.length>24)) return null;
  const {pixels,width,height,staves}=page;
  const left=box.x*width, right=(box.x+box.w)*width;
  const notation=staves.filter(s=>s.lines===5 && s.top>=box.y*height-1 &&
    s.bottom<=(box.y+box.h)*height+1 && s.left<=left+s.gap*2 && s.right>=right-s.gap*2);
  if (notation.length!==staffCount || !notation.length) return null;
  const staff=notation[0], gap=staff.gap;
  if (notation.some(s=>s.gap<7 || s.gap>30 || Math.abs(s.gap-gap)>gap*.2)) return null;
  const first=Math.ceil(left+.56*gap), size=Math.floor(right-.46*gap)-first+1;
  if (first<gap || first+size+gap>=width || size<3) return null;
  const profiles=new Map();
  function getRow(index,step) {
    const s=notation[index];
    if (!s || !Number.isInteger(step) || step < -12 || step > 20) return null;
    const key=index+':'+step;
    if (profiles.has(key)) return profiles.get(key);
    const y=s.bottom-step*s.gap/2;
    // Do not sample other staves, including six-line TAB under the notation.
    if (y<s.gap || y>=height-s.gap ||
        staves.some(t=>t!==s && y+s.gap>=t.top && y-s.gap<=t.bottom)) return null;
    const values=profile(page,s,step,first,size);
    profiles.set(key,values);
    return values;
  }
  const inset=(Math.abs(staff.left-left)<1.5*gap?7.8:1.5)*gap;
  const path=sequence(attacks,getRow,left,right,gap,inset);
  if (!path) return null;

  // An unmatched head or implausible jump can signal a different arrangement.
  for (const values of profiles.values()) {
    for (let x=1;x<size-1;x++) {
      if (values[x]>.82 && values[x]>=values[x-1] && values[x]>values[x+1] &&
          path.every((p,i)=>Math.abs(p.x-first-x)>gap*(attacks[i].notes.length>1?1.7:1.25))) return null;
    }
  }
  for (let i=1;i<path.length;i++) {
    if (path[i].x-path[i-1].x>Math.max(6*gap,2.5*(right-left)*(attacks[i].start-attacks[i-1].start))) return null;
  }
  const last=path.at(-1).x;
  if (right-last>Math.max(8*gap,(right-left)*(1-attacks.at(-1).start)*1.7)) {
    // Wide blank space at the end of a system is fine if only staff lines remain.
    for (const s of notation) for (let y=s.top;y<=s.bottom;y++) {
      const line=(y-s.top)/s.gap;
      if (Math.abs(line-Math.round(line))<.18) continue;
      for (let x=Math.round(last+gap*2);x<right-gap;x++) if (pixels[y*width+x]<140) return null;
    }
  }
  // Use one layout for the entire measure. Mixing a shifted narrow strip
  // with a wide unadjusted neighbor can send the guide backwards. Solve for
  // the range of insets where all heads fit their original timing intervals
  // (within half a staff space). The time projection is t + inset * (1-t).
  const tolerance=gap*.5/(right-left);
  let minInset=-Infinity, maxInset=Infinity;
  for (const [i,{x}] of path.entries()) {
    const center=(x-left)/(right-left);
    const start=attacks[i].start, end=attacks[i+1]?.start ?? 1;
    if (end<1) minInset=Math.max(minInset,(center-tolerance-end)/(1-end));
    maxInset=Math.min(maxInset,(center+tolerance-start)/(1-start));
  }
  return path.map(({x},i)=>{
    const lo=i ? (x+path[i-1].x)/2 : left, hi=i+1<path.length ? (x+path[i+1].x)/2 : right;
    const radius=Math.min(gap*.9,x-lo,hi-x);
    return {start:(x-radius-left)/(right-left),end:(x+radius-left)/(right-left),minInset,maxInset};
  });
}

export function adjustedBeatStrip(inset, match) {
  if (!match || (match.minInset!=null && inset>=match.minInset && inset<=match.maxInset)) return null;
  return {start:match.start,end:match.end};
}
