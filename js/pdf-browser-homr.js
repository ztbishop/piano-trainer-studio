// Browser recognition uses only same-origin assets. Send rendered pixels to a
// disposable module worker, keeping the source PDF and score in the player.
import {openSourcePdf} from './score-images.js';
import {assemble} from './pdf-homr-pages.js';
import {MODEL_CACHE} from '../assets/vendor/web-homr/checkpoints.js';

export const supported = () => !!(window.isSecureContext && window.Worker &&
  window.WebAssembly && 'caches' in window && crypto.subtle && window.OffscreenCanvas);
export const hasModels = () => caches.has(MODEL_CACHE);
export const removeModels = () => caches.delete(MODEL_CACHE);

async function renderPage(doc, index, dpi, signal) {
  const page = await doc.getPage(index);
  const canvas = document.createElement('canvas');
  let task;
  const abort = () => task?.cancel();
  try {
    signal.throwIfAborted();
    const {width,height} = page.getViewport({scale:1});
    const scale = Math.min(dpi/72, 7000/Math.max(width,height), Math.sqrt(14000000/(width*height)));
    const viewport = page.getViewport({scale});
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    task = page.render({canvasContext:canvas.getContext('2d'),viewport,background:'white'});
    signal.addEventListener('abort',abort,{once:true});
    await task.promise;
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!blob) throw Error('Could not render the page. Select a smaller excerpt.');
    return await blob.arrayBuffer();
  } finally {
    signal.removeEventListener('abort',abort);
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
}

// Only one outstanding request. Never join a late reply to a different page.
function send(worker, message, signal, progress) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const abort = () => finish(signal.reason);
    const timeout = () => finish(Error('The reader timed out. Try a shorter excerpt.'));
    let timer = setTimeout(timeout,600000);
    function finish(error, value) {
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      worker.onerror = worker.onmessage = null;
      if (error) reject(error);
      else resolve(value);
    }
    signal.addEventListener('abort',abort,{once:true});
    worker.onerror = () => finish(Error('Cannot load the browser reader. Check the site files and connection.'));
    worker.onmessage = ({data}) => {
      if (data.type==='progress') {
        clearTimeout(timer);
        timer = setTimeout(timeout,600000);
        progress(data);
      }
      if (data.type==='error') finish(Error(data.msg || 'Music recognition failed.'));
      if (data.type==='ready' && message.type==='init') finish();
      if (data.type==='result' && data.id===message.id) finish(null,data.xml);
    };
    try { worker.postMessage(message,message.image?[message.image]:[]); }
    catch (error) { finish(error); }
  });
}

export async function recognize(pdf, signal, report) {
  const {doc} = await openSourcePdf(pdf,{excerpts:true});
  let worker;
  const stop = () => worker?.terminate();
  try {
    signal.throwIfAborted();
    worker = new Worker(new URL('../assets/vendor/web-homr/omr-worker.js',import.meta.url),{type:'module'});
    signal.addEventListener('abort',stop,{once:true});
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
    const loaded = new Map();
    function progress(data) {
      if (data.stage==='retry') report('Download interrupted. Retrying…');
      if (data.stage!=='download') return;
      loaded.set(data.name,data.loaded);
      const bytes = [...loaded.values()].reduce((a,b)=>a+b,0);
      report('Preparing models · '+Math.floor(bytes/1e6)+' of 160 MB',bytes,data.total);
    }
    report('Preparing homr in this browser…');
    await send(worker,{type:'init',noGpu:true,ios,strictSimd:ios,
      lowMemory:ios || /Android/.test(navigator.userAgent)},signal,progress);
    const pages = [], retried = new Set();
    async function read(index, retry) {
      if (retry) retried.add(index);
      report((retry?'Retrying':'Reading')+' page '+index+' of '+doc.numPages+'…',index-1,doc.numPages);
      const image = await renderPage(doc,index,retry?200:300,signal);
      const body = await send(worker,{type:'recognise',id:index+'-'+retry,image},signal,progress);
      pages[index-1] = {index,body};
    }
    for (let i=1;i<=doc.numPages;i++) await read(i,false);
    // Retry a structurally unreadable page once. Never silently omit a page
    // or change the part layout to make the rest fit.
    let result = assemble(pages);
    while (result.blocked) {
      const {blocked,problem} = result;
      if (retried.has(blocked)) throw Error('Page '+blocked+' · '+problem+'. Select just the music or try another converter.');
      await read(blocked,true);
      result = assemble(pages);
    }
    const details = result.flags.slice(0,4).map(f=>'p. '+f.page+', m. '+f.measure+' · '+f.kind);
    if (result.flags.length>4) details.push('And '+(result.flags.length-4)+' more checks.');
    if (retried.size) details.unshift('Retried at lower resolution on page '+[...retried].join(', ')+'.');
    return {movements:[{xml:result.xml}],warning:details.join('\n')};
  } finally {
    signal.removeEventListener('abort',stop);
    stop();
    await doc.loadingTask.destroy();
  }
}
