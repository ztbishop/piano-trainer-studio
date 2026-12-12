import {suggestedPositions} from './pdf-audiveris.js';
// Review is a private draft until Save. The crop comes from the attached PDF itself.
export function highlightReview(dialog) {
  const get = name => dialog.querySelector('[data-field="'+name+'"]');
  const bar = get('bar'), attack = get('attack'), picture = get('picture'), markers = get('markers');
  const status = get('status'), next = get('missing');
  let draft, renderId = 0, task;
  let preview = null;
  function stopRender() { renderId++; task?.cancel(); task = null; }
  function update() {
    const row = draft.rows[bar.selectedIndex];
    const points = row.points;
    const selected = Math.max(0,attack.selectedIndex);
    attack.replaceChildren(...points.map((p,i)=>new Option([i+1,row.labels.get(p.t),p.x===null?'missing':''].filter(Boolean).join(' · '),i)));
    attack.selectedIndex = Math.min(selected,points.length-1);
    markers.replaceChildren();
    for (const [i,p] of points.entries()) {
      if (p.x===null) continue;
      const tick = document.createElement('i');
      tick.style.left = p.x*100+'%';
      tick.classList.toggle('selected',i===attack.selectedIndex);
      markers.append(tick);
    }
    const missing = draft.rows.reduce((sum,r)=>sum+r.points.filter(p=>p.x===null).length,0);
    const notice = row.needsReview ? 'Check this measure against the print. The export and score differ. ' : '';
    status.textContent = notice + (missing ? missing+' missing. You can save now. Unplaced notes use the usual guide.' : 'Every attack has a position. Check the marks before saving.');
    next.disabled = !missing;
    const options = suggestedPositions(points, attack.selectedIndex);
    const suggest = get('suggest'), accept = get('accept');
    suggest.hidden = !options.length || (preview !== null && options.length === 1);
    suggest.textContent = preview === null ? 'Suggest a position' : 'Next suggestion';
    accept.hidden = preview === null;
    if (preview !== null) {
      const tick = document.createElement('i');
      tick.style.left = 100*options[preview]+'%';
      tick.className = 'suggestion';
      markers.append(tick);
      status.textContent = 'Suggestion '+(preview+1)+' of '+options.length+'. Check the dashed line against the printed note.';
    } else if (points[attack.selectedIndex]?.x === null && !options.length) {
      status.textContent += ' No matching printed position is available here. Click the note or leave it open.';
    }
    get('slider').value = preview === null ? (points[attack.selectedIndex]?.x ?? 0.5) : options[preview];
  }
  async function showBar() {
    stopRender();
    const id = renderId, {box} = draft.rows[bar.selectedIndex];
    picture.disabled = true;
    try {
      const pg = await draft.pdf.getPage(box.page);
      if (id!==renderId) return;
      const base = pg.getViewport({scale:1});
      const scale = Math.min(1400/(box.w*base.width),700/(box.h*base.height));
      const vp = pg.getViewport({scale});
      const canvas = picture.querySelector('canvas');
      canvas.width = Math.max(1,Math.round(vp.width*box.w));
      canvas.height = Math.max(1,Math.round(vp.height*box.h));
      picture.style.setProperty('--crop-ratio',canvas.width/canvas.height);
      task = pg.render({canvas,viewport:vp,transform:[1,0,0,1,-vp.width*box.x,-vp.height*box.y]});
      await task.promise;
      if (id===renderId) picture.disabled=false;
    } catch (error) { if (id===renderId) status.textContent='Could not display this measure. '+error.message; }
  }
  function place(x) {
    preview = null;
    draft.rows[bar.selectedIndex].points[attack.selectedIndex].x=x;
    update();
  }
  picture.onclick = e => {
    if (!e.detail) return;
    const bounds = picture.getBoundingClientRect();
    place(Math.max(0,Math.min(1,(e.clientX-bounds.left)/bounds.width)));
  };
  get('slider').oninput = e => place(Number(e.target.value));
  get('clear').onclick = () => place(null);
  get('suggest').onclick = () => {
    const options = suggestedPositions(draft.rows[bar.selectedIndex].points, attack.selectedIndex);
    preview = preview === null ? 0 : (preview+1)%options.length;
    update();
  };
  get('accept').onclick = () => place(suggestedPositions(draft.rows[bar.selectedIndex].points, attack.selectedIndex)[preview]);
  attack.onchange = () => { preview=null; update(); };
  bar.onchange = () => { preview=null; attack.selectedIndex=0; update(); showBar(); };
  next.onclick = () => {
    preview = null;
    const pending = draft.rows.flatMap((r,b)=>r.points.map((p,i)=>({b,i,x:p.x}))).filter(p=>p.x===null);
    const p = pending.find(p=>p.b>bar.selectedIndex || (p.b===bar.selectedIndex && p.i>attack.selectedIndex)) || pending[0];
    bar.selectedIndex=p.b; update(); attack.selectedIndex=p.i; update(); showBar();
  };
  get('cancel').onclick = () => dialog.close();
  get('enabled').onchange = e => { for (const row of draft.rows) row.enabled=e.target.checked; };
  get('save').onclick = () => {
    for (const [i,row] of draft.rows.entries()) {
      const xs = row.points.map(p=>p.x).filter(x=>x!==null);
      if (xs.some((x,j)=>j && x<=xs[j-1])) {
        bar.selectedIndex=i; bar.onchange(); status.textContent='Place the attacks from left to right, or clear an uncertain position.'; return;
      }
    }
    draft.save(draft.rows); dialog.close();
  };
  dialog.onclose = () => { stopRender(); draft=null; };
  return (rows,pdf,label,save,startMeasure) => {
    preview=null; draft={rows,pdf,save};
    const skipped=rows.filter(row=>row.skipped).length;
    get('skipped').hidden=!skipped;
    get('skipped').textContent=skipped ? 'Playback skips '+skipped+' of the measures in this review. Check the repeats and endings in your digital score. You can still save the PDF highlights.' : '';
    bar.replaceChildren(...rows.map(r=>new Option(label(r.number)+(r.skipped?' · skipped in playback':'')+(r.needsReview?' · check':''),r.number)));
    if (rows.some(row=>row.number===startMeasure)) bar.value=String(startMeasure);
    const enabled = get('enabled');
    enabled.checked = rows.some(row => row.enabled!==false);
    enabled.indeterminate = enabled.checked && rows.some(row=>row.enabled===false);
    attack.replaceChildren(); update(); dialog.showModal(); showBar();
  };
}
