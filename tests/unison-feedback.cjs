const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('js/feedback-engine.js','utf8');
const painted=[];const state={feedbackEnabled:true,practice:{left:true,right:true},baseBpm:120,speedPercent:1,mode:'wait',earlyGraceReservations:new Map(),pressedKeys:new Set(),heldCorrectNotes:new Map(),preExpectedHeldNotes:new Set(),score:{correct:0,wrong:0}};
const ctx=vm.createContext({AppState:state,window:{},osmd:null,GeometryEngine:{getNoteAnchor:n=>n.anchor,getFeedbackAnchor:n=>n.display||n.anchor},HandAssignment:{roleForNote:n=>n.role||'right'},getResolvedStaffAssignmentIdFromNote:n=>n.staff||1,isMidiInPlayerRange:()=>true,describeLogicalNoteForDebug(){},debugLogAnchorResolution(){},debugLogEvent(){},updateScoreDisplay(){},drawFeedbackNote:(...args)=>painted.push(args)});
vm.runInContext(source.slice(source.indexOf('function drawExpectedNoteFeedback('),source.indexOf('function getCursorSvgX('))+source.slice(source.indexOf('function getCombinedTieLength(')),ctx);
vm.runInContext(fs.readFileSync('js/score-ties.js','utf8'),ctx);
const a={x:10,y:20},b={x:22,y:20};const note=(anchor,extra={})=>({anchor,halfTone:48,Length:{RealValue:.25},isRest:()=>false,...extra});
const build=notes=>ctx.buildExpectedNotesFromEntries([{Notes:notes}],0,0);
build([note(a),note(b),note(a)]);assert.equal(state.expectedNotes.length,1);assert.equal(state.expectedNotes[0].anchor,a);assert.deepEqual([...state.expectedNotes[0].anchors],[a,b]);assert.equal(state.visualNotesToStart.length,1);
ctx.drawExpectedNoteFeedback(state.expectedNotes[0],true);assert.equal(painted.length,2);assert.equal(painted[0][4],a);assert.equal(painted[1][4],b);
painted.length=0;ctx.processMissedNotes();assert.equal(state.score.wrong,1);assert.equal(painted.length,2);
painted.length=0;state.earlyGraceReservations.set(60,{measureIndex:0,timestamp:0,allowTapCarry:true});build([note(a),note(b)]);assert.equal(state.score.correct,1);assert.equal(state.expectedNotes[0].hit,true);assert.equal(painted.length,2);
painted.length=0;build([note(a),note({...a})]);assert.equal(state.expectedNotes[0].anchors.length,2);ctx.drawExpectedNoteFeedback(state.expectedNotes[0],true);assert.equal(painted.length,1);
// A shared matching coordinate may hide two heads, or two matches may share one printed head.
painted.length=0;build([note(a),note(a,{display:b})]);ctx.drawExpectedNoteFeedback(state.expectedNotes[0],true);
assert.deepEqual(painted.map(args=>args[4]),[a,b]);assert.equal(state.expectedNotes[0].anchor,a);
painted.length=0;build([note(a,{display:b}),note(b)]);ctx.drawExpectedNoteFeedback(state.expectedNotes[0],false);
assert.deepEqual(painted.map(args=>args[4]),[b]);assert.equal(state.expectedNotes[0].anchor,a);
for(const anchors of [[null,null],[null,b],[a,null]]){painted.length=0;build(anchors.map(x=>note(x)));ctx.drawExpectedNoteFeedback(state.expectedNotes[0],true);assert.equal(painted.length,1);assert.equal(painted[0][4],anchors.find(Boolean)||null);}
build([note(a),note(b,{staff:2}),note(b,{role:'left'})]);assert.equal(state.expectedNotes.length,3);
build([note(a,{PrintObject:false}),note(a,{isCueNote:true}),note(a,{Notehead:'none'}),note(a,{NoteTie:{StartNote:{}}}),note(a,{isRest:()=>true})]);assert.equal(state.expectedNotes.length,0);
painted.length=0;build([note(a),note(b)]);state.mode='realtime';state.realtimeWrongPressInCurrentContext=true;ctx.processMissedNotes();assert.equal(painted.length,0);assert.equal(state.score.wrong,2);
// Each reserved pitch can satisfy only one independent target. A future
// reservation must survive and the remaining same-pitch target can be missed.
for (const mode of ['realtime','follow']) {
    state.mode=mode;
    painted.length=0;
    const history=[];
    ctx.PracticeHistory={input:source=>history.push(source),misses(){}};
    state.score={correct:0,wrong:0};
    state.earlyGraceReservations.clear();
    state.pressedKeys.clear();
    state.heldCorrectNotes.clear();
    state.preExpectedHeldNotes.clear();
    const preferred = mode==='realtime' ? 1 : 2;
    for (const midi of [60,64,67]) {
        state.earlyGraceReservations.set(midi,{measureIndex:0,timestamp:midi===67 ? 0.25 : 0,
            staffId:preferred,handRole:'right',allowTapCarry:mode==='follow',inputSource:'midi'});
        if (mode==='realtime') state.pressedKeys.add(midi);
    }
    build([note(a),note(b,{staff:2}),note(b,{halfTone:52})]);
    // The E4 only has one surviving target, even if the preview named staff 2.
    assert.deepEqual(Array.from(state.expectedNotes,n=>n.hit),[preferred===1,preferred===2,true]);
    assert.deepEqual([...state.earlyGraceReservations.keys()],[67]);
    assert.deepEqual(history,['midi','midi']);
    assert.deepEqual(painted.map(args=>args[0]),[60,64]);
    assert.equal(state.heldCorrectNotes.get(60),mode==='realtime'?1:undefined);
    ctx.processMissedNotes();
    assert.deepEqual(state.score,{correct:2,wrong:1});
    assert.deepEqual(painted.at(-1).slice(0,3),[60,false,3-preferred]);
}
// A preview may have selected the second staff of a now-shared piano
// target. Keep its credit on that piano even if another part comes first.
ctx.HandAssignment.mergePracticeUnisons=(groups,combine)=>{
    if (!groups.size) return;
    combine(groups.get('2|right|60'),groups.get('3|left|60'));
    groups.delete('3|left|60');
};
painted.length=0;
state.earlyGraceReservations.set(60,{measureIndex:0,timestamp:0,staffId:3,allowTapCarry:true});
build([note(a),note({...a,staffIndex:1},{staff:2}),note({...b,staffIndex:2},{staff:3,role:'left'})]);
assert.deepEqual(Array.from(state.expectedNotes,n=>n.hit),[false,true]);
assert.deepEqual(painted.map(args=>args[2]),[2,3]);
console.log('Unison feedback passed: shared markers, single early credit, independent misses and wrong-note suppression.');
