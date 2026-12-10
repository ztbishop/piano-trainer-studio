// Read printed geometry from an Audiveris sidecar. The open OSMD score owns time and pitch.
const value = (el, selector) => Number(el?.querySelector(selector)?.textContent ?? NaN);
export const timeKey = fraction => Math.round(fraction * 1e8);

export function resizeHighlightBox(previous, box) {
  if (!previous?.highlights || previous.page !== box.page ||
      previous.y >= box.y+box.h || box.y >= previous.y+previous.h) return box;
  const points = previous.highlights.points.map(p => {
    const move = x => (previous.x + previous.w*x - box.x) / box.w;
    const inside = x => x>=0 && x<=1;
    const x = move(p.x);
    const point = {t:p.t, x:p.x!==null && inside(x) ? x : null};
    if (p.candidates) point.candidates = p.candidates.map(move).filter(inside);
    return point;
  });
  return {...box, highlights:{...previous.highlights, points}};
}

function attacks(measure) {
  return (measure?.VerticalSourceStaffEntryContainers || []).flatMap(column => {
    const pitches = new Set(column.StaffEntries.flatMap(staff =>
      staff?.VoiceEntries?.flatMap(voice => voice.Notes.filter(isRenderableAttackNote).map(n => n.halfTone + 12)) || []));
    const t = column.Timestamp.RealValue;
    const key = timeKey(t / measure.Duration.RealValue);
    return pitches.size && key>=0 && key<1e8 ? [{t, key, pitches}] : [];
  });
}

export function attackLabels(measure) {
  const names = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
  return new Map(attacks(measure).map(n=>[n.key,[...n.pitches].sort((a,b)=>a-b)
    .map(p=>names[p%12]+(Math.floor(p/12)-1)).join(' ')]));
}

function printedColumns(bar, width, pageFraction, divisions) {
  let time = 0, last = 0;
  const notes = [];
  for (const el of bar.children) {
    if (el.tagName === 'attributes' && el.querySelector('divisions')) divisions = value(el,'divisions');
    const length = (value(el,'duration') || 0) / (4 * divisions);
    if (el.tagName === 'backup') time -= length;
    if (el.tagName === 'forward') time += length;
    if (el.tagName !== 'note' || el.querySelector('grace')) continue;
    if (!el.querySelector('chord')) { last = time; time += length; }
    if (!el.querySelector('pitch') || el.querySelector('tie[type="stop"], tied[type="stop"]') || !el.hasAttribute('default-x')) continue;
    const x = (Number(el.getAttribute('default-x')) + 6) / width;
    const step = el.querySelector('pitch > step')?.textContent;
    const midi = 12 * (1 + value(el,'pitch > octave')) + 'C D EF G A B'.indexOf(step) + (value(el,'pitch > alter') || 0);
    if (x >= 0 && x <= 1) notes.push({x, midi, t:last});
  }
  const groups = [];
  for (const n of notes.sort((a,b) => a.x-b.x)) {
    if (!groups.length || (n.x-groups.at(-1)[0].x)*pageFraction > 4/820) groups.push([]);
    groups.at(-1).push(n);
  }
  return {divisions, groups};
}

function match(notes, groups) {
  const xs = groups.map(g => (g[Math.floor((g.length-1)/2)].x + g[Math.floor(g.length/2)].x)/2);
  const indices = notes.map((n,i) => {
    if (notes.length === groups.length) return i;
    const scores = groups.map(g => new Set(g.filter(p => Math.abs(p.t-n.t)<1e-7 && n.pitches.has(p.midi)).map(p=>p.midi)).size);
    const best = Math.max(0,...scores), k = scores.indexOf(best);
    return best && scores.lastIndexOf(best) === k ? k : -1;
  });
  const points = notes.map((n,i) => {
    const k = indices[i];
    const ordered = k >= 0 && indices.every((v,j) => v < 0 || j === i || (j < i ? v < k : v > k));
    const point = {t:n.key, x:ordered ? xs[k] : null};
    if (!ordered) {
      // Keep printed columns sharing a pitch, even when OCR misread their rhythm.
      point.candidates = groups.map((group,j) => ({
        x:xs[j], overlap:new Set(group.filter(p => n.pitches.has(p.midi)).map(p => p.midi)).size
      })).filter(c => c.overlap).sort((a,b) => b.overlap-a.overlap ||
        Math.abs(a.x-n.key/1e8)-Math.abs(b.x-n.key/1e8)).map(c => c.x);
    }
    return point;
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

export function suggestedPositions(points, index) {
  const point = points[index];
  if (point?.x !== null) return [];
  const left = points.slice(0,index).findLast(p => p.x !== null)?.x ?? -1;
  const right = points.slice(index+1).find(p => p.x !== null)?.x ?? 2;
  return (point.candidates || []).filter(x => x > left && x < right);
}

export function importPositions(xml, {boxes, score, first, firstPage, pages, sourceFor}) {
  const doc = new DOMParser().parseFromString(xml,'application/xml');
  const parts = doc.querySelectorAll('score-partwise > part');
  if (parts.length !== 1 || !doc.querySelector('note[default-x]')) throw Error('Choose an Audiveris MXL for one piano part with printed note positions.');
  const bars = [...parts[0].children].filter(e=>e.tagName==='measure');
  if (bars.length === score.length) {
    first = 1;
    firstPage = boxes[1]?.page ?? 1;
  }
  if (first+bars.length-1 > score.length) throw Error('This export extends past the digital score. Check the starting measure and choose the matching movement.');
  const layout = doc.querySelector('defaults > page-layout');
  const pw = value(layout,'page-width')-value(layout,'left-margin')-value(layout,'right-margin');
  const ph = value(layout,'page-height')-value(layout,'top-margin')-value(layout,'bottom-margin');
  const rows = [];
  let page = firstPage, left, top, bottom, divisions = 1;
  for (const [i,bar] of bars.entries()) {
    const number = first+i, print = bar.querySelector('print');
    if (i && print?.getAttribute('new-page')==='yes') page++;
    if (print?.querySelector('system-layout')) {
      left = value(print,'system-margins > left-margin');
      const firstY = value(print,'top-system-distance');
      top = Number.isFinite(firstY) ? firstY : bottom + value(print,'system-distance');
      bottom = top + 80 + value(print,'staff-distance');
    }
    const width = Number(bar.getAttribute('width'));
    if (!(width>0)) throw Error('This export is missing a printed measure width.');
    let box = boxes[number];
    if (!box) {
      const aspect = pages[page-1];
      const y = Math.max(0,(top-16)/ph), end = Math.min(1,(bottom+17)/ph);
      box = {page,x:left/pw,y,w:width/pw,h:end-y};
      if (!(Math.abs(aspect/(pw/ph)-1)<0.035 && box.x>=0 && box.w>0 && box.x+box.w<=1.000001 && box.h>0)) {
        throw Error('Mark the measure boxes on this PDF first. Its page layout could not be aligned with this export.');
      }
    }
    left += width;
    const source = sourceFor(number);
    if (!source) throw Error('Check Map repeats and endings. Each imported printed measure needs one corresponding written measure.');
    const result = printedColumns(bar,width,box.w,divisions);
    divisions = result.divisions;
    const notes = attacks(score[source-1]);
    const points = match(notes,result.groups);
    const saved = box.highlights;
    if (saved?.source === source) {
      const previous = new Map(saved.points.map(p=>[p.t,p.x]));
      for (const p of points) if (previous.get(p.t)!=null) p.x=previous.get(p.t);
    }
    const needsReview = result.groups.length !== notes.length || notes.some((note,k) => {
      const group = result.groups[k];
      return group.some(p=>Math.abs(p.t-note.t)>1e-7 || !note.pitches.has(p.midi)) ||
        new Set(group.map(p=>p.midi)).size !== note.pitches.size;
    });
    if (points.length) rows.push({number,box,source,points,needsReview,enabled:saved?.enabled});
  }
  if (!rows.length) throw Error('There are no sounding notes in this selection.');
  return rows;
}
