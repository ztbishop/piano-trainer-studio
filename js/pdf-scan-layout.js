// Audiveris labels can skip, repeat or restart. They are clues about the
// print, never replacements for the practice score's own measure indices.
function numbering(labels) {
  if (!labels?.length) return {error:'The scan has no numbered measures.'};
  const numbers=[], missing=[];
  for (const label of labels) {
    const n=Number(label);
    if (!/^\d+$/.test(String(label).trim()) || !Number.isSafeInteger(n)) {
      return {error:'The scan has missing or unreadable measure numbers.'};
    }
    const previous=numbers.at(-1);
    if (previous===undefined) {
      if (n>1) return {error:'The scan starts at measure '+n+'. Check the opening measures.'};
      numbers.push(n);
      continue;
    }
    if (n===previous) return {error:'Measure number '+n+' appears twice in the scan.'};
    if (n<previous) return {error:'The scan goes back from measure '+previous+' to '+n+'. Check the numbering.'};
    if (n>previous+1 && missing.length<4) {
      if (n>previous+3) missing.push((previous+1)+'–'+(n-1));
      else for (let j=previous+1;j<n;j++) missing.push(j);
    }
    numbers.push(n);
  }
  if (!missing.length) return {numbers,warning:''};
  const noun=missing.length===1 && typeof missing[0]==='number' ? 'number' : 'numbers';
  const list=missing.slice(0,3).join(', ')+(missing.length>3 ? '…' : '');
  return {numbers,warning:'The scan skips measure '+noun+' '+list+'. Check for missing music before grading.'};
}

export function scanNumberWarning(labels) {
  const {error,warning}=numbering(labels);
  return error || warning;
}

function validFrame(box,previous) {
  if (!box) return false;
  const {page,x,y,w,h}=box;
  if (!Number.isSafeInteger(page) || page<1 || ![x,y,w,h].every(Number.isFinite) ||
      x<0 || y<0 || w<=0 || h<=0 || x+w>1.000001 || y+h>1.000001) return false;
  if (!previous) return true;
  if (page!==previous.page) return page===previous.page+1;
  return y===previous.y ? x>=previous.x+previous.w-.000001 : y>previous.y;
}

// Only use this fallback with an independent scan of the same PDF. Keep
// the original ordinal as the key, so omitted music never creates prompts.
export function planScanLayout(bars,frames) {
  const reject=warning=>({boxes:null,warning});
  const {numbers,warning,error}=numbering(bars?.map(bar=>bar?.number));
  if (error) return reject(error);
  if (!frames?.length) return reject('No measure boxes were detected on the PDF.');
  // A pickup numbered zero can be legitimate, but mapping it would require
  // guessing which printed box contains the first numbered measure.
  if (numbers[0]!==1) return reject('The scan starts at measure 0. Check the pickup and mark the boxes manually.');
  if (numbers.at(-1)!==frames.length) {
    return reject('The scan ends at measure '+numbers.at(-1)+' and the PDF has '+frames.length+' detected boxes.');
  }
  if (numbers.length<frames.length*.8 || numbers.some((n,i)=>i && n-numbers[i-1]>3)) {
    return reject('Too many measure numbers are missing to align the scan safely.');
  }
  for (const [i,box] of frames.entries()) {
    if (!validFrame(box,frames[i-1])) return reject('Check the detected boxes near printed measure '+(i+1)+'.');
  }
  const boxes={};
  for (const [i,n] of numbers.entries()) {
    const {newPage,width}=bars[i], frame=frames[n-1];
    // A missing measure can take the page break with it. Compare to the
    // previous printed box, not just the previous surviving scan measure.
    const startsPage=i>0 && frame.page!==frames[n-2].page;
    if (i && (Boolean(newPage)!==startsPage || frame.page>boxes[i].page+1)) {
      return reject('The page break near measure '+n+' disagrees with the PDF.');
    }
    if (!Number.isFinite(width) || Math.abs(width/frame.w-1)>.14+1e-9) {
      return reject('The width of measure '+n+' disagrees with the PDF. Check for split or merged measures.');
    }
    boxes[i+1]=frame;
  }
  return {boxes,warning};
}
