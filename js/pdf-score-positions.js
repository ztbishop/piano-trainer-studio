import {fillScanGaps} from './pdf-omr-layout.js';
import {readBeatGlyphs} from './pdf-beat-anchors.js';
import {locateBeatStrips,noteheadWidth} from './pdf-beat-placement.js';
import {xmlBeatStrips} from './pdf-xml-beats.js';
import {restoreReviewedPositions,timeKey} from './pdf-audiveris.js';
import {printedBeats} from './pdf-written-beats.js';
import {detectPdfPage, readPdfRaster, rasterStaves} from './pdf-measure-detection.js';

export function scorePrint(pdf,layout,check) {
  if (!layout?.beats) return;
  return {layout,read:printReader(pdf,layout.beats,check),async detect(number) {
    if (number>pdf.numPages) return [];
    const boxes=await detectPdfPage(await pdf.getPage(number),number);
    check();
    return boxes;
  }};
}

// Keep only one page of grayscale pixels. A missing text layer can still
// have readable noteheads, and a failed render must leave review available.
function pageReader(pdf,check) {
  let number, glyphs, raster;
  return async pageNumber=>{
    if (number!==pageNumber) {
      number=pageNumber;
      glyphs=raster=undefined;
      const page=await pdf.getPage(number).catch(()=>null);
      if (page) {
        try {glyphs=await readBeatGlyphs(page,page.getViewport({scale:1}));} catch {}
        check();
        if (page.render) raster=await readPdfRaster(page,(pixels,width,height)=>({
          pixels,width,height,staves:rasterStaves(pixels,width,height)
        })).catch(()=>null);
      }
      check();
    }
    return {glyphs,raster};
  };
}

function printReader(pdf,beats,check,matchPrinted) {
  const readPage=pageReader(pdf,check);
  return async (box,source,attacks)=>{
    const bar=beats?.[source-1];
    if (!bar && !matchPrinted) return null;
    const {glyphs,raster}=await readPage(box.page);
    // The reader can identify printed heads from the rendered score and page
    // even for imported MIDI or Guitar Pro with no MusicXML print coordinates.
    if (matchPrinted && raster) {
      const matches=matchPrinted(raster,box,source,glyphs,bar);
      if (matches) return attacks.map(a=>matches.get(timeKey(a.start)));
    }
    return bar ? xmlBeatStrips(box,glyphs,attacks,bar,raster) : null;
  };
}

// Only for the original scan that created this practice score. Its measure
// widths use the printable area. Keep that scale local to the PDF draft.
export function scanGapReader(pdf,layout,check) {
  if (!layout?.beats) return;
  const readPage=pageReader(pdf,check);
  return async (box,source,notes,points,pageWidth)=>{
    const bar=layout.beats[source-1];
    if (!bar?.points?.length || !(bar.width>0 && pageWidth>0) || points.length>64 ||
        !points.some(p=>p.x===null) || bar.points.some(p=>!p.notes?.length || p.notes.length>24)) return;
    const {glyphs,raster}=await readPage(box.page);
    const attacks=notes.map(n=>({start:n.key/1e8,pitches:n.pitches}));
    const printed=xmlBeatStrips(box,glyphs,attacks,{...bar,pageWidth},raster);
    const columns=attacks.map(({start,pitches})=>{
      const column=bar.points.find(p=>Math.abs(p.start-start)<.001);
      const matches=column?.notes.filter(n=>pitches.has(n.midi) || pitches.has(n.sounding));
      return {start,notes:matches?.map(n=>({staff:n.staff,step:n.pitch-n.bottom}))};
    });
    const staffCount=1+Math.max(0,...bar.points.flatMap(p=>p.notes.map(n=>n.staff)));
    const matched=raster && locateBeatStrips(raster,box,columns,staffCount);
    fillScanGaps(points,printed,matched,noteheadWidth(box,raster,bar));
  };
}

// Only the active player's written attacks define cursor stops. The page
// can supply x coordinates, never add or remove an attack.
export async function scorePositions({pdf,boxes,beats,describe,check,automatic=true,matchPrinted}) {
  const rows=[], read=automatic && printReader(pdf,beats,check,matchPrinted);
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
    const strips=!read || saved?.points.every(p=>p.x!==null) ? null : await read(box,source,keys.map((t,i)=>({
      start:t/1e8,span:info.span,pitches:info.pitches?.[i] ?? new Set(referenceNotes?.get(t)?.map(n=>n.midi))
    })));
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
      if (strips?.[i]?.estimated && saved?.points[i].x==null) estimated.add(point.t);
      placed++;
    }
    estimates+=estimated.size;
    rows.push({number,box,source,signature,referenceNotes,points,estimated,needsReview:!!saved?.needsReview,enabled:saved?.enabled});
  }
  if (!rows.length) throw Error('No notes to mark in these boxes. Check the measure numbers and repeat corrections.');
  const added=placed-kept;
  const summary=[
    !automatic ? 'Manual placement.' :
      added ? 'Found '+added+' '+(added===1?'position':'positions')+
        (estimates?' ('+estimates+' estimated)':'')+'. Review before saving.' :
        kept ? 'No new matches.' : 'No matches found. You can place positions by hand.',
    kept ? 'Kept '+kept+' saved.' : '',
    skipped ? 'Skipped '+skipped+' incompatible '+(skipped===1?'box.':'boxes.') : ''
  ].filter(Boolean).join(' ');
  return {rows,summary};
}

// Both actions open a private draft. Manual placement skips image analysis.
// Closing or reopening the dialog invalidates any outstanding PDF read.
export function offerScorePositions(setup,{boxes,beats,prepare,review}) {
  const find=setup.querySelector('#pdf-from-score'), manual=setup.querySelector('#pdf-place-manually');
  const status=setup.querySelector('#pdf-cursor-status');
  const available=Object.keys(boxes).length>0;
  const actions=setup.querySelectorAll('button:not(#pdf-close-setup, #pdf-cursor-close)');
  const busy=value=>{ for (const action of actions) action.inert=value; };
  busy(false);
  status.hidden=true;
  find.disabled=manual.disabled=!available;
  setup.querySelector('#pdf-scan-tools').open=!available;
  setup.querySelector('#pdf-cursor-help').textContent=!available
    ? 'Mark measures first, or import an Audiveris MXL to find measures and notes together.'
    : 'Find notes in marked measures using the open score and printed page. Review the matches and click any missing notes. Saved positions stay in place until you save.';
  const start=async event=>{
    const automatic=event.currentTarget===find;
    const active=()=>setup.open && find.onclick===start;
    busy(true);
    status.textContent=automatic ? 'Finding notes in the marked measures…' : 'Preparing note positions…';
    status.hidden=false;
    try {
      const {describe,pdf,valid}=prepare();
      const check=()=>{
        if (!active() || !valid()) throw Error('The score or markings changed. Reopen note positions.');
      };
      const result=await scorePositions({pdf,boxes,beats,describe,check,automatic,matchPrinted:printedBeats});
      check();
      review(result);
    } catch (error) {
      if (active()) status.textContent=error.message;
    } finally {
      if (find.onclick===start) busy(false);
    }
  };
  find.onclick=manual.onclick=start;
}
