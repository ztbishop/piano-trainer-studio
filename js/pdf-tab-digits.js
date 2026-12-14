// Adapted from Guitar Trainer Studio's PDF fingering reader (AGPL-3.0).
export const pdfTabTunings = {
  standard: [64,59,55,50,45,40],
  'drop-d': [64,59,55,50,45,38]
};

// Read one six-line system at a time. Numbers above the TAB, including
// finger numbers on the notation staff, must never become fret positions.
export function systemChords(staff,items,pixels,width) {
  const digits=[], unreadable=[];
  for (const item of items) {
    const {x,y,height,span,tokens}=item;
    const center=x+span/2;
    if (height<staff.gap*.8 || height>staff.gap*1.5 || center<staff.left || center>staff.right) continue;
    const line=(y-height*.34-staff.top)/staff.gap, nearest=Math.round(line);
    if (nearest<0 || nearest>5 || Math.abs(line-nearest)>.24) continue;
    const centers=tokens.length===1 ? [center] :
      printedTokenCenters(pixels,width,x,span,staff.top+nearest*staff.gap,staff.gap,tokens);
    if (centers && centers.every(value=>value>=staff.left && value<=staff.right)) {
      tokens.forEach((token,i)=>digits.push({x:centers[i],string:nearest+1,fret:Number(token)}));
    }
    else {
      unreadable.push({left:x-staff.gap*.45,right:x+span+staff.gap*.45});
      digits.push({x:center}); // Keep a break even if no other string has a note here.
    }
  }
  digits.sort((a,b)=>a.x-b.x);
  const groups=[];
  for (const digit of digits) {
    const {x,string,fret}=digit;
    if (!groups.length || x-groups.at(-1).x>staff.gap*.45) groups.push({x,notes:[]});
    groups.at(-1).notes.push({string,fret});
  }
  return groups.map(({notes,x})=>{
    const clear=!unreadable.some(({left,right})=>x>=left && x<=right);
    const unique=new Set(notes.map(n=>n.string)).size===notes.length;
    return {x,notes:clear && unique ? notes : null};
  });
}

// PDF.js can combine several frets on a string into one text item. Read the
// values from its text and locate each token from ink above/below the string.
export function printedTokenCenters(pixels,width,left,span,line,gap,tokens) {
  const groups=[];
  for(let x=Math.max(0,Math.floor(left));x<Math.min(width,Math.ceil(left+span));x++) {
    let ink=0;
    for(let y=Math.ceil(line-gap*.46);y<=line+gap*.46;y++) {
      if(Math.abs(y-line)>gap*.13 && pixels[y*width+x]<160) ink++;
    }
    if(ink<2) continue;
    const last=groups.at(-1);
    if(last && x-last.end<=gap*.35) {
      if(x>last.end+1) last.digits++;
      last.end=x;
    } else groups.push({start:x,end:x,digits:1});
  }
  if(groups.length!==tokens.length) return null;
  if(groups.some(({start,end,digits},i)=>digits!==tokens[i].length || end-start+1<gap*.2*tokens[i].length ||
      end-start+1>gap*.92*tokens[i].length)) return null;
  return groups.map(group=>(group.start+group.end)/2);
}
