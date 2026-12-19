// Adapted from Guitar Trainer Studio 1e68d3 (AGPL-3.0), 2026-11-24.
// Page geometry and hit targets stay mounted. Only nearby pages need raster images.
import {beatInset, readBeatGlyphs, rasterBeatRows, rasterInset, printedRestCenters} from './pdf-beat-anchors.js';
import {rasterStaves, readPdfRaster} from './pdf-measure-detection.js';
import {printedBeats} from './pdf-written-beats.js';
import {printedTiePositions} from './pdf-xml-beats.js';
import {noteheadWidth} from './pdf-beat-placement.js';
import {timeKey} from './pdf-audiveris.js';

// Treat symbols as exact only when both neighbors and the whole group
// agree. Empty bars use elapsed score time instead of a centered whole rest.
export function restPosition({headWidth,rests=[]},{before,after,index,count},start,end,anchor,keys=[]) {
  const margin = Math.min(.1,headWidth/2);
  if (before == null && after == null) {
    const place = t => margin+(1-2*margin)*t;
    return {x:place(start),to:place(end),estimated:true};
  }
  const prev = anchor(before), next = anchor(after);
  let left = prev ?? 0, right = next ?? 1;
  let from = prev == null ? 0 : before/timeKey(1), to = next == null ? 1 : after/timeKey(1);
  if ((before == null || prev != null) && (after == null || next != null)) {
    const candidates = rests.filter(x=>x>left+margin/2 && x<right-margin/2);
    if (candidates.length===count) return {x:candidates[index],estimated:false};
  } else {
    // Missing ties and gaps in saved points still have to respect the
    // surrounding visible notes. Never use a wider gap for an exact match.
    for (const key of keys) {
      const t = key/timeKey(1), x = anchor(key);
      if (x == null) continue;
      if (prev == null && t<start && t>=from) { from=t; left=x; }
      if (next == null && key>=timeKey(end) && t<=to) { to=t; right=x; }
    }
  }
  if (!(left<right && from<to)) return {x:(start+end)/2,estimated:true};
  const ratio = ((start+end)/2-from)/(to-from);
  const pad = Math.min(margin,(right-left)/4);
  const x = Math.max(left+pad, Math.min(right-pad,left+(right-left)*ratio));
  return {x,estimated:true};
}

export function readingPages(scroll, root, onJump, onPage, onError, printedMeasure, anchorsReady, cursorMode, sourceFor, xmlBar) {
  let pages = [], width = 0, observer, active, range, scrollFrame = 0;
  const targets = new Map();
  const noteTargets = new Map();
  const evidence = new WeakMap(), marks = new WeakMap();
  function setBeatInset(el, box, p, spots = null, ties = [], headWidth = noteheadWidth(box)) {
    const inset = beatInset(box, p.beatGlyphs || []);
    evidence.set(el, {box, inset, afterRest:beatInset(box,p.beatGlyphs || [],true), rows:p.rows,spots,ties,headWidth,
      rests:printedRestCenters(box,p.beatGlyphs || [],headWidth)});
    if (inset) el.style.setProperty('--pdf-beat-inset', 100 * inset + '%');
    for (const mark of el.querySelectorAll('.pdf-beat-mark')) layoutMark(mark);
    for (const line of el.querySelectorAll('.pdf-rest-cursor')) layoutRest(line);
  }
  function prepareBeatAnchors(p) {
    if (p.beatScan || !p.beatBoxes.size || root.classList.contains('marking')) return;
    const boxes = p.beatBoxes;
    const current = () => p.node.isConnected && p.beatBoxes === boxes && !root.classList.contains('marking');
    p.beatScan = readBeatGlyphs(p.pdf, p.base).then(async glyphs => {
      if (!current()) return;
      p.beatGlyphs = glyphs;
      for (const [el, box] of boxes) setBeatInset(el, box, p);
      if (p.base.rotation || !sourceFor && glyphs !== null) return;
      // Reuse the image-only entrance scan. Discard pixels after matching.
      const raster = await readPdfRaster(p.pdf,(pixels,width,height) =>
        ({pixels,width,height,staves:rasterStaves(pixels,width,height)}));
      if (!current()) return;
      if (glyphs === null) p.rows = rasterBeatRows(raster.pixels,raster.width,raster.height,raster.staves);
      let start = performance.now();
      for (const [el, box] of boxes) {
        if (performance.now()-start > 5) {
          await new Promise(resolve=>setTimeout(resolve,0));
          if (!current()) return;
          start = performance.now();
        }
        const source = sourceFor?.(Number(el.dataset.measure));
        const bar = xmlBar?.(source);
        const spots = printedBeats(raster, box, source, glyphs, bar);
        setBeatInset(el, box, p, spots, printedTiePositions(box,glyphs,bar,raster),noteheadWidth(box,raster,bar));
      }
    }).catch(() => { /* The ordinary estimate remains available. */ })
      .finally(() => { if (current()) anchorsReady(); });
  }
  function release(p) {
    p.task?.cancel();
    p.task = null;
    if (p.canvas) {
      p.canvas.remove();
      p.canvas.width = p.canvas.height = 0;
      p.canvas = null;
    }
  }
  function clear() {
    observer?.disconnect();
    cancelAnimationFrame(scrollFrame);
    pages.forEach(release);
    pages = [];
    targets.clear();
    noteTargets.clear();
    width = 0;
    root.replaceChildren();
  }
  function draw(p) {
    release(p);
    if (!width || !p.near || root.hidden) return;
    prepareBeatAnchors(p);
    const canvas = document.createElement('canvas');
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8000000 / (width ** 2 * p.base.height / p.base.width)));
    const viewport = p.pdf.getViewport({scale:width * scale / p.base.width});
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    p.node.prepend(canvas);
    p.canvas = canvas;
    const task = p.pdf.render({canvas, viewport});
    p.task = task;
    task.promise.catch(error => { if (p.task === task) onError('Could not draw PDF page '+p.number+'. '+error.message); });
  }
  function load(docPages) {
    clear();
    pages = docPages.map((pdf, i) => {
      const node = document.createElement('section'), layer = document.createElement('div');
      const base = pdf.getViewport({scale:1}), number = i + 1;
      node.className = 'pdf-reading-page';
      node.dataset.page = number;
      node.setAttribute('aria-label', 'Page '+number);
      node.style.aspectRatio = base.width+' / '+base.height;
      layer.className = 'pdf-boxes';
      node.append(layer);
      root.append(node);
      return {node, layer, pdf, number, base, beatBoxes: new Map()};
    });
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const p = pages[Number(entry.target.dataset.page)-1];
        if (p?.node !== entry.target) continue;
        p.near = entry.isIntersecting;
        draw(p);
      }
    }, {root:scroll, rootMargin:'100% 0px'});
    pages.forEach(p => observer.observe(p.node));
  }
  function resize(w) {
    if (width === w) return false;
    width = w;
    root.style.width = w+'px';
    pages.filter(p => p.near).forEach(draw);
    return true;
  }
  function populate(boxes, makeBox, noteAnchors = {}) {
    pages.forEach(p => {
      p.layer.replaceChildren();
      p.beatBoxes = new Map();
      p.beatScan = null;
    });
    targets.clear();
    noteTargets.clear();
    active = range = undefined;
    function jumpButton(box,number) {
      const el = makeBox(box, false, true);
      el.dataset.measure = number;
      el.setAttribute('aria-label', 'Go to measure '+printedMeasure(number));
      el.onclick = () => onJump(number);
      return el;
    }
    for (const [key, box] of Object.entries(boxes)) {
      const number = Number(key), p = pages[box?.page-1];
      if (!p) continue;
      const el = jumpButton(box,number);
      p.layer.append(el);
      p.beatBoxes.set(el, box);
      setBeatInset(el, box, p);
      if (p.near) prepareBeatAnchors(p);
      targets.set(number, el);
    }
    for (const [key, box] of Object.entries(noteAnchors)) {
      const number = Number(key), el = targets.has(number) ? makeBox(box,false) : jumpButton(box,number);
      el.classList.add('pdf-note-frame');
      el.dataset.measure = key;
      evidence.set(el,{headWidth:noteheadWidth(box)});
      pages[box.page-1].layer.append(el);
      noteTargets.set(number, el);
      if (!targets.has(number)) {
        el.classList.add('pdf-notes-only');
        targets.set(number, el);
      }
    }
  }
  function revealHorizontal(rect, frame) {
    const visible = scroll.clientWidth;
    // A target wider than the pane aligns at its start (including paused seeks).
    if (rect.left < frame.left || rect.right > frame.left + visible) {
      scroll.scrollLeft += rect.left - frame.left - Math.min(8, Math.max(0, visible - rect.width));
    }
  }
  function followBeat(mark) {
    if (width > scroll.clientWidth && mark.getClientRects().length && mark.parentElement.offsetWidth > scroll.clientWidth) {
      revealHorizontal(mark.getBoundingClientRect(), scroll.getBoundingClientRect());
    }
  }
  function revealMeasure(number, space, align = false, preferMeasure = false) {
    const noteFrame = !preferMeasure && root.classList.contains('hide-measure-boxes') && cursorMode(number)==='saved' && noteTargets.get(number);
    const el = noteFrame || targets.get(number);
    if (!el) return;
    const frame = scroll.getBoundingClientRect(), rect = el.getBoundingClientRect();
    const page = el.closest('[data-page]');
    const fraction = {compact:.06, standard:.15, extra:.24}[space] ?? .15;
    const headroom = Math.max(0, Math.min(width * fraction, rect.top - page.getBoundingClientRect().top,
      scroll.clientHeight - rect.height));
    if (align || rect.top < frame.top + headroom || rect.bottom > frame.top + scroll.clientHeight) {
      scroll.scrollTop += rect.top - frame.top - headroom;
    }
    const beat = rect.width > scroll.clientWidth && el.querySelector('.active-event');
    revealHorizontal(beat && beat.getClientRects().length ? beat.getBoundingClientRect() : rect, frame);
    onPage(Number(page.dataset.page));
  }
  function preview(entries, makeBox) {
    targets.clear();
    noteTargets.clear();
    pages.forEach((p,i) => {
      p.beatBoxes.clear();
      p.layer.replaceChildren(...Array.from(entries[i] || [], ([number,box]) => {
        const el = makeBox(box);
        const label = document.createElement('span');
        label.textContent = printedMeasure(number);
        el.append(label);
        return el;
      }));
    });
  }
  function update(number, loop, reveal, space) {
    targets.get(active)?.classList.remove('current');
    targets.get(number)?.classList.add('current');
    if (range !== loop) {
      for (const [n, el] of targets) el.classList.toggle('outside-loop', !!loop && !loop.has(n));
    }
    active = number; range = loop;
    if (reveal) revealMeasure(number, space);
  }
  scroll.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      if (root.hidden || !scroll.clientHeight) return;
      const top = scroll.getBoundingClientRect().top + Math.min(80, scroll.clientHeight/3);
      const first = pages.find(p => p.node.getBoundingClientRect().bottom > top);
      if (first) onPage(first.number);
    });
  }, {passive:true});
  function jump(number) {
    const p = pages[number-1];
    if (p) scroll.scrollTop += p.node.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
  }
  function placeEditor(number, sheet) {
    pages[number-1]?.node.append(sheet);
  }
  function clearBeatMarks(numbers) {
    for (const number of numbers ?? targets.keys()) {
      for (const target of [targets.get(number), noteTargets.get(number)])
        target?.querySelectorAll('.pdf-beat-mark:not(.active-event)').forEach(mark => mark.remove());
    }
  }
  // Printed coordinates use the full box. Absolute percentages alone shrink
  // toward its center when the current measure gains a border.
  function placePrintedMark(mark, left, span) {
    mark.style.left = 'calc('+100*left+'% + var(--pdf-box-border, 0px) * '+(2*left-1)+')';
    mark.style.width = 'calc('+100*span+'% + var(--pdf-box-border, 0px) * '+(2*span)+')';
  }
  function layoutMark(mark) {
    const dataForMark = marks.get(mark);
    const {number,start,end,opening,spot,tie} = dataForMark;
    const mode = cursorMode(number);
    const box = targets.get(number);
    if (!box) return;
    const data = evidence.get(box);
    const match = data?.spots?.get(timeKey(start));
    // The horizontal location is independent of the vertical cursor checkbox.
    // A saved gap still suppresses the vertical cursor for that attack.
    let position;
    if (tie) {
      const head = data?.ties?.find(point=>Math.abs(point.start-start)<.001);
      position = head ? {target:box,x:head.x} : tie.held;
    } else if (spot) {
      position = {target:noteTargets.get(number) || box,...spot};
    } else if (match) {
      position = {target:box,x:(match.start+match.end)/2,limit:match.end-match.start};
    }
    dataForMark.position = position;
    const target = position?.target || box;
    if (mark.parentElement !== target) target.append(mark);
    delete mark.dataset.printedPosition;
    mark.toggleAttribute('data-estimated', !position);
    if (position) {
      if (mode && (tie || spot || mode==='automatic')) mark.dataset.printedPosition = tie ? 'tie' : mode;
      const width = Math.min(evidence.get(target).headWidth, .8*(position.limit ?? 1));
      return placePrintedMark(mark,position.x-width/2,width);
    }
    // Timing gives an approximate onset, never a saved position or vertical cursor.
    let inset = 0;
    if (data?.box && !opening?.priorPrintedNote) {
      inset = data.rows ? rasterInset(data.box, data.rows, opening)
        : (opening?.fraction > 0 ? data.afterRest : data.inset);
    }
    // With a printed anchor, only the time remaining after the first attack
    // maps to the space between that notehead and the barline.
    const origin = inset ? opening?.fraction || 0 : 0;
    const scale = (1-inset)/(1-origin);
    const onset = inset+(start-origin)*scale;
    const width = Math.min(data.headWidth, .8*(end-start)*scale);
    placePrintedMark(mark,Math.max(0,Math.min(1-width,onset-width/2)),width);
  }
  // Reuse the previous position only, never its feedback or event history.
  function tieCursor(number, start, end, previous) {
    return addBeatMark(number,start,end,null,null,{held:marks.get(previous)?.position});
  }
  // Reuse the original location, never a new notehead in a different part.
  // A finished grade already supplies its horizontal mark.
  function sustainCursor(previous) {
    const {number,start,end,opening,spot,tie} = marks.get(previous);
    const mark = addBeatMark(number,start,end,opening,spot,tie);
    if (previous.isConnected) mark?.classList.add('pdf-over-result');
    return mark;
  }
  function addBeatMark(number, start, end, opening, spot, tie) {
    const target = targets.get(number);
    if (!target) return;
    const mark = document.createElement('span');
    mark.className = 'pdf-beat-mark active-event';
    if (tie) mark.classList.add('pdf-tie-cursor');
    mark.setAttribute('aria-hidden', 'true');
    target.append(mark);
    marks.set(mark,{number,start,end,opening,spot,tie});
    layoutMark(mark);
    return mark;
  }
  function layoutRest(line) {
    const {number,start,end,span,guide} = marks.get(line);
    const data = evidence.get(line.parentElement);
    const anchor = t => {
      if (t == null) return;
      if (guide) return guide.points.find(point=>point.t===t)?.x;
      const strip = data.spots?.get(t);
      if (strip && !strip.estimated) return (strip.start+strip.end)/2;
      return data.ties?.find(point=>timeKey(point.start)===t)?.x;
    };
    const keys = guide ? guide.points.map(p=>p.t) : data.spots?.keys();
    const position = restPosition(data,span,start,end,anchor,keys);
    line.classList.toggle('vertical',!!cursorMode(number));
    line.classList.toggle('approximate',position.estimated);
    line.style.width = data.headWidth*100+'%';
    // A later scan or visibility change must not restart a moving line.
    if (!line.getAnimations().length) line.style.left = position.x*100+'%';
    return position;
  }
  function restCursor(number,start,end,span,guide,remainingMs) {
    const target = targets.get(number);
    if (!target) return;
    const line = document.createElement('span');
    line.className = 'pdf-rest-cursor active-event';
    line.setAttribute('aria-hidden','true');
    target.append(line);
    marks.set(line,{number,start,end,span,guide});
    const {x,to} = layoutRest(line);
    if (to != null && remainingMs > 0) {
      line.animate([{left:x*100+'%'},{left:to*100+'%'}],{duration:remainingMs,fill:'forwards'});
    }
    return line;
  }
  function refreshNotePositions() {
    root.querySelectorAll('.pdf-rest-cursor').forEach(layoutRest);
    root.querySelectorAll('.pdf-beat-mark').forEach(layoutMark);
  }
  return {clear, load, resize, populate, preview, update, revealMeasure, followBeat, jump, placeEditor, addBeatMark, tieCursor, sustainCursor, restCursor, clearBeatMarks, refreshNotePositions};
}
