// Optional diagnostics for practice-latency-browser.cjs. No layout reads or
// screenshots on the hot path. A paint opportunity is not a physical display.
const assert = require('node:assert/strict');

function watchFrames() {
    const frames = [], tasks = [], changes = [];
    const clock = () => performance.timeOrigin + performance.now();
    const status = () => changes.push({at:clock(), visible:!document.hidden, focused:document.hasFocus()});
    status();
    document.addEventListener('visibilitychange',status);
    window.addEventListener('blur',status);
    window.addEventListener('focus',status);
    if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
        new PerformanceObserver(list => {
            for (const e of list.getEntries()) tasks.push({start:performance.timeOrigin+e.startTime,ms:e.duration});
        }).observe({type:'longtask'});
    }
    const origin = performance.timeOrigin;
    performance.mark('pt-frame-origin');
    function observe(timestamp) {
        const at = clock();
        const n = measurement.ready.length;
        if (n && AppState.isPlaying) {
            const marker = AppState.correctFeedbackHistory[0];
            const green = marker && GeometryEngine.liveFeedbackNodes.get(marker)?.isConnected;
            frames.push({at,t:origin+timestamp,step:n-1,green:!!green});
        }
        if (!measurement.completedInput) requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
    window.readPracticeFrames = () => ({frames,tasks,changes,origin});
}

// Optional Chrome compositor events. Locate the test renderer by its clock
// mark and keep only timing data. Trace collection can itself affect timing.
async function startTrace(page) {
    const session = await page.context().newCDPSession(page);
    const draws = [], displayed = [];
    let mark;
    session.on('Tracing.dataCollected',({value}) => {
        for (const e of value) {
            if (e.name==='pt-frame-origin') mark=e;
            if (e.name==='DrawFrame' && e.ph==='I') draws.push({ts:e.ts,pid:e.pid});
            if (e.name==='Display::FrameDisplayed' && e.ph==='I') displayed.push(e.ts);
        }
    });
    await session.send('Tracing.start',{categories:'blink.user_timing,disabled-by-default-devtools.timeline.frame,disabled-by-default-display.framedisplayed',
        transferMode:'ReportEvents'});
    return async origin => {
        const done = new Promise(resolve=>session.once('Tracing.tracingComplete',resolve));
        await session.send('Tracing.end');
        const {dataLossOccurred} = await done;
        assert(mark && !dataLossOccurred,'Incomplete compositor trace');
        const time = ts => origin + mark.args.data.startTime + (ts-mark.ts)/1000;
        const renderer = draws.filter(e=>e.pid===mark.pid).map(e=>time(e.ts)).sort((a,b)=>a-b);
        assert(renderer.length && displayed.length,'Missing compositor events');
        return {renderer,displayed:displayed.map(time).sort((a,b)=>a-b)};
    };
}

const round = n => +n.toFixed(1);
function stats(values) {
    const a = values.slice().sort((x,y)=>x-y);
    return {count:a.length,p95:a.length?round(a[Math.ceil(.95*a.length)-1]):null,
        max:a.length?round(a.at(-1)):null,over50:a.filter(n=>n>50).length,over100:a.filter(n=>n>100).length};
}
function gaps(a) { return a.slice(1).map((t,i)=>t-a[i]); }

function summarize({ready,events}, {frames,tasks,changes,origin}, trace) {
    // Exclude the final partial target and final review. Use the actual
    // callback entry time for overlap with input, separate from its timestamp.
    const start = ready[0].t, end = ready.at(-1).t;
    const inside = t => t>=start && t<end;
    const active = frames.filter(f=>inside(f.at));
    const states = [changes.filter(s=>s.at<=start).at(-1),...changes.filter(s=>inside(s.at))];
    const callbacks = new Set(active.map(f=>f.step));
    const greens = new Set(active.filter(f=>f.green).map(f=>f.step));
    const limits = ready.slice(0,-1);
    const greenMisses = limits.filter((r,i)=>!greens.has(i));
    const gapRows = [];
    for (let i=1;i<active.length;i++) {
        const a = active[i-1], b = active[i];
        if (b.at-a.at<=50 && b.t-a.t<=50) continue;
        const between = t => t>a.at && t<b.at;
        const during = events.filter(e=>between(origin+e.sentMs+e.delivery));
        const row = {startMs:round(a.at-start),ms:round(b.at-a.at),timestampMs:round(b.t-a.t),
            steps:[a.step,b.step],attacks:during.length,maxDeliveryMs:stats(during.map(e=>e.delivery)).max,
            maxHandlerMs:stats(during.map(e=>e.chord)).max,
            longestTaskMs:stats(tasks.filter(t=>t.start<b.at && t.start+t.ms>a.at).map(t=>t.ms)).max};
        if (trace) {
            // Exclude the edges to allow for compositor work already in flight.
            const middle = t => t>a.at+20 && t<b.at-20;
            row.drawsInside=trace.renderer.filter(middle).length;
            row.displayedInside=trace.displayed.filter(middle).length;
        }
        gapRows.push(row);
    }
    const diag = {durationMs:round(end-start),visible:states.every(s=>s.visible),focused:states.every(s=>s.focused),
        stateChanges:states.slice(1).map(({at,...s})=>({...s,ms:round(at-start)})),
        targets:limits.length,stepsWithoutCallback:limits.length-callbacks.size,
        withoutGreen:greenMisses.length,
        callbackGapMs:stats(gaps(active.map(f=>f.at))),timestampGapMs:stats(gaps(active.map(f=>f.t))),
        targetGapMs:stats(gaps(ready.map(r=>r.t))),
        longTaskMs:stats(tasks.filter(t=>inside(t.start)).map(t=>t.ms)),
        attackToCallbackMs:stats(events.filter(e=>inside(origin+e.sentMs) && Number.isFinite(e.frame)).map(e=>e.frame-e.playerLate)),
        largestGaps:gapRows.sort((a,b)=>b.ms-a.ms).slice(0,10)};
    if (trace) {
        diag.drawGapMs=stats(gaps(trace.renderer.filter(inside)));
        diag.displayGapMs=stats(gaps(trace.displayed.filter(inside)));
    }
    return diag;
}
// Deliberate occlusion control. Browser automation can report focus and
// visibility even while a different tab is actually in front.
async function switchTabs(page,other,count,interval) {
    await page.waitForFunction(n=>measurement.events.length>=n,Math.ceil(count/3),{timeout:count*interval+30000});
    const elapsed = () => page.evaluate(()=>Math.round(performance.timeOrigin + performance.now() - measurement.ready[0].t));
    const startMs = await elapsed();
    await other.bringToFront();
    await other.waitForTimeout(800);
    await page.bringToFront();
    return {startMs, endMs:await elapsed()};
}

module.exports = {watchFrames,startTrace,summarize,switchTabs};
