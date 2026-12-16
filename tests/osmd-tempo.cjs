// Run the actual tempo, count-in and Wait metronome code with a deterministic
// clock. The browser study checks the real OSMD iterator and Realtime windows.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {test} = require('node:test');
const vm = require('node:vm');
const core = fs.readFileSync('js/trainer-core.js', 'utf8');

function section(start, end) {
    const a = core.indexOf(start), b = core.indexOf(end, a);
    assert(a >= 0 && b > a, start);
    return core.slice(a,b);
}

function fixture(bpm) {
    const measure = {TempoInBPM:bpm, ActiveTimeSignature:{Numerator:2, Denominator:4}};
    const sheet = {HasBPMInfo:true, SourceMeasures:[measure]};
    const it = {CurrentMeasureIndex:0, CurrentBpm:bpm, CurrentTempoChangingExpression:{PlaybackTempoInBpm:bpm}};
    const state = {mode:'wait', isPlaying:true, countInActive:false, baseBpm:bpm, speedPercent:1,
        waitTempo:{baseBpm:bpm,bpm}};
    const clicks = [], timers = new Map();
    let now = 0, id = 0;
    const ctx = vm.createContext({
        AppState:state, osmd:{Sheet:sheet, cursor:{Iterator:it}},
        Tone:{now:() => now / 1000, Transport:{bpm:{value:bpm}}},
        document:{getElementById:key => ({checked:key === 'check-metronome'})},
        speedSlider:{}, speedInput:{}, bpmInput:{value:Math.round(bpm)},
        playMetronomeClick(accent) { clicks.push({at:now, count:state.countInActive, accent}); },
        setTimeout(fn, delay) { timers.set(++id, {fn, at:now + delay}); return id; },
        clearTimeout(key) { timers.delete(key); }
    });
    ctx.window = ctx;
    for (const [start,end] of [
        ['let scheduledMetronomeEventIds', 'function getMetronomeClickSpec('],
        ['function clearScheduledMetronomeEvents(', 'function rebuildMeasureTimingCache('],
        ['function scheduleMetronomeForPlaybackWindow(', '// SCORING DISPLAY LOGIC'],
        ['// Stop invalidates callbacks', "document.getElementById('canvas-wrapper')"],
        ['function updateTempo(', 'speedSlider.addEventListener(']
    ]) vm.runInContext(section(start,end), ctx);

    function until(time) {
        let events = 0;
        while (timers.size) {
            const [key,timer] = [...timers].sort((a,b) => a[1].at - b[1].at)[0];
            if (timer.at > time) break;
            assert(++events < 100, 'Clock must advance');
            timers.delete(key);
            now = timer.at;
            timer.fn();
        }
        now = time;
    }
    function check(times, accents) {
        assert.deepEqual(clicks.map(c => c.accent), accents);
        // Score clicks are requested up to 8 ms ahead of the nominal beat.
        for (const [i,time] of times.entries()) {
            assert(Math.abs(clicks[i].at - time) < 9, 'Expected a click near ' + time + ' ms, got ' + clicks[i].at);
        }
    }
    function openStep() {
        ctx.syncStepTempo();
        ctx.scheduleMetronomeForPlaybackWindow(now / 1000, it.CurrentMeasureIndex, 0, 60 / state.baseBpm, 1);
    }
    return {ctx, sheet, it, state, clicks, until, check, openStep};
}

test('Wait counts in and resumes at the chosen rate even when the loop starts at a different score tempo', () => {
    const f = fixture(80.5);
    f.ctx.startWaitModeMetronome(0);
    f.until(300);
    // Loop to a 160 BPM opening. The pending old click falls during the count.
    f.it.CurrentBpm = f.it.CurrentTempoChangingExpression.PlaybackTempoInBpm = 160;
    f.ctx.doCountInAndStart(f.openStep);
    f.until(3300);
    assert.deepEqual(f.clicks.map(c => c.count), [false,true,true,false,false,false]);
    f.check([0,...[0,1,2,3,4].map(i => 300 + i * 60000 / 80.5)], [true,true,false,true,false,true]);
});

test('Wait holds the selected BPM through score changes until a manual edit', () => {
    const f = fixture(120);
    f.ctx.startWaitModeMetronome(0);
    for (const [time,bpm] of [[75,114.8],[200,110],[325,105],[450,100],[700,150]]) {
        f.until(time);
        f.it.CurrentBpm = f.it.CurrentTempoChangingExpression.PlaybackTempoInBpm = bpm;
        f.openStep();
        assert.equal(f.state.baseBpm,bpm);
        assert.equal(f.ctx.Tone.Transport.bpm.value,120);
        assert.equal(f.ctx.bpmInput.value,120);
    }
    f.until(1600);
    f.check([0,500,1000,1500], [true,false,true,false]);
    // A manual edit still restarts the click at the selected speed.
    f.ctx.updateTempo('percent',50);
    f.until(2650);
    f.check([0,500,1000,1500,1600,2600], [true,false,true,false,true,false]);
});

test('A Wait loop count-in owns a coincident beat without silencing the preceding hold', () => {
    const f = fixture(120);
    f.state.loopCountInEnabled = true;
    f.state.currentExpectedContext = {waitCountInAtSec:1.01};
    f.ctx.startWaitModeMetronome(0);
    f.until(1010);
    f.ctx.doCountInAndStart(() => {
        f.state.currentExpectedContext = {};
        f.openStep();
    });
    f.until(2600);
    f.check([0,500,1010,1510,2010,2510], [true,false,true,false,true,false]);
    assert.deepEqual(f.clicks.map(c => c.count), [false,false,true,true,false,false]);
});

test('Unusable iterator tempos fall back to a written value, independently of the last visit', () => {
    const {ctx, sheet, it} = fixture(160);
    sheet.SourceMeasures = [{TempoInBPM:93.5},{TempoInBPM:0}];
    it.CurrentMeasureIndex = 1;
    for (const value of [undefined,NaN,Infinity,-1,0]) {
        it.CurrentBpm = value;
        assert.equal(ctx.currentStepBpm(),93.5);
    }
    sheet.SourceMeasures[0].TempoInBPM = NaN;
    assert.equal(ctx.currentStepBpm(),120);
    // OSMD supplies its own default before the first tempo in the score.
    it.CurrentBpm = 100;
    it.CurrentTempoChangingExpression = undefined;
    sheet.SourceMeasures[1].TempoInBPM = 27.5;
    assert.equal(ctx.currentStepBpm(),120);
});
