// One Chrome page and one loaded score across all passes. Request garbage
// collection only at rest. Run serially, separate from the fixed-clock benchmark.
// Arguments: passes, measures per pass, target chord spacing (ms).
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {makeScore, chords} = require('./fixtures/dense-chords.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const piano = process.env.PT_TEST_PIANO || 'standard';
const [passes, measures, spacing] = ['6','64','100'].map((v,i)=>Number(process.argv[i+2] ?? v));
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname));
assert(['standard','enhanced'].includes(piano));
assert([passes,measures,spacing].every(n=>Number.isSafeInteger(n) && n>0));
const count = measures * 16;

async function checkpoint(page, cdp) {
    // Allow queued rendering and audio work to finish before measuring retained data.
    await page.waitForTimeout(1200);
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = await cdp.send('Runtime.getHeapUsage');
    const dom = await cdp.send('Memory.getDOMCounters');
    const state = await page.evaluate(() => ({
        live:GeometryEngine.liveFeedbackNodes.size,
        marks:document.querySelectorAll('#pt-feedback-group circle').length,
        history:AppState.releasedIncorrectFeedback.length,
        pressed:AppState.pressedKeys.size,
        monitored:liveInputNotes.size,
        voices:pianoSampler.voices.size,
        reserved:AppState.earlyGraceReservations.size,
        timers:AppState.activeTimeouts.length,
        sustains:AppState.sustainedVisuals.length,
        score:{...AppState.score}
    }));
    const mib = bytes => Number.isFinite(bytes) ? +(bytes/1048576).toFixed(2) : null;
    return {heapMiB:mib(heap.usedSize), embedderMiB:mib(heap.embedderHeapUsedSize),
        backingMiB:mib(heap.backingStorageSize), ...dom, ...state};
}

function checkEmpty(sample) {
    for (const key of ['live','marks','history','pressed','monitored','voices','reserved','timers','sustains']) {
        assert.equal(sample[key],0,key+' after reset');
    }
    assert.deepEqual(sample.score,{correct:0,wrong:0});
}

// Cue on the real Wait target. The independent fixed-clock test measures
// delivery deadlines. Here we allow a slow page to catch up and record the gap.
async function playPass({count,spacing,chords}) {
    const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
    const time = () => performance.now();
    const ready = async test => {
        const limit = time()+5000;
        while (!test()) {
            if (time()>limit) throw Error('Timed out at group '+AppState.currentExpectedContext?.enrolledTime);
            await sleep(4);
        }
    };
    const midi = (status,pitch,velocity=0) => window.testInput.onmidimessage({
        data:Uint8Array.of(status,pitch,velocity),timeStamp:time()
    });
    const velocities = [32,56,84,112];
    const layers = new Set();
    const handler = [], gaps = [], frames = [];
    const p95 = values => values.length ? +values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1].toFixed(2) : null;
    const quarter = count/4;
    const start = time();
    let previous, lastFrame, maxFrameGap = 0, peakLive = 0, peakTimers = 0;
    let frameId;
    function frame(t) {
        if (lastFrame != null) {
            frames.push(t-lastFrame);
            maxFrameGap = Math.max(maxFrameGap,t-lastFrame);
        }
        lastFrame=t;
        frameId=requestAnimationFrame(frame);
    }
    frameId=requestAnimationFrame(frame);
    try {
        for (let i=0;i<count;i++) {
            if (i) await sleep(Math.max(0,previous+spacing-time()));
            await ready(()=>AppState.isPlaying && AppState.isAudioBusy && AppState.currentExpectedContext?.enrolledTime===i/16);
            const notes = chords[i%chords.length];
            const before = time();
            if (i) gaps.push(before-previous);
            previous=before;
            midi(144,83,velocities[i%4]); // one intentional wrong key on every chord
            notes.forEach((n,k)=>midi(144,n,velocities[(i+k+1)%4]));
            handler.push(time()-before);
            if (i===count-1) cancelAnimationFrame(frameId); // exclude the transition into review
            if (AppState.score.correct!==3*(i+1) || AppState.score.wrong!==i+1) {
                throw Error('Unexpected grade at '+i+' '+JSON.stringify(AppState.score));
            }
            const live = GeometryEngine.liveFeedbackNodes.size;
            peakLive = Math.max(peakLive,live);
            peakTimers = Math.max(peakTimers,AppState.activeTimeouts.length);
            if (Tone.context.state!=='running' || pianoSampler.voices.size!==4) throw Error('Missing audio at '+i);
            for (const voice of pianoSampler.voices.values()) layers.add(voice.sampler);
            if (i%16===15) {
                const red = document.querySelectorAll('#pt-feedback-group circle[fill^="rgba(231,"]').length;
                if (red!==Math.min(32,i+1) || live!==red+3) throw Error('Unexpected feedback at '+i+' '+red+' red, '+live+' live');
            }
            await sleep(Math.min(35,spacing*.35));
            midi(128,83);
            for (const n of notes) midi(128,n);
        }
    } finally { cancelAnimationFrame(frameId); }
    await ready(()=>!AppState.isPlaying);
    if (!osmd.cursor.Iterator.EndReached) throw Error('Stopped before score end');
    return {
        elapsedMs:Math.round(time()-start), peakLive, peakTimers, layers:layers.size,
        chordFirstP95ms:p95(handler.slice(0,quarter)), chordLastP95ms:p95(handler.slice(-quarter)),
        chordMaxMs:+Math.max(...handler).toFixed(2), inputGapP95ms:p95(gaps), inputGapMaxMs:+Math.max(...gaps).toFixed(1),
        frameGapP95ms:p95(frames), maxFrameGapMs:+maxFrameGap.toFixed(1),
        frameGapsOver50ms:frames.filter(ms=>ms>50).length, frames:frames.length
    };
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const cdp = await page.context().newCDPSession(page);
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
        await page.addInitScript(piano=>{
            for (const [key,value] of Object.entries({
                pt_firstRunIntroSeen:true,pt_playCountInEnabled:false,pt_trainerMode:'wait',
                pt_audioInstrument:true,pt_pianoQuality:piano,pt_savedMidiIn:'bench'
            })) localStorage.setItem(key,String(value));
            window.testInput = {id:'bench',name:'Simulated piano',state:'connected',type:'input'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
                inputs:new Map([['bench',window.testInput]]),outputs:new Map()
            })});
        },piano);
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        const xml = makeScore(measures,150);
        await page.locator('#file-input').setInputFiles({
            name:'session.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)
        });
        await page.waitForFunction(xml=>AppState.currentScoreData===xml && !activeScoreLoads &&
            typeof testInput.onmidimessage==='function',xml);
        await page.evaluate(()=>ensurePianoSamplerLoaded());
        const settings = await page.evaluate(()=>({
            renderer:osmd.Version,mode:AppState.mode,piano:pianoSampler.active,
            monitor:AppState.audioEnabled.instrument,feedback:AppState.feedbackEnabled,
            debug:FeedbackDebug.isDebugEnabled()
        }));
        assert.equal(settings.mode,'wait');
        assert.equal(settings.piano,piano);
        assert(settings.monitor && settings.feedback && !settings.debug);
        const loaded = await checkpoint(page,cdp);
        checkEmpty(loaded);
        console.log(JSON.stringify({chrome:browser.version(),...settings,passes,measures,count,spacing,loaded}));
        for (let pass=1;pass<=passes;pass++) {
            await page.locator('#btn-play').click();
            await page.waitForFunction(()=>AppState.isPlaying && AppState.isAudioBusy);
            const timing = await page.evaluate(playPass,{count,spacing,chords});
            const review = await checkpoint(page,cdp);
            await page.locator('#btn-reset').click();
            const reset = await checkpoint(page,cdp);
            console.log(JSON.stringify({pass,...timing,review,reset}));
            assert(timing.peakLive<=35);
            assert.equal(timing.layers,piano==='enhanced' ? 4 : 1);
            assert.deepEqual(review.score,{correct:count*3,wrong:count});
            assert.equal(review.marks,count);
            assert.equal(review.history,count);
            checkEmpty(reset);
            assert.deepEqual(errors,[]);
        }
    } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
