// Align one written measure to Audiveris columns. Pitch sets use sounding
// MIDI numbers, so clef, staff, spelling and chord order need not agree.
function evidence(note, group) {
  const pitches = new Set(group.map(p=>p.midi));
  const shared = [...pitches].filter(p=>note.pitches.has(p)).length;
  const timed = group.some(p=>note.pitches.has(p.midi) && Math.abs(p.t-note.t)<1e-7);
  // Scale the onset bonus by chord agreement. A single correctly timed
  // voice must not displace a whole run after a rhythm error.
  const similarity = 2*shared/(pitches.size+note.pitches.size);
  const score = (timed ? 11 : 8)*similarity + (shared>=2 ? 2 : 0);
  return {score,shared,similarity,timed};
}

function align(pairs, count) {
  const size = pairs.length;
  const table = () => Array.from({length:size+1},()=>new Float64Array(count+1));
  const prefix = table(), suffix = table();
  // Weighted longest common subsequence. Either side may have omissions,
  // including an omission and a spurious column in the same measure.
  for (let i=0;i<size;i++) for (let j=0;j<count;j++) {
    prefix[i+1][j+1] = Math.max(prefix[i][j+1],prefix[i+1][j],prefix[i][j]+pairs[i][j].score);
  }
  for (let i=size-1;i>=0;i--) for (let j=count-1;j>=0;j--) {
    suffix[i][j] = Math.max(suffix[i+1][j],suffix[i][j+1],suffix[i+1][j+1]+pairs[i][j].score);
  }
  // Require every alignment within two points of the best to agree on the
  // column. That includes alignments which skip this attack entirely.
  const cutoff = prefix[size][count]-2;
  return pairs.map((row,i)=>{
    let choice = -1;
    for (let j=0;j<=count;j++) {
      if (prefix[i][j]+suffix[i+1][j]>=cutoff) return -1;
      if (j<count && prefix[i][j]+row[j].score+suffix[i+1][j+1]>=cutoff) {
        if (choice>=0) return -1;
        choice = j;
      }
    }
    return choice;
  });
}

export function match(notes, groups) {
  // Bound the comparison tables for malformed or extremely dense measures.
  if (!notes.length || !groups.length || Math.max(notes.length,groups.length)>256)
    return notes.map(n=>({t:n.key,x:null}));
  const xs = groups.map(g => (g[Math.floor((g.length-1)/2)].x + g[Math.floor(g.length/2)].x)/2);
  const pairs = notes.map(n=>groups.map(group=>evidence(n,group)));
  const indices = align(pairs,groups.length);
  const points = notes.map((n,i)=>{
    const j = indices[i], pair = pairs[i][j];
    // Recover rhythm errors only alongside an aligned neighbor or between
    // two close anchors. A weakly overlapping voice stays a suggestion.
    const left = indices[i-1]>=0 ? indices[i-1] : indices[i-2];
    const right = indices[i+1]>=0 ? indices[i+1] : indices[i+2];
    const supported = (j>0 && indices[i-1]===j-1) || indices[i+1]===j+1 ||
      (left>=0 && right>j && right-left<=4);
    if (pair && pair.similarity>=0.5 &&
        (pair.timed || (supported && (pair.similarity===1 || pair.shared>=2)))) {
      return {t:n.key,x:xs[j]};
    }
    const candidates = pairs[i].map((p,k)=>({x:xs[k],overlap:p.shared}))
      .filter(c=>c.overlap).sort((a,b)=>b.overlap-a.overlap ||
        Math.abs(a.x-n.key/1e8)-Math.abs(b.x-n.key/1e8)).map(c=>c.x);
    return {t:n.key,x:null,candidates};
  });
  // OCR can place a column correctly while misreading every pitch. Offer nearby
  // printed columns for visual review, within half the local note spacing.
  for (const [i,p] of points.entries()) {
    if (p.x !== null) continue;
    const before = points.slice(0,i).findLast(n => n.x !== null) || {t:0,x:0};
    const after = points.slice(i+1).find(n => n.x !== null) || {t:1e8,x:1};
    const scale = (after.x-before.x)/(after.t-before.t);
    const estimate = before.x+(p.t-before.t)*scale;
    const leftStep = p.t-(points[i-1]?.t ?? 0);
    const rightStep = (points[i+1]?.t ?? 1e8)-p.t;
    const nearby = xs.filter(x => x > before.x && x < after.x &&
      x >= estimate-leftStep*scale/2 && x <= estimate+rightStep*scale/2);
    nearby.sort((a,b) => Math.abs(a-estimate)-Math.abs(b-estimate));
    p.candidates = [...new Set([...p.candidates,...nearby])];
  }
  return points;
}
