// Use a disposable Chrome profile. Exercise the real toolbar, renderer, iterator
// and count-in. Audio is muted and no MIDI devices or remote URLs are accessed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/grand-staff-repeat.musicxml'), 'utf8');
const finalBar = fixture.match(/<measure number="4">[\s\S]*?<\/measure>/)[0].replace('<backup>',
    '<note><chord/><pitch><step>A</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>half</type><staff>1</staff></note>' +
    '<note><chord/><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>half</type><staff>1</staff></note><backup>');
const score = fixture.replace('</part>', Array.from({length:10}, (_, i) =>
    finalBar.replace('number="4"', 'number="' + (i + 5) + '"')).join('') + '</part>');

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280, height:820}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
        });
        const el = id => page.locator('#' + id);
        const play = () => el('btn-play').click();
        const range = () => page.evaluate(() => [AppState.looper.min, AppState.looper.max]);
        const loopMenu = async () => {
            if (await el('looper-popup').isVisible()) return;
            if (await el('btn-looper').isVisible()) await el('btn-looper').click();
            else { await el('btn-more').click(); await el('btn-more-loop').click(); }
        };
        const ready = () => page.waitForFunction(() => AppState.isPlaying && !AppState.countInActive &&
            AppState.currentExpectedContext?.measureIndex === 13 && AppState.expectedNotes.length > 0);
        const key = midi => page.evaluate(m => {
            triggerVirtualKey(m, true, 'ui');
            triggerVirtualKey(m, false, 'ui');
        }, midi);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        assert(await el('btn-play').isDisabled());
        assert(await el('btn-reset').isDisabled());
        await page.evaluate(async () => { resetPlaybackToLoopStart(true); await startPlaybackFromToolbar(); });
        assert.equal(await page.evaluate(() => AppState.isPlaying), false);
        await el('file-input').setInputFiles({name:'transport.musicxml', mimeType:'application/xml', buffer:Buffer.from(score)});
        await page.waitForFunction(() => !document.querySelector('#btn-play').disabled);
        assert(await el('btn-reset').isEnabled());
        await page.evaluate(() => { AppState.audioEnabled.hands = AppState.audioEnabled.virtual = false; });
        const min = el('val-loop-min'), max = el('val-loop-max');
        await loopMenu();
        await el('check-looper').check();
        await el('check-loop-countin').uncheck();
        await el('training-summary').click();
        await el('training-action').click();
        await page.evaluate(() => {
            const reset = resetPlaybackToLoopStart, save = rememberScoreLoop;
            window.dragCounts = [0,0];
            resetPlaybackToLoopStart = (...args) => { dragCounts[0]++; return reset(...args); };
            rememberScoreLoop = () => { dragCounts[1]++; save(); };
        });
        const slider = el('slider-loop-max');
        const box = await slider.boundingBox();
        await page.mouse.move(box.x + box.width - 8, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {steps:16});
        assert(Number(await max.inputValue()) < 14);
        assert.deepEqual(await page.evaluate(() => [getLoopMeasure('max'), ...dragCounts]),[14,0,0]);
        await page.mouse.up();
        assert.deepEqual(await page.evaluate(() => dragCounts),[1,1]);
        await slider.press('End');
        assert.deepEqual(await range(),[1,14]);
        await el('training-action').click();
        await el('training-summary').click();
        await min.fill('10'); await min.press('Tab');
        assert.deepEqual(await range(), [10,14]);
        for (const [width,height] of [[1280,820],[390,844]]) {
            await page.setViewportSize({width,height});
            await loopMenu();
            await max.fill('1');
            assert.deepEqual(await range(), [10,14]);
            assert.equal(await page.evaluate(() => getLoopMeasure('max')), 14);
            await max.press('3'); await max.press('Enter');
            assert.deepEqual(await range(), [10,13]);
            await max.fill('2'); await max.press('Escape');
            assert.equal(await max.inputValue(), '13');
            await max.fill(''); await max.press('Tab');
            assert.deepEqual(await range(), [10,13]);
            await el('btn-loop-max-increase').click();
            assert.deepEqual(await range(), [10,14]);
        }
        await page.setViewportSize({width:1280,height:820});
        await loopMenu();
        await min.fill('14'); await min.press('Tab');
        await page.evaluate(() => {
            window.wraps = 0;
            const finish = SpeedTrainer.finishPass;
            SpeedTrainer.finishPass = () => { wraps++; finish(); };
        });
        for (const mode of ['realtime','follow','wait']) {
            await el('btn-practice').click();
            await el('mode-' + mode).check();
            await el('btn-reset').click();
            const prior = await page.evaluate(() => wraps);
            await play(); await ready();
            await key(65);
            await play();
            assert.deepEqual(await page.evaluate(() => [
                AppState.isPlaying, osmd.cursor.Iterator.CurrentMeasureIndex,
                AppState.score.correct, AppState.activeTimeouts.length, AppState.sustainedVisuals.length
            ]), [false,13,1,0,0]);
            await play(); await ready();
            assert.deepEqual(await page.evaluate(() => AppState.expectedNotes.filter(n => n.hit).map(n => n.midi)), [65]);
            const remaining = await page.evaluate(() => AppState.expectedNotes.filter(n => !n.hit).map(n => n.midi));
            for (const midi of remaining) await key(midi);
            assert.equal(await page.evaluate(() => AppState.score.correct), remaining.length + 1);
            await page.waitForFunction(n => wraps === n + 1, prior);
            await ready();
            assert.equal(await page.evaluate(() => AppState.score.correct), 0);
            await play();
            console.log(mode, 'reopened partial final chord, preserved credit and wrapped once.');
        }
        // Finish the last Wait chord with the loop switched off, then replay.
        await play(); await ready(); await loopMenu();
        await el('check-looper').uncheck();
        for (const pitch of [65,69,72,53]) await key(pitch);
        await page.waitForFunction(() => !AppState.isPlaying);
        assert.deepEqual(await page.evaluate(() => ({...AppState.score})), {correct:4, wrong:0});
        await play();
        await page.waitForFunction(() => AppState.currentExpectedContext?.measureIndex === 0 && AppState.isAudioBusy);
        assert.deepEqual(await page.evaluate(() => ({...AppState.score})), {correct:0, wrong:0});
        await el('btn-reset').click();
        assert.deepEqual(errors, []);
        console.log('Empty controls, draft loop edits, loop cancellation and end-of-score replay passed.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
