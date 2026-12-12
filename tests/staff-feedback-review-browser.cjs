const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/grand-staff-repeat.musicxml'), 'utf8');

function codaScore() {
    const direction = (symbol, sound) => '<direction><direction-type>' + symbol +
        '</direction-type><sound ' + sound + '/></direction>';
    const note = '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>';
    const attributes = '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>' +
        '<clef><sign>G</sign><line>2</line></clef></attributes>';
    const bars = [attributes + note, direction('<segno/>','segno="s"') + note,
        note + direction('<words>To Coda</words>','tocoda="c"'), note,
        note + direction('<words>D.S. al Coda</words>','dalsegno="s"'), direction('<coda/>','coda="c"') + note];
    return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' +
        '<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
        bars.map((bar,i) => '<measure number="' + (i+1) + '">' + bar + '</measure>').join('') + '</part></score-partwise>';
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
            window.cursorPaints = 0;
            const encode = HTMLCanvasElement.prototype.toDataURL;
            HTMLCanvasElement.prototype.toDataURL = function(...args) {
                if (this.height === 1) window.cursorPaints++;
                return encode.apply(this, args);
            };
        });
        const button = id => page.locator('#' + id);
        const play = () => button('btn-play').click();
        const key = (midi, down) => page.evaluate(([m,d]) => triggerVirtualKey(m,d,'ui'), [midi,down]);
        const colors = () => page.locator('#pt-feedback-group circle').evaluateAll(circles =>
            circles.map(c => c.getAttribute('fill').includes('46, 204') ? 'green' : 'red').sort());
        const ready = midi => page.waitForFunction(m => AppState.isAudioBusy && AppState.expectedNotes.some(n => n.midi === m), midi);
        const score = () => page.evaluate(() => ({...AppState.score}));

        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => typeof triggerVirtualKey === 'function');
        await button('file-input').setInputFiles({name:'review.musicxml', mimeType:'application/xml', buffer:Buffer.from(fixture)});
        await page.waitForFunction(() => AppState.currentScoreFileName === 'review.musicxml');
        await button('btn-practice').click();
        await button('mode-wait').check();
        await play();
        await ready(60);
        const firstCursor = await page.evaluate(() => ({
            paints:cursorPaints, x:getCursorSvgX(), image:osmd.cursor.cursorElement.src
        }));
        await key(60,true); await key(60,false);
        await key(71,true); await key(71,false);
        assert.deepEqual(await colors(), ['green','red']);
        await page.evaluate(() => { window.firstWrongCircle = document.querySelector('#pt-feedback-group circle:last-child'); });
        assert(await page.evaluate(() => {
            const anchor = AppState.expectedNotes.find(n => n.midi === 60).anchor;
            const circle = document.querySelector('#pt-feedback-group circle');
            return Math.abs(circle.cx.baseVal.value - anchor.x) < .01 && Math.abs(circle.cy.baseVal.value - anchor.y) < .01;
        }), 'The correct marker stays on its original notehead');
        await key(48,true); await key(48,false);
        await ready(62);
        assert(await page.evaluate(first => cursorPaints === first.paints && getCursorSvgX() !== first.x &&
            osmd.cursor.cursorElement.src === first.image, firstCursor), 'The native cursor moves with the same bitmap');
        assert.deepEqual(await colors(), ['red']);
        assert(await page.evaluate(() => firstWrongCircle.isConnected), 'Keep the existing red SVG node across the barline');
        await key(73,true);
        assert.deepEqual(await colors(), ['red','red']);
        await play();
        await key(73,false);
        assert.deepEqual(await colors(), ['red','red']);
        assert.deepEqual(await score(), {correct:2, wrong:2});

        // Both fallback markers must survive a paused reflow, including phone width.
        await page.setViewportSize({width:390,height:844});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await page.evaluate(() => applyZoom(125));
        assert.deepEqual(await colors(), ['red','red']);
        assert(await page.evaluate(() => {
            const marks = [...document.querySelectorAll('#pt-feedback-group circle')];
            return marks.every((circle,i) => {
                const marker = AppState.releasedIncorrectFeedback[i];
                const top = osmd.GraphicSheet.MeasureList[i][0].PositionAndShape.AbsolutePosition.y * GeometryEngine.unitsToPx;
                // B4 and C#5 lie four and three diatonic steps below the treble top line.
                return marker.measureIndex === i && Math.abs(circle.cy.baseVal.value - top - (i ? 15 : 20)) < .01;
            });
        }), 'Paused wrong pitches keep their staff lines after reflow');
        await page.setViewportSize({width:1280,height:820});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await page.evaluate(() => document.querySelector('#check-feedback').click());
        assert.deepEqual(await colors(), []);
        await page.evaluate(() => document.querySelector('#check-feedback').click());
        assert.deepEqual(await colors(), ['red','red']);

        await play();
        // On the backward repeat, the just-played bar 2 remains visible during
        // the return to bar 1. Bar 1's error from the first pass has expired.
        for (const [chord,reds] of [[[60,48],1],[[62],0],[[64,52],0],[[65,53],0]]) {
            await ready(chord[0]);
            assert.deepEqual(await colors(), Array(reds).fill('red'));
            for (const midi of chord) { await key(midi,true); await key(midi,false); }
        }
        await page.waitForFunction(() => !AppState.isPlaying);
        assert.deepEqual(await colors(), ['red','red']);
        assert.deepEqual(await score(), {correct:9, wrong:2});
        await button('btn-reset').click();
        assert.deepEqual(await colors(), []);
        assert.deepEqual(await score(), {correct:0, wrong:0});

        // A silent Realtime pass reviews every missed target, including the final chord.
        await button('btn-practice').click();
        await button('mode-realtime').check();
        await play();
        await page.waitForFunction(() => AppState.isPlaying && AppState.score.wrong > 0);
        assert.deepEqual(await colors(), ['red','red']);
        await page.waitForFunction(() => !AppState.isPlaying);
        assert.deepEqual(await score(), {correct:0, wrong:10});
        assert.deepEqual(await colors(), Array(10).fill('red'));
        await page.evaluate(() => applyZoom(100));
        assert(await page.evaluate(() => {
            const circles = [...document.querySelectorAll('#pt-feedback-group circle')];
            return circles.length === 10 && circles.every((circle,i) => {
                const marker = AppState.releasedIncorrectFeedback[i];
                const anchor = GeometryEngine.getNoteAnchor(marker.sourceNote, marker.measureIndex, marker.staffIndex);
                return Math.abs(circle.cx.baseVal.value - anchor.x) < .01 && Math.abs(circle.cy.baseVal.value - anchor.y) < .01;
            });
        }), 'Missed notes use refreshed original-note anchors after completion');
        await button('file-input').setInputFiles({name:'coda.musicxml', mimeType:'application/xml', buffer:Buffer.from(codaScore())});
        await page.waitForFunction(() => AppState.currentScoreFileName === 'coda.musicxml');
        const visits = [1,2,3,4,5,2,3,6];
        const nativeVisits = await page.evaluate(() => {
            const iterator = osmd.Sheet.MusicPartManager.getIterator(), order = [];
            while (!iterator.EndReached && order.length < 16) {
                order.push(iterator.CurrentMeasureIndex + 1);
                iterator.moveToNext();
            }
            return order;
        });
        assert.deepEqual(nativeVisits, visits);
        for (const mode of ['wait','follow']) {
            await button('btn-reset').click();
            await button('btn-practice').click();
            await button('mode-' + mode).check();
            await play();
            for (const [index,bar] of visits.entries()) {
                await page.waitForFunction(n => AppState.isAudioBusy && AppState.currentExpectedContext?.measureIndex === n-1, bar);
                assert.deepEqual(await colors(), index ? ['red'] : []);
                await key(83,true); await key(83,false);
                assert.deepEqual(await colors(), index ? ['red','red'] : ['red']);
                await key(60,true); await key(60,false);
            }
            await page.waitForFunction(() => !AppState.isPlaying);
            assert.deepEqual(await score(), {correct:8, wrong:8});
            assert.deepEqual(await colors(), Array(8).fill('red'));
        }
        // A written one-bar repeat revisits the same printed measure. When
        // bar 2 opens, the error from the first visit must have expired.
        const backward = '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>';
        assert(fixture.includes(backward));
        const repeatOne = fixture.replace(backward,'').replace('</measure>',backward + '</measure>');
        await button('file-input').setInputFiles({name:'repeat-one.musicxml',mimeType:'application/xml',buffer:Buffer.from(repeatOne)});
        await page.waitForFunction(() => AppState.currentScoreFileName === 'repeat-one.musicxml');
        await button('btn-practice').click();
        await button('mode-wait').check();
        await play();
        await ready(60);
        await key(83,true); await key(83,false);
        for (let pass = 0; pass < 2; pass++) {
            await ready(60);
            assert.deepEqual(await colors(), ['red']);
            for (const midi of [60,48]) {await key(midi,true); await key(midi,false);}
        }
        await ready(62);
        assert.deepEqual(await colors(), []);
        await play();
        assert.deepEqual(await colors(), ['red']);
        await play();
        await ready(64);
        assert.deepEqual(await colors(), []);
        assert.deepEqual(errors, []);
        console.log('Staff feedback passed for partial chords, released/held errors, repeats, D.S. al Coda, pause, resize, zoom, resume, reset and end-of-score misses.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
