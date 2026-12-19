// Disposable Chrome context, actual notation and transport, synthetic Web MIDI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const score = fs.readFileSync(path.join(__dirname, 'fixtures/grand-staff-repeat.musicxml'), 'utf8')
    .replace(/<barline.*<\/barline>/g, '').replace(/<measure number="3">[\s\S]*?<\/part>/, '</part>');

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_savedMidiIn','piano');
            const port = {id:'piano', name:'piano', state:'connected'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
                inputs:new Map([['piano',port]]), outputs:new Map()
            })});
            window.notes = (...keys) => {
                for (const midi of keys) for (const status of [144,128]) {
                    port.onmidimessage({data:Uint8Array.of(status,midi,80), timeStamp:performance.now()});
                }
            };
            window.saved = () => JSON.parse(localStorage.getItem('pts.practiceHistory.v1') || '[]');
        });
        const el = id => page.locator('#' + id);
        const click = id => el(id).click();
        const ready = i => page.waitForFunction(index => AppState.isPlaying && !AppState.countInActive &&
            AppState.currentExpectedContext?.measureIndex === index && AppState.expectedNotes.length, i);
        const play = async () => { await click('btn-play'); await ready(0); };
        const hit = (...keys) => page.evaluate(k => notes(...k), keys);
        const saved = () => page.evaluate(() => saved());
        const finished = async n => {
            await page.waitForFunction(() => !AppState.isPlaying);
            await page.waitForFunction(count => saved().length === count, n);
        };
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles({name:'Study.musicxml',mimeType:'application/xml',buffer:Buffer.from(score)});
        await page.waitForFunction(() => !document.querySelector('#btn-play').disabled);
        await page.evaluate(() => {
            AppState.audioEnabled.instrument = AppState.audioEnabled.virtual = AppState.audioEnabled.hands = false;
            updateTempo('percent', 150);
        });
        await play();
        await finished(0); // automatic misses alone
        await play();
        await page.evaluate(() => { triggerVirtualKey(60,true,'ui'); triggerVirtualKey(60,false,'ui'); });
        await finished(0);
        await play();
        await hit(72);
        await finished(1);
        const [first] = await saved();
        assert(first.at && first.title);
        const identity = await page.evaluate(()=>HandAssignment.scoreIdentity());
        assert.deepEqual({...first, at:0, title:''}, {at:0,title:'',mode:'realtime',hands:'Both',speed:150,
            loop:'',accuracy:0,correct:0,wrong:1,missed:3,identity,measures:[1,2],attemptId:first.attemptId});
        const persisted = () => page.evaluate(()=>JSON.parse(localStorage.getItem(scoreLoopStorageKey)));
        await page.setViewportSize({width:320,height:640});
        await click('practice-status');
        const loopOptions = page.locator('#review-loop-options button');
        assert.deepEqual(await loopOptions.allTextContents(), ['1','2','1–2']);
        assert.equal(await el('review-missed').innerText(), '3');
        if (process.env.PT_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_SCREENSHOTS,'results.png')});
        assert(await el('practice-review').evaluate(e=>e.scrollWidth<=e.clientWidth));
        await page.getByRole('button',{name:'Loop measures 1 through 2'}).click();
        const checkLoop = async (min,max) => {
            assert(!await el('practice-review').isVisible());
            assert(await el('check-looper').isChecked());
            assert(await el('check-loop-countin').isEnabled());
            assert.equal(await el('val-loop-min').inputValue(),String(min));
            assert.equal(await el('val-loop-max').inputValue(),String(max));
            assert.equal(await el('slider-loop-min').inputValue(),String(min));
            assert.equal(await el('slider-loop-max').inputValue(),String(max));
            assert.deepEqual(await page.evaluate(() => [
                AppState.isPlaying, osmd.cursor.Iterator.CurrentMeasureIndex, AppState.score,
                AppState.looper, document.activeElement.id,
                !!document.querySelector('#pt-looper-group > *')
            ]), [false,min-1,{correct:0,wrong:0},{enabled:true,min,max},'btn-play',true]);
            assert.match(await el('practice-summary').textContent(),new RegExp('Loop '+min+'–'+max));
        };
        await checkLoop(1,2);
        assert.equal(await persisted(),null);
        assert.deepEqual(await saved(),[first]);
        await play();
        await hit(60);
        await click('btn-reset');
        await page.setViewportSize({width:1280,height:820});
        await click('btn-looper');
        await click('save-review-loop');
        assert.deepEqual(await persisted(),{enabled:true,min:1,max:2});
        await el('check-looper').uncheck();
        await click('btn-practice');
        assert.equal(await page.locator('#history-list li').count(),0);
        await el('mode-wait').check();
        await el('practice-lh').uncheck();
        await play();
        await hit(72);
        await click('btn-play');
        assert.deepEqual(await saved(),[first]);
        await click('btn-play');
        await ready(1);
        await hit(72);
        await click('practice-status');
        assert(await loopOptions.last().isDisabled());
        await page.keyboard.press('Escape');
        await hit(62);
        await finished(2);
        const [wait] = await saved();
        assert.deepEqual([wait.mode,wait.hands,wait.accuracy,wait.wrong,wait.missed],['wait','Right',33,2,0]);
        await click('practice-status');
        await page.getByRole('button',{name:'Loop measure 2',exact:true}).press('Enter');
        await checkLoop(2,2);
        await click('btn-play');
        await ready(1);
        await hit(72);
        await click('btn-play');
        await click('practice-status');
        assert.deepEqual(await loopOptions.allTextContents(),['2']);
        await loopOptions.first().click();
        await checkLoop(2,2);
        assert.deepEqual(await saved(),[wait,first]);
        await click('practice-status');
        await click('review-history');
        const historyRows = page.locator('#history-list li');
        assert(await historyRows.last().locator('button').first().isDisabled());
        assert.match(await historyRows.last().innerText(),/both hands/);
        await historyRows.first().getByRole('button',{name:'Loop measure 1',exact:true}).press('Enter');
        await checkLoop(1,1);
        await click('btn-looper');
        await el('val-loop-max').fill('2');
        await el('val-loop-max').press('Tab');
        assert.deepEqual(await persisted(),{enabled:false,min:1,max:2});
        await click('return-review-loop');
        assert.deepEqual(await page.evaluate(()=>AppState.looper),{enabled:false,min:1,max:2});

        await click('btn-reset');
        await click('btn-practice');
        await el('mode-follow').check();
        await el('practice-lh').check();
        await el('practice-rh').uncheck();
        await click('btn-looper');
        await el('check-looper').check();
        await el('check-loop-countin').uncheck();
        await el('val-loop-min').fill('1');
        await el('val-loop-min').press('Tab');
        await el('val-loop-max').fill('1');
        await el('val-loop-max').press('Tab');
        await play();
        for (const n of [3,4]) {
            await hit(48);
            await page.waitForFunction(count => saved().length === count, n);
            await ready(0);
        }
        await click('btn-play');
        const [a,b] = await saved();
        assert.notEqual(a.attemptId,b.attemptId);
        assert.deepEqual({...a,at:0,attemptId:null},{...b,at:0,attemptId:null});
        assert.deepEqual([a.mode,a.hands,a.loop,a.accuracy],['follow','Left','1–1',100]);
        await page.evaluate(() => { for (let i=0;i<10;i++) PracticeUI.sync(); });
        assert.equal((await saved()).length,4);
        await click('practice-status');
        await click('review-history');
        await historyRows.nth(3).waitFor();
        assert.equal(await page.locator('#history-list li').count(),4);
        assert.match(await page.locator('#history-list li').first().innerText(),/Follow · Left .*Loop 1–1/);
        await page.keyboard.press('Escape');
        // Complete two identical Wait loops and two Realtime loops on the same range.
        for (const mode of ['wait','realtime']) {
            await click('btn-reset');
            await click('btn-practice');
            await el('mode-'+mode).check();
            await play();
            const before = (await saved()).length;
            for (const offset of [1,2]) {
                await hit(60);
                await page.waitForFunction(n => saved().length === n, before + offset);
                await ready(0);
            }
            await click('btn-play');
            const [last,prev] = await saved();
            assert.deepEqual({...last,at:0,attemptId:null},{...prev,at:0,attemptId:null});
            assert.equal(last.mode,mode);
            assert.equal(last.correct,1);
        }
        const all = await saved();
        assert.equal(all.length,8);
        assert.deepEqual(all.slice(-4),[a,b,wait,first]);
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.deepEqual(await saved(),all);
        await el('file-input').setInputFiles({name:'Study.musicxml',mimeType:'application/xml',buffer:Buffer.from(score)});
        await page.waitForFunction(() => !document.querySelector('#btn-play').disabled);
        await click('practice-status');
        await click('review-history');
        await historyRows.last().getByRole('button',{name:'Loop measure 2',exact:true}).waitFor();
        assert(await historyRows.last().locator('button').first().isEnabled());
        await page.keyboard.press('Escape');
        await play();
        await hit(72);
        await click('btn-play');
        const current = () => page.evaluate(() => ({
            title:AppState.currentScoreTitle, score:AppState.score, range:AppState.looper,
            savedLoop:localStorage.getItem(scoreLoopStorageKey)
        }));
        const paused = await current();
        assert(paused.title && paused.score.wrong && paused.range.enabled && paused.savedLoop);
        await page.evaluate(() => {
            const rows = Array.from({length:50},(_,i)=>({...saved()[0],title:'Study'+i+'x'.repeat(125)}));
            localStorage.setItem('pts.practiceHistory.v1',JSON.stringify(rows));
        });
        await click('btn-practice');
        assert.equal(await el('practice-history').evaluate(e=>e.open),false);
        await page.locator('#practice-history summary').click();
        await page.waitForFunction(()=>document.querySelectorAll('#history-list li').length===50);
        for (const [width,height,theme] of [[1280,820,'light'],[1024,680,'dark'],[390,844,'dark'],[320,640,'light'],[844,390,'dark']]) {
            await page.setViewportSize({width,height});
            await page.evaluate(t=>document.documentElement.dataset.appearance=t, theme);
            await el('history-clear').scrollIntoViewIfNeeded();
            for (const id of ['practice-popup','history-list']) {
                assert(await el(id).evaluate(e=>e.scrollWidth<=e.clientWidth+1), id+' overflow at '+width);
            }
            assert(await el('history-list').evaluate(e=>e.scrollHeight>e.clientHeight));
            if (process.env.PT_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_SCREENSHOTS,'history-'+width+'.png')});
        }
        page.once('dialog', d=>d.dismiss());
        await click('history-clear');
        assert.equal((await saved()).length,50);
        page.once('dialog', d=>d.accept());
        await click('history-clear');
        assert.deepEqual(await saved(),[]);
        assert(await el('history-empty').isVisible());
        assert.deepEqual(await current(),paused);
        await page.evaluate(() => { PracticeUI.sync(); PracticeUI.scoreChanged(); });
        assert.deepEqual(await saved(),[]);
        assert.deepEqual(errors,[]);
        console.log('Practice history, MIDI, grading, pause, retry, identical loops, reload, clear and responsive layouts passed.');
    } finally { await browser.close(); }
}
main().catch(e=>{console.error(e); process.exitCode=1;});
