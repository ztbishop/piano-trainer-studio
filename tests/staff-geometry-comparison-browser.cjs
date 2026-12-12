// Compare a local score with the app immediately before the live-feedback change.
// Pass the original MusicXML/MXL file and a comma-separated list of printed measures.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const path = require('node:path');
const {chromium} = require('playwright');
const [file, measureList] = process.argv.slice(2);
assert(file && measureList, 'Supply a local score path and printed measure labels');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const baseline = 'fdcbd9d';

async function inspect(labels) {
    const {sourceMeasureLabels} = await import('./js/pdf-visits.js');
    const printed = sourceMeasureLabels(AppState.currentScoreOriginalData, osmd.Sheet.SourceMeasures);
    const svg = GeometryEngine.getSvg();
    const beamPaths = () => Array.from(document.querySelectorAll('#osmd-container .vf-beam path, #osmd-container path.vf-beam'), p => {
        const m = p.getCTM();
        return [p.getAttribute('d'), m.a,m.b,m.c,m.d,m.e,m.f];
    });
    const beams = beamPaths();
    const frames = [];
    osmd.cursor.reset();
    const it = osmd.cursor.Iterator;
    while (!it.EndReached) {
        const bar = it.CurrentMeasureIndex;
        if (labels.includes(printed[bar]) && it.CurrentVoiceEntries?.length) {
            osmd.cursor.update();
            clearVisuals();
            const timestamp = it.currentTimeStamp.RealValue;
            AppState.currentExpectedContext = { measureIndex:bar, timestamp, enrolledTime:it.CurrentEnrolledTimestamp.RealValue };
            buildExpectedNotesFromEntries(it.CurrentVoiceEntries, bar, timestamp);
            for (const target of AppState.expectedNotes) {
                if (target.sourceNotes.some(n => n.PrintObject === false || n.isCueNote || n.Notehead === 'none')) {
                    throw Error('Hidden note graded in printed measure ' + printed[bar]);
                }
            }
            const targets = AppState.expectedNotes.map(n => [n.midi,n.staffId,n.anchors.map(a=>[a.x,a.y])]);
            for (const target of AppState.expectedNotes) drawExpectedNoteFeedback(target,true);
            const points = () => Array.from(svg.querySelectorAll('#pt-feedback-group circle'), c => [
                c.cx.baseVal.value,c.cy.baseVal.value,c.getAttribute('fill')
            ]);
            const correct = points();
            const expected = [...AppState.expectedNotes];
            clearVisuals();
            AppState.currentExpectedContext = {measureIndex:bar,timestamp,enrolledTime:it.CurrentEnrolledTimestamp.RealValue};
            for (const target of expected) drawExpectedNoteFeedback(target,false);
            // Move beyond the graded group so historical red marks are visible on both builds.
            AppState.currentExpectedContext = {measureIndex:bar,timestamp:timestamp+1};
            renderFeedbackOverlay();
            frames.push({label:printed[bar],timestamp,targets,correct,missed:points()});
        }
        it.moveToNext();
    }
    AppState.currentExpectedContext = null;
    clearVisuals();
    osmd.cursor.reset(); osmd.cursor.update();
    if (JSON.stringify(beamPaths()) !== JSON.stringify(beams)) throw Error('Beam geometry changed during feedback painting');
    return {beams,frames};
}

async function main() {
    const originals = new Map(['trainer-core.js','feedback-engine.js','trainer-state.js'].map(name =>
        [name,execFileSync('git',['show',baseline + ':js/' + name])]));
    originals.set('practice-ui.js', '// The historical core predates the practice status panel.');
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const labels = measureList.split(',');
        const expected = [];
        for (const prior of [true,false]) {
            const page = await browser.newPage({viewport:{width:1280,height:820}});
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.route(/^https?:/,route => {
                const url = new URL(route.request().url());
                if (url.origin !== origin) return route.abort();
                const source = originals.get(url.pathname.split('/').pop());
                if (prior && source) return route.fulfill({body:source,contentType:'application/javascript'});
                return route.continue();
            });
            await page.addInitScript(() => {
                localStorage.setItem('pt_firstRunIntroSeen','true');
                Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
            });
            await page.goto(origin);
            await page.evaluate(() => window.__PT_READY__);
            await page.waitForFunction(() => typeof triggerVirtualKey === 'function');
            assert.equal(await page.evaluate(() => typeof finishFeedbackBeat),prior ? 'undefined' : 'function');
            await page.locator('#file-input').setInputFiles(file);
            await page.waitForFunction(name => AppState.currentScoreFileName === name, path.basename(file), {timeout:90000});
            let initialLayout;
            for (const [width,zoom] of [[1280,100],[740,125],[1280,100]]) {
                await page.setViewportSize({width,height:820});
                await page.waitForFunction(() => !scoreRenderWidthChanged());
                await page.evaluate(z => applyZoom(z,{save:false}), zoom);
                const {beams,frames} = await page.evaluate(inspect,labels);
                assert(beams.length > 0);
                assert.deepEqual(new Set(frames.map(f=>f.label)), new Set(labels));
                const marks = frames.reduce((n,f)=>n+f.correct.length,0);
                assert(marks > 0);
                assert(frames.every(f => f.correct.length === f.missed.length));
                const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
                const summary = {width,zoom,beams:beams.length,groups:frames.length,marks,beamHash:hash(beams),feedbackHash:hash(frames)};
                if (!initialLayout) initialLayout = {beams,frames};
                else if (width === 1280 && zoom === 100) {
                    const firstPoints = initialLayout.frames.flatMap(f => f.correct);
                    const lastPoints = frames.flatMap(f => f.correct);
                    assert.equal(lastPoints.length, firstPoints.length);
                    summary.roundTripChangedBeams = beams.filter((b,i) =>
                        JSON.stringify(b) !== JSON.stringify(initialLayout.beams[i])).length;
                    summary.roundTripChangedPaths = beams.filter((b,i) => b[0] !== initialLayout.beams[i][0]).length;
                    summary.roundTripMaxMarkerShift = Math.max(...lastPoints.map(([x,y],i) =>
                        Math.hypot(x-firstPoints[i][0], y-firstPoints[i][1])));
                }
                if (prior) expected.push(summary);
                else {
                    assert.deepEqual(summary,expected.shift());
                    console.log(path.basename(file), JSON.stringify(summary));
                }
            }
            assert.deepEqual(errors,[]);
            await page.close();
        }
    } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
