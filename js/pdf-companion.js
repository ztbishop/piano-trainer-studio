// PDF reader and box editor adapted from Guitar Trainer Studio 1e68d3, 2026-11-24.
// AGPL-3.0. See LICENSE and docs/COMPANION_PDF.md.
import {sourceMeasureLabels, scoreVisits, visitIndex} from './pdf-visits.js';
import {initRepeatControls} from './pdf-repeat-controls.js';
import {lessonPositions} from './pdf-lesson-positions.js';
import {editPageBoxes, replacePageBoxes, addScoreBoxes, planScoreBoxes} from './pdf-box-review.js';
import {parseScanLayout, findScanHint, markScanIssue, revealScanIssue} from './pdf-scan-hints.js';
import {prepareScanReview, scanReviewControls} from './pdf-scan-review.js';
import {boxHandles} from './pdf-barline-controls.js';
import {mountPdfEditor} from './pdf-editor-layout.js';
import {readingPages} from './pdf-reading-pages.js';
import {chooseRepairRow,planRowRepair,planBoxClick,savedRows} from './pdf-row-repair.js';
import {attackReferenceNotes, importPositions, resizeHighlightBox, timeKey} from './pdf-audiveris.js';
import {highlightReview} from './pdf-highlight-review.js';
import {offerScorePositions, scorePrint, scanGapReader} from './pdf-score-positions.js';
import {followScore} from './pdf-generated-scan.js';
import {desktopAnalysis, desktopSetup} from './pdf-desktop-analysis.js';
import {recentPdfBooks} from './pdf-recent-books.js';
import {measureOpening} from './pdf-beat-anchors.js';
import {printedColumn, printedSources, restSpan} from './pdf-written-beats.js';
import {initPdfViewLayout} from './pdf-view-layout.js';
import {isScoreImage, prepareScoreImages} from './score-images.js';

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
  const pageSelect = byId('page'), measure = byId('measure'), mark = byId('map');
  const scrollSpace = byId('scroll-space'), autoScroll = document.getElementById('check-autoscroll');
  let pdf, documentTask, key, boxes = {}, page = 1, editing = false, mode = 'pdf', generation = 0;
  // When a box is cleared, its note positions still need their original printed coordinate frame.
  let noteAnchors = {}, showMeasureBoxes = true, showBeatGuide = true, showAutomaticNotes = false;
  const showBoxes = byId('show-boxes'), showBeats = byId('show-beats'), showNotes = byId('show-notes');
  const noteGuide = number => (noteAnchors[number] || boxes[number])?.highlights;
  const reviewBoxes = () => ({...boxes,...noteAnchors});
  const usesWrittenOrder = () => mapping.every((printed,i) => printed === visits[i].measure);
  const savedGuides = () => Object.values(reviewBoxes()).filter(box=>box.highlights);
  function cursorMode(number) {
    const guide = noteGuide(number);
    // A saved measure owns its gaps too. Never fill them during practice.
    if (guide) return guide.enabled === false ? null : 'saved';
    return showAutomaticNotes ? 'automatic' : null;
  }
  let drag, current, visits = [], mapping = [], currentVisit = 0, displayTime;
  const firstVisitByMeasure = new Map();
  let temporaryPdf = false;
  const display = initPdfViewLayout(value => {
    temporaryPdf = false;
    mode = value;
    current = undefined;
    sync();
  }, () => {
    if (scoreRenderWidthChanged()) resizePracticeNotation(displayTime, {widthOnly:true});
    scrollNotationToCursor(undefined, true);
  });
  let labels = [], scanLayout;
  const printedMeasure = position => labels[position - 1] ?? String(position);
  let proposals=null, scanVersion=0, loopMeasures=null, loopKey;
  let scoreReview = null;
  let attachedFile, attachedHash, boundScoreId, editRevision = 0, needsRetry = false;
  let pendingMapping;
  let scanSource, scanXml;
  const find=byId('find'), action=byId('action'), replace=byId('replace');
  const findPage = byId('find-page'), useScore = byId('use-score');
  const showIssue = byId('show-issue');
  let repairRow=null;
  const heightScope=byId('height-scope');
  heightScope.onchange=()=>paintBoxes();
  const tool=byId('tool'),progress=byId('progress');
  function showProgress(stored) {
    const count=Object.keys(boxes).length;
    progress.textContent=(stored?'Saved in this browser':'In memory')+' · '+count+(count===1?' box':' boxes');
  }
  function applyRowPlan(plan) {
    for (const n of plan.affected) {
      const anchor=noteAnchors[n] ?? boxes[n];
      if (anchor?.highlights) noteAnchors[n]={...anchor,highlights:{...anchor.highlights,needsReview:true}};
    }
    boxes=plan.boxes;
  }
  tool.onchange=()=>{
    cancelDrag();
    message(tool.value==='split'?'Click a barline in any drawn box. Each split is saved.':
      tool.value==='join'?'Click the box to the left of the divider to remove it.':
      'Draw one box per measure or draw whole rows and choose Split at click.');
    paintBoxes();
  };
  function editDivider(start,end) {
    // Ignore drags and scrolling. Only a deliberate tap changes the numbering.
    if(Math.hypot((end.x-start.x)*sheet.clientWidth,(end.y-start.y)*sheet.clientHeight)>7)return;
    const plan=planBoxClick(boxes,page,start,tool.value,measure.length,n=>measure.options[n-1]?.text ?? String(n));
    if(plan.error){message(plan.error);return;}
    applyRowPlan(plan);
    let next=plan.first;
    while(next<measure.length && boxes[next])next++;
    measure.value=String(next);
    message(plan.summary);
    saveBoxes();paintBoxes();sync();
  }
  const repairButton=byId('repair-row');
  repairButton.onclick=()=>{
    if (find.disabled || !editing || proposals) return;
    const version=generation, selectedPage=page, saved=boxes;
    const label=n=>measure.options[n-1]?.text ?? String(n);
    chooseRepairRow(savedRows(boxes,page),page,label,row=>{
      if (version!==generation || page!==selectedPage || !editing || boxes!==saved || proposals) return;
      repairRow=row;
      proposals=row.map(entry=>entry.box);
      measure.value=String(row[0].number);
      action.value='split';
      byId('replace-label').hidden=true;
      describeReview();
      action.focus({preventScroll:true});
    });
  };
  function repairPlan() {
    return planRowRepair(boxes,repairRow,proposals,Number(measure.value),measure.length,
      n=>measure.options[n-1]?.text ?? String(n));
  }
  const findArea = byId('find-area'), selectAreas = byId('select-areas');
  const scanAreas = byId('scan-areas'), undoArea = byId('undo-area');
  let selection = null;
  const dialog = byId('highlight-review'), picker = byId('position-file');
  const reviewPositions = highlightReview(dialog);
  const analysisDialog = byId('analysis');
  const setup = byId('cursor-setup');
  document.body.append(analysisDialog,dialog,setup);
  const analysis = desktopAnalysis(analysisDialog);
  const scorePdfPicker = byId('score-file');
  const books = recentPdfBooks();
  function offerFiles() {
    analysis.offerFiles(() => scorePdfPicker.click(), () => arrangePages([]), files => arrangePages(files),
      books, file => {
        books.remember(file);
        arrangePages([file],offerFiles);
      });
  }
  byId('open').onclick = offerFiles;
  async function arrangePages(files, back) {
    const version = generation;
    try {
      const {arrangeExcerpts} = await import('./score-excerpts.js');
      const sheet = await arrangeExcerpts(files,{bookmarks:files.length===1 && isScorePdf(files[0])
        ? await books.bookmarks(files[0]) : undefined});
      if (version !== generation) return;
      if (sheet) return offerPracticePdf(sheet,true);
      back?.();
    } catch (error) {
      showScoreFileHint('Could not prepare excerpts. '+error.message);
    }
  }
  // A normal PDF keeps its original glyphs and identity. Only explicit cleanup
  // or an image selection goes through the page review.
  async function choosePages(files, use, cleanup = false) {
    if (!files.length) return;
    const version = generation;
    try {
      const source = files.length===1 && isScorePdf(files[0]);
      if (source) books.remember(files[0]);
      const original = !cleanup && source ? files[0] : await prepareScoreImages(files);
      if (original && version === generation) await use(original);
    } catch (error) {
      showScoreFileHint('Could not prepare pages. ' + error.message);
    }
  }
  function bindPicker(input, use, cleanup) {
    input.onchange = () => {
      const files = Array.from(input.files);
      input.value = '';
      return choosePages(files, use, cleanup);
    };
  }
  bindPicker(scorePdfPicker, offerPracticePdf);
  const cleanupPicker = byId('cleanup-file');
  bindPicker(cleanupPicker, offerPracticePdf, true);
  byId('cleanup').onclick = () => {
    if (!attachedFile) return cleanupPicker.click();
    return choosePages([attachedFile], prepared => {
      if (prepared === attachedFile) return window.alert('No page adjustments were made. The original PDF and its markings are still in use.');
      if (window.confirm('Replace the attached PDF with this image-only copy? Mark measures, note positions and repeats again on the new pages. The original file is unchanged. Use Save to Library to keep the new copy.')) {
        return open(prepared);
      }
    }, true);
  };
  async function recognize(original,exclude,openResult,options,back) {
    const version = generation;
    let input = original;
    if (exclude) {
      try {
        const {arrangeExcerpts} = await import('./score-excerpts.js');
        input = await arrangeExcerpts([original],{exclude:true});
      } catch (error) {
        showScoreFileHint('Could not prepare recognition copy. '+error.message);
        return;
      }
      if (version!==generation) return;
      if (!input) return back();
    }
    return analysis.start(input,openResult,options);
  }
  function createPracticeScore(original,exclude,back,engine) {
    recognize(original,exclude, (score,usedEngine) => {
      hideToolbarPanels(true);
      // Only Audiveris exports supply the engraving coordinates used by scan review.
      return handleDirectScoreFileSelection(score, null, () => open(original, null, null, 'pdf', {createdFromScan:usedEngine==='audiveris'}));
    }, {createScore:true,engine,back},back);
  }
  function offerPracticePdf(original,assembled=false) {
    const canAttach = !attach.disabled && !!osmd.Sheet;
    const back = () => offerPracticePdf(original,assembled);
    return analysis.offerScore(original, (exclude,engine) => createPracticeScore(original,exclude,back,engine), {
      edit:() => arrangePages([original],back),
      clean:() => choosePages([original], offerPracticePdf, true),
      canAttach, replacingPdf:canAttach && !!attachedFile,
      attach:() => open(original),
      openMatching:() => {
        // Keep the reviewed pages only for this picker. Cancelling it must
        // never pair them with an unrelated score opened later.
        const matching = document.createElement('input');
        matching.type = 'file';
        matching.accept = document.getElementById('score-import-input').accept;
        const version = generation;
        matching.oncancel = () => {
          // A newly assembled sheet may have no other copy on disk.
          if (assembled && version===generation && !analysisDialog.open) back();
        };
        matching.onchange = () => {
          const score = matching.files[0];
          if (!score) return matching.oncancel();
          if (score && !isScorePdf(score) && !isScoreImage(score)) {
            return handleDirectScoreFileSelection(score, null, () => open(original));
          }
          if (score) showScoreFileHint('Choose the matching digital score.');
        };
        matching.click();
      }
    });
  }
  let pageAspects = [];
  function reviewHighlights(rows, {saved = false, startMeasure, summary, notice} = {}) {
    const recognized=dialog.querySelector('[data-field="recognized"]');
    recognized.hidden=!scanSource;
    recognized.textContent=[notice,followScore,'Moving a marker only changes the cursor.'].filter(Boolean).join(' ');
    const version = generation, revision = editRevision, score = osmd.Sheet;
    const libraryId = boundScoreId, marking = editing;
    function checkDraft() {
      if (version!==generation || revision!==editRevision || score!==osmd.Sheet || editing!==marking ||
          libraryId!==boundScoreId || (libraryId && AppState.currentScoreLibraryId!==libraryId)) {
        throw Error('The score or PDF markings changed. Reopen the review.');
      }
    }
    const played = new Set(visits.map(v=>v.measure));
    for (const row of rows) {
      row.referenceNotes ??= attackReferenceNotes(osmd.Sheet.SourceMeasures[row.source-1]);
      row.labels = new Map([...row.referenceNotes].map(([t,notes])=>[t,notes.map(n=>n.name).join(' ')]));
      row.skipped = !played.has(row.source);
    }
    reviewPositions(rows,pdf,printedMeasure,async reviewed => {
      checkDraft();
      const nextBoxes = {...boxes}, nextAnchors = {...noteAnchors};
      for (const {number,box,source,points,enabled,needsReview} of reviewed) {
        const frames = noteAnchors[number] ? nextAnchors : nextBoxes;
        frames[number] = {...box, ...(!saved && {automatic:false}), highlights:{source,points,enabled:enabled!==false,
          ...(needsReview && {needsReview:true})}};
        if (!LibraryPDF.validHighlights(frames[number].highlights)) {
          throw Error('Check the positions in measure '+printedMeasure(number)+' or clear an uncertain spot.');
        }
      }
      // Keep the live reader and local cache on the last save until the
      // library transaction succeeds. A failed review can be retried or cancelled.
      const enabled = reviewed.some(row=>row.enabled!==false);
      if (libraryId) {
        await persistMapping({...markerData(),boxes:nextBoxes,noteAnchors:nextAnchors,showAutomaticNotes:enabled});
        checkDraft();
      }
      boxes = nextBoxes;
      noteAnchors = nextAnchors;
      showAutomaticNotes = enabled;
      rememberBoxes();
      finishMarking();
    },startMeasure,summary);
  }
  function editSavedPositions() {
    const rows = Object.entries(reviewBoxes()).filter(([,b])=>b.highlights).map(([n,box]) =>
      ({number:Number(n),box,...structuredClone(box.highlights)}));
    if (rows.length) reviewHighlights(rows,{saved:true,startMeasure:editing ? Number(measure.value) : mapping[currentVisit]});
  }
  let cursorProbe;
  function showCursorSetup() {
    const probe = cursorProbe = new AbortController();
    const analyze = byId('analyze'), mask = byId('mask-scan').parentElement, help = byId('setup-audiveris');
    analyze.hidden = mask.hidden = help.hidden = true;
    setup.showModal();
    desktopSetup(probe.signal).then(status=>{
      if (probe.signal.aborted || !setup.open) return;
      analyze.hidden = mask.hidden = status?.installed!==true;
      help.hidden = !status || !analyze.hidden;
    });
  }
  byId('resume-positions').onclick = () => {
    if (!pdf || (editing && (selection || scoreReview || proposals || find.disabled))) return;
    hideToolbarPanels(true);
    pausePlaybackFromToolbar();
    const writtenOrder=usesWrittenOrder();
    offerScorePositions(setup,{
      boxes:reviewBoxes(),beats:writtenOrder ? scanLayout?.beats : null,
      prepare(){
        const version=generation, revision=editRevision, marking=editing, score=osmd.Sheet;
        return {pdf,valid:()=>version===generation && revision===editRevision && marking===editing && score===osmd.Sheet,
          describe(number,box){
            const source=writtenOrder ? number : sourceFor(number);
            const bar=score.SourceMeasures[source-1];
            if (!bar) return null;
            const referenceNotes=attackReferenceNotes(bar);
            return {source,keys:[...referenceNotes.keys()],referenceNotes,span:bar.Duration.RealValue*4,saved:box.highlights};
          }};
      },
      review({rows,summary}){
        if (savedGuides().length && !showNotes.checked) for (const row of rows) row.enabled=false;
        setup.close();
        reviewHighlights(rows,{saved:true,summary,startMeasure:editing ? Number(measure.value) : mapping[currentVisit]});
      }
    });
    byId('mask-scan').checked = false;
    showCursorSetup();
  };
  byId('close-setup').onclick = () => setup.close();
  setup.onclose = () => {
    cursorProbe?.abort();
    if (!dialog.open && !analysisDialog.open && !view.hidden) scroll.focus({preventScroll:true});
  };
  byId('edit-positions').onclick = () => { setup.close(); editSavedPositions(); };
  byId('import-positions').onclick = () => { setup.close(); picker.click(); };
  function importForCurrentMeasure() {
    const version = generation, revision = editRevision, scan = scanVersion;
    const marking = editing;
    const first = marking ? Number(measure.value) : mapping[currentVisit] || 1;
    const firstPage = marking ? page : reviewBoxes()[first]?.page ?? page;
    return async (selected,signal) => {
      const xml = typeof selected==='string' ? selected : await extractMusicXmlFromMxl(await selected.arrayBuffer());
      function checkSelection() {
        signal?.throwIfAborted();
        if (version!==generation || revision!==editRevision || scan!==scanVersion || editing!==marking) {
          throw Error('The score or markings changed. Choose the starting measure and import the MXL again.');
        }
      }
      checkSelection();
      // A misread ending can omit written bars from every playback visit.
      const writtenOrder = usesWrittenOrder();
      const scanReview=writtenOrder && scanXml && selected===scanXml ? {pdf,check:checkSelection} : null;
      const rows = await importPositions(xml,{scanReview,boxes:reviewBoxes(),score:osmd.Sheet.SourceMeasures,first,firstPage,
        guide:writtenOrder && !scanSource ? scorePrint(pdf,scanLayout,checkSelection) : null,
        fillGaps:scanReview ? scanGapReader(pdf,scanLayout,checkSelection) : null,
        pages:pageAspects,sourceFor:number=>writtenOrder ? number : sourceFor(number),readTabSystems:async number => {
          checkSelection();
          if (!pageAspects[number-1]) return [];
          const {readPdfRaster,notationAboveTab} = await import('./pdf-measure-detection.js');
          return readPdfRaster(await pdf.getPage(number),notationAboveTab);
        }});
      checkSelection();
      reviewHighlights(rows,{notice:scanReview?.warning});
    };
  }
  async function reviewScan(selected) {
    const version = generation;
    try { await importForCurrentMeasure()(selected); }
    catch (error) {
      if (version === generation) {
        if (mode === 'notation') { mode = 'pdf'; sync(); }
        message('Could not import PDF highlights. '+error.message+(scanSource ? ' '+followScore : ''));
      }
    }
  }
  picker.onchange = () => {
    const selected = picker.files[0];
    picker.value = '';
    if (selected) reviewScan(selected);
  };
  byId('reuse').onclick = () => { setup.close(); if (scanXml) reviewScan(scanXml); };
  byId('analyze').onclick = () => {
    setup.close();
    const exclude = byId('mask-scan').checked;
    byId('mask-scan').checked = false;
    recognize(attachedFile,exclude,importForCurrentMeasure(),{pdfDocument:pdf},showCursorSetup);
  };
  const pagesRoot=byId('pages');
  const renderCorrections=scanReviewControls({byId,pagesRoot,scroll,goPage,refresh:describeReview});
  let beat, previousCursor, guideLine, reviewingBeats = false;
  const recentVisits = [];
  const openings = new WeakMap();
  const mistakes = new Set();
  const wrongKeys = new Set();
  function updateBeatColor() {
    const beatMark = beat?.node;
    if (!beatMark) return;
    for (const midi of wrongKeys) {
      if (!AppState.pressedKeys.has(midi)) wrongKeys.delete(midi);
    }
    beatMark.classList.toggle('live-wrong', AppState.feedbackEnabled && wrongKeys.size > 0);
    beatMark.classList.toggle('live-correct', AppState.feedbackEnabled && AppState.heldCorrectNotes.size > 0);
  }
  function clearCursor() {
    guideLine?.remove();
    guideLine = previousCursor = undefined;
  }
  function cancelBeat() {
    clearCursor();
    beat?.node.remove();
    beat = undefined;
  }
  function removeStrip(event) {
    event.node?.remove();
    event.node = null;
  }
  function drawResult(event) {
    event.node ??= reader.addBeatMark(event.number, event.start, event.end, event.opening, event.spot);
    if (event.node) event.node.className = 'pdf-beat-mark ' + (event.wrong ? 'missed-event' : 'correct-event');
  }
  function setBeatReview(review) {
    if (!pdf || reviewingBeats === review) return;
    reviewingBeats = review;
    if (review) {
      for (const visit of recentVisits) visit.events.forEach(removeStrip);
      const painted = new Set();
      for (const event of mistakes) {
        // Repeated visits can grade the same printed interval more than once.
        const key = event.number + '/' + event.start + '/' + event.end;
        if (painted.has(key)) continue;
        painted.add(key);
        const mark = reader.addBeatMark(event.number, event.start, event.end, event.opening, event.spot);
        if (mark) mark.className = 'pdf-beat-mark missed-event';
      }
    } else {
      reader.clearBeatMarks();
      for (const visit of recentVisits) visit.events.forEach(drawResult);
    }
  }
  function clearBeats(numbers) {
    cancelBeat();
    wrongKeys.clear();
    for (const visit of recentVisits) visit.events.forEach(removeStrip);
    reader.clearBeatMarks();
    recentVisits.length = 0;
    reviewingBeats = false;
    if (numbers) {
      for (const event of mistakes) if (numbers.has(event.number)) mistakes.delete(event);
    } else mistakes.clear();
  }
  const practiced = note => AppState.practice[HandAssignment.roleForNote(note)];
  function beginBeat(measure, timestamp, beats, remainingMs) {
    if (!pdf || editing) return;
    const prior = previousCursor;
    cancelBeat();
    const number = mapping[currentVisit];
    if (recentVisits.at(-1)?.index !== currentVisit) {
      if (recentVisits.length === 2) recentVisits.shift().events.forEach(removeStrip);
      recentVisits.push({index:currentVisit, number, events:new Map()});
    }
    if ((!boxes[number] && !noteAnchors[number]) || !measure) return;
    const start = (timestamp - measure.AbsoluteTimestamp.RealValue) / measure.Duration.RealValue;
    const end = Math.min(1, start + beats / 4 / measure.Duration.RealValue);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return;
    // A tie-only column moves both guides without opening a graded event.
    const xml = scanLayout?.beats?.[visits[currentVisit].measure-1];
    const {kind,duration} = printedColumn(measure, timestamp, xml?.staffCount===3 ? practiced : null);
    const adjacent = prior && Math.abs(prior.nextTime - timestamp)<1e-7;
    const nextTime = timestamp + beats/4;
    // Follow the last played part through subdivisions in another voice.
    // Keep its original position, including a saved gap, and never grade a hold.
    if ((kind === 'rest' || kind === 'hidden') && adjacent &&
        prior.visit === currentVisit && prior.until > timestamp + 1e-7) {
      guideLine = reader.sustainCursor(prior.node);
      previousCursor = {...prior,nextTime};
      return;
    }
    if (kind === 'hidden') return;
    if (kind === 'rest') {
      const span = restSpan(measure,start);
      if (!span) return;
      const guide = noteGuide(number);
      guideLine = reader.restCursor(number,start,end,span,
        guide?.source === visits[currentVisit].measure ? guide : null,remainingMs);
      if (guideLine && !view.hidden && autoScroll.checked) reader.followBeat(guideLine);
      return;
    }
    if (kind === 'tie') {
      guideLine = reader.tieCursor(number,start,end,adjacent ? prior.node : null);
      if (guideLine) {
        previousCursor = {node:guideLine,nextTime,visit:currentVisit,until:timestamp+duration};
        if (!view.hidden && autoScroll.checked && guideLine.parentElement.dataset.measure===String(number))
          reader.followBeat(guideLine);
      }
      return;
    }
    if (!openings.has(measure)) openings.set(measure,measureOpening(measure,isRenderableAttackNote));
    const opening = openings.get(measure);
    if (opening && !opening.priorPrintedNote && start + 1e-8 < opening.fraction) return;
    const key = timeKey(start);
    let spot;
    const guide = noteGuide(number);
    if (guide && guide.source === visits[currentVisit].measure) {
      const index = guide.points.findIndex(p => p.t === key);
      if (index < 0 && guide.enabled !== false) return; // No new attack on this written beat (e.g. a tie).
      const x = guide.points[index]?.x;
      if (x != null) {
        const left = guide.points[index-1]?.x, right = guide.points[index+1]?.x;
        spot = {x,limit:Math.min(left==null ? 1 : x-left, right==null ? 1 : right-x)};
      }
    }
    // A hidden playback voice can continue a printed chord. Don't draw
    // time-based strips in empty space for those extra onsets.
    if (!spot && xml?.playbackOnly.some(h=>timeKey(h.start)===key)) return;
    const node = reader.addBeatMark(number, start, end, opening, spot);
    if (!node) return;
    // A repeated printed beat has room for one strip. Its earlier mistake stays in review.
    for (const visit of recentVisits) {
      const prior = visit.number === number && visit.events.get(start);
      if (prior) {
        removeStrip(prior);
        visit.events.delete(start);
      }
    }
    beat = {number, start, end, opening, spot, node, wrong:false};
    previousCursor = {node,nextTime,visit:currentVisit,until:timestamp+duration};
    updateBeatColor();
    if (!view.hidden && autoScroll.checked) reader.followBeat(node);
  }
  function finishBeat(notes) {
    if (!beat) return;
    if (AppState.feedbackEnabled && (notes.length || beat.wrong)) {
      const event = beat, wrongKey = beat.wrong;
      beat = undefined;
      recentVisits.at(-1).events.set(event.start, event);
      event.wrong = wrongKey || notes.some(note => !note.hit);
      if (event.wrong) mistakes.add(event);
      drawResult(event);
      const refresh = () => {
        if (wrongKey || notes.some(note => !note.hit) || !mistakes.delete(event)) return;
        event.wrong = false;
        if (event.node) drawResult(event);
      };
      return refresh;
    } else {
      // Keep the last printed location until the next column is known.
      beat.node.remove();
      beat = undefined;
    }
  }
  let sourceMapping, sources;
  function sourceFor(number) {
    if (sourceMapping !== mapping) {
      sourceMapping = mapping;
      sources = printedSources(mapping, visits);
    }
    return sources.get(number);
  }
  const reader=readingPages(scroll,pagesRoot,jumpToMeasure,number=>{
    if (analysisDialog.open || dialog.open || setup.open || repeatControls.active()) return;
    if(number===page || view.hidden)return;
    if (scoreReview && !proposals) { goPage(number,false); return; }
    if(editing){
      if(!proposals && !drag && !find.disabled && !sheet.querySelector(':active'))goPage(number,false);
    } else {page=number;pageSelect.value=String(number);}
  },message,printedMeasure,() => {
    if (beat && !view.hidden && !editing && autoScroll.checked) reader.followBeat(beat.node);
  },cursorMode, sourceFor, source=>scanLayout?.beats?.[source-1]);
  let statusTimer;
  function message(text) {
    clearTimeout(statusTimer);
    const status = byId('status');
    status.textContent = text;
    status.hidden = !text;
  }
  function updateAttachStatus(text) {
    attachStatus.textContent = text;
    attachStatus.hidden = !text;
  }
  function markerData() {
    return {boxes, mapping, corrections:repeatControls.data(), noteAnchors, showMeasureBoxes, showBeatGuide, showAutomaticNotes};
  }
  function updateMarkerControls() {
    byId('reading-controls').hidden = byId('marker-controls').hidden = !pdf;
    pagesRoot.classList.toggle('hide-measure-boxes', !showMeasureBoxes);
    pagesRoot.classList.toggle('hide-beat-guide', !showBeatGuide);
    const guides = savedGuides();
    showBoxes.checked = showMeasureBoxes;
    showBoxes.disabled = byId('clear-boxes').disabled = !Object.keys(boxes).length;
    const toggle = byId('toggle'), unmarked = !!pdf && showBoxes.disabled;
    toggle.toggleAttribute('data-unmarked', unmarked);
    toggle.title = unmarked ? 'No PDF measures marked. Choose View → Mark measures.' : 'Score view';
    if (unmarked) toggle.setAttribute('aria-description', toggle.title);
    else toggle.removeAttribute('aria-description');
    updateRepeatButtons();
    showBeats.disabled = showBoxes.disabled || !showMeasureBoxes;
    showBeats.checked = !showBeats.disabled && showBeatGuide;
    showNotes.disabled = showBoxes.disabled && !guides.length;
    byId('clear-notes').disabled = !guides.length;
    byId('forget').disabled = showBoxes.disabled && !guides.length && usesWrittenOrder();
    byId('resume-positions').textContent = guides.length ? 'Edit note positions…' : 'Add note positions…';
    byId('mark-positions').textContent = byId('resume-positions').textContent;
    byId('edit-positions').hidden = !guides.length;
    byId('reuse').hidden = !scanXml;
    showNotes.checked = (!showBoxes.disabled && showAutomaticNotes) || guides.some(box=>box.highlights.enabled !== false);
    showNotes.indeterminate = showNotes.checked && guides.some(box=>box.highlights.enabled === false);
  }
  async function persistMapping(data) {
    const {boxes:savedBoxes, mapping:savedMapping, ...options} = structuredClone(data);
    const updated = await ScoreLibrary.updatePdfMapping(boundScoreId, attachedHash, savedBoxes, savedMapping, options);
    if (!updated) throw Error('The saved attachment changed. Reopen the score.');
  }
  function rememberBoxes() {
    editRevision++;
    updateMarkerControls();
    const stored=key && appLocalStorage.setItem(key, JSON.stringify({...markerData(), scanSource, hash:attachedHash}));
    showProgress(stored);
  }
  function saveBoxes() {
    rememberBoxes();
    if (boundScoreId && AppState.currentScoreLibraryId === boundScoreId) {
      const version = generation, revision = editRevision;
      pendingMapping = persistMapping(markerData()).catch(error => {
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
      pageCount:pdf.numPages, ...structuredClone(markerData()), ...(scanSource && {scanSource})}};
  }
  function bindSaved(id, snapshot) {
    if (snapshot?.file !== attachedFile || !attachedFile) return;
    boundScoreId = id; needsRetry = false;
    const identity = HandAssignment.scoreIdentity();
    key = identity && 'pt_companionPDF_v1_' + identity + '_' + pdf.fingerprints[0];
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
      if (!view.hidden) {
        renderPage();
        reader.update(current, loopMeasures, reveal && autoScroll.checked, scrollSpace.value);
      }
      return;
    }
    overlay.replaceChildren();
    heightScope.closest('label').hidden=true;
    if (scoreReview && !proposals) return;
    const groups = scoreReview?.groups?.[page-1];
    if (groups) for (const group of groups) overlay.append(areaOutline(group.area,group.index));
    const selected = Number(measure.value);
    const first = scoreReview ? scoreReview.plan.firsts[page-1] : selected;
    const entries = proposals ? proposals.map((box,i)=>[first+i,box]) : Object.entries(boxes);
    const visible=[];
    const adjustable=!selection && (proposals ? action.value==='draw' : tool.value==='draw');
    for (const [i,[number, box]] of entries.entries()) {
      if (box?.page !== page) continue;
      const active = Number(number) === selected;
      const el = boxElement(box, active);
      const label=Number.isFinite(Number(number)) ? printedMeasure(number) : '—';
      el.textContent = label;
      overlay.append(el);
      const group = groups?.find(g => g.boxes.includes(box));
      if (adjustable) visible.push({index:i,number,box,el,label,group,area:group?.area});
    }
    if (visible.length) {
      heightScope.closest('label').hidden=false;
      boxHandles(sheet,overlay,visible,{wholeRow:heightScope.value==='row',draft:!!proposals},changes=>{
        for (const {index,number,box,group} of changes) {
          box.automatic=false;
          if (proposals) {
            if (group) group.boxes[group.boxes.indexOf(proposals[index])]=box;
            proposals[index]=box;
          } else {
            const previous=boxes[number];
            boxes[number]=box.x!==previous.x || box.w!==previous.w ? resizeHighlightBox(previous,box) : box;
          }
        }
        if (proposals) describeReview();
        else { saveBoxes(); paintBoxes(); }
      });
    }
    repairButton.disabled=find.disabled || !Object.values(boxes).some(box=>box.page===page);
    byId('remove').disabled = !boxes[measure.value];
  }
  function visitLabel(index) {
    const visit = visits[index];
    return 'Playback measure ' + (index + 1) + (visit.pass > 1 ? ' (pass ' + visit.pass + ')' : '');
  }
  function inLoop(visit) {
    return !document.getElementById('check-looper').checked ||
      (visit.measure >= AppState.looper.min && visit.measure <= AppState.looper.max);
  }
  const repeatControls = initRepeatControls({
    viewButton:byId('toggle'),
    begin() {
      cancelDrag();
      if (editing) reader.populate(boxes,boxElement,noteAnchors);
      sync();
    },
    finish() {
      current = undefined;
      sync();
      (editing ? byId('correct') : mode === 'notation' ? byId('toggle') : scroll).focus({preventScroll:true});
    },
    revealPdf:n => reader.revealMeasure(n,scrollSpace.value,false,true),
    notation(numbers) {
      const root = document.getElementById('osmd-container');
      const frame = GeometryEngine.getSvg()?.getScreenCTM();
      if (!frame) return;
      const origin = root.getBoundingClientRect(), boxes = new Map();
      for (const n of numbers) {
        const box = GeometryEngine.getMeasureBox(n-1);
        if (box) boxes.set(n,{x:frame.e + box.x*frame.a - origin.left, y:frame.f + box.y*frame.d - origin.top,
          width:box.width*frame.a, height:box.height*frame.d});
      }
      return {root,pane:document.getElementById('music-area'),boxes};
    },
    current:() => Math.max(0, currentVisit),
    marked:n => !!(boxes[n] || noteAnchors[n]),
    apply(next) {
      mapping = next;
      byId('position').hidden = true;
      if (!editing) { clearBeats(); reader.populate(boxes,boxElement,noteAnchors); }
      saveBoxes();
      loopKey = undefined;
      sync();
    }
  });
  function updateRepeatButtons() {
    const blocked = !!(scoreReview || proposals || selection || repairRow || find.disabled);
    byId('correct').hidden = blocked;
    byId('mark-positions').hidden = blocked;
    byId('mark-positions').disabled = blocked || (showBoxes.disabled && !savedGuides().length);
    byId('correct').disabled = byId('start-order').disabled = blocked ||
      (showBoxes.disabled && !savedGuides().length && usesWrittenOrder());
  }
  byId('mark-positions').onclick = () => byId('resume-positions').click();
  function jumpToMeasure(number) {
    if (repeatControls.chooseBox(number)) return;
    const choices = [];
    visits.forEach((visit, i) => { if (mapping[i] === number && inLoop(visit)) choices.push(i); });
    if (!choices.length) {
      const mapped = mapping.includes(number);
      if (!mapped) {
        // Offer a single-visit edit. The user still chooses whether to apply it.
        const written = visits.findIndex(v => v.measure === number);
        pausePlaybackFromToolbar();
        repeatControls.open(written < 0 ? currentVisit : written, number);
      }
      message(mapped
        ? 'Printed measure ' + printedMeasure(number) + ' is outside the current loop (' + AppState.looper.min + '–' + AppState.looper.max + '). Adjust the loop range to seek here.'
        : '');
      return;
    }
    const nearest = choices.reduce((best, i) =>
      Math.abs(i - currentVisit) < Math.abs(best - currentVisit) ? i : best);
    seekCompanionVisit(visits[nearest].step, visits[nearest].measure);
    message('');
    const picker = byId('visit');
    picker.replaceChildren(...choices.map(i => new Option(visitLabel(i), i)));
    picker.value = nearest;
    byId('position').hidden = choices.length < 2;
  }
  byId('visit').onchange = event => {
    hideToolbarPanels(true);
    const visit = visits[Number(event.target.value)];
    if (visit && inLoop(visit)) seekCompanionVisit(visit.step, visit.measure);
  };
  function reviewControls() {
    const reviewing = !!(scoreReview || proposals);
    const overview = !!scoreReview && !proposals;
    byId('resume-positions').disabled = editing && (reviewing || !!selection || find.disabled);
    byId('review').hidden=!reviewing;
    find.hidden=findPage.hidden=byId('remove').hidden=reviewing || !!selection;
    findArea.hidden = reviewing || !!selection?.multiple;
    selectAreas.hidden = reviewing || (!!selection && !selection.multiple);
    findArea.textContent = selection ? 'Cancel area selection' : 'Find in selected area';
    selectAreas.textContent = selection ? 'Cancel area selection' : 'Select multiple areas';
    findArea.disabled = selectAreas.disabled = find.disabled && !selection;
    scanAreas.hidden = undoArea.hidden = !selection?.multiple;
    scanAreas.disabled = undoArea.disabled = find.disabled || !selection?.areas.length;
    const count = selection?.areas.length || 0;
    scanAreas.textContent = count ? 'Find measures in ' + count + (count === 1 ? ' area' : ' areas') : 'Find measures';
    useScore.hidden=!scoreReview;
    useScore.textContent = scoreReview?.groups ? 'Use area boxes' : 'Use score boxes';
    byId('correct-page').hidden=!overview;
    byId('correct-page').disabled = !!scoreReview?.groups && !scoreReview.groups[page-1].length;
    byId('use').hidden=overview;
    byId('use').textContent = scoreReview?.groups ? 'Review selected areas' : scoreReview ? 'Review whole score' : 'Use page boxes';
    measure.closest('label').hidden = overview && !scoreReview.groups;
    action.closest('label').hidden = overview;
    mark.hidden=!!scoreReview || !!selection;
    updateRepeatButtons();
    sheet.hidden=!editing || overview;
    pagesRoot.classList.toggle('score-preview',overview);
    byId('number-label').textContent=selection || scoreReview?.groups ? 'Selection starts at' : proposals?'First measure':'Measure';
    repairButton.hidden=find.hidden;
    tool.closest('label').hidden=progress.hidden=repairButton.hidden;
    if(repairButton.hidden)tool.value='draw';
    repairButton.disabled=find.disabled || !Object.values(boxes).some(box=>box.page===page);
    if (repairRow) {
      byId('use').textContent='Save row repair';
      mark.hidden=true;
    }
    pageSelect.disabled=!!repairRow;
    for (const option of action.options) option.disabled=!!repairRow && !['split','join'].includes(option.value);
  }
  function endReview() {
    repairRow=null;
    analysis.cancel();
    if (scoreReview) {
      reader.preview([],boxElement);
      if (editing) {
        reader.placeEditor(page,sheet);
        selectPageMeasure(page);
      }
    }
    scanVersion++; proposals=null; scoreReview=null; selection=null;
    showIssue.hidden=true;
    renderCorrections(null);
    markScanIssue(pagesRoot,null);
    pagesRoot.querySelectorAll('.pdf-scan-area').forEach(el=>el.remove());
    find.disabled=findPage.disabled=false;replace.checked=false;
    reviewControls();
  }
  function describeReview() {
    reviewControls();
    const instructions={draw:'Drag ↔ to move an edge. Tap a shared ↔ for a gap. Drag in blank space to add a box or inside one to redraw it.',
      split:'Click the missing barline inside a box.',join:'Click the first of two boxes on the same line.',remove:'Click the extra box.'};
    if (repairRow) {
      const plan=repairPlan();
      byId('use').disabled=!!plan.error || !plan.affected?.size;
      message((plan.error || plan.summary)+' '+instructions[action.value]);
      paintBoxes();
      return;
    }
    if (scoreReview) {
      const {pages, protectedBoxes, starts} = scoreReview;
      const plan = planScoreBoxes(pages, protectedBoxes, starts, osmd.Sheet.SourceMeasures.length, scoreReview.selectionStart, printedMeasure);
      scoreReview.plan = plan;
      // Use the same protected rectangles shown in the preview, in scan order.
      const hint = !scoreReview.groups && scanLayout && findScanHint(scanLayout,
        pages.map((group,i) => group.map((box,j) => plan.preview[i].get(plan.firsts[i]+j))), printedMeasure);
      scoreReview.hint = hint;
      showIssue.hidden = !hint;
      markScanIssue(pagesRoot,hint);
      const changes=renderCorrections(scoreReview,!proposals,printedMeasure);
      const warning = [hint?.message,plan.error].filter(Boolean).join(' ');
      const count = pages.reduce((sum, group) => sum + group.length, 0);
      useScore.disabled = !!plan.error || (!!scoreReview.groups && !count);
      byId('use').disabled = false;
      if (proposals) {
        measure.value = String(scoreReview.selectionStart ?? plan.firsts[page-1]);
        message((hint?.page===page ? '' : 'Page ' + page + ' of ' + pdf.numPages + '. ') + (warning || instructions[action.value]));
      } else {
        reader.preview(plan.preview,boxElement);
        const emptyAreas = scoreReview.groups?.flat().filter(g => !g.boxes.length).map(g => g.index + 1);
        const notice = emptyAreas?.length ? 'No boxes in selected areas ' + emptyAreas.join(', ') + '. ' : '';
        const summary = scoreReview.groups ? count + ' measure boxes in the selected areas. ' + notice :
          plan.preview.reduce((sum, entries) => sum + entries.size, 0) + ' measure boxes across ' + pdf.numPages + ' pages. ';
        message(summary + changes + (warning || 'Scroll to review, then choose ' + useScore.textContent + '.'));
      }
    } else {
      const result = addScoreBoxes(boxes, Number(measure.value), proposals, measure.length, printedMeasure);
      byId('use').disabled = !proposals.length || !!result.error;
      message(proposals.length+' boxes on this page. '+(result.error ? result.error+' ' : '')+instructions[action.value]);
    }
    paintBoxes();
  }
  showIssue.onclick = () => {
    if (!scoreReview?.hint) return;
    goPage(scoreReview.hint.page,false);
    revealScanIssue(pagesRoot,scroll);
  };
  byId('correct-page').onclick = () => {
    proposals = scoreReview.pages[page-1];
    reader.placeEditor(page,sheet);
    action.value = 'draw';
    describeReview();
    if (scoreReview.hint?.page === page) revealScanIssue(pagesRoot,scroll);
    action.focus({preventScroll:true});
  };
  useScore.onclick = () => {
    if (!scoreReview || useScore.disabled) return;
    replaceMeasureBoxes(scoreReview.plan.boxes);
    saveBoxes();
    finishMarking();
  };
  async function scan(wholeScore) {
    const version=++scanVersion;
    find.disabled=findPage.disabled=true;reviewControls();message('Finding measure boxes…');
    try {
      const {detectPdfPage, detectPdfScore} = await import('./pdf-measure-detection.js');
      if(version!==scanVersion)return;
      if (wholeScore) {
        const groups = await detectPdfScore(pdf, () => version === scanVersion,
          (n,total) => message((selection ? 'Finding measures in area ' : 'Finding boxes on page ') + n + ' of ' + total + '…'),
          selection?.areas);
        if (!groups || version !== scanVersion) return;
        const pages = groups.map(groupsOnPage => groupsOnPage.flatMap(g => g.boxes));
        if (!pages.some(boxes => boxes.length)) {
          message(selection ? 'No measures found. ' + (selection.multiple ? 'Undo an area and redraw it' : 'Redraw the area') +
            ' around both staves and their barlines.' :
            'No measure boxes found. Choose a page and draw its measures.');
          return;
        }
        // Older saved maps have no origin flag. Preserve them like hand marks.
        const protectedBoxes = selection ? boxes : Object.fromEntries(Object.entries(boxes).filter(([,box]) => box.automatic !== true));
        const review = {pages, protectedBoxes, starts:[]};
        const firstPage = selection ? groups.findIndex(onPage => onPage.length) + 1 : 1;
        const single = selection && !selection.multiple;
        if (selection) {
          review.groups = groups;
          review.selectionStart = Number(measure.value);
        } else prepareScanReview(review,scanLayout,protectedBoxes);
        endReview();
        goPage(firstPage);
        scoreReview = review;
        if (review.groups) measure.value = String(review.selectionStart);
        if (single) proposals = pages[page-1];
        action.value = 'draw';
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
    finally {if(version===scanVersion){find.disabled=findPage.disabled=false;reviewControls();}}
  }
  find.onclick = () => scan(true);
  findPage.onclick = () => scan(false);
  function areaOutline(box, index) {
    const outline = boxElement(box,false);
    outline.className = 'pdf-scan-area';
    outline.textContent = 'Area ' + (index + 1);
    return outline;
  }
  function selectPassages(multiple) {
    cancelDrag();
    if (selection) {
      endReview();
      message('Area selection canceled.');
    } else {
      selection = {multiple, areas:[]};
      reviewControls();
      message(multiple ? 'Draw around both staves of each passage. Pages follow printed order. On each page, draw in song order.' :
        'Drag around both staves and the barlines of one passage.');
    }
    paintBoxes();
  }
  findArea.onclick = () => selectPassages(false);
  selectAreas.onclick = () => selectPassages(true);
  undoArea.onclick = () => {
    selection.areas.pop();
    pagesRoot.querySelector('[data-area-index="' + selection.areas.length + '"]')?.remove();
    reviewControls();
    message('Last area removed.');
  };
  scanAreas.onclick = () => scan(true);
  function addArea(box) {
    if (!selection.multiple) {
      selection.areas = [box];
      scan(true);
      return;
    }
    if (selection.areas.some(a => a.page === page && a.x < box.x+box.w && box.x < a.x+a.w &&
        a.y < box.y+box.h && box.y < a.y+a.h)) {
      message('These areas overlap. Draw separate rectangles so each passage is counted once.');
      return;
    }
    const index = selection.areas.length;
    const outline = areaOutline(box,index);
    outline.dataset.areaIndex = index;
    sheet.parentElement.append(outline);
    selection.areas.push(box);
    reviewControls();
    message('Area ' + (index + 1) + ' selected on page ' + page + '. Draw another passage or find measures.');
  }
  byId('cancel').onclick=()=>{endReview();message('Unaccepted suggestions discarded.');paintBoxes();};
  action.onchange=replace.onchange=describeReview;
  byId('use').onclick=()=>{
    if(!proposals || byId('use').disabled)return;
    if (repairRow) {
      const plan=repairPlan();
      if (plan.error) return;
      applyRowPlan(plan);
      const summary=plan.summary;
      endReview();
      message(summary);saveBoxes();paintBoxes();sync();
      return;
    }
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
      replaceMeasureBoxes(next);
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
    if (!pdf || view.hidden || !scroll.clientWidth) return;
    if (reader.resize(Math.max(1, Math.round(scroll.clientWidth * pdfZoom / 100)))) {
      if (repeatControls.active()) repeatControls.refresh();
      else if (!editing && autoScroll.checked) reader.revealMeasure(current, scrollSpace.value);
    }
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
      if (proposals && scoreReview.groups && !scoreReview.groups[page-1].length) {
        proposals = null;
        describeReview();
      } else if (proposals) {
        proposals = scoreReview.pages[page-1];
        reader.placeEditor(page,sheet);
        describeReview();
      } else if (scoreReview.groups) reviewControls();
      if (scrollToPage) reader.jump(page);
      return;
    }
    if(page!==number) {
      cancelDrag();
      if (!selection) { endReview(); message(''); }
      byId('position').hidden=true;
      if(editing && !selection) selectPageMeasure(number);
    }
    page = number;
    pageSelect.value = String(page);
    if(editing) {reader.placeEditor(page,sheet);paintBoxes();}
    if(scrollToPage)reader.jump(page);
  }
  let startedWithoutBoxes = false;
  function setEditing(value) {
    if (value) startedWithoutBoxes = !Object.keys(boxes).length;
    clearBeats();
    if (setup.open) setup.close();
    if (dialog.open) dialog.close();
    if (value && !editing) heightScope.value='measure';
    tool.value='draw';
    progress.textContent='';
    editing = value;
    if (!editing) temporaryPdf = false;
    endReview();byId('position').hidden=true;
    cancelDrag();
    byId('tools').hidden = !editing;
    view.classList.toggle('editing', editing);
    byId('edit').hidden = !editing;
    sheet.hidden=!editing;
    pagesRoot.classList.toggle('marking',editing);
    if(editing) {
      reader.placeEditor(page,sheet);
    } else {
      overlay.replaceChildren();
      reader.populate(boxes,boxElement,noteAnchors);
    }
    sheet.classList.toggle('mapping', editing);
    message(editing ? 'Draw measures or whole rows. Choose Split at click to add barlines. Drag ↔ or ↕ to resize.' : '');
    paintBoxes();
  }
  function finishMarking() {
    // Only introduce automatic beats after the first measure boxes, never
    // after a note-position review or when the player has hidden the guide.
    const introduceBeats = editing && startedWithoutBoxes && showBeats.checked && byId('clear-notes').disabled;
    setEditing(false);
    sync();
    if (introduceBeats) {
      message('Beat markers appear above the music. Adjust them in Scores → PDF.');
      statusTimer = setTimeout(() => message(''), 4000);
    }
    (view.hidden ? byId('toggle') : scroll).focus({preventScroll:true});
  }
  function refreshView() {
    // The printed page is a read-only reference during hand preview. Keep
    // the chosen view intact, including when a PDF finishes loading late.
    const preview = !!window.HandPreview?.active;
    pagesRoot.inert = preview;
    const active = temporaryPdf ? 'pdf' : mode;
    const shown = repeatControls.active() ? 'split' : preview && active === 'pdf' ? 'notation' : active;
    display(pdf ? shown : null, pdf ? mode : null);
  }
  function sync() {
    refreshView();
    if (!pdf || !visits.length) return;
    const number = mapping[currentVisit];
    const rangeKey = document.getElementById('check-looper').checked ?
      AppState.looper.min + '-' + AppState.looper.max : '';
    const changed = loopKey !== rangeKey;
    if (changed) {
      loopKey = rangeKey;
      loopMeasures = rangeKey ? new Set(mapping.filter((n,i) => n != null && inLoop(visits[i]))) : null;
    }
    if (currentVisit >= 0) repeatControls.describe(currentVisit);
    if (!view.hidden && (current !== number || changed)) {
      current = number;
      byId('position').hidden = true;
      paintBoxes(!editing);
    }
    renderPage();
  }
  function playbackVisit(iterator) {
    // Saved PDF mappings retain the normal visits. The written loop route
    // uses the first mapped visit for each source measure.
    if (AppState.looper.enabled && !iterator.EndReached) {
      return firstVisitByMeasure.get(iterator.CurrentMeasureIndex + 1) ?? -1;
    }
    return iterator.EndReached ? visits.length - 1 : visitIndex(visits, iterator.CurrentEnrolledTimestamp.RealValue);
  }
  function position(iterator, reveal = false, notationClick = false) {
    if (!pdf || !iterator || !visits.length) return false;
    displayTime = iterator.CurrentEnrolledTimestamp.RealValue;
    const next = playbackVisit(iterator);
    if (next !== currentVisit) {
      currentVisit = next;
      // A single printed bar can also be the first bar of the next repeat.
      current = undefined;
      sync();
    }
    if (reveal && !view.hidden && !editing) {
      const number = mapping[next];
      if (boxes[number] || noteAnchors[number]) {
        message('');
        if (notationClick) reader.revealMeasure(number, scrollSpace.value, false, true);
        else reader.update(number, loopMeasures, autoScroll.checked, scrollSpace.value);
      } else {
        message(number == null ? 'This passage has no PDF highlight. Check Correct repeats and endings in Scores → PDF.'
          : 'Printed measure ' + printedMeasure(number) + ' has no box. Choose Mark measures to draw it.');
      }
    }
    return mode === 'pdf';
  }
  function reset() {
    generation++;
    clearCursor();
    attachedFile = attachedHash = boundScoreId = null; needsRetry = false;
    scanSource = scanXml = scanLayout = undefined;
    reader.clear();
    documentTask?.destroy(); documentTask = null;
    repeatControls.reset();
    firstVisitByMeasure.clear();
    pdf = null; key = null; boxes = {}; visits = []; mapping = []; labels = []; mode = 'pdf'; displayTime = undefined;
    noteAnchors = {}; showMeasureBoxes = true; showBeatGuide = true; showAutomaticNotes = false;
    updateMarkerControls();
    current = undefined; loopKey = undefined; currentVisit = 0;
    file.value = ''; attach.disabled = true;
    attach.textContent = 'Attach PDF or images…';
    setEditing(false); updateAttachStatus(''); sync();
  }
  async function open(selected, libraryPdf = null, libraryId = null, initialView = 'pdf', {createdFromScan, positions} = {}) {
    if (!osmd.Sheet || attach.disabled) return;
    const score = osmd.Sheet, version = ++generation;
    if (pdf) { endReview(); paintBoxes(); }
    let task;
    try {
      updateAttachStatus('Opening PDF…');
      const source = AppState.currentScoreData;
      let xmlSource = typeof source === 'string' ? source : null;
      if (xmlSource === null && String(AppState.currentScoreFileType).toLowerCase() === 'mxl') {
        xmlSource = extractMusicXmlFromMxl(source).catch(() => null);
      }
      const [lib, bytes, xml] = await Promise.all([import('../assets/vendor/pdfjs/build/pdf.min.mjs'), selected.arrayBuffer(), xmlSource]);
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
        saved = {...markerData(), scanSource};
        if (selected.name === attachedFile.name && !needsRetry) libraryId = boundScoreId;
      } else {
        try { saved = storageKey && JSON.parse(appLocalStorage.getItem(storageKey)); } catch { /* Open for manual marking. */ }
      }
      if (!LibraryPDF.validBoxes(saved?.boxes, loaded.numPages)) saved = null;
      if (positions) {
        saved = await lessonPositions(positions, score.SourceMeasures, traversal, loaded.numPages, source, hash, saved);
      }
      const pages = [];
      for (let i = 1; i <= loaded.numPages; i++) {
        if (version !== generation) return;
        pages.push(await loaded.getPage(i));
      }
      if (version !== generation || score !== osmd.Sheet) return;
      pausePlaybackFromToolbar();
      pageAspects = pages.map(pg => { const v=pg.getViewport({scale:1}); return v.width/v.height; });
      reader.load(pages);
      const oldTask = documentTask;
      documentTask = task; task = null; oldTask?.destroy();
      pdf = loaded; key = storageKey; boxes = saved?.boxes || {};
      noteAnchors = LibraryPDF.validBoxes(saved?.noteAnchors,loaded.numPages) ? saved.noteAnchors : {};
      showMeasureBoxes = saved?.showMeasureBoxes !== false;
      showBeatGuide = saved?.showBeatGuide !== false;
      // Older attachments expressed the cursor preference only on saved guides.
      showAutomaticNotes = saved?.showAutomaticNotes ?? savedGuides().some(box=>box.highlights.enabled !== false);
      const sourceHash = xml && (createdFromScan || saved?.scanSource) && scoreContentFingerprint(xml,'audiveris-layout');
      scanSource = sourceHash && (createdFromScan || saved?.scanSource===sourceHash) ? sourceHash : undefined;
      scanXml = scanSource ? xml : undefined;
      attach.textContent = 'Detach PDF or images';
      attachedFile = libraryFile; attachedHash = hash; boundScoreId = libraryId; needsRetry = false;
      const space = appLocalStorage.getItem('pt_pdfScrollSpace_' + hash);
      scrollSpace.value = space === 'compact' || space === 'extra' ? space : 'standard';
      visits = traversal;
      firstVisitByMeasure.clear();
      visits.forEach((visit, i) => {
        if (!firstVisitByMeasure.has(visit.measure)) firstVisitByMeasure.set(visit.measure, i);
      });
      const root = xml && new DOMParser().parseFromString(xml,'application/xml').documentElement;
      labels = sourceMeasureLabels(root,score.SourceMeasures);
      scanLayout = /^(xml|musicxml|mxl)$/i.test(AppState.currentScoreFileType)
        ? parseScanLayout(root,score.SourceMeasures.length) : null;
      const limit = Math.max(score.SourceMeasures.length, ...Object.keys(reviewBoxes()).map(Number));
      mapping = Array.isArray(saved?.mapping) && saved.mapping.length === visits.length &&
        saved.mapping.every(n => n === null || Number.isInteger(n) && n > 0 && n <= limit)
        ? saved.mapping : visits.map(v => v.measure);
      updateMarkerControls();
      page = 1; current = undefined; loopKey = undefined;
      pageSelect.replaceChildren(); measure.replaceChildren();
      for (let i = 1; i <= pdf.numPages; i++) pageSelect.add(new Option(i,i));
      for (let i = 1; i <= limit; i++) measure.add(new Option(printedMeasure(i),i));
      repeatControls.reset(visits.map(v => v.measure),mapping,saved?.corrections,visits.map(v => v.pass));
      displayTime = osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue;
      temporaryPdf = false;
      mode = initialView; updateAttachStatus(''); hideToolbarPanels();
      const offerScan = createdFromScan && scanXml && !savedGuides().length;
      // An empty saved map is a deliberate reset. Only new pairs need initial setup.
      setEditing(mode === 'pdf' && (offerScan || !saved));
      currentVisit = playbackVisit(osmd.cursor.Iterator);
      sync();
      window.ScoresUI?.updateScoresActionButtonsState();
      if (offerScan) await reviewScan(scanXml);
      return true;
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
    if(!editing || repeatControls.active() || scoreReview || sheet.contains(event.target) || event.button!==0 || !event.isPrimary)return;
    const number=Number(event.target.closest('[data-page]')?.dataset.page);
    if(!number || number===page || proposals || drag || find.disabled)return;
    goPage(number,false);
    startBox(event);
  });
  sheet.onpointermove = event => {
    if (drag?.id !== event.pointerId || (proposals ? action.value : tool.value)!=='draw') return;
    overlay.querySelector('.drawing')?.remove();
    const box = measureBox(page, drag.start, point(event));
    if (box) {
      const el = boxElement(box, true);
      if (selection) el.className = 'pdf-scan-area';
      el.classList.add('drawing'); overlay.append(el);
    }
  };
  sheet.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const end=point(event), box = measureBox(page, drag.start, end);
    const {hit,start}=drag;
    cancelDrag();
    if (selection) {
      if (box) addArea(box);
      return;
    }
    if(proposals) {
      const groups = scoreReview?.groups?.[page-1];
      if (groups) {
        // Insert in the touched excerpt's reading order, even when a lower
        // excerpt on this page was selected before an upper one.
        const group = groups.find(g => hit >= 0 ? g.boxes.includes(proposals[hit]) :
          start.x >= g.area.x && start.x <= g.area.x+g.area.w && start.y >= g.area.y && start.y <= g.area.y+g.area.h);
        if (!group) { message('Draw inside a selected area to add a measure.'); return; }
        group.boxes = editPageBoxes(group.boxes,group.boxes.indexOf(proposals[hit]),action.value,end.x,box);
        proposals = groups.flatMap(g => g.boxes);
      } else proposals=editPageBoxes(proposals,hit,action.value,end.x,box);
      if(scoreReview) scoreReview.pages[page-1]=proposals;
      describeReview();return;
    }
    if(tool.value!=='draw'){editDivider(start,end);return;}
    if (!box) return;
    const previous = boxes[measure.value];
    const resized = resizeHighlightBox(previous,box);
    if (previous?.highlights && !resized.highlights) noteAnchors[measure.value] = previous;
    boxes[measure.value] = resized;
    saveBoxes();
    measure.selectedIndex = Math.min(measure.selectedIndex + 1, measure.options.length - 1);
    paintBoxes(); sync();
  };
  sheet.onlostpointercapture = sheet.onpointercancel = cancelDrag;
  measure.onchange = () => {
    if (selection) return;
    if (scoreReview?.groups) {
      scoreReview.selectionStart = Number(measure.value);
      describeReview(); return;
    }
    if (proposals) {
      if (scoreReview) scoreReview.starts[page-1] = Number(measure.value);
      describeReview(); return;
    }
    const selected=measure.value;
    if (boxes[selected]) goPage(boxes[selected].page);
    measure.value=selected;paintBoxes();
  };
  pageSelect.onchange = () => goPage(Number(pageSelect.value));
  function removeBox(number) {
    if (boxes[number]?.highlights) noteAnchors[number] = boxes[number];
    delete boxes[number];
  }
  function replaceMeasureBoxes(next) {
    for (const [number,previous] of Object.entries(boxes)) {
      if (previous.highlights && !next[number]?.highlights) noteAnchors[number] = previous;
    }
    boxes = next;
  }
  byId('remove').onclick = () => { removeBox(measure.value); saveBoxes(); paintBoxes(); sync(); };
  showBoxes.onchange = () => {
    showMeasureBoxes = showBoxes.checked;
    saveBoxes();
  };
  showBeats.onchange = () => {
    showBeatGuide = showBeats.checked;
    saveBoxes();
  };
  showNotes.onchange = () => {
    showAutomaticNotes = showNotes.checked;
    for (const box of Object.values(reviewBoxes())) {
      if (box.highlights) box.highlights.enabled = showNotes.checked;
    }
    reader.refreshNotePositions();
    saveBoxes();
  };
  function confirmClear(question, details) {
    if (!attachedFile) return false;
    const libraryNote = boundScoreId && boundScoreId === AppState.currentScoreLibraryId
      ? ' This also updates this library entry.' : '';
    return window.confirm(question+'\n\n'+details+libraryNote+'\n\n'+AppState.currentScoreTitle+'\n'+attachedFile.name);
  }
  function readAfterClear(resetPage = false) {
    if (mode === 'notation') mode = 'pdf';
    setEditing(false);
    if (resetPage) goPage(1, false);
    sync();
    if (resetPage) scroll.scrollTo(0, 0);
    byId('start-marking').focus({preventScroll:true});
  }
  function clearMarkers(kind) {
    const clearingBoxes = kind === 'boxes';
    const confirmed = clearingBoxes
      ? confirmClear('Clear all measure boxes?', 'Saved note positions and repeat corrections will stay.')
      : confirmClear('Clear all saved note positions?', 'Measure boxes and repeat corrections will stay.');
    if (!confirmed) return;
    pausePlaybackFromToolbar();
    if (clearingBoxes) {
      for (const number of Object.keys(boxes)) removeBox(number);
    } else {
      for (const box of Object.values(boxes)) delete box.highlights;
      noteAnchors = {};
      showAutomaticNotes = false;
    }
    saveBoxes();
    readAfterClear();
  }
  byId('clear-boxes').onclick = () => clearMarkers('boxes');
  byId('clear-notes').onclick = () => clearMarkers('notes');
  byId('forget').onclick = () => {
    if (!confirmClear('Reset all PDF markings for this score and PDF?',
        'This clears all measure boxes, note positions and custom repeat corrections. The PDF stays attached.')) return;
    pausePlaybackFromToolbar();
    boxes = {};
    noteAnchors = {}; showMeasureBoxes = true; showBeatGuide = true; showAutomaticNotes = false;
    mapping = visits.map(visit => visit.measure);
    measure.length = osmd.Sheet.SourceMeasures.length;
    repeatControls.reset(mapping, null, null, visits.map(v => v.pass));
    saveBoxes();
    measure.value = '1';
    loopKey = undefined;
    readAfterClear(true);
  };
  byId('view-mark').onclick = byId('start-marking').onclick = () => {
    const viewedPage = page;
    byId('view-menu').hidePopover();
    hideToolbarPanels(true);
    pausePlaybackFromToolbar();
    temporaryPdf = mode === 'notation';
    // Re-entering an open editor must not discard a scan or selected areas.
    if (!editing) {
      if (page !== viewedPage) goPage(viewedPage);
      selectPageMeasure(page);
      setEditing(true);
    }
    sync();
    (mark.hidden ? pageSelect : mark).focus({preventScroll:true});
  };
  mark.onclick = finishMarking;
  autoScroll.addEventListener('change', () => {
    if (autoScroll.checked && !view.hidden && !editing) reader.revealMeasure(current, scrollSpace.value);
  });
  scrollSpace.onchange = () => {
    appLocalStorage.setItem('pt_pdfScrollSpace_' + attachedHash, scrollSpace.value);
    if (!view.hidden && !editing && autoScroll.checked) reader.revealMeasure(current, scrollSpace.value, true);
  };
  byId('correct').onclick = byId('start-order').onclick = () => {
    hideToolbarPanels(true);
    pausePlaybackFromToolbar();
    repeatControls.open();
  };
  const zoom = byId('zoom'), percent = byId('zoom-percent');
  [zoom.min, zoom.max] = INTEGER_PREFERENCE_RANGES[PDF_ZOOM_STORAGE_KEY];
  let pdfZoom;
  function showZoom() {
    percent.value = zoom.value + '%';
    zoom.setAttribute('aria-valuetext', percent.value);
  }
  function loadZoom() {
    const legacy = getClampedNumber(TRAINER_ZOOM_STORAGE_KEY, 100);
    zoom.value = getClampedNumber(PDF_ZOOM_STORAGE_KEY, legacy);
    pdfZoom = Number(zoom.value);
    showZoom();
    appLocalStorage.setItem(PDF_ZOOM_STORAGE_KEY, String(pdfZoom));
    renderPage();
  }
  loadZoom();
  zoom.oninput = showZoom;
  zoom.onchange = () => {
    pdfZoom = Number(zoom.value);
    showZoom();
    appLocalStorage.setItem(PDF_ZOOM_STORAGE_KEY, zoom.value);
    renderPage();
  };
  attach.onclick = async () => {
    if (!attachedFile) return file.click();
    const version = generation;
    if (boundScoreId) {
      if (!window.confirm('Detach “'+attachedFile.name+'” from this score and its library entry?')) return;
      try {
        const removed = await ScoreLibrary.detachPdf(boundScoreId, attachedHash);
        if (version !== generation) return;
        if (!removed) return updateAttachStatus('The saved attachment changed. Reopen the score.');
      } catch (error) {
        if (version === generation) updateAttachStatus('Could not detach the saved PDF. '+error.message);
        return;
      }
    }
    reset();
    attach.disabled = false;
    window.ScoresUI?.updateScoresActionButtonsState();
    attach.focus();
  };
  bindPicker(file, open);
  new ResizeObserver(renderPage).observe(scroll);
  return {get splitReading() { return !!pdf && mode==='split' && !editing && !pagesRoot.inert; },
    async openDropped(selected) {
      if (attachedFile && !window.confirm('Replace “'+attachedFile.name+'” with “'+selected.name+'” for the current score?')) return;
      const score = osmd.Sheet;
      if (await open(selected)) books.remember(selected);
      else if (score === osmd.Sheet) showScoreFileHint('Could not attach the PDF. Check the file and try again.');
    },
    attachFile: (selected, positions) => open(selected, null, null, 'pdf', {positions}),
    position, reset, attachment, bindSaved, restoreLibrary,
    offerPracticePdf(file) { books.remember(file); return offerPracticePdf(file); },
    beginBeat, finishBeat, cancelBeat, setBeatReview,
    refreshView, refreshRepeatPreview:repeatControls.refresh,
    isScoreImage, offerImages: files => choosePages(files, offerPracticePdf),
    transposeSnapshot: () => attachedFile && {...attachment(), mode, id:needsRetry ? null : boundScoreId},
    restoreTransposeSnapshot: snapshot => open(snapshot.file, snapshot.pdf, snapshot.id, snapshot.mode),
    wrongBeat: midi => {
      if (!beat || !AppState.feedbackEnabled) return;
      beat.wrong = true;
      wrongKeys.add(midi);
    },
    updateBeatColor,
    feedbackChanged: () => {
      if (!AppState.feedbackEnabled) {
        reader.clearBeatMarks();
        guideLine?.classList.remove('pdf-over-result');
        wrongKeys.clear();
        mistakes.clear();
        for (const visit of recentVisits) visit.events.clear();
        if (beat) beat.wrong = false;
      }
      updateBeatColor();
    },
    resetBeats: (loopOnly = false) => clearBeats(loopOnly ? loopMeasures : undefined),
    needsLibrarySave: id => !!attachedFile && (id !== boundScoreId || needsRetry),
    async hasUnsavedPdf() {
      await pendingMapping;
      return !!attachedFile && (!boundScoreId || boundScoreId !== AppState.currentScoreLibraryId || needsRetry);
    },
    loopChanged: sync, loadZoom, scoreReady: () => { attach.disabled = false; }};
}


window.CompanionPDF = initPdfCompanion();
if (AppState.currentScoreData) window.CompanionPDF.scoreReady();
