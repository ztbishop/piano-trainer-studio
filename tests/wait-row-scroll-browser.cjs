const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => path.join(__dirname, 'fixtures', 'grand-staff-repeat.' + ext);
const count = 600;
const mode = process.argv[2] || 'wait';
assert(['wait', 'follow', 'realtime'].includes(mode), 'Choose wait, follow or realtime');

// Unroll the four printed bars so Auto-fit produces many rows even on an ultrawide screen.
function makeStudy(book) {
    const xml = fs.readFileSync(fixture('musicxml'), 'utf8');
    const bars = xml.match(/<measure number=[\s\S]*?<\/measure>/g);
    return xml.replace(/<measure number=[\s\S]*<\/measure>/, Array.from({length:count}, (_, i) =>
        bars[i % 4].replace(/<barline[\s\S]*?<\/barline>|<print[^>]*\/>/g, '')
            .replace(/<measure number="\d+">/, '<measure number="' + (i+1) + '">' +
                (book && i && i % 8 === 0 ? '<print new-system="yes"/>' : ''))
            .replace(/<attributes>[\s\S]*?<\/attributes>/, attrs => i ? '' : attrs)
    ).join('\n'));
}

async function attachStudyPdf(page) {
    const bytes = fs.readFileSync(fixture('pdf')).toString('base64');
    await page.evaluate(async ({bytes, count}) => {
        const lib = await import('/assets/vendor/pdfjs/build/pdf.min.mjs');
        const {detectPdfPage} = await import('/js/pdf-measure-detection.js');
        lib.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/build/pdf.worker.min.mjs';
        const task = lib.getDocument({data:Uint8Array.from(atob(bytes), ch => ch.charCodeAt(0))});
        const pdf = await task.promise;
        const boxes = {};
        let number = 0;
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            for (const box of await detectPdfPage(await pdf.getPage(pageNumber), pageNumber)) boxes[++number] = box;
        }
        if (number !== 4) throw new Error('Expected four printed measures');
        const mapping = Array.from({length:count}, (_, i) => i % 4 + 1);
        const key = 'pt_companionPDF_v1_' + HandAssignment.scoreIdentity() + '_' + pdf.fingerprints[0];
        localStorage.setItem(key, JSON.stringify({boxes, mapping}));
        await task.destroy();
    }, {bytes, count});
    await page.locator('#pdf-file').setInputFiles(fixture('pdf'));
    await page.locator('#pdf-view').waitFor();
    await page.locator('#pdf-toggle').click();
    await page.locator('[data-view="split"]').click();
    await page.locator('#pdf-divider').waitFor();
}

// Measure the outer engraved staff lines independently of the application's scroll helper.
function installPlayer() {
    const pane = document.getElementById('music-area');
    const reader = document.getElementById('pdf-scroll');
    const bars = osmd.GraphicSheet.MeasureList;
    const rows = [];
    bars.forEach(([treble], i) => {
        if (!i || treble.ParentStaffLine !== bars[i-1][0].ParentStaffLine) rows.push(i);
    });
    function bounds(index) {
        const [treble, bass] = bars[index];
        const frame = GeometryEngine.getSvg().getScreenCTM();
        const edge = pane.getBoundingClientRect().top + pane.clientTop;
        return {top:frame.f + treble.stave.getYForLine(0) * frame.d - edge,
            bottom:frame.f + bass.stave.getYForLine(4) * frame.d - edge, height:pane.clientHeight};
    }
    function hit() {
        const index = AppState.currentExpectedContext.measureIndex;
        // The printed study has a bass rest in its second bar.
        const pitch = [60,62,64,65][index % 4];
        const notes = AppState.mode === 'follow' || index % 4 === 1 ? [pitch] : [pitch, pitch - 12];
        const correct = AppState.score.correct;
        for (const status of [0x90, 0x80]) for (const note of notes) {
            testInput.onmidimessage({data:Uint8Array.of(status, note, status === 0x90 ? 80 : 0), timeStamp:performance.now()});
        }
        if (AppState.score.correct !== correct + notes.length) throw new Error('MIDI grading failed in bar ' + (index+1));
    }
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const current = () => AppState.currentExpectedContext.measureIndex;
    async function playUntil(index) {
        while (current() < index) {
            const last = current();
            hit();
            const deadline = performance.now() + 3000;
            while (!AppState.isAudioBusy || current() === last) {
                if (performance.now() > deadline) throw new Error('Wait stalled in bar ' + (last+1));
                await sleep(10);
            }
        }
    }
    const first = rows.findIndex(i => bounds(i).top + pane.scrollTop > pane.clientHeight + 20);
    if (first < 1 || !rows[first+3]) throw new Error('Test score needs more rows');
    window.rowTest = {bounds, hit, playUntil, sleep, pane, reader, current, targets:rows.slice(first, first+4)};
}

async function crossRow(page, scenario, order, split) {
    if (mode !== 'wait') {
        // Seek to the preceding bar. Follow and Realtime perform the row change on their own clocks.
        const start = await page.evaluate(i => rowTest.targets[i] - 1, order);
        await page.evaluate(index => seekCompanionVisit(index), start);
        await page.locator('#btn-play').click();
        await page.waitForFunction(index => AppState.isPlaying && AppState.currentExpectedContext?.measureIndex === index, start);
    }
    return page.evaluate(async ({scenario, order, split, mode}) => {
        const {targets, bounds, hit, playUntil, sleep, pane, reader, current} = rowTest;
        const target = targets[order];
        if (mode === 'wait') await playUntil(target-1);
        const box = bounds(target);
        const staffHeight = box.bottom - box.top;
        // Stop any smooth scroll from the previous beat and place the next row at a known edge.
        const top = scenario === 'clipped' ? box.height - staffHeight + 8
            : scenario === 'visible' ? box.height - staffHeight - 12 : box.height + 12;
        pane.scrollTo({top:pane.scrollTop + box.top - top, behavior:'instant'});
        if (split) {
            // Start the reader at the opposite end from the target printed page.
            reader.scrollTop = target % 4 < 2 ? reader.scrollHeight : 0;
        }
        const before = bounds(target);
        const scroll = pane.scrollTop, pdfScroll = reader.scrollTop;
        hit();
        const deadline = performance.now() + 4000;
        while (current() !== target) {
            if (performance.now() > deadline) throw new Error('Missed the row change to bar ' + (target+1));
            await sleep(10);
        }
        const entry = bounds(target);
        const entryDelta = pane.scrollTop - scroll;
        // Sample Realtime before its next bar. Gated modes must hold beyond a full bar.
        await sleep(mode === 'realtime' ? 700 : 1400);
        const cursor = osmd.cursor.cursorElement.getBoundingClientRect();
        const edge = pane.getBoundingClientRect().top + pane.clientTop;
        return {scenario, bar:target+1, before, entry, entryDelta, after:bounds(target), delta:pane.scrollTop-scroll,
            pdfDelta:reader.scrollTop-pdfScroll, pdfBar:document.querySelector('.pdf-box.current')?.dataset.measure,
            active:AppState.mode === mode && AppState.isPlaying && (mode === 'realtime' || AppState.isAudioBusy) && current() === target &&
                !AppState.expectedNotes.some(note => note.hit),
            cursorTop:cursor.top-edge, cursorBottom:cursor.bottom-edge};
    }, {scenario, order, split, mode});
}

async function run(browser, viewport, split, zoom = 100, book = false) {
    const page = await browser.newPage({viewport});
    try {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.addInitScript(({zoom, book}) => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            localStorage.setItem('pt_fullscreenOnPlay', 'false');
            localStorage.setItem('pt_trainerZoom', zoom);
            if (book) localStorage.setItem('pt_notationLayout', 'score-breaks');
            localStorage.setItem('pt_savedMidiIn', 'row-test');
            window.testInput = {id:'row-test', name:'Simulated piano', state:'connected', type:'input'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
                inputs:new Map([[testInput.id, testInput]]), outputs:new Map()
            })});
        }, {zoom, book});
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.locator('#file-input').setInputFiles({name:'rows.musicxml', mimeType:'application/xml', buffer:Buffer.from(makeStudy(book))});
        await page.waitForFunction(n => osmd.GraphicSheet?.MeasureList.length === n &&
            !document.querySelector('#pdf-attach').disabled && typeof testInput.onmidimessage === 'function', count);
        if (split) await attachStudyPdf(page);
        assert.equal(await page.locator('#pdf-view').isVisible(), split);
        assert.equal(await page.evaluate(() => !!AppState.authoredSystemsActive), book);
        assert(await page.locator('#check-autoscroll').isChecked());
        await page.locator('#mode-' + mode).evaluate(el => el.click());
        if (mode === 'wait') {
            await page.locator('#btn-play').click();
            await page.waitForFunction(() => AppState.isAudioBusy && AppState.currentExpectedContext?.measureIndex === 0);
        }
        await page.evaluate(installPlayer);
        for (const [i, scenario] of ['clipped','offscreen','visible','manual'].entries()) {
            if (scenario === 'manual') await page.locator('#check-autoscroll').evaluate(el => el.click());
            const r = await crossRow(page, scenario, i, split);
            const {before, after} = r;
            const span = box => [box.top, box.bottom].map(y => y.toFixed(1)).join('..');
            console.log(mode, viewport.width + 'x' + viewport.height, split ? 'split' : 'notation', book ? 'book' : 'auto-fit',
                zoom + '%', scenario, 'bar', r.bar, span(before), '->', span(after), 'of', after.height,
                'px; notation/PDF scroll deltas', r.delta, r.pdfDelta);
            assert(r.active && Math.abs(r.cursorTop-after.top) < 2 && Math.abs(r.cursorBottom-after.bottom) < 2,
                'The cursor must span both staves of the current measure');
            assert(before.bottom-before.top <= before.height);
            if (scenario === 'clipped') assert(before.top > 0 && before.top < before.height && before.bottom > before.height);
            if (scenario === 'visible') assert(before.top >= 0 && before.bottom <= before.height);
            if (scenario === 'offscreen' || scenario === 'manual') assert(before.top >= before.height);
            if (scenario !== 'manual') {
                for (const box of [r.entry, after]) assert(box.top >= -1 && box.bottom <= box.height+1, 'Both staves must be visible');
            }
            if (scenario === 'manual' || scenario === 'visible') {
                assert.equal(r.entryDelta, 0, 'Notation pane should stay steady on entry');
                assert.equal(r.delta, 0, 'Notation pane should stay steady through the bar');
            }
            if (split) {
                assert.equal(Number(r.pdfBar), (r.bar-1)%4+1);
                if (scenario === 'manual') assert.equal(r.pdfDelta, 0);
                else assert.notEqual(r.pdfDelta, 0, 'PDF should independently reveal its mapped bar');
            }
            if (mode === 'realtime') {
                // Withhold the next attack: the score clock still leaves the measured bar.
                await page.waitForFunction(next => rowTest.current() === next, r.bar);
            }
        }
        assert.deepEqual(errors, []);
    } finally { await page.close(); }
}
(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        for (const split of [false, true]) {
            for (const viewport of [{width:1366,height:768},{width:3440,height:1440}]) {
                await run(browser, viewport, split);
            }
        }
        for (const split of [false, true]) await run(browser, {width:1280,height:600}, split, 150);
        for (const split of [false, true]) await run(browser, {width:1366,height:768}, split, 100, true);
    } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
