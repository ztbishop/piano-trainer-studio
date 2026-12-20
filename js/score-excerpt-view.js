// Standalone modal shared by PDF and image inputs. Keep styles local so the
// editor can be mounted without depending on the trainer's reader or toolbar.
export function excerptDialog(exclude=false) {
  const dialog = document.createElement('dialog');
  dialog.className = 'excerpt-editor';
  dialog.setAttribute('aria-labelledby','excerpt-title');
  dialog.dataset.view = 'source';
  dialog.innerHTML = `
    <style>${styles}</style>
    <header>
      <h2 id="excerpt-title">Select and arrange excerpts</h2>
      <div class="ex-row">
        <input type="file" data-el="images" hidden multiple accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp">
        <button data-el="add">Add images…</button>
        <button data-el="paste">Paste</button>
        <button data-el="undo" disabled>Undo</button>
        <button data-el="redo" disabled>Redo</button>
      </div>
    </header>
    <nav aria-label="Editor view">
      <button data-el="sourceTab" aria-pressed="true">Source</button>
      <button data-el="previewTab" aria-pressed="false">Preview</button>
    </nav>
    <main>
      <section class="ex-source">
        <div class="ex-label"><h3>Source</h3><span data-el="name"></span></div>
        <div class="ex-row" data-el="navigation">
          <button data-el="prev" aria-label="Previous source page">‹</button>
          <label>Page <input data-el="page" type="number" inputmode="numeric" min="1" value="1"></label>
          <span data-el="total"></span>
          <button data-el="next" aria-label="Next source page">›</button>
          <button data-el="pan" aria-pressed="false" title="Drag to scroll instead of drawing">Pan</button>
          <label>Zoom <select data-el="zoom">
            <option value="1">Fit</option><option value="1.5">150%</option>
            <option value="2">200%</option><option value="3">300%</option><option value="4">400%</option>
          </select></label>
        </div>
        <div class="ex-tray" data-el="tray" tabindex="0" aria-label="Source image">
          <p class="ex-empty" data-el="empty">Paste a screenshot or choose Add images to begin.</p>
          <div class="ex-frame" data-el="frame" hidden></div>
        </div>
        <div class="ex-row ex-tools">
          <button data-el="whole">Use whole page</button>
          <button data-el="suggest" aria-pressed="false">Suggest passages</button>
          <button data-el="accept" hidden>Add all</button>
          <span data-el="tip">Drag around the music. Move the box or drag its edges to adjust.</span>
        </div>
      </section>
      <section class="ex-preview">
        <div class="ex-label"><h3>Practice sheet</h3><span data-el="count"></span></div>
        <div class="ex-row" data-el="outputTools">
          <button data-el="back" aria-label="Previous sheet page">‹</button>
          <span data-el="output"></span>
          <button data-el="forward" aria-label="Next sheet page">›</button>
          <label>Spacing <select data-el="gap">
            <option value="48">Compact</option><option value="96" selected>Normal</option>
            <option value="160">Wide</option>
          </select></label>
          <label title="Match staff sizes across Auto passages with detectable lines"><input data-el="match" type="checkbox"> Match staves</label>
        </div>
        <div class="ex-tray" data-el="paperTray">
          <div class="ex-paper" data-el="paper" aria-label="Sheet preview"></div>
        </div>
        <div class="ex-row ex-tools" data-el="tools">
          <button data-el="up" aria-label="Move earlier" title="Move earlier">↑</button>
          <button data-el="down" aria-label="Move later" title="Move later">↓</button>
          <button data-el="remove">Remove</button>
          <label>Size <select data-el="size">
            <option value="100">Auto</option><option value="fit">Fit width</option>
            <option>40%</option><option>50%</option><option>60%</option><option>70%</option>
            <option>80%</option><option>90%</option><option>110%</option>
            <option>125%</option><option>150%</option><option>200%</option>
          </select></label>
          <label><input data-el="break" type="checkbox"> New page</label>
        </div>
      </section>
    </main>
    <footer>
      <div role="status" data-el="status"></div>
      <div class="ex-row">
        <button data-el="cancel">Cancel</button>
        <button data-el="download">Download PDF</button>
        <button data-el="build">Use PDF</button>
      </div>
    </footer>`;
  if (exclude) {
    dialog.classList.add('ex-exclude');
    dialog.querySelector('h2').textContent = 'Exclude areas from recognition';
    dialog.querySelector('.ex-preview h3').textContent = 'Recognition preview';
    const field = key=>dialog.querySelector('[data-el="'+key+'"]');
    for (const key of ['add','paste','whole','suggest','tools','download']) field(key).hidden = true;
    field('build').textContent = 'Start recognition';
    for (const control of field('outputTools').children) control.hidden = control!==field('output');
    field('tip').before(field('remove'));
    field('tip').textContent = 'Drag over material to hide. Adjust the red boxes by their edges.';
  }
  return dialog;
}

const styles = `
dialog.excerpt-editor {
  --ink:#20384d; --muted:#50677e; --line:#c1cfdc; --paper:#fff; --tray:#e6ecf2;
  --active:#e6f1ff; --accent:#175f9e; --warn:#a42619; color-scheme:light;
  box-sizing:border-box; margin:auto; width:min(1440px,97vw); height:min(1000px,96dvh);
  max-width:none; max-height:none; padding:0; overflow:hidden; overscroll-behavior:contain;
  border:1px solid var(--line); border-radius:14px; background:var(--paper); color:var(--ink);
  font:14px/1.35 system-ui,sans-serif; box-shadow:0 20px 70px #06182744;
}
:root[data-appearance=dark] dialog.excerpt-editor {
  --ink:#eef4fc; --muted:#bdcce0; --line:#526579; --paper:#252d37; --tray:#151d28;
  --active:#17395a; --accent:#83c2ff; --warn:#ffb2aa; color-scheme:dark;
}
.excerpt-editor::backdrop { background:#14243899 }
.excerpt-editor[open], .excerpt-editor section { display:flex; flex-direction:column }
.excerpt-editor * { box-sizing:border-box }
.excerpt-editor [hidden] { display:none !important }
.excerpt-editor nav { display:none }
.excerpt-editor :is(header,footer,.ex-label,.ex-row) {
  display:flex; align-items:center; gap:6px; flex-wrap:wrap;
}
.excerpt-editor :is(header,footer,.ex-label) { justify-content:space-between; gap:8px }
.excerpt-editor header, .excerpt-editor footer { padding:10px 16px }
.excerpt-editor h2, .excerpt-editor h3 { margin:0; font-size:18px; line-height:1.3; color:var(--ink) }
.excerpt-editor h3 { font-size:14px }
.excerpt-editor button, .excerpt-editor select, .excerpt-editor input[type=number] {
  font:inherit; color:var(--ink); background:var(--paper); border:1px solid var(--line);
  padding:5px 8px; border-radius:7px; min-height:34px; min-width:32px; margin:0;
}
.excerpt-editor button { cursor:pointer; font-weight:600; line-height:1.1; touch-action:manipulation }
.excerpt-editor button:disabled { opacity:.46; cursor:default }
.excerpt-editor button:is(:hover:not(:disabled),[aria-pressed=true]) {
  color:var(--accent); background:var(--active); border-color:var(--accent);
}
.excerpt-editor button[data-el=build] { color:white !important; background:#155f9d !important; border-color:#155f9d }
.excerpt-editor :focus-visible { outline:3px solid #d8871c; outline-offset:1px }
.excerpt-editor label { display:flex; align-items:center; gap:4px; white-space:nowrap; font-size:13px }
.excerpt-editor input[type=number] { width:64px }
.excerpt-editor main {
  display:grid; grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);
  flex:1; min-height:0; border-block:1px solid var(--line); gap:1px; background:var(--line);
}
.excerpt-editor section { min-width:0; min-height:0; background:var(--paper); gap:8px; padding:10px 14px }
.excerpt-editor .ex-label { flex-wrap:nowrap; color:var(--muted); font-size:13px }
.excerpt-editor .ex-label span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.excerpt-editor .ex-label h3 { flex-shrink:0 }
.excerpt-editor .ex-tools { min-height:38px }
.excerpt-editor [data-el=tip], .excerpt-editor [role=status] {
  flex:1 1 140px; color:var(--muted); font-size:13px; overflow-wrap:anywhere;
}
.excerpt-editor [role=status] { max-height:12dvh; overflow:auto }
.excerpt-editor [role=status][data-warn=true] { color:var(--warn) }
.excerpt-editor .ex-tray {
  overflow:auto; flex:1; min-height:0; border-radius:8px; background:var(--tray);
  display:flex; padding:17px; overscroll-behavior:contain; position:relative;
}
.excerpt-editor .ex-empty { margin:auto; text-align:center; color:var(--muted); max-width:24ch }
.excerpt-editor :is(.ex-frame,.ex-paper) {
  position:relative; margin:auto; flex:none; background:white; box-shadow:0 2px 10px #0e203332;
  user-select:none; -webkit-user-select:none;
}
.excerpt-editor .ex-frame { touch-action:none; cursor:crosshair }
.excerpt-editor .ex-frame.pan { cursor:grab }
.excerpt-editor canvas { display:block; width:100%; height:100% }
.excerpt-editor button.ex-suggestion {
  position:absolute; background:#18986018; border:2px dashed #087844; color:#054829;
  min-height:0; padding:0; text-align:left; z-index:2;
}
.excerpt-editor button.ex-suggestion:hover:not(:disabled) { background:#18986033; border-color:#087844 }
.excerpt-editor .ex-suggestion b { background:#087844; color:white; padding:2px 6px; border-radius:4px }
.excerpt-editor .pan .ex-suggestion { pointer-events:none }
.ex-exclude .ex-frame .ex-clip { outline-color:#b72222; background:#ed28282b }
.ex-exclude .ex-frame .ex-clip.ex-selected { outline-color:#a01313; background:#ed282846 }
.ex-exclude .ex-frame .ex-clip b { background:#a01313 }
.ex-exclude .ex-frame .ex-clip i::before { border-color:#a01313 }
.excerpt-editor .ex-clip {
  position:absolute; outline:2px solid #1875bb; cursor:move; background:#3a95eb15;
}
.excerpt-editor .ex-clip.ex-selected { outline:2px solid #0069cd; background:#3a95eb29; z-index:1 }
.excerpt-editor .ex-clip b {
  position:absolute; left:2px; top:2px; padding:1px 5px; background:#155f9d; color:white;
  font:600 12px/16px system-ui; border-radius:5px; pointer-events:none;
}
.excerpt-editor .ex-clip i {
  position:absolute; width:22px; height:22px; transform:translate(-50%,-50%); display:grid; place-items:center;
}
.excerpt-editor .ex-clip i::before {
  content:''; width:10px; height:10px; border-radius:50%; background:white;
  border:2px solid #0069cd; box-shadow:0 1px 3px #08243955;
}
.excerpt-editor .ex-paper .ex-clip { cursor:pointer; background:white; outline:1px dashed #a5b5c7 }
.excerpt-editor .ex-paper .ex-clip.ex-selected { outline:2px solid #0069cd }
.excerpt-editor .ex-paper .ex-clip img { display:block; width:100%; height:100%; pointer-events:none }
.excerpt-editor .ex-paper .ex-clip b { left:-12px; top:-5px }
.excerpt-editor .ex-paper .ex-empty { position:relative; top:36%; font-size:13px }
.excerpt-editor .ex-paper .ex-clip:focus-visible { outline:3px solid #d8871c }
@media (max-width:900px) {
  dialog.excerpt-editor { width:100vw; height:100dvh; border:none; border-radius:0; font-size:13px }
  .excerpt-editor nav { display:flex; gap:5px; padding:0 10px 8px }
  .excerpt-editor nav button { flex:1 }
  .excerpt-editor main { grid-template-columns:100% }
  .excerpt-editor[data-view=source] .ex-preview, .excerpt-editor[data-view=preview] .ex-source { display:none }
  .excerpt-editor section { padding:8px 10px }
  .excerpt-editor header, .excerpt-editor footer { padding:8px 10px }
  .excerpt-editor h2 { font-size:16px }
  .excerpt-editor .ex-row { gap:4px }
  .excerpt-editor :is(button,select,input[type=number]) { padding:5px 6px; min-width:29px }
  .excerpt-editor footer .ex-row { margin-left:auto }
}
@media (max-height:510px) {
  .excerpt-editor h2, .excerpt-editor .ex-label, .excerpt-editor [data-el=tip] { display:none }
  .excerpt-editor header, .excerpt-editor footer, .excerpt-editor section { padding:4px 8px }
  .excerpt-editor [role=status]:empty { display:none }
}
`;
