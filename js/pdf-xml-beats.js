import {matchPrintedPitches} from './pdf-pitch-match.js';
import {locateBeatStrips} from './pdf-beat-placement.js';
import {hasTabBelow,sameTabPitches,fillTabGaps} from './pdf-tab-beats.js';

// Read only printed positions from the original part. The player still owns
// the clock and decides which attacks are active on each visit.
export function readXmlBeats(bars,pageWidth,staffOffset=null) {
  const tabPart=staffOffset===null && hasTabBelow(bars[0]?.parentElement);
  let divisions=1, transpose=0;
  const clefs=new Map();
  return bars.map(bar=>{
    const width=Number(bar.getAttribute('width'));
    let cursor=0, onset=0, duration=0, usable=true;
    const columns=new Map(), hidden=new Map(), continuations=new Map();
    for(const el of bar.children) {
      const type=el.localName;
      if(type==='attributes') {
        divisions=Number(el.querySelector('divisions')?.textContent) || divisions;
        const change=el.querySelector('transpose');
        if (change) transpose=Number(change.querySelector('chromatic')?.textContent || 0)+
          12*Number(change.querySelector('octave-change')?.textContent || 0);
        for (const clef of el.querySelectorAll('clef')) {
          const staff=Number(clef.getAttribute('number') || 1)-1;
          const sign=clef.querySelector('sign')?.textContent;
          const line=Number(clef.querySelector('line')?.textContent);
          const octave=Number(clef.querySelector('clef-octave-change')?.textContent || 0);
          // Diatonic number of the bottom line, with C4 = 28.
          clefs.set(staff,({G:32,C:28,F:24})[sign]-2*(line-1)+7*octave);
        }
        continue;
      }
      if(type!=='note' && type!=='backup' && type!=='forward') continue;
      if(el.querySelector('grace')) continue;
      const length=Number(el.querySelector('duration')?.textContent)/divisions;
      if(!(length>0)) {usable=false;continue;}
      if(type==='backup') {cursor-=length;continue;}
      if(!el.querySelector('chord')) {
        onset=cursor;
        cursor+=length;
      }
      duration=Math.max(duration,cursor);
      if(type==='forward' || !el.querySelector('pitch') || el.querySelector('cue')) continue;
      const continuation=el.querySelector('tie[type="stop"],tied[type="stop"]');
      const time=Math.round(onset*1e8)/1e8;
      const letter='CDEFGAB'.indexOf(el.querySelector('pitch > step')?.textContent);
      const octave=Number(el.querySelector('pitch > octave')?.textContent);
      const alter=Number(el.querySelector('pitch > alter')?.textContent || 0);
      const midi=(octave+1)*12+[0,2,4,5,7,9,11][letter]+alter;
      // A playback voice can spell out a rolled chord in several hidden notes.
      // Keep their timing and pitches separate from the printed columns.
      if (el.getAttribute('print-object')==='no' || el.querySelector('notehead')?.textContent.trim()==='none') {
        if (continuation) continue;
        if (!hidden.has(time)) hidden.set(time,new Set());
        hidden.get(time).add(midi).add(midi+transpose);
        continue;
      }
      // MusicXML tenths locate the left edge. A standard head is about
      // twelve tenths wide. Keep the leading head of a staggered chord.
      const small=tabPart && el.querySelector('type')?.getAttribute('size')==='cue';
      const x=Number(el.getAttribute('default-x'))+(small ? 4.2 : 6);
      if(!el.hasAttribute('default-x') || !(x>0 && x<width)) {
        if (!continuation) usable=false;
        continue;
      }
      const staff=Number(el.querySelector('staff')?.textContent || 1)-1;
      const pitch=octave*7+letter;
      const y=el.hasAttribute('default-y') ? Number(el.getAttribute('default-y')) : null;
      const group=continuation ? continuations : columns;
      if (!group.has(time)) group.set(time,{x,notes:[]});
      const column=group.get(time);
      column.x=Math.min(column.x,x);
      column.notes.push({x,staff:(staffOffset ?? 0)+staff,pitch,midi,sounding:midi+transpose,y,bottom:clefs.get(staff),
        ...(small && {small:true})});
    }
    // Keep an empty part's duration so a rest can accompany the other part.
    if(!usable || !(duration>0) || (staffOffset===null && !columns.size && !continuations.size) || columns.size>64) return null;
    const points=Array.from(columns,([time,column])=>({start:time/duration,...column})).sort((a,b)=>a.start-b.start);
    const playbackOnly=Array.from(hidden,([time,pitches])=>({start:time/duration,pitches}))
      .filter(h=>!points.some(p=>Math.abs(p.start-h.start)<.001));
    // In an ensemble a simultaneous attack may belong to an inactive part.
    const ties=Array.from(continuations).filter(([time])=>staffOffset!==null || !columns.has(time))
      .map(([time,column])=>({start:time/duration,...column})).sort((a,b)=>a.start-b.start);
    const tab=tabPart && points.length>0 && points.every(sameTabPitches);
    if (tab) {
      for (const column of [...points,...ties]) {
        column.notes=column.notes.filter(n=>n.staff===0);
        if (column.notes.length) column.x=Math.min(...column.notes.map(n=>n.x));
      }
    }
    return {width,pageWidth,duration,points,playbackOnly,ties:tab ? ties.filter(c=>c.notes.length) : ties,...(tab && {tab})};
  });
}

// One single staff and one grand staff, in the score's written order.
// Preserve the full set of editor keys across practice assignment changes.
export function ensembleBeats(root,writtenCount,pageWidth) {
  const parts=Array.from(root.children).filter(el=>el.localName==='part');
  const ids=Array.from(root.querySelectorAll('part-list > score-part'),el=>el.getAttribute('id'));
  if (parts.length!==2 || ids.length!==2 || ids[0]===ids[1] || !(pageWidth>0)) return null;
  const counts=parts.map(part=>Number(part.querySelector('attributes > staves')?.textContent ?? 1));
  if (counts[0]+counts[1]!==3 || counts.some(n=>n!==1 && n!==2)) return null;
  if (Array.from(root.querySelectorAll('staff-lines')).some(el=>Number(el.textContent)!==5) ||
      Array.from(root.querySelectorAll('clef > sign')).some(el=>!['G','F','C'].includes(el.textContent.trim()))) return null;
  const voices=[];
  for (const [i,part] of parts.entries()) {
    const bars=Array.from(part.children).filter(el=>el.localName==='measure');
    if (!ids[i] || ids[i]!==part.getAttribute('id') || bars.length!==writtenCount ||
        part.querySelector('multiple-rest') || !part.querySelector('note[default-x]') ||
        Array.from(part.querySelectorAll('staves')).some(el=>Number(el.textContent)!==counts[i])) return null;
    for (const el of part.querySelectorAll('note > staff')) {
      const n=Number(el.textContent);
      if (!Number.isInteger(n) || n<1 || n>counts[i]) return null;
    }
    voices.push(readXmlBeats(bars,pageWidth,i ? counts[0] : 0));
  }
  const combined=voices[0].map((upper,index)=>{
    const lower=voices[1][index];
    if (!upper || !lower || !(upper.width>0) || upper.width!==lower.width ||
        Math.abs(upper.duration-lower.duration)>1e-6) return null;
    function merge(key) {
      const columns=new Map();
      for (const bar of [upper,lower]) for (const point of bar[key]) {
        const time=Math.round(point.start*1e8);
        if (!columns.has(time)) columns.set(time,{start:point.start,x:point.x,notes:[]});
        const column=columns.get(time);
        column.x=Math.min(column.x,point.x);
        column.notes.push(...point.notes);
      }
      return [...columns.values()].sort((a,b)=>a.start-b.start);
    }
    const points=merge('points'), ties=merge('ties');
    if (points.length>64 || (!points.length && !ties.length)) return null;
    const isolated=p=>!points.some(a=>Math.abs(a.start-p.start)<.001);
    return {staffCount:3,width:upper.width,pageWidth,points,ties,
      playbackOnly:[...upper.playbackOnly,...lower.playbackOnly].filter(isolated)};
  });
  return combined.some(Boolean) ? combined : null;
}

function printUnit(box,{width,pageWidth}) {
  const span=pageWidth>0 ? width/pageWidth : box.w;
  if (!(span>0) || Math.abs(span-box.w)>Math.min(.02,box.w*.1)) return null;
  return span/width;
}

// Display only. Check the printed pitch separately so a missing tie head
// cannot affect any attack, saved marker, editor count or playback requirement.
export function printedTiePositions(box,glyphs,bar,raster) {
  if (!bar?.ties?.length || bar.ties.length>64 || !raster) return [];
  const {ties}=bar, unit=printUnit(box,bar);
  if (!unit) return [];
  const matched=matchPrintedPitches(box,{...bar,points:ties},ties,unit,glyphs ?? [],raster);
  const positions=[];
  matched?.forEach((strip,i)=>{
    if (strip && !strip.estimated) positions.push({start:ties[i].start,x:(strip.start+strip.end)/2});
  });
  return positions;
}

// Require the same rhythm and independent evidence from the PDF. A PDF
// text run may contain several heads with no individual coordinates.
function projectedStrips(box,glyphs,attacks,bar,raster) {
  if(!bar?.points?.length || !attacks?.length) return null;
  const {width,points}=bar, unit=printUnit(box,bar), right=box.x+box.w;
  if (!unit) return null;
  if (raster && points.every(p=>p.notes?.length)) {
    const matches=matchPrintedPitches(box,bar,attacks,unit,glyphs ?? [],raster);
    if (bar.staffCount===3) return matches?.map(strip=>strip?.estimated ? null : strip) ?? null;
    if (matches!==undefined) return matches;
  }
  if(bar.staffCount===3 || !glyphs?.length || attacks.length!==points.length) return null;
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

// Guitar treble reads an octave above sounding pitch, including exports
// with a plain G clef. Preserve visibly displaced unisons in a chord.
function guitarColumns(points,attacks) {
  if (points.length!==attacks.length) return null;
  const columns=[];
  for (const [i,{start,pitches}] of attacks.entries()) {
    const point=points[i];
    if (Math.abs(start-point.start)>.001) return null;
    const notes=[];
    for (const n of point.notes) {
      if (pitches?.size && !pitches.has(n.midi) && !pitches.has(n.sounding)) continue;
      if (![23,30].includes(n.bottom) || ![0,-12].includes(n.sounding-n.midi)) return null;
      const step=n.pitch-(n.sounding===n.midi ? 23 : 30);
      if (!notes.some(other=>other.step===step && Math.abs(other.x-n.x)<9))
        notes.push({staff:0,step,x:n.x});
    }
    if (!notes.length) return null;
    columns.push({start,notes});
  }
  return columns;
}

export function xmlBeatStrips(box,glyphs,attacks,bar,raster) {
  const projected=projectedStrips(box,glyphs,attacks,bar,raster);
  if (!bar?.tab || !attacks?.length) return projected;
  const direct=projected?.map(s=>s?.estimated ? null : s) ?? null;
  if (!raster || direct?.every(Boolean)) return direct;
  const columns=guitarColumns(bar.points,attacks);
  const matched=columns && locateBeatStrips(raster,box,columns,1);
  return fillTabGaps(raster,box,glyphs,bar,attacks,matched ?? direct);
}
