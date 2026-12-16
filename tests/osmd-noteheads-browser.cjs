// Run against one complete build. Optional score paths replace the standard
// corpus. PT_TEST_SCREENSHOTS saves JSON and paired crops at 2x pixel density.
// PT_REFERENCE_AUDIT points to the first build's noteheads.json.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const output = process.env.PT_TEST_SCREENSHOTS;
const files = process.argv.slice(2);

function needsReview(row) {
    return row.status === 'different' || row.status.includes('unavailable') || !!row.fallback;
}

// Compare each resolver against the ink in its own engraving. Layout, source
// traversal order and sorted chord indices may change between releases.
function pairAudits(before, after) {
    const revisit = new Set();
    const bySource = rows => {
        const groups = new Map();
        for (const row of rows) {
            const {measure, printed, visits, part, staff, voice, onset, midi} = row;
            // A grace lead-in can share the attack's pitch and timestamp.
            // Keep exclusions separate without assuming an XML chord order.
            const attack = row.status !== 'excluded';
            const key = JSON.stringify({measure, printed, visits, part, staff, voice, onset, midi, attack});
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(row);
        }
        return groups;
    };
    assert.equal(before.length, after.length, 'Different corpus size');
    for (const [i, score] of after.entries()) {
        const ref = before[i];
        assert(score.sha256 && ref.sha256 === score.sha256, 'Supply the same score bytes in the same order');
        for (const key of ['width','zoom','layout','spacing']) assert.equal(score[key], ref[key], key);
        const previous = bySource(ref.rows), current = bySource(score.rows);
        const counts = {flaggedBoth:0, flaggedBeforeOnly:0, flaggedNowOnly:0, ambiguous:0, changed:0,
            matchingChecked:0, matchingChanged:0};
        for (const key of new Set([...previous.keys(), ...current.keys()])) {
            const a = previous.get(key) || [], b = current.get(key) || [];
            const exclusions = rows => rows.map(r => r.status === 'excluded' ? r.reason : 'attack').sort();
            if (a.length !== b.length || JSON.stringify(exclusions(a)) !== JSON.stringify(exclusions(b))) {
                console.log('Changed sources or exclusions', key, exclusions(a), exclusions(b));
                counts.changed++;
            } else if (a.length > 1) {
                // Do not guess which of two indistinguishable unisons moved.
                counts.ambiguous++;
            } else {
                const oldFlag = needsReview(a[0]), newFlag = needsReview(b[0]);
                if (oldFlag && newFlag) counts.flaggedBoth++;
                else if (oldFlag) counts.flaggedBeforeOnly++;
                else if (newFlag) counts.flaggedNowOnly++;
                // Before the display-only trial, currentAnchor served both
                // purposes. Never compare coordinates across renderer versions.
                if (ref.renderer === score.renderer && b[0].status !== 'excluded' && 'matchAnchor' in b[0]) {
                    const from = 'matchAnchor' in a[0] ? a[0].matchAnchor : a[0].currentAnchor;
                    const to = b[0].matchAnchor;
                    counts.matchingChecked++;
                    if (!!from !== !!to || (from && Math.hypot(from.x - to.x, from.y - to.y) > .01)) {
                        console.log('Changed matching anchor', key, from, to);
                        counts.matchingChanged++;
                    }
                }
            }
            if (a.some(needsReview)) for (const row of b) revisit.add(row);
        }
        console.log(score.fileName, JSON.stringify(counts));
        if (counts.changed || counts.matchingChanged) process.exitCode = 1;
    }
    return revisit;
}

async function capture(page, scores, revisit) {
    const app = page.locator('#app');
    const frame = page.frames().find(f => f.parentFrame() === page.mainFrame());
    for (const [index, score] of scores.entries()) {
        const sample = score.rows.find(row => row.status === 'aligned');
        for (const row of score.rows) {
            const inspect = needsReview(row) || revisit.has(row) || row.displayShift?.distance > 1;
            if (row.status === 'excluded' || (row !== sample && !inspect)) continue;
            const {center, row: fresh} = await app.evaluate((frame, [i, n]) =>
                frame.contentWindow.NoteheadAudit.preview(i, n), [index, row.source]);
            assert.equal(fresh.status, row.status);
            if (!center) continue;
            await app.evaluate(frame => frame.scrollIntoView({block: 'center'}));
            const box = await app.boundingBox();
            const clip = {x: box.x + 1 + center.x - 115, y: box.y + 1 + center.y - 74, width: 230, height: 148};
            const stem = path.join(output, 'score-' + index + '-m' + row.measure + '-source-' + row.source);
            await page.screenshot({clip, path: stem + '-marked.png'});
            await app.evaluate(frame => frame.contentWindow.FeedbackDebug.clearSvgDebug());
            await page.screenshot({clip, path: stem + '-plain.png'});
            // Use the same paint code and color in both trials. Only the
            // diagnostic layer receives marks. Nothing enters review history.
            if (inspect) {
                for (const [name, anchor] of [['current', fresh.currentAnchor], ['indexed', fresh.directAnchor],
                    ['matching', fresh.matchAnchor]]) {
                    if (!anchor) continue;
                    await frame.evaluate(point => {
                        FeedbackDebug.clearSvgDebug();
                        const mark = GeometryEngine.drawFeedbackMarker(point, false, FeedbackDebug.getDebugGroup());
                        if (!mark || mark.parentNode.id !== 'pt-debug-group') throw Error('Missing preview marker');
                    }, anchor);
                    await page.screenshot({clip, path: stem + '-' + name + '.png'});
                }
            }
        }
    }
}

function checkIsolation() {
    FeedbackDebug.setDebugEnabled(false, {logChange: false});
    const cursor = osmd.cursor.Iterator;
    const note = cursor.CurrentVoiceEntries.flatMap(entry => entry.Notes).find(isRenderableAttackNote);
    const graphical = getGraphicalNote(note, cursor.CurrentMeasureIndex, getResolvedStaffAssignmentIdFromNote(note) - 1);
    const cache = GeometryEngine.noteAnchorCache, cached = cache.get(note);
    const display = GeometryEngine.feedbackAnchorCache, displayed = display?.get(note);
    const targets = AppState.expectedNotes, score = JSON.stringify(AppState.score);
    const svg = GeometryEngine.getSvg(), original = svg.innerHTML;
    const before = NoteheadAudit.inspect();
    // An invalid renderer mapping must be accounted for, even with an anchor.
    const getHeads = graphical.getNoteheadSVGs;
    graphical.getNoteheadSVGs = () => [];
    let after;
    try { after = NoteheadAudit.inspect(); }
    finally { graphical.getNoteheadSVGs = getHeads; }
    const rejected = after.rows.find(r => r.reason === 'head-count-mismatch');
    return {
        state: osmd.cursor.Iterator === cursor && AppState.expectedNotes === targets && JSON.stringify(AppState.score) === score,
        engraving: GeometryEngine.getSvg() === svg && svg.innerHTML === original,
        cache: GeometryEngine.noteAnchorCache === cache && cache.get(note) === cached,
        displayCache: GeometryEngine.feedbackAnchorCache === display && display?.get(note) === displayed,
        fallback: after.placement !== 'indexed' || (after.counts.fallback === before.counts.fallback + 1 &&
            rejected?.fallback === 'head-count-mismatch' && rejected.displayShift?.distance === 0),
        independent: FeedbackDebug.noteheadComparisons.length === 0,
        accounted: after.counts.unavailable === before.counts.unavailable + 1 &&
            after.counts.compared === before.counts.compared - 1 && after.reasons['head-count-mismatch'] > 0
    };
}

// A4 in a shifted chord competes with A4 in another instrument. Probe a hypothetical
// change to matching X without ever assigning a different anchor to a target.
async function competingPitch() {
    const note = (step, chord = '') => '<note>' + chord + '<pitch><step>' + step +
        '</step><octave>4</octave></pitch><duration>7</duration><type>quarter</type><dot/><dot/><stem>up</stem></note>';
    const part = (id, notes) => '<part id="' + id + '"><measure number="1"><attributes><divisions>4</divisions>' +
        '<time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' +
        notes + '<note><rest/><duration>1</duration><type>16th</type></note></measure></part>';
    const xml = '<?xml version="1.0"?><score-partwise version="4.0"><part-list>' +
        '<score-part id="P1"><part-name>Upper</part-name></score-part>' +
        '<score-part id="P2"><part-name>Lower</part-name></score-part></part-list>' +
        part('P1', note('A') + note('B', '<chord/>')) + part('P2', note('A')) + '</score-partwise>';
    await loadScoreIntoApp(xml, {fileName: 'competing.musicxml', notifyOnError: false});
    AppState.practice = {left:true, right:true};
    buildExpectedNotesFromEntries(osmd.cursor.Iterator.CurrentVoiceEntries, 0, 0);
    const before = findExpectedMatchForMidi(69);
    const {rows} = NoteheadAudit.inspect(), x = getCursorSvgX();
    const candidates = AppState.expectedNotes.filter(n => n.midi === 69).map(n => {
        const row = rows.find(r => r.staff === n.staffId && r.midi === 69);
        const match = 'matchAnchor' in row ? row.matchAnchor : row.currentAnchor;
        if (match?.x !== n.anchor.x) throw Error('Isolated and production matching X differ');
        return {staff: n.staffId, matching: n.anchor.x, display: row.currentAnchor.x, direct: row.directAnchor.x};
    });
    candidates.sort((a,b) => Math.abs(a.direct - x) - Math.abs(b.direct - x));
    return {x, candidates, actual: before.staffId, projected: candidates[0].staff,
        unchanged: findExpectedMatchForMidi(69) === before};
}

async function main() {
    const browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio']});
    try {
        const page = await browser.newPage({viewport: {width: 1280, height: 1000}, deviceScaleFactor: 2});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.goto(origin + '/docs/diagnostics/feedback-comparison.html');
        await page.click('#run');
        await page.waitForFunction(() => !document.getElementById('scan').disabled);
        if (files.length) await page.setInputFiles('#files', files);
        await page.click('#scan');
        await page.waitForFunction(() => !document.getElementById('scan').disabled, null, {timeout: 120000});
        console.log(await page.textContent('#results'));
        assert.equal(await page.textContent('#preview-status'), '');
        const download = page.waitForEvent('download');
        await page.click('#save');
        const file = await download;
        const scores = JSON.parse(await fs.readFile(await file.path(), 'utf8'));
        assert.equal(scores.length, files.length || 7 + await page.evaluate(async () =>
            (await document.getElementById('app').contentWindow.ScoreLibrary.getDemoScores()).length));
        for (const {fileName, counts, rows, error, placement, fallbackReasons} of scores) {
            assert(!error, fileName + ' ' + error);
            assert.equal(counts.eligible + counts.excluded, rows.length);
            assert.equal(counts.compared + counts.unavailable, counts.eligible);
            assert.equal(counts.different, rows.filter(r => r.status === 'different').length);
            if (placement) {
                assert.equal(counts.shifted, rows.filter(r => r.displayShift?.distance > 1).length);
                assert.equal(counts.fallback, rows.filter(r => r.fallback).length);
                assert.equal(counts.fallback, Object.values(fallbackReasons).reduce((n, amount) => n + amount, 0));
                assert(rows.every(r => !r.displayShift ||
                    Math.abs(r.currentAnchor.x - r.matchAnchor.x - r.displayShift.x) < 1e-6 &&
                    Math.abs(r.currentAnchor.y - r.matchAnchor.y - r.displayShift.y) < 1e-6));
            }
            assert(rows.every(r => r.delta ? Math.abs(r.directAnchor.x - r.currentAnchor.x - r.delta.x) < 1e-6 &&
                Math.abs(r.directAnchor.y - r.currentAnchor.y - r.delta.y) < 1e-6 : r.reason));
        }
        if (!files.length) {
            const get = name => scores.find(s => s.fileName === name);
            const dotted = get('feedback-noteheads.musicxml');
            assert.equal(dotted.counts.compared, 15);
            assert.equal(dotted.reasons.grace, 1);
            assert.deepEqual(dotted.rows.slice(0, 3).map(row => row.headIndex).sort(), [0, 1, 2]);
            assert.equal(get('beam-contours.musicxml').counts.eligible, 21);
            const accidentals = get('accidentals-and-dots.musicxml');
            assert.equal(accidentals.counts.compared, 13);
            const doubleSharp = accidentals.rows.find(r => r.measure === 2 && r.onset === .5 && r.midi === 74);
            // Require both centers for the visual regression. In both initial
            // builds the resolver chooses the double sharp 14 units left.
            assert.equal(doubleSharp.headIndex, 0);
            assert.equal(doubleSharp.headCount, 1);
            assert(doubleSharp.directAnchor && doubleSharp.currentAnchor);
            if (accidentals.placement === 'indexed') {
                assert.equal(doubleSharp.fallback, null);
                assert(doubleSharp.delta.distance < .01, 'Marker belongs on C double sharp');
                assert(doubleSharp.displayShift.x > 13, 'Legacy grading anchor stays on the accidental');
            }
            assert.equal(get('expressive-unison.musicxml').counts.eligible, 2);
            assert(get('tied-phrases.musicxml').reasons['tie-continuation'] > 0);
            assert(scores.some(s => s.rows.some(row => row.visits.length > 1)));
            const frame = page.frames().find(f => f.parentFrame() === page.mainFrame());
            await frame.evaluate(() => NoteheadAudit.preview(0, 0));
            const checks = await frame.evaluate(checkIsolation);
            for (const [name, passed] of Object.entries(checks)) assert(passed, name);
            const match = await frame.evaluate(competingPitch);
            assert.equal(match.candidates.length, 2);
            assert(Number.isFinite(match.x) && match.unchanged);
            console.log('Same-pitch matching', JSON.stringify(match));
        }
        const reference = process.env.PT_REFERENCE_AUDIT;
        const revisit = reference ? pairAudits(JSON.parse(await fs.readFile(reference, 'utf8')), scores) : new Set();
        if (output) {
            await fs.mkdir(output, {recursive: true});
            await file.saveAs(path.join(output, 'noteheads.json'));
            await capture(page, scores, revisit);
        }
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
