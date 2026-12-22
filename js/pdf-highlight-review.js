import {suggestedPositions} from './pdf-audiveris.js';
import {renderReferenceStaff} from './pdf-reference-staff.js';
// Review is a private draft until Save. The crop comes from the attached PDF itself.
export function highlightReview(dialog) {
  const get = name => dialog.querySelector('[data-field="'+name+'"]');
  const bar = get('bar'), attack = get('attack'), picture = get('picture'), markers = get('markers');
  const status = get('status'), next = get('missing');
  const warning = get('warning'), slider = get('slider');
  const content = dialog.querySelector('.pdf-review-scroll');
  const placed = get('placed'), undo = get('undo');
  function warn(message) {
    warning.textContent = message;
    placed.hidden = true;
    warning.hidden = false;
  }
  const autoSuggest = get('auto-suggest');
  const previousBar = get('previous-bar'), nextBar = get('next-bar');
  const referenceStaff = get('reference-staff');
  let draft, renderId = 0, task;
  let preview = null, displayedNotes = null;
  function barLabel(row) {
    return draft.label(row.number)+(row.skipped?' · skipped in playback':'')+(row.needsReview?' · check':'')+
      (row.estimated?.size?' · estimated':'');
  }
  function stopRender() { renderId++; task?.cancel(); task = null; }
  function update(selected = Math.max(0,attack.selectedIndex)) {
    placed.hidden = true;
    warning.hidden = true;
    const row = draft.rows[bar.selectedIndex];
    const points = row.points;
    attack.replaceChildren(...points.map((p,i)=>new Option([i+1,row.labels.get(p.t),
      p.x===null?'missing':row.estimated?.has(p.t)?'estimated':''].filter(Boolean).join(' · '),i)));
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
    const empty = draft.fromScore && missing===draft.total;
    get('save').disabled=empty;
    undo.disabled=!draft.history.length;
    const notice = row.needsReview ? 'Check the saved note positions against this printed measure. ' : '';
    status.textContent = notice + (empty ? 'Place at least one note to save. You can fill the rest later.' : missing
      ? missing+' missing '+(missing===1?'position':'positions')+' across this review ('+missingHere+' in this measure). You can save now. The vertical cursor skips unplaced notes. The horizontal guide appears in boxed measures when “Measure box and beat line” is on.'
      : 'No missing positions. Check the marks before saving.');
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
    slider.value = preview === null ? (points[attack.selectedIndex]?.x ?? 0.5) : options[preview];
  }
  async function showBar() {
    stopRender();
    const id = renderId, {box} = draft.rows[bar.selectedIndex];
    picture.disabled = true;
    try {
      const pg = await draft.pdf.getPage(box.page);
      if (id!==renderId) return;
      const base = pg.getViewport({scale:1});
      // Pad short staff previews only. Keep the bar's full horizontal coordinate
      // frame and stop halfway to a known neighboring system.
      const extra = Math.max(0,Math.min(box.h*1.15, .14*base.width/base.height-box.h));
      let top = Math.max(0,box.y-extra/2);
      let bottom = Math.min(1,box.y+box.h+extra/2);
      if (extra>0) {
        for (const {box:other} of draft.rows) {
          if (other.page!==box.page || other.x>=box.x+box.w || other.x+other.w<=box.x) continue;
          if (other.y+other.h<=box.y) top=Math.max(top,(other.y+other.h+box.y)/2);
          if (other.y>=box.y+box.h) bottom=Math.min(bottom,(box.y+box.h+other.y)/2);
        }
      }
      const height = bottom-top;
      const scale = Math.min(1400/(box.w*base.width),700/(height*base.height));
      const vp = pg.getViewport({scale});
      const canvas = picture.querySelector('canvas');
      canvas.width = Math.max(1,Math.round(vp.width*box.w));
      canvas.height = Math.max(1,Math.round(vp.height*height));
      picture.style.setProperty('--crop-ratio',canvas.width/canvas.height);
      task = pg.render({canvas,viewport:vp,transform:[1,0,0,1,-vp.width*box.x,-vp.height*top]});
      await task.promise;
      if (id===renderId) picture.disabled=false;
    } catch (error) { if (id===renderId) status.textContent='Could not display this measure. '+error.message; }
  }
  // Record only the changed point. A slider drag can emit many input events.
  function place(x, clicked = false, drag = null) {
    const row = draft.rows[bar.selectedIndex];
    const index = attack.selectedIndex, point = row.points[index];
    if (x!==null) {
      const left = row.points.findLastIndex((p,i)=>i<index && p.x!==null);
      const right = row.points.findIndex((p,i)=>i>index && p.x!==null);
      let conflict;
      if (left>=0 && x<=row.points[left].x) conflict = 'after attack '+(left+1);
      if (right>=0 && x>=row.points[right].x) conflict = 'before attack '+(right+1);
      if (conflict) {
        slider.value = preview===null ? (point.x ?? .5) : suggestedPositions(row.points,index)[preview];
        warn('Measure '+draft.label(row.number)+' · Place attack '+(index+1)+' '+conflict+'. Position unchanged. You can still save.');
        return;
      }
    }
    const estimated = !!row.estimated?.has(point.t);
    if (x!==point.x || estimated) {
      const last = draft.history.at(-1);
      if (!drag || last?.drag!==drag || last.point!==point) {
        draft.history.push({barIndex:bar.selectedIndex,index,point,x:point.x,estimated,missing:draft.missing,drag});
      } else if (last.x===x && !last.estimated) {
        draft.history.pop();
      }
    }
    preview = null;
    const filledGap = point.x===null && x!==null;
    if (x===null && point.x!==null) draft.missing++;
    if (filledGap) draft.missing--;
    point.x=x;
    if (row.estimated?.delete(point.t)) bar.selectedOptions[0].text=barLabel(row);
    if (clicked && get('auto-next-missing').checked && filledGap && draft.missing) selectNextMissing();
    else update();
    if (clicked) {
      placed.textContent = 'Marked measure '+draft.label(row.number)+', attack '+(index+1)+'. '+
        (draft.missing ? draft.missing+' left.' : 'All placed.');
      placed.hidden = false;
    }
  }
  const placeOnClick = x => place(x, true);
  picture.onclick = e => {
    if (!e.detail) return;
    const bounds = picture.getBoundingClientRect();
    const x = Math.max(0,Math.min(1,(e.clientX-bounds.left)/bounds.width));
    placeOnClick(x);
  };
  slider.onpointerdown = () => { draft.drag = {}; };
  slider.onpointerup = slider.onpointercancel = slider.onchange = () => { if (draft) draft.drag = null; };
  slider.oninput = e => place(Number(e.target.value),false,draft.drag);
  function undoPosition() {
    if (!draft || undo.disabled || content.inert) return;
    const edit = draft.history.pop();
    const changedBar = bar.selectedIndex!==edit.barIndex;
    bar.selectedIndex = edit.barIndex;
    const row = draft.rows[edit.barIndex];
    edit.point.x = edit.x;
    if (edit.estimated) row.estimated.add(edit.point.t);
    bar.selectedOptions[0].text = barLabel(row);
    draft.missing = edit.missing;
    draft.drag = null;
    preview = null;
    update(edit.index);
    if (changedBar) showBar();
    placed.textContent = 'Undid change to measure '+draft.label(row.number)+', attack '+(edit.index+1)+'.';
    placed.hidden = false;
  }
  undo.onclick = undoPosition;
  get('clear').onclick = () => place(null);
  autoSuggest.onchange = () => { preview=null; update(); };
  get('suggest').onclick = () => {
    const options = suggestedPositions(draft.rows[bar.selectedIndex].points, attack.selectedIndex);
    preview = preview === null ? 0 : (preview+1)%options.length;
    update();
  };
  get('accept').onclick = () => placeOnClick(suggestedPositions(draft.rows[bar.selectedIndex].points, attack.selectedIndex)[preview]);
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
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase()==='z') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) undoPosition();
      return;
    }
    if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest('input,select')) return;
    event.preventDefault();
    event.stopPropagation();
    if (!content.inert) stepMeasure(event.key==='ArrowLeft' ? -1 : 1);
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
  dialog.oncancel = event => { if (content.inert) event.preventDefault(); };
  function setSaving(saving) {
    content.inert = saving;
    undo.disabled = saving || !draft?.history.length;
    for (const name of ['enabled','save','cancel']) get(name).disabled = saving;
  }
  get('save').onclick = async () => {
    const review = draft;
    try {
      setSaving(true);
      await review.save(review.rows);
      if (draft===review && dialog.open) dialog.close();
    } catch (error) {
      if (draft===review) warn('Could not save highlights. '+error.message);
    } finally {
      setSaving(false);
    }
  };
  dialog.onclose = () => { stopRender(); draft=null; };
  return (rows,pdf,label,save,startMeasure,summary) => {
    get('summary').textContent=summary ? summary+' ' : '';
    preview=null; draft={rows,pdf,label,save,history:[],fromScore:!!summary,total:rows.reduce((sum,r)=>sum+r.points.length,0),
      missing:rows.reduce((sum,r)=>sum+r.points.filter(p=>p.x===null).length,0)};
    const skipped=rows.filter(row=>row.skipped).length;
    get('skipped').hidden=!skipped;
    get('skipped').textContent=skipped ? 'Playback skips '+skipped+' of the measures in this review. Check the repeats and endings in your digital score. You can still save the PDF highlights.' : '';
    autoSuggest.closest('label').hidden=!rows.some(r=>r.points.some(p=>p.candidates?.length));
    bar.replaceChildren(...rows.map(r=>new Option(barLabel(r),r.number)));
    if (rows.some(row=>row.number===startMeasure)) bar.value=String(startMeasure);
    const enabled = get('enabled');
    enabled.checked = rows.some(row => row.enabled!==false);
    enabled.indeterminate = enabled.checked && rows.some(row=>row.enabled===false);
    attack.replaceChildren(); update(); dialog.showModal();
    content.scrollTop=0;
    showBar();
  };
}
