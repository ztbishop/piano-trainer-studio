const assert=require('node:assert/strict');

// Use the browser's MusicXML parser and the same projection as the live guide.
module.exports=async function checkXmlBeats(page){
  const result=await page.evaluate(async()=>{
    const {parseScanLayout}=await import('/js/pdf-scan-hints.js');
    const {xmlBeatStrips,printedTiePositions}=await import('/js/pdf-xml-beats.js');
    const {noteheadWidth}=await import('/js/pdf-beat-placement.js');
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
    const pairedTab=(attributes,other='C')=>layout('<part id="P1"><measure width="400">'+
      '<attributes><staves>2</staves>'+attributes+'</attributes>'+
      note(94,'<staff>1</staff><type size="cue">quarter</type>')+
      '<backup><duration>2</duration></backup>'+
      note(94,'<staff>2</staff>').replace('<step>C','<step>'+other)+'</measure></part>').beats[0];
    const tabClef='<clef number="2"><sign>TAB</sign></clef>';
    const tuned='<staff-details number="2"><staff-lines>6</staff-lines><staff-tuning/></staff-details>';
    const tab=pairedTab(tabClef);
    const attacks=[.25,.5,.75].map(start=>({start}));
    // Include a brace on the left. One printed center is offset by two tenths.
    const box={x:.085,w:.415,y:.1,h:.2};
    const glyphs=[.202,.274,.4].map(x=>({x,y:.15,text:'\uE0A4'}));
    const strips=xmlBeatStrips(box,glyphs,attacks,bar);
    // The digital file uses treble throughout. The print switches to bass
    // after the first note. C4 moves from below to above the staff.
    const clef='<clef><sign>G</sign><line>2</line></clef>';
    const pitched=layout(part.replace('</attributes>',clef+'</attributes>')
      .replaceAll('<step>C</step>','<step>C</step><alter>1</alter>')).beats[0];
    const staff={top:140,bottom:180,lines:5,gap:10,left:100,right:500};
    const page={width:1000,height:400,pixels:new Uint8Array(400000).fill(255),staves:[staff]};
    const marks=[{x:.12,y:170/400,text:'\uE050'},{x:.24,y:150/400,text:'\uE062'},
      ...glyphs.map((g,i)=>({...g,y:(i?130:190)/400}))];
    const placed=(marks,pitch=61)=>xmlBeatStrips({...box,y:.32,h:.16},marks,
      [...attacks,{start:.875}].map(a=>({...a,pitches:new Set([pitch])})),pitched,page);
    const checked=placed(marks);
    // The original tie overlaps a new attack. Only a tie on its own gets
    // a separate cursor stop, and only with matching printed evidence.
    const tied=layout(part.replace(note(168)+note(294),note(168,'<tie type="stop"/>')+note(294))).beats[0];
    const tieSpots=glyphs=>printedTiePositions({...box,y:.32,h:.16},glyphs,tied,page);
    const ties=tieSpots(marks).map(p=>[p.start,Math.round(1000*(box.x+box.w*p.x))]);
    // No printed names. The reduced upper part holds C while the other
    // part attacks C on its first staff, then plays on its second staff.
    const ids='<part-list><score-part id="A"/><score-part id="B"/></part-list>';
    const upper='<part id="A"><measure width="400"><attributes><divisions>2</divisions>'+clef+
      '</attributes>'+note(94)+note(168,'<tie type="stop"/>')+
      '<note><rest/><duration>4</duration></note></measure></part>';
    const lower='<part id="B"><measure width="400"><attributes><divisions>1</divisions><staves>2</staves>'+
      clef+clef.replace('<clef>','<clef number="2">')+'</attributes><note><rest/><duration>1</duration></note>'+
      (note(168)+note(294,'<staff>2</staff>')).replaceAll('<duration>2','<duration>1')+
      '<note><rest/><duration>1</duration></note></measure></part>';
    const trio=layout(ids+upper+lower).beats[0];
    const full={x:.09,w:.41,y:0,h:.8};
    const raster={...page,staves:[{...staff,top:24,bottom:52,gap:7},staff,{...staff,top:240,bottom:280}]};
    const printed=[[.2,59],[.274,59],[.274,190],[.4,290]].map(([x,y])=>({x,y:y/400,text:'\uE0A4'}));
    const together=(heads=printed,image=raster,pitch=60)=>xmlBeatStrips(full,heads,
      [0,.25,.5].map(start=>({start,pitches:new Set([pitch])})),trio,image);
    const onOtherStaff=printed.map((g,i)=>i===0 ? {...g,y:190/400} : g);
    const {printedColumnKind}=await import('/js/pdf-written-beats.js');
    const held={isRest:()=>false,NoteTie:{StartNote:{}}}, fresh={isRest:()=>false};
    const measure={AbsoluteTimestamp:{RealValue:1},VerticalSourceStaffEntryContainers:[
      {Timestamp:{RealValue:.25},StaffEntries:[held,fresh].map(n=>({VoiceEntries:[{Notes:[n]}]}))},
      {Timestamp:{RealValue:.5},StaffEntries:[null,{VoiceEntries:[{Notes:[fresh]}]}]}
    ]};
    const onlyUpper=n=>n===held;
    const ensemble={
      staves:trio.points.map(p=>p.notes.map(n=>n.staff)),
      kinds:[printedColumnKind(measure,1.25,onlyUpper),printedColumnKind(measure,1.5,onlyUpper),
        printedColumnKind(measure,1.25),printedColumnKind(measure,1.25,n=>n===fresh)],
      centers:together().map(s=>Math.round(1000*(full.x+full.w*(s.start+s.end)/2))),
      held:printedTiePositions(full,printed,trio,raster).map(p=>p.start),
      wrongStaff:together(onOtherStaff)?.[0] ?? null,
      wrongPitch:together(printed,raster,61),
      missingStaff:together(printed,page),
      noGeometry:xmlBeatStrips(full,printed,trio.points,trio),
      tab:layout(ids+upper+lower.replace('<sign>G','<sign>TAB')).beats,
      changedStaves:layout(ids+upper+lower.replace('</attributes>','<staves>1</staves></attributes>')).beats,
      wrongIndex:layout(ids+upper+lower.replace('<staff>2','<staff>3')).beats,
      rest:layout(ids+upper.replace(note(94),'<note><rest/><duration>2</duration></note>')+lower)
        .beats[0].points.map(p=>p.start),
      reordered:layout(ids+lower+upper).beats,
      wrongWidth:layout(ids+upper+lower.replace('400','399')).beats,
      wrongDuration:layout(ids+upper+lower.replace('<duration>1','<duration>2')).beats
    };
    // A hidden voice shares one printed onset and adds a playback-only one.
    const hidden=note(0).replace('default-x="0"','print-object="no"');
    const headless=note(0,'<notehead>none</notehead>');
    const rolled=layout(part.replace('<note><rest/><duration>2</duration></note>',headless)
      .replace('<forward><duration>2</duration></forward>'+note(94),hidden+hidden)).beats[0];
    const {scorePositions}=await import('/js/pdf-score-positions.js');
    const keys=attacks.map(a=>a.start*1e8);
    // Retain an older manual position even if the pitch matcher now returns
    // a null strip there. The other three positions are still matchable.
    const rendered={getPage:async()=>({
      getViewport:()=>({rotation:0,width:1000,height:400,convertToViewportPoint:(x,y)=>[x,y]}),
      getTextContent:async()=>({items:marks.map(g=>({str:g.text,width:10,transform:[1,0,0,1,g.x*1000-5,g.y*400]}))}),
      render:({canvasContext:c})=>{
        c.fillStyle='white';c.fillRect(0,0,1000,400);
        c.fillStyle='black';
        for(let y=140;y<=180;y+=10)c.fillRect(100,y,400,1);
        return {promise:Promise.resolve()};
      }
    })};
    const withExtra=[...keys,87500000];
    const reopened=await scorePositions({pdf:rendered,boxes:{1:{...box,page:1,y:.32,h:.16}},
      beats:[pitched],check(){},describe:source=>({source,keys:withExtra,
        saved:{source,points:withExtra.map((t,i)=>({t,x:i===3 ? .95 : null}))}})});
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
      tab:[tab.tab,tab.points[0].notes.length,tab.points[0].notes[0].small,pairedTab(tuned).tab,
        !!pairedTab('').tab,!!pairedTab(tabClef,'D').tab],
      ensemble,ties,mixed:bar.ties,missing:tieSpots(marks.filter(g=>g.x!==.274)),attacks:tied.points.map(p=>p.start),
      draft,reads,original:saved.points[1],enabled:rows[1].enabled,
      hidden:rolled.playbackOnly.map(h=>[h.start,...h.pitches]),
      reopened:reopened.rows[0].points.map(p=>p.x===.95?'saved':p.x!==null),
      clefChange:checked.map(Boolean),
      wrongAccidental:placed(marks,60),
      wrongHeight:placed(marks.map((g,i)=>i<2 ? g : {...g,y:g.y+.025})),
      estimated:[...estimate.rows[0].estimated],
      headWidths:[noteheadWidth({...box,y:.32,h:.16},page,bar)*box.w*1000,
        noteheadWidth(box,null,bar)*bar.width,noteheadWidth(box)*box.w*1000].map(w=>+w.toFixed(1)),
      centers:strips.map(({start,end})=>Math.round(1000*(box.x+box.w*(start+end)/2))),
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
    tab:[true,1,true,true,false,false],
    ensemble:{staves:[[0],[1],[2]],centers:[200,274,400],held:[.25],wrongStaff:null,wrongPitch:null,
      kinds:['tie','hidden','attack','attack'],changedStaves:null,wrongIndex:null,rest:[.25,.5],
      missingStaff:null,noGeometry:null,tab:null,reordered:null,wrongWidth:null,wrongDuration:null},
    ties:[[.5,274]],mixed:[],missing:[],attacks:[.25,.75],
    hidden:[[0,60]],reopened:[true,true,true,'saved'],
    clefChange:[true,true,true,false],wrongAccidental:null,wrongHeight:null,
    original:{t:50000000,x:.23,candidates:[.4]},enabled:false,
    headWidths:[12.5,12.5,10],centers:[202,274,400],ordered:true,multi:null,ambiguous:null,
    wrongRow:null,wrongTime:null,wrongWidth:null,imageOnly:null});
};
