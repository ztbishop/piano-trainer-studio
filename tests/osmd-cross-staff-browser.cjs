// Set PT_CONTROL_ORIGIN to the shipped build and PT_TEST_ORIGIN to the candidate.
// With one origin this checks persistence across two fresh profiles of that build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const control = process.env.PT_CONTROL_ORIGIN || origin;
const xml = fs.readFileSync(path.join(__dirname, 'fixtures/osmd-cross-staff.musicxml'), 'utf8');

async function inspect(browser, url, record) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
    await page.addInitScript(() => {
        localStorage.setItem('pt_firstRunIntroSeen', 'true');
        localStorage.setItem('pt_pianoQuality', 'standard');
        localStorage.setItem('pt_playCountInEnabled', 'false');
        Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
    });
    await page.goto(url);
    await page.evaluate(() => window.__PT_READY__);
    const result = await page.evaluate(async ({xml, record}) => {
        const load = fileName => loadScoreIntoApp(xml, {fileName, fileType:'xml', notifyOnError:false});
        await load('split.musicxml');
        const fingerprint = HandAssignment.scoreIdentity();
        const draft = HandAssignment.beginPreview();
        draft.setMode('voice');
        draft.assign(JSON.stringify(['P', '1']), 'right');
        const notes = [];
        for (const column of osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers) {
            for (const staff of column.StaffEntries) {
                for (const entry of staff?.VoiceEntries || []) {
                    for (const note of entry.Notes) {
                        if (note.isRest()) continue;
                        const midi = note.halfTone + 12;
                        const {noteKey} = draft.locationOf(note);
                        notes.push({midi, staff:getResolvedStaffAssignmentIdFromNote(note),
                            role:HandAssignment.roleForNote(note), noteKey});
                        if (midi === 48 || midi === 50) draft.setOverride(noteKey, 'left');
                    }
                }
            }
        }
        // Only transfer the control's record for these exact MusicXML bytes.
        if (record) localStorage.setItem(record.fingerprint, record.value);
        else if (!draft.commit()) throw Error('Could not save the control overrides');
        await load('renamed.musicxml');
        const value = localStorage.getItem(fingerprint);
        const saved = {fingerprint, value};
        const applied = HandAssignment.snapshot().state;
        return {version:osmd.Version, notes:notes.sort((a,b) => a.midi - b.midi), saved, applied};
    }, {xml, record});

    await page.locator('#mode-wait').evaluate(button => button.click());
    await page.locator('#btn-play').click();
    result.targets = [];
    for (const pitches of [[48,64], [50,67]]) {
        await page.waitForFunction(midi => AppState.isPlaying && !AppState.countInActive &&
            AppState.expectedNotes.some(n => n.midi === midi), pitches[0], {timeout:5000});
        result.targets.push(await page.evaluate(pitches => {
            const roles = AppState.expectedNotes.map(n => [n.midi, n.handRole]).sort((a,b) => a[0] - b[0]);
            for (const midi of pitches) {
                triggerVirtualKey(midi, true, 'midi');
                triggerVirtualKey(midi, false, 'midi');
            }
            return roles;
        }, pitches));
    }
    await page.waitForFunction(() => !AppState.isPlaying, null, {timeout:5000});
    result.score = await page.evaluate(() => ({...AppState.score}));
    // Return to the lower staff in the same chord. Ordering staff entries
    // by their first appearance alone would put G3 before E4.
    const interleaved = xml.replace('<note><pitch><step>G',
        '<note><chord/><pitch><step>G</step><octave>3</octave></pitch>' +
        '<duration>1</duration><voice>1</voice><type>quarter</type><staff>2</staff></note>$&');
    const indices = await page.evaluate(async xml => {
        await loadScoreIntoApp(xml, {fileName:'interleaved.musicxml', notifyOnError:false});
        const draft = HandAssignment.beginPreview();
        return osmd.cursor.Iterator.CurrentVoiceEntries.flatMap(e => e.Notes)
            .map(n => [n.halfTone + 12, draft.locationOf(n).index]).sort((a,b) => a[1] - b[1]);
    }, interleaved);
    assert.deepEqual(indices, [[48,0],[64,1],[55,2]]);
    await page.close();
    assert.deepEqual(errors, []);
    return result;
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const before = await inspect(browser, control);
        const after = await inspect(browser, origin, before.saved);
        for (const {version, notes, saved, targets, score} of [before, after]) {
            console.log(JSON.stringify({version, notes, fingerprint:saved.fingerprint,
                overrides:JSON.parse(saved.value)?.overrides, targets, score}));
        }
        for (const run of [before, after]) {
            assert.deepEqual(run.saved, before.saved);
            assert.deepEqual(run.applied, JSON.parse(before.saved.value));
            assert.deepEqual(run.score, {correct:4, wrong:0});
            assert.deepEqual(run.targets, [[[48,'left'],[64,'right']], [[50,'left'],[67,'right']]],
                'Saved overrides must still select C3 and D3, independent of engraving order');
            // Pin the shipped attack ordinals even when both origins run the candidate.
            assert.deepEqual(run.notes.map(n => [n.midi, n.staff, n.role, n.noteKey]), [
                [48,2,'left','["P","1",0,0]'], [50,2,'left','["P","1",0,3]'],
                [64,1,'right','["P","1",0,1]'], [67,1,'right','["P","1",0,2]']
            ]);
        }
    } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
