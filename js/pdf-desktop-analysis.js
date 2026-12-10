const endpoint = '/desktop/audiveris';
const headers = {'X-Piano-Trainer':'audiveris'};

async function desktopSetup(signal) {
  if (!['127.0.0.1','localhost'].includes(location.hostname)) return null;
  try {
    const response = await fetch(endpoint, {headers,signal});
    if (!response.ok) return null;
    const setup = await response.json();
    return setup.desktop === true ? setup : null;
  } catch { return null; }
}

export async function hasDesktopAnalysis() { return !!await desktopSetup(); }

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
    use.onclick = null;
    clearDownload();
    if (dialog.open) dialog.close();
  }
  field('cancel').onclick = cancel;
  dialog.oncancel = cancel;
  async function start(pdf, open, {createScore = false} = {}) {
    cancel();
    const request = new AbortController();
    controller = request;
    use.hidden = select.parentElement.hidden = help.hidden = true;
    use.disabled = select.disabled = false;
    dismiss.textContent = 'Cancel';
    dialog.querySelector('h2').textContent = createScore ? 'Create practice score from PDF' : 'Analyze this PDF with Audiveris';
    use.textContent = createScore ? 'Open movement as score' : 'Review movement';
    progress.textContent = 'Checking the desktop launcher…';
    dialog.showModal();
    try {
      const setup = pdf && await desktopSetup(request.signal);
      if (request.signal.aborted) return;
      if (!setup) {
        const manual = createScore ? 'Scores → Open File' : 'Import Audiveris highlights…';
        throw Error('Open Piano Trainer with the Desktop launcher on your computer. If it is already running, close and restart the launcher, then refresh this tab. To use a separate Audiveris MXL, choose '+manual+'.');
      }
      if (!setup.installed) throw Error(setup.error || 'Install the Audiveris desktop app on this computer, then try again.');
      progress.textContent = 'Audiveris is reading '+pdf.name+' on this computer. This can take several minutes.';
      const job = crypto.randomUUID();
      stopMonitoring = monitorConversion(field,job,setup.liveProgress);
      let result;
      try {
        const response = await fetch(endpoint, {method:'POST', headers:{...headers,'Content-Type':'application/pdf',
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
        try {
          const bytes = Uint8Array.from(atob(result.movements[index].data), c => c.charCodeAt(0));
          const suffix = result.movements.length > 1 ? ' - Movement '+(index+1) : '';
          const name = pdf.name.replace(/\.pdf$/i,'')+suffix+'.mxl';
          const file = new File([bytes],name,{type:'application/vnd.recordare.musicxml'});
          if (createScore) { cancel(); return open(file); }
          progress.textContent = 'Audiveris finished. Matching the printed notes to your open score…';
          exportUrl = URL.createObjectURL(file);
          download.href = exportUrl;
          download.download = name;
          await open(file, request.signal);
          if (!request.signal.aborted) cancel();
        } catch (error) {
          if (request.signal.aborted) return;
          progress.textContent = 'Audiveris finished, but Piano Trainer could not open the highlight review. '+error.message;
          download.hidden = !exportUrl;
          dismiss.textContent = 'Close';
        } finally { if (controller===request) use.disabled = select.disabled = false; }
      }
      if (result.movements.length === 1) return openMovement(0);
      select.replaceChildren(...result.movements.map((m,i) => new Option((i+1)+' · '+m.name,i)));
      progress.textContent = createScore ? 'Choose the movement you want to practice.' :
        'Audiveris found several movements. Choose the one that matches your open score.';
      use.hidden = select.parentElement.hidden = false;
      use.onclick = () => openMovement(select.selectedIndex);
    } catch (error) {
      if (request.signal.aborted) return;
      progress.textContent = error.message || 'Could not contact the desktop launcher.';
      help.hidden = false;
    }
  }
  return {start, cancel};
}
