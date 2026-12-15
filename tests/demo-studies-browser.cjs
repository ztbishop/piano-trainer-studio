// Play the two C major studies through the normal Wait for Me input path.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

const studies = [
    {
        title:'C Major Scale', id:'__demo_18', bpm:72,
        left:[48,50,52,53,55,57,59,60,59,57,55,53,52,50,48].map(key => [key]),
        duration:i => i === 14 ? 0.5 : 0.25
    },
    {
        title:'C Major Chords', id:'__demo_19', bpm:80,
        left:[48,53,55,53,48].map(root => [root,root + 4,root + 7]),
        duration:() => 1
    }
];

async function checkStudy(browser, study) {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort());
    await page.addInitScript(() => {
        localStorage.setItem('pt_firstRunIntroSeen', 'true');
        localStorage.setItem('pt_playCountInEnabled', 'false');
        Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
    });
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await page.locator('#welcome-demo').click();
    await page.getByText(study.title, {exact:true}).first().click();
    await page.waitForFunction(() => !activeScoreLoads && hasPlayableScore && HandAssignment.ready());
    assert.equal(await page.evaluate(async () => (await ScoreLibrary.getDemoScores())
        .find(score => score.rawData === AppState.currentScoreData)?.id), study.id);

    for (const hands of ['both','left','right']) {
        await page.locator('#btn-reset').click();
        await page.locator('#btn-practice').click();
        await page.locator('#mode-wait').check();
        await page.locator('#practice-rh').setChecked(hands !== 'left');
        await page.locator('#practice-lh').setChecked(hands !== 'right');
        await page.locator('#btn-practice').click();
        await page.locator('#btn-play').click();
        let correct = 0;
        for (const [index, left] of study.left.entries()) {
            const expected = [];
            if (hands !== 'right') for (const key of left) expected.push([key, 'left', study.duration(index)]);
            if (hands !== 'left') for (const key of left) expected.push([key + 12, 'right', study.duration(index)]);
            const label = study.title + ' ' + hands + ' attack ' + (index + 1);
            await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length &&
                AppState.expectedNotes.every(note => !note.hit));
            assert.deepEqual(await page.evaluate(() => ({
                bpm:AppState.baseBpm,
                notes:AppState.expectedNotes.map(n => [n.midi, n.handRole, n.sourceNotes[0].Length.RealValue])
                    .sort((a,b) => a[0] - b[0])
            })), {bpm:study.bpm, notes:expected}, label);

            const keys = expected.map(note => note[0]);
            if (keys.length > 1) {
                const pending = await page.evaluate(async keys => {
                    const visit = AppState.currentExpectedContext;
                    for (const key of keys) triggerVirtualKey(key, true, 'ui');
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    return {
                        waiting:AppState.isAudioBusy && AppState.currentExpectedContext === visit,
                        remaining:AppState.expectedNotes.filter(n => !n.hit).map(n => n.midi)
                    };
                }, keys.slice(0,-1));
                assert.deepEqual(pending, {waiting:true, remaining:[keys.at(-1)]}, label + ' needs the last key');
            }
            await page.evaluate(keys => {
                triggerVirtualKey(keys.at(-1), true, 'ui');
                for (const key of keys) triggerVirtualKey(key, false, 'ui');
            }, keys);
            correct += keys.length;
        }
        await page.waitForFunction(() => !AppState.isPlaying);
        assert.deepEqual(await page.evaluate(() => AppState.score), {correct,wrong:0}, study.title + ' ' + hands);
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(study.title, 'passed in Wait for Me with both hands, left only and right only.');
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try { for (const study of studies) await checkStudy(browser, study); }
    finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
