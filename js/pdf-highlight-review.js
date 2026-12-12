import {suggestedPositions} from './pdf-audiveris.js';
import {renderReferenceStaff} from './pdf-reference-staff.js';
// Review is a private draft until Save. The crop comes from the attached PDF itself.
export function highlightReview(dialog) {
  const get = name => dialog.querySelector('[data-field="'+name+'"]');
  const bar = get('bar'), attack = get('attack'), picture = get('picture'), markers = get('markers');
  const status = get('status'), next = get('missing');
  const autoSuggest = get('auto-suggest');
  const previousBar = get('previous-bar'), nextBar = get('next-bar');
  const referenceStaff = get('reference-staff');
  let draft, renderId = 0, task;
  let preview = null, displayedNotes = null;
  function stopRender() { renderId++; task?.cancel(); task = null; }
  function update(selected = Math.max(0,attack.selectedIndex)) {
    const row = draft.rows[bar.selectedIndex];
    const points = row.points;
    attack.replaceChildren(...points.map((p,i)=>new Option([i+1,row.labels.get(p.t),p.x===null?'missing':''].filter(Boolean).join(' · '),i)));
    attack.selectedIndex = Math.min(selected,points.length-1);
    const notes = row.referenceNotes.get(points[attack.selectedIndex]?.t);
    if (notes!==displayedNotes) {
      renderReferenceStaff(referenceStaff,notes);
      displayedNotes=notes;
    }
    markers.replaceChildren();
    for (const [i,p] of points.entries()) {
      if (p.x===null) continue;
      const tick = document.createElement('i');
      tick.style.left = p.x*100+'%';
      tick.classList.toggle('selected',i===attack.selectedIndex);
      markers.append(tick);
    }
    previousBar.disabled = bar.selectedIndex===0;
    nextBar.disabled = bar.selectedIndex===draft.rows.length-1;
    const missingHere = points.filter(p=>p.x===null).length;
    const missing = draft.missing;
    const notice = row.needsReview ? 'Check this measure against the print. The export and score differ. ' : '';
    status.textContent = notice + (missing
      ? missing+' missing '+(missing===1?'position':'positions')+' across this review ('+missingHere+' in this measure). You can save now. The vertical cursor skips unplaced notes. The horizontal guide appears in boxed measures when “Measure box and beat line” is on.'
      : 'Every attack has a position. Check the marks before saving.');
    next.disabled = !missing;
    const options = suggestedPositions(points, attack.selectedIndex);
    if (autoSuggest.checked && preview === null && options.length) preview = 0;
    const suggest = get('suggest'), accept = get('accept');
    suggest.hidden = !options.length || (preview !== null && options.length === 1);
    suggest.textContent = preview === null ? 'Suggest a position' : 'Next suggestion';
    accept.hidden = preview === null;
    if (preview !== null) {
      const tick = document.createElement('i');
      tick.style.left = 100*options[preview]+'%';
      tick.className = 'suggestion';
      markers.append(tick);
      status.textContent = notice+'Suggestion '+(preview+1)+' of '+options.length+' · '+missing+' missing ('+missingHere+' in this measure). Click the printed note or choose Use suggestion.';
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
  function place(x, advanceIfMissing = false) {
    preview = null;
    const point = draft.rows[bar.selectedIndex].points[attack.selectedIndex];
    const filledGap = point.x===null && x!==null;
    if (x===null && point.x!==null) draft.missing++;
    if (filledGap) draft.missing--;
    point.x=x;
    if (advanceIfMissing && filledGap && draft.missing) selectNextMissing();
    else update();
  }
  picture.onclick = e => {
    if (!e.detail) return;
    const bounds = picture.getBoundingClientRect();
    const x = Math.max(0,Math.min(1,(e.clientX-bounds.left)/bounds.width));
    place(x, get('auto-next-missing').checked);
  };
  get('slider').oninput = e => place(Number(e.target.value));
  get('clear').onclick = () => place(null);
  autoSuggest.onchange = () => { preview=null; update(); };
  get('suggest').onclick = () => {
    const options = suggestedPositions(draft.rows[bar.selectedIndex].points, attack.selectedIndex);
    preview = preview === null ? 0 : (preview+1)%options.length;
    update();
  };
  get('accept').onclick = () => place(suggestedPositions(draft.rows[bar.selectedIndex].points, attack.selectedIndex)[preview]);
  attack.onchange = () => { preview=null; update(); };
  bar.onchange = () => { preview=null; update(0); showBar(); };
  function stepMeasure(offset) {
    const index = bar.selectedIndex+offset;
    if (index<0 || index>=bar.length) return;
    const focused = document.activeElement;
    bar.selectedIndex=index;
    bar.onchange();
    if (focused===previousBar && previousBar.disabled) nextBar.focus();
    if (focused===nextBar && nextBar.disabled) previousBar.focus();
  }
  previousBar.onclick = () => stepMeasure(-1);
  nextBar.onclick = () => stepMeasure(1);
  dialog.onkeydown = event => {
    if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest('input,select')) return;
    event.preventDefault();
    event.stopPropagation();
    stepMeasure(event.key==='ArrowLeft' ? -1 : 1);
  };
  function selectNextMissing() {
    preview = null;
    const current = bar.selectedIndex;
    for (let offset=0; offset<=draft.rows.length; offset++) {
      const index = (current+offset)%draft.rows.length;
      const start = offset===0 ? attack.selectedIndex+1 : 0;
      const points = draft.rows[index].points;
      for (let i=start; i<points.length; i++) {
        if (points[i].x!==null) continue;
        bar.selectedIndex=index;
        update(i);
        if (index!==current) showBar();
        return;
      }
    }
  }
  next.onclick = selectNextMissing;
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
    preview=null; draft={rows,pdf,save,missing:rows.reduce((sum,r)=>sum+r.points.filter(p=>p.x===null).length,0)};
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
