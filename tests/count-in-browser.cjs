// Exercise the real toolbar, count-in clock and score iterator in a disposable
// profile. MIDI messages stay in memory, with no access to connected devices.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.setDefaultTimeout(10000);
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            window.clicks = [];
            localStorage.setItem('pt_savedMidiOut','fake');
            const output = {id:'fake', name:'Test output', state:'connected', send(data) {
                if (data[0] === 0x99 && data[2] > 0) clicks.push(data[1]);
            }};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
                inputs:new Map(), outputs:new Map([['fake',output]])
            })});
        });
        const el = id => page.locator('#' + id);
        const click = id => el(id).click();
        const start = async (countIn, message) => {
            await click('btn-play');
            await page.waitForFunction(() => AppState.isPlaying);
            assert.equal(await page.evaluate(() => AppState.countInActive), countIn, message);
        };
        const ready = () => page.waitForFunction(() => AppState.isPlaying &&
            !AppState.countInActive && AppState.expectedNotes.length);
        const choose = async mode => {
            await click('btn-practice');
            await el('mode-' + mode).check();
            await click('btn-reset');
        };
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await click('btn-tempo');
        assert(await el('check-play-countin').isChecked());
        assert(await el('check-resume-countin').isChecked());
        assert(!await el('check-metronome').isChecked());
        await el('check-play-countin').uncheck();
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert(!await el('check-play-countin').isChecked());
        assert(await el('check-resume-countin').isChecked());
        await el('file-input').setInputFiles(path.join(__dirname,'fixtures','grand-staff-repeat.musicxml'));
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        await page.evaluate(() => { AppState.audioEnabled.hands = AppState.audioEnabled.virtual = false; });

        for (const mode of ['realtime','follow','wait']) {
            await choose(mode);
            await start(false, mode + ' starts immediately');
            await ready();
            await click('btn-play');
            await start(true, mode + ' counts in after pause');
            assert.deepEqual(await page.evaluate(() => {
                for (const source of ['ui','midi']) {
                    triggerVirtualKey(61,true,source);
                    triggerVirtualKey(61,false,source);
                }
                return [AppState.score, AppState.pressedKeys.size];
            }), [{correct:0,wrong:0},0], 'keys during count-in are ungraded');
            await click('btn-play');
            await start(true, 'cancelling a Resume count keeps the Resume choice');
            await page.evaluate(() => seekCompanionVisit(1));
            await start(false, 'seeking uses Play');
            await ready();
            assert.equal(await page.evaluate(() => AppState.currentExpectedContext.measureIndex), 1);
            await click('practice-status');
            assert.equal(await el('reset-practice').innerText(),'Reset score');
            await click('reset-practice');
            assert.deepEqual(await page.evaluate(() => [
                AppState.isPlaying, AppState.countInActive, playbackStartPending,
                osmd.cursor.Iterator.CurrentMeasureIndex, AppState.score
            ]), [false,false,false,0,{correct:0,wrong:0}]);
        }
        // The last chord follows one written repeat. Replaying a completed
        // score uses Play, even though the transport uses pause for cleanup.
        await page.evaluate(() => seekCompanionVisit(5));
        await start(false, 'last measure');
        await ready();
        await page.evaluate(() => {
            for (const pitch of [65,53]) {
                triggerVirtualKey(pitch,true,'ui');
                triggerVirtualKey(pitch,false,'ui');
            }
        });
        await page.waitForFunction(() => !AppState.isPlaying);
        await start(false, 'replaying a completed score uses Play');
        await ready();
        assert.equal(await page.evaluate(() => AppState.currentExpectedContext.measureIndex), 0);
        await click('btn-reset');
        assert.deepEqual(await page.evaluate(() => clicks), [], 'MIDI clicks require explicit opt-in');

        await click('btn-tempo');
        await el('check-play-countin').check();
        await el('check-resume-countin').uncheck();
        assert.deepEqual(await page.evaluate(() => {
            const saved = validateSettingsBackupPayload(buildSettingsBackupPayload());
            return [saved.pt_playCountInEnabled, saved.pt_resumeCountInEnabled];
        }), ['true','false']);
        await start(true, 'Play enabled');
        await click('btn-play');
        await start(true, 'cancelled opening count is still Play');
        await click('btn-reset');
        await click('btn-tempo');
        await page.locator('#metronome-options > summary').click();
        await el('check-metronome-midiout').check();
        await start(true, 'count-in without ongoing metronome');
        await ready();
        assert.equal(await page.evaluate(() => clicks.length), 2, 'one MIDI click for each beat in 2/4');
        await click('btn-play');
        await start(false, 'Resume off');
        await ready();
        await click('btn-reset');

        // Neither Play nor Resume should control the count between passes.
        await click('btn-tempo');
        await el('check-play-countin').uncheck();
        assert(await el('metronome-options').isHidden());
        await click('btn-looper');
        await el('check-looper').check();
        assert(await el('check-loop-countin').isChecked());
        await el('val-loop-max').fill('1');
        await el('val-loop-max').press('Enter');
        await click('btn-tempo');
        assert(await el('metronome-options').isVisible());
        await start(false, 'Loop count-in does not apply to the first pass');
        await ready();
        await page.evaluate(() => {
            for (const pitch of [60,48]) {
                triggerVirtualKey(pitch,true,'ui');
                triggerVirtualKey(pitch,false,'ui');
            }
        });
        await page.waitForFunction(() => AppState.countInActive);
        await ready();
        assert.equal(await page.evaluate(() => clicks.length), 4);
        await click('btn-reset');
        await click('btn-looper');
        await el('check-loop-countin').uncheck();
        await click('btn-tempo');
        await el('check-resume-countin').check();
        const counts = () => page.evaluate(() => [AppState.playCountInEnabled,
            AppState.resumeCountInEnabled, AppState.loopCountInEnabled]);
        await el('file-input').setInputFiles(path.join(__dirname,'fixtures','piano-entrances.musicxml'));
        await page.waitForFunction(() => AppState.currentScoreFileName==='piano-entrances.musicxml' && !activeScoreLoads);
        assert.deepEqual(await counts(),[false,true,false],'Changing scores keeps the app count-ins');
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.deepEqual(await counts(),[false,true,false],'Reloading keeps all three count-in choices');
        assert.deepEqual(errors, []);
        console.log('Play/Resume choices, grading during count-in, MIDI clicks, seeks, resets and independent loop count passed.');
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
