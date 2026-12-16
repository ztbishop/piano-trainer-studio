// Exercise actual gated-mode targets through the registered Web MIDI input.
// Queue distinct timestamps in one browser task, as after a main-thread stall.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {chords,makeScore} = require('./fixtures/dense-chords.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname));

function setup(mode) {
    for (const [k,v] of Object.entries({
        pt_firstRunIntroSeen:true, pt_trainerMode:mode, pt_savedMidiIn:'bench',
        pt_playCountInEnabled:false, pt_pianoQuality:'standard'
    })) localStorage.setItem(k,String(v));
    window.keys = {id:'bench',name:'Piano',state:'connected',type:'input'};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
        inputs:new Map([['bench',keys]]),outputs:new Map()
    })});
}

function observe(chords) {
    const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
    const now = () => performance.now();
    const target = () => AppState.currentExpectedContext.enrolledTime*16;
    const send = (notes,timeStamp) => {
        for (const status of [144,128]) for (const n of notes) {
            keys.onmidimessage({data:Uint8Array.of(status,n,90),timeStamp});
        }
    };
    const snapshot = () => ({...AppState.score, target:target(), held:AppState.pressedKeys.size});
    async function run(name) {
        const start = now();
        const anchor = AppState.anchorTime;
        if (AppState.mode==='wait') {
            await sleep(120);
            const stamp = now()-100;
            send(name==='partial' ? chords[0].slice(0,2) : chords[0],stamp);
            const times = {queued:stamp+83.3, simultaneous:stamp, close:stamp+5,
                stale:now()-250, future:now()+500, partial:stamp+83.3, wrong:stamp+83.3};
            send(name==='wrong' ? [83] : chords[1],times[name]);
            const immediate = snapshot();
            await sleep(60); // a stale callback must not skip a target
            return {immediate,after:snapshot()};
        }

        // 125 ms sixteenth. The same delivery at +90 ms must distinguish
        // a prompt attack at +25 from a genuinely late attack at +75.
        const play = (index,t) => send(chords[index].slice(0,2),t);
        if (name==='pair') {
            // Both chords arrive after the first deadline in the same task.
            await sleep(175);
            play(0,start+25);
            play(1,start+155);
            return {immediate:snapshot()};
        }
        if (name==='overdue') {
            play(0,start);
            // Keep the timer from firing until both MIDI messages have arrived.
            // The second chord is early, the third follows the first deadline.
            while (now()-start < 210) { /* simulated busy page */ }
            play(1,start+90);
            play(2,start+205);
            await sleep(320);
            return {after:snapshot(),reserved:AppState.earlyGraceReservations.size};
        }
        await sleep(90);
        const times = {prompt:start+25, late:start+75, expired:start-300, future:now()+500};
        play(0,times[name]);
        return {after:snapshot(), shiftMs:Math.round((AppState.anchorTime-anchor)*1000)};
    }
    const loop = playbackLoop;
    playbackLoop = function(...args) {
        const result = loop(...args);
        if (window.trial && AppState.isPlaying && AppState.currentExpectedContext && target()===0) {
            const name = window.trial;
            window.trial = null;
            window.outcome = run(name);
        }
        return result;
    };
}

async function testMode(browser,mode,names) {
    const page = await browser.newPage({viewport:{width:1280,height:820}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
    await page.addInitScript(setup,mode);
    await page.goto(origin);
    await page.evaluate(()=>window.__PT_READY__);
    const xml = makeScore(1,mode==='wait' ? 180 : 120);
    await page.locator('#file-input').setInputFiles({
        name:mode+'-queued.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)
    });
    await page.waitForFunction(xml=>AppState.currentScoreData===xml && !activeScoreLoads &&
        typeof keys.onmidimessage==='function',xml);
    assert.equal(await page.evaluate(()=>AppState.mode),mode);
    await page.evaluate(observe,chords);
    const results = {};
    for (const name of names) {
        await page.evaluate(name=>{window.trial=name;window.outcome=null;},name);
        await page.locator('#btn-play').click();
        await page.waitForFunction(()=>window.outcome!==null);
        results[name] = await page.evaluate(()=>window.outcome);
        console.log(mode,name,JSON.stringify(results[name]));
        await page.locator('#btn-reset').click();
    }
    assert.deepEqual(errors,[]);
    await page.close();
    return results;
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const wait = await testMode(browser,'wait',['queued','simultaneous','close','unstamped','stale','future','partial','wrong']);
        const follow = await testMode(browser,'follow',['prompt','late','unstamped','expired','future','pair','overdue']);
        const state = (correct,wrong,target) => ({correct,wrong,target,held:0});
        assert.deepEqual(wait.queued.immediate,state(6,0,1));
        assert.deepEqual(wait.queued.after,state(6,0,2));
        for (const name of ['simultaneous','close','unstamped','stale','future']) {
            assert.deepEqual(wait[name].immediate,state(3,3,0),name);
            assert.deepEqual(wait[name].after,state(3,3,1),name);
        }
        assert.deepEqual(wait.partial.after,state(2,3,0));
        assert.deepEqual(wait.wrong.immediate,state(3,1,1));
        assert.deepEqual(wait.wrong.after,state(3,1,1));
        for (const name of ['prompt','late','unstamped','expired','future']) {
            assert.deepEqual(follow[name].after,state(2,0,0));
            assert.equal(follow[name].shiftMs>0,name!=='prompt',name);
        }
        assert.deepEqual(follow.pair.immediate,state(4,0,1));
        assert.deepEqual(follow.overdue.after,state(6,0,3));
        assert.equal(follow.overdue.reserved,0);
    } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
