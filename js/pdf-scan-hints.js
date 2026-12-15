import {readXmlBeats, ensembleBeats} from './pdf-xml-beats.js';

// Compare the written layout with the scan in print order. Only the initial
// draft can receive corrections. Numbering, saving and playback stay separate.
export function parseScanLayout(xml,writtenCount) {
  if(!xml || !writtenCount) return null;
  const root=typeof xml==='string' ? new DOMParser().parseFromString(xml,'application/xml').documentElement : xml;
  if(root?.localName!=='score-partwise') return null;
  // Converter-generated spacing can coincide with a different printed bar.
  // Use the reader's printed notehead matches for MIDI, including saved copies.
  if(root.querySelector('identification > miscellaneous > miscellaneous-field[name="piano-trainer-import"]')
    ?.textContent==='midi') return null;
  const pageWidth=Number(root.querySelector('defaults > page-layout > page-width')?.textContent);
  for(const part of root.children) {
    if(part.localName!=='part') continue;
    const bars=Array.from(part.children).filter(node=>node.localName==='measure');
    if(bars.length!==writtenCount || part.querySelector('multiple-rest')) continue;
    const pages=[];
    for(const [i,bar] of bars.entries()) {
      const print=Array.from(bar.children).find(node=>node.localName==='print');
      const newPage=print?.getAttribute('new-page')==='yes';
      if(!i || newPage) pages.push([]);
      const rows=pages.at(-1);
      if(!rows.length || print?.getAttribute('new-system')==='yes' || print?.querySelector('system-layout')) {
        rows.push({first:i+1,widths:[]});
      }
      rows.at(-1).widths.push(Number(bar.getAttribute('width')));
    }
    if(pages.length>1 || pages[0].length>1 || pages[0][0].widths.every(w=>w>0)) {
      const beats=root.querySelectorAll('part').length===1 && part.querySelector('note[default-x]')
        ? readXmlBeats(bars,pageWidth) : ensembleBeats(root,writtenCount,pageWidth);
      return {pages,pageWidth,beats};
    }
  }
  return null;
}

function groupRows(boxes) {
  const rows=[];
  for(const box of boxes) {
    const previous=rows.at(-1)?.at(-1);
    if(!previous || Math.min(previous.y+previous.h,box.y+box.h)-Math.max(previous.y,box.y)
        <=Math.min(previous.h,box.h)*.5) rows.push([]);
    rows.at(-1).push(box);
  }
  return rows;
}

// Match in order so an extra divider doesn't shift every later comparison.
// Require the other boundaries to agree before suggesting a precise location.
function compareRow(row,boxes,pageWidth) {
  const {widths,first}=row;
  if(!widths.every(w=>Number.isFinite(w) && w>0)) return null;
  const total=widths.reduce((a,b)=>a+b,0);
  const right=boxes.at(-1).x+boxes.at(-1).w;
  let left=boxes[0].x;
  // Boxes may include the brace. MusicXML widths start at the opening bar.
  let scaled=false;
  if(pageWidth>0) {
    const origin=right-total/pageWidth;
    if(Math.abs(origin-left)>.04) return null;
    scaled=origin>=0 && Math.abs(origin-left)<.02;
    if(scaled) left=origin;
  }
  const span=right-left;
  if(!(span>0) || !Number.isFinite(total)) return null;
  const edges=[left];
  for(const width of widths) edges.push(edges.at(-1)+span*width/total);
  const near=(x,i)=>Math.abs(x-edges[i])<=Math.min(span*.025,
    (edges[i]-edges[i-1])*.3,(edges[i+1]-edges[i])*.3);
  const extra=boxes.length>widths.length;
  const changes=[], dividers=[boxes[0].x];
  let i=1,j=1,matched=0;
  // Require closer agreement for a correction than for an advisory marker.
  let reliable=!(pageWidth>0) || scaled;
  while(i<widths.length || j<boxes.length) {
    const x=boxes[j]?.x;
    if(j<boxes.length && Math.abs(boxes[j-1].x+boxes[j-1].w-x)>.003) return null;
    // A false stroke very close to a real one must not steal its match.
    const nextCloser=extra && boxes[j+1] && Math.abs(boxes[j+1].x-edges[i])<Math.abs(x-edges[i]);
    if(i<widths.length && j<boxes.length && near(x,i) && !nextCloser) {
      const distance=Math.abs(x-edges[i]);
      if(distance>span*.012 || (extra && [boxes[j-1],boxes[j+1]].some(b=>
          b && Math.abs(b.x-edges[i])<=distance+.003))) reliable=false;
      dividers.push(x);
      matched++;
      i++; j++;
    } else if(extra && j<boxes.length && x<edges[i]) {
      changes.push({kind:'extra',at:x,number:first+i-1});
      j++;
    } else if(!extra && i<widths.length && (j===boxes.length || edges[i]<x)) {
      changes.push({kind:'missing',at:edges[i],number:first+i});
      dividers.push(edges[i]);
      i++;
    } else return null;
  }
  dividers.push(right);
  return {changes,dividers,matched,reliable};
}

function alignPages(layout,pages) {
  if(!layout) return null;
  const rows=pages.map(groupRows);
  let expected=layout.pages;
  if(expected.length!==pages.length) {
    // Some exports have system breaks but no page breaks.
    if(expected.length!==1 || expected[0].length!==rows.reduce((n,r)=>n+r.length,0)) return null;
    let offset=0;
    expected=rows.map(group=>{
      const start=offset;
      offset+=group.length;
      return layout.pages[0].slice(start,offset);
    });
  }
  return {rows,expected};
}

// Keep all confirmed PDF edges. Only remove surplus dividers or insert
// missing ones when every edge of the smaller set has a unique match.
export function proposeScanCorrections(layout,pages,protectedBoxes={}) {
  const aligned=alignPages(layout,pages);
  if(!aligned) return null;
  const {rows,expected}=aligned;
  const protectedPages=new Set(Object.values(protectedBoxes).map(box=>box.page));
  const changes=[];
  const corrected=rows.map((group,p)=>{
    if(protectedPages.has(p+1) || group.length!==expected[p].length) return pages[p];
    const matches=group.map((boxes,r)=>compareRow(expected[p][r],boxes,layout.pageWidth));
    // Without any matching barline on the page, offer guidance only.
    if(!matches.some(m=>m?.reliable && m.matched)) return pages[p];
    return group.flatMap((boxes,r)=>{
      const match=matches[r], base=boxes[0];
      // A lone box has no internal reference. At most infer a single
      // divider from its widths and the corroborating rows on this page.
      if(!match?.reliable || !match.changes.length || (!match.matched && match.changes.length>1) ||
          boxes.some(b=>b.y!==base.y || b.h!==base.h) ||
          match.dividers.some((x,i)=>i && x-match.dividers[i-1]<.005)) return boxes;
      const fixed=match.dividers.slice(1).map((right,i)=>{
        const x=match.dividers[i];
        return {...base,x,w:right-x};
      });
      for(const change of match.changes) {
        const box=fixed[change.number-expected[p][r].first];
        changes.push({...change,page:p+1,row:r+1,box});
      }
      return fixed;
    });
  });
  return changes.length ? {original:pages,corrected,changes} : null;
}

export function findScanHint(layout,pages,label=String) {
  const aligned=alignPages(layout,pages);
  if(!aligned) return null;
  const {rows,expected}=aligned;
  for(const [p,group] of rows.entries()) {
    const page=p+1, systems=expected[p];
    if(group.length!==systems.length) {
      // A lost system or a different edition invalidates row-by-row alignment.
      const count=systems.reduce((sum,row)=>sum+row.widths.length,0);
      if(count===pages[p].length) continue;
      if(layout.pages.length===1) return null;
      return {page,kind:'row',x:.03,y:.04,w:.94,h:.92,
        message:'Page '+page+' has '+pages[p].length+' boxes. MusicXML has '+count+' measures here. Check the page layout.'};
    }
    for(const [r,boxes] of group.entries()) {
      const row=systems[r], count=row.widths.length;
      if(count===boxes.length) continue;
      const prefix='Page '+page+', row '+(r+1)+' · ';
      const {x,y,h}=boxes[0], w=boxes.at(-1).x+boxes.at(-1).w-x;
      const difference=compareRow(row,boxes,layout.pageWidth)?.changes[0];
      if(!difference) {
        const range=label(row.first)+(count===1?'':'–'+label(row.first+count-1));
        return {page,kind:'row',x,y,w,h,message:prefix+'Check for '+(boxes.length>count?'extra':'missing')+
          ' boxes. MusicXML expects '+count+' ('+range+'), found '+boxes.length+'.'};
      }
      const {kind,number,at}=difference;
      const half=Math.min(.012,at,1-at);
      const message=kind==='extra' ? 'Likely extra divider in measure '+label(number)+'. Use “Join with next” on the left box.'
        : 'Likely missing divider before measure '+label(number)+'. Use “Split at click” on the barline.';
      return {page,kind,x:at-half,y,w:half*2,h,message:prefix+message};
    }
  }
  return null;
}

export function markScanIssue(pagesRoot,hint) {
  pagesRoot.querySelector('.pdf-scan-issue')?.remove();
  if(!hint) return;
  const page=pagesRoot.querySelector('.pdf-reading-page[data-page="'+hint.page+'"]');
  if(!page) return;
  const marker=document.createElement('div');
  marker.className='pdf-scan-issue';
  marker.dataset.kind=hint.kind;
  marker.setAttribute('aria-hidden','true');
  for(const [style,key] of [['left','x'],['top','y'],['width','w'],['height','h']]) {
    marker.style[style]=hint[key]*100+'%';
  }
  page.append(marker);
}

export function revealScanIssue(pagesRoot,scroll,marker=pagesRoot.querySelector('.pdf-scan-issue')) {
  if(!marker) return;
  const rect=marker.getBoundingClientRect(), frame=scroll.getBoundingClientRect();
  // Keep the chosen page at the top of the reader even for a first-row issue.
  const top=Math.max(marker.parentElement.getBoundingClientRect().top,
    rect.top+(rect.height-scroll.clientHeight)/2);
  scroll.scrollTop+=top-frame.top;
  scroll.scrollLeft+=rect.left+(rect.width-scroll.clientWidth)/2-frame.left;
}
