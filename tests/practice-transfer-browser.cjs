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
    const restore = payload=>page.evaluate(data=>ScoreLibrary.importBackup(data),payload);
    const snapshot = () => page.evaluate(()=>({
        history:PracticeHistory.recent(),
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
        const {full, folder, identity, key, second} = await page.evaluate(async () => {
            const identity = HandAssignment.scoreIdentity();
            const key = scoreLoopStorageKey;
            const second = scoreLoopKey(await HandAssignment.sourceIdentity(await ScoreLibrary.getScoreById('s1')));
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
            return {full,folder,identity,key,second};
        });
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
        await profile();
        await restore(folder);
        const scoped = await snapshot();
        assert.deepEqual(scoped,{history:[],loops:{[key]:{enabled:false,min:1,max:3}}});
        await restore(legacy);
        assert.deepEqual(await snapshot(),scoped);

        await profile();
        await click('btn-scores');
        await click('scores-library-tools');
        await shot('transfer-menu');
        await el('library-backup-input').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(full))});
        const dialog = page.locator('dialog.scores-merge-dialog');
        await dialog.waitFor();
        assert.match(await dialog.innerText(),/Saved loops to add: 2.*Practice attempts to add: 1/s);
        assert.deepEqual(await snapshot(),{loops:{},history:[]});
        await dialog.getByRole('button',{name:'Import',exact:true}).click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.includes('Practice attempts added: 1'));
        const restored = await snapshot();
        assert.deepEqual(restored.history,[row]);
        assert.deepEqual(restored.loops[second],{enabled:true,min:3,max:4});
        assert.deepEqual(restored.loops[key],scoped.loops[key]);
        await restore(full);
        assert.deepEqual(await snapshot(),restored);
        await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({enabled:false,min:2,max:3})),key);
        await restore(full);
        assert.deepEqual((await snapshot()).loops[key],{enabled:false,min:2,max:3});
        await page.keyboard.press('Escape');

        await load(other);
        await showHistory();
        const first = page.locator('#history-list li').first();
        assert.match(await first.innerText(),/matching score/);
        assert(await first.locator('button').first().isDisabled());
        await page.keyboard.press('Escape');
        await load(xml);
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
        const malformed = structuredClone(full);
        malformed.practice.loops[0].identity = 'pt_handAssignment_v1_'+'a'.repeat(32);
        malformed.practice.loops[1].min = -1;
        malformed.practice.history = [{...row,measures:[0]},null,{...row,identity:'fake'}];
        const bad = await restore(malformed);
        assert.equal(bad.added,2);
        assert.match(bad.practice,/skipped: 5/);
        assert.deepEqual(await snapshot(),{history:[],loops:{}});
        const rejected = await page.evaluate(async data=>{
            const prepared = await ScoreLibrary.prepareBackupMerge(data);
            prepared.snapshotKey = 'simulate a stale transaction';
            try { await ScoreLibrary.applyBackupMerge(prepared); } catch (e) { return e.message; }
        },full);
        assert.match(rejected,/library changed/);
        assert.deepEqual(await snapshot(),{history:[],loops:{}});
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
