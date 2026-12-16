// Run serially against each complete app on its own PT_TEST_ORIGIN. Chrome
// audio is muted. Times are sampler requests and MIDI sends, not audible sound.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const slowEnding = process.argv.includes('--slow-ending');

function scoreFile() {
    const fixture = path.join(__dirname,'fixtures/osmd-repeat-timing.musicxml');
    if (!slowEnding) return fixture;
    // Slow only the last beat of ending 1. The jump must finish at 96 BPM,
    // return to 120, and skip to the 150 BPM second ending on the next pass.
    const note = '<note><pitch><step>B</step><octave>3</octave>';
    const original = fs.readFileSync(fixture,'utf8');
    assert.equal(original.split(note).length,2);
    const xml = original.replace(note, '<direction><direction-type><metronome><beat-unit>quarter</beat-unit>' +
        '<per-minute>96</per-minute></metronome></direction-type><staff>2</staff><sound tempo="96"/></direction>' + note);
    return {name:'slow-ending.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)};
}

// Independent performance script, one row per quarter. [measure, right, left].
// The pickup is one beat. The E4 tie continuation and rests require no attack.
const written = [
    [1,67,null], [2,60,53], [2,null,55], [3,62,57], [3,null,59],
    [2,60,53], [2,null,55], [4,64,48], [4,null,50], [5,65,52], [5,null,null]
];

function devices(mode) {
    localStorage.setItem('pt_firstRunIntroSeen','true');
    localStorage.setItem('pt_pianoQuality','standard');
    localStorage.setItem('pt_trainerMode',mode);
    localStorage.setItem('pt_playCountInEnabled',String(mode === 'realtime'));
    localStorage.setItem('pt_savedMidiIn','keys');
    localStorage.setItem('pt_savedMidiOut','out');
    localStorage.setItem('pt_midiOutHands','true');
    window.keys = {id:'keys', type:'input', name:'Test piano', state:'connected'};
    window.timing = {rows:[], counts:[]};
    const output = {id:'out', type:'output', name:'Recorder', state:'connected', send(data) {
        if (data[0] === 0x90 && data[2]) timing.rows.at(-1).midi.push({ms:performance.now(), pitch:data[1]});
    }};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map([['keys',keys]]), outputs:new Map([['out',output]])
    })});
}

function observe(script) {
    const {cursor} = osmd;
    const update = cursor.update.bind(cursor);
    let move;
    cursor.update = (...args) => {
        const result = update(...args);
        move = {ms:performance.now(), bar:cursor.Iterator.CurrentMeasureIndex + 1};
        return result;
    };
    const click = metronomeSynth.triggerAttackRelease.bind(metronomeSynth);
    metronomeSynth.triggerAttackRelease = (pitch, length, time, gain) => {
        const list = AppState.countInActive ? timing.counts : timing.rows.at(-1).clicks;
        list.push({ms:time * 1000, pitch});
        return click(pitch, length, time, gain);
    };
    const attack = pianoSampler.triggerAttack.bind(pianoSampler);
    pianoSampler.triggerAttack = (name, time, ...args) => {
        timing.rows.at(-1).audio.push({ms:time * 1000, pitch:Tone.Frequency(name).toMidi()});
        return attack(name, time, ...args);
    };
    const loop = playbackLoop;
    playbackLoop = (...args) => {
        if (cursor.Iterator.EndReached || !AppState.isPlaying) return loop(...args);
        const index = timing.rows.length;
        const row = {move, audio:[], midi:[], clicks:[],
            firstLength:cursor.Iterator.CurrentVoiceEntries[0]?.Notes[0]?.Length.RealValue};
        timing.rows.push(row);
        const result = loop(...args);
        row.open = performance.now();
        const context = AppState.currentExpectedContext;
        row.bar = context.measureIndex + 1;
        row.bpm = AppState.baseBpm;
        if (AppState.mode === 'realtime') row.windowMs = context.inputEnd - context.inputStart;
        row.targets = AppState.expectedNotes.map(n => n.midi).sort();
        const chord = script[index];
        if (!chord || chord.join() !== row.targets.join()) {
            timing.error = {index, expected:chord, row};
            return result;
        }
        // Cue the scripted player after the target opens, on a different MIDI
        // channel from playback so the echo filter cannot suppress the input.
        if (chord.length) setTimeout(() => {
            for (const pitch of chord) {
                keys.onmidimessage({data:Uint8Array.of(0x91,pitch,89), timeStamp:performance.now()});
                keys.onmidimessage({data:Uint8Array.of(0x81,pitch,0), timeStamp:performance.now()});
            }
        }, 35);
        return result;
    };
}

function verify(mode, {rows, counts, score}, script) {
    const gap = (a,b) => Math.round((b - a) * 10) / 10;
    const near = (ms, expected, label) => assert(Math.abs(ms - expected) < 85,
        mode + ' ' + label + ' expected ' + expected + ' ms, got ' + ms);
    assert.deepEqual(score,{correct:script.flat().length, wrong:0});
    assert.deepEqual(rows.map(r => r.bar),written.map(([bar]) => bar));
    assert.deepEqual(counts.map(c => c.pitch),mode === 'realtime' ? ['G6','C6'] : []);
    if (counts.length) near(gap(counts[1].ms,rows[0].clicks[0].ms),500,'count-in to pickup');
    const jumps = [];
    for (const [i,row] of rows.entries()) {
        const [bar,right,left] = written[i];
        const played = mode === 'wait' ? [] : [left, mode === 'realtime' ? right : null].filter(Number.isFinite);
        for (const dest of ['audio','midi']) assert.deepEqual(row[dest].map(n => n.pitch).sort(),played, dest + ' at ' + i);
        if (i) assert.equal(row.move.bar,bar);
        assert.equal(row.bpm,slowEnding && i === 4 ? 96 : bar < 4 ? 120 : 150);
        const expected = 60000 / row.bpm;
        if (mode === 'realtime') assert(Math.abs(row.windowMs - expected) < 0.01);
        if (mode !== 'wait') assert.deepEqual(row.clicks.map(c => c.pitch),[i && i % 2 === 0 ? 'C6' : 'G6']);
        const next = rows[i + 1];
        if (!next) continue;
        const elapsed = {target:gap(row.open,next.open)};
        if (i) elapsed.cursor = gap(row.move.ms,next.move.ms);
        for (const dest of ['audio','midi','clicks']) {
            if (row[dest].length && next[dest].length) elapsed[dest] = gap(row[dest][0].ms,next[dest][0].ms);
        }
        if (i === 4 || i === 6) {
            // The bass eighth is half the remaining quarter. Neither its length
            // nor the written gap to the second ending is the jump duration.
            assert.equal(row.firstLength,0.125);
            jumps.push({from:bar, to:next.bar, expectedMs:mode === 'wait' ? 'input' : expected, elapsed});
        }
        if (mode !== 'wait') {
            for (const [name,ms] of Object.entries(elapsed)) near(ms,expected,name + ' after event ' + i);
        }
    }
    console.log(JSON.stringify({mode, score, jumps}));
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        for (const mode of ['realtime','wait','follow']) {
            const page = await browser.newPage({viewport:{width:1280,height:820}});
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
            await page.addInitScript(devices,mode);
            await page.goto(origin);
            await page.evaluate(() => window.__PT_READY__);
            await page.locator('#file-input').setInputFiles(scoreFile());
            await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads && typeof keys.onmidimessage === 'function');
            if (mode !== 'wait') {
                await page.locator('#btn-tempo').click();
                await page.locator('#check-metronome').check();
            }
            const script = written.map(([,right,left]) => [mode === 'follow' ? null : left,right].filter(Number.isFinite));
            await page.evaluate(observe,script);
            await page.locator('#btn-play').click();
            await page.waitForFunction(() => timing.error || (timing.rows.length && !AppState.isPlaying), null, {timeout:15000});
            const data = await page.evaluate(() => ({...timing, score:AppState.score, end:osmd.cursor.Iterator.EndReached}));
            assert.deepEqual(errors,[]);
            assert(!data.error,JSON.stringify(data.error));
            assert(data.end);
            verify(mode,data,script);
            await page.close();
        }
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
