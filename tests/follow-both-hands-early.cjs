const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = fs.readFileSync('js/trainer-core.js', 'utf8');
// Standalone deterministic regression: no browser, storage or MIDI devices.
function section(start, end) { const a = core.indexOf(start), b = core.indexOf(end, a); assert(a >= 0 && b > a, start); return core.slice(a, b); }

function makeContext(mode, left, right) {
    const AppState = { mode, practice: { left, right } };
    const context = vm.createContext({ AppState, getAssignedHandRoleForStaff: staff => (staff === 1 ? 'right' : staff === 2 ? 'left' : 'accompaniment') });
    vm.runInContext(section('function getSinglePracticedHandRole(', 'function findSingleHandPracticeTimelineWindow('), context);
    return context;
}
const roles = (mode, left, right) => Array.from(makeContext(mode, left, right).getEarlyNotePracticeRoles());

// One-hand early grace is unchanged in every mode; both hands only get it in Follow Me.
assert.deepEqual(roles('follow', false, true), ['right']);
assert.deepEqual(roles('follow', true, false), ['left']);
assert.deepEqual(roles('realtime', false, true), ['right']);
assert.deepEqual(roles('wait', true, false), ['left']);
assert.deepEqual(roles('follow', true, true), ['left', 'right']);
assert.deepEqual(roles('realtime', true, true), [], 'Realtime with both hands is unchanged');
assert.deepEqual(roles('wait', true, true), [], 'Wait for Me with both hands is unchanged');

// A role list keeps both practiced hands and still drops accompaniment and ignored staves.
{
    const context = makeContext('follow', true, true);
    const event = { notes: [{ midi: 60, staffId: 1 }, { midi: 48, staffId: 2 }, { midi: 36, staffId: 3 }, { midi: 40, staffId: 9, handRole: 'left' }] };
    const pick = handRole => Array.from(context.getRenderableNotesForHandFromTimelineEvent(event, handRole), note => note.midi);
    assert.deepEqual(pick(['left', 'right']), [60, 48, 40]);
    assert.deepEqual(pick('right'), [60], 'A single role string still works');
    assert.deepEqual(pick(null), []);
}
console.log('Follow Me both-hands early-input regressions passed: roles per mode, one-hand parity and accompaniment exclusion.');
