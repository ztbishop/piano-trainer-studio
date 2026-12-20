import {repairScanOctaves} from './pdf-scan-octaves.js';
import {downloadPdf} from './score-images.js';
import {followScore, scanRisk, scanTimingWarning} from './pdf-generated-scan.js';

const endpoint = '/desktop/audiveris';
const headers = {'X-Piano-Trainer':'audiveris'};

// PDF dimensions are in points. Only override Audiveris's usual 300 DPI
// when a page would exceed its default 20-million-pixel load limit.
async function oversizedPageDpi(file, pdfDocument, signal) {
  const defaultDpi = 300;
  let task;
  try {
    if (!pdfDocument) {
      const lib = await import('../assets/vendor/pdfjs/build/pdf.min.mjs');
      lib.GlobalWorkerOptions.workerSrc = new URL('../assets/vendor/pdfjs/build/pdf.worker.min.mjs',import.meta.url).href;
      task = lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
      pdfDocument = await task.promise;
    }
    let dpi = defaultDpi;
    for (let n=1;n<=pdfDocument.numPages;n++) {
      signal.throwIfAborted();
      const page = await pdfDocument.getPage(n);
      const {width,height} = page.getViewport({scale:defaultDpi/72});
      const pixels = Math.ceil(width)*Math.ceil(height);
      if (pixels>20_000_000) dpi=Math.min(dpi,Math.floor(defaultDpi*Math.sqrt(16_000_000/pixels)));
    }
    return dpi<defaultDpi ? Math.max(1,dpi) : null;
  } catch {
    signal.throwIfAborted();
    return null; // Let the installed converter try PDFs the browser cannot inspect.
  } finally { await task?.destroy(); }
}

async function desktopSetup(signal) {
  if (!['127.0.0.1','localhost'].includes(location.hostname)) return null;
  try {
    const response = await fetch(endpoint, {headers,signal});
    if (!response.ok) return null;
    const setup = await response.json();
    return setup.desktop === true ? setup : null;
  } catch { return null; }
}

const stages = {
  LOAD:'Loading the page', BINARY:'Cleaning the image', SCALE:'Measuring staff size', GRID:'Finding staves',
  HEADERS:'Reading clefs and keys', STEM_SEEDS:'Finding stems', BEAMS:'Reading beams', LEDGERS:'Reading ledger lines',
  HEADS:'Finding noteheads', STEMS:'Reading stems', REDUCTION:'Checking symbols', CUE_BEAMS:'Reading cue notes',
  TEXTS:'Reading text', MEASURES:'Finding measures', CHORDS:'Reading chords', CURVES:'Reading ties and slurs',
  SYMBOLS:'Reading symbols', LINKS:'Linking symbols', RHYTHMS:'Checking rhythms', PAGE:'Finishing the page'
};

function monitorConversion(field, job, live) {
  const progress=field('progress'), elapsed=field('elapsed'), meter=field('pages');
  const polling = new AbortController(), started = Date.now();
  let timer;
  elapsed.hidden = meter.hidden = false;
  meter.removeAttribute('value');
  async function tick() {
    const seconds = Math.floor((Date.now()-started)/1000);
    elapsed.textContent = 'Elapsed '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    if (live) {
      try {
        const response = await fetch(endpoint,{headers:{...headers,'X-Piano-Trainer-Job':job},signal:polling.signal});
        const state = response.ok && (await response.json()).progress;
        if (state && !polling.signal.aborted && state.page) {
          let label = 'Page '+state.page+(state.total?' of '+state.total:'')+' · '+(stages[state.step] || 'Reading music');
          if (state.total) {
            meter.max = state.total;
            meter.value = Math.min(state.finished,state.total);
            label += ' · '+Math.floor(100*meter.value/meter.max)+'% of pages processed';
            if (meter.value===meter.max) label = 'All pages processed. Preparing the export…';
          }
          if (progress.textContent!==label) progress.textContent=label;
        }
      } catch { /* Recognition can finish even if a status request fails. */ }
    }
    if (!polling.signal.aborted) timer = setTimeout(tick,1500);
  }
  tick();
  return () => {
    polling.abort(); clearTimeout(timer);
    meter.hidden = elapsed.hidden = true;
  };
}

export function desktopAnalysis(dialog) {
  const field = name => dialog.querySelector('[data-field="'+name+'"]');
  const progress = field('progress'), select = field('movements'), use = field('use');
  const help = field('setup'), download = field('download'), dismiss = field('cancel');
  const alternateButton = field('alternate'), matching = field('matching');
  const prepare = field('prepare'), arrange = field('arrange'), cleanup = field('cleanup');
  const exclude = field('exclude'), recent = field('recent');
  const alternatives = dialog.querySelector('.pdf-alternatives');
  let controller, exportUrl, stopMonitoring;
  function clearDownload() {
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    exportUrl = null;
    download.removeAttribute('href');
    download.hidden = true;
  }
  function cancel() {
    controller?.abort();
    controller = null;
    stopMonitoring?.();
    stopMonitoring = null;
    use.onclick = select.onchange = null;
    alternatives.open = false;
    alternatives.hidden = true;
    alternateButton.onclick = matching.onclick = null;
    alternateButton.hidden = matching.hidden = true;
    prepare.hidden = true;
    exclude.checked = false;
    exclude.parentElement.hidden = recent.hidden = true;
    recent.replaceChildren();
    field('handoff').hidden = true;
    field('savePdf').onclick = null;
    arrange.onclick = cleanup.onclick = dialog.onpaste = null;
    clearDownload();
    if (dialog.open) dialog.close();
  }
  field('cancel').onclick = cancel;
  dialog.oncancel = cancel;
  function offerFiles(pick, blank, paste, books, edit) {
    cancel();
    dialog.querySelector('h2').textContent = 'Open PDF or images';
    progress.textContent = 'Choose a PDF or image pages to use in full or select excerpts. You can also paste a screenshot here.';
    select.parentElement.hidden = use.hidden = help.hidden = true;
    dismiss.textContent = 'Cancel';
    prepare.hidden = alternatives.hidden = false;
    arrange.textContent = 'Choose files…';
    cleanup.textContent = 'Start a blank sheet';
    arrange.onclick = () => { cancel(); pick(); };
    cleanup.onclick = () => { cancel(); blank(); };
    recent.hidden = false;
    const note = document.createElement('p');
    note.textContent = 'This browser keeps five recent PDFs and any you star. Select a title to continue from its last page.';
    const list = document.createElement('div');
    list.textContent = 'Loading PDFs…';
    recent.append(note,list);
    function showRow(row) {
      const item = document.createElement('div');
      item.className = 'pdf-book-row';
      function action(label,run) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = async () => {
          list.inert = true;
          try { await run(); }
          catch {
            if (recent.contains(item)) progress.textContent = 'Could not update recent PDFs. Check browser storage or open the original PDF.';
          } finally { list.inert = false; }
        };
        item.append(button);
        return button;
      }
      if (!row.file) {
        const star = action(row.starred?'★':'☆',async ()=>{
          await books.star(row.key,!row.starred);
          await showBooks();
        });
        star.className = 'pdf-book-star';
        star.setAttribute('aria-pressed',String(!!row.starred));
        star.title = (row.starred?'Remove from favorites':'Add to favorites');
        star.setAttribute('aria-label',star.title+' · '+row.name);
      }
      const button = action(row.name,async ()=>{
        const file = await books.reopen(row);
        if (!recent.contains(item)) return;
        if (!file) {
          progress.textContent = 'The saved copy is unavailable. Use Choose files… to open the original.';
          return showBooks();
        }
        cancel();
        edit(file);
      });
      button.dataset.book = '';
      const detail = document.createElement('small');
      detail.textContent = 'Page '+(row.page+1)+' · '+(row.zoom==='1'?'Fit':Math.round(row.zoom*100)+'%')+
        (row.file?' · This tab only':'');
      button.append(detail);
      action('Forget',async ()=>{
        await books.forget(row.key);
        await showBooks();
      }).setAttribute('aria-label','Forget '+row.name);
      list.append(item);
    }
    async function showBooks() {
      const rows = await books.list();
      if (!recent.contains(list)) return;
      list.replaceChildren();
      for (const favorites of [true,false]) {
        const items = rows.filter(row=>!!row.starred===favorites);
        if (!items.length && (favorites || rows.length)) continue;
        const heading = document.createElement('h3');
        heading.textContent = favorites?'Favorites':'Recent PDFs';
        list.append(heading);
        items.forEach(showRow);
      }
      if (!rows.length) list.append('Open a PDF to see it here.');
      if (rows.some(row=>row.file)) list.append('Some copies could not be saved. Check browser storage space or permissions.');
    }
    showBooks();
    dialog.onpaste = event => {
      const files = Array.from(event.clipboardData?.files || []);
      if (!files.length) return;
      event.preventDefault();
      cancel();
      paste(files);
    };
    dialog.showModal();
  }
  async function offerScore(pdf, create, {canAttach, replacingPdf, attach, openMatching, edit, clean}) {
    cancel();
    const request = new AbortController();
    controller = request;
    dialog.querySelector('h2').textContent = 'Open PDF';
    field('handoff').hidden = false;
    field('savePdf').onclick = () => downloadPdf(pdf);
    alternatives.hidden = false;
    select.parentElement.hidden = use.hidden = help.hidden = true;
    dismiss.textContent = 'Cancel';
    progress.textContent = pdf.name+'\nChecking whether Audiveris is available…';
    prepare.hidden = false;
    arrange.textContent = 'Select and arrange excerpts…';
    cleanup.textContent = 'Clean up scanned pages…';
    arrange.onclick = () => { cancel(); edit(); };
    cleanup.onclick = () => { cancel(); clean(); };
    dialog.showModal();
    const setup = await desktopSetup(request.signal);
    if (request.signal.aborted) return;
    const available = setup?.installed === true;
    let instructions = 'Creating a practice score requires Piano Trainer – Desktop with Audiveris installed on this computer.';
    if (available) {
      instructions = scanRisk+' '+followScore;
      if (canAttach) instructions += ' Creating a score will replace the open score.';
    } else if (setup) instructions = 'Install Audiveris to create a practice score from this PDF.';
    const attachHint = 'Open a matching MusicXML, MXL, MIDI or Guitar Pro file to practice with these pages.' +
      (canAttach ? (replacingPdf ? ' Attaching to the current score will replace its PDF.' : ' You can also attach them to the current score.') : '');
    progress.textContent = pdf.name+'\n\n'+attachHint+'\n\n'+instructions;
    help.hidden = available;
    use.textContent = 'Create practice score (experimental)';
    use.disabled = false;
    use.hidden = !available;
    exclude.parentElement.hidden = !available;
    use.onclick = () => {
      const mask = exclude.checked;
      cancel();
      create(mask);
    };
    alternateButton.hidden = false;
    alternateButton.textContent = canAttach ? 'Attach to current score' : 'Open digital score…';
    alternateButton.onclick = () => { cancel(); if (canAttach) attach(); else openMatching(); };
    matching.hidden = !canAttach;
    matching.onclick = () => { cancel(); openMatching(); };
  }
  async function start(pdf, open, {createScore = false, pdfDocument} = {}) {
    cancel();
    const request = new AbortController();
    controller = request;
    use.hidden = select.parentElement.hidden = help.hidden = true;
    use.disabled = select.disabled = false;
    dismiss.textContent = 'Cancel';
    dialog.querySelector('h2').textContent = createScore ? 'Create practice score (experimental)' : 'Analyze PDF with Audiveris';
    use.textContent = 'Review movement';
    progress.textContent = 'Checking the desktop launcher…';
    dialog.showModal();
    try {
      const setup = pdf && await desktopSetup(request.signal);
      if (request.signal.aborted) return;
      if (!setup) {
        const manual = createScore ? 'Scores → Open File' : 'Import Audiveris MXL…';
        throw Error('Open Piano Trainer with the Desktop launcher on your computer. If it is already running, close and restart the launcher, then refresh this tab. To use a separate Audiveris MXL, choose '+manual+'.');
      }
      if (!setup.installed) throw Error(setup.error || 'Install the Audiveris desktop app on this computer, then try again.');
      if (pdf.size>100*1024*1024) throw Error('Choose a PDF up to 100 MB, or import an MXL exported in Audiveris.');
      progress.textContent = 'Checking the printed page size…';
      const dpi = await oversizedPageDpi(pdf,pdfDocument,request.signal);
      if (request.signal.aborted) return;
      if (dpi && !setup.pageResolution) throw Error('These oversized pages need the updated desktop launcher. Close and restart Piano Trainer – Desktop, then refresh this tab and try again.');
      const scanHeaders = dpi ? {'X-Piano-Trainer-PDF-DPI':String(dpi)} : {};
      progress.textContent = 'Audiveris is reading '+pdf.name+' on this computer.'+
        (dpi ? ' Using '+dpi+' DPI for the large printed pages.' : ' This can take several minutes.');
      const job = crypto.randomUUID();
      stopMonitoring = monitorConversion(field,job,setup.liveProgress);
      let result;
      try {
        const response = await fetch(endpoint, {method:'POST', headers:{...headers,...scanHeaders,'Content-Type':'application/pdf',
          'X-Piano-Trainer-Job':job}, body:pdf, signal:request.signal});
        result = await response.json();
        if (!response.ok || !result.movements?.length) throw Error(result.error || 'The desktop launcher returned no movement.');
      } finally {
        if (controller===request) { stopMonitoring?.(); stopMonitoring=null; }
      }
      if (request.signal.aborted) return;
      async function openMovement(index) {
        clearDownload();
        use.disabled = select.disabled = true;
        if (createScore) { use.hidden=true; use.onclick=null; }
        try {
          const bytes = Uint8Array.from(atob(result.movements[index].data), c => c.charCodeAt(0));
          const suffix = result.movements.length > 1 ? ' - Movement '+(index+1) : '';
          const name = pdf.name.replace(/\.pdf$/i,'')+suffix+'.mxl';
          const file = new File([bytes],name,{type:'application/vnd.recordare.musicxml'});
          progress.textContent = createScore ? 'Checking the recognized music…' : 'Audiveris finished. Matching the printed notes to your open score…';
          exportUrl = URL.createObjectURL(file);
          download.href = exportUrl;
          download.download = name;
          if (createScore) {
            download.hidden = false;
            const xml = await extractMusicXmlFromMxl(bytes);
            request.signal.throwIfAborted();
            const repaired = repairScanOctaves(xml);
            const part = new DOMParser().parseFromString(repaired.xml,'application/xml').querySelector('score-partwise > part');
            if (!part) throw Error('No readable MusicXML part was found.');
            // Ordinary MXL rendering keeps the exact source bytes. Only the
            // generated working copy needs an XML file when a shift is broken.
            const practice = repaired.warning ? new File([repaired.xml],name.replace(/\.mxl$/i,'.musicxml'),
              {type:'application/vnd.recordare.musicxml+xml'}) : file;
            progress.textContent = [repaired.warning,scanTimingWarning(part),'Check pitches, rhythm and repeats before grading. '+followScore]
              .filter(Boolean).join('\n\n');
            use.textContent = result.movements.length>1 ? 'Open movement as score' : 'Open practice score';
            use.onclick = () => { cancel(); return open(practice); };
            use.hidden = false;
            return;
          }
          await open(file, request.signal);
          if (!request.signal.aborted) cancel();
        } catch (error) {
          if (request.signal.aborted) return;
          progress.textContent = (createScore ? 'Could not prepare a practice score. ' : 'Audiveris finished, but Piano Trainer could not open the highlight review. ')+error.message;
          download.hidden = !exportUrl;
          dismiss.textContent = 'Close';
        } finally { if (controller===request) use.disabled = select.disabled = false; }
      }
      if (result.movements.length === 1) return openMovement(0);
      select.replaceChildren(...result.movements.map((m,i) => new Option((i+1)+' · '+m.name,i)));
      if (createScore) {
        select.parentElement.hidden=false;
        select.onchange=()=>openMovement(select.selectedIndex);
        return openMovement(0);
      }
      progress.textContent = 'Audiveris found several movements. Choose the one that matches your open score.';
      use.hidden = select.parentElement.hidden = false;
      use.onclick = () => openMovement(select.selectedIndex);
    } catch (error) {
      if (request.signal.aborted) return;
      progress.textContent = error.message || 'Could not contact the desktop launcher.';
      alternatives.hidden = !createScore;
      help.hidden = false;
    }
  }
  return {start, cancel, offerScore, offerFiles};
}
