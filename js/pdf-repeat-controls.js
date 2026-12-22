// The score owns playback order. Only the PDF destinations change.
// Ranges are inclusive and one-based, including each pass through a repeat.
export function correctedOrder(written, edits, limit) {
  let offset = 0, index = 0;
  return written.map((measure, i) => {
    const edit = edits[index], n = i + 1;
    if (edit && n >= edit.from) {
      const box = edit.first === null ? null : edit.first + n - edit.from;
      if (n === edit.through) {
        // Older saves changed only the selected bars. Keep those changes local
        // until the player edits them. A missing passage consumes no PDF bars.
        if (!edit.local) offset = box === null ? offset - (n - edit.from + 1) : box - measure;
        index++;
      }
      return box;
    }
    const box = measure + offset;
    return box >= 1 && box <= limit ? box : null;
  });
}

// Never reinterpret an existing attachment on load. Trust optional range
// boundaries only when they reproduce the complete saved order.
export function readCorrections(written, mapping, saved, limit) {
  if (!mapping || mapping.every((n,i) => n === written[i])) return [];
  let end = 0;
  if (Array.isArray(saved) && saved.length <= written.length && saved.every(edit => {
    if (!edit || !Number.isInteger(edit.from) || !Number.isInteger(edit.through) ||
        edit.from <= end || edit.through < edit.from || edit.through > written.length ||
        (edit.first !== null && (!Number.isInteger(edit.first) || edit.first < 1 ||
          edit.first + edit.through - edit.from > limit))) return false;
    end = edit.through;
    return true;
  })) {
    const edits = saved.map(({from, through, first, local}) => ({from, through, first, ...(local && {local:true})}));
    if (correctedOrder(written, edits, limit).every((n,i) => n === mapping[i])) return edits;
  }
  const edits = [];
  mapping.forEach((first,i) => {
    if (first === written[i]) return;
    const last = edits.at(-1);
    if (last?.through === i && (last.first === null ? first === null : first === last.first + i + 1 - last.from))
      last.through++;
    else edits.push({from:i+1, through:i+1, first, local:true});
  });
  return edits;
}

// A new selection replaces only the overlapping portion of existing edits.
// Editing a row replaces that row in full, even if the new range is shorter.
export function replaceCorrection(edits, change, editing) {
  const next = [change];
  for (const edit of edits) {
    if (edit === editing) continue;
    if (edit.through < change.from || edit.from > change.through) next.push(edit);
    else {
      if (edit.from < change.from) next.push({...edit, through:change.from-1});
      if (edit.through > change.through) next.push({...edit, from:change.through+1,
        first:edit.first === null ? null : edit.first + change.through + 1 - edit.from});
    }
  }
  return next.sort((a,b) => a.from - b.from);
}

const range = (a,b) => a === b ? String(a) : a + '–' + b;

export function initRepeatControls({current, marked, apply, viewButton, begin, finish, notation, revealPdf}) {
  const get = id => document.getElementById('pdf-' + id);
  const panel = get('order'), from = get('from'), through = get('through'), first = get('first');
  const gap = get('unmap'), submit = get('apply-range'), status = get('order-status');
  const label = n => first.options[n-1]?.text ?? String(n);
  const pdfRange = edit => edit.first === null ? 'No PDF' :
    'PDF ' + range(label(edit.first),label(edit.first + edit.through - edit.from));
  let written = [], edits = [], mapping = [], editing;

  // Keep the reader interactive. The temporary split never owns the saved view.
  const stage = get('view').parentElement, pages = get('pages'), scroll = get('scroll');
  stage.prepend(panel);
  let previousScroll, focusEnd = false, frame;
  const active = () => !panel.hidden;
  function labelBoxes(enabled) {
    for (const box of pages.querySelectorAll('button[data-measure]')) {
      if (enabled) {
        box.dataset.seekLabel ??= box.getAttribute('aria-label');
        box.setAttribute('aria-label','Start PDF range at measure ' + label(Number(box.dataset.measure)));
      } else if (box.dataset.seekLabel) {
        box.setAttribute('aria-label',box.dataset.seekLabel);
        delete box.dataset.seekLabel;
      }
    }
  }
  function clearPreview() {
    cancelAnimationFrame(frame);
    stage.querySelectorAll('.pdf-repeat-bar').forEach(el => el.remove());
    pages.querySelectorAll('.pdf-repeat-selected').forEach(el => el.classList.remove('pdf-repeat-selected'));
  }
  function drawPreview(reveal = true) {
    if (!active()) return;
    clearPreview();
    const change = draft(), count = change.through - change.from + 1;
    if (count <= 0) return;
    const bars = written.slice(change.from-1,change.through);
    const focus = focusEnd ? bars.at(-1) : bars[0];
    const layout = notation(new Set(bars));
    if (layout) {
      const {root, pane, boxes} = layout;
      let selected;
      for (const [number, box] of boxes) {
        const mark = document.createElement('div');
        mark.className = 'pdf-repeat-bar';
        mark.setAttribute('aria-hidden','true');
        mark.dataset.bar = number;
        Object.assign(mark.style,{left:box.x+'px',top:box.y+'px',width:box.width+'px',height:box.height+'px'});
        root.append(mark);
        if (number === focus) selected = mark;
      }
      if (reveal && selected) {
        const target = selected.getBoundingClientRect(), area = pane.getBoundingClientRect();
        const top = area.top + pane.clientTop, left = area.left + pane.clientLeft;
        if (target.top < top || target.bottom > top + pane.clientHeight) pane.scrollTop += target.top - top - 10;
        if (target.left < left || target.right > left + pane.clientWidth) pane.scrollLeft += target.left - left - 10;
      }
    }
    if (change.first === null || change.first + count - 1 > first.length) return;
    for (const box of pages.querySelectorAll('button[data-measure]')) {
      const n = Number(box.dataset.measure);
      if (n >= change.first && n < change.first + count) box.classList.add('pdf-repeat-selected');
    }
    if (reveal) revealPdf(change.first + (focusEnd ? count-1 : 0));
  }
  // A reflow can replace the engraving after the selectors have changed.
  function refresh() {
    if (!active()) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => drawPreview());
  }
  function close(restore = true) {
    if (!active()) return;
    panel.hidden = true;
    stage.classList.remove('pdf-correcting');
    viewButton.disabled = false;
    labelBoxes(false);
    clearPreview();
    document.removeEventListener('keydown',escape);
    if (restore) {
      finish();
      scroll.scrollTo(previousScroll.left, previousScroll.top);
    }
  }
  function escape(event) {
    if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector(':popover-open,dialog[open]')) close();
  }
  for (const id of ['btn-scores','btn-play','play-pause-button']) {
    document.getElementById(id)?.addEventListener('click',() => close(),true);
  }
  function chooseBox(number) {
    if (!active()) return false;
    gap.checked = false;
    first.value = String(number);
    status.textContent = '';
    focusEnd = false;
    preview(false);
    return true;
  }

  function reset(route = [], order, saved, passes = []) {
    close(false);
    written = route;
    mapping = order || route;
    edits = readCorrections(written, mapping, saved, get('measure').length);
    editing = null;
    if (!route.length) {
      for (const picker of [from,through,first]) picker.replaceChildren();
      return;
    }
    const options = Array.from(get('measure').options);
    const counts = new Map();
    for (const o of options) counts.set(o.text, (counts.get(o.text) || 0) + 1);
    first.replaceChildren(...options.map(o => new Option(counts.get(o.text) > 1 ?
      o.text + ' (box ' + o.value + ')' : o.text,o.value)));
    const expanded = written.some((n,i) => options[n-1]?.text !== String(i+1));
    get('order-count').hidden = !expanded;
    for (const picker of [from,through]) picker.replaceChildren(...written.map((n,i) => {
      const pass = passes[i] > 1 ? ', pass ' + passes[i] : '';
      const detail = pass || options[n-1]?.text !== String(i+1) ? ' (bar ' + (options[n-1]?.text ?? n) + pass + ')' : '';
      return new Option((i+1) + detail, i+1);
    }));
  }
  function describe(index) {
    if (!written.length) return;
    const box = mapping[index];
    get('target').textContent = 'Playback measure ' + from.options[index].text +
      (box == null ? ' · No PDF highlight' : ' · PDF measure ' + label(box) + (marked(box) ? '' : ' (unmarked)'));
  }
  function draft() {
    return {from:Number(from.value), through:Number(through.value), first:gap.checked ? null : Number(first.value)};
  }
  function preview(reveal = true) {
    const change = draft(), end = change.first + change.through - change.from;
    const invalid = change.through < change.from || (!gap.checked && end > first.length);
    first.disabled = gap.checked;
    get('last').textContent = invalid || gap.checked ? '—' : label(end);
    submit.disabled = invalid;
    let text;
    if (invalid) text = change.through < change.from ? 'Choose an end at or after the start.' :
      'This range goes past the last PDF measure. Shorten it or choose an earlier PDF measure.';
    else {
      const next = replaceCorrection(edits,change,editing);
      const order = correctedOrder(written,next,first.length);
      const i = change.through;
      const changed = order.some((n,j) => n !== mapping[j]);
      submit.disabled = !changed && !editing;
      text = gap.checked ? 'No highlight here.' : 'Later measures shift automatically.';
      if (i < order.length) {
        text += ' Next, digital measure ' + (i+1) +
          (order[i] === null ? ' will have no PDF highlight.' : ' will show PDF measure ' + label(order[i]) + '.');
      }
      if (!gap.checked && order.slice(change.from-1,i).some(n => !marked(n)))
        text += ' Some selected PDF measures still need boxes.';
      if (order.some((n,j) => j >= i && n === null && mapping[j] !== null))
        text += ' Later measures outside the PDF range will have no highlight.';
      if (submit.disabled) text = 'Choose a digital range, then click its first measure on the PDF or select it above.';
      else if (edits.some(e => e !== editing && e.from <= change.through && e.through >= change.from))
        text += ' This replaces the overlapping part of a saved correction.';
    }
    get('order-preview').textContent = text;
    get('order-preview').classList.toggle('invalid',invalid);
    drawPreview(reveal);
  }
  function select(index, edit = null, suggested) {
    editing = edit;
    focusEnd = false;
    from.value = String(index+1);
    through.value = String(edit?.through ?? index+1);
    gap.checked = suggested == null && (edit ? edit.first : mapping[index]) === null;
    first.value = String(suggested ?? edit?.first ?? mapping[index] ?? 1);
    submit.textContent = edit ? 'Save changes' : 'Apply correction';
    get('cancel-edit').hidden = !edit;
    status.textContent = '';
    preview();
  }
  function render() {
    describe(current());
    get('order-saved').hidden = !edits.length;
    get('restore-order').hidden = !edits.length;
    if (!edits.length) get('order-saved').open = false;
    const list = get('corrections');
    list.replaceChildren();
    for (const edit of edits) {
      const item = document.createElement('li');
      const name = 'Digital ' + range(edit.from,edit.through) + ' → ' + pdfRange(edit);
      const description = document.createElement('span');
      description.textContent = name;
      item.append(description);
      for (const action of ['Edit','Remove']) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = action;
        button.setAttribute('aria-label',action + ' ' + name);
        button.onclick = () => {
          if (action === 'Edit') {
            select(edit.from-1,edit);
            get('order-saved').open = false;
            panel.scrollTop = 0;
            from.focus();
          } else {
            commit(edits.filter(row => row !== edit),'Correction removed.');
            get('order-done').focus();
          }
        };
        item.append(button);
      }
      list.append(item);
    }
  }
  function commit(next, notice) {
    mapping = correctedOrder(written,next,first.length);
    edits = mapping.every((n,i) => n === written[i]) ? [] : next;
    apply(mapping, edits.length > 0);
    labelBoxes(true);
    render();
    select(current());
    status.textContent = notice;
  }
  from.onchange = () => {
    const index = from.selectedIndex;
    focusEnd = false;
    through.value = from.value;
    first.value = String(mapping[index] ?? 1);
    gap.checked = false;
    status.textContent = '';
    preview();
  };
  through.onchange = first.onchange = gap.onchange = event => {
    focusEnd = event.target === through;
    status.textContent = '';
    preview();
  };
  submit.onclick = () => {
    const change = draft();
    commit(replaceCorrection(edits,change,editing),
      'Applied Digital ' + range(change.from,change.through) + ' → ' + pdfRange(change) + '.');
  };
  get('cancel-edit').onclick = () => select(current());
  get('restore-order').onclick = () => {
    if (window.confirm('Remove all repeat and ending corrections? Your PDF boxes and note positions will stay.'))
      commit([], 'Automatic highlighting restored.');
  };
  get('order-done').onclick = () => close();
  return {
    reset, describe, active, close, chooseBox, refresh,
    data:() => edits.length ? edits : undefined,
    open(index = current(), suggested) {
      if (active()) return;
      previousScroll = {left:scroll.scrollLeft,top:scroll.scrollTop};
      panel.hidden = false;
      stage.classList.add('pdf-correcting');
      viewButton.disabled = true;
      get('order-saved').open = false;
      document.addEventListener('keydown',escape);
      begin();
      labelBoxes(true);
      render();
      select(index,null,suggested);
      if (suggested != null) status.textContent = 'PDF measure ' + label(suggested) +
        ' has no matching music. Check the digital measure before applying.';
      panel.scrollTop = 0;
      refresh();
      from.focus({preventScroll:true});
    }
  };
}
