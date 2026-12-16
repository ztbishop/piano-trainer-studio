// Exercise live MIDI feedback and paused Realtime review in disposable profiles.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const study = path.join(__dirname, '../docs/diagnostics/fixtures/accidentals-and-dots.musicxml');

async function open(browser, mode, errors) {
    const page = await browser.newPage({viewport:{width:1100, height:900}});
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.addInitScript(mode => {
        localStorage.setItem('pt_firstRunIntroSeen', 'true');
        localStorage.setItem('pt_trainerMode', mode);
        localStorage.setItem('pt_pianoQuality', 'standard');
        localStorage.setItem('pt_playCountInEnabled', 'false');
        localStorage.setItem('pt_savedMidiIn', 'keys');
        const input = {id:'keys', name:'Test piano', state:'connected', type:'input'};
        Object.defineProperty(navigator, 'requestMIDIAccess', {value:async () => ({
            inputs:new Map([['keys',input]]), outputs:new Map()
        })});
        window.playKey = midi => {
            for (const status of [144,128]) {
                input.onmidimessage({data:Uint8Array.of(status,midi,90), timeStamp:performance.now()});
            }
        };
        // Compare ink in the viewport independently of the SVG-space resolver.
        window.centerOf = node => {
            const box = node.getBoundingClientRect();
            if (!box.width || !box.height) throw Error('Missing ink');
            return {x:box.left + box.width/2, y:box.top + box.height/2};
        };
    }, mode);
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    return page;
}

async function startDoubleSharp(page) {
    await page.locator('#file-input').setInputFiles(study);
    await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
    await page.evaluate(() => {
        seekCompanionVisit(7); // m2, beat 3, C double sharp.
        const it = osmd.cursor.Iterator;
        window.sharp = it.CurrentVoiceEntries[0].Notes[0];
        if (it.CurrentMeasureIndex !== 1 || sharp.halfTone + 12 !== 74) throw Error('Unexpected double-sharp event');
    });
    await page.locator('#btn-play').click();
}

function observeSharp({green, broken = false}) {
    const g = getGraphicalNote(sharp, 1, 0);
    const head = centerOf(g.getNoteheadSVGs()[g.vfnoteIndex]);
    if (broken) {
        GeometryEngine.invalidate();
        g.getNoteheadSVGs = () => [];
        refreshExpectedNoteAnchors();
    }
    const primary = GeometryEngine.getNoteAnchor(sharp, 1, 0);
    if (green) {
        const target = findExpectedMatchForMidi(74);
        if (target.anchor !== primary) throw Error('Unexpected matching anchor');
        const lookup = GeometryEngine.getIndexedNoteheadAnchor;
        let reads = 0;
        GeometryEngine.getIndexedNoteheadAnchor = function(...args) { reads++; return lookup.apply(this,args); };
        try { playKey(74); }
        finally { GeometryEngine.getIndexedNoteheadAnchor = lookup; }
        if (reads) throw Error('Marker geometry read during MIDI input');
        if (target.anchor !== primary || !target.hit) throw Error('Changed or uncredited target');
    }
    const history = green ? AppState.correctFeedbackHistory : AppState.releasedIncorrectFeedback;
    const marks = [...document.querySelectorAll('#pt-feedback-group circle')];
    if (history.length !== marks.length || history[0]?.sourceNote !== sharp) throw Error('Lost source or extra mark');
    const circle = marks[0], marker = centerOf(circle);
    return {green:circle.getAttribute('fill').startsWith('rgba(46,'), score:{...AppState.score},
        count:marks.length, inkDistance:Math.hypot(marker.x-head.x, marker.y-head.y),
        legacyDistance:Math.hypot(circle.cx.baseVal.value-primary.x, circle.cy.baseVal.value-primary.y)};
}

async function greenTrial(browser, errors, broken) {
    const page = await open(browser, 'wait', errors);
    await startDoubleSharp(page);
    await page.waitForFunction(() => AppState.isPlaying && findExpectedMatchForMidi(74));
    const data = await page.evaluate(observeSharp, {green:true, broken});
    assert.deepEqual(data.score, {correct:1, wrong:0});
    assert(data.green && data.count === 1);
    assert(broken ? data.legacyDistance < .01 && data.inkDistance > 10 :
        data.legacyDistance > 10 && data.inkDistance < .01, JSON.stringify(data));
    console.log(broken ? 'Missing mapping' : 'Indexed hit', data);
    await page.close();
}

async function redTrial(browser, errors) {
    const page = await open(browser, 'realtime', errors);
    await startDoubleSharp(page);
    await page.waitForFunction(() => {
        if (!AppState.releasedIncorrectFeedback.length) return false;
        pausePlaybackFromToolbar();
        return true;
    });
    const initial = await page.evaluate(observeSharp, {green:false});
    assert(!initial.green && initial.legacyDistance > 10 && initial.inkDistance < .01, JSON.stringify(initial));
    assert.deepEqual(initial.score, {correct:0, wrong:initial.count});
    for (const [width,zoom] of [[740,75],[1100,125],[1100,100]]) {
        await page.setViewportSize({width,height:900});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await page.evaluate(z => applyZoom(z,{save:false}), zoom);
        const data = await page.evaluate(observeSharp, {green:false});
        assert(!data.green && data.inkDistance < .01 && data.count === initial.count, JSON.stringify(data));
        assert.deepEqual(data.score, initial.score);
    }
    console.log('Paused miss and three reflows', initial);
    await page.close();
}

async function competingA4(browser, errors) {
    const page = await open(browser, 'wait', errors);
    const parts = ['P1','P2'];
    const xml = '<?xml version="1.0"?><score-partwise version="4.0"><part-list>' +
        parts.map(id => '<score-part id="' + id + '"><part-name>' + id + '</part-name></score-part>').join('') +
        '</part-list>' + parts.map(id => '<part id="' + id + '"><measure number="1"><attributes>' +
            '<divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time>' +
            '<clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>A</step>' +
            '<octave>4</octave></pitch><duration>1</duration><type>quarter</type></note></measure></part>').join('') +
        '</score-partwise>';
    await page.evaluate(xml => loadScoreIntoApp(xml,{fileName:'two-parts.musicxml',notifyOnError:false}), xml);
    await page.locator('#btn-play').click();
    await page.waitForFunction(() => AppState.isPlaying && AppState.expectedNotes.length === 2);
    const result = await page.evaluate(() => {
        const winner = findExpectedMatchForMidi(69);
        const head = target => {
            const g = getGraphicalNote(target.sourceNotes[0],0,target.staffId-1);
            return g.getNoteheadSVGs()[g.vfnoteIndex];
        };
        // Force a disagreement. getBBox() keeps the primary X local, but the
        // individual head's screen transform must move only the marker.
        const x = winner.anchor.x;
        head(winner).setAttribute('transform','translate(30,0)');
        GeometryEngine.invalidate();
        refreshExpectedNoteAnchors();
        const other = AppState.expectedNotes.find(n => n !== winner);
        const cursor = centerOf(osmd.cursor.cursorElement).x;
        const a = centerOf(head(winner)), b = centerOf(head(other));
        if (Math.abs(a.x-cursor) <= Math.abs(b.x-cursor)) throw Error('No competing screen X');
        playKey(69);
        const marker = centerOf(document.querySelector('#pt-feedback-group circle'));
        return {stable:winner.anchor.x === x && winner.hit && !other.hit && findExpectedMatchForMidi(69) === other,
            score:{...AppState.score}, inkDistance:Math.hypot(marker.x-a.x, marker.y-a.y)};
    });
    assert(result.stable && result.inkDistance < .01, JSON.stringify(result));
    assert.deepEqual(result.score, {correct:1,wrong:0});
    console.log('Competing A4 with displaced ink', result);
    await page.close();
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const errors = [];
        await greenTrial(browser,errors,false);
        await greenTrial(browser,errors,true);
        await redTrial(browser,errors);
        await competingA4(browser,errors);
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error); process.exitCode=1;});
