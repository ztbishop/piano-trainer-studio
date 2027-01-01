// Local Chrome with disposable storage, simulated MIDI and captured playback.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const piano = fs.readFileSync(path.join(__dirname, 'fixtures/grand-staff-repeat.musicxml'), 'utf8');
const violin = [1, 2, 3, 4].map(bar => `<measure number="${bar}">
    ${bar === 1 ? '<attributes><divisions>2</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}
    ${'<note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>eighth</type></note>'.repeat(4)}
</measure>`).join('');
const duet = piano.replace('<part-list>', '<part-list><score-part id="V"><part-name>Violin</part-name></score-part>')
    .replace('<part id="P1">', '<part id="V">' + violin + '</part><part id="P1">');

async function run(browser, adaptive) {
    const page = await browser.newPage({viewport: {width: adaptive ? 390 : 1280, height: 820}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        const el = id => page.locator('#' + id);
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            localStorage.setItem('pt_savedMidiIn', 'piano');
            localStorage.setItem('pt_savedMidiOut', 'score-output');
            window.midiScoreOutput = [];
            const port = {id: 'piano', name: 'Piano', state: 'connected'};
            const output = {id: 'score-output', name: 'Score output', state: 'connected', send: ([status, note, velocity]) => {
                if ((status & 0xf0) === 0x90 && velocity > 0) midiScoreOutput.push(note);
            }};
            Object.defineProperty(navigator, 'requestMIDIAccess', {value: async () => ({
                inputs: new Map([['piano', port]]), outputs: new Map([[output.id, output]])
            })});
            window.tapMidi = midi => {
                for (const status of [144, 128]) {
                    port.onmidimessage({data: Uint8Array.of(status, midi, 80), timeStamp: performance.now()});
                }
            };
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        async function load(xml, name) {
            await el('file-input').setInputFiles({name, mimeType: 'application/xml', buffer: Buffer.from(xml)});
            await page.waitForFunction(name => !activeScoreLoads && AppState.currentScoreFileName === name && HandAssignment.ready(), name);
        }
        await load(duet, 'Duet.musicxml');
        await el('btn-practice').click();
        await el('mode-follow').check();
        assert(await el('follow-hand-right').isChecked());
        await el('follow-hand-both').check();
        assert.match(await el('practice-wait-note').innerText(), /No accompaniment.*Wait for Me/);
        await page.locator('#assignment-details select').first().evaluate(select => {
            select.value = 'accompaniment';
            select.dispatchEvent(new Event('change', {bubbles: true}));
        });
        assert.match(await el('practice-wait-note').innerText(), /Accompaniment muted/);
        await el('enable-other').evaluate(input => input.click());
        assert.equal(await el('practice-wait-note').innerText(), 'Accompaniment only');
        await el('play-accompaniment').evaluate(input => input.click());
        assert.match(await el('practice-wait-note').innerText(), /Accompaniment off/);
        await el('play-accompaniment').evaluate(input => input.click());
        await el('check-follow-dynamic').setChecked(adaptive);
        await page.evaluate(() => {
            AppState.playCountInEnabled = false;
            updateTempo('percent', 83);
            window.scoreOutput = [];
            playScheduledPlaybackNote = midi => scoreOutput.push(midi);
            needsSampledPlayback = () => false;
        });
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.isPlaying && AppState.expectedNotes.length === 2);
        const result = await page.evaluate(async () => {
            const sleep = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
            const waitUntil = async condition => {
                const until = performance.now() + 4000;
                while (!condition()) {
                    if (performance.now() > until) throw new Error('Follow playback did not reach the expected step');
                    await sleep(5);
                }
            };
            tapMidi(60);
            await sleep(3000);
            const partial = [AppState.score.correct, AppState.score.wrong, scoreOutput.length];
            tapMidi(48);
            const learned = AppState.followDynamic.last;
            await waitUntil(() => scoreOutput.length === 4);
            await sleep((AppState.anchorTime - Tone.now()) * 1000 - 65);
            tapMidi(62);
            const reserved = AppState.earlyGraceReservations.has(62);
            await waitUntil(() => scoreOutput.length === 5);
            const end = [AppState.score.correct, AppState.score.wrong, AppState.followDynamic.last === learned];
            return {partial, reserved, end, output: [...scoreOutput]};
        });
        assert.deepEqual(result, {partial: [1, 0, 0], reserved: true, end: [3, 0, true], output: [69, 69, 69, 69, 69]});
        await el('btn-play').click();
        assert.equal(await el('check-follow-dynamic').isChecked(), adaptive);

        await el('btn-practice').click();
        await page.waitForFunction(() => getSelectedMidiOutOutput()?.id === 'score-output');
        await el('enable-midiout-other').evaluate(input => input.click());
        const savedRoutes = () => page.evaluate(() => [
            AppState.audioEnabled.other, AppState.midiOutEnabled.other,
            appLocalStorage.getItem(TRAINER_AUDIO_OTHER_STORAGE_KEY),
            appLocalStorage.getItem(TRAINER_MIDIOUT_OTHER_STORAGE_KEY),
            HandAssignment.playAccompaniment()
        ]);
        const enabled = [true, true, 'true', 'true', true];
        const startAtBeginning = async () => {
            await el('btn-reset').click();
            await page.evaluate(() => { scoreOutput.length = 0; midiScoreOutput.length = 0; });
            await el('btn-play').click();
            await page.waitForFunction(() => AppState.isPlaying && !AppState.countInActive &&
                AppState.currentExpectedContext?.measureIndex === 0 && AppState.expectedNotes.length);
        };
        assert.deepEqual(await savedRoutes(), enabled);
        await el('mode-wait').check();
        assert.equal(await el('practice-wait-note').innerText(), 'Score playback off');
        assert(await el('enable-other').isDisabled() && await el('enable-other').isChecked());
        assert(await el('enable-midiout-other').isDisabled() && await el('enable-midiout-other').isChecked());
        await startAtBeginning();
        await page.evaluate(() => { tapMidi(60); tapMidi(48); });
        await page.waitForFunction(() => AppState.currentExpectedContext?.measureIndex === 1 && AppState.expectedNotes.some(note => note.midi === 62));
        assert.deepEqual(await page.evaluate(() => [scoreOutput, midiScoreOutput, AppState.score]), [[], [], {correct: 2, wrong: 0}]);
        assert.deepEqual(await savedRoutes(), enabled);

        await el('btn-practice').click();
        await el('mode-follow').check();
        assert(await el('follow-hand-both').isChecked());
        assert.equal(await el('practice-wait-note').innerText(), 'Accompaniment only');
        assert(await el('enable-other').isEnabled() && await el('enable-midiout-other').isEnabled());
        assert.deepEqual(await savedRoutes(), enabled);
        await startAtBeginning();
        assert.deepEqual(await page.evaluate(() => {
            tapMidi(60);
            tapMidi(48);
            return [scoreOutput, midiScoreOutput];
        }), [[69], [69]]);
        await el('btn-play').click();
        await el('btn-practice').click();
        await el('follow-hand-left').check();
        assert.equal(await el('practice-wait-note').innerText(), 'Right hand + accompaniment');
        await el('follow-hand-right').check();
        assert.equal(await el('practice-wait-note').innerText(), 'Left hand + accompaniment');
        assert(await el('practice-popup').evaluate(el => el.scrollWidth === el.clientWidth));
        await startAtBeginning();
        assert.deepEqual(await page.evaluate(() => {
            tapMidi(60);
            return [[...scoreOutput].sort(), midiScoreOutput];
        }), [[48, 69], [69]]);
        await el('btn-play').click();
        await el('btn-practice').click();
        await el('follow-hand-both').check();
        await load(piano, 'Solo.musicxml');
        assert(await el('follow-hand-right').isChecked());
        assert(!await el('check-follow-dynamic').isChecked());
        assert.deepEqual(errors, []);
    } finally {
        await page.close();
    }
}

async function main() {
    const browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio']});
    try {
        for (const adaptive of [false, true]) await run(browser, adaptive);
        console.log('Wait mute and saved routing, one- and two-hand Follow accompaniment, early recovery, and score replacement passed.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
