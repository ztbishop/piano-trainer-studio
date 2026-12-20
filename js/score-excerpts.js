import {arrangePages, editRect, insertPassage, matchedGap, sheetWidth, sheetHeight} from './score-excerpt-layout.js';
import {excerptDialog} from './score-excerpt-view.js';
import {blankAreas, exportSheet, previewPage, recognitionCopy, sourcePages, staffGap,
  suggestPassages, thumbnail, whole} from './score-excerpt-render.js';
import {downloadPdf, isScoreImage} from './score-images.js';

const handles = {nw:[0,0],n:[50,0],ne:[100,0],e:[100,50],se:[100,100],s:[50,100],sw:[0,100],w:[0,50]};
function fit(node,aspect,zoom=1) {
  const tray = node.parentNode;
  const w = Math.max(1,Math.min(tray.clientWidth-36,(tray.clientHeight-36)*aspect))*zoom;
  node.style.width = w+'px';
  node.style.height = w/aspect+'px';
}
function position(node,box) {
  Object.assign(node.style,{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'});
}
function overlaps(a,b) {
  return a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h;
}
function clipNode(clip,index,active) {
  const node = document.createElement('div');
  node.dataset.clip = clip.id;
  node.className = 'ex-clip'+(active?' ex-selected':'');
  node.tabIndex = 0;
  node.role = 'button';
  node.setAttribute('aria-label','Passage '+(index+1)+' from page '+(clip.page+1));
  node.innerHTML = '<b>'+(index+1)+'</b>';
  return node;
}

export async function arrangeExcerpts(files,{exclude=false,bookmarks}={}) {
  const sources = await sourcePages(files);
  const dialog = excerptDialog(exclude);
  const ui = Object.fromEntries([...dialog.querySelectorAll('[data-el]')].map(el=>[el.dataset.el,el]));
  const {frame,tray,paper} = ui;
  const stop = new AbortController();
  // Never add canvases, file contents or full PDF pages to undo history.
  // Unchanged passages and small preview URLs are shared between snapshots.
  const history = [], future = [];
  let clips = [], pages = [], active, nextId = 1, current = -1, output = 0;
  let preview, loading = 0, drag, busy = false, result = null;
  let gap = Number(ui.gap.value), match = false, suggestions = [];
  const book = sources[0]?.doc;
  const key = !exclude && book && bookmarks && [book.fingerprints[0],files[0].size,book.numPages].join('-');
  const saved = key && bookmarks.read(key);
  if (saved && [...ui.zoom.options].some(option=>option.value===saved.zoom)) ui.zoom.value = saved.zoom;
  function remember() {
    if (key && preview && current<book.numPages) bookmarks.write(key,{page:current,zoom:ui.zoom.value});
  }
  const selected = () => clips.find(c=>c.id===active);
  const snapshot = () => ({clips,active,gap,match});
  const narrow = () => getComputedStyle(ui.sourceTab.parentElement).display !== 'none';
  function message(text,warn=false) {
    ui.status.textContent = text;
    ui.status.dataset.warn = String(warn);
  }
  function describe() {
    if (exclude) return message('The converter receives a temporary copy of '+
      (sources.length===1?'this page':'all '+sources.length+' pages')+'. Your practice PDF stays unchanged.');
    const clip = selected();
    if (!clip) return message(clips.length ? 'Select a passage to adjust it.' : 'Choose the music to include. Leave room around clefs and notes.');
    const prefix = 'Passage '+(clips.indexOf(clip)+1)+' · Source page '+(clip.page+1);
    if (!sources[clip.page].file) return message(prefix+' · Rendered from the PDF');
    if (clip.detail && clip.detail < 12) return message(prefix+' · Low detail. Try capturing the music at a higher zoom.',true);
    if (clip.detail) return message(prefix+' · '+(clip.detail<18?'Fair':'Good')+' detail · ~'+clip.detail+' px between staff lines');
    message(prefix+' · '+clip.pixels+' px wide · Check staff clarity');
  }
  function resize() {
    if (preview) fit(frame,preview.width/preview.height,Number(ui.zoom.value));
    fit(paper,exclude && preview ? preview.width/preview.height : sheetWidth/sheetHeight);
  }
  function view(name) {
    dialog.dataset.view = name;
    ui.sourceTab.setAttribute('aria-pressed',String(name==='source'));
    ui.previewTab.setAttribute('aria-pressed',String(name==='preview'));
    resize();
    if (name==='source') reveal();
  }
  ui.sourceTab.onclick = () => view('source');
  ui.previewTab.onclick = () => view('preview');
  const observer = new ResizeObserver(resize);
  function reveal() {
    if (!preview || Number(ui.zoom.value)===1 || !selected() || selected().page!==current) return;
    const {x,y,w,h} = selected().box;
    tray.scrollTo(Math.max(0,(x+w/2)*frame.clientWidth-tray.clientWidth/2+17),
      Math.max(0,(y+h/2)*frame.clientHeight-tray.clientHeight/2+17));
  }

  function sourceBoxes() {
    frame.querySelectorAll('.ex-clip,.ex-suggestion').forEach(el=>el.remove());
    clips.forEach((clip,index)=>{
      if (clip.page!==current) return;
      const node = clipNode(clip,index,clip.id===active);
      if (exclude) node.setAttribute('aria-label','Excluded area '+(index+1)+' on page '+(current+1));
      position(node,clip.box);
      if (clip.id===active) {
        for (const [side,[x,y]] of Object.entries(handles)) {
          const handle = document.createElement('i');
          handle.dataset.side = side;
          Object.assign(handle.style,{left:x+'%',top:y+'%',cursor:side+'-resize'});
          node.append(handle);
        }
      }
      frame.append(node);
    });
    if (exclude) return;
    const full = clips.some(c=>c.page===current && c.box===whole);
    const proposed = suggestions.filter(box=>!clips.some(c=>c.page===current && c.box!==whole && overlaps(c.box,box)));
    ui.suggest.disabled = !preview;
    ui.suggest.setAttribute('aria-pressed',String(!!proposed.length));
    ui.suggest.textContent = proposed.length ? 'Hide suggestions' : 'Suggest passages';
    ui.accept.hidden = !proposed.length;
    ui.accept.onclick = () => accept(proposed);
    for (const [index,box] of proposed.entries()) {
      const button = document.createElement('button');
      button.className = 'ex-suggestion';
      button.setAttribute('aria-label','Add suggested passage '+(index+1));
      button.innerHTML = '<b>+</b>';
      position(button,box);
      button.onclick = () => accept([box]);
      frame.append(button);
    }
    ui.whole.disabled = !preview || (!full && clips.some(c=>c.page===current));
    ui.whole.textContent = full ? 'Select areas' : 'Use whole page';
    ui.tip.textContent = proposed.length ? (full ? 'Tap a suggestion to replace the whole page.' : 'Tap a green box to add it.') :
      full ? 'Drag an edge to crop, or choose Select areas to draw separate boxes.' :
      'Drag around the music. Move the box or drag its edges to adjust.';
  }
  function showMaskedPage() {
    paper.replaceChildren();
    ui.output.textContent = 'Page '+(current+1)+' of '+sources.length;
    if (!preview) return;
    const canvas = preview.canvas.cloneNode();
    canvas.getContext('2d').drawImage(preview.canvas,0,0);
    blankAreas(canvas,clips,current);
    paper.append(canvas);
  }
  function showOutput(number) {
    output = Math.max(0,Math.min(pages.length-1,number));
    ui.output.textContent = 'Page '+(output+1)+' of '+Math.max(1,pages.length);
    ui.back.disabled = !output;
    ui.forward.disabled = output+1>=pages.length;
    paper.replaceChildren();
    if (!pages.length) paper.innerHTML = '<p class="ex-empty">Your selections will appear here.</p>';
    for (const {clip,index,x,y,width,height} of pages[output] || []) {
      const node = clipNode(clip,index,clip.id===active);
      const img = document.createElement('img');
      img.alt = '';
      img.src = clip.url;
      node.prepend(img);
      position(node,{x:x/sheetWidth,y:y/sheetHeight,w:width/sheetWidth,h:height/sheetHeight});
      node.draggable = true;
      node.onclick = () => {
        select(clip);
        if (narrow()) message('Passage '+(index+1)+' · Choose Source to adjust the crop.');
      };
      node.onkeydown = event => {
        if (event.key==='Enter' || event.key===' ') { event.preventDefault(); node.click(); }
      };
      node.ondragstart = event => event.dataTransfer.setData('application/x-excerpt',String(clip.id));
      node.ondragover = event => event.preventDefault();
      node.ondrop = event => {
        event.preventDefault();
        const id = Number(event.dataTransfer.getData('application/x-excerpt'));
        if (clips.some(c=>c.id===id)) reorder(id,index);
      };
      paper.append(node);
    }
  }
  function refresh(focusOutput=true) {
    pages = exclude ? [] : arrangePages(clips,gap,match);
    const index = clips.findIndex(c=>c.id===active);
    const count = clips.length+(exclude?' excluded area':' passage')+(clips.length===1?'':'s');
    ui.count.textContent = count;
    ui.previewTab.textContent = 'Preview ('+clips.length+')';
    ui.gap.value = String(gap);
    ui.match.checked = match;
    ui.match.disabled = !match && !matchedGap(clips);
    ui.undo.disabled = !history.length;
    ui.redo.disabled = !future.length;
    ui.up.disabled = ui.break.disabled = index<=0;
    ui.down.disabled = index<0 || index===clips.length-1;
    ui.size.disabled = ui.remove.disabled = index<0;
    const scale = selected()?.scale ?? 100;
    ui.size.value = scale==='fit' || scale===100 ? String(scale) : scale+'%';
    ui.break.checked = index>0 && !!selected().breakBefore;
    ui.build.disabled = ui.download.disabled = !clips.length || busy;
    sourceBoxes();
    describe();
    if (exclude) return showMaskedPage();
    const target = pages.findIndex(items=>items.some(i=>i.clip.id===active));
    showOutput(focusOutput && target>=0 ? target : output);
  }
  function commit(items,id,newGap=gap,newMatch=match) {
    history.push(snapshot());
    if (history.length>40) history.shift();
    future.length = 0;
    clips = items;
    active = id;
    gap = newGap;
    match = newMatch;
    refresh();
  }
  function restore(from,to) {
    if (!from.length || busy || drag) return;
    to.push(snapshot());
    ({clips,active,gap,match}=from.pop());
    refresh();
    if (selected()) showSource(selected().page);
  }
  function select(clip) {
    active = clip.id;
    refresh();
    showSource(clip.page);
    reveal();
  }
  function reorder(id,index) {
    const items = clips.slice();
    const start = items.findIndex(c=>c.id===id);
    if (start===index || index<0 || index>=items.length) return;
    items.splice(index,0,...items.splice(start,1));
    commit(items,id);
    showSource(selected().page);
  }
  function remove() {
    const index = clips.indexOf(selected());
    if (index<0) return;
    const items = clips.filter(c=>c.id!==active);
    commit(items,items[Math.min(index,items.length-1)]?.id);
    if (selected()) showSource(selected().page);
  }
  const update = patch => commit(clips.map(c=>c.id===active?{...c,...patch}:c),active);
  ui.up.onclick = () => reorder(active,clips.indexOf(selected())-1);
  ui.down.onclick = () => reorder(active,clips.indexOf(selected())+1);
  ui.remove.onclick = remove;
  ui.size.onchange = () => update({scale:ui.size.value==='fit'?'fit':parseInt(ui.size.value,10)});
  ui.break.onchange = () => update({breakBefore:ui.break.checked});
  ui.gap.onchange = () => commit(clips,active,Number(ui.gap.value));
  ui.match.onchange = () => {
    commit(clips,active,gap,ui.match.checked);
    if (match) message('Matched Auto passages with detectable staves. Choose a manual size to override.');
  };
  ui.undo.onclick = () => restore(history,future);
  ui.redo.onclick = () => restore(future,history);
  function browseOutput(n) {
    const item = pages[n]?.[0];
    if (item) select(item.clip);
  }
  ui.back.onclick = () => browseOutput(output-1);
  ui.forward.onclick = () => browseOutput(output+1);

  function makeClip(page,source,box,prior) {
    if (box.w===1 && box.h===1) box = whole;
    const clip = prior || {id:nextId++,page,scale:100,aspect:source.width/source.height};
    if (exclude) return {...clip,box};
    const spacing = staffGap(source.canvas,box);
    return {...clip,box,staffGap:spacing,url:thumbnail(source.canvas,box),pixels:Math.round(source.width*box.w),
      detail:sources[page].file && spacing ? Math.round(spacing*source.width) : null};
  }
  function accept(boxes) {
    if (!boxes.length || !preview || drag) return;
    let items = clips.filter(c=>c.page!==current || c.box!==whole);
    let clip;
    for (const box of boxes) {
      clip = makeClip(current,preview,box);
      items = insertPassage(items,clip);
    }
    suggestions = suggestions.filter(box=>!boxes.includes(box));
    commit(items,clip.id);
    message('Check the edges for missing notes, clefs or lyrics. Drag the handles to adjust.');
  }
  ui.suggest.onclick = () => {
    if (!preview || drag) return;
    const hide = ui.suggest.getAttribute('aria-pressed')==='true';
    suggestions = hide ? [] : suggestPassages(preview.canvas);
    sourceBoxes();
    if (!hide && ui.accept.hidden) message('No additional passages found. Draw a box to select music manually.');
    else describe();
  };
  function saveBox(box,prior) {
    if (!exclude && clips.some(c=>c.page===current && c!==prior && overlaps(box,c.box))) {
      refresh();
      return message('These areas overlap. Leave a gap or adjust the existing box.',true);
    }
    const clip = makeClip(current,preview,box,prior);
    commit(prior ? clips.map(c=>c===prior?clip:c) : insertPassage(clips,clip),clip.id);
  }
  ui.whole.onclick = () => {
    const full = clips.find(c=>c.page===current && c.box===whole);
    if (full) commit(clips.filter(c=>c!==full),null);
    else saveBox(whole);
  };
  async function showSource(index) {
    if (index===current && preview) return;
    if (drag) return;
    const ticket = ++loading;
    current = index;
    const source = sources[index];
    ui.page.value = String(index+1);
    ui.page.max = String(sources.length);
    ui.name.textContent = source?.label || 'No images';
    ui.total.textContent = 'of '+sources.length;
    ui.prev.disabled = index<=0;
    ui.next.disabled = index>=sources.length-1;
    ui.navigation.hidden = !source;
    suggestions = [];
    ui.suggest.disabled = ui.whole.disabled = frame.hidden = true;
    ui.accept.hidden = true;
    ui.empty.hidden = false;
    if (preview) preview.canvas.width = 0;
    preview = null;
    if (exclude) showMaskedPage();
    frame.replaceChildren();
    if (!source) return;
    ui.empty.textContent = 'Loading page…';
    try {
      const next = await previewPage(source);
      if (ticket!==loading || stop.signal.aborted) { next.canvas.width = 0; return; }
      preview = next;
      remember();
      frame.append(preview.canvas);
      frame.hidden = false;
      ui.empty.hidden = true;
      resize();
      tray.scrollTo(0,0);
      sourceBoxes();
      if (exclude) showMaskedPage();
      reveal();
    } catch (error) {
      if (ticket===loading) ui.empty.textContent = 'Could not read page '+(index+1)+'. '+error.message;
    }
  }
  function navigate(index) {
    if (!Number.isInteger(index) || index<0 || index>=sources.length) {
      ui.page.value = String(current+1);
      return;
    }
    active = clips.find(c=>c.page===index)?.id;
    refresh();
    showSource(index);
  }
  ui.prev.onclick = () => navigate(current-1);
  ui.next.onclick = () => navigate(current+1);
  ui.page.onchange = () => navigate(ui.page.valueAsNumber-1);
  ui.page.onkeydown = event => { if (event.key==='Enter') ui.page.blur(); };
  ui.zoom.onchange = () => { resize(); remember(); };
  ui.pan.onclick = () => {
    const pan = frame.classList.toggle('pan');
    ui.pan.setAttribute('aria-pressed',String(pan));
    ui.pan.textContent = pan?'Select':'Pan';
  };

  function point(event) {
    const r = frame.getBoundingClientRect();
    const clamp = n=>Math.max(0,Math.min(1,n));
    return {x:clamp((event.clientX-r.left)/r.width), y:clamp((event.clientY-r.top)/r.height)};
  }
  // Pointer capture handles drawing and panning. Without cancelling the
  // native swipe, Chrome can consume the next toolbar tap to stop a fling.
  frame.addEventListener('touchstart',event=>{
    if (event.target.closest('.ex-suggestion')) return;
    if (event.cancelable) event.preventDefault();
  },{passive:false});
  frame.onpointerdown = event => {
    if (event.target.closest('.ex-suggestion')) return;
    if (!preview || drag || event.button!==0 || !event.isPrimary) return;
    if (event.pointerType==='mouse') event.preventDefault();
    frame.setPointerCapture(event.pointerId);
    // Touch browsers can retarget a press in the white space between two
    // systems to a nearby handle. Use the actual point for drawing and edits.
    const hit = document.elementFromPoint(event.clientX,event.clientY);
    const node = hit?.closest('[data-clip]');
    const prior = clips.find(c=>c.id===Number(node?.dataset.clip));
    drag = {id:event.pointerId,start:point(event),prior,node,handle:hit?.dataset.side || 'move'};
    if (frame.classList.contains('pan')) {
      drag.pan = {x:event.clientX+tray.scrollLeft,y:event.clientY+tray.scrollTop};
      return;
    }
    if (!prior) {
      drag.node = clipNode({id:0,page:current},clips.length,true);
      drag.node.hidden = true;
      frame.append(drag.node);
    }
  };
  frame.onpointermove = event => {
    if (drag?.id!==event.pointerId) return;
    const {start,prior,handle,node,pan} = drag;
    if (pan) return tray.scrollTo(pan.x-event.clientX,pan.y-event.clientY);
    const {x,y} = point(event);
    const dx=x-start.x, dy=y-start.y;
    if (!drag.box && Math.hypot(dx*frame.clientWidth,dy*frame.clientHeight)<3) return;
    drag.box = prior ? editRect(prior.box,handle,dx,dy) :
      {x:Math.min(x,start.x),y:Math.min(y,start.y),w:Math.abs(dx),h:Math.abs(dy)};
    node.hidden = false;
    position(node,drag.box);
  };
  function finish(event) {
    if (drag?.id!==event.pointerId) return;
    const {box,prior,pan} = drag;
    drag = null;
    if (pan) return;
    if (event.type!=='pointerup') return sourceBoxes();
    if (box && box.w>=.005 && box.h>=.005 &&
        box.w*frame.clientWidth>=Math.min(12,frame.clientWidth*.8) &&
        box.h*frame.clientHeight>=Math.min(12,frame.clientHeight*.8)) saveBox(box,prior);
    else {
      active = prior?.id;
      refresh();
      if (box) message('Area too small. Zoom in, or start the next box clear of the resize handles.',true);
    }
  }
  frame.onpointerup = frame.onpointercancel = frame.onlostpointercapture = finish;
  frame.onkeydown = event => {
    const id = Number(event.target.dataset.clip);
    const clip = clips.find(c=>c.id===id);
    if (!clip) return;
    const step = event.shiftKey ? .01 : .002;
    const delta = {ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
    if (delta) {
      event.preventDefault();
      saveBox(editRect(clip.box,event.altKey?'se':'move',...delta),clip);
    } else if (event.key==='Enter' || event.key===' ') {
      event.preventDefault();
      select(clip);
    }
    frame.querySelector('[data-clip="'+id+'"]')?.focus({preventScroll:true});
  };

  function working(value) {
    busy = value;
    for (const part of dialog.querySelectorAll('main,header,nav')) part.inert = value;
    ui.download.disabled = ui.build.disabled = value || !clips.length;
  }
  async function appendImages(images,initial=false) {
    if (exclude || busy || drag || stop.signal.aborted) return;
    if (!images.length || !images.every(isScoreImage)) return message('Choose PNG, JPEG or WebP images.',true);
    working(true);
    const count = initial ? 0 : sources.length;
    try {
      if (!initial) sources.push(...await sourcePages(images));
      const added = [];
      for (let index=count; index<sources.length; index++) {
        stop.signal.throwIfAborted();
        message('Adding '+sources[index].label+'…');
        const image = await previewPage(sources[index]);
        try { added.push(makeClip(index,image,whole)); }
        finally { image.canvas.width = 0; }
      }
      stop.signal.throwIfAborted();
      commit([...clips,...added],added.at(-1).id);
      view('source');
      await showSource(added.at(-1).page);
    } catch (error) {
      sources.length = count;
      if (!count) showSource(-1);
      message('Could not add image. '+error.message,true);
    } finally { working(false); }
  }
  ui.add.onclick = () => ui.images.click();
  ui.images.onchange = () => {
    const images = [...ui.images.files];
    ui.images.value = '';
    if (images.length) appendImages(images);
  };
  dialog.onpaste = event => {
    const images = [...(event.clipboardData?.files || [])];
    if (!images.length) return;
    event.preventDefault();
    appendImages(images);
  };
  ui.paste.onclick = async () => {
    try {
      const files = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find(t=>/^image\/(png|jpeg|webp)$/.test(t));
        if (type) files.push(new File([await item.getType(type)],'Screenshot.'+type.slice(6),{type}));
      }
      await appendImages(files);
    } catch {
      message('Use Ctrl+V or ⌘V to paste a screenshot, or choose Add images.',true);
    }
  };
  async function build(download) {
    if (busy || !clips.length || drag) return;
    working(true);
    const name = (sources[0].label.replace(/\.[^.]+$/,'') || 'Practice')+' - excerpts.pdf';
    try {
      const progress = (i,n)=>message('Preparing page '+i+' of '+n+'…');
      const sheet = exclude ? await recognitionCopy(sources[0].label,clips,sources,stop.signal,progress) :
        await exportSheet(name,pages,sources,stop.signal,progress);
      stop.signal.throwIfAborted();
      if (download) {
        downloadPdf(sheet);
        message('Prepared '+name);
      } else {
        result = sheet;
        dialog.close();
      }
    } catch (error) {
      if (!stop.signal.aborted) message('Could not prepare PDF. '+error.message,true);
    } finally { working(false); }
  }
  ui.download.onclick = () => build(true);
  ui.build.onclick = () => build(false);
  ui.cancel.onclick = () => dialog.close();
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (busy || drag || event.target.matches('input,select')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='z') {
      event.preventDefault();
      (event.shiftKey ? ui.redo : ui.undo).click();
    } else if (event.key==='Delete') remove();
  };
  dialog.onkeyup = dialog.onclick = dialog.onwheel = event=>event.stopPropagation();
  dialog.ondragover = dialog.ondrop = event=>event.preventDefault();
  document.body.append(dialog);
  try {
    const closed = new Promise(resolve=>{ dialog.onclose = resolve; });
    dialog.showModal();
    observer.observe(tray);
    observer.observe(ui.paperTray);
    refresh();
    if (sources[0]?.file) appendImages(files,true);
    else if (Number.isInteger(saved?.page) && saved.page>=0 && saved.page<sources.length) showSource(saved.page);
    else showSource(sources.length ? 0 : -1);
    await closed;
    return result;
  } finally {
    stop.abort();
    observer.disconnect();
    if (preview) preview.canvas.width = 0;
    dialog.remove();
    await sources[0]?.doc?.loadingTask.destroy();
  }
}
