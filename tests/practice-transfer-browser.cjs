// Disposable profiles. Real IndexedDB and score loading, injected grades and storage failures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const xml = fs.readFileSync(path.join(__dirname,'fixtures/grand-staff-repeat.musicxml'),'utf8');
const other = xml.replace('<step>D</step>', '<step>G</step>');
const legacy = {
    version:1, folders:[{id:'f',name:'Studies'}],
    scores:[xml,other].map((text,i)=>({id:'s'+i, title:'Same title', fileName:'Study.musicxml',
        fileType:'musicxml', folderId:i ? null : 'f', rawData:{kind:'text',text}}))
};
async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    let page;
    const errors = [];
    const el = id => page.locator('#'+id);
    const click = id => el(id).click();
    async function profile() {
        if (page) await page.context().close();
        page = await browser.newPage({viewport:{width:1280,height:820}});
        page.setDefaultTimeout(12000);
        page.on('pageerror',e=>errors.push(e.message));
        await page.route(/^https?:/,r=>new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(()=>{
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        await page.evaluate(()=>ScoreLibrary.init());
    }
    const load = async text => {
        await el('file-input').setInputFiles({name:'Study.musicxml',mimeType:'application/xml',buffer:Buffer.from(text)});
        await page.waitForFunction(data=>!activeScoreLoads && AppState.currentScoreData===data,text);
    };
    const openEditor = async () => {
        if (!await page.locator('#practice-popup.is-open').count()) await click('btn-practice');
        const section = page.locator('.practice-hand-assignment');
        if (!await section.evaluate(n=>n.open)) await section.locator('summary').click();
        await click('assignment-preview');
    };
    const restore = payload=>page.evaluate(data=>ScoreLibrary.importBackup(data),payload);
    const snapshot = () => page.evaluate(()=>({
        history:PracticeHistory.recent(),
        hands:Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('pt_handAssignment_v1_'))
            .map(k=>[k,JSON.parse(localStorage.getItem(k))])),
        loops:Object.fromEntries(Object.keys(localStorage).filter(k=>SCORE_LOOP_PREFERENCE_KEY.test(k))
            .map(k=>[k,JSON.parse(localStorage.getItem(k))]))
    }));
    const showHistory = async () => {
        await click('practice-status');
        await click('review-history');
        await page.locator('#history-list li').first().waitFor();
    };
    const shot = async name => {
        if (!process.env.PT_SCREENSHOTS) return;
        await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))));
        await page.screenshot({path:path.join(process.env.PT_SCREENSHOTS,name+'.png')});
    };
    try {
        await profile();
        await restore(legacy);
        await load(xml);
        const defaults = await page.evaluate(()=>HandAssignment.snapshot().state);
        // Save real editor output, including a note that takes precedence over its measure.
        await openEditor();
        await el('hand-preview-mode').selectOption('voice');
        await page.locator('[data-hand-preview-role="right"]').first().click();
        const hand = page.locator('.hand-preview-item:has(button[aria-pressed="true"]) select');
        await hand.selectOption('right');
        await el('hand-preview-scope').selectOption('measure');
        await hand.selectOption('left');
        await el('hand-preview-scope').selectOption('note');
        await hand.selectOption('right');
        assert.deepEqual(await page.evaluate(async ()=>(await ScoreLibrary.exportBackup()).practice.handAssignments),[],
            'Uncommitted hand edits stay out of backups');
        await click('hand-preview-done');
        const assignment = await page.evaluate(()=>HandAssignment.snapshot().state);
        assert.equal(assignment.voice['["P1","1"]'],'right');
        assert.deepEqual(assignment.overrides,{'["P1","1",0]':'left','["P1","1",0,0]':'right'});
        const beforeLoops = await page.evaluate(async ()=>(await ScoreLibrary.exportBackup()).practice);
        assert.deepEqual(beforeLoops.loops,[]);
        assert.deepEqual(beforeLoops.handAssignments.map(entry=>entry.assignment),[assignment]);
        const staff = {mode:'staff',staff:{1:'right',2:'left'},voice:{},playAccompaniment:false};
        const {full, folder, identity, otherIdentity, key, second} = await page.evaluate(async staff => {
            const identity = HandAssignment.scoreIdentity();
            const key = scoreLoopStorageKey;
            const otherIdentity = await HandAssignment.sourceIdentity(await ScoreLibrary.getScoreById('s1'));
            const second = scoreLoopKey(otherIdentity);
            localStorage.setItem(otherIdentity,JSON.stringify(staff));
            localStorage.setItem(second,JSON.stringify({enabled:true,min:3,max:4}));
            setLooperRange(1,3);
            rememberScoreLoop();
            const timer = window.setTimeout;
            // Keep the write pending during export. No events or raw score in the summary.
            try {
                window.setTimeout = () => 0;
                PracticeHistory.reset();
                PracticeHistory.begin(0);
                AppState.score = {correct:4,wrong:2};
                PracticeHistory.input('midi');
                PracticeHistory.misses(1,1);
                PracticeHistory.misses(3,1);
                PracticeHistory.finish();
            } finally { window.setTimeout = timer; }
            if (localStorage.getItem('pts.practiceHistory.v1')) throw Error('unexpected write');
            if (!setReviewLoop(2,4)) throw Error('review unavailable');
            setLooperRange(2,3);
            rememberScoreLoop();
            const full = await ScoreLibrary.exportBackup();
            const folder = await ScoreLibrary.exportBackup('f');
            if (JSON.parse(buildSettingsBackupPayload().settings[key]).enabled) throw Error('temporary loop leaked');
            return {full,folder,identity,otherIdentity,key,second};
        },staff);
        const firstHands = {scoreId:'s0',identity,assignment};
        assert.deepEqual(folder.practice.handAssignments,[firstHands]);
        assert.deepEqual([...full.practice.handAssignments].sort((a,b)=>a.scoreId.localeCompare(b.scoreId)),
            [firstHands,{scoreId:'s1',identity:otherIdentity,assignment:staff}]);
        assert.equal(full.practice.loops.length,2);
        assert.equal(folder.practice.loops.length,1);
        assert.equal(folder.practice.loops[0].identity,identity);
        assert.equal(folder.practice.loops[0].enabled,false);
        assert.equal(folder.practice.loops[0].min,1);
        assert(!('history' in folder.practice));
        const [row] = full.practice.history;
        assert.equal(row.identity,identity);
        assert.deepEqual(row.measures,[2,4]);
        assert.equal(full.practice.history.length,1);
        const partial = await page.evaluate(async id=>{
            const warnings = [];
            localStorage.setItem(id,'invalid');
            const backup = await ScoreLibrary.exportBackup(null,message=>warnings.push(message));
            return {practice:backup.practice,warnings};
        },otherIdentity);
        assert.match(partial.warnings.join(' '),/hand assignments/i);
        assert.deepEqual(partial.practice.handAssignments,[firstHands]);
        assert.deepEqual(partial.practice.loops,full.practice.loops);
        await profile();
        await restore(folder);
        const scoped = await snapshot();
        assert.deepEqual(scoped,{history:[],hands:{[identity]:assignment},loops:{[key]:{enabled:false,min:1,max:3}}});
        await restore(legacy);
        assert.deepEqual(await snapshot(),scoped);

        await profile();
        await click('btn-scores');
        await click('scores-library-tools');
        const input = el('library-backup-input');
        await input.setInputFiles([full,folder].map((data,i)=>({
            name:'practice'+i+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
        })));
        const selection = page.locator('dialog.trainer-import');
        await selection.locator('[data-import]:enabled').waitFor();
        assert(!await selection.getByLabel(/Personal history/).isChecked());
        await selection.getByLabel('Choose songs and folders').check();
        await selection.getByText('Deselect all',{exact:true}).click();
        await selection.locator('[data-tree] strong input').first().check();
        await selection.getByText('Advanced options').click();
        await selection.getByLabel('Hand assignments').uncheck();
        await selection.locator('[data-import]').click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
        assert.deepEqual(await snapshot(),{history:[],hands:{},loops:scoped.loops});
        await profile();
        await click('btn-scores');
        await click('scores-library-tools');
        await shot('transfer-menu');
        await el('library-backup-input').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(full))});
        const dialog = page.locator('dialog.scores-merge-dialog');
        await dialog.locator('[data-import]:enabled').waitFor();
        assert.match(await dialog.innerText(),/Saved loops to add: 2.*Practice attempts to add: 1/s);
        assert.match(await dialog.innerText(),/Hand assignments to add: 2\. Local assignments kept: 0/);
        assert.deepEqual(await snapshot(),{loops:{},hands:{},history:[]});
        await dialog.getByRole('button',{name:'Import',exact:true}).click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.includes('Practice attempts added: 1'));
        const restored = await snapshot();
        assert.deepEqual(restored.history,[row]);
        assert.deepEqual(restored.hands,{[identity]:assignment,[otherIdentity]:staff});
        assert.deepEqual(restored.loops[second],{enabled:true,min:3,max:4});
        assert.deepEqual(restored.loops[key],scoped.loops[key]);
        await restore(full);
        assert.deepEqual(await snapshot(),restored);
        await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({enabled:false,min:2,max:3})),key);
        await restore(full);
        assert.deepEqual((await snapshot()).loops[key],{enabled:false,min:2,max:3});
        await page.keyboard.press('Escape');

        await load(other);
        assert.deepEqual(await page.evaluate(()=>HandAssignment.snapshot().state),staff);
        await showHistory();
        const first = page.locator('#history-list li').first();
        assert.match(await first.innerText(),/matching score/);
        assert(await first.locator('button').first().isDisabled());
        await page.keyboard.press('Escape');
        await load(xml);
        assert.deepEqual(await page.evaluate(()=>HandAssignment.snapshot().state),assignment);
        await showHistory();
        const single = first.getByRole('button',{name:'Loop measure 2',exact:true});
        assert(await single.isEnabled());
        await el('practice-lh').uncheck();
        await page.waitForFunction(()=>document.querySelector('#history-list button').disabled);
        assert.match(await first.innerText(),/both hands/);
        await el('practice-lh').check();
        await page.waitForFunction(()=>!document.querySelector('#history-list button').disabled);
        const extra = structuredClone(full);
        extra.practice.history = [{...row,at:row.at-1,measures:[5]}, {...row,at:row.at-2,measures:undefined,identity:undefined}];
        await restore(extra);
        assert.equal(await page.locator('#history-list li').count(),3);
        assert(await page.locator('#history-list li').nth(1).locator('button').isDisabled());
        assert.equal(await page.locator('#history-list li').last().locator('button').count(),0);
        await page.keyboard.press('Escape');
        await click('btn-looper');
        await el('check-looper').check();
        await click('training-summary');
        await click('training-action');
        const speed = await page.evaluate(()=>AppState.speedPercent);
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:390,height:844});
        await showHistory();
        await single.scrollIntoViewIfNeeded();
        await shot('transfer-history');
        await single.press('Enter');
        assert.deepEqual(await page.evaluate(()=>[osmd.cursor.Iterator.CurrentMeasureIndex,AppState.isPlaying,
            SpeedTrainer.active,AppState.speedPercent,document.activeElement.id]),[1,false,false,speed,'btn-play']);
        await click('btn-more');
        await click('btn-more-loop');
        await el('save-review-loop').waitFor();
        await shot('transfer-review');
        assert(await el('looper-popup').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
        await click('return-review-loop');
        assert.deepEqual(await page.evaluate(()=>AppState.looper),{enabled:true,min:2,max:3});
        await single.waitFor({state:'hidden'});
        await showHistory();
        await single.click();
        await load(other);
        assert.deepEqual(await page.evaluate(()=>[AppState.looper,document.querySelector('#review-loop-actions').hidden]),
            [{enabled:true,min:3,max:4},true]);
        console.log('Fresh full and folder restore, preview, temporary loop, history controls, speed, focus and mobile passed.');

        await profile();
        await restore(full);
        const reopen = async () => {
            await page.evaluate(()=>ScoresUI.openScore({id:'s0'}));
            assert.equal(await page.evaluate(()=>AppState.currentScoreLibraryId),'s0');
            return page.evaluate(()=>HandAssignment.snapshot().state);
        };
        const resetHands = async expected => {
            assert.deepEqual(await reopen(),expected);
            const before = await snapshot();
            assert.deepEqual(before.hands[identity],expected);
            await openEditor();
            await click('hand-preview-reset');
            assert.equal(await el('hand-preview-mode').inputValue(),'staff');
            assert.deepEqual(await snapshot(),before,'Reset stays in the draft until Done');
            await click('hand-preview-done');
            assert.deepEqual(await page.evaluate(()=>HandAssignment.snapshot().state),defaults);
            assert.deepEqual(await snapshot(),{...restored,hands:{[otherIdentity]:staff}},
                'Remove only this score’s assignment, keeping other hands, loops and history');
        };
        await resetHands(assignment);
        const merged = await restore(full);
        assert.equal(merged.added,0);
        assert.match(merged.practice,/Hand assignments added: 1\. Local assignments kept: 1/);
        assert.deepEqual(await snapshot(),restored);
        assert.deepEqual(await reopen(),assignment,'Reopen restores the voice, measure and note choices');

        // An older save may have stored the default values explicitly. Even
        // though the preview looks unchanged, that record would block a merge.
        await page.evaluate(({identity,defaults})=>localStorage.setItem(identity,JSON.stringify(defaults)),{identity,defaults});
        await resetHands(defaults);
        console.log('Reset hands, saved defaults and restoring assignments to an existing score passed.');

        await profile();
        const malformed = structuredClone(full);
        delete malformed.practice.handAssignments;
        malformed.practice.loops[0].identity = 'pt_handAssignment_v1_'+'a'.repeat(32);
        malformed.practice.loops[1].min = -1;
        malformed.practice.history = [{...row,measures:[0]},null,{...row,identity:'fake'}];
        const bad = await restore(malformed);
        assert.equal(bad.added,2);
        assert.match(bad.practice,/skipped: 5/);
        assert.deepEqual(await snapshot(),{history:[],loops:{},hands:{}});
        const rejected = await page.evaluate(async data=>{
            const prepared = await ScoreLibrary.prepareBackupMerge(data);
            prepared.snapshotKey = 'simulate a stale transaction';
            try { await ScoreLibrary.applyBackupMerge(prepared); } catch (e) { return e.message; }
        },full);
        assert.match(rejected,/library changed/);
        assert.deepEqual(await snapshot(),{history:[],loops:{},hands:{}});

        // An older backup still restores loops and history without an invalid-entry warning.
        const older = structuredClone(full);
        delete older.practice.handAssignments;
        assert.doesNotMatch((await restore(older)).practice,/skipped/);
        assert.deepEqual(await snapshot(),{...restored,hands:{}});
        // Another tab saves while the import dialog is open. Keep its whole assignment,
        // including a different override, and still import the second score's assignment.
        const local = {...staff,overrides:{'["P1","5",0]':'right'}};
        const changed = await page.evaluate(async ({full,identity,local})=>{
            const plan = await ScoreLibrary.prepareBackupMerge(full);
            const preview = PracticeTransfer.merge(plan.practice);
            localStorage.setItem(identity,JSON.stringify(local));
            const result = await ScoreLibrary.applyBackupMerge(plan);
            return {preview,report:result.practice};
        },{full,identity,local});
        assert.match(changed.preview,/Hand assignments to add: 2/);
        assert.match(changed.report,/Hand assignments added: 1\. Local assignments kept: 1/);
        const kept = {...restored,hands:{[identity]:local,[otherIdentity]:staff}};
        assert.deepEqual(await snapshot(),kept);
        assert.match((await restore(full)).practice,/Hand assignments added: 0\. Local assignments kept: 2/);
        assert.deepEqual(await snapshot(),kept);

        await profile();
        const badHands = structuredClone(full);
        badHands.practice.handAssignments.find(entry=>entry.scoreId==='s0').identity = otherIdentity;
        badHands.practice.handAssignments.find(entry=>entry.scoreId==='s1').assignment.overrides = {'["P1","5",-1]':'left'};
        const skipped = await restore(badHands);
        assert.equal(skipped.added,2);
        assert.match(skipped.practice,/Invalid practice entries skipped: 2/);
        assert.deepEqual(await snapshot(),{...restored,hands:{}});
        const mixed = structuredClone(full);
        mixed.practice.loops = null;
        mixed.practice.handAssignments.push(null,firstHands,{...firstHands,scoreId:'unknown'});
        assert.match((await restore(mixed)).practice,/Invalid practice entries skipped: 4/);
        assert.deepEqual(await snapshot(),restored);
        console.log('Hand assignments, overrides, older backups, conflicts at commit and invalid entries passed.');
        for (const failure of ['blocked','full']) {
            await profile();
            const outcome = await page.evaluate(async ({data,failure})=>{
                if (failure==='blocked') Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}});
                else Storage.prototype.setItem = () => {throw new DOMException('quota','QuotaExceededError');};
                const result = await ScoreLibrary.importBackup(data);
                return {result,found:!!await ScoreLibrary.getScoreById('s1'),temporary:PracticeHistory.temporary,rows:PracticeHistory.recent()};
            },{data:full,failure});
            assert(outcome.found && outcome.temporary);
            assert.match(outcome.result.practice,/loops skipped/i);
            assert.match(outcome.result.practice,/Hand assignments skipped/);
            assert.match(outcome.result.practice,/only in this tab/);
            assert.deepEqual(outcome.rows,[row]);
        }
        assert.deepEqual(errors,[]);
        console.log('Malformed practice data, transaction rollback, denied storage and quota passed.');
        await profile();
        await click('welcome-demo');
        await page.getByText('Bach Musette in D BWV anh 126',{exact:true}).first().click();
        await page.waitForFunction(()=>AppState.currentScoreData instanceof ArrayBuffer && !activeScoreLoads);
        const mxl = await page.evaluate(async () => {
            const original = HandAssignment.scoreIdentity();
            const score = {rawData:AppState.currentScoreData, fileName:AppState.currentScoreFileName, fileType:'mxl'};
            const derived = await HandAssignment.sourceIdentity(score);
            return [original, derived, HandAssignment.scoreIdentity()];
        });
        assert(mxl[0] && mxl.every(value=>value===mxl[0]));
        assert.deepEqual(errors,[]);
        console.log('MXL transfer identity matched the original active assignment.');
    } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
