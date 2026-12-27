// Pane layout adapted from Guitar Trainer Studio d4de906 (AGPL-3.0).
export function initPdfViewLayout(chooseView, resizeNotation) {
  const stage = document.getElementById('score-stage');
  const native = document.getElementById('music-area');
  const view = document.getElementById('pdf-view');
  const divider = document.getElementById('pdf-divider');
  const button = document.getElementById('pdf-toggle');
  const menu = document.getElementById('pdf-view-menu');
  const choices = menu.querySelectorAll('[data-view]');
  let displayed, selected, share = 50, drag;
  let layoutFrame, layoutTimer;

  // The PDF zoom row can wrap. Keep the keyboard shortcut above it or
  // on the notation side when the PDF pane is too narrow for the button.
  new ResizeObserver(([{target}]) => {
    stage.style.setProperty('--pdf-zoom-height', target.offsetHeight + 'px');
    stage.classList.toggle('narrow-pdf', target.offsetWidth > 0 && target.offsetWidth < 160);
  }).observe(view.querySelector('.pdf-zoom-control'));

  button.onclick = () => {
    hideToolbarPanels(true);
    const rect = button.getBoundingClientRect();
    menu.style.left = rect.left + 'px';
    menu.style.top = rect.bottom + 'px';
  };
  for (const choice of choices) {
    choice.onclick = () => {
      menu.hidePopover();
      chooseView(choice.dataset.view);
      button.focus({preventScroll:true});
    };
  }
  function cancelLayout() {
    cancelAnimationFrame(layoutFrame);
    clearTimeout(layoutTimer);
    layoutFrame = layoutTimer = undefined;
  }
  function scheduleLayout(keyboard) {
    cancelLayout();
    // Single line and authored rows already scroll by measure. Keep their
    // existing width handling, including immediate SVG reuse for Single line.
    if (native.classList.contains('measure-scroll')) {
      resizeNotation();
      return;
    }
    function finish() {
      layoutFrame = layoutTimer = undefined;
      if (drag) drag.pendingLayout = true;
      else resizeNotation();
    }
    // Paint the resized panes with the current SVG before synchronous Auto-fit
    // engraving. Resolve the current width and playing visit only at that point.
    // A series of arrow keys needs just one engraving at the settled width.
    if (keyboard) layoutTimer = setTimeout(finish, 120);
    else layoutFrame = requestAnimationFrame(() => {
      layoutFrame = requestAnimationFrame(finish);
    });
  }
  function setShare(value, keyboard = false) {
    const next = Math.max(20, Math.min(80, Math.round(value)));
    if (share === next) return;
    share = next;
    stage.style.setProperty('--notation-share', share + 'fr');
    stage.style.setProperty('--pdf-share', (100 - share) + 'fr');
    divider.setAttribute('aria-valuenow', String(share));
    divider.setAttribute('aria-valuetext', share + '% notation');
    scheduleLayout(keyboard);
  }
  function endDrag() {
    if (!drag) return;
    const {id, pendingLayout} = drag;
    drag = null;
    divider.classList.remove('dragging');
    divider.style.removeProperty('transform');
    if (divider.hasPointerCapture(id)) divider.releasePointerCapture(id);
    if (pendingLayout) scheduleLayout(false);
  }
  function draggedShare(x) {
    return Math.max(20, Math.min(80, share + 100 * (x - drag.x) / drag.width));
  }
  divider.onpointerdown = event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    drag = {id:event.pointerId, x:event.clientX, width:native.offsetWidth + view.offsetWidth};
    divider.setPointerCapture(event.pointerId);
    divider.classList.add('dragging');
  };
  divider.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    divider.style.transform = 'translateX(' + (draggedShare(event.clientX) - share) * drag.width / 100 + 'px)';
  };
  divider.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    const next = draggedShare(event.clientX);
    endDrag();
    setShare(next);
  };
  divider.onlostpointercapture = divider.onpointercancel = endDrag;
  divider.onkeydown = event => {
    const values = {ArrowLeft:share - 5, ArrowRight:share + 5, Home:20, End:80};
    if (!Object.hasOwn(values, event.key)) return;
    event.preventDefault();
    setShare(values[event.key], true);
  };
  return (mode, readingMode = mode) => {
    if (selected !== readingMode) {
      selected = readingMode;
      for (const choice of choices) {
        choice.setAttribute('aria-pressed', String(choice.dataset.view === selected));
      }
    }
    if (displayed === mode) return;
    displayed = mode;
    endDrag();
    cancelLayout();
    button.hidden = !mode;
    if (!mode && menu.matches(':popover-open')) menu.hidePopover();
    native.inert = mode === 'pdf';
    view.hidden = mode !== 'pdf' && mode !== 'split';
    divider.hidden = mode !== 'split';
    stage.classList.toggle('pdf-split', mode === 'split');
    if (mode && !native.inert) resizeNotation();
  };
}
