// node tests/osmd-midi-score-browser.cjs score.mxl
// Set PT_TEST_MIDI_TRACE to a new private JSON file for the first run. Point
// PT_TEST_MIDI_REFERENCE at it when replaying on another PT_TEST_ORIGIN.
// The first run plays the app's own targets. Agreement checks grading and
// traversal across builds. Review tempo changes separately against the XML.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const {PT_TEST_MIDI_TRACE:output, PT_TEST_MIDI_REFERENCE:reference} = process.env;
const sha = data => createHash('sha256').update(data).digest('hex');

function setup() {
    localStorage.setItem('pt_firstRunIntroSeen','true');
    localStorage.setItem('pt_pianoQuality','standard');
    localStorage.setItem('pt_trainerMode','wait');
    localStorage.setItem('pt_playCountInEnabled','false');
    localStorage.setItem('pt_resumeCountInEnabled','false');
    localStorage.setItem('pt_savedMidiIn','keys');
    window.testInput = {id:'keys', name:'Test piano', type:'input', state:'connected'};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map([['keys',testInput]]), outputs:new Map()
    })});
}

function observe(script) {
    const audit = window.midiAudit = {rows:[], visits:[], sent:0, pause:null};
    const passes = new Map();
    const button = document.getElementById('btn-play');
    // This second iterator never interacts with the live cursor. Check every
    // event, including empty steps, repeats and the first step after Resume.
    const check = osmd.Sheet.MusicPartManager.getIterator();
    check.SkipInvisibleNotes = osmd.cursor.Iterator.SkipInvisibleNotes;
    const loop = playbackLoop;
    playbackLoop = (...args) => {
        const it = osmd.cursor.Iterator;
        const step = audit.rows.length;
        if (it.EndReached && check.EndReached) {
            const result = loop(...args);
            audit.finished = !AppState.isPlaying;
            return result;
        }
        if (step >= 100000 || it.EndReached || check.EndReached || it.CurrentMeasureIndex !== check.CurrentMeasureIndex ||
            it.currentTimeStamp.RealValue !== check.currentTimeStamp.RealValue ||
            it.CurrentEnrolledTimestamp.RealValue !== check.CurrentEnrolledTimestamp.RealValue) {
            audit.error = 'Unexpected visit at step ' + step;
            return;
        }
        const measure = it.CurrentMeasureIndex + 1;
        if (measure !== audit.visits.at(-1) || it.JumpOccurred) {
            audit.visits.push(measure);
            passes.set(measure,(passes.get(measure) || 0) + 1);
        }
        const row = {measure, pass:passes.get(measure), time:it.currentTimeStamp.RealValue,
            enrolled:it.CurrentEnrolledTimestamp.RealValue, targets:[], credited:[]};
        audit.rows.push(row);
        const hasEntries = it.CurrentVoiceEntries?.length;
        check.moveToNext();
        const result = loop(...args);
        row.bpm = AppState.baseBpm;
        const targets = hasEntries ? AppState.expectedNotes : [];
        row.targets = targets.map(t => ({
            midi:t.midi, hand:t.handRole, staff:t.staffId,
            sources:t.sourceNotes.concat(t.tabCopy?.sourceNotes || []).map(n => ({
                staff:getResolvedStaffAssignmentIdFromNote(n), voice:n.ParentVoiceEntry?.ParentVoice?.VoiceId ?? null,
                length:n.Length.RealValue}))
        }));
        const pitches = script ? script[step] : row.targets.map(t => t.midi);
        if (!pitches || pitches.length !== targets.length) {
            audit.error = {step, measure, pitches, targets:row.targets};
            return result;
        }
        if (!pitches.length) return result;
        queueMicrotask(() => {
            for (const pitch of pitches) {
                const unhit = targets.filter(t => !t.hit);
                testInput.onmidimessage({data:Uint8Array.of(0x90,pitch,90),timeStamp:performance.now()});
                testInput.onmidimessage({data:Uint8Array.of(0x80,pitch,0),timeStamp:performance.now()});
                audit.sent++;
                const match = unhit.find(t => t.hit);
                if (match?.midi !== pitch || audit.sent !== AppState.score.correct || AppState.score.wrong) {
                    audit.error = {step, measure, pitch, targets:row.targets};
                    return;
                }
                // Preserve which target won in a same-pitch group.
                row.credited.push(targets.indexOf(match));
            }
            if (row.pass === 2 && !audit.pause && !it.EndReached) {
                // The chord is complete and the normal continuation is pending.
                button.click();
                audit.pause = {step,measure,correct:audit.sent};
                setTimeout(() => {
                    if (AppState.isPlaying || !AppState.resumePending || audit.rows.length !== step + 1 ||
                        AppState.score.correct !== audit.pause.correct) audit.error = 'Pause did not hold';
                    else button.click();
                },60);
            }
        });
        return result;
    };
}

async function main(file) {
    assert(file,'Supply a local score path');
    const scoreHash = sha(fs.readFileSync(file));
    const prior = reference && JSON.parse(fs.readFileSync(reference,'utf8'));
    if (prior) assert.equal(prior.scoreHash,scoreHash,'Use the same score bytes for both builds');
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1100,height:900}});
        const errors = [];
        page.on('pageerror',e => errors.push(e.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(setup);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        if (process.env.PT_TRY_HIDDEN_RESTS === '1') await require('./osmd-rest-trial.js')(page);
        await page.locator('#file-input').setInputFiles(file);
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads && typeof testInput.onmidimessage === 'function',null,{timeout:90000});
        assert(await page.evaluate(() => AppState.mode === 'wait' && AppState.feedbackEnabled && AppState.pianoQuality === 'standard'));
        await page.evaluate(observe,prior?.rows.map(r => r.targets.map(t => t.midi)));
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => midiAudit.error || midiAudit.finished,null,{timeout:180000});
        const data = await page.evaluate(() => ({...midiAudit,version:osmd.Version,score:AppState.score,held:AppState.pressedKeys.size}));
        const {version,rows,visits,score,pause,sent} = data;
        const jumps = visits.flatMap((bar,i) => i && bar !== visits[i-1]+1 ? [[visits[i-1],bar]] : []);
        const grading = rows.map(({bpm,...row}) => row);
        console.log(JSON.stringify({version,steps:rows.length,groups:rows.filter(r => r.targets.length).length,
            visits:visits.length,jumps,pause,sent,score,gradingHash:sha(JSON.stringify(grading))}));
        assert.deepEqual(errors,[]);
        assert(!data.error,JSON.stringify(data.error));
        assert(sent > 0);
        assert.equal(data.held,0);
        assert.equal(sent,rows.reduce((total,r) => total + r.targets.length,0));
        assert.deepEqual(score,{correct:sent,wrong:0});
        if (output) fs.writeFileSync(output,JSON.stringify({scoreHash,version,rows,visits,score,pause}),{flag:'wx'});
        if (prior) {
            assert.deepEqual(visits,prior.visits);
            assert.equal(rows.length,prior.rows.length);
            // Wait is input-paced. The same grades can still mask a tempo
            // change affecting Realtime and Follow. Surface every BPM pair.
            const tempoChanges = {};
            grading.forEach((row,i) => {
                const {bpm,...expected} = prior.rows[i];
                assert.deepEqual(row,expected,'Grading trace differs at step ' + i);
                if (bpm === rows[i].bpm) return;
                const key = bpm + ' -> ' + rows[i].bpm;
                const change = tempoChanges[key] ??= {firstMeasure:row.measure,steps:0};
                change.steps++;
            });
            if (Object.keys(tempoChanges).length) console.warn('REVIEW tempo changes',JSON.stringify(tempoChanges));
        }
    } finally { await browser.close(); }
}
main(process.argv[2]).catch(e => {console.error(e); process.exitCode=1;});
