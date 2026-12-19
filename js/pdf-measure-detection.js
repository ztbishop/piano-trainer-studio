// Adapted from Guitar Trainer Studio 1e68d3 (AGPL-3.0), 2026-11-24.
// Geometry only. Analyze a modest, zoom-independent grayscale raster of one page.
function horizontalLines(pixels, width, height) {
  const lines = [];
  for (let y = 0; y < height; y++) {
    let start = 0, last = -30, left = 0, right = 0, count = 0;
    for (let x = 0; x < width; x++) {
      if (pixels[y * width + x] > 231) continue;
      if (x - last > width * .018) { start = x; count = 0; }
      count++;
      last = x;
      if (x - start > right - left && count > (x-start)*.63) { left = start; right = x; }
    }
    if (right - left < width * .14) continue;
    const previous = lines.at(-1);
    if (previous && previous.end === y - 1 && Math.abs(previous.left - left) < width * .04) {
      previous.end = y;
      if (right - left > previous.right - previous.left) Object.assign(previous, {left, right});
    } else lines.push({start:y, end:y, left, right});
  }
  return lines.map(line => ({...line, y:(line.start + line.end) / 2}));
}

const median = values => values.slice().sort((a,b) => a-b)[Math.floor(values.length/2)];
function findStaves(lines, width) {
  // Dense beams or ledger lines can form shorter parallel runs within a staff.
  lines = lines.filter(line => !lines.some(other => Math.abs(other.y-line.y)<width*.035 &&
    other.right-other.left>(line.right-line.left)*1.42));
  const staves = [];
  for (let i = 0; i + 4 < lines.length; i++) {
    const group = lines.slice(i, i+5);
    const gap = (group[4].y - group[0].y) / 4;
    if (gap < 3 || gap > width * .025) continue;
    const consistent = (line,index) => Math.abs(line.y-group[0].y-index*gap) <= Math.max(1.4,gap*.15) &&
      Math.abs(group[0].right-line.right)<width*.09 && Math.abs(group[0].left-line.left)<width*.09;
    if (!group.every(consistent)) continue;
    if (lines[i+5] && consistent(lines[i+5],5)) group.push(lines[i+5]);
    staves.push({top:Math.round(group[0].y), bottom:Math.round(group.at(-1).y), gap,
      lines:group.length, left:median(group.map(l=>l.left)), right:median(group.map(l=>l.right))});
    i += group.length - 1;
  }
  return staves;
}

function verticals(pixels, width, staff) {
  const columns = [];
  const {left,right,top,bottom} = staff;
  for (let x = left; x <= right; x++) {
    let ink = 0;
    for (let y = top; y <= bottom; y++) if (pixels[y*width+x] < 211) ink++;
    if (ink >= (bottom-top+1)*.93) {
      const last = columns.at(-1);
      if (last && x === last.end + 1) last.end = x;
      else columns.push({start:x,end:x});
    }
  }
  return columns.map(c=>Math.round((c.start+c.end)/2));
}

// Dense fretting can break the TAB strings into short runs. Recheck the
// margins of an unpaired staff, where the clef and last notes leave room.
// Require both independent line patterns and matching outer barlines.
function recoverTabPair(pixels,width,height,staff,nextTop) {
  const {left,right,gap}=staff;
  if (right-left<gap*14) return null;
  const span=Math.max(3,Math.round(gap));
  const starts=[Math.round(left+gap*3.5),Math.round(right-gap*2)];
  const lines=[];
  const end=Math.min(height,nextTop,Math.ceil(staff.bottom+gap*25));
  for (let y=Math.max(0,Math.floor(staff.top-gap*1.3));y<end;y++) {
    const ink=starts.every(x=>{
      let count=0;
      for (let i=0;i<span;i++) if (pixels[y*width+x+i]<=231) count++;
      return count>=span*.85;
    });
    if (!ink) continue;
    const previous=lines.at(-1);
    if (previous && previous.end===y-1) {
      previous.end=y;previous.y=(previous.start+y)/2;
    } else lines.push({start:y,end:y,y,left,right});
  }
  const [upper,lower]=findStaves(lines,width);
  if (upper?.lines!==5 || lower?.lines!==6 || Math.abs(upper.top-staff.top)>gap*1.3 ||
      Math.abs(upper.bottom-staff.bottom)>gap*1.3 || lower.top-upper.bottom>gap*15) return null;
  for (const s of [upper,lower]) s.columns=verticals(pixels,width,s);
  const aligned=x=>lower.columns.some(b=>Math.abs(x-b)<gap*.55);
  if (!upper.columns.some(x=>x-left<gap*2 && aligned(x)) ||
      !upper.columns.some(x=>right-x<gap*2 && aligned(x))) return null;
  return {upper,lower};
}

function cleanBar(pixels,width,height,staff,left,right,previousBar) {
  // Look beside both outer strokes of a double bar. Stems attach to heads
  // or beams, while a genuine barline has whitespace between staff lines.
  const {top,bottom,gap} = staff;
  const side=Math.max(2,Math.round(gap*.35));
  let touching=0, crossing=false, samples=0, mostFrequent=0;
  const profiles=new Map();
  for(let y=Math.max(0,Math.floor(top-gap*.42));y<=Math.min(height-1,bottom+gap*.42);y++) {
    if (Math.abs(y-top-Math.round((y-top)/gap)*gap)<Math.max(1.4,gap*.16)) continue;
    let joinsLeft=true, joinsRight=true;
    for(let dx=0;dx<=side;dx++) {
      if(pixels[y*width+left-dx]>207) joinsLeft=false;
      if(pixels[y*width+right+dx]>207) joinsRight=false;
    }
    if(joinsLeft || joinsRight) touching++;
    if(y<=top || y>=bottom || left!==right) continue;
    if(joinsLeft && joinsRight) crossing=true;
    // In the spaces between staff lines, a bar usually has two parallel
    // edges. Stacked meter digits can cover one column from top to bottom
    // too, but their contours widen and narrow around it.
    let before=0, after=0;
    const limit=Math.ceil(gap);
    while(before<limit && left-before>0 && pixels[y*width+left-before-1]<211) before++;
    while(after<limit && right+after+1<width && pixels[y*width+right+after+1]<211) after++;
    samples++;
    if(pixels[y*width+left]>=211 || before+after>=limit) continue;
    const profile=before*(limit+1)+after;
    const frequency=(profiles.get(profile)??0)+1;
    profiles.set(profile,frequency);
    mostFrequent=Math.max(mostFrequent,frequency);
  }
  const extension=Math.max(3,Math.round(gap*.43));
  const extendsAt = y => y>=0 && y<height && pixels[y*width+left]<180;
  if(extendsAt(top-extension) || extendsAt(bottom+extension)) return false;
  if(right>left) return true;
  // Immediately following a confirmed bar, require a consistent width to
  // distinguish meter digits. Keep the existing tolerance for uneven scans
  // elsewhere. A crossing tie can join both sides of an otherwise clean bar.
  const nearBar=left-previousBar<=gap*2.5;
  if(touching<gap*.34) return !nearBar || mostFrequent>=samples*.6;
  return crossing && samples>0 && mostFrequent>=samples*.78;
}

function connectsStaves(pixels,width,upper,lower,x) {
  let ink=0;
  for(let y=upper.bottom;y<=lower.top;y++) if(pixels[y*width+x]<220) ink++;
  return ink>=(lower.top-upper.bottom+1)*.88;
}

function linkedStaves(pixels,width,upper,lower,pairedOnly) {
  // A piano selection already requires both staves. Otherwise, if the left
  // brace is missing, require two separate bars reaching through both staves.
  let first;
  for(const x of upper.columns) {
    if(!connectsStaves(pixels,width,upper,lower,x)) continue;
    if(pairedOnly || x<upper.left+upper.gap*2) return true;
    if(!lower.columns.some(b=>Math.abs(b-x)<=upper.gap*.55)) continue;
    first??=x;
    if(x-first>upper.gap*1.35) return true;
  }
  return false;
}

function pairedBar(pixels,width,height,upper,lower,members,previousBar) {
  const aligned=(x,b)=>Math.abs(b-x)<=upper.gap*.55;
  const matches=members.filter(x=>lower.columns.some(b=>aligned(x,b)));
  // Notation and TAB commonly print separate strokes, sometimes touching digits.
  if(lower.lines===6) return matches[0];

  // Simultaneous notes can put two stems in the same column. Prefer a stroke
  // spanning the gap. For separated bars, check both ends for stems or digits.
  const connected=matches.filter(x=>connectsStaves(pixels,width,upper,lower,x));
  if(connected.length) {
    // A courtesy key signature can extend the staff past its final double bar.
    // Keep a short last measure when there is another closing stroke.
    const last=connected.at(-1);
    if(connected.length===2 && upper.right-last<=upper.gap*8 &&
        upper.right<width-1 && upper.columns.at(-1)===last &&
        aligned(last,lower.columns.at(-1))) return undefined;
    return connected[0];
  }
  return matches.find(x=>cleanBar(pixels,width,height,upper,x,x,previousBar) &&
    lower.columns.some(b=>aligned(x,b) && cleanBar(pixels,width,height,lower,b,b,previousBar)));
}

// MuseScore places a forward repeat after the clefs and meter. Its heavy
// and light strokes and two dots open measure one, inside its printed box.
function hasOpeningRepeatDots(pixels, width, staff, stroke) {
  if (stroke.right === stroke.left || stroke.left-staff.left > staff.gap*12) return false;
  const ink = (x, spaces) => pixels[Math.round(staff.top + spaces*staff.gap)*width + x] < 180;
  for (let x=stroke.right+2; x<=stroke.right+staff.gap*1.4; x++) {
    if (ink(x,1.5) && ink(x,2.5) && !ink(x,1.2) && !ink(x,2.8)) return true;
  }
  return false;
}

// Follow one opening stroke through the whole system. Nearby rows with
// matching margins alone are not evidence that they play together.
function ensembleSystem(pixels,width,staves,start) {
  const first=staves[start];
  if(first.lines!==5 || start+2>=staves.length) return null;
  const opening=first.columns.find(x=>x-first.left<first.gap*2 &&
    connectsStaves(pixels,width,first,staves[start+1],x));
  if(opening==null) return null;
  const group=[first];
  for(let j=start+1;j<staves.length;j++) {
    const staff=staves[j];
    if(staff.lines!==5 || Math.abs(staff.left-opening)>staff.gap*2 ||
        Math.abs(staff.right-first.right)>staff.gap*2 ||
        !staff.columns.some(x=>Math.abs(x-opening)<=1) ||
        !connectsStaves(pixels,width,group.at(-1),staff,opening)) break;
    group.push(staff);
  }
  if(group.length<3) return null;
  // Do not take the notation staff away from an attached TAB staff.
  const next=staves[start+group.length], last=group.at(-1);
  if(next?.lines===6 && next.top-last.bottom<last.gap*15 &&
      Math.abs(next.left-last.left)<last.gap*3) return null;

  // Separate instruments often share just the opening stroke. Prefer the
  // adjacent pair with the most connected bars, usually the grand staff.
  // Check the other instruments before treating any stroke as a divider.
  const shared=(x,end=x)=>group.every(s=>{
    const tolerance=s.gap*.55;
    const left=s.columns.find(b=>Math.abs(b-x)<=tolerance);
    // One column within tolerance of both strokes is still a single bar.
    return left!==undefined && (end===x || s.columns.some(b=>b>left && Math.abs(b-end)<=tolerance));
  });
  // Require a second aligned stroke. The closing bar is enough on a
  // system with only one measure, even with a trailing key change.
  if(!first.columns.some(x=>x-opening>first.gap*9 && shared(x))) return null;
  let upper=first, lower=group[1], best=-1;
  for(let j=1;j<group.length;j++) {
    const a=group[j-1], b=group[j];
    const strength=a.columns.filter(x=>x-opening>a.gap*1.4 &&
      connectsStaves(pixels,width,a,b,x) && shared(x)).length;
    if(strength>best) {upper=a;lower=b;best=strength;}
  }
  return {upper,lower,shared,first,last,count:group.length};
}

export function detectMeasureBoxes(pixels, width, height, page, pageWidth = width, pairedOnly = false) {
  const staves = findStaves(horizontalLines(pixels,width,height),pageWidth);
  for (const staff of staves) staff.columns = verticals(pixels,width,staff);
  const boxes = [];
  for (let i=0;i<staves.length;i++) {
    const system=ensembleSystem(pixels,width,staves,i);
    let upper=system?.upper ?? staves[i];
    const next=staves[i+1];
    let lower=upper;
    if (system) {
      lower=system.lower;
      i+=system.count-1;
    } else if (next && upper.lines===5 && Math.abs(upper.left-next.left)<upper.gap*3 &&
        next.top-upper.bottom<upper.gap*15) {
      if (next.lines===6 || linkedStaves(pixels,width,upper,next,pairedOnly)) {lower=next;i++;}
    }
    if (lower===upper) {
      const pair=recoverTabPair(pixels,width,height,upper,next?.top ?? height);
      if (pair) ({upper,lower}=pair);
    }
    if (pairedOnly && lower === upper) continue;
    const gap=upper.gap;
    const strokes=[];
    for(const x of upper.columns) {
      const last=strokes.at(-1);
      if(last && x-last.right<gap*.9) last.right=x;
      else strokes.push({left:x,right:x});
    }
    const inner=[];
    for(const stroke of strokes) {
      if(stroke.left-upper.left<=gap*1.4 || upper.right-stroke.right<=gap*3.8 ||
          (stroke.right>stroke.left && stroke.left-upper.left<gap*9)) continue;
      if (!inner.length && upper.lines===5 && hasOpeningRepeatDots(pixels,width,upper,stroke) &&
          (lower===upper || hasOpeningRepeatDots(pixels,width,lower,stroke))) continue;
      // A nearby stem can sit next to the actual barline in a beamed passage.
      const members=upper.columns.filter(x=>x>=stroke.left && x<=stroke.right);
      const previousBar=inner.at(-1)??upper.left;
      const bar=lower===upper ? members.find(x=>cleanBar(pixels,width,height,upper,x,x,previousBar))
        : pairedBar(pixels,width,height,upper,lower,members,previousBar);
      if(bar!==undefined && (!system || system.shared(bar))) {
        // MusicXML widths include both strokes of a double bar. Use its
        // trailing stroke only when the whole group confirms the pair.
        const right=members.at(-1);
        const double=system && right>bar && right-bar<gap*.9 &&
          connectsStaves(pixels,width,upper,lower,bar) &&
          connectsStaves(pixels,width,upper,lower,right) && system.shared(bar,right);
        inner.push(double ? right : bar);
      } else if(lower===upper && stroke.right>stroke.left && cleanBar(pixels,width,height,upper,stroke.left,stroke.right,previousBar)) inner.push(stroke.left);
    }
    const edges=[upper.left];
    for (const x of inner) if (x-edges.at(-1)>gap*1.35) edges.push(x);
    edges.push(upper.right);
    const first=system?.first ?? upper, last=system?.last ?? lower;
    const top=Math.max(0,first.top-first.gap*2), bottom=Math.min(height,last.bottom+last.gap*1.7);
    for (let j=1;j<edges.length;j++) {
      boxes.push({page,x:edges[j-1]/width,y:top/height,w:(edges[j]-edges[j-1])/width,h:(bottom-top)/height});
    }
  }
  return boxes;
}

export async function readPdfRaster(pdfPage, analyze, area = null) {
  const base=pdfPage.getViewport({scale:1});
  const viewport=pdfPage.getViewport({scale:Math.min(1440/base.width,2400/base.height)});
  const canvas=document.createElement('canvas');
  const pageWidth = Math.ceil(viewport.width), pageHeight = Math.ceil(viewport.height);
  const left = area ? Math.floor(area.x * pageWidth) : 0;
  const top = area ? Math.floor(area.y * pageHeight) : 0;
  canvas.width = area ? Math.min(pageWidth, Math.ceil((area.x + area.w) * pageWidth)) - left : pageWidth;
  canvas.height = area ? Math.min(pageHeight, Math.ceil((area.y + area.h) * pageHeight)) - top : pageHeight;
  try {
    const context=canvas.getContext('2d',{willReadFrequently:true});
    const transform = area ? [1,0,0,1,-left,-top] : undefined;
    await pdfPage.render({canvas,canvasContext:context,viewport,transform}).promise;
    const rgba=context.getImageData(0,0,canvas.width,canvas.height).data;
    const gray=new Uint8Array(canvas.width*canvas.height);
    for(let i=0;i<gray.length;i++) gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])/4;
    return analyze(gray,canvas.width,canvas.height,{left,top,pageWidth,pageHeight});
  } finally {canvas.width=canvas.height=1;}
}

export function rasterStaves(pixels,width,height) {
  return findStaves(horizontalLines(pixels,width,height),width);
}

// Use the actual notation staff height. Small notation above full-size TAB can
// otherwise accumulate a vertical error on every subsequent system of the page.
export function notationAboveTab(pixels,width,height) {
  const staves=rasterStaves(pixels,width,height), systems=[];
  for (let i=0;i<staves.length;i+=2) {
    const upper=staves[i], lower=staves[i+1];
    if (upper.lines!==5 || lower?.lines!==6 ||
        Math.abs(upper.left-lower.left)>width*.05 || Math.abs(upper.right-lower.right)>width*.05) return [];
    systems.push({y:Math.max(0,(upper.top-2*upper.gap)/height),
      end:Math.min(1,(upper.bottom+2*upper.gap)/height,(upper.bottom+lower.top)/2/height)});
  }
  return systems;
}

export function detectPdfPage(pdfPage,page,area = null) {
  return readPdfRaster(pdfPage,(gray,width,height,{left,top,pageWidth,pageHeight}) => {
    const found = detectMeasureBoxes(gray,width,height,page,pageWidth,!!area);
    return found.map(box => ({page, automatic:true, x:(left + box.x * width) / pageWidth,
      y:(top + box.y * height) / pageHeight, w:box.w * width / pageWidth,
      h:box.h * height / pageHeight}));
  },area);
}

// Guitar Trainer 85803aa. Release each detection raster before starting the next page.
export async function detectPdfScore(pdf, isCurrent, onProgress, areas = null) {
  const groups = Array.from({length:pdf.numPages}, () => []);
  const count = areas?.length ?? pdf.numPages;
  for (let i = 0; i < count; i++) {
    if (!isCurrent()) return null;
    const area = areas?.[i], page = area?.page ?? i + 1;
    onProgress(i + 1, count);
    const sheet = await pdf.getPage(page);
    if (!isCurrent()) return null;
    groups[page-1].push({area, boxes:await detectPdfPage(sheet, page, area), index:i});
  }
  return isCurrent() ? groups : null;
}
