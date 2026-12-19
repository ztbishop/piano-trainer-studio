// Local Chrome and simulated MIDI. Optional argument: alphaTab's guitarpro8/timer.gp.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const visits = [1,2,3,4,2,3,5,2,3,5,6,1,2,3];

function makeScore(times = 3) {
    const note = step => '<note><pitch><step>' + step + '</step><octave>4</octave></pitch>' +
        '<duration>1</duration><voice>1</voice><type>quarter</type></note>';
    const ending = (numbers, step, close = '') =>
        '<barline location="left"><ending number="' + numbers + '" type="start"/></barline>' + note(step) +
        '<barline location="right"><ending number="' + numbers + '" type="discontinue"/>' + close + '</barline>';
    const bars = [
        '<attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time>' +
            '<clef><sign>G</sign><line>2</line></clef></attributes><sound tempo="180"/>' + note('C'),
        '<barline location="left"><repeat direction="forward"/></barline>' + note('D'),
        note('E') + '<direction><direction-type><words>Fine</words></direction-type><sound fine="yes"/></direction>',
        ending('1', 'F'),
        ending('2, 3', 'G', '<repeat direction="backward" times="' + times + '"/>'),
        note('A') + '<direction><direction-type><words>D.C. al Fine</words></direction-type><sound dacapo="yes"/></direction>',
        note('B')
    ];
    return '<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name>' +
        '</score-part></part-list><part id="P1">' +
        bars.map((bar,index) => '<measure number="' + (index + 1) + '">' + bar + '</measure>').join('') +
        '</part></score-partwise>';
}

function setup() {
    localStorage.setItem('pt_firstRunIntroSeen','true');
    localStorage.setItem('pt_playCountInEnabled','false');
    localStorage.setItem('pt_savedMidiIn','keys');
    const keys = {id:'keys', name:'Test piano', type:'input', state:'connected'};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map([['keys',keys]]), outputs:new Map()
    })});
    window.playNote = pitch => {
        for (const status of [0x91,0x81]) keys.onmidimessage({
            data:Uint8Array.of(status,pitch,90), timeStamp:performance.now()
        });
    };
}

function engraving() {
    return Array.from(GeometryEngine.getSvg().querySelectorAll('path,text'), node =>
        [node.getAttribute('d'),node.textContent]);
}

function route() {
    const it = osmd.Sheet.MusicPartManager.getIterator();
    const bars = [];
    for (let n=0; !it.EndReached && n<200; n++,it.moveToNext()) {
        const bar = it.CurrentMeasureIndex + 1;
        if (bars.at(-1) !== bar) bars.push(bar);
    }
    return bars;
}

async function play(page, mode) {
    await page.locator('#btn-reset').click();
    await page.locator('#mode-'+mode).evaluate(el=>el.click());
    await page.evaluate(() => { window.seen = []; window.previous = null; });
    await page.locator('#btn-play').click();
    await page.waitForFunction(() => {
        const ctx = AppState.currentExpectedContext;
        if (AppState.isPlaying && ctx && ctx !== previous && AppState.expectedNotes.length) {
            window.previous = ctx;
            seen.push(ctx.measureIndex+1);
            playNote([60,62,64,65,67,69,71][ctx.measureIndex]);
        }
        return seen.length && !AppState.isPlaying;
    }, null, {timeout:15000});
    const result = await page.evaluate(() => ({seen,score:AppState.score,finished:osmd.cursor.Iterator.EndReached}));
    assert.deepEqual(result,{seen:visits,score:{correct:visits.length,wrong:0},finished:true},mode);
    assert(await page.evaluate(() => {
        const it = osmd.cursor.Iterator;
        const x = osmd.cursor.cursorElement.style.left;
        reflowNotation();
        return it === osmd.cursor.Iterator && it.EndReached && osmd.cursor.cursorElement.style.left === x;
    }),mode + ' keeps the Fine stop after reflow');
    console.log(mode,result.score);
}

(async () => {
    const browser = await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
    try {
        const page = await browser.newPage({serviceWorkers:'block'});
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
        await page.addInitScript(setup);
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);

        // Different explicit count, identical printed barlines. Leave the unmarked fourth pass alone.
        const load = xml => page.evaluate(xml=>loadScoreIntoApp(xml,{fileName:'voltas.musicxml'}),xml);
        await load(makeScore(4));
        assert.deepEqual(await page.evaluate(()=>osmd.Sheet.Repetitions[0].BackwardJumpInstructions.map(j=>j.measureIndex)),[4]);
        const control = await page.evaluate(engraving);
        assert(control.length);
        await load(makeScore());
        assert(await page.evaluate(xml=>AppState.currentScoreData===xml && AppState.currentScoreOriginalData===xml,makeScore()));
        for (let i=0; i<2; i++) {
            if (i) await page.evaluate(()=>renderScoreAndRefreshGeometry());
            assert.deepEqual(await page.evaluate(engraving),control);
            assert.deepEqual(await page.evaluate(route),visits);
        }
        for (const mode of ['wait','follow','realtime']) await play(page,mode);
        if (process.argv[2]) {
            await page.locator('#file-input').setInputFiles(process.argv[2]);
            await page.waitForFunction(()=>!activeScoreLoads && AppState.currentScoreFileName==='timer.musicxml');
            const timer = [1,2,3,4,5,2,3,4,6,2,3,4,6,7,8,1,2,3,4];
            assert.deepEqual(await page.evaluate(route),timer);
            await page.evaluate(()=>reflowNotation());
            assert.deepEqual(await page.evaluate(route),timer);
            console.log('timer.gp',timer.length,'visits');
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
