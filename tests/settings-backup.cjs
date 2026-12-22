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
const quality = 'pt_pianoQuality', legacy = 'pt_enhancedPianoEnabled';
const readQualityOnReload = () => vm.runInContext('AppState.pianoQuality', loadState());
assert.equal(vm.runInContext('AppState.pianoQuality', context), 'enhanced');
assert.equal(vm.runInContext('DEFAULT_PREFERENCES.pianoQuality', context), 'enhanced');
assert.equal(api.get(quality), null, 'First use must not write an explicit piano choice');
assert.equal(readQualityOnReload(), 'enhanced', 'Initialized profiles without a selection use Enhanced');
const key = 'pt_handAssignment_v1_' + 'c'.repeat(32);
const dynamics = 'pt_staffDynamics_v1_' + 'd'.repeat(32);
api.import({version:1, settings:{[dynamics]:true}});
assert.equal(api.export().settings[dynamics], 'true');
assert.throws(() => api.import({version:1, settings:{[dynamics]:'invalid'}}), /expected true or false/);
assert.equal(api.get(dynamics), 'true');
api.import({version:1, settings:{[dynamics]:'false'}});
assert.equal(api.get(dynamics), 'false');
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
const beam = 'pt_autoBeam';
assert(api.keys.includes(beam));
api.import({version:1, settings:{[beam]:false}});
assert.equal(api.export().settings[beam], 'false');
assert.throws(() => api.import({version:1, settings:{[beam]:'on'}}));
assert.equal(api.get(beam), 'false');
const hideBar = 'pt_hideToolbarDuringPlayback';
assert(api.keys.includes(hideBar));
api.import({version:1, settings:{[hideBar]:true}});
assert.equal(api.export().settings[hideBar], 'true');
assert.equal(api.get(beam), null, 'Older backups use the default auto-beaming choice');
assert.throws(() => api.import({version:1, settings:{[hideBar]:'sometimes'}}));
api.set(legacy, 'invalid');
assert.equal(readQualityOnReload(), 'standard');
api.set(legacy, 'false');
assert.equal(readQualityOnReload(), 'standard');
assert.equal(api.export().settings[quality], 'standard');
api.set(legacy, 'true');
assert.equal(readQualityOnReload(), 'enhanced');
assert.equal(api.export().settings[quality], 'enhanced');
assert.equal(api.export().settings[legacy], undefined);
for (const choice of ['standard', 'enhanced', 'studio', 'concert']) {
    api.set(quality, choice);
    assert.equal(readQualityOnReload(), choice);
    const saved = api.export();
    assert.equal(saved.version, 1);
    assert.equal(saved.settings[quality], choice);
    assert.equal(saved.settings[legacy], undefined);
    api.import(saved);
    assert.equal(readQualityOnReload(), choice);
}
api.set('pt_lowLatencyPlaybackEnabled', 'true');
assert.equal(api.export().settings.pt_lowLatencyPlaybackEnabled, undefined, 'Retired synth has no place in new backups');
assert.equal(api.get('pt_lowLatencyPlaybackEnabled'), 'true', 'Reading preferences leaves the old value alone');
api.import({version:1, settings:{[quality]:'concert', pt_lowLatencyPlaybackEnabled:true}});
assert.equal(readQualityOnReload(), 'concert');
assert.equal(api.get('pt_lowLatencyPlaybackEnabled'), null, 'Import keeps the piano and discards the retired flag');
assert.equal(vm.runInContext('AppState.lowLatencyPlaybackEnabled', loadState()), undefined);
for (const enabled of [true, 'true', false, 'false']) {
    api.import({version:1, settings:{[legacy]:enabled}});
    assert.equal(api.get(quality), String(enabled) === 'true' ? 'enhanced' : 'standard');
    assert.equal(api.get(legacy), null);
}
api.set(quality, 'lossless');
assert.equal(readQualityOnReload(), 'studio');
assert.equal(api.export().settings[quality], 'studio');
assert.equal(api.get(quality), 'lossless', 'Reading older preferences must not write to storage');
api.import({[legacy]:false, [quality]:'lossless'});
assert.equal(api.get(quality), 'studio');
assert.equal(api.get(legacy), null);
assert.equal(readQualityOnReload(), 'studio');
assert.equal(api.export().settings[quality], 'studio');
for (const settings of [{[legacy]:'sometimes'}, {[quality]:'high'}, {[quality]:false}, {[quality]:['standard']}]) {
    const before = api.snapshot();
    assert.throws(() => api.import({version:1, settings}), /expected true or false|unsupported choice/);
    assert.equal(api.snapshot(), before);
}
api.set(quality, 'invalid');
api.set(legacy, 'true');
assert.equal(readQualityOnReload(), 'standard', 'Malformed quality must not load extra piano samples');
api.import({version:1, settings:{[hideBar]:true}});
assert.equal(api.get(quality), null);
assert.equal(api.get(legacy), null);
assert.equal(readQualityOnReload(), 'enhanced', 'Older backups without a selection use Enhanced');
api.set(quality, 'studio');
api.set(legacy, 'true');
vm.runInContext('clearSavedPreferences()', context);
assert.equal(api.get(quality), null);
assert.equal(api.get(legacy), null);
assert.equal(readQualityOnReload(), 'enhanced');
// The shared suite finishes by simulating a persistent storage failure.
const sharedChecks = runChecks(api);
console.log('Settings backup validation: '+sharedChecks+' shared and '+(3 + invalid.length)+' hand override checks passed (in-memory stores only).');
