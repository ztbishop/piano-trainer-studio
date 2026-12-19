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
        followDynamic: { scale: 1, nominalClock: 0, groupPos: null, last: null },
        followAdvanceInfo: { openedAt: 0 }, ...overrides
    };
    const context = vm.createContext({ AppState });
    vm.runInContext(section(core, 'const FOLLOW_DYNAMIC =', 'function cancelPlaybackRun('), context);
    return { context, AppState };
}
// Records one satisfied group: its nominal position, the time the group opened and the time it was hit.
function hit({ context, AppState }, pos, openedAt, time) {
    AppState.followDynamic.groupPos = pos;
    AppState.followAdvanceInfo = { openedAt };
    context.recordFollowDynamicHit(time);
}
const round = value => Math.round(value * 1e6) / 1e6;

// Only Follow Me with the option on changes the tempo.
for (const overrides of [{ mode: 'wait' }, { mode: 'realtime' }, { followDynamicEnabled: false }]) {
    const { context, AppState } = makeContext(overrides);
    AppState.followDynamic.scale = 1.2;
    assert.equal(context.getFollowPlaybackBpm(), 100, JSON.stringify(overrides));
    hit({ context, AppState }, 1, 0, 2); hit({ context, AppState }, 2, 2, 4);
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
    hit(ctx, 0, 0, 0.5);                       // first group only sets the reference
    assert.equal(ctx.AppState.followDynamic.scale, 1);
    hit(ctx, 1, 1.4, 1.5);                     // 1 s nominal took 1 s real: sample 1
    assert.equal(round(ctx.AppState.followDynamic.scale), 1);
    hit(ctx, 2, 2.9, 3);                       // 1 s nominal took 1.5 s real: sample 1.5
    assert.equal(round(ctx.AppState.followDynamic.scale), 1.05);
    for (let i = 0; i < 60; i++) { const last = ctx.AppState.followDynamic.last; hit(ctx, last.pos + 1, last.time + 1.4, last.time + 1.5); }
    assert(ctx.AppState.followDynamic.scale <= 1.5 && ctx.AppState.followDynamic.scale > 1.45, 'Scale approaches but never passes the upper limit');
}

// Samples outside the range, groups credited early and a missing group are ignored.
{
    const ctx = makeContext();
    hit(ctx, 0, 0, 0.5); hit(ctx, 1, 1, 1.5);
    const before = ctx.AppState.followDynamic.scale;
    hit(ctx, 2, 3, 9);                         // a long pause: sample 7.5
    hit(ctx, 3, 9, 9.2);                       // a rush: sample 0.2
    assert.equal(ctx.AppState.followDynamic.scale, before);
    const last = { ...ctx.AppState.followDynamic.last };
    hit(ctx, 4, 12, 12);                       // credited at the moment it opened (early input)
    assert.deepEqual({ ...ctx.AppState.followDynamic.last }, last, 'Early credit leaves the reference alone');
    ctx.AppState.followDynamic.groupPos = null; ctx.context.recordFollowDynamicHit(20);
    ctx.AppState.followDynamic.groupPos = 1; ctx.AppState.followAdvanceInfo = null; ctx.context.recordFollowDynamicHit(21);
    assert.deepEqual({ ...ctx.AppState.followDynamic.last }, last, 'No open group means nothing to record');
}

// Reset returns to the score tempo.
{
    const ctx = makeContext();
    hit(ctx, 0, 0, 0.5); hit(ctx, 1, 1.4, 1.5); hit(ctx, 2, 2.9, 3);
    ctx.context.resetFollowDynamicState();
    assert.deepEqual({ ...ctx.AppState.followDynamic }, { scale: 1, nominalClock: 0, groupPos: null, last: null });
}

// The preference is saved, resettable and accepted in backups; the Practice menu row exists.
assert.match(state, /const FOLLOW_DYNAMIC_STORAGE_KEY = 'pt_followDynamic'/);
assert.match(section(state, 'const RESETTABLE_PREFERENCE_KEYS = [', '];'), /FOLLOW_DYNAMIC_STORAGE_KEY/);
assert.match(section(state, "const booleans = [", '];'), /FOLLOW_DYNAMIC_STORAGE_KEY/);
assert.match(fs.readFileSync('index.html', 'utf8'), /id="follow-dynamic-row" hidden>[\s\S]*id="check-follow-dynamic"/);
console.log('Follow Me tempo adaptation regressions passed: activation, scale math and limits, ignored samples, reset and saved preference.');
