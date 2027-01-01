// A fixed MIDI player keeps its own clock as Follow Me slows down and speeds up.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { chords } = require('./fixtures/dense-chords.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const note = (midi, staff, chord = false) => `<note>${chord ? '<chord/>' : ''}<pitch>
<step>${'C D EF G A B'[midi % 12]}</step><octave>${Math.floor(midi / 12) - 1}</octave>
</pitch><duration>1</duration><voice>${staff}</voice><type>quarter</type><staff>${staff}</staff></note>`;
const xml = `<?xml version="1.0"?><score-partwise version="4.0">
<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">
${Array.from({ length: 8 }, (_, bar) => `<measure number="${bar + 1}">
${bar ? '' : `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef>
<clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>100</per-minute>
</metronome></direction-type><sound tempo="100"/></direction>`}
${chords.map(([a, b]) => note(a, 1) + note(b, 1, true)).join('')}
<backup><duration>4</duration></backup>${chords.map(([, , bass]) => note(bass, 2)).join('')}
</measure>`).join('')}
</part></score-partwise>`;

function player() {
    self.onmessage = ({data: start}) => {
        let due = start;
        for (let i = 0; i < 27; i++) {
            if (i > 0) due += i <= 12 ? 750 : i === 13 ? 3000 : 600;
            const stamp = due;
            setTimeout(() => postMessage({i, stamp}), Math.max(0, stamp - (performance.timeOrigin + performance.now())));
        }
    };
}

async function run(browser, adaptive) {
    const page = await browser.newPage({viewport: {width: 1280, height: 820}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            localStorage.setItem('pt_savedMidiIn', 'piano');
            const piano = {id: 'piano', name: 'Piano', state: 'connected'};
            Object.defineProperty(navigator, 'requestMIDIAccess', {value: async () => ({
                inputs: new Map([['piano', piano]]), outputs: new Map()
            })});
            window.tapChord = (pitches, timeStamp) => {
                for (const midi of pitches) {
                    for (const status of [144, 128]) {
                        piano.onmidimessage({data: Uint8Array.of(status, midi, 88), timeStamp});
                    }
                }
            };
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.locator('#file-input').setInputFiles({
            name: 'Tempo recovery study.musicxml', mimeType: 'application/xml', buffer: Buffer.from(xml)
        });
        await page.waitForFunction(() => !activeScoreLoads && hasPlayableScore);
        await page.locator('#btn-practice').click();
        await page.locator('#mode-follow').check();
        await page.locator('#check-follow-dynamic').setChecked(adaptive);
        await page.evaluate(() => {
            AppState.playCountInEnabled = false;
            needsSampledPlayback = () => false;
            window.backingNotes = [];
            playScheduledPlaybackNote = midi => backingNotes.push(midi);
        });
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => AppState.isPlaying && AppState.expectedNotes.length === 2);
        const phases = await page.evaluate(({workerCode, chords}) => new Promise((resolve, reject) => {
            const url = URL.createObjectURL(new Blob([workerCode], {type: 'text/javascript'}));
            const worker = new Worker(url);
            URL.revokeObjectURL(url);
            const read = () => ({bpm: getFollowPlaybackBpm(), ...AppState.score, backing: backingNotes.length});
            const result = {};
            worker.onerror = error => reject(new Error(error.message));
            worker.onmessage = ({data: {i, stamp}}) => {
                if (i === 13) result.waiting = read();
                tapChord(chords[i % chords.length].slice(0, 2), Math.min(stamp - performance.timeOrigin, performance.now()));
                if (i === 12) result.slow = read();
                if (i === 13) result.resumed = read();
                if (i === 26) {
                    worker.terminate();
                    setTimeout(() => resolve({...result, end: read()}), 700);
                }
            };
            worker.postMessage(performance.timeOrigin + performance.now() + 50);
        }), {workerCode: '(' + player.toString() + ')()', chords});
        assert.equal(phases.waiting.backing, 13, 'Backing waits for the next chord during the hesitation');
        assert.equal(phases.resumed.backing, 14, 'Backing resumes with the first chord after the hesitation');
        assert.equal(phases.resumed.bpm, phases.slow.bpm, 'The hesitation itself is not a tempo sample');
        assert.deepEqual([phases.end.correct, phases.end.wrong, phases.end.backing], [54, 0, 27], JSON.stringify(phases));
        if (adaptive) {
            assert(phases.slow.bpm > 80 && phases.slow.bpm < 90, 'Learns the slower pace');
            assert(phases.end.bpm >= 96 && phases.end.bpm <= 104, 'Recovers near 100 BPM');
        } else {
            assert.equal(phases.end.bpm, 100, 'The unchecked option stays at the selected tempo');
        }
        assert.deepEqual(errors, []);
        console.log(`Adaptive ${adaptive ? 'on' : 'off'} · 54 correct, 0 wrong · ${phases.slow.bpm.toFixed(1)} to ${phases.end.bpm.toFixed(1)} BPM`);
    } finally {
        await page.close();
    }
}

async function main() {
    const browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio']});
    try {
        for (const adaptive of [false, true]) await run(browser, adaptive);
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
