import {pdfTabTunings,systemChords} from './pdf-tab-digits.js';

// Some exporters keep the G clef on both staves. Require explicit TAB
// metadata and a stable staff count, independent of instrument names.
export function hasTabBelow(part) {
  if (part?.querySelector('staves')?.textContent.trim()!=='2' ||
      [...part.querySelectorAll('staves')].some(el=>Number(el.textContent)!==2)) return false;
  const details=part.querySelector('staff-details[number="2"]');
  return part.querySelector('clef[number="2"] > sign')?.textContent.trim()==='TAB' ||
    (Number(details?.querySelector('staff-lines')?.textContent)===6 && !!details.querySelector('staff-tuning'));
}

// A second instrument with independent attacks must stay separate.
export function sameTabPitches({notes}) {
  const upper=new Set(), lower=new Set();
  for (const n of notes) {
    if ((n.staff!==0 && n.staff!==1) || !Number.isFinite(n.sounding)) return false;
    (n.staff===0 ? upper : lower).add(n.sounding);
  }
  return upper.size>0 && upper.size===lower.size && [...upper].every(p=>lower.has(p));
}

// Some PDFs thicken TAB digits by drawing them twice a fraction of a
// string space apart. Only collapse a repeated pattern on the same row.
// readBeatGlyphs supplies the items in increasing horizontal order.
function singlePrintItems(items,gap) {
  const last=new Map(), copies=new Set();
  for (const item of items) {
    const prev=last.get(item.y);
    if (prev && item.x>prev.x && item.x-prev.x<.1*gap &&
        Math.abs(item.span-prev.span)<1e-6 && item.height===prev.height &&
        item.tokens.length===1 && prev.tokens.length===1 && item.tokens[0]===prev.tokens[0]) {
      copies.add(item);
      last.delete(item.y);
    } else last.set(item.y,item);
  }
  return copies.size>=2 ? items.filter(item=>!copies.has(item)) : items;
}

// Only read fret text in a paired notation/TAB system. The text layer is
// page-relative, while the digit reader also needs pixels between the lines.
function fretColumns(page,box,glyphs) {
  const {width,height,staves,pixels}=page;
  const left=box.x*width, right=(box.x+box.w)*width;
  const rows=staves.filter(s=>s.top>=box.y*height-1 && s.bottom<=(box.y+box.h)*height+1 &&
    s.left<=left+2*s.gap && s.right>=right-2*s.gap);
  if (rows.length!==2 || rows[0].lines!==5 || rows[1].lines!==6) return;
  const staff=rows[1];
  const items=[];
  for (const g of glyphs) {
    if (!g.tokens || g.y*height<staff.top-staff.gap || g.y*height>staff.bottom+staff.gap) continue;
    items.push({tokens:g.tokens,x:g.x*width,y:g.y*height,span:g.span*width,height:g.height*width});
  }
  const groups=systemChords(staff,singlePrintItems(items,staff.gap),pixels,width).filter(g=>g.x>left && g.x<right);
  if (groups.some(g=>!g.notes)) return;
  return {groups,gap:rows[0].gap};
}

// Fret numbers may differ between editions. Require a complete, ordered
// match of the sounding chords under ONE tuning for the whole measure.
// No retuning, new attacks, or guesses about missing / repeated digits.
export function fillTabGaps(page,box,glyphs,bar,attacks,strips) {
  if (!bar?.tab || !page || !glyphs?.length || !attacks?.length || attacks.at(-1).start>=1 ||
      bar.points.length!==attacks.length || strips?.every(s=>s && !s.estimated)) return strips;
  const row=fretColumns(page,box,glyphs);
  if (!row || row.groups.length!==attacks.length) return strips;
  const {groups,gap}=row;
  const chords=bar.points.map(p=>new Set(p.notes.filter(n=>n.staff===0).map(n=>n.sounding)));
  // A short phrase needs more support than a single matching fret.
  if (new Set(chords.flatMap(chord=>[...chord])).size<3) return strips;
  if (!Object.values(pdfTabTunings).some(tuning=>groups.every(({notes},i)=>{
    const played=new Set(notes.map(n=>tuning[n.string-1]+n.fret));
    return played.size===chords[i].size && [...played].every(p=>chords[i].has(p));
  }))) return strips;

  const left=box.x*page.width, width=box.w*page.width;
  for (const [i,attack] of attacks.entries()) {
    const point=bar.points[i], pitches=attack.pitches;
    // A trailing hidden rest can extend the MusicXML bar. Compare elapsed
    // quarter notes against the player's clock, keeping its original keys.
    const start=attack.span>0 ? point.start*bar.duration/attack.span : point.start;
    if (!(Math.abs(start-attack.start)<.001) ||
        (pitches?.size && !point.notes.some(n=>pitches.has(n.midi) || pitches.has(n.sounding)))) return strips;
    const anchor=strips?.[i];
    if (anchor && !anchor.estimated && Math.abs(left+width*(anchor.start+anchor.end)/2-groups[i].x)>gap)
      return strips;
    if (i && groups[i].x-groups[i-1].x<gap) return strips;
  }
  return groups.map(({x},i)=>{
    if (strips?.[i] && !strips[i].estimated) return strips[i];
    const radius=Math.min(.63*gap,x-left,left+width-x);
    return {start:(x-left-radius)/width,end:(x-left+radius)/width};
  });
}
