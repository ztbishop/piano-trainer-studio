// PDF reader and box editor adapted from Guitar Trainer Studio 1e68d3, 2026-11-24.
// AGPL-3.0. See LICENSE and docs/COMPANION_PDF.md.
import {scoreVisits, visitIndex, mapVisitRange} from './pdf-visits.js';
import {editPageBoxes, replacePageBoxes, addScoreBoxes, planScoreBoxes} from './pdf-box-review.js';
import {barlineHandle} from './pdf-barline-controls.js';
import {mountPdfEditor} from './pdf-editor-layout.js';
import {readingPages} from './pdf-reading-pages.js';

export function measureBox(page, a, b) {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  const w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
  return w >= 0.005 && h >= 0.005 ? {page, x, y, w, h} : null;
}

const assets = new URL('../assets/vendor/pdfjs/', import.meta.url);

function initPdfCompanion() {
  const byId = id => document.getElementById('pdf-' + id);
  mountPdfEditor(byId('view'));
  const view = byId('view'), sheet = byId('sheet'), scroll = byId('scroll'), overlay = byId('boxes');
  const file = byId('file'), attach = byId('attach'), attachStatus = byId('attach-status');
  const pageSelect = byId('page'), measure = byId('measure'), mark = byId('map'), target = byId('target');
  const native = document.getElementById('canvas-wrapper');
  const toggle = byId('toggle');
  let pdf, documentTask, key, boxes = {}, page = 1, editing = false, visible = false, generation = 0;
  let drag, current, visits = [], mapping = [], currentVisit = 0, savedScroll = 0;
  let proposals=null, scanVersion=0, loopMeasures=null, loopKey;
  let scoreReview = null;
  let attachedFile, attachedHash, boundScoreId, editRevision = 0, needsRetry = false;
  const find=byId('find'), action=byId('action'), replace=byId('replace');
  const findPage = byId('find-page'), useScore = byId('use-score');
  const pagesRoot=byId('pages');
  let beatMark, beatMistake = false;
  const markedVisits = new Map();
  const wrongKeys = new Set();
  function updateBeatColor() {
    if (!beatMark) return;
    for (const midi of wrongKeys) {
      if (!AppState.pressedKeys.has(midi)) wrongKeys.delete(midi);
    }
    beatMark.classList.toggle('live-wrong', AppState.feedbackEnabled && wrongKeys.size > 0);
    beatMark.classList.toggle('live-correct', AppState.feedbackEnabled && AppState.heldCorrectNotes.size > 0);
  }
  function cancelBeat() {
    beatMark?.remove();
    beatMark = undefined;
  }
  function clearBeats(numbers) {
    cancelBeat();
    wrongKeys.clear();
    reader.clearBeatMarks(numbers);
    if (numbers) for (const number of numbers) markedVisits.delete(number);
    else markedVisits.clear();
  }
  function beginBeat(measure, timestamp, beats) {
    if (!pdf || editing) return;
    cancelBeat();
    const number = mapping[currentVisit];
    if (!boxes[number] || !measure) return;
    const start = (timestamp - measure.AbsoluteTimestamp.RealValue) / measure.Duration.RealValue;
    const end = Math.min(1, start + beats / 4 / measure.Duration.RealValue);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return;
    if (markedVisits.get(number) !== currentVisit) {
      reader.clearBeatMarks([number]);
      markedVisits.set(number, currentVisit);
    }
    beatMistake = false;
    beatMark = reader.addBeatMark(number, start, end);
    updateBeatColor();
  }
  function finishBeat(notes) {
    if (!beatMark) return;
    if (AppState.feedbackEnabled && notes.length) {
      const incorrect = beatMistake || notes.some(note => !note.hit);
      beatMark.className = 'pdf-beat-mark ' + (incorrect ? 'missed-event' : 'correct-event');
      beatMark = undefined;
    } else cancelBeat();
  }
  const reader=readingPages(scroll,pagesRoot,jumpToMeasure,number=>{
    if(number===page || !visible || view.hidden)return;
    if (scoreReview && !proposals) { page=number; pageSelect.value=String(number); return; }
    if(editing){
      if(!proposals && !drag && !find.disabled && !sheet.querySelector(':active'))goPage(number,false);
    } else {page=number;pageSelect.value=String(number);}
  },message);
  function message(text) {
    const status = byId('status');
    status.textContent = text;
    status.hidden = !text;
  }
  function updateAttachStatus(text) {
    attachStatus.textContent = text;
    attachStatus.hidden = !text;
  }
  function saveBoxes({forgetLocal = false} = {}) {
    editRevision++;
    if (key) {
      if (forgetLocal) appLocalStorage.removeItem(key);
      else appLocalStorage.setItem(key, JSON.stringify({boxes, mapping}));
    }
    if (boundScoreId && AppState.currentScoreLibraryId === boundScoreId) {
      const version = generation, revision = editRevision;
      ScoreLibrary.updatePdfMapping(boundScoreId, attachedHash, structuredClone(boxes), mapping.slice()).then(updated => {
        if (!updated) throw new Error('The saved attachment changed.');
      }).catch(error => {
        if (generation !== version || revision !== editRevision) return;
        needsRetry = true;
        message('Could not update the library PDF markings. Use Save to Library to retry. ' + error.message);
        window.ScoresUI?.updateScoresActionButtonsState();
      });
    }
  }
  function attachment() {
    if (!attachedFile) return null;
    return {file:attachedFile, revision:editRevision, pdf:{hash:attachedHash, fileName:attachedFile.name,
      pageCount:pdf.numPages, boxes:structuredClone(boxes), mapping:mapping.slice()}};
  }
  function bindSaved(id, snapshot) {
    if (snapshot?.file !== attachedFile || !attachedFile) return;
    boundScoreId = id; needsRetry = false;
    if (editRevision !== snapshot.revision) saveBoxes();
  }
  function boxElement(box, active, interactive=false) {
    const el = document.createElement(interactive?'button':'div');
    if(interactive) el.type='button';
    el.className = active ? 'pdf-box current' : 'pdf-box';
    for (const [style, field] of [['left','x'],['top','y'],['width','w'],['height','h']]) el.style[style] = (box[field] * 100) + '%';
    return el;
  }
  function paintBoxes(reveal = false) {
    if (!editing) {
      if (visible && !view.hidden) {
        renderPage();
        reader.update(current, loopMeasures, reveal && document.getElementById('check-autoscroll').checked);
      }
      return;
    }
    overlay.replaceChildren();
    if (scoreReview && !proposals) return;
    const selected = Number(measure.value);
    const first = scoreReview ? scoreReview.plan.firsts[page-1] : selected;
    const entries = proposals ? proposals.map((box,i)=>[first+i,box]) : Object.entries(boxes);
    let previous=null;
    for (const [i,[number, box]] of entries.entries()) {
      if (box?.page !== page) continue;
      const active = Number(number) === selected;
      const el = boxElement(box, active);
      const label=Number.isFinite(Number(number)) ? String(number) : '—';
      el.textContent = label;
      overlay.append(el);
      if((!proposals || action.value==='draw') && previous && (proposals || Number(number)===Number(previous.number)+1)) {
        const left=previous;
        const handle=barlineHandle(sheet,left.box,box,left.el,el,'Move barline before measure '+label,(a,b)=>{
          a.automatic = b.automatic = false;
          if(proposals) {proposals[i-1]=a;proposals[i]=b;}
          else {
            boxes[left.number] = a;
            boxes[number] = b;
            saveBoxes();
          }
          // Refresh the limits of the handles on either side of this pair.
          const refocus=document.activeElement===handle;
          if (scoreReview) describeReview(); else paintBoxes();
          if(refocus)overlay.querySelector('[data-boundary="'+i+'"]')?.focus({preventScroll:true});
        });
        if(handle){handle.dataset.boundary=i;overlay.append(handle);}
      }
      previous={number,box,el};
    }
    byId('remove').disabled = !boxes[measure.value];
  }
  function visitLabel(index) {
    const visit = visits[index];
    return (index + 1) + ' · score ' + visit.measure + (visit.pass > 1 ? ' · pass ' + visit.pass : '');
  }
  function inLoop(visit) {
    return !document.getElementById('check-looper').checked ||
      (visit.measure >= AppState.looper.min && visit.measure <= AppState.looper.max);
  }
  function describeRangeChoices(first, last) {
    for (let i = first; i <= last; i++) {
      const description = visitLabel(i) + (mapping[i] == null ? ' → unmapped' : ' → print ' + mapping[i]);
      byId('from').options[i].text = description;
      byId('through').options[i].text = description;
    }
  }
  function jumpToMeasure(number) {
    const choices = [];
    visits.forEach((visit, i) => { if (mapping[i] === number && inLoop(visit)) choices.push(i); });
    if (!choices.length) {
      const mapped = mapping.includes(number);
      if (!mapped) {
        // Offer a single-visit edit. The user still chooses whether to apply it.
        const written = visits.findIndex(v => v.measure === number);
        const choice = String((written < 0 ? currentVisit : written) + 1);
        byId('from').value = byId('through').value = choice;
        byId('first').value = number;
        byId('order').open = true;
      }
      message(mapped
        ? 'Printed measure ' + number + ' is outside the current loop (' + AppState.looper.min + '–' + AppState.looper.max + '). Adjust the loop range to seek here.'
        : 'Printed measure ' + number + ' has no score visit. Check the selected visit above and choose Map range to link it.');
      return;
    }
    const nearest = choices.reduce((best, i) =>
      Math.abs(i - currentVisit) < Math.abs(best - currentVisit) ? i : best);
    seekCompanionVisit(visits[nearest].step);
    message('');
    const picker = byId('visit');
    picker.replaceChildren(...choices.map(i => new Option(visitLabel(i), i)));
    picker.value = nearest;
    byId('position').hidden = choices.length < 2;
  }
  byId('visit').onchange = event => {
    hideToolbarPanels(true);
    const visit = visits[Number(event.target.value)];
    if (visit && inLoop(visit)) seekCompanionVisit(visit.step);
  };
  function updateRange(unmap) {
    try {
      const first = Number(byId('from').value), last = Number(byId('through').value);
      const printed = unmap ? null : byId('first').valueAsNumber;
      mapping = mapVisitRange(mapping, first, last, printed, measure.length);
      describeRangeChoices(first - 1, last - 1);
      saveBoxes();
      loopKey = undefined;
      sync();
      message('Score visits ' + first + '–' + last + (unmap ? ' are unmapped.' :
        ' now follow printed measures ' + printed + '–' + (printed + last - first) + '.'));
    } catch (error) { message(error.message); }
  }
  byId('apply-range').onclick = () => updateRange(false);
  byId('unmap').onclick = () => updateRange(true);
  byId('from').onchange = () => {
    byId('through').value = byId('from').value;
    byId('first').value = mapping[Number(byId('from').value) - 1] || 1;
  };
  function reviewControls() {
    const reviewing = !!(scoreReview || proposals);
    const overview = !!scoreReview && !proposals;
    byId('review').hidden=!reviewing;
    find.hidden=findPage.hidden=byId('remove').hidden=reviewing;
    useScore.hidden=!scoreReview;
    byId('correct-page').hidden=!overview;
    byId('use').hidden=overview;
    byId('use').textContent = scoreReview ? 'Review whole score' : 'Use page boxes';
    measure.closest('label').hidden=action.closest('label').hidden=overview;
    mark.hidden=byId('order').hidden=!!scoreReview;
    sheet.hidden=!editing || overview;
    pagesRoot.classList.toggle('score-preview',overview);
    byId('number-label').textContent=proposals?'First measure':'Measure';
  }
  function endReview() {
    if (scoreReview) {
      reader.preview([],boxElement);
      if (editing) {
        reader.placeEditor(page,sheet);
        selectPageMeasure(page);
      }
    }
    scanVersion++; proposals=null; scoreReview=null; find.disabled=findPage.disabled=false;replace.checked=false;
    reviewControls();
  }
  function describeReview() {
    reviewControls();
    const instructions={draw:'Drag a blue divider to adjust two neighboring boxes. Drag in blank space to add a box or inside a box to redraw it.',
      split:'Click the missing barline inside a box.',join:'Click the first of two boxes on the same line.',remove:'Click the extra box.'};
    if (scoreReview) {
      const {pages, protectedBoxes, starts} = scoreReview;
      const plan = planScoreBoxes(pages, protectedBoxes, starts, osmd.Sheet.SourceMeasures.length);
      scoreReview.plan = plan;
      useScore.disabled = !!plan.error;
      byId('use').disabled = false;
      if (proposals) {
        measure.value = String(plan.firsts[page-1]);
        message('Page ' + page + ' of ' + pdf.numPages + '. ' + (plan.error || instructions[action.value]));
      } else {
        reader.preview(plan.preview,boxElement);
        const count = plan.preview.reduce((sum, entries) => sum + entries.size, 0);
        message(count + ' measure boxes across ' + pdf.numPages + ' pages. ' +
          (plan.error || 'Scroll through the score, then choose Use score boxes.'));
      }
    } else {
      const result = addScoreBoxes(boxes, Number(measure.value), proposals, measure.length);
      byId('use').disabled = !proposals.length || !!result.error;
      message(proposals.length+' boxes on this page. '+(result.error ? result.error+' ' : '')+instructions[action.value]);
    }
    paintBoxes();
  }
  byId('correct-page').onclick = () => {
    proposals = scoreReview.pages[page-1];
    reader.placeEditor(page,sheet);
    action.value = 'draw';
    describeReview();
    action.focus({preventScroll:true});
  };
  useScore.onclick = () => {
    if (!scoreReview || scoreReview.plan.error) return;
    boxes = scoreReview.plan.boxes;
    saveBoxes();
    finishMarking();
  };
  async function scan(wholeScore) {
    const version=++scanVersion;
    find.disabled=findPage.disabled=true;message('Finding measure boxes…');
    try {
      const {detectPdfPage, detectPdfScore} = await import('./pdf-measure-detection.js');
      if(version!==scanVersion)return;
      if (wholeScore) {
        const pages = await detectPdfScore(pdf, () => version === scanVersion,
          n => message('Finding boxes on page ' + n + ' of ' + pdf.numPages + '…'));
        if (!pages || version !== scanVersion) return;
        if (!pages.some(boxes => boxes.length)) {
          message('No measure boxes found. Choose a page and draw its measures.');
          return;
        }
        // Older saved maps have no origin flag. Preserve them like hand marks.
        const protectedBoxes = Object.fromEntries(Object.entries(boxes).filter(([,box]) => box.automatic !== true));
        goPage(1);
        scoreReview = {pages, protectedBoxes, starts:[]};
        byId('replace-label').hidden = true;
        describeReview();
        return;
      }
      const pdfPage=await pdf.getPage(page);
      if(version!==scanVersion)return;
      const result=await detectPdfPage(pdfPage,page);
      if(version!==scanVersion)return;
      const mapped=Object.keys(boxes).filter(n=>boxes[n].page===page);
      byId('replace-label').hidden=!mapped.length;
      if(mapped.length) measure.value=String(Math.min(...mapped.map(Number)));
      proposals=result;action.value='draw';describeReview();
    } catch(error) {if(version===scanVersion)message('Could not detect boxes. You can draw them on this page. '+error.message);}
    finally {if(version===scanVersion)find.disabled=findPage.disabled=false;}
  }
  find.onclick = () => scan(true);
  findPage.onclick = () => scan(false);
  byId('cancel').onclick=()=>{endReview();message('Unaccepted suggestions discarded.');paintBoxes();};
  action.onchange=replace.onchange=describeReview;
  byId('use').onclick=()=>{
    if(!proposals || byId('use').disabled)return;
    if (scoreReview) {
      proposals=null;
      describeReview();
      byId('correct-page').focus({preventScroll:true});
      return;
    }
    const count=proposals.length, first=measure.selectedIndex;
    const replacing=replace.checked;
    let added=0;
    const numbers=proposals.map((_,i)=>measure.options[first+i].value);
    if(replacing) {
      const next=replacePageBoxes(boxes,page,numbers,proposals);
      if(!next)return;
      boxes=next;
    } else proposals.forEach((box,i)=>{
      if(!boxes[numbers[i]]) {boxes[numbers[i]]=box;added++;}
    });
    endReview();
    measure.selectedIndex=Math.min(measure.options.length-1,first+count);
    const summary=replacing?count+' boxes replaced on page '+page+'. ':added+' new boxes saved on page '+page+'. '+(added<count?'Existing mappings were kept. ':'');
    message(summary+'Select another page or choose Done marking.');
    saveBoxes();paintBoxes();sync();
  };
  function cancelDrag() {
    drag = null;
    overlay.querySelector('.drawing')?.remove();
  }
  function renderPage() {
    if (pdf && !view.hidden && scroll.clientWidth)
      reader.resize(Math.max(1, Math.round(scroll.clientWidth * AppState.zoom)));
  }
  function selectPageMeasure(number) {
    const mapped = Object.entries(boxes);
    const here = mapped.filter(([,box]) => box.page === number).map(([n]) => Number(n));
    const before = mapped.filter(([,box]) => box.page < number).map(([n]) => Number(n));
    const first = here.length ? Math.min(...here) : Math.max(0, ...before) + 1;
    if (first <= measure.length) measure.value = String(first);
  }
  function goPage(number, scrollToPage=true) {
    if (scoreReview) {
      cancelDrag();
      page = number;
      pageSelect.value = String(page);
      if (proposals) {
        proposals = scoreReview.pages[page-1];
        reader.placeEditor(page,sheet);
        describeReview();
      }
      if (scrollToPage) reader.jump(page);
      return;
    }
    if(page!==number) {
      endReview();cancelDrag();message('');
      byId('position').hidden=true;
      if(editing) selectPageMeasure(number);
    }
    page = number;
    pageSelect.value = String(page);
    if(editing) {reader.placeEditor(page,sheet);paintBoxes();}
    if(scrollToPage)reader.jump(page);
  }
  function setEditing(value) {
    clearBeats();
    editing = value;
    endReview();byId('position').hidden=true;
    cancelDrag();
    byId('tools').hidden = !editing;
    view.classList.toggle('editing', editing);
    byId('order').open = false;
    byId(editing ? 'editor-page' : 'menu-page').append(byId('page-label'));
    byId('edit').hidden = !editing;
    sheet.hidden=!editing;
    pagesRoot.classList.toggle('marking',editing);
    if(editing) {
      reader.placeEditor(page,sheet);
    } else {
      overlay.replaceChildren();
      reader.populate(boxes,boxElement,String);
    }
    sheet.classList.toggle('mapping', editing);
    message(editing ? 'Drag a box around both staves for the selected measure, or choose Find boxes in score.' : '');
    paintBoxes();
  }
  const musicArea = document.getElementById('music-area');
  function finishMarking() {
    setEditing(false);
    sync();
    scroll.focus({preventScroll:true});
  }
  function sync() {
    view.hidden = !visible;
    native.inert = visible;
    musicArea.classList.toggle('reading-pdf', visible);
    toggle.hidden = !pdf;
    const label = visible ? 'Show notation' : 'Show PDF';
    if (toggle.textContent !== label) toggle.textContent = label;
    byId('forget').hidden = !pdf;
    byId('reading-controls').hidden = !visible || editing;
    if (!pdf || !visits.length) return;
    const number = mapping[currentVisit];
    const rangeKey = document.getElementById('check-looper').checked ?
      AppState.looper.min + '-' + AppState.looper.max : '';
    const changed = loopKey !== rangeKey;
    if (changed) {
      loopKey = rangeKey;
      loopMeasures = rangeKey ? new Set(mapping.filter((n,i) => n != null && inLoop(visits[i]))) : null;
    }
    target.textContent = 'Visit ' + visitLabel(currentVisit) +
      (number == null ? ' · Unmapped' : ' · Printed ' + number + (boxes[number] ? '' : ' (no box)'));
    if (visible && (current !== number || changed)) {
      current = number;
      byId('position').hidden = true;
      paintBoxes(!editing);
    }
    renderPage();
  }
  function position(iterator, reveal = false) {
    if (!pdf || !iterator || !visits.length) return false;
    const next = iterator.EndReached ? visits.length - 1 : visitIndex(visits, iterator.CurrentEnrolledTimestamp.RealValue);
    if (next !== currentVisit) { currentVisit = next; sync(); }
    if (reveal && visible && !editing) {
      const number = mapping[next];
      if (boxes[number]) {
        message('');
        reader.update(number, loopMeasures, true);
      } else {
        message(number == null ? 'Score measure ' + visits[next].measure + ' is unmapped. Choose its printed measure in Map repeats and endings.'
          : 'Printed measure ' + number + ' has no box. Choose Mark measures to draw it.');
      }
    }
    return visible;
  }
  function reset() {
    generation++;
    attachedFile = attachedHash = boundScoreId = null; needsRetry = false;
    reader.clear();
    documentTask?.destroy(); documentTask = null;
    pdf = null; key = null; boxes = {}; visits = []; mapping = []; visible = false;
    current = undefined; loopKey = undefined; currentVisit = 0;
    file.value = ''; attach.disabled = true;
    setEditing(false); updateAttachStatus(''); sync();
  }
  async function open(selected, libraryPdf = null, libraryId = null) {
    if (!osmd.Sheet || attach.disabled) return;
    const score = osmd.Sheet, version = ++generation;
    if (pdf) { endReview(); paintBoxes(); }
    let task;
    try {
      updateAttachStatus('Opening PDF…');
      const [lib, bytes] = await Promise.all([import('../assets/vendor/pdfjs/build/pdf.min.mjs'), selected.arrayBuffer()]);
      if (version !== generation) return;
      const hash = libraryPdf?.hash || LibraryPDF.hash(bytes);
      // PDF.js transfers its input buffer. Keep the exact opened contents for a later library save.
      const libraryFile = libraryPdf ? selected : new File([bytes], selected.name, {type:'application/pdf'});
      const traversal = scoreVisits(score, osmd.cursor.Iterator.SkipInvisibleNotes);
      if (!traversal.length) throw new Error('The digital score contains no measures.');
      lib.GlobalWorkerOptions.workerSrc = new URL('build/pdf.worker.min.mjs', assets).href;
      task = lib.getDocument({data:new Uint8Array(bytes), wasmUrl:new URL('wasm/', assets).href, cMapUrl:new URL('cmaps/', assets).href,
        cMapPacked:true, standardFontDataUrl:new URL('standard_fonts/', assets).href, iccUrl:new URL('iccs/', assets).href, isEvalSupported:false});
      const loaded = await task.promise;
      const identity = HandAssignment.scoreIdentity();
      const storageKey = identity && 'pt_companionPDF_v1_' + identity + '_' + loaded.fingerprints[0];
      let saved;
      if (libraryPdf) saved = libraryPdf;
      else if (boundScoreId && attachedHash === hash && AppState.currentScoreLibraryId === boundScoreId) {
        saved = {boxes, mapping};
        if (selected.name === attachedFile.name && !needsRetry) libraryId = boundScoreId;
      } else {
        try { saved = storageKey && JSON.parse(appLocalStorage.getItem(storageKey)); } catch { /* Open for manual marking. */ }
      }
      if (!LibraryPDF.validBoxes(saved?.boxes, loaded.numPages)) saved = null;
      const pages = [];
      for (let i = 1; i <= loaded.numPages; i++) {
        if (version !== generation) return;
        pages.push(await loaded.getPage(i));
      }
      if (version !== generation || score !== osmd.Sheet) return;
      pausePlaybackFromToolbar();
      reader.load(pages);
      const oldTask = documentTask;
      documentTask = task; task = null; oldTask?.destroy();
      pdf = loaded; key = storageKey; boxes = saved?.boxes || {};
      attachedFile = libraryFile; attachedHash = hash; boundScoreId = libraryId; needsRetry = false;
      visits = traversal;
      const limit = Math.max(score.SourceMeasures.length, ...Object.keys(boxes).map(Number));
      mapping = Array.isArray(saved?.mapping) && saved.mapping.length === visits.length &&
        saved.mapping.every(n => n === null || Number.isInteger(n) && n > 0 && n <= limit)
        ? saved.mapping : visits.map(v => v.measure);
      page = 1; current = undefined; loopKey = undefined;
      pageSelect.replaceChildren(); measure.replaceChildren();
      for (let i = 1; i <= pdf.numPages; i++) pageSelect.add(new Option(i,i));
      for (let i = 1; i <= limit; i++) measure.add(new Option(i,i));
      for (const id of ['from','through']) {
        byId(id).replaceChildren(...visits.map((_,i) => new Option(visitLabel(i),i+1)));
      }
      describeRangeChoices(0, visits.length - 1);
      if (!visible) savedScroll = musicArea.scrollTop;
      musicArea.scrollTop = 0;
      visible = true; updateAttachStatus(''); hideToolbarPanels();
      setEditing(!Object.keys(boxes).length);
      currentVisit = visitIndex(visits, osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue);
      sync();
      window.ScoresUI?.updateScoresActionButtonsState();
    } catch (error) {
      if (version === generation) updateAttachStatus('Could not open this PDF. ' + error.message);
    } finally { if (task) await task.destroy(); }
  }
  async function restoreLibrary(id, saved) {
    const version = generation;
    try {
      const asset = await ScoreLibrary.getPdf(saved.hash);
      if (version !== generation || AppState.currentScoreLibraryId !== id) return;
      if (!asset) throw new Error('PDF data is missing.');
      await open(new File([asset.bytes], saved.fileName, {type:'application/pdf'}), saved, id);
    } catch (error) {
      if (generation === version) updateAttachStatus('Could not restore the library PDF. ' + error.message);
    }
  }
  function point(event) {
    const rect = sheet.getBoundingClientRect();
    const clamp = n => Math.max(0, Math.min(1, n));
    return {x:clamp((event.clientX - rect.left) / rect.width), y:clamp((event.clientY - rect.top) / rect.height)};
  }
  function startBox(event) {
    if (!editing || (find.disabled && !proposals) || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    const start=point(event);
    const hit=proposals?.findIndex(b=>start.x>=b.x && start.x<=b.x+b.w && start.y>=b.y && start.y<=b.y+b.h) ?? -1;
    drag = {id:event.pointerId, start, hit};
    sheet.setPointerCapture(event.pointerId);
  }
  sheet.onpointerdown=startBox;
  pagesRoot.addEventListener('pointerdown',event=>{
    if(!editing || scoreReview || sheet.contains(event.target) || event.button!==0 || !event.isPrimary)return;
    const number=Number(event.target.closest('[data-page]')?.dataset.page);
    if(!number || number===page || proposals || drag || find.disabled)return;
    goPage(number,false);
    startBox(event);
  });
  sheet.onpointermove = event => {
    if (drag?.id !== event.pointerId || (proposals && action.value!=='draw')) return;
    overlay.querySelector('.drawing')?.remove();
    const box = measureBox(page, drag.start, point(event));
    if (box) { const el = boxElement(box, true); el.classList.add('drawing'); overlay.append(el); }
  };
  sheet.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const end=point(event), box = measureBox(page, drag.start, end);
    const hit=drag.hit;
    cancelDrag();
    if(proposals) {
      proposals=editPageBoxes(proposals,hit,action.value,end.x,box);
      if(scoreReview) scoreReview.pages[page-1]=proposals;
      describeReview();return;
    }
    if (!box) return;
    boxes[measure.value] = box;
    saveBoxes();
    measure.selectedIndex = Math.min(measure.selectedIndex + 1, measure.options.length - 1);
    paintBoxes(); sync();
  };
  sheet.onlostpointercapture = sheet.onpointercancel = cancelDrag;
  measure.onchange = () => { if(proposals){
    if(scoreReview) scoreReview.starts[page-1]=Number(measure.value);
    describeReview();return;
  }
    const selected=measure.value;
    if (boxes[selected]) goPage(boxes[selected].page);
    measure.value=selected;paintBoxes();
  };
  pageSelect.onchange = () => {
    if (!editing) hideToolbarPanels(true);
    goPage(Number(pageSelect.value));
  };
  byId('remove').onclick = () => { delete boxes[measure.value]; saveBoxes(); paintBoxes(); sync(); };
  byId('forget').onclick = () => {
    if (!attachedFile) return;
    const libraryNote = boundScoreId && boundScoreId === AppState.currentScoreLibraryId
      ? ' This also resets the markings on this library entry.' : '';
    if (!window.confirm('Forget all measure boxes and custom repeat mappings for “' +
        AppState.currentScoreTitle + '” with “' + attachedFile.name + '”?' + libraryNote +
        ' The PDF will stay attached.')) return;
    hideToolbarPanels(true);
    pausePlaybackFromToolbar();
    boxes = {};
    mapping = visits.map(visit => visit.measure);
    saveBoxes({forgetLocal:true});
    describeRangeChoices(0, visits.length - 1);
    byId('from').value = byId('through').value = byId('first').value = '1';
    measure.length = osmd.Sheet.SourceMeasures.length;
    measure.value = '1';
    reader.populate(boxes, boxElement, String);
    loopKey = undefined;
    if (!visible) savedScroll = musicArea.scrollTop;
    visible = true;
    musicArea.scrollTop = 0;
    goPage(1, false);
    setEditing(true);
    sync();
    scroll.scrollTo(0, 0);
    mark.focus({preventScroll:true});
  };
  byId('start-marking').onclick = () => {
    const viewedPage = page;
    hideToolbarPanels(true);
    pausePlaybackFromToolbar();
    if (page !== viewedPage) goPage(viewedPage);
    selectPageMeasure(page);
    setEditing(true); sync();
    mark.focus({preventScroll:true});
  };
  mark.onclick = finishMarking;
  byId('start-order').onclick = () => {
    hideToolbarPanels(true);
    byId('order').open = true;
    byId('from').focus({preventScroll:true});
  };
  toggle.onclick = () => {
    hideToolbarPanels(true);
    if (visible) {
      visible = false;
      sync();
      musicArea.scrollTop = savedScroll;
      // The iterator can already point to the next event while this beat is being graded.
      scrollNotationToCursor();
    } else {
      savedScroll = musicArea.scrollTop;
      musicArea.scrollTop = 0;
      current = undefined;
      visible = true;
      sync();
    }
  };
  attach.onclick = () => file.click();
  file.onchange = () => { const selected = file.files[0]; file.value = ''; if (selected) open(selected); };
  new ResizeObserver(renderPage).observe(scroll);
  return {position, reset, attachment, bindSaved, restoreLibrary, beginBeat, finishBeat, cancelBeat,
    wrongBeat: midi => {
      if (!beatMark || !AppState.feedbackEnabled) return;
      beatMistake = true;
      wrongKeys.add(midi);
    },
    updateBeatColor,
    feedbackChanged: () => {
      if (!AppState.feedbackEnabled) {
        reader.clearBeatMarks();
        wrongKeys.clear();
        beatMistake = false;
      }
      updateBeatColor();
    },
    resetBeats: (loopOnly = false) => clearBeats(loopOnly ? loopMeasures : undefined),
    needsLibrarySave: id => !!attachedFile && (id !== boundScoreId || needsRetry),
    loopChanged: sync, resize: renderPage, scoreReady: () => { attach.disabled = false; }};
}


window.CompanionPDF = initPdfCompanion();
if (AppState.currentScoreData) window.CompanionPDF.scoreReady();
