import {planScanLayout, scanNumberWarning} from './pdf-scan-layout.js';
import {detectPdfPage} from './pdf-measure-detection.js';

export const scanRisk='Audiveris can skip measures or misread notes, rhythms and repeats. Check each passage before grading.';
export const followScore='Follow the digital score for Wait mode and grading. Choose View → Side by side to compare it with the PDF.';

// Flag inconsistencies without changing the rhythm or creating prompts.
export function scanTimingWarning(part) {
  const labels=[];
  let divisions, meter, tooLong=0;
  for (const bar of part.querySelectorAll('measure')) {
    labels.push(bar.getAttribute('number'));
    const attributes=bar.querySelector('attributes');
    divisions=Number(attributes?.querySelector('divisions')?.textContent) || divisions;
    const time=attributes?.querySelector('time');
    if (time) meter=4*Number(time.querySelector('beats')?.textContent)/Number(time.querySelector('beat-type')?.textContent);
    if (!divisions || bar.getAttribute('implicit')==='yes') continue;
    let clock=0;
    for (const item of bar.children) {
      if (item.localName==='note' && item.querySelector('chord, grace')) continue;
      if (!['backup','forward','note'].includes(item.localName)) continue;
      const length=Number(item.querySelector('duration')?.textContent) || 0;
      clock+=item.localName==='backup' ? -length : length;
      if (clock>(meter || 4)*divisions+.01) {tooLong++;break;}
    }
  }
  const warnings=[scanNumberWarning(labels)];
  if (!part.querySelector('time')) warnings.push('No time signature found. Check the rhythm.');
  if (tooLong) warnings.push(tooLong+(tooLong===1?' measure exceeds':' measures exceed')+' the expected length.');
  return warnings.filter(Boolean).join(' ');
}

export class ScanLayoutError extends Error {}

// Only the layout of the newly generated score can use this retry. Keep the
// ordinary matched-score importer and any existing frames authoritative.
export async function withScanLayout(doc,bars,options,read) {
  const scan=options.scanReview;
  if (!scan) return read(options);
  scan.warning=scanNumberWarning(bars.map(bar=>bar.getAttribute('number')));
  try {
    return await read(options);
  } catch (error) {
    scan.check();
    if (!(error instanceof ScanLayoutError) || options.guide || options.firstPage!==1 ||
        options.scanLayout==='manual' || options.score.length!==bars.length ||
        Object.keys(options.boxes).length || bars.some((_,i)=>options.sourceFor(i+1)!==i+1)) throw error;

    const frames=[];
    for (let page=1;page<=scan.pdf.numPages;page++) {
      const sheet=await scan.pdf.getPage(page);
      scan.check();
      const found=await detectPdfPage(sheet,page);
      scan.check();
      if (!found.length) throw Error('No measures detected on page '+page+'. Mark the boxes manually.');
      frames.push(...found);
    }
    const layout=doc.querySelector('defaults > page-layout');
    const value=key=>Number(layout?.querySelector(key)?.textContent);
    const printable=value('page-width')-value('left-margin')-value('right-margin');
    const plan=planScanLayout(bars.map(bar=>({
      number:bar.getAttribute('number'),
      width:Number(bar.getAttribute('width'))/printable,
      newPage:!!bar.querySelector('print[new-page="yes"]')
    })),frames);
    if (!plan.boxes) throw Error(plan.warning+' Mark the boxes manually.');
    scan.warning=[plan.warning,'Check the boxes detected from the PDF before saving.'].filter(Boolean).join(' ');
    return read({...options,boxes:plan.boxes});
  }
}
