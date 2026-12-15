// SMuFL code points for common printed noteheads, clefs and rests.
const notehead = /^[\uE0A2-\uE0A4]$/u;
const noteheadRun = /^[\uE0A2-\uE0A4](?: *[\uE0A2-\uE0A4])+$/u;
const clef = /^[\uE050\uE05C\uE062]$/u;
const rest = /^[\uE4E3-\uE4EB]$/u;

export async function readBeatGlyphs(page, viewport) {
  if (viewport.rotation !== 0) return [];
  const {items} = await page.getTextContent({disableNormalization: true});
  if (!items.length) return null;
  const glyphs = [];
  for (const item of items) {
    const text = item.str?.trim();
    const tokens=/^\d{1,2}(?:\s+\d{1,2})*$/.test(text) ? text.split(/\s+/) : null;
    if (tokens && tokens.every(n=>Number(n)<=24) && item.height>0 && item.width>0 &&
        !item.transform[1] && !item.transform[2]) {
      const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
      const unit=viewport.scale/viewport.width;
      glyphs.push({text,tokens,x:x/viewport.width,y:y/viewport.height,span:item.width*unit,height:item.height*unit});
      continue;
    }
    const grouped = noteheadRun.test(text);
    if (!grouped && !notehead.test(text) && !clef.test(text) && !rest.test(text)) continue;
    const [, skewY, skewX, , left, baseline] = item.transform;
    if (skewX || skewY || !(item.width > 0)) continue;
    // The outside edges of a run are known. Interior spacing is not.
    const [x, y] = viewport.convertToViewportPoint(grouped ? left : left + item.width / 2, baseline);
    const end=grouped && item.str===text ? viewport.convertToViewportPoint(left+item.width,baseline)[0] : null;
    glyphs.push({x:x/viewport.width,y:y/viewport.height,text,grouped,...(end!=null && {end:end/viewport.width})});
  }
  return glyphs.sort((a, b) => a.x - b.x);
}

export function printedRestCenters(box, glyphs, width) {
  const xs = glyphs.filter(({text,x,y}) => rest.test(text) &&
    x>=box.x && x<box.x+box.w && y>=box.y && y<=box.y+box.h)
    .map(({x})=>(x-box.x)/box.w).sort((a,b)=>a-b);
  // Stacked staves often print the same symbol more than once.
  return xs.filter((x,i)=>!i || x-xs[i-1]>width*.4);
}

export function beatInset(box, glyphs, leadingRest = false) {
  const row = glyphs.filter(({x, y}) =>
    x >= box.x && x < box.x + box.w && y >= box.y && y <= box.y + box.h);
  const first = row.find(({text}) => notehead.test(text));
  if (!first) return 0;
  const inset = (first.x - box.x) / box.w;
  if (inset < 0.08 || inset > 0.55) return 0;
  const hasClef = row.some(({x, text}) => x < first.x && clef.test(text));
  const hasPriorRest = row.some(({x, text}) => x < first.x && rest.test(text));
  const hasPriorRun = row.some(({x, grouped}) => x <= first.x && grouped);
  const hasLaterNote = row.some(({x, text, grouped}) =>
    x > first.x + box.w * 0.025 && (grouped || notehead.test(text)));
  return hasClef && (!hasPriorRest || leadingRest) && !hasPriorRun && hasLaterNote ? inset : 0;
}

// Raster stem-tip test adapted from Guitar Trainer Studio (AGPL-3.0).
// Image-only pages have no glyph positions. Find filled noteheads at stem
// tips in the first bar of a five-line staff, with later heads as corroboration.
export function rasterBeatRows(pixels,width,height,staves) {
  const anchors=[];
  const dark=(x,y)=>x>=0 && x<width && y>=0 && y<height && pixels[y*width+x]<160;
  for(const staff of staves){
    const {left,top,bottom,gap}=staff;
    if(staff.lines!==5 || gap<5)continue;

    const heads=[];
    const limit=Math.min(width,left+gap*24);
    for(let x=Math.round(left+gap*6);x<limit;x++){
      for(const dir of [-1,1]){
        for(let y=Math.round(top-gap);y<=bottom+gap;y++){
          // The stem approaches the head on the opposite side of its tip.
          if(!dark(x,y) || dark(x,y-dir) || !dark(x,y+Math.round(dir*gap*2)))continue;
          let stem=0;
          for(let i=1;i<=Math.round(gap*2);i++)if(dark(x,y+i*dir))stem++;
          if(stem<gap*1.8)continue;
          const headY=y+dir*gap*.38, headX=x+dir*gap*.48;
          let filled=0,rows=0;
          for(let dy=-.22*gap;dy<=.22*gap;dy++){
            const row=Math.round(headY+dy);
            if(Math.abs((row-top)/gap-Math.round((row-top)/gap))<.15)continue;
            rows++;
            if(dark(Math.round(headX-gap*.22),row) && dark(Math.round(headX+gap*.22),row))filled++;
          }
          if(rows<2 || filled<Math.max(2,rows*.66) || heads.some(h=>Math.abs(h-headX)<gap*.85))continue;
          heads.push(headX);
        }
      }
    }
    heads.sort((a,b)=>a-b);
    anchors.push({left:left/width, top:top/height, bottom:bottom/height, gap:gap/width, heads:heads.map(x=>x/width)});
  }
  return anchors;
}

// Staff order here is printed score order, independent of practice hand assignments.
export function measureOpening(measure, isAttack) {
  let priorPrintedNote = false;
  for (const column of measure.VerticalSourceStaffEntryContainers || []) {
    const staves = column.StaffEntries;
    const sounding = [], filled = [];
    let printedNote = false;
    for (let i = 0; i < staves.length; i++) {
      const notes = (staves[i]?.VoiceEntries || []).flatMap(voice => voice.Notes);
      const attacks = notes.filter(isAttack);
      if (attacks.length) sounding.push(i);
      if (attacks.some(n => n.Length?.RealValue > 0 && n.Length.RealValue < 0.5)) filled.push(i);
      if (notes.some(n => !hasHiddenNotehead(n) && !n.isRest())) printedNote = true;
    }
    if (sounding.length) {
      const fraction = column.Timestamp.RealValue / measure.Duration.RealValue;
      if (!(fraction >= 0 && fraction < 1)) return null;
      return {fraction, staves:staves.length, sounding, filled, priorPrintedNote};
    }
    // A visible tie continuation or cue can precede the first attack. Its
    // notehead makes the first printed column ambiguous, unlike a rest.
    priorPrintedNote ||= printedNote;
  }
  return null;
}

export function rasterInset(box, rows, opening) {
  if (opening?.staves !== 2) return 0;
  const pair = rows.filter(r => Math.abs(r.left-box.x) < 1.5*r.gap &&
    r.top >= box.y && r.bottom <= box.y+box.h);
  if (pair.length !== 2) return 0;
  const heads = pair.map(row => {
    const limit = Math.min(box.x+box.w, row.left+24*row.gap);
    const inside = row.heads.filter(x => x < limit);
    return inside[0] < row.left+0.7*(limit-row.left) ? inside : [];
  });
  // One staff must supply a corroborated run. A slower simultaneous hand
  // may have fewer later notes, but its first filled head must still agree.
  if (!opening.filled.some(i => heads[i].length >= 3)) return 0;
  const candidates = opening.filled.map(i => heads[i][0]);
  if (candidates.some(x => x == null)) return 0;
  const first = Math.min(...candidates), tolerance = pair[0].gap;
  if (Math.max(...candidates)-first > tolerance ||
      heads.some((xs,i) => !opening.sounding.includes(i) && xs[0] < first-tolerance)) return 0;
  const inset = (first-box.x)/box.w;
  return inset >= 0.08 && inset <= 0.55 ? inset : 0;
}
