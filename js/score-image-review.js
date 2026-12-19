import {analyzePage, isValidCrop, renderPage} from './score-image-cleanup.js';

// Keep the original upright in its own coordinate space. The preview shows
// the combined perspective correction, rotation and contrast adjustments.
const markup = `
  <header><h2 id="score-image-title">Prepare sheet music</h2><span data-field="position"></span></header>
  <div class="sir-scroll">
    <p class="sir-warning" data-field="warning" hidden>Changes create an image-only PDF. Selectable text and existing markings won’t transfer. If nothing changes, you keep the original PDF and its markings.</p>
    <div class="sir-work">
      <aside>
        <h3>Page order</h3>
        <div data-field="pages" role="group" aria-label="Select a page with the up and down arrow keys"></div>
        <div class="sir-row">
          <button data-field="up">↑ Up</button>
          <button data-field="down">↓ Down</button>
          <button data-field="remove">Remove</button>
        </div>
        <p>Drag pages to reorder them. Pages you skip get automatic cleanup.</p>
      </aside>
      <div class="sir-editor">
        <div class="sir-previews">
          <figure>
            <figcaption>Original <span>Drag the corners to crop.</span></figcaption>
            <div class="sir-stage">
              <div data-field="original" hidden>
                <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
                  <path fill="rgba(14,28,48,.48)" fill-rule="evenodd"/>
                  <polygon stroke="#0575de" fill="none" stroke-width="2" vector-effect="non-scaling-stroke"/>
                </svg>
              </div>
            </div>
          </figure>
          <figure>
            <figcaption>PDF preview <span data-field="automatic">Automatic cleanup</span></figcaption>
            <div class="sir-stage" data-field="result"></div>
          </figure>
        </div>
        <fieldset class="sir-row" aria-label="Adjust this page" disabled>
          <button data-field="rotate">↻ Rotate 90°</button>
          <label>Fine rotation <input data-field="angle" type="range" min="-15" max="15" step="0.1" value="0" aria-label="Fine rotation in degrees"><span data-field="degrees"></span></label>
          <label><input data-field="enhance" type="checkbox"> Boost contrast</label>
          <button data-field="auto">Auto cleanup</button>
          <button data-field="reset">Reset to original</button>
        </fieldset>
      </div>
    </div>
  </div>
  <footer class="sir-row">
    <span data-field="status" role="status"></span>
    <button data-field="excerpts" hidden>Arrange original images…</button>
    <button data-field="cancel">Cancel</button>
    <button data-field="build" disabled>Use PDF</button>
  </footer>`;

function release(canvas) {
  if (!canvas) return;
  canvas.remove();
  canvas.width = canvas.height = 0;
}

function cropHandles(frame, change) {
  let corners;
  function move(index, x, y) {
    const next = corners.slice();
    next[index] = {x:Math.max(0, Math.min(1, x)), y:Math.max(0, Math.min(1, y))};
    if (isValidCrop(next)) change(next);
  }
  const handles = ['Top left','Top right','Bottom right','Bottom left'].map((name, index) => {
    const handle = document.createElement('button');
    handle.dataset.corner = index;
    handle.title = name + ' corner · Drag or use the arrow keys';
    handle.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown');
    frame.append(handle);
    let drag;
    handle.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      handle.setPointerCapture(event.pointerId);
      drag = {id:event.pointerId, x:event.clientX, y:event.clientY, point:corners[index]};
    };
    handle.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      const rect = frame.getBoundingClientRect();
      move(index, drag.point.x + (event.clientX - drag.x)/rect.width,
        drag.point.y + (event.clientY - drag.y)/rect.height);
    };
    handle.onlostpointercapture = () => { drag = null; };
    handle.onkeydown = event => {
      const delta = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[event.key];
      if (!delta) return;
      event.preventDefault();
      const {x,y} = corners[index], step = event.shiftKey ? .02 : .002;
      move(index, x + delta[0]*step, y + delta[1]*step);
    };
    return handle;
  });
  return points => {
    corners = points;
    const path = points.map(p => p.x+','+p.y).join(' ');
    frame.querySelector('path').setAttribute('d', 'M0,0H1V1H0Z M'+path+'Z');
    frame.querySelector('polygon').setAttribute('points', path);
    points.forEach(({x,y}, index) => {
      const handle = handles[index];
      handle.style.left = x*100+'%';
      handle.style.top = y*100+'%';
      handle.setAttribute('aria-label', handle.title + ', ' + (x*100).toFixed(1)+'% across, '+(y*100).toFixed(1)+'% down');
    });
  };
}

export async function reviewScoreImages({pages, build, isPdf = false}) {
  if (!pages.length) return null;
  const order = pages.slice();
  const dialog = document.createElement('dialog');
  dialog.className = 'score-image-review';
  dialog.setAttribute('aria-labelledby','score-image-title');
  dialog.innerHTML = '<style>'+styles+'</style>'+markup;
  const get = name => dialog.querySelector('[data-field="'+name+'"]');
  const list = get('pages'), frame = get('original'), result = get('result');
  const controls = dialog.querySelector('fieldset'), work = dialog.querySelector('.sir-work');
  const status = get('status'), accept = get('build');
  const edited = new Set();
  get('warning').hidden = !isPdf;
  get('excerpts').hidden = isPdf;
  function arrange(extra = []) {
    if (isPdf || building || cancelled) return;
    if (edited.size && !window.confirm('Arrange the original images without these adjustments? To keep adjustments, choose Use PDF first, then Select and arrange excerpts.')) return;
    cancelled = true;
    file = {excerpts:[...order.map(entry => entry.file), ...extra]};
    dialog.close();
  }
  get('excerpts').onclick = () => arrange();
  dialog.onpaste = event => {
    const images = Array.from(event.clipboardData?.files || []);
    if (isPdf || !images.length || !images.every(f=>/^image\/(png|jpeg|webp)$/i.test(f.type))) return;
    event.preventDefault();
    arrange(images);
  };
  let page = order[0], original, timer, moving, building = false, cancelled = false, file = null;

  function showStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('sir-error', error);
  }
  function redraw() {
    clearTimeout(timer);
    release(result.querySelector('canvas'));
    try {
      const canvas = renderPage(original, page.settings, 1200);
      canvas.setAttribute('aria-label','Adjusted page');
      canvas.style.setProperty('--ratio', canvas.width/canvas.height);
      result.append(canvas);
      accept.disabled = false;
      showStatus('');
    } catch (error) {
      accept.disabled = true;
      showStatus('Could not preview this page. '+error.message, true);
    }
  }
  const showCrop = cropHandles(frame, corners => adjust({corners}, true));
  function adjust(values, delay = false) {
    if (values) {
      edited.add(page);
      Object.assign(page.settings, values);
    }
    get('automatic').hidden = edited.has(page);
    const {angle, enhance, corners} = page.settings;
    showCrop(corners);
    get('angle').value = angle;
    get('degrees').textContent = angle.toFixed(1)+'°';
    get('enhance').checked = enhance;
    clearTimeout(timer);
    if (delay) {
      accept.disabled = true;
      timer = setTimeout(redraw, 120);
    } else redraw();
  }
  get('rotate').onclick = () => adjust({rotate:(page.settings.rotate+90)%360});
  get('angle').oninput = event => adjust({angle:event.target.valueAsNumber}, true);
  get('enhance').onchange = event => adjust({enhance:event.target.checked});
  get('auto').onclick = () => {
    try {
      Object.assign(page.settings, analyzePage(original));
      edited.delete(page);
      adjust();
    } catch (error) {
      showStatus('Could not analyze this page. '+error.message, true);
    }
  };
  get('reset').onclick = () => adjust({
    corners:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}], rotate:0, angle:0, enhance:false
  });

  function updateOrder() {
    const index = order.indexOf(page);
    work.classList.toggle('sir-single', order.length === 1);
    get('position').textContent = order.length === 1 ? page.label : 'Page '+(index+1)+' of '+order.length;
    get('up').disabled = !index;
    get('down').disabled = index === order.length-1;
    get('remove').disabled = order.length === 1;
    list.replaceChildren(...order.map((entry, i) => {
      const button = document.createElement('button');
      button.dataset.index = i;
      // Preserve filename suffixes such as the page number in long names.
      const start = document.createElement('span');
      start.textContent = (i+1)+' · '+entry.label.slice(0,-10);
      button.append(start, entry.label.slice(-10));
      button.title = entry.label;
      button.draggable = order.length > 1;
      if (entry === page) button.setAttribute('aria-current','page');
      else button.tabIndex = -1;
      button.onkeydown = event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const next = order[i+(event.key === 'ArrowUp' ? -1 : 1)];
        if (next) selectPage(next);
      };
      button.onclick = () => selectPage(entry);
      button.ondragstart = event => {
        moving = entry;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(i+1));
      };
      button.ondragend = button.ondragleave = () => button.classList.remove('sir-target');
      button.ondragover = event => {
        if (!moving || entry === moving) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        button.classList.add('sir-target');
      };
      button.ondrop = () => {
        if (moving && entry !== moving) move(moving, i);
        moving = null;
      };
      return button;
    }));
    list.children[index].scrollIntoView({block:'nearest'});
  }
  function move(entry, index) {
    order.splice(order.indexOf(entry), 1);
    order.splice(index, 0, entry);
    updateOrder();
  }
  get('up').onclick = () => move(page, order.indexOf(page)-1);
  get('down').onclick = () => move(page, order.indexOf(page)+1);
  get('remove').onclick = () => {
    const index = order.indexOf(page);
    order.splice(index, 1);
    selectPage(order[Math.min(index, order.length-1)]);
  };

  async function selectPage(entry) {
    clearTimeout(timer);
    page = entry;
    dialog.focus({preventScroll:true});
    updateOrder();
    work.inert = true;
    frame.hidden = accept.disabled = controls.disabled = true;
    release(original);
    original = null;
    release(result.querySelector('canvas'));
    showStatus('Loading '+page.label+'…');
    try {
      const canvas = await page.load(1800);
      if (cancelled) return release(canvas);
      original = canvas;
      page.settings ??= {rotate:0, ...analyzePage(original)};
      original.setAttribute('aria-label','Original page');
      frame.style.setProperty('--ratio', original.width/original.height);
      frame.prepend(original);
      frame.hidden = controls.disabled = false;
      adjust();
    } catch (error) {
      work.classList.remove('sir-single');
      showStatus('Could not open '+page.label+'. '+error.message, true);
    } finally {
      work.inert = false;
      if (document.activeElement === dialog) list.children[order.indexOf(page)].focus({preventScroll:true});
    }
  }

  accept.onclick = async () => {
    clearTimeout(timer);
    building = work.inert = accept.disabled = true;
    get('excerpts').disabled = true;
    get('cancel').focus({preventScroll:true});
    showStatus('Preparing PDF…');
    try {
      const pdf = await build(order, (current, total, action = 'Preparing') => {
        if (cancelled) throw new DOMException('Cancelled', 'AbortError');
        showStatus(action+' page '+current+' of '+total+'…');
      });
      if (!cancelled) file = pdf;
      dialog.close();
    } catch (error) {
      if (cancelled) return dialog.close();
      building = work.inert = accept.disabled = false;
      get('excerpts').disabled = false;
      showStatus('Could not prepare the PDF. '+error.message, true);
    }
  };
  dialog.oncancel = get('cancel').onclick = event => {
    event.preventDefault();
    cancelled = true;
    if (!building) return dialog.close();
    get('cancel').disabled = true;
    showStatus('Cancelling…');
  };
  dialog.onkeydown = dialog.onkeyup = dialog.onclick = dialog.onwheel = event => event.stopPropagation();
  dialog.ondragend = () => { moving = null; };
  dialog.ondragenter = dialog.ondragover = dialog.ondrop = event => {
    event.preventDefault();
    event.stopPropagation();
  };
  document.body.append(dialog);
  try {
    dialog.showModal();
    const closed = new Promise(resolve => { dialog.onclose = resolve; });
    selectPage(page);
    await closed;
    return file;
  } finally {
    clearTimeout(timer);
    release(original);
    release(result.querySelector('canvas'));
    dialog.remove();
  }
}

// This module is loaded only during review. Keep its rules scoped to the
// dialog so importing a scan cannot change the trainer's score layout.
const styles = `
dialog.score-image-review {
  --paper:#fff; --ink:#253b52; --hint:#53677c; --line:#bcc9d7; --tray:#e6ebf1;
  --accent:#175f9e; --active:#e9f3ff; --error:#aa2518;
  color-scheme:light;
  width:min(1180px, 97vw); height:min(880px, 96dvh); max-width:none; max-height:none;
  box-sizing:border-box; padding:0; border:1px solid var(--line); border-radius:12px;
  background:var(--paper); color:var(--ink); font-size:14px; line-height:1.4;
  overflow:hidden; overscroll-behavior:contain; box-shadow:0 18px 55px #06182742;
}
:root[data-appearance="dark"] .score-image-review {
  color-scheme:dark;
  --paper:#252d37; --ink:#eef4fc; --hint:#b9c9db; --line:#526579; --tray:#151d28;
  --accent:#83c2ff; --active:#17395a; --error:#ffb2aa;
}
.score-image-review::backdrop { background:#16233894 }
.score-image-review[open] { display:grid; grid-template-rows:auto minmax(0,1fr) auto }
.score-image-review * { box-sizing:border-box }
.score-image-review :is(h2,h3,p,figure,fieldset) { margin:0 }
.score-image-review header, .score-image-review footer, .sir-row {
  display:flex; flex-wrap:wrap; align-items:center; gap:8px;
}
.score-image-review header, .score-image-review footer { justify-content:space-between; padding:12px 18px }
.score-image-review header { border-bottom:1px solid var(--line) }
.score-image-review footer { justify-content:flex-end; border-top:1px solid var(--line) }
.score-image-review h2 { font-size:1.3em; line-height:1.2 }
.score-image-review h3, .score-image-review figcaption { font-size:1em; font-weight:700 }
.score-image-review :is([data-field=position], figcaption span, aside p) { font-weight:400; color:var(--hint); font-size:13px }
.score-image-review [data-field=position] { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.score-image-review figcaption span { margin-left:.4em }
.score-image-review button {
  background:var(--paper); color:var(--ink); border:1px solid var(--line);
  border-radius:7px; min-height:38px; padding:6px 10px; font:inherit; font-weight:600;
  letter-spacing:normal; box-shadow:none; transform:none; touch-action:manipulation;
}
.score-image-review button:hover:not(:disabled), .score-image-review button[aria-current] {
  background:var(--active); border-color:var(--accent); color:var(--accent); transform:none; box-shadow:none;
}
.score-image-review button:disabled { cursor:default; opacity:.52 }
.score-image-review :is(button,input):focus-visible, .score-image-review .sir-target {
  outline:2px solid var(--accent); outline-offset:1px;
}
.score-image-review button[data-field=build]:enabled { background:#175f9e; border-color:#175f9e; color:white; padding-inline:18px }
.score-image-review button[data-field=build]:hover:enabled { background:#104774 }
.score-image-review [data-field=status] { margin-right:auto; overflow-wrap:anywhere; max-height:16dvh; overflow:auto }
.sir-error { color:var(--error) }
.sir-scroll { min-height:0; overflow:auto; display:flex; flex-direction:column; gap:12px; padding:16px 18px; overscroll-behavior:contain }
.sir-warning { background:#fff0cc; color:#6c3a00; padding:8px 12px; border-radius:6px }
.sir-work { flex:1 0 360px; min-height:360px; display:grid; grid-template-columns:216px minmax(0,1fr); grid-template-rows:minmax(0,1fr); gap:16px }
.sir-work aside, .sir-editor { display:flex; flex-direction:column; gap:10px; min-width:0 }
.sir-single aside { display:none }
.sir-single .sir-editor { grid-column:1/-1 }
.sir-work [data-field=pages] { overflow:auto; padding:3px; margin:-3px }
.sir-work [data-index] { display:flex; align-items:center; width:100%; text-align:left; white-space:pre; overflow:hidden }
.sir-work [data-index] span { overflow:hidden; text-overflow:ellipsis }
.sir-work [data-index]+button { margin-top:6px }
.sir-work [draggable=true] { cursor:grab }
.sir-work aside .sir-row { gap:4px }
.sir-work aside .sir-row button { padding-inline:5px; flex:auto }
.sir-previews { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; flex:auto }
.sir-previews figure { display:grid; grid-template-rows:auto 1fr; gap:8px }
.sir-stage {
  display:grid; place-items:center; padding:19px; border-radius:8px; background:var(--tray);
  container-type:size; user-select:none;
}
.sir-stage [data-field=original], .sir-stage[data-field=result] canvas { position:relative; width:min(100cqw, calc(100cqh * var(--ratio))) }
.sir-stage canvas { display:block; width:100%; box-shadow:0 2px 7px #13253826 }
.sir-stage svg { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
.score-image-review .sir-stage button[data-corner] {
  position:absolute; width:34px; height:34px; min-height:0; margin:-17px; padding:0;
  border:none; border-radius:50%; background:transparent; cursor:move; touch-action:none;
}
.sir-stage [data-corner]::after {
  content:""; display:block; width:14px; height:14px; margin:auto; background:#0575de;
  border:2px solid white; border-radius:50%; box-shadow:0 1px 4px #0c274b80;
}
.sir-editor fieldset { flex-direction:row; min-width:0; border:0; padding:0; gap:6px 10px }
.sir-editor label { display:flex; align-items:center; gap:5px; min-height:38px; cursor:pointer }
.sir-editor input { accent-color:var(--accent); cursor:pointer }
.sir-editor input[type=range] { width:clamp(84px,10vw,140px); min-height:32px }
.sir-editor input[type=checkbox] { flex:none; width:21px; height:21px; margin:0 }
.sir-editor [data-field=degrees] { min-width:6ch; font-variant-numeric:tabular-nums }
/* Piano applies global dark button colors with !important. */
:root[data-appearance=dark] dialog.score-image-review .sir-stage button[data-corner] { background:transparent !important }
:root[data-appearance=dark] dialog.score-image-review .sir-work button[aria-current] {
  color:var(--accent) !important; background:var(--active) !important; border-color:var(--accent) !important;
}
:root[data-appearance=dark] dialog.score-image-review .sir-row button[data-field=build]:enabled { background:#175f9e !important }
@media (max-width:800px) {
  dialog.score-image-review { width:100vw; height:100dvh; border:none; border-radius:0 }
  .score-image-review header, .score-image-review footer, .sir-scroll { padding:10px 12px }
  .sir-work { display:flex; flex-direction:column; flex:1 0 auto; min-height:auto }
  .sir-work aside { gap:7px; flex:none }
  .sir-work [data-field=pages] { max-height:132px }
  .sir-work aside .sir-row button { flex:0 1 auto; padding-inline:10px }
  .sir-editor { flex:auto }
  .sir-previews { min-height:clamp(300px,44dvh,540px) }
}
@media (max-width:540px) {
  .sir-previews { grid-template-columns:minmax(0,1fr) }
  .sir-stage { height:clamp(250px,46dvh,420px) }
  .score-image-review h2 { font-size:1.13em }
}
`;
