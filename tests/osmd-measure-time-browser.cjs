// node tests/osmd-measure-time-browser.cjs score.mxl 342 34
// Start at a zero-based iterator step. The expected internal measure is one-based.
// Measure elapsed Realtime playback to the next bar, with no simulated attacks.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const [file, stepArg, measureArg] = process.argv.slice(2);
const step = Number(stepArg), measure = Number(measureArg);
assert(file && Number.isInteger(step) && step >= 0 && Number.isInteger(measure) && measure > 0,
    'Supply the local score, iterator step and expected measure');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1100,height:900}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_playCountInEnabled','false');
            localStorage.setItem('pt_pianoQuality','standard');
            localStorage.setItem('pt_trainerMode','realtime');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        if (process.env.PT_TRY_HIDDEN_RESTS === '1') await require('./osmd-rest-trial.js')(page);
        await page.locator('#file-input').setInputFiles(file);
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads, null, {timeout:90000});
        await page.evaluate(({step,measure}) => {
            seekCompanionVisit(step);
            if (osmd.cursor.Iterator.CurrentMeasureIndex + 1 !== measure) throw Error('Seek reached another measure');
            if (AppState.mode !== 'realtime' || AppState.speedPercent !== 1) throw Error('Expected Realtime at 100%');
            window.steps = [];
            const loop = playbackLoop;
            playbackLoop = (...args) => {
                const when = performance.now();
                // The live iterator advances inside playbackLoop. Capture what
                // OSMD supplies for this step before the trainer schedules it.
                const it = osmd.cursor.Iterator;
                const iteratorBpm = it.CurrentBpm;
                const measureBpm = osmd.Sheet.SourceMeasures[it.CurrentMeasureIndex]?.TempoInBPM;
                const expressionTime = it.CurrentTempoChangingExpression?.Timestamp?.RealValue;
                const result = loop(...args);
                const context = AppState.currentExpectedContext;
                if (context && AppState.isPlaying) steps.push({
                    measure:context.measureIndex+1, when, timestamp:context.timestamp,
                    bpm:AppState.baseBpm, interval:context.inputEnd-context.inputStart,
                    measureBpm, iteratorBpm, expressionTime
                });
                return result;
            };
        }, {step,measure});
        await page.locator('#btn-play').click();
        await page.waitForFunction(m => steps.some(row => row.measure !== m) || (steps.length && !AppState.isPlaying),
            measure, {timeout:120000});
        const {rows, version} = await page.evaluate(() => {
            if (AppState.isPlaying) pausePlaybackFromToolbar();
            return {rows:steps, version:osmd.Version};
        });
        const end = rows.findIndex(r => r.measure !== measure);
        assert(end > 0, 'Need an opening target and a subsequent measure');
        const tempos = rows.slice(0,end).filter((row,i) => !i || row.bpm !== rows[i-1].bpm ||
            row.iteratorBpm !== rows[i-1].iteratorBpm || row.measureBpm !== rows[i-1].measureBpm);
        console.log(JSON.stringify({version,step,measure,events:end,tempos,last:rows[end-1],landing:rows[end],
            elapsedMs:rows[end].when - rows[0].when}));
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
