// Read only printed positions from the original part. The player still owns
// the clock and decides which attacks are active on each visit.
export function readXmlBeats(bars,pageWidth) {
  let divisions=1;
  return bars.map(bar=>{
    const width=Number(bar.getAttribute('width'));
    let cursor=0, onset=0, duration=0;
    const columns=new Map();
    for(const el of bar.children) {
      const type=el.localName;
      if(type==='attributes') {
        divisions=Number(el.querySelector('divisions')?.textContent) || divisions;
        continue;
      }
      if(type!=='note' && type!=='backup' && type!=='forward') continue;
      if(el.querySelector('grace')) continue;
      const length=Number(el.querySelector('duration')?.textContent)/divisions;
      if(!(length>0)) return null;
      if(type==='backup') {cursor-=length;continue;}
      if(!el.querySelector('chord')) {
        onset=cursor;
        cursor+=length;
      }
      duration=Math.max(duration,cursor);
      if(type==='forward' || el.getAttribute('print-object')==='no' || !el.querySelector('pitch') ||
          el.querySelector('cue,tie[type="stop"],tied[type="stop"]')) continue;
      if(!el.hasAttribute('default-x')) return null;
      // MusicXML tenths locate the left edge. A standard head is about
      // twelve tenths wide. Keep the leading head of a staggered chord.
      const x=Number(el.getAttribute('default-x'))+6;
      const time=Math.round(onset*1e8)/1e8;
      if(!(x>0 && x<width)) return null;
      columns.set(time,Math.min(columns.get(time) ?? Infinity,x));
    }
    if(!(duration>0) || columns.size<2 || columns.size>64) return null;
    const points=Array.from(columns,([time,x])=>({start:time/duration,x})).sort((a,b)=>a.start-b.start);
    return {width,pageWidth,points};
  });
}

// Require the same rhythm and independent evidence from the PDF. A PDF
// text run may contain several heads with no individual coordinates.
export function xmlBeatStrips(box,glyphs,attacks,bar) {
  if(!bar || !glyphs?.length || attacks?.length!==bar.points.length) return null;
  const {width,pageWidth,points}=bar;
  const span=pageWidth>0 ? width/pageWidth : box.w;
  if(!(span>0) || Math.abs(span-box.w)>Math.min(.02,box.w*.1)) return null;
  const unit=span/width, right=box.x+box.w;
  const heads=glyphs.filter(g=>/^[\uE0A2-\uE0A4]$/u.test(g.text) &&
    g.x>box.x && g.x<right && g.y>=box.y && g.y<=box.y+box.h);
  const centers=[], estimated=[];
  let confirmed=0;
  for(const [i,{start,x}] of points.entries()) {
    if(!(Math.abs(attacks[i].start-start)<.001)) return null;
    const predicted=right-(width-x)*unit;
    let best=null, distance=4*unit;
    for(const head of heads) {
      const delta=Math.abs(head.x-predicted);
      if(delta<distance) {best=head.x;distance=delta;}
    }
    if(best!=null) confirmed++;
    estimated.push(best==null);
    const center=(best ?? predicted)-box.x;
    if(center<=0 || center>=box.w || (i && center-centers[i-1]<8*unit)) return null;
    centers.push(center);
  }
  if(confirmed<Math.max(2,Math.ceil(points.length*.7))) return null;
  return centers.map((center,i)=>{
    const radius=Math.min(9*unit,center,box.w-center,
      i ? (center-centers[i-1])/2 : Infinity,
      i+1<centers.length ? (centers[i+1]-center)/2 : Infinity);
    return {start:(center-radius)/box.w,end:(center+radius)/box.w,estimated:estimated[i]};
  });
}
