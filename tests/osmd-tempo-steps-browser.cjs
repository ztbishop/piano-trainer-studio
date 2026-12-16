// Exercise the Realtime and Wait clocks on OSMD 3. Use a disposable Chrome
// profile and local files. Click times are requests, not acoustic output.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const study = fs.readFileSync(path.join(__dirname,'fixtures/osmd-tempo-steps.musicxml'),'utf8');

// Independent reading of the study: timestamp in whole notes, MIDI pitch,
// quarter BPM and duration in quarters. The last eighth inherits into bar 2.
const written = [
    [0,60,160,1], [.25,64,160,.5], [.375,65,80.5,.5],
    [.5,69,80.5,1], [.75,67,180,1], [1,72,180,2]
];

function observe() {
    const click = playMetronomeClick;
    playMetronomeClick = (accent, ...args) => {
        const clicks = AppState.countInActive ? trace.counts : trace.beats;
        clicks.push({accent, time:performance.now()});
        return click(accent, ...args);
    };
    const loop = playbackLoop;
    playbackLoop = (...args) => {
        const it = osmd.cursor.Iterator;
        if (!AppState.isPlaying || it.EndReached) return loop(...args);
        // Read the iterator before playbackLoop advances to the next target.
        const row = {time:performance.now(), iterator:it.CurrentBpm, at:it.currentTimeStamp.RealValue};
        const result = loop(...args);
        const target = AppState.currentExpectedContext;
        trace.rows.push({...row, timestamp:target.timestamp, pitches:AppState.expectedNotes.map(n => n.midi),
            bpm:AppState.baseBpm, speed:AppState.speedPercent, shown:Number(document.getElementById('val-bpm').value),
            ms:target.inputEnd - target.inputStart});
        return result;
    };
}

function near(actual, expected, label, tolerance = 90) {
    assert(Math.abs(actual - expected) < tolerance, label + ' expected ' + expected + ' ms, got ' + actual);
}

function checkSteps(rows, indices, speed, firstMark = 0) {
    assert.equal(rows.length,indices.length);
    for (const [i,row] of rows.entries()) {
        const [at,pitch,marked,quarters] = written[indices[i]];
        const bpm = indices[i] < firstMark ? 120 : marked;
        if (indices[i] >= firstMark) assert.equal(row.iterator,bpm,'written tempo at ' + at);
        assert.deepEqual([row.at,row.timestamp,row.pitches],[at,at,[pitch]]);
        assert.deepEqual([row.bpm,row.speed,row.shown],[bpm,speed,Math.round(bpm * speed)]);
        near(row.ms,quarters * 60000 / (bpm * speed),'grading window at ' + at,.01);
    }
}

function checkCount({counts,rows}, quarterMs) {
    assert.deepEqual(counts.map(c => c.accent),[true,false]);
    near(counts[1].time - counts[0].time,quarterMs,'count-in');
    near(rows[0].time - counts[1].time,quarterMs,'count-in handoff');
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.on('pageerror',error => errors.push(error.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_trainerMode','realtime');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        const el = id => page.locator('#' + id);
        const load = async (name,xml) => {
            await el('file-input').setInputFiles({name,mimeType:'application/xml',buffer:Buffer.from(xml)});
            await page.waitForFunction(s => AppState.currentScoreData === s && !activeScoreLoads,xml);
        };
        const play = async (pauseAfter = 0) => {
            await page.evaluate(() => { window.trace = {counts:[],beats:[],rows:[]}; });
            await el('btn-play').click();
            await page.waitForFunction(n => {
                if (n && trace.rows.length === n) pausePlaybackFromToolbar();
                return trace.rows.length && !AppState.isPlaying;
            },pauseAfter,{timeout:15000});
            return page.evaluate(() => trace);
        };
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await load('tempo-steps.musicxml',study);
        assert.equal(await page.evaluate(() => AppState.baseBpm),160,'opening tempo after load');
        await page.evaluate(observe);
        await el('btn-tempo').click();
        await el('check-metronome').check();
        await el('val-speed').fill('75');
        await el('val-speed').press('Tab');
        const full = await play();
        checkSteps(full.rows,[0,1,2,3,4,5],.75);
        checkCount(full,500);
        assert.deepEqual(full.beats.map(b => b.accent),[true,false,true,false,true,false]);
        const beatGaps = [500,250 + 40000 / 80.5,80000 / 80.5,80000 / 180,80000 / 180];
        for (const [i,expected] of beatGaps.entries()) {
            near(full.beats[i+1].time - full.beats[i].time,expected,'click after beat ' + (i+1));
        }
        for (const [i,row] of full.rows.slice(0,-1).entries()) {
            near(full.rows[i+1].time - row.time,row.ms,'next target after ' + row.at);
        }

        // Seek to the inherited 80.5 BPM. The live iterator points to the
        // next beat (180 BPM) by the time we pause, ready for Resume.
        await page.evaluate(() => seekCompanionVisit(3));
        assert.equal(await page.evaluate(() => AppState.baseBpm),80.5,'seek before pressing Play');
        const seek = await play(1);
        checkSteps(seek.rows,[3],.75);
        checkCount(seek,80000 / 80.5);
        const resume = await play(1);
        checkSteps(resume.rows,[4],.75);
        checkCount(resume,80000 / 180);

        // The first bar ends at 80.5 but the Loop count must restart at 160.
        await el('btn-reset').click();
        assert.equal(await page.evaluate(() => AppState.baseBpm),160,'reset before pressing Play');
        await el('btn-tempo').click();
        await el('check-play-countin').uncheck();
        await el('btn-looper').click();
        await el('check-looper').check();
        await el('val-loop-max').fill('1');
        await el('val-loop-max').press('Enter');
        await el('btn-reset').click();
        const loop = await play(4);
        checkSteps(loop.rows,[0,1,2,0],.75);
        checkCount({counts:loop.counts, rows:loop.rows.slice(3)},500);
        near(loop.counts[0].time - loop.rows[2].time,40000 / 80.5,'outgoing loop eighth');

        // Play two quick notes in Wait. Opening the slow eighth must not
        // trigger a new downbeat. The count and next pass return to 160 BPM.
        await el('btn-practice').click();
        await el('mode-wait').check();
        await el('btn-reset').click();
        await page.evaluate(() => { window.trace = {counts:[],beats:[],rows:[]}; });
        await el('btn-play').click();
        const hit = async pitch => {
            await page.waitForFunction(p => trace.beats.length && AppState.expectedNotes.some(n => n.midi === p),pitch);
            await page.evaluate(p => {
                triggerVirtualKey(p,true,'ui');
                triggerVirtualKey(p,false,'ui');
            },pitch);
        };
        await hit(60);
        await hit(64);
        await page.waitForFunction(() => trace.beats.length >= 2 && trace.rows.length === 3);
        await hit(65);
        await page.waitForFunction(() => trace.rows.length === 4 && trace.beats.length >= 4,null,{timeout:6000});
        await el('btn-play').click();
        const wait = await page.evaluate(() => trace);
        assert.deepEqual(wait.rows.map(r => r.bpm),[160,160,80.5,160]);
        assert.deepEqual(wait.beats.map(b => b.accent),[true,false,true,false]);
        near(wait.beats[1].time - wait.beats[0].time,500,'independent Wait pulse');
        checkCount({counts:wait.counts,rows:wait.rows.slice(3)},500);
        near(wait.beats[2].time - wait.rows[3].time,0,'Wait click after count-in');
        near(wait.beats[3].time - wait.beats[2].time,500,'Wait pulse after count-in');
        await el('btn-practice').click();
        await el('mode-realtime').check();
        await el('btn-looper').click();
        await el('check-looper').uncheck();

        // When the first mark is on the last eighth, earlier notes use 120.
        await load('late-mark.musicxml',study.replace(/<direction>[\s\S]*?<\/direction>/,''));
        assert.equal(await page.evaluate(() => AppState.baseBpm),120,'before first mark');
        const late = await play();
        checkSteps(late.rows,[0,1,2,3,4,5],1,2);

        // Unmarked music retains the trainer's 120 BPM default even when
        // OSMD seeds its iterator with another number.
        await load('unmarked.musicxml',study.replace(/<direction>[\s\S]*?<\/direction>/g,''));
        assert.equal(await page.evaluate(() => AppState.baseBpm),120,'unmarked opening');
        const unmarked = await play();
        checkSteps(unmarked.rows,[0,1,2,3,4,5],1,written.length);
        assert.deepEqual(errors,[]);
        console.log('Tempo steps passed',JSON.stringify({version:await page.evaluate(() => osmd.Version),
            bpm:full.rows.map(r => r.bpm), windowsMs:full.rows.map(r => +r.ms.toFixed(2)),
            playSeekResumeLoopMs:[full,seek,resume,loop].map(t => Math.round(t.counts[1].time - t.counts[0].time)),
            lateMark:late.rows.map(r => r.bpm), unmarkedIterator:unmarked.rows[0].iterator,
            unmarkedBpm:unmarked.rows[0].bpm}));
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
