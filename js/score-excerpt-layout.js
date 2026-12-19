// Source coordinates are fractions of the upright page. Layout coordinates
// are pixels on a fixed sheet at approximately 300 DPI, independent of zoom.
export const sheetWidth = 2480, sheetHeight = 3508;
const margin = 108, available = sheetWidth - 2*margin;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function editRect(box, handle, dx, dy) {
  if (handle === 'move') return {...box,
    x:clamp(box.x+dx,0,1-box.w), y:clamp(box.y+dy,0,1-box.h)};
  const minimum = .005;
  let {x,y} = box, right = x+box.w, bottom = y+box.h;
  if (handle.includes('w')) x = clamp(x+dx,0,right-minimum);
  if (handle.includes('e')) right = clamp(right+dx,x+minimum,1);
  if (handle.includes('n')) y = clamp(y+dy,0,bottom-minimum);
  if (handle.includes('s')) bottom = clamp(bottom+dy,y+minimum,1);
  return {x,y,w:right-x,h:bottom-y};
}

export function insertPassage(items, item) {
  // Keep manual ordering intact. New clips follow the last clip of the
  // same page or precede the first later source page.
  const last = items.findLastIndex(c => c.page === item.page);
  const next = last >= 0 ? last+1 : items.findIndex(c => c.page > item.page);
  const result = items.slice();
  result.splice(next < 0 ? items.length : next, 0, item);
  return result;
}

// In Auto, a full source page spans the printable width. Match to the
// smallest detected spacing at that scale so short lines stay short.
export function matchedGap(items) {
  const gaps = items.filter(c=>c.scale===100 && c.staffGap>0).map(c=>
    c.staffGap*Math.min(available,(sheetHeight-2*margin)*c.aspect/c.box.h));
  return gaps.length>=2 ? Math.min(...gaps) : null;
}

export function arrangePages(items, gap, match=false) {
  const pages = [];
  const target = match && matchedGap(items);
  let y = margin;
  for (const [index, clip] of items.entries()) {
    const {box, aspect, scale} = clip;
    // Preserve relative scale for short and long lines on the same page.
    // Pixel density of a clipboard image never dictates its paper size.
    const ratio = aspect * box.w / box.h;
    const limit = Math.min(available, (sheetHeight-2*margin)*ratio);
    const auto = target && scale===100 && clip.staffGap ? target/clip.staffGap : available;
    const width = Math.max(1,Math.round(scale === 'fit' ? limit :
      Math.min(limit,auto * box.w * scale / 100)));
    const height = Math.max(1,Math.min(sheetHeight-2*margin,Math.round(width/ratio)));
    if (!index || clip.breakBefore || y+height > sheetHeight-margin) {
      pages.push([]);
      y = margin;
    }
    pages.at(-1).push({clip,index,x:Math.round((sheetWidth-width)/2),y,width,height});
    y += height + gap;
  }
  return pages;
}
