// Run against the complete app in Chrome. These studies give every step a
// quarter note. Pitches and tempos are independent of the trainer's targets.
// Optional argument: realtime (default), wait or follow.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const mode = process.argv[2] || 'realtime';
assert(['realtime','wait','follow'].includes(mode));
const note = step => '<note><pitch><step>' + step + '</step><octave>4</octave></pitch>' +
    '<duration>1</duration><type>quarter</type></note>';
const sound = bpm => '<sound tempo="' + bpm + '"/>';
const words = (text,playback = '') => '<direction><direction-type><words>' + text +
    '</words></direction-type>' + playback + '</direction>';
const mark = (unit,rate,playback = '') => '<direction><direction-type><metronome><beat-unit>' + unit +
    '</beat-unit><per-minute>' + rate + '</per-minute></metronome></direction-type>' + playback + '</direction>';

const studies = [
    {
        name:'unmarked-second-ending', beats:1, pitches:'CDEDFGA',
        bars:[
            mark('quarter',132) + note('C'),
            '<barline location="left"><repeat direction="forward"/></barline>' + note('D'),
            '<barline location="left"><ending number="1" type="start"/></barline>' +
                words('Adagio',sound(82)) + note('E') +
                '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>',
            '<barline location="left"><ending number="2" type="start"/></barline>' + note('F') +
                '<barline location="right"><ending number="2" type="discontinue"/></barline>',
            note('G'),
            sound(148) + note('A')
        ],
        // The 82 BPM first ending only applies on pass one. Both the second
        // ending and the following bar retain 132 until the new sound mark.
        measures:[1,2,3,2,4,5,6], bpm:[132,132,82,132,132,132,148]
    },
    {
        name:'ds-al-coda', beats:1, pitches:'CDEFGDEAB',
        bars:[
            mark('quarter',132) + note('C'),
            '<direction><direction-type><segno/></direction-type><sound segno="s"/></direction>' + note('D'),
            sound(108) + note('E') + words('To Coda','<sound tocoda="c"/>'),
            mark('quarter',164) + note('F'),
            note('G') + words('D.S. al Coda','<sound dalsegno="s"/>'),
            '<direction><direction-type><coda/></direction-type><sound coda="c"/></direction>' + note('A'),
            note('B')
        ],
        // The segno restores 132. The second trip through bar 3 goes to the
        // coda at 108 without playing the 164 BPM instruction in bar 4.
        measures:[1,2,3,4,5,2,3,6,7], bpm:[132,132,108,164,164,132,108,108,108]
    },
    {
        name:'words-and-marks', beats:2, pitches:'CDEFGABC',
        bars:[
            words('Largo') + note('C') + mark('quarter',140) + note('D'),
            words('Adagio') + note('E') + note('F'),
            words('Allegro',sound(156)) + note('G') + words('Andante') + note('A'),
            mark('eighth',161) + note('B') + words('Presto') + note('C')
        ],
        // The default lasts to the first numeric mark. Respect the explicit
        // sound on Allegro and convert eighth = 161 to quarter = 80.5.
        measures:[1,1,2,2,3,3,4,4], bpm:[120,140,140,140,156,156,80.5,80.5]
    },
    {
        name:'coincident-and-offset-marks', beats:2, pitches:'CDEFGABCDEFGAB',
        bars:[
            sound(104) + note('C') + note('D'),
            mark('quarter',132) + words('Adagio') + note('E') + note('F'),
            words('Largo') + mark('quarter',155) + note('G') + note('A'),
            mark('quarter',101).replace('</beat-unit>','</beat-unit><beat-unit-dot/>') + note('B') + note('C'),
            mark('quarter',120,sound(154)) + note('D') + note('E'),
            mark('quarter',160,'<offset sound="yes">1</offset>' + sound(176)) + note('F') + note('G'),
            mark('quarter',112,'<offset>1</offset>' + sound(142)) + note('A') + note('B')
        ],
        // Numeric marks win in either order. A dotted quarter lasts 1.5
        // quarters. The explicit sound wins, and only a sound offset delays it.
        measures:[1,1,2,2,3,3,4,4,5,5,6,6,7,7],
        bpm:[104,104,132,132,155,155,151.5,151.5,154,154,154,176,142,142]
    },
    {
        name:'metric-modulation', beats:2, pitches:'CDEFGABC',
        bars:[
            sound(63) + note('C') + words('Allegro') + note('D'),
            '<direction><direction-type><metronome><beat-unit>quarter</beat-unit>' +
                '<beat-unit>half</beat-unit></metronome></direction-type></direction>' + note('E') + note('F'),
            note('G') + note('A') + mark('quarter',136,'<offset sound="yes">-1</offset>' + sound(136)),
            mark('quarter',93.5) + note('B') + note('C')
        ],
        // One old quarter now takes one half, doubling 63 to 126 even after
        // Allegro. The negative playback offset puts 136 on the preceding A.
        measures:[1,1,2,2,3,3,4,4], bpm:[63,63,126,126,126,136,93.5,93.5]
    },
    {
        name:'pass-specific-sound', beats:1, pitches:'CDEDEF',
        bars:[
            sound(142) + note('C'),
            '<barline location="left"><repeat direction="forward"/></barline>' +
                words('Allegro','<sound tempo="165" time-only="1, 3"/>') + note('D'),
            '<sound tempo="153" time-only="2"/>' + note('E') +
                '<barline location="right"><repeat direction="backward"/></barline>',
            note('F')
        ],
        measures:[1,2,3,2,3,4], bpm:[142,165,165,142,153,153]
    }
];

function score({beats,bars}) {
    const attrs = '<attributes><divisions>1</divisions><time><beats>' + beats +
        '</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
    return '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P">' +
        '<part-name>Piano</part-name></score-part></part-list><part id="P">' +
        bars.map((bar,i) => '<measure number="' + (i+1) + '">' + (i ? '' : attrs) + bar + '</measure>').join('') +
        '</part></score-partwise>';
}

function observe() {
    const loop = playbackLoop;
    playbackLoop = (...args) => {
        const it = osmd.cursor.Iterator;
        if (it.EndReached || !AppState.isPlaying) return loop(...args);
        const row = {measure:it.CurrentMeasureIndex + 1, source:it.CurrentBpm, resolved:currentStepBpm()};
        const result = loop(...args);
        const ctx = AppState.currentExpectedContext;
        const pitch = playerNotes[trace.length];
        trace.push({...row,bpm:AppState.baseBpm,ms:ctx.inputEnd - ctx.inputStart});
        setTimeout(() => {
            for (const status of [0x91,0x81]) {
                keys.onmidimessage({data:Uint8Array.of(status,pitch,92),timeStamp:performance.now()});
            }
        },32);
        return result;
    };
}

async function run(page, study) {
    const name = study.name + '.musicxml';
    await page.locator('#file-input').setInputFiles({name,mimeType:'application/xml',buffer:Buffer.from(score(study))});
    await page.waitForFunction(n => AppState.currentScoreFileName === n && !activeScoreLoads,name);
    const midi = {C:60,D:62,E:64,F:65,G:67,A:69,B:71};
    assert.equal(study.pitches.length,study.bpm.length);
    await page.evaluate(notes => {
        window.playerNotes = notes;
        window.trace = [];
    },Array.from(study.pitches,letter => midi[letter]));
    await page.locator('#btn-play').click();
    await page.waitForFunction(() => trace.length && !AppState.isPlaying && osmd.cursor.Iterator.EndReached,
        null,{timeout:20000});
    const result = await page.evaluate(() => {
        // Seek in reverse visit order to expose any stale rate from a future
        // mark, including on the second ending and across the backward repeat.
        const seeks = [];
        for (let i = trace.length - 1; i >= 0; i--) {
            seekCompanionVisit(i);
            seeks[i] = [osmd.cursor.Iterator.CurrentMeasureIndex + 1,currentStepBpm(),AppState.baseBpm];
        }
        return {trace,seeks,score:AppState.score,mode:AppState.mode};
    });
    console.log(result.mode,study.name,JSON.stringify({score:result.score,iterator:result.trace.map(r => r.source),
        played:result.trace.map(r => r.bpm),seek:result.seeks.map(s => s[2]),expected:study.bpm}));
    assert.equal(result.mode,mode);
    assert.deepEqual(result.score,{correct:study.pitches.length,wrong:0});
    return result;
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror',error => errors.push(error.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(practiceMode => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_trainerMode',practiceMode);
            localStorage.setItem('pt_pianoQuality','standard');
            localStorage.setItem('pt_playCountInEnabled','false');
            localStorage.setItem('pt_savedMidiIn','keys');
            window.keys = {id:'keys',type:'input',name:'Test piano',state:'connected'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
                inputs:new Map([['keys',keys]]),outputs:new Map()
            })});
        },mode);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.evaluate(observe);
        const results = [];
        for (const study of studies) results.push(await run(page,study));
        assert.deepEqual(errors,[]);
        for (const [i,{trace,seeks}] of results.entries()) {
            const {name,measures,bpm} = studies[i];
            assert.deepEqual(trace.map(row => row.measure),measures,name + ' traversal');
            assert.deepEqual(trace.map(row => row.resolved),bpm,name + ' tempo lookup');
            assert.deepEqual(trace.map(row => row.bpm),bpm,name + ' playback');
            assert.deepEqual(seeks,bpm.map((rate,j) => [measures[j],rate,rate]),name + ' seek');
            if (mode !== 'realtime') continue;
            for (const [j,row] of trace.entries()) {
                assert(Math.abs(row.ms - 60000 / bpm[j]) < .01,name + ' grading window at step ' + j);
            }
        }
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
