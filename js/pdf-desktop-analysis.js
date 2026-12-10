const endpoint = '/desktop/audiveris';
const headers = {'X-Piano-Trainer':'audiveris'};

export async function hasDesktopAnalysis() {
  if (!['127.0.0.1','localhost'].includes(location.hostname)) return false;
  try {
    const response = await fetch(endpoint, {headers});
    return response.ok && (await response.json()).desktop === true;
  } catch { return false; }
}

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
  async function start(pdf, review) {
    cancel();
    const request = new AbortController();
    controller = request;
    use.hidden = select.parentElement.hidden = help.hidden = true;
    progress.textContent = 'Audiveris is reading the attached PDF on this computer. This can take several minutes.';
    dialog.showModal();
    try {
      const capability = await fetch(endpoint, {headers,signal:request.signal});
      const setup = await capability.json();
      if (!setup.installed) throw Error(setup.error || 'Install the Audiveris desktop app on this computer, then try again.');
      const response = await fetch(endpoint, {method:'POST', headers:{...headers,'Content-Type':'application/pdf'},
        body:pdf, signal:request.signal});
      const result = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok || !result.movements?.length) throw Error(result.error || 'The desktop launcher returned no movement.');
      function openMovement(index) {
        const bytes = Uint8Array.from(atob(result.movements[index].data), c => c.charCodeAt(0));
        cancel();
        review(new Blob([bytes]));
      }
      if (result.movements.length === 1) return openMovement(0);
      select.replaceChildren(...result.movements.map((m,i) => new Option((i+1)+' · '+m.name,i)));
      progress.textContent = 'Audiveris found several movements. Choose the one that matches your open score.';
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
