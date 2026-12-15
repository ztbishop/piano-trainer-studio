// Run against the local server with Playwright and Chrome, in a disposable profile.
// Arguments: mode, measures, BPM, feedback (on/off), pacing (fixed/cued), mistakes (one/none/each), view.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const [mode = 'realtime', bars = '12', speed = '120', feedback = 'on',
    pacing = mode === 'follow' ? 'cued' : 'fixed', mistakes = 'one', view = 'notation'] = process.argv.slice(2);
const measures = Number(bars), bpm = Number(speed), interval = 15000 / bpm;
assert(['realtime','wait','follow'].includes(mode) && ['fixed','cued'].includes(pacing));
assert(['on','off'].includes(feedback) && ['one','none','each'].includes(mistakes));
assert(['notation','pdf','split'].includes(view));
assert(Number.isInteger(measures) && measures > 0 && Number.isFinite(bpm) && bpm > 0);
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const chords = [[60,64,48],[62,65,50],[64,67,52],[65,69,53]];
const pitches = ['C','','D','','E','F','','G','','A'];
function note(midi, staff, chord = false) {
    return '<note>' + (chord ? '<chord/>' : '') + '<pitch><step>' + pitches[midi % 12]
        + '</step><octave>' + (Math.floor(midi / 12) - 1) + '</octave></pitch><duration>1</duration><voice>'
        + staff + '</voice><type>16th</type><staff>' + staff + '</staff></note>';
}
function makeScore() {
    const attributes = '<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>';
    const bar = Array.from({length:16}, (_, i) => chords[i % chords.length]);
    return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
        + Array.from({length:measures}, (_, i) => '<measure number="' + (i + 1) + '">'
            + (i ? '' : attributes + '<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + bpm
                + '</per-minute></metronome></direction-type><sound tempo="' + bpm + '"/></direction>')
            + bar.map(([a,b]) => note(a,1) + note(b,1,true)).join('') + '<backup><duration>16</duration></backup>'
            + bar.map(([, ,c]) => note(c,2)).join('') + '</measure>').join('') + '</part></score-partwise>';
}

// The worker keeps its own clock even if grading or painting blocks the page.
function playerClock() {
    const now = () => performance.timeOrigin + performance.now();
    self.onmessage = ({data:{start, index, count, interval, fixed}}) => {
        function send(i) {
            const due = start + (i - index) * interval;
            setTimeout(() => {
                postMessage({i, due, sent:now(), on:true});
                setTimeout(() => postMessage({i, due:due + interval * .35, on:false}),
                    Math.max(0, due + interval * .35 - now()));
                if (fixed && i + 1 < count) send(i + 1);
            }, Math.max(0, due - now()));
        }
        send(index);
    };
    postMessage('ready');
}

// Use the real two-page reader and a synthetic grid of printed boxes for the generated chords.
async function attachBenchmarkPdf(page) {
    const path = require('node:path').join(__dirname, 'fixtures', 'grand-staff-repeat.pdf');
    const bytes = require('node:fs').readFileSync(path).toString('base64');
    await page.evaluate(async ({bytes, measures}) => {
        const lib = await import('/assets/vendor/pdfjs/build/pdf.min.mjs');
        lib.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/build/pdf.worker.min.mjs';
        const task = lib.getDocument({data:Uint8Array.from(atob(bytes), ch => ch.charCodeAt(0))});
        const doc = await task.promise;
        const perPage = Math.ceil(measures / doc.numPages), rows = Math.ceil(perPage / 4);
        const boxes = {};
        for (let i = 0; i < measures; i++) {
            const cell = i % perPage;
            boxes[i+1] = {page:1 + Math.floor(i/perPage), x:.06 + .22*(cell%4),
                y:.10 + .80*Math.floor(cell/4)/rows, w:.22, h:.65/rows};
        }
        const key = 'pt_companionPDF_v1_' + HandAssignment.scoreIdentity() + '_' + doc.fingerprints[0];
        localStorage.setItem(key, JSON.stringify({boxes}));
        await task.destroy();
    }, {bytes, measures});
    await page.locator('#pdf-file').setInputFiles(path);
    await page.waitForFunction(n => document.querySelectorAll('#pdf-pages [data-measure]').length === n, measures);
    if (view === 'split') {
        await page.locator('#pdf-toggle').click();
        await page.locator('[data-view="split"]').click();
    }
    assert(await page.locator('#pdf-view').isVisible());
    assert.equal(await page.locator('#pdf-divider').isVisible(), view === 'split');
    await page.waitForFunction(() => !!document.querySelector('#pdf-pages canvas'));
}

async function instrument({count, interval, chords, mode, pacing, mistakes, view, workerCode}) {
    const now = () => performance.timeOrigin + performance.now();
    const url = URL.createObjectURL(new Blob([workerCode], {type:'text/javascript'}));
    const worker = new Worker(url);
    await new Promise(resolve => { worker.onmessage = resolve; });
    URL.revokeObjectURL(url);
    const stats = window.measurement = { events:[], ready:[], frames:[], completedInput:false,
        followRebases:0, followRebaseMs:0 };
    if (view !== 'notation') {
        const wrongGroups = new Set();
        const wrongBeat = CompanionPDF.wrongBeat;
        CompanionPDF.wrongBeat = function(midi) {
            wrongGroups.add(AppState.currentExpectedContext?.enrolledTime);
            stats.distinctGroupsWithWrongInput = wrongGroups.size;
            return wrongBeat(midi);
        };
    }
    if (mode === 'realtime') {
        const misses = [];
        const close = processMissedNotes;
        processMissedNotes = function(...args) {
            const result = close(...args);
            const group = AppState.previousRealtimeGroup;
            if (group) {
                const context = AppState.currentExpectedContext;
                misses.push({i:Math.round(context.enrolledTime * 16), start:group.start,
                    end:context.inputEnd, closed:group.end, notes:group.notes});
            }
            return result;
        };
        // A queued attack can remove a miss later. Read the final hit flags.
        window.finalRealtimeMisses = () => misses.flatMap(({i,start,end,closed,notes}) => {
            const pitches = notes.filter(n => !n.hit).map(n => n.midi);
            if (!pitches.length) return [];
            const event = stats.events[i];
            const sent = event.sentMs;
            return [{group:i, measure:1 + Math.floor(i / 16), sixteenth:1 + i % 16, pitches,
                attack:sent < start ? 'early' : sent >= end ? 'late' : 'in window',
                sentFromStartMs:sent-start, sentFromDeadlineMs:sent-end, sentFromCloseMs:sent-closed,
                playerLateMs:event.playerLate, deliveryMs:event.delivery, targetAtDelivery:event.target}];
        });
    }
    const style = osmd.cursor.updateStyle;
    let slowestCursorStyleMs = 0;
    osmd.cursor.updateStyle = function(...args) {
        const start = performance.now();
        const result = style.apply(this, args);
        if (stats.ready.length && !stats.completedInput) {
            slowestCursorStyleMs = Math.max(slowestCursorStyleMs, performance.now() - start);
            stats.maxCursorStyleMs = slowestCursorStyleMs;
        }
        return result;
    };
    if (mode === 'follow') {
        const advance = checkWaitModeAdvance;
        checkWaitModeAdvance = function(...args) {
            const previousDeadline = AppState.anchorTime;
            const result = advance(...args);
            if (AppState.anchorTime > previousDeadline) {
                stats.followRebases++;
                stats.followRebaseMs += (AppState.anchorTime - previousDeadline) * 1000;
            }
            return result;
        };
    }
    let drawing = 0, lastFrame = null;
    const draw = renderFeedbackOverlay;
    renderFeedbackOverlay = function(...args) {
        const t = performance.now();
        const result = draw(...args);
        drawing += performance.now() - t;
        return result;
    };
    function frame(t) {
        if (stats.ready.length && !stats.completedInput && lastFrame !== null && AppState.isPlaying) {
            stats.frames.push(t - lastFrame);
        }
        lastFrame = t;
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
        new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
                if (!stats.ready.length || stats.completedInput ||
                    entry.startTime + performance.timeOrigin < stats.ready[0].t ||
                    entry.duration <= (stats.longestAnimationFrame?.duration ?? 0)) continue;
                const scripts = entry.scripts.slice().sort((a,b) => b.duration - a.duration);
                stats.longestAnimationFrame = { duration:entry.duration,
                    scripts:scripts.slice(0,3).map(s => ({fn:s.sourceFunctionName,invoker:s.invoker,duration:s.duration,
                        source:s.sourceURL.split('?')[0].split('/').at(-1),offset:s.sourceCharPosition,
                        layoutMs:s.forcedStyleAndLayoutDuration})) };
            }
        }).observe({type:'long-animation-frame'});
    }
    const loop = playbackLoop;
    playbackLoop = function(...args) {
        const it = osmd.cursor.Iterator;
        const i = it.EndReached ? -1 : Math.round(it.CurrentEnrolledTimestamp.RealValue * 16);
        const value = loop(...args);
        if (i < 0 || !AppState.isPlaying) return value;
        const ready = now();
        stats.ready.push({i, t:ready});
        if (i === 0 || pacing === 'cued') {
            worker.postMessage({start:ready + interval * .27, index:i, count, interval, fixed:pacing === 'fixed'});
        }
        return value;
    };
    worker.onmessage = ({data:{i, due, sent, on}}) => {
        const notes = chords[i % chords.length].slice(0, mode === 'follow' ? 2 : 3);
        if (mistakes === 'each' || (i === 5 && mistakes === 'one')) notes.unshift(83);
        if (on) {
            const arrival = now();
            const overlay = drawing;
            const target = AppState.currentExpectedContext?.enrolledTime;
            const initialCorrect = AppState.score.correct, initialWrong = AppState.score.wrong;
            for (const midi of notes) window.testInput.onmidimessage({
                data:Uint8Array.of(144,midi,90), timeStamp:sent - performance.timeOrigin
            });
            const done = now();
            if (view !== 'notation' && (i % 16 === 15 || i === 0) && AppState.isPlaying) {
                const strips = document.querySelectorAll('#pdf-pages .pdf-beat-mark').length;
                stats.peakPdfStrips = Math.max(stats.peakPdfStrips || 0, strips);
            }
            if (mistakes === 'each' && AppState.isPlaying) {
                const redCount = GeometryEngine.getFeedbackGroup().querySelectorAll('circle[fill^="rgba(231,"]').length;
                stats.maxLiveReds = Math.max(stats.maxLiveReds || 0, redCount);
            }
            const row = {i, target:target == null ? null : Math.round(target * 16),
                sentMs:sent - performance.timeOrigin, queue:arrival - due, playerLate:sent - due, delivery:arrival - sent,
                chord:done - arrival, overlay:drawing - overlay,
                correct:AppState.score.correct - initialCorrect, wrong:AppState.score.wrong - initialWrong};
            stats.events.push(row);
            requestAnimationFrame(() => { row.frame = now() - due; });
        } else {
            for (const midi of notes) window.testInput.onmidimessage({data:Uint8Array.of(128,midi,0)});
            if (i === count - 1) stats.completedInput = true;
        }
    };
}

function quantile(values, p) {
    if (!values.length) return null;
    const sorted = values.slice().sort((a,b) => a-b);
    return +sorted[Math.ceil(sorted.length * p) - 1].toFixed(1);
}
function metrics(rows) {
    return Object.fromEntries(['queue','chord','overlay','frame'].map(k =>
        [k, quantile(rows.map(row => row[k]).filter(Number.isFinite), .95)]));
}
async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
        page.on('dialog', async dialog => { console.error(dialog.message()); await dialog.dismiss(); });
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_savedMidiIn','bench');
            window.testInput = {id:'bench', name:'Simulated piano', state:'connected', type:'input'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
                inputs:new Map([['bench',window.testInput]]), outputs:new Map()
            })});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => typeof window.testInput?.onmidimessage === 'function');
        const xml = makeScore();
        await page.locator('#file-input').setInputFiles({name:'chords.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)});
        await page.waitForFunction(xml => AppState.currentScoreData === xml && osmd.cursor
            && !document.querySelector('#pdf-attach').disabled && typeof window.testInput.onmidimessage === 'function', xml);
        if (view !== 'notation') await attachBenchmarkPdf(page);
        await page.locator('#btn-practice').click();
        await page.locator('#mode-' + mode).check();
        await page.locator('#practice-feedback > summary').click();
        await page.locator('#check-feedback').setChecked(feedback === 'on');
        const count = measures * 16, perChord = mode === 'follow' ? 2 : 3;
        await page.evaluate(instrument, {count,interval,chords,mode,pacing,mistakes,view,workerCode:'(' + playerClock.toString() + ')()'});
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => measurement.ready.length > 0);
        // A gated mode may hold a partially graded chord after the fixed player finishes.
        await page.waitForFunction(() => measurement.completedInput, null, {timeout:count * interval * 3 + 30000});
        await page.waitForFunction(() => !AppState.isPlaying, null, {timeout:3000}).catch(error => {
            if (error.name !== 'TimeoutError') throw error;
        });
        const capture = await page.evaluate(() => ({...measurement, score:{...AppState.score}, bpm:AppState.baseBpm,
            finished:!AppState.isPlaying, loop:document.querySelector('#check-looper').checked,
            finalTarget:AppState.currentExpectedContext?.enrolledTime, endReached:osmd.cursor.Iterator.EndReached,
            markers:document.querySelector('#pt-feedback-group')?.childElementCount || 0,
            pdfRed:document.querySelectorAll('#pdf-pages .missed-event').length,
            pdfGreen:document.querySelectorAll('#pdf-pages .correct-event').length,
            uncredited:window.finalRealtimeMisses?.()}));
        const {events,ready,frames,score,finished,markers} = capture;
        assert.equal(capture.bpm, bpm);
        assert.deepEqual(events.map(event => event.i), Array.from({length:count}, (_, i) => i));
        assert.deepEqual(errors, []);
        const quarter = Math.floor(count / 4);
        const phase = ready.map(group => group.t - ready[0].t - group.i * interval);
        const wrongTarget = events.filter(e => e.target !== e.i);
        const intended = {correct:count * perChord, wrong:mistakes === 'each' ? count : Number(mistakes === 'one')};
        if (mode === 'realtime' && finished && ready.length === count) {
            assert.equal(capture.uncredited.reduce((n,group) => n + group.pitches.length,0), intended.correct - score.correct);
        }
        if (view !== 'notation') {
            assert(capture.peakPdfStrips > 0 && capture.peakPdfStrips <= 32);
            if (!finished) {
                // A gated mode can still be waiting when the independent player stops.
                // Keep its actual finish status and inspect the review via the normal Pause control.
                await page.locator('#btn-play').click();
                capture.pdfGreen = await page.locator('#pdf-pages .correct-event').count();
                capture.pdfRed = await page.locator('#pdf-pages .missed-event').count();
            }
            assert.equal(capture.pdfGreen, 0);
            if (feedback === 'on' && mode !== 'realtime') {
                assert.equal(capture.pdfRed, capture.distinctGroupsWithWrongInput || 0, 'Each beat with a graded mistake appears in review');
            }
        }
        console.log(JSON.stringify({chrome:browser.version(), view, mode, pacing, bpm, measures, feedback, count,
            peakPdfStrips:capture.peakPdfStrips, pdfRed:capture.pdfRed, pdfGreen:capture.pdfGreen,
            distinctGroupsWithWrongInput:capture.distinctGroupsWithWrongInput,
            intended, actual:score, gradingMatched:score.correct === intended.correct && score.wrong === intended.wrong,
            finished, groupsOpened:ready.length, markers, maxLiveReds:capture.maxLiveReds,
            loop:capture.loop, finalTarget:capture.finalTarget, endReached:capture.endReached,
            firstQuarterP95ms:metrics(events.slice(0,quarter)), lastQuarterP95ms:metrics(events.slice(-quarter)),
            maxHandlerMs:quantile(events.map(e=>e.chord),1), frameGapP95ms:quantile(frames,.95),
            maxFrameGapMs:quantile(frames,1), firstGroupWithoutImmediateCredit:events.find(e=>e.correct !== perChord)?.i ?? null,
            maxPlayerLateMs:quantile(events.map(e=>e.playerLate),1), maxDeliveryMs:quantile(events.map(e=>e.delivery),1),
            groupsSentOutsideTarget:wrongTarget.length, firstOutsideTarget:wrongTarget[0] ?? null,
            readyPhaseAtGroup16ms:phase[16] == null ? null : +phase[16].toFixed(1),
            followLateHitRebases:capture.followRebases, followLateHitShiftMs:+capture.followRebaseMs.toFixed(1),
            longestAnimationFrame:capture.longestAnimationFrame,
            maxCursorStyleMs:capture.maxCursorStyleMs ?? 0,
            lastReadyVsFixedGridMs:+(ready.at(-1).t-ready[0].t-ready.at(-1).i*interval).toFixed(1),
            firstUnexpectedWrong:events.find(e => e.wrong > Number(mistakes === 'each' || (e.i === 5 && mistakes === 'one'))) ?? null,
            uncredited:capture.uncredited},null,2));
    } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
