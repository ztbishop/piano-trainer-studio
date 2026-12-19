// Lesson Bridge supplies printed geometry only. The open score owns attacks and repeats.
import {attackReferenceNotes, resizeHighlightBox} from './pdf-audiveris.js';

function fields(value, allowed) {
  return value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).every(key => allowed.includes(key));
}

function writtenOrder(mapping, visits) {
  return Array.isArray(mapping) && mapping.length === visits.length &&
    visits.every((visit,i) => mapping[i] === visit.measure);
}

function validMap(map, measures, visits, pageCount) {
  const {boxes, mapping} = map;
  if (map.measureCount !== measures.length || map.pageCount !== pageCount ||
      !boxes || Object.getPrototypeOf(boxes) !== Object.prototype || Object.keys(boxes).length !== measures.length ||
      (mapping !== undefined && !writtenOrder(mapping, visits))) return false;

  for (const [i,measure] of measures.entries()) {
    const box = boxes[i+1];
    if (!fields(box, ['page','x','y','w','h','highlights']) ||
        box.x + box.w > 1 || box.y + box.h > 1) return false;
    const guide = box.highlights;
    if (guide === undefined) continue;
    if (!fields(guide, ['source','points','enabled']) || guide.source !== i+1 ||
        (guide.enabled !== undefined && guide.enabled !== true) || !Array.isArray(guide.points)) return false;
    const attacks = attackReferenceNotes(measure);
    if (guide.points.length !== attacks.size || Object.keys(guide.points).length !== attacks.size) return false;
    let index = 0;
    for (const t of attacks.keys()) {
      const point = guide.points[index++];
      if (!fields(point, ['t','x']) || point.t !== t) return false;
    }
  }
  return LibraryPDF.validBoxes(boxes, pageCount);
}

// A restored backup may have no local marking cache. Never borrow markings
// from a separate edition or bind the incoming lesson to a library entry.
async function libraryMarkers(source, hash) {
  try {
    const key = ScoreLibrary.sourceKey(source);
    const rows = (await ScoreLibrary.getScoreCatalog()).filter(row => !row.copyId && row.sourceKey === key);
    if (rows.length !== 1) return;
    const saved = await ScoreLibrary.matchCatalogEntry(source, rows);
    if (saved?.pdf?.hash === hash) return saved.pdf;
  } catch { /* A library is optional for direct sends. */ }
}

export async function lessonPositions(map, measures, visits, pageCount, source, hash, cached) {
  try {
    if (!validMap(map, measures, visits, pageCount)) return cached;
    const saved = cached && (!cached.hash || cached.hash === hash) ? cached : await libraryMarkers(source, hash);
    if (saved?.mapping && !writtenOrder(saved.mapping, visits)) return saved;

    const boxes = {...map.boxes};
    for (const [number,box] of Object.entries(boxes)) {
      const previous = saved?.boxes?.[number];
      // A reviewed guide owns its gaps too. Keep manual rectangles and
      // translate new positions into their frame without moving the print.
      if (saved?.noteAnchors?.[number]) {
        if (previous) boxes[number] = previous;
        else delete boxes[number];
      } else if (previous?.highlights) boxes[number] = previous;
      else if (previous && !previous.automatic) boxes[number] = resizeHighlightBox(box, previous);
    }
    return {...saved, boxes, mapping:visits.map(visit => visit.measure)};
  } catch {
    // Never partially install malformed metadata or block ordinary PDF setup.
    return cached;
  }
}
