const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = fs.readFileSync('js/trainer-core.js', 'utf8');
const state = fs.readFileSync('js/trainer-state.js', 'utf8');
// Standalone deterministic regression: no browser, storage or MIDI devices.
function section(source, start, end) { const a = source.indexOf(start), b = source.indexOf(end, a); assert(a >= 0 && b > a, start); return source.slice(a, b); }

function makeContext(overrides = {}) {
    const AppState = {
        mode: 'follow', followDynamicEnabled: true, baseBpm: 100, speedPercent: 1,
        followDynamic: { scale: 1, nominalClock: 0, groupPos: null, last: null, fasterSample: null },
        ...overrides
    };
    const context = vm.createContext({ AppState });
    vm.runInContext(section(core, 'const FOLLOW_DYNAMIC =', 'function cancelPlaybackRun('), context);
    return { context, AppState };
}
function hit({ context, AppState }, pos, time, early = false) {
    AppState.followDynamic.groupPos = pos;
    context.recordFollowDynamicHit(time, early);
}
const round = value => Math.round(value * 1e6) / 1e6;

// Only Follow Me with the option on changes the tempo.
for (const overrides of [{ mode: 'wait' }, { mode: 'realtime' }, { followDynamicEnabled: false }]) {
    const { context, AppState } = makeContext(overrides);
    AppState.followDynamic.scale = 1.2;
    assert.equal(context.getFollowPlaybackBpm(), 100, JSON.stringify(overrides));
    hit({ context, AppState }, 1, 2); hit({ context, AppState }, 2, 4);
    assert.equal(AppState.followDynamic.scale, 1.2, 'inactive Follow Me adaptation records nothing');
}
{
    const ctx = makeContext({ speedPercent: 0.5 });
    assert.equal(ctx.context.getFollowPlaybackBpm(), 50);
    ctx.AppState.followDynamic.scale = 1.25;
    assert.equal(ctx.context.getFollowPlaybackBpm(), 40, 'A slower player lowers the follow tempo');
}

// The scale moves toward the real pace: 10% of the difference per group, within the limits.
{
    const ctx = makeContext();
    hit(ctx, 0, 0.5);                          // first group only sets the reference
    assert.equal(ctx.AppState.followDynamic.scale, 1);
    hit(ctx, 1, 1.5);                          // 1 s nominal took 1 s real
    assert.equal(round(ctx.AppState.followDynamic.scale), 1);
    hit(ctx, 2, 3);                            // 1 s nominal took 1.5 s real
    assert.equal(round(ctx.AppState.followDynamic.scale), 1.05);
    for (let i = 0; i < 60; i++) { const last = ctx.AppState.followDynamic.last; hit(ctx, last.pos + 1, last.time + 1.5); }
    assert(ctx.AppState.followDynamic.scale <= 1.5 && ctx.AppState.followDynamic.scale > 1.45, 'Scale approaches but never passes the upper limit');
}

// Outliers and groups without a real attack timestamp do not affect the estimate.
{
    const ctx = makeContext();
    hit(ctx, 0, 0.5); hit(ctx, 1, 1.5);
    const before = ctx.AppState.followDynamic.scale;
    hit(ctx, 2, 9);                            // a long pause: sample 7.5
    hit(ctx, 3, 9.2);                          // a rush: sample 0.2
    assert.equal(ctx.AppState.followDynamic.scale, before);
    hit(ctx, 4, NaN, true);
    assert.equal(ctx.AppState.followDynamic.last, null);
    assert.equal(ctx.AppState.followDynamic.scale, before);
}

// Two compatible samples from correct early groups restore a faster pace after a pause.
{
    const ctx = makeContext();
    const dyn = ctx.AppState.followDynamic;
    dyn.scale = 1.2;
    hit(ctx, 0, 0);
    hit(ctx, 1, 3);
    assert.equal(dyn.scale, 1.2, 'Hesitation alone leaves tempo unchanged');
    hit(ctx, 2, 4, true);
    assert.equal(dyn.scale, 1.2, 'One early interval never speeds up accompaniment');
    hit(ctx, 3, 4.85, true);
    assert.equal(dyn.scale, 1.2, 'Intervals that disagree need more evidence');
    hit(ctx, 4, 5.85, true);
    assert.equal(dyn.scale, 1.2);
    hit(ctx, 5, 6.85, true);
    assert.equal(round(dyn.scale), 1.09, 'Consistent early intervals speed up playback');
    hit(ctx, 6, 8.20, true);
    assert.equal(round(dyn.scale), 1.09, 'Early groups cannot slow the playback');
    assert.equal(dyn.fasterSample, null);
}

// Reset returns to the score tempo.
{
    const ctx = makeContext();
    hit(ctx, 0, 0.5); hit(ctx, 1, 1.5); hit(ctx, 2, 3);
    ctx.context.resetFollowDynamicState();
    assert.deepEqual({ ...ctx.AppState.followDynamic }, { scale: 1, nominalClock: 0, groupPos: null, last: null, fasterSample: null });
}

// The preference is session only.
assert.doesNotMatch(state, /pt_followDynamic/);
assert.match(fs.readFileSync('index.html', 'utf8'), /id="follow-options" hidden>[\s\S]*id="check-follow-dynamic"/);
console.log('Follow Me tempo adaptation regressions passed: activation, scale math and limits, ignored samples, reset and session-only preference.');
