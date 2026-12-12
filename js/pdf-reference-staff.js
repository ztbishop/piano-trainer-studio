// A pitch reference for editing the PDF. Its coordinates are independent of the printed page.
export function referencePitch(note) {
  const pitch = note.TransposedPitch ?? note.Pitch;
  if (!pitch) return null;
  const {Pitch, AccidentalEnum} = opensheetmusicdisplay;
  const letter = Pitch.getNoteEnumString(pitch.FundamentalNote);
  const octave = pitch.Octave+Pitch.OctaveXmlDifference;
  if (!letter || !Number.isInteger(octave)) return null;
  const alter = pitch.AccidentalHalfTones;
  const accidental = Number.isInteger(alter)
    ? (alter<0?'♭':'♯').repeat(Math.abs(alter))
    : null;
  const name = letter+(accidental ?? ' ('+AccidentalEnum[pitch.Accidental].toLowerCase()+') ')+octave;
  return {name, accidental, step:octave*7+'CDEFGAB'.indexOf(letter), midi:note.halfTone+12};
}

function svgElement(tag, attributes) {
  const element = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  return element;
}

// Each step is one written letter. Middle C (28) occupies the shared ledger line.
const y = step => (28-step)*3.5;

export function renderReferenceStaff(host, notes) {
  host.replaceChildren();
  if (!notes?.length || notes.some(n=>n.accidental===null)) {
    host.textContent = notes?.length ? notes.map(n=>n.name).join(' · ') : 'Pitch unavailable';
    return;
  }
  const steps = notes.map(n=>n.step);
  const top = Math.min(-44,...notes.map(n=>y(n.step)-(n.accidental ? 17 : 7)));
  const bottom = Math.max(43,...notes.map(n=>y(n.step)+(n.accidental ? 11 : 7)));

  // Leave enough width for the widest sign in each accidental column (including double flats).
  const accidentalColumns = [], headSteps = [];
  const heads = [...notes].sort((a,b)=>a.step-b.step).map(note=>{
    let lane = headSteps.findIndex(last=>note.step-last>1);
    if (lane<0) lane=headSteps.length;
    headSteps[lane]=note.step;
    let column;
    if (note.accidental) {
      column = accidentalColumns.find(c=>note.step-c.lastStep>=7);
      if (!column) {
        column = {width:0};
        accidentalColumns.push(column);
      }
      column.lastStep = note.step;
      column.width = Math.max(column.width,note.accidental.length*13+3);
    }
    return {note,lane,column};
  });
  const headX = Math.max(86,38+accidentalColumns.reduce((sum,c)=>sum+c.width,0));
  let signX = headX-8;
  for (const column of accidentalColumns) {
    column.x = signX;
    signX -= column.width;
  }
  const lastHeadX = headX+(headSteps.length-1)*8;
  const width = Math.max(138,lastHeadX+18);
  const svg = svgElement('svg',{
    viewBox:'0 '+top+' '+width+' '+(bottom-top), role:'img',
    'aria-label':'Digital score pitches: '+notes.map(n=>n.name).join(', '), fill:'currentColor'
  });
  host.append(svg);
  function line(x1, x2, height, opacity) {
    svg.append(svgElement('line',{x1,x2,y1:height,y2:height,stroke:'currentColor','stroke-opacity':opacity}));
  }
  // F5–E4 and A3–G2 are the lines of treble and bass clefs, respectively.
  for (const step of [38,36,34,32,30,26,24,22,20,18]) line(3,width-3,y(step),.62);
  svg.append(svgElement('line',{x1:3,x2:3,y1:y(38),y2:y(18),stroke:'currentColor','stroke-opacity':.62}));

  // Draw both clefs as vectors so the preview works without an installed music font.
  const treble = svgElement('g',{transform:'translate(16 '+y(32)+')'});
  treble.append(svgElement('path',{
    d:'M 1 16 C 3 17 4 15 3.5 12 L -1 -16 Q -2 -25 2 -29 Q 7 -22 2 -16 C -1 -11 -10 -6 -9 1 C -8 10 5 11 7 3 C 9 -5 -1 -8 -4 -2 Q -6 2 -2 4',
    fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round'
  }),svgElement('circle',{cx:.5,cy:15,r:2.2}));
  svg.append(treble);
  const bass = svgElement('g',{transform:'translate(12 '+y(24)+')'});
  bass.append(svgElement('path',{d:'M -4 0 C -5 -8 7 -10 8 -2 C 10 7 1 13 -6 15 C 1 10 5 4 5 -2 C 5 -8 -3 -7 -4 0 Z'}),
    svgElement('circle',{cx:-2.8,cy:0,r:2.4}),svgElement('circle',{cx:11,cy:-3.5,r:1.3}),
    svgElement('circle',{cx:11,cy:3.5,r:1.3}));
  svg.append(bass);

  const ledgerSteps = new Set();
  for (const step of steps) {
    if (step===28) ledgerSteps.add(28);
    for (let s=40;s<=step;s+=2) ledgerSteps.add(s);
    for (let s=16;s>=step;s-=2) ledgerSteps.add(s);
  }
  for (const step of ledgerSteps) line(headX-8,lastHeadX+8,y(step),1);
  for (const {note,lane,column} of heads) {
    const cy = y(note.step);
    const x = headX+lane*8;
    if (column) {
      const sign = svgElement('text',{x:column.x,y:cy+(note.accidental[0]==='♯'?6:4),'text-anchor':'end',
        'font-family':'Georgia, serif','font-size':20});
      sign.textContent = note.accidental;
      svg.append(sign);
    }
    svg.append(svgElement('ellipse',{cx:x,cy,rx:4.8,ry:3.1,transform:'rotate(-18 '+x+' '+cy+')','data-pitch':note.name}));
  }
}
