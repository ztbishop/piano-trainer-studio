// Each page starts a fresh homr transcription. Carry musical context across
// boundaries for checks only. Never rewrite the reader's notes or durations.
export function assemble(pages) {
  const flags = [], seen = new Set(), ties = new Map(), clefs = new Map();
  let out, part, bar = 0, meter, divisions = 1, staffCount, key, previousTime, repeats = 0;
  const block = (page,problem) => ({blocked:page,problem});
  if (!pages.length) return block(1,'Missing music');

  for (const [j,source] of pages.entries()) {
    const page = j+1;
    const warn = (kind,measure=bar) => flags.push({page,measure,kind});
    if (source?.index!==page) return block(page,'Missing or out-of-order page');
    const doc = new DOMParser().parseFromString(source.body,'application/xml');
    const parts = doc.querySelectorAll('score-partwise > part');
    if (doc.querySelector('parsererror') || !parts.length) return block(page,'Invalid MusicXML');
    if (parts.length!==1) return block(page,'Expected one part, found '+parts.length);
    const measures = parts[0].querySelectorAll(':scope > measure');
    if (!measures.length || !parts[0].querySelector('note > pitch')) return block(page,'Empty music');
    const pageStaves = Number(measures[0].querySelector('attributes > staves')?.textContent ?? 1);
    if (staffCount && pageStaves!==staffCount) return block(page,'Incompatible staff count');
    if (seen.has(source.body)) warn('Check duplicate page',bar+1);
    seen.add(source.body);
    if (!out) {
      out = doc;
      part = parts[0];
    }

    for (const [i,measure] of measures.entries()) {
      measure.setAttribute('number',String(++bar));
      if (j && !i) {
        const print = measure.querySelector('print') || doc.createElement('print');
        if (!print.parentNode) measure.prepend(print);
        print.setAttribute('new-page','yes');
      }
      let position = 0, last = 0, extent = 0;
      for (const element of measure.children) {
        const get = (selector,fallback) => element.querySelector(selector)?.textContent ?? fallback;
        if (element.tagName==='attributes') {
          divisions = Number(get('divisions',divisions));
          if (!Number.isFinite(divisions) || divisions<=0) return block(page,'Invalid divisions');
          const count = Number(get('staves',staffCount ?? 1));
          if (!Number.isInteger(count) || count<1 || (staffCount && count!==staffCount))
            return block(page,'Incompatible staff count');
          staffCount = count;
          if (element.querySelector('time')) {
            const time = get('beats')+'/'+get('beat-type');
            if (previousTime && previousTime!==time) warn('Check meter change');
            previousTime = time;
            meter = 4*Number(get('beats'))/Number(get('beat-type'));
            if (!Number.isFinite(meter) || meter<=0) return block(page,'Unsupported meter');
          }
          const fifths = get('fifths',key);
          if (!i && key!==undefined && fifths!==key) warn('Check page key');
          key = fifths;
          for (const clef of element.querySelectorAll('clef')) {
            const staff = clef.getAttribute('number') || '1';
            if (!i && clefs.has(staff) && clefs.get(staff)!==clef.textContent) warn('Check page clef');
            clefs.set(staff,clef.textContent);
          }
        }
        if (element.querySelector('octave-shift[type="down"],octave-shift[type="up"]')) warn('Check octave marking');
        for (const repeat of element.querySelectorAll('repeat')) {
          if (repeat.getAttribute('direction')==='forward') repeats++;
          else if (repeats) repeats--;
          else warn('Check implicit repeat');
        }
        if (!['note','backup','forward'].includes(element.tagName)) continue;
        const duration = Number(get('duration',0))/divisions;
        if (!Number.isFinite(duration) || duration<0) return block(page,'Invalid duration');
        if (element.tagName==='backup') {
          position -= duration;
          if (position < -0.00001) warn('Voice starts before bar');
          continue;
        }
        if (!element.querySelector('chord')) {
          last = position;
          position += duration;
        }
        extent = Math.max(extent,last+duration);
        if (element.querySelector('pitch')) {
          const id = ['staff','voice','step','alter','octave'].map(q=>get(q,q==='alter'?0:1)).join('/');
          if (element.querySelector('tie[type="stop"],tied[type="stop"]') && !ties.delete(id)) warn('Unmatched tie end');
          if (element.querySelector('tie[type="start"],tied[type="start"]')) {
            if (ties.has(id)) warn('Repeated tie start');
            ties.set(id,{page,measure:bar});
          }
        }
      }
      if (!meter) warn('Unknown meter');
      else if (Math.abs(extent-meter)>0.0001 && measure.getAttribute('implicit')!=='yes')
        warn(extent>meter?'Long bar':bar===1?'Possible pickup':'Short bar');
      if (j) part.appendChild(out.importNode(measure,true));
    }
  }
  for (const pos of ties.values()) flags.push({...pos,kind:'Unmatched tie start'});
  if (repeats) flags.push({page:pages.length,measure:bar,kind:'Open repeat'});
  return {xml:new XMLSerializer().serializeToString(out),flags};
}
