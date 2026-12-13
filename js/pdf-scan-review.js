import {proposeScanCorrections, revealScanIssue} from './pdf-scan-hints.js';

// Page edits replace boxes and may splice the draft. Keep both initial
// versions separate so comparing them never runs detection or saves a map.
function selectDraft(review,original) {
  const fixes=review.corrections;
  fixes.showOriginal=original;
  const source=original ? fixes.original : fixes.corrected;
  review.pages=source.map(group=>group.slice());
}

export function prepareScanReview(review,layout,protectedBoxes) {
  review.corrections=proposeScanCorrections(layout,review.pages,protectedBoxes);
  if(review.corrections) selectDraft(review,false);
}

export function scanReviewControls({byId,pagesRoot,scroll,goPage,refresh}) {
  const toggle=byId('toggle-corrections'), show=byId('show-change');
  return function render(review,overview,label) {
    pagesRoot.querySelectorAll('.pdf-scan-change').forEach(el=>el.remove());
    toggle.hidden=show.hidden=true;
    toggle.onclick=show.onclick=null;
    const fixes=review?.corrections;
    if(!fixes || !overview) return '';
    // Once the user edits either version, stay on it. Never replace hand
    // edits when returning from a page or pinning a new first measure.
    const source=fixes.showOriginal ? fixes.original : fixes.corrected;
    const edited=review.starts.some(n=>n!=null) || review.pages.some((group,p)=>
      group.length!==source[p].length || group.some((box,i)=>box!==source[p][i]));
    toggle.hidden=edited;
    toggle.textContent=fixes.showOriginal ? 'Show corrections' : 'Show original';
    toggle.onclick=edited ? null : ()=>{
      selectDraft(review,!fixes.showOriginal);
      refresh();
    };
    if(fixes.showOriginal) return edited ? '' : 'Original scan. ';

    const current=new Set(review.pages.flat());
    const changes=fixes.changes.filter(c=>current.has(c.box));
    if(!changes.length) return '';
    const markers=changes.map(({page,box,at,kind})=>{
      const marker=document.createElement('div');
      marker.className='pdf-scan-change';
      marker.dataset.kind=kind;
      marker.setAttribute('aria-hidden','true');
      marker.style.left=at*100+'%';
      marker.style.top=box.y*100+'%';
      marker.style.height=box.h*100+'%';
      pagesRoot.querySelector('.pdf-reading-page[data-page="'+page+'"]').append(marker);
      return marker;
    });
    // Comparing the original should not restart a long sequence of changes.
    let index=changes.indexOf(fixes.focused);
    function markSelected() {
      markers[index]?.classList.add('selected');
      show.textContent=index<0 || changes.length===1 ? 'Show change' :
        'Next change ('+(index+1)+'/'+changes.length+')';
    }
    show.hidden=false;
    markSelected();
    show.onclick=()=>{
      markers[index]?.classList.remove('selected');
      index=(index+1)%changes.length;
      fixes.focused=changes[index];
      markSelected();
      const {page,row,kind,number}=fixes.focused;
      const where=edited ? 'in row '+row : (kind==='extra' ? 'inside measure ' : 'before measure ')+label(number);
      const detail='Page '+page+' · '+(kind==='extra' ? 'removed divider ' : 'added divider ')+where+'.';
      const status=byId('status');
      status.querySelector('.pdf-change-detail')?.remove();
      const text=document.createElement('span');
      text.className='pdf-change-detail';
      text.textContent=' '+detail;
      status.append(text);
      goPage(page,false);
      revealScanIssue(pagesRoot,scroll,markers[index]);
    };
    const joins=changes.filter(c=>c.kind==='extra').length, splits=changes.length-joins;
    const counts=[joins && joins+(joins===1?' join':' joins'),splits && splits+(splits===1?' split':' splits')];
    return 'MusicXML preview · '+counts.filter(Boolean).join(', ')+' in green. ';
  };
}
