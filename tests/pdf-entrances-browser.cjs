const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const {openPdfMenu}=require('./pdf-menu.cjs');
const origin=process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
// Reviewed system-opening boxes and the first printed notehead centers (1440px page).
const openings=[
  {m:1,x:174,y:275,w:380,h:212,first:352.5},
  {m:5,x:87,y:680,w:351,h:212,first:178.7},
  {m:9,x:87,y:1084,w:364,h:212,first:178.7},
  {m:13,x:86,y:1489,w:365,h:212,first:178.7}
];
async function main(){
  const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(()=>{localStorage.setItem('pt_firstRunIntroSeen','true');Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});});
    const el=id=>page.locator('#'+id);
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await require('./pdf-xml-beats.cjs')(page);
    const ambiguous = await page.evaluate(async () => {
      const {rasterInset} = await import('./js/pdf-beat-anchors.js');
      const box = {x:0.1, y:0, w:0.4, h:0.5};
      const row = {left:0.1, top:0.1, bottom:0.15, gap:0.012, heads:[0.18,0.22,0.26]};
      const bass = {...row, top:0.25, bottom:0.30};
      const both = {staves:2, sounding:[0,1], filled:[0,1]};
      return [
        rasterInset(box, [row], both),
        rasterInset(box, [row, {...bass, heads:[]}], both),
        rasterInset(box, [row, {...bass, heads:[0.23,0.27,0.31]}], both)
      ];
    });
    assert.deepEqual(ambiguous, [0,0,0], 'Uncertain staff pairs retain the full-box guide');
    const leadingRest = await page.evaluate(async () => {
      const {beatInset} = await import('./js/pdf-beat-anchors.js');
      const row = ['\uE050','\uE4E3','\uE0A4','\uE0A4'].map((text,i) =>
        ({text,x:[0.05,0.15,0.3,0.5][i],y:0.2}));
      const box = {x:0,y:0,w:1,h:0.4};
      return [beatInset(box,row,false),beatInset(box,row,true)];
    });
    assert.deepEqual(leadingRest,[0,0.3],'Use a post-rest glyph only when the score confirms the rest');
    await el('file-input').setInputFiles(path.join(__dirname,'fixtures','piano-entrances.musicxml'));
    await page.waitForFunction(()=>AppState.currentScoreFileName==='piano-entrances.musicxml'&&!document.querySelector('#pdf-attach').disabled);
    const source = await page.evaluate(async()=>{
      const {writtenAttacks,printedSources}=await import('./js/pdf-written-beats.js');
      const sources=printedSources([1,1,2,2],[1,1,2,3].map(measure=>({measure})));
      return {first:writtenAttacks(1).attacks[0],bass:writtenAttacks(5).attacks[0],
        repeat:sources.get(1),collision:sources.get(2)};
    });
    assert.deepEqual(source,{first:{start:.125,notes:[{staff:0,step:6},{staff:1,step:4}]},
      bass:{start:0,notes:[{staff:1,step:4}]},repeat:1,collision:null});
    await el('pdf-file').setInputFiles(path.join(__dirname,'fixtures','piano-entrances.pdf'));
    await el('pdf-map').waitFor({state:'visible'});
    await el('pdf-find').click();
    await el('pdf-use-score').waitFor();
    assert(await el('pdf-use-score').isEnabled(),await el('pdf-status').innerText());
    const scan=await page.locator('.pdf-boxes .pdf-box').evaluateAll(boxes=>boxes.map(box=>({
      m:Number(box.textContent), x:parseFloat(box.style.left)*14.4, y:box.style.top
    })));
    assert.equal(scan.length,16);
    for(const {m,x} of openings){
      const row=scan.filter(box=>box.y===scan[m-1].y);
      assert.deepEqual(row.map(box=>box.m),[m,m+1,m+2,m+3]);
      assert(Math.abs(row[0].x-x)<2);
    }
    // This XML has explicit row breaks but no widths. Highlight the row only.
    assert(await el('pdf-show-issue').isHidden());
    await el('pdf-correct-page').click();
    await el('pdf-action').selectOption('join');
    await page.locator('#pdf-boxes .pdf-box').nth(4).evaluate(box=>box.scrollIntoView({block:'center'}));
    const fifth=await page.locator('#pdf-boxes .pdf-box').nth(4).boundingBox();
    await page.mouse.click(fifth.x+fifth.width/2,fifth.y+fifth.height/2);
    await el('pdf-use').click();
    assert.match(await el('pdf-status').innerText(),/Page 1, row 2 .*missing boxes.*5–8/);
    assert(await el('pdf-use-score').isEnabled());
    await el('pdf-show-issue').click();
    assert.equal(await page.locator('.pdf-scan-issue').getAttribute('data-kind'),'row');
    await el('pdf-cancel').click();
    assert.equal(await page.locator('.pdf-scan-issue').count(),0);
    assert(await el('pdf-show-issue').isHidden());
    for(const box of openings){
      await el('pdf-measure').selectOption(String(box.m));
      const sheet=el('pdf-sheet');
      await sheet.evaluate((s,y)=>{const v=document.querySelector('#pdf-scroll'),r=s.getBoundingClientRect();v.scrollTop+=r.top+y*r.height-v.getBoundingClientRect().top-v.clientHeight/2;},(box.y+box.h/2)/1864);
      const r=await sheet.boundingBox();
      await page.mouse.move(r.x+box.x*r.width/1440,r.y+box.y*r.height/1864);
      await page.mouse.down();
      await page.mouse.move(r.x+(box.x+box.w)*r.width/1440,r.y+(box.y+box.h)*r.height/1864,{steps:5});
      await page.mouse.up();
    }
    await el('pdf-map').click();
    for(const {m} of openings.slice().reverse()){
      await page.locator('.pdf-boxes button[data-measure="'+m+'"]').click({position:{x:2,y:6}});
      assert.equal(await page.evaluate(()=>osmd.cursor.Iterator.CurrentMeasureIndex),m-1);
    }
    await openPdfMenu(page);
    const notes=el('pdf-show-notes');
    assert(await notes.isEnabled() && !await notes.isChecked());
    const snapshot=()=>page.evaluate(()=>CompanionPDF.attachment().pdf);
    const before=await snapshot();
    await notes.check();
    assert.deepEqual(await snapshot(),{...before,showAutomaticNotes:true},'No setup or generated saved points');
    await el('pdf-visit').selectOption('0');
    await el('btn-practice').click();await el('mode-realtime').check();await el('btn-practice').click();
    await page.evaluate(()=>{
      window.entrances=[];
      window.openingRests=[];
      const begin=CompanionPDF.beginBeat;
      CompanionPDF.beginBeat=function(m,t,len,ms){
        begin(m,t,len,ms);
        const rest=document.querySelector('.pdf-rest-cursor.vertical');
        if(rest && rest.parentElement.dataset.measure==='1') {
          const rect=rest.getBoundingClientRect(), page=rest.closest('[data-page]').getBoundingClientRect();
          openingRests.push({t:t-m.AbsoluteTimestamp.RealValue, x:(rect.x+rect.width/2-page.x)*1440/page.width,
            visible:getComputedStyle(rest,'::after').content!=='none', timed:ms>0});
        }
        const active=document.querySelectorAll('.pdf-beat-mark.active-event');
        if(!active.length)return;
        const rect=active[0].getBoundingClientRect(),paper=active[0].closest('.pdf-reading-page').getBoundingClientRect();
        const box=active[0].parentElement;
        let shift;
        if(box.dataset.measure==='5' && box.classList.contains('current')){
          box.classList.remove('current');
          const other=active[0].getBoundingClientRect();
          box.classList.add('current');
          shift=Math.abs(rect.left-other.left)+Math.abs(rect.right-other.right);
        }
        const cursor=getComputedStyle(active[0],'::after');
        entrances.push({m:Number(box.dataset.measure),t:t-m.AbsoluteTimestamp.RealValue,shift,
          kind:active[0].dataset.printedPosition,
          cursor:(rect.x+parseFloat(cursor.left)-paper.x)*1440/paper.width,
          count:active.length,x:(rect.x-paper.x)*1440/paper.width,width:rect.width*1440/paper.width,
          center:(rect.x+rect.width/2-paper.x)*1440/paper.width});
      };
      updateTempo('percent',200);
    });
    await el('btn-play').click();
    await page.waitForFunction(()=>entrances.filter(e=>e.m===13).length>=8,null,{timeout:90000});
    await el('btn-play').click();
    const events=await page.evaluate(()=>entrances);
    assert(events.every(e=>e.count===1));
    const rests=await page.evaluate(()=>openingRests);
    assert.equal(rests.length,2,'Both opening visits show the rest before the first chord');
    assert(rests.every(r=>r.t===0 && r.x>174 && r.x<352.5 && r.visible && r.timed),JSON.stringify(rests));
    // The second printed onset in measure 5 is left of the proportional strip.
    // This checks the final reader output, including the actual staff pair.
    const second=events.find(e=>e.m===5 && e.t===.25);
    assert(Math.abs(second.center-231)<5,JSON.stringify(second));
    assert.equal(second.kind,'automatic');
    assert(Math.abs(second.cursor-231)<5,JSON.stringify(second));
    assert(events.filter(e=>e.kind).every(e=>e.width<25 && Math.abs(e.center-e.cursor)<.1),
      'Matched horizontal guides stay compact and centered on the vertical line');
    assert(second.shift<.1,'The active measure border must not move a matched strip');
    console.log('Bass-first measure, second strip center',second.center.toFixed(1));
    for(const {m,first} of openings){
      const row=events.filter(e=>e.m===m);
      const offsets=[0,.125,.25,.375,.5,.625,.75,.875];
      const expected=m===1?offsets.slice(1).concat(offsets.slice(1)):m===5?offsets.filter(t=>t!==.125):offsets;
      assert.deepEqual(row.map(e=>e.t),expected);
      // Both matched and approximate marks are centered on an onset.
      assert(row.every(e=>e.width>0 && e.width<25),'No feedback extends across a beat');
      const position = e => e.center;
      for(const entry of row.filter(e=>e.t===expected[0]))assert(Math.abs(position(entry)-first)<6,JSON.stringify(entry));
      console.log('Measure',m,'first strip',position(row[0]).toFixed(1),'expected',first,'attacks',row.length);
    }
    // No XML positions here. Feed two adjacent continuations between real
    // attacks to exercise a hold with feedback off and no additional markers.
    await page.locator('.pdf-boxes button[data-measure="5"]').click({position:{x:2,y:6}});
    const hold = await page.evaluate(()=>{
      const m=osmd.Sheet.SourceMeasures[4], step=m.Duration.RealValue/32;
      const t=m.AbsoluteTimestamp.RealValue + .25*m.Duration.RealValue;
      const note={isRest:()=>false}, tied={...note,NoteTie:{StartNote:note}};
      const cursor=()=>{
        const rect=document.querySelector('.pdf-tie-cursor[data-printed-position]')?.getBoundingClientRect();
        return rect && rect.left+rect.width/2;
      };
      function play(i,...notes) {
        const column={Timestamp:{RealValue:t+i*step-m.AbsoluteTimestamp.RealValue},
          StaffEntries:notes.map(n=>({VoiceEntries:[{Notes:[n]}]}))};
        CompanionPDF.beginBeat({AbsoluteTimestamp:m.AbsoluteTimestamp,Duration:m.Duration,
          VerticalSourceStaffEntryContainers:[column]},t+i*step,4*step);
        const x=cursor();
        CompanionPDF.finishBeat([]);
        return x;
      }
      function attack() {
        CompanionPDF.beginBeat(m,t,4*step);
        const mark=document.querySelector('.pdf-beat-mark.active-event');
        const x=mark.getBoundingClientRect().left+parseFloat(getComputedStyle(mark,'::after').left);
        CompanionPDF.finishBeat([]);
        return x;
      }
      const x=attack(), first=play(1,tied), second=play(2,tied);
      const toggle=document.querySelector('#pdf-show-notes');
      toggle.click();
      const horizontal=document.querySelector('.pdf-tie-cursor');
      const r=horizontal.getBoundingClientRect();
      const single=document.querySelectorAll('.pdf-beat-mark.active-event').length===1;
      const neutral=getComputedStyle(horizontal).backgroundColor==='rgba(15, 75, 155, 0.23)';
      const aligned=cursor()==null && Math.abs(r.left+r.width/2-x)<.1;
      toggle.click();
      const mixed=play(3,tied,note);
      // A shorter voice can rest or have a hidden playback note under
      // the longer chord. Neither one creates a new marker or a grade.
      const restNote={isRest:()=>true};
      const location=()=>{
        const lines=document.querySelectorAll('.pdf-beat-mark.active-event[data-printed-position]');
        if(lines.length!==1)return;
        const r=lines[0].getBoundingClientRect();
        return r.left+r.width/2;
      };
      play(0,{...note,Length:{RealValue:step}},{...note,Length:{RealValue:3*step}});
      play(1,restNote);
      const underRest=location();
      play(2,{...note,PrintObject:false,Length:{RealValue:10*step}});
      const underHidden=location();
      play(3,restNote);
      const silence=!!document.querySelector('.pdf-rest-cursor.vertical') && location()==null;
      play(0,{...note,Length:{RealValue:step}});
      const rest=play(1,restNote);
      const afterRest=play(2,tied);
      attack();
      const gap=play(2,tied);
      attack();
      play(1,tied);
      CompanionPDF.cancelBeat();
      return [single,neutral,aligned,Math.abs(first-x)<.1,Math.abs(second-x)<.1,
        Math.abs(underRest-x)<.1,Math.abs(underHidden-x)<.1,silence,mixed,rest,afterRest,gap,cursor()];
    });
    assert.deepEqual(hold,[true,true,true,true,true,true,true,true,undefined,undefined,undefined,undefined,undefined]);
    await page.evaluate(async()=>{
      const {restPosition}=await import('./js/pdf-reading-pages.js');
      const {printedRestCenters}=await import('./js/pdf-beat-anchors.js');
      const {restSpan}=await import('./js/pdf-written-beats.js');
      const expect=(v,message)=>{if(!v)throw Error(message);};
      const entry=(t,rest,len=.25)=>({Timestamp:{RealValue:t},StaffEntries:[{VoiceEntries:[
        {Notes:[{isRest:()=>rest,Length:{RealValue:len}}]}
      ]}]});
      const measure=(...columns)=>({AbsoluteTimestamp:{RealValue:0},Duration:{RealValue:1},
        VerticalSourceStaffEntryContainers:columns});
      const bar=measure(entry(0,false),entry(.25,true),entry(.5,true),entry(.75,false));
      const held=measure(entry(0,false,.75),entry(.25,false),entry(.5,true));
      expect(!restSpan(held,.5),'A sustained lower voice is not a new rest');
      const rests=printedRestCenters({x:0,y:0,w:1,h:1},[.36,.361,.62].map(x=>({x,y:.5,text:'\uE4E5'})),.04);
      const anchor=t=>t===0 ? .15 : .81;
      const position=(t,glyphs)=>restPosition({rests:glyphs,headWidth:.04},restSpan(bar,t),t,t+.25,anchor);
      expect(position(.25,rests).x===.36 && position(.5,rests).x===.62,'Follow aligned rest symbols in order');
      const a=position(.25,[.4]), b=position(.5,[.4]);
      expect(a.estimated && b.estimated && a.x>.15 && a.x<b.x && b.x<.81,'Ambiguous rests stay inside the gap');
      const gap=restPosition({headWidth:.04},restSpan(bar,.25),.25,.5,
        t=>t===0 ? null : t===12500000 ? .65 : .81,[0,12500000,75000000]);
      expect(gap.estimated && gap.x>.65 && gap.x<.81,'An unplaced neighbor still respects confirmed positions');
      const before=document.querySelectorAll('.pdf-beat-mark:not(.active-event)').length;
      CompanionPDF.beginBeat(measure(entry(0,true,1)),0,4,2000);
      const line=document.querySelector('.pdf-rest-cursor.vertical.approximate');
      const animation=line.getAnimations()[0];
      animation.pause();
      function x(ms) {
        animation.currentTime=ms;
        const r=line.getBoundingClientRect(), p=line.parentElement.getBoundingClientRect();
        return (r.x+r.width/2-p.x)/p.width;
      }
      expect(x(0)<.15 && Math.abs(x(1000)-.5)<.02 && x(2000)>.85,'Follow a full silent measure');
      const toggle=document.querySelector('#pdf-show-notes');
      toggle.click();
      expect(getComputedStyle(line,'::after').content==='none','Vertical rest cue obeys precise note cursor');
      toggle.click();
      expect(getComputedStyle(line,'::after').content!=='none','Restore a running rest without restarting it');
      CompanionPDF.finishBeat([]);
      CompanionPDF.cancelBeat();
      expect(!line.isConnected && before===document.querySelectorAll('.pdf-beat-mark:not(.active-event)').length,
        'A cancelled rest leaves no grade or line');
    });
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
