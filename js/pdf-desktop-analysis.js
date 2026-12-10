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

export function desktopAnalysis(dialog) {
  const field = name => dialog.querySelector('[data-field="'+name+'"]');
  const progress = field('progress'), select = field('movements'), use = field('use');
  const help = dialog.querySelector('a');
  let controller;
  function cancel() {
    controller?.abort();
    controller = null;
    use.onclick = null;
    if (dialog.open) dialog.close();
  }
  field('cancel').onclick = cancel;
  dialog.oncancel = cancel;
  async function start(pdf, open, {createScore = false} = {}) {
    cancel();
    const request = new AbortController();
    controller = request;
    use.hidden = select.parentElement.hidden = help.hidden = true;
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
      const response = await fetch(endpoint, {method:'POST', headers:{...headers,'Content-Type':'application/pdf'},
        body:pdf, signal:request.signal});
      const result = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok || !result.movements?.length) throw Error(result.error || 'The desktop launcher returned no movement.');
      function openMovement(index) {
        const bytes = Uint8Array.from(atob(result.movements[index].data), c => c.charCodeAt(0));
        cancel();
        const suffix = result.movements.length > 1 ? ' - Movement '+(index+1) : '';
        const name = pdf.name.replace(/\.pdf$/i,'')+suffix+'.mxl';
        open(new File([bytes],name,{type:'application/vnd.recordare.musicxml'}));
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
