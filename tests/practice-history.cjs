// Exercise the standalone recorder with a disposable, fault-injectable storage adapter.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const script = name => fs.readFileSync(path.join(__dirname,'../js/'+name+'.js'),'utf8');
const accuracy = script('trainer-core').match(/function practiceAccuracy\([\s\S]*?\n}/)[0];
const key = 'pts.practiceHistory.v1';
const store = new Map([['pt_other','untouched']]);
const state = {
    mode:'realtime', practice:{left:true,right:true}, speedPercent:0.8, looper:{enabled:false},
    score:{correct:0,wrong:1}, currentExpectedContext:{measureIndex:2}
};
let reads = 0, writes = 0, denied = false, full = false;
function recorder(identity) {
    const context = {
        AppState:state, setTimeout, clearTimeout, HandAssignment:{scoreIdentity:()=>identity},
        addEventListener(type,fn) { context[type] = fn; },
        localStorage:{
            getItem(k) { reads++; if (denied) throw Error('blocked'); return store.get(k); },
            setItem(k,v) { writes++; if (full || denied) throw Error('quota'); store.set(k,v); },
            removeItem(k) { if (denied) throw Error('blocked'); store.delete(k); }
        }
    };
    context.window = context;
    vm.runInNewContext(accuracy+'\n'+script('practice-history'), context);
    return {history:context.PracticeHistory, flush:context.pagehide};
}
const {history:h, flush} = recorder();
function pass(history, title, source='midi') {
    state.currentScoreTitle = title;
    history.reset();
    history.begin(0);
    history.input(source,true);
    history.finish();
    history.finish();
}
pass(h,'virtual','ui');
state.practice.left = state.practice.right = false;
pass(h,'listen');
state.practice.left = state.practice.right = true;
state.countInActive = true;
pass(h,'count-in');
state.countInActive = false;
pass(h,'graded');
assert.equal(reads+writes,0);
flush();
assert.equal(writes,1);
const sample = JSON.parse(store.get(key))[0];
assert.equal(sample.title,'graded');
assert.equal(sample.accuracy,0);
assert.equal(sample.speed,80);
h.clear();
h.finish();
flush();
assert(!store.has(key));
for (let i=0;i<55;i++) { pass(h,'Title '+i); flush(); }
const rows = recorder().history.recent();
assert.equal(rows.length,50);
assert.equal(rows[0].title,'Title 54');
assert.equal(rows.at(-1).title,'Title 5');
const next = rows[0].at + 200;
const sameTime = ['1','2'].map(id=>({...sample, at:next, attemptId:id.repeat(36)}));
const newer = Array.from({length:55},(_,i)=>({...sample,at:next-56+i}));
const batch = [...newer,...sameTime,sameTime[0]];
assert.equal(h.merge(batch).added,50);
assert.equal(h.recent()[0].title,'Title 54');
assert.equal(h.merge(batch,true).added,50);
assert.equal(h.merge(batch,true).added,0);
assert.equal(h.recent().length,50);
assert.equal(h.recent().at(-1).at,next-49);
assert.equal(h.recent()[0].at,next);
assert.equal(h.recent()[1].at,next);
store.set(key,JSON.stringify(rows));
h.reset();
h.begin(1);
h.input('midi',true);
h.finish();
h.reset();
h.begin(0);
h.input('midi',true);
h.interrupt();
h.finish();
flush();
assert.equal(h.recent()[0].title,'Title 54');
h.reset();
h.misses(0,1);
h.misses(0,-1);
assert.equal(h.missed,0);
assert.equal(h.reviewMeasures().length,0);
for (const m of [2,4,0,3,4,3]) h.misses(m,1);
assert.deepEqual([...h.reviewMeasures()],[1,4,5]);
for (const broken of ['bad json','null','{}','[null,32,{}]']) {
    store.set(key,broken);
    assert.equal(h.recent().length,0);
}
store.set(key,JSON.stringify([null,{...sample,at:1e16},{...sample,title:42},{...sample,accuracy:100},
    {...sample,mode:'bogus'},{...sample,hands:'bogus'},{...sample,wrong:-1},{...sample,loop:{}},{...sample,loop:'9–3'},sample]));
assert.equal(h.recent().length,1);
full = true;
pass(h,'quota');
flush();
assert(h.temporary);
assert.equal(h.recent().length,2);
assert.equal(h.recent()[0].title,'quota');
assert.equal(recorder().history.recent().length,1);
h.clear();
assert(!store.has(key));
denied = true;
const blocked = recorder();
pass(blocked.history,'session');
blocked.flush();
assert(blocked.history.temporary);
assert.equal(blocked.history.recent()[0].title,'session');
pass(blocked.history,'pending');
blocked.history.clear();
blocked.flush();
assert.equal(blocked.history.recent().length,0);
assert.equal(store.get('pt_other'),'untouched');
const corrected = recorder('pt_handAssignment_v1_'+'b'.repeat(32));
Object.assign(state,{score:{correct:1,wrong:1},currentExpectedContext:{measureIndex:2}});
denied = full = false;
corrected.history.begin(0);
corrected.history.misses(0,1);
corrected.history.input('midi',true);
corrected.history.misses(0,-1);
corrected.history.input('midi');
corrected.history.finish();
corrected.history.reset();
corrected.flush();
assert.equal(corrected.history.recent()[0].missed,0);
assert.deepEqual([...corrected.history.recent()[0].measures],[3]);
console.log('History cap, eligibility, deferred writes, duplicate prevention, review, validation, quota and denial passed.');
