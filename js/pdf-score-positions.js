import {readBeatGlyphs} from './pdf-beat-anchors.js';
import {xmlBeatStrips} from './pdf-xml-beats.js';
import {restoreReviewedPositions} from './pdf-audiveris.js';

// Only the active player's written attacks define cursor stops. Printed
// MusicXML spacing can supply x coordinates, never add or remove a stop.
export async function scorePositions({pdf,boxes,beats,describe,check}) {
  const rows=[], pages=new Map();
  let kept=0, placed=0, estimates=0, skipped=0;
  for (const [id,box] of Object.entries(boxes)) {
    const number=Number(id), info=describe(number,box);
    const {source,keys,saved,signature,referenceNotes}=info ?? {};
    if (!source || (saved && (saved.source!==source || saved.points.length!==keys.length ||
        saved.points.some((p,i)=>p.t!==keys[i])))) {
      skipped++;
      continue;
    }
    if (!keys.length) continue;
    const bar=beats?.[source-1];
    let strips;
    if (bar && (!saved || saved.points.some(p=>p.x===null))) {
      if (!pages.has(box.page)) {
        let glyphs;
        try {
          const page=await pdf.getPage(box.page);
          glyphs=await readBeatGlyphs(page,page.getViewport({scale:1}));
        } catch { /* A page without usable text can still be marked by hand. */ }
        check();
        pages.set(box.page,glyphs);
      }
      strips=xmlBeatStrips(box,pages.get(box.page),keys.map(t=>({start:t/1e8})),bar);
    }
    const points=keys.map((t,i)=>{
      const strip=strips?.[i], candidates=saved?.points[i].candidates;
      return {t,x:strip ? (strip.start+strip.end)/2 : null,...(candidates && {candidates:[...candidates]})};
    });
    if (saved) {
      // A match that crosses a reviewed neighbor must remain a gap.
      restoreReviewedPositions(points,saved.points);
      kept+=saved.points.filter(p=>p.x!==null).length;
    }
    // Keep confidence labels on the draft only. Saving uses the existing
    // point format, just like a click or an accepted Audiveris position.
    const estimated=new Set();
    for (const [i,point] of points.entries()) {
      if (point.x===null) continue;
      if (strips?.[i].estimated && saved?.points[i].x==null) estimated.add(point.t);
      placed++;
    }
    estimates+=estimated.size;
    rows.push({number,box,source,signature,referenceNotes,points,estimated,needsReview:!!saved?.needsReview,enabled:saved?.enabled});
  }
  if (!rows.length) throw Error('No notes to mark in these boxes. Check the measure numbers and repeat mapping.');
  const added=placed-kept;
  const summary=[
    added ? 'MusicXML suggested '+added+' '+(added===1?'position':'positions')+
      (estimates?' ('+estimates+' estimated)':'')+'.' :
      kept ? 'No new matches.' : 'Place notes manually.',
    kept ? 'Kept '+kept+' saved.' : '',
    skipped ? 'Skipped '+skipped+' incompatible '+(skipped===1?'box.':'boxes.') : ''
  ].filter(Boolean).join(' ');
  return {rows,summary};
}

// One optional action in cursor setup. Closing or reopening the dialog
// invalidates any outstanding PDF text read, including for the same score.
export function offerScorePositions(setup,{boxes,beats,prepare,review}) {
  const button=setup.querySelector('#pdf-from-score'), status=setup.querySelector('#pdf-cursor-status');
  const available=Object.keys(boxes).length>0, automatic=beats?.some(Boolean);
  const actions=setup.querySelectorAll('button:not(#pdf-close-setup, #pdf-cursor-close)');
  const busy=value=>{ for (const action of actions) action.inert=value; };
  busy(false);
  status.hidden=true;
  button.disabled=!available;
  button.textContent=automatic ? 'Place notes from score…' : 'Place notes manually…';
  setup.querySelector('#pdf-cursor-help').textContent=!available
    ? 'Mark measures first to place the vertical note cursor, or let Audiveris find measures and notes together.'
    : automatic
      ? 'Match MusicXML notes to this PDF, then review or click to fill gaps. Saved marks stay in place.'
      : 'Click notes or chords in marked measures to place the vertical cursor. You can save a few at a time.';
  button.onclick=async function start() {
    const active=()=>setup.open && button.onclick===start;
    busy(true);
    status.textContent='Preparing note positions…';
    status.hidden=false;
    try {
      const {describe,pdf,valid}=prepare();
      const check=()=>{
        if (!active() || !valid()) throw Error('The score or markings changed. Reopen cursor setup.');
      };
      const result=await scorePositions({pdf,boxes,beats,describe,check});
      check();
      review(result);
    } catch (error) {
      if (active()) status.textContent=error.message;
    } finally {
      if (button.onclick===start) busy(false);
    }
  };
}
