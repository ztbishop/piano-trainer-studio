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
    const {scorePositions}=await import('/js/pdf-score-positions.js');
    const keys=attacks.map(a=>a.start*1e8);
    const saved={source:2,enabled:false,points:keys.map((t,i)=>({t,x:i===1 ? .23 : null,candidates:[.4]}))};
    const boxes={1:{...box,page:1},2:{...box,page:1},3:{...box,page:2},4:{...box,page:1}};
    let reads=0;
    const pdf={getPage:async n=>{
      reads++;
      if(n===2)throw Error('No usable text');
      return {getViewport:()=>({rotation:0,width:1000,height:1000,convertToViewportPoint:(x,y)=>[x,y]}),
        getTextContent:async()=>({items:glyphs.map(g=>({str:g.text,width:10,transform:[1,0,0,1,g.x*1000-5,150]}))})};
    }};
    const {rows}=await scorePositions({pdf,boxes,beats:[bar,bar,bar],check(){},
      describe:source=>({source,keys,saved:source===1||source===3 ? null : saved})});
    const draft=rows.map(r=>r.points.map(p=>p.x===null ? null : Math.round(1000*(box.x+box.w*p.x))));
    const extended={...bar,points:[...bar.points,{start:.875,x:350}]};
    const estimate=await scorePositions({pdf,boxes:{1:boxes[1]},beats:[extended],check(){},
      describe:source=>({source,keys:[...keys,87500000]})});
    // New marks cannot cross an old one. Even its suggestions are private.
    rows[1].points[1].x=.6;
    rows[1].points[1].candidates.push(.7);
    return {
      draft,reads,original:saved.points[1],enabled:rows[1].enabled,
      estimated:[...estimate.rows[0].estimated],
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
  assert.deepEqual(result,{draft:[[202,274,400],[null,180,400],[null,null,null]],reads:3,estimated:[87500000],
    original:{t:50000000,x:.23,candidates:[.4]},enabled:false,
    centers:[202,274,400],ordered:true,multi:null,ambiguous:null,
    wrongRow:null,wrongTime:null,wrongWidth:null,imageOnly:null});
};
