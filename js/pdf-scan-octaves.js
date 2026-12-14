// Use only on the working copy of a newly generated Audiveris score.
// Unclosed shifts can break rendering. Never guess an end or transpose notes.
export function repairScanOctaves(xml) {
  const original={xml,warning:''};
  if (!xml.includes('octave-shift')) return original;
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if (doc.documentElement.localName!=='score-partwise' || doc.querySelector('parsererror')) return original;

  const affected=new Set();
  for (const part of doc.querySelectorAll('score-partwise > part')) {
    // Look backwards. If competing starts share a possible stop, leave
    // them alone. Only starts with no possible ending are safe to remove.
    const stops=new Set(), dangling=[];
    const shifts=part.querySelectorAll('measure > direction > direction-type > octave-shift');
    for (const shift of [...shifts].reverse()) {
      const direction=shift.parentElement.parentElement;
      const staff=direction.querySelector('staff')?.textContent.trim() || '1';
      const key=staff+'/'+(shift.getAttribute('number') || '1');
      const type=shift.getAttribute('type');
      if (type==='stop') stops.add(key);
      else if ((type==='up' || type==='down') && !stops.has(key)) dangling.push(shift);
    }
    for (const shift of dangling.reverse()) {
      const group=shift.parentElement, direction=group.parentElement;
      affected.add(direction.parentElement.getAttribute('number') || '?');
      shift.remove();
      if (!group.childElementCount) group.remove();
      // Preserve any words, dynamics, tempo or other instructions at this position.
      if ([...direction.children].every(el=>['staff','voice','offset'].includes(el.localName))) direction.remove();
    }
  }
  if (!affected.size) return original;
  const labels=[...affected].slice(0,5).join(', ')+(affected.size>5?'…':'');
  const where=(affected.size===1?'measure ':'measures ')+labels;
  return {xml:new XMLSerializer().serializeToString(doc),
    warning:'Ignored octave markings without an end in '+where+'. Check the pitches there.'};
}
