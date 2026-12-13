const assert=require('node:assert/strict');

// Use the browser's MusicXML parser and the same projection as the live guide.
module.exports=async function checkXmlBeats(page){
  const result=await page.evaluate(async()=>{
    const {parseScanLayout}=await import('/js/pdf-scan-hints.js');
    const {xmlBeatStrips}=await import('/js/pdf-xml-beats.js');
    const {adjustedBeatStrip}=await import('/js/pdf-beat-placement.js');
    const note=(x,extra='')=>'<note default-x="'+x+'">'+extra+
      '<pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note>';
    const part='<part id="P1"><measure width="400"><attributes><divisions>2</divisions></attributes>'+
      '<note><rest/><duration>2</duration></note>'+note(94)+note(106,'<chord/>')+
      note(168)+note(294)+'<backup><duration>8</duration></backup>'+
      '<forward><duration>2</duration></forward>'+note(94)+note(168,'<tie type="stop"/>')+
      note(294,'<cue/>')+'</measure></part>';
    const layout=body=>parseScanLayout('<score-partwise><defaults><page-layout><page-width>1000</page-width>'+
      '</page-layout></defaults>'+body+'</score-partwise>',1);
    const bar=layout(part).beats[0];
    const attacks=[.25,.5,.75].map(start=>({start}));
    // Include a brace on the left. One printed center is offset by two tenths.
    const box={x:.085,w:.415,y:.1,h:.2};
    const glyphs=[.202,.274,.4].map(x=>({x,y:.15,text:'\uE0A4'}));
    const strips=xmlBeatStrips(box,glyphs,attacks,bar);
    return {
      centers:strips.map(s=>{
        const {start,end}=adjustedBeatStrip(0,s);
        return Math.round(1000*(box.x+box.w*(start+end)/2));
      }),
      ordered:strips.every((s,i)=>!i||s.start>=strips[i-1].end),
      multi:layout(part+part).beats,
      ambiguous:xmlBeatStrips(box,glyphs.slice(1),attacks,bar),
      wrongRow:xmlBeatStrips({...box,y:.5},glyphs,attacks,bar),
      wrongTime:xmlBeatStrips(box,glyphs,[{start:0},...attacks.slice(1)],bar),
      wrongWidth:xmlBeatStrips({...box,w:.5},glyphs,attacks,bar),
      imageOnly:xmlBeatStrips(box,null,attacks,bar)
    };
  });
  assert.deepEqual(result,{centers:[202,274,400],ordered:true,multi:null,ambiguous:null,
    wrongRow:null,wrongTime:null,wrongWidth:null,imageOnly:null});
};
