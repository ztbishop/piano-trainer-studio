// Run with local-web-server.js, Chrome and Playwright. Use a fresh profile
// and a fake MIDI output, and record the synth's requested audio times.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// Four sixteenths, an eighth, a syncopated quarter spanning beat three,
// an eighth and a quarter. Then a hold, half rest and full bar of silence.
// The 6/8 variant starts with twelve sixteenths and ends with a silent bar.
function score(sixEight = false) {
    const note = (duration, type, rest = false) => `<note>${rest ? '<rest/>' : '<pitch><step>C</step><octave>4</octave></pitch>'}<duration>${duration}</duration><voice>1</voice><type>${type}</type></note>`;
    const [beats, denominator, bpm] = sixEight ? [6,8,120] : [4,4,180];
    const first = sixEight ? note(1,'16th').repeat(12)
        : note(1,'16th').repeat(4) + note(2,'eighth') + note(4,'quarter') + note(2,'eighth') + note(4,'quarter');
    const remaining = sixEight ? `<measure number="2">${note(8,'half',true)}${note(4,'quarter',true)}</measure>`
        : `<measure number="2">${note(8,'half')}${note(8,'half',true)}</measure>
           <measure number="3">${note(16,'whole',true)}</measure>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
    <score-partwise version="4.0">
      <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
      <part id="P1">
        <measure number="1">
          <attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>${beats}</beats><beat-type>${denominator}</beat-type></time>
            <clef><sign>G</sign><line>2</line></clef></attributes>
          <direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>
          ${first}
        </measure>
        ${remaining}
      </part>
    </score-partwise>`;
}

function checkBeats(events, pattern, beatMs, label) {
    assert.deepEqual(events.map(e => e.pitch), pattern, label + ' attacks and accents');
    for (let i = 1; i < events.length; i++) {
        const gap = events[i].ms - events[i - 1].ms;
        // Allow browser timer jitter, while rejecting half beats, doubled gaps
        // and the old 100 ms difference between the count and score clocks.
        assert(Math.abs(gap - beatMs) < 85, label + ' beat ' + (i + 1) + ' followed after ' + gap + ' ms');
    }
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_savedMidiOut','fake');
            window.log = {local:[], midi:[], pulses:[]};
            const output = {id:'fake', name:'Test output', state:'connected', send(data) {
                if (data[0] === 0x99 && data[2]) log.midi.push({ms:performance.now(), pitch:data[1]});
            }};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
                inputs:new Map(), outputs:new Map([['fake',output]])
            })});
        });
        const el = id => page.locator('#' + id);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('file-input').setInputFiles({name:'metronome.musicxml',mimeType:'application/xml',buffer:Buffer.from(score())});
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        await page.evaluate(() => {
            const play = metronomeSynth.triggerAttackRelease.bind(metronomeSynth);
            metronomeSynth.triggerAttackRelease = (pitch, length, time, velocity) => {
                log.local.push({ms:time * 1000, pitch});
                return play(pitch, length, time, velocity);
            };
            const tempo = document.getElementById('btn-tempo');
            new MutationObserver(records => {
                if (tempo.classList.contains('metronome-pulse') &&
                    records.some(r => !r.oldValue?.includes('metronome-pulse'))) log.pulses.push(performance.now());
            }).observe(tempo,{attributeFilter:['class'], attributeOldValue:true});
        });
        const playThrough = async () => {
            await page.evaluate(() => { log.local.length = log.midi.length = log.pulses.length = 0; });
            await el('btn-play').click();
            await page.waitForFunction(() => AppState.isPlaying);
            await page.waitForFunction(() => !AppState.isPlaying && osmd.cursor.Iterator.EndReached);
            return page.evaluate(() => log);
        };
        await el('btn-tempo').click();
        await el('check-metronome').check();
        assert(await el('check-play-countin').isChecked());
        const first = await playThrough();
        checkBeats(first.local, Array(4).fill(['G6','C6','C6','C6']).flat(), 60000/180, 'Local and count-in');
        assert.equal(first.pulses.length,16);
        assert.equal(first.midi.length,0);

        await el('btn-reset').click();
        await el('btn-tempo').click();
        await el('check-play-countin').uncheck();
        await el('val-speed').fill('80');
        await el('val-speed').press('Tab');
        await page.locator('#metronome-options > summary').click();
        await el('check-metronome-midiout').check();
        const second = await playThrough();
        checkBeats(second.midi, Array(3).fill([75,76,76,76]).flat(), 60000/144, 'MIDI at 80%');
        assert.equal(second.pulses.length,12);
        assert.equal(second.local.length,0);

        // Follow keeps the full rest even without a practiced note to trigger it.
        await el('btn-practice').click();
        await el('mode-follow').check();
        await el('btn-reset').click();
        await page.evaluate(() => seekCompanionVisit(10)); // Eight events in bar one, two in bar two.
        const follow = await playThrough();
        checkBeats(follow.midi, [75,76,76,76], 60000/144, 'Follow on a bar of rests');
        assert.equal(follow.pulses.length,4);

        // Wait keeps ticking on the same note. Pause must cancel its next beat.
        await el('btn-practice').click();
        await el('mode-wait').check();
        await el('btn-reset').click();
        await page.evaluate(() => { log.midi.length = log.pulses.length = 0; });
        await el('btn-play').click();
        await page.waitForFunction(() => log.midi.length >= 4);
        assert.equal(await page.evaluate(() => AppState.currentExpectedContext.timestamp),0);
        await el('btn-play').click();
        await page.waitForTimeout(500);
        const wait = await page.evaluate(() => log);
        checkBeats(wait.midi, [75,76,76,76], 60000/144, 'Wait at the first note');
        assert.equal(wait.pulses.length,4);

        // At quarter = 120 the written eighth-note interval is 250 ms.
        await el('file-input').setInputFiles({name:'compound.musicxml',mimeType:'application/xml',buffer:Buffer.from(score(true))});
        await page.waitForFunction(() => AppState.currentScoreFileName === 'compound.musicxml' && !activeScoreLoads);
        const choose = async mode => {
            await el('btn-practice').click();
            await el('mode-' + mode).check();
            await el('btn-reset').click();
        };
        await choose('realtime');
        await el('btn-tempo').click();
        await el('check-play-countin').check();
        await el('check-metronome').check();
        const compound = await playThrough();
        const bar = [75,76,76,76,76,76];
        checkBeats(compound.midi, [...bar,...bar,...bar], 250, '6/8 count, sixteenths and rests');
        assert.equal(compound.pulses.length,18);
        await choose('follow');
        await page.evaluate(() => seekCompanionVisit(12));
        checkBeats((await playThrough()).midi, [...bar,...bar], 250, '6/8 Follow count and rest');

        // Wait uses an independent quarter-note clock, even during rapid input.
        await choose('wait');
        await page.evaluate(() => { log.midi.length = 0; });
        await el('btn-play').click();
        await page.waitForFunction(() => log.midi.length >= 7);
        const correct = await page.evaluate(async () => {
            for (let i = 0; i < 8; i++) {
                triggerVirtualKey(60,true,'ui');
                triggerVirtualKey(60,false,'ui');
                await new Promise(resolve => setTimeout(resolve,100));
            }
            return AppState.score.correct;
        });
        assert.equal(correct,8);
        await page.waitForFunction(() => log.midi.length >= 10);
        await el('btn-play').click();
        checkBeats(await page.evaluate(() => log.midi), [...bar,...bar.slice(0,4)], 500, '6/8 Wait and rapid input');

        // The 6/8 score ends with a quarter rest. The next pass must start
        // two eighths after that rest starts, even though OSMD clears the
        // previous voice entries when its iterator reaches the end.
        await choose('realtime');
        await el('btn-tempo').click();
        await el('check-play-countin').uncheck();
        await el('btn-looper').click();
        await el('check-looper').check();
        await el('check-loop-countin').uncheck();
        await el('val-loop-min').fill('2');
        await el('val-loop-min').press('Tab');
        await el('btn-reset').click();
        await page.evaluate(() => { log.midi.length = 0; });
        await el('btn-play').click();
        await page.waitForFunction(() => log.midi.length > 6);
        await el('btn-play').click();
        checkBeats(await page.evaluate(() => log.midi.slice(0,7)), [...bar,75], 250, '6/8 final rest and loop restart');
        assert.deepEqual(errors,[]);
        console.log('Steady local, MIDI and visual metronome through count-in, subdivisions, syncopation, holds and rests.');
    } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
