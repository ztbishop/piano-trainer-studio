const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const runChecks=require('../docs/diagnostics/settings-backup-cases.js');
const local={},session={};let writes=0,failKey;
function store(data){return new Proxy(data,{get(target,key){
 if(key==='getItem')return k=>target[k]??null;
 if(key==='setItem')return(k,v)=>{writes++;if(k===failKey){failKey=null;throw Error('Simulated quota');}target[k]=String(v);};
 if(key==='removeItem')return k=>{writes++;delete target[k];};return target[key];
}});}
const document={body:{appendChild(){}},getElementById:()=>null,createElement:()=>({style:{},setAttribute(){},appendChild(){}})};
const window={localStorage:store(local),sessionStorage:store(session)};
Object.defineProperty(window,'indexedDB',{get(){throw Error('Settings must never access score storage');}});
function loadState() {
    const context=vm.createContext({window,document,console});
    for(const file of ['storage','trainer-state'])vm.runInContext(fs.readFileSync('js/'+file+'.js','utf8'),context);
    return context;
}
const context=loadState();
const api=vm.runInContext('({validate:validateSettingsBackupPayload,import:importSettingsBackupPayload,export:buildSettingsBackupPayload,keys:RESETTABLE_PREFERENCE_KEYS})',context);
Object.assign(api,{get:k=>local[k]??null,set:(k,v)=>{local[k]=v;},snapshot:()=>JSON.stringify({local,session,writes}),localSnapshot:()=>JSON.stringify(local),failOnce:k=>{failKey=k;}});
const key = 'pt_handAssignment_v1_' + 'c'.repeat(32);
const assignment = {mode:'voice', staff:{1:'right',2:'left'}, voice:{'["P1","5"]':'left'}};
const overrides = {'["P1","5",0]':'right', '["P1","5",0,0]':'left', '["P2","5",26,4]':'right'};
const backup = value => ({version:1, settings:{[key]:JSON.stringify(value)}});
for (const source of [assignment, {...assignment, overrides:{}}, {...assignment, overrides}]) {
    api.import(backup(source));
    const exported = api.export();
    api.import(exported);
    assert.deepEqual(JSON.parse(api.get(key)), source);
}
const invalid = [
    null, [], 'left', {'["P1","5",1]':'ignore'}, {'["P1","5",0,0]':'accompaniment'},
    ...['bad', '["P1","5"]', '["P1","5",1,2,3]', '["","5",1]', '["P1"," ",1]', '[1,"5",1]',
        '["P1",5,1]', '["P1","5","1"]', '["P1","5",-1]', '["P1","5",1,-1]', '["P1","5",1,0.1]',
        '["P1","5",0,9007199254740992]', '["P1","5", 1]'].map(id => ({[id]:'left'}))
];
for (const overrides of invalid) {
    const before = api.snapshot();
    assert.throws(() => api.import(backup({...assignment, overrides})), /hand override/);
    assert.equal(api.snapshot(), before, 'Invalid overrides must reject the entire import before any writes');
}
const hideBar = 'pt_hideToolbarDuringPlayback';
assert(api.keys.includes(hideBar));
api.import({version:1, settings:{[hideBar]:true}});
assert.equal(api.export().settings[hideBar], 'true');
assert.throws(() => api.import({version:1, settings:{[hideBar]:'sometimes'}}));
const enhanced = 'pt_enhancedPianoEnabled';
const readEnhancedOnReload = () => vm.runInContext('AppState.enhancedPianoEnabled', loadState());
assert.equal(vm.runInContext('AppState.enhancedPianoEnabled', context), false);
api.import({version:1, settings:{[enhanced]:true}});
assert.equal(api.export().settings[enhanced], 'true');
assert.equal(readEnhancedOnReload(), true);
const beforeInvalidPiano = api.snapshot();
assert.throws(() => api.import({version:1, settings:{[enhanced]:'sometimes'}}), /expected true or false/);
assert.equal(api.snapshot(), beforeInvalidPiano);
api.import({version:1, settings:{[hideBar]:true}});
assert.equal(api.get(enhanced), null, 'Older backups should leave enhanced piano off');
assert.equal(readEnhancedOnReload(), false);
api.import({version:1, settings:{[enhanced]:true}});
vm.runInContext('clearSavedPreferences()', context);
assert.equal(api.get(enhanced), null, 'Reset must remove the enhanced piano preference');
// The shared suite finishes by simulating a persistent storage failure.
const sharedChecks = runChecks(api);
console.log('Settings backup validation: '+sharedChecks+' shared and '+(3 + invalid.length)+' hand override checks passed (in-memory stores only).');
