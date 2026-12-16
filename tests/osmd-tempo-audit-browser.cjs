// Optional whole-score audit. Pass extra local MusicXML/MXL paths after the
// script name. Differences identify steps to review. Bar numbers are 1-based
// source indices and timestamps are in whole notes from the start of the score.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const files = ['fixtures','../docs/diagnostics/fixtures'].flatMap(dir => {
    const root = path.join(__dirname,dir);
    return fs.readdirSync(root).filter(name => /\.(musicxml|mxl)$/i.test(name)).map(name => path.join(root,name));
}).concat(process.argv.slice(2));

function audit() {
    const sheet = osmd.Sheet, bars = sheet.SourceMeasures;
    const positive = n => Number.isFinite(n) && n > 0;
    // Reproduce the iterator policy in 51ee916, including its written fallback.
    function previous(it) {
        if (sheet.HasBPMInfo && positive(it.CurrentBpm)) return it.CurrentTempoChangingExpression ? it.CurrentBpm : 120;
        for (let i = it.CurrentMeasureIndex; i >= 0; i--) {
            if (positive(bars[i].TempoInBPM)) return bars[i].TempoInBPM;
        }
        return 120;
    }

    const rates = new Set(), positions = new Set(), attacks = new Set();
    const vsIterator = {}, vsMeasure = {};
    let steps = 0, visits = 0, priorBar, measureBpm = 120, invalid = 0, invalidIterator = 0;
    osmd.cursor.reset();
    const it = osmd.cursor.Iterator;
    while (!it.EndReached) {
        if (++steps > 100000) throw Error('Iterator exceeded step limit');
        const bar = it.CurrentMeasureIndex + 1, at = it.currentTimeStamp.RealValue;
        if (bar !== priorBar || it.JumpOccurred) visits++;
        priorBar = bar;
        const bpm = currentStepBpm();
        rates.add(bpm);
        if (!positive(bpm)) invalid++;
        if (!positive(it.CurrentBpm)) invalidIterator++;
        // The legacy measure policy carried the previous played rate forward.
        measureBpm = bars[bar-1].TempoInBPM || measureBpm;
        if (bpm !== previous(it)) vsIterator[bar] = (vsIterator[bar] || 0) + 1;
        if (bpm !== measureBpm) vsMeasure[bar] = (vsMeasure[bar] || 0) + 1;
        positions.add(at);
        if (it.CurrentVoiceEntries.some(entry => entry.Notes.some(isRenderableAttackNote))) attacks.add(at);
        it.moveToNext();
    }
    osmd.cursor.reset();

    // Count written positions once across repeated visits and duplicate
    // expressions. A rest or tie can have a real step without a new attack.
    const marks = new Set(), withoutAttack = [];
    const expressions = sheet.TimestampSortedTempoExpressionsList;
    for (const e of expressions) {
        const mark = e.InstantaneousTempo;
        if (!positive(e.PlaybackTempoInBpm) && !mark?.isMetronomeMark) continue;
        const at = e.AbsolutePlaybackTimestamp.RealValue;
        if (marks.has(at)) continue;
        marks.add(at);
        if (!attacks.has(at)) withoutAttack.push({bar:bars.indexOf(e.SourceMeasureParent)+1, at,
            bpm:e.PlaybackTempoInBpm || mark?.TempoInQuarterNotesPerMinute, betweenSteps:!positions.has(at)});
    }
    const count = bars => Object.values(bars).reduce((sum,n) => sum+n,0);
    return {file:AppState.currentScoreFileName, steps, visits, expressions:expressions.length,
        markedPositions:marks.size, rates:[...rates], changedVsIterator:count(vsIterator), vsIterator,
        changedVsMeasure:count(vsMeasure), vsMeasure, withoutAttack, invalid, invalidIterator};
}

async function main() {
    assert(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname),'Use a local PT_TEST_ORIGIN');
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({serviceWorkers:'block'});
        const errors = [];
        page.on('pageerror',error => errors.push(error.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const demos = await page.evaluate(async () => (await ScoreLibrary.getDemoScores()).length);
        assert(demos > 0,'Missing demo corpus');
        for (let i = 0; i < demos + files.length; i++) {
            if (i < demos) {
                await page.evaluate(async index => {
                    const demo = (await ScoreLibrary.getDemoScores())[index];
                    await loadScoreIntoApp(demo.rawData,{...demo,notifyOnError:false});
                },i);
            } else {
                const file = files[i-demos];
                await page.locator('#file-input').setInputFiles(file);
                await page.waitForFunction(name => AppState.currentScoreFileName === name && !activeScoreLoads,
                    path.basename(file),{timeout:60000});
            }
            const result = await page.evaluate(audit);
            console.log(JSON.stringify(result));
            if (!result.steps || result.invalid) process.exitCode = 1;
        }
        assert.deepEqual(errors,[]);
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
