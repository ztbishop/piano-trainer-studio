// Inspect both colors on every source in the beam study. Keep this outside practice.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const dir = process.env.PT_TEST_SCREENSHOTS;

function observe(green) {
    const svg = GeometryEngine.getSvg();
    const paths = () => JSON.stringify([...svg.querySelectorAll('path')]
        .filter(p => !p.closest('#pt-feedback-group,#pt-debug-group,#pt-looper-group'))
        .map(p => [p.getAttribute('d'), ...['a','b','c','d','e','f'].map(k => p.getCTM()[k])]));
    const engraving = paths();
    const unchanged = () => svg === GeometryEngine.getSvg() && paths() === engraving;
    clearVisuals();
    AppState.practice = {left:true,right:true};
    AppState.feedbackEnabled = true;
    osmd.cursor.reset();
    const it = osmd.cursor.Iterator;
    const markers = [];
    for (let i = 0; !it.EndReached && i < 50; i++, it.moveToNext()) {
        const bar = it.CurrentMeasureIndex;
        buildExpectedNotesFromEntries(it.CurrentVoiceEntries || [],bar,it.currentTimeStamp.RealValue);
        for (const target of AppState.expectedNotes) {
            drawExpectedNoteFeedback(target,green);
            const circle = GeometryEngine.getFeedbackGroup().lastElementChild;
            const source = target.sourceNotes[0];
            const graphical = getGraphicalNote(source,bar,target.staffId - 1);
            const head = graphical.getNoteheadSVGs()[graphical.vfnoteIndex];
            // Compare actual browser ink bounds, independently of the SVG candidate ranking.
            const rect = head.getBoundingClientRect();
            const center = new DOMPoint(rect.left + rect.width / 2,rect.top + rect.height / 2)
                .matrixTransform(svg.getScreenCTM().inverse());
            const x = circle.cx.baseVal.value, y = circle.cy.baseVal.value;
            markers.push({bar:bar+1, midi:target.midi, y, dx:x-center.x, dy:y-center.y,
                green:circle.getAttribute('fill').startsWith('rgba(46,')});
        }
    }
    if (!it.EndReached || !unchanged()) throw Error('Unexpected traversal or engraving change');
    FeedbackDebug.setDebugEnabled(true,{logChange:false});
    if (!unchanged()) throw Error('Debug altered the engraving');
    FeedbackDebug.setDebugEnabled(false,{logChange:false});
    if (!unchanged()) throw Error('Clearing Debug altered the engraving');
    return {markers, count:GeometryEngine.getFeedbackGroup().querySelectorAll('circle').length};
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1100,height:900},deviceScaleFactor:2});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.locator('#file-input').setInputFiles(path.join(__dirname,'../docs/diagnostics/fixtures/beam-contours.musicxml'));
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        if (dir) fs.mkdirSync(dir,{recursive:true});
        let referenceBeams;
        for (const [width,zoom] of [[1100,100],[740,100],[1100,100],[1100,75],[1100,125],[1100,100]]) {
            await page.setViewportSize({width,height:900});
            await page.waitForFunction(() => !scoreRenderWidthChanged());
            await page.evaluate(z => {
                if (osmd.zoom !== z / 100) applyZoom(z,{save:false});
            },zoom);
            if (width === 1100 && zoom === 100) {
                const beams = await page.evaluate(() => [...GeometryEngine.getSvg()
                    .querySelectorAll('.vf-beam path,path.vf-beam')].map(beam => {
                    const {a,b,c,d,e,f} = beam.getCTM();
                    return [beam.getAttribute('d'),a,b,c,d,e,f];
                }));
                assert(beams.length > 0,'Beam fixture must contain rendered beam paths');
                if (referenceBeams) assert.deepEqual(beams,referenceBeams,'Beam geometry must return after resizing or zooming');
                else referenceBeams = beams;
            }
            for (const green of [true,false]) {
                const {markers,count} = await page.evaluate(observe,green);
                assert.equal(count,21);
                assert.equal(markers.length,21);
                assert(markers.every(m => m.green === green));
                assert.deepEqual(markers.slice(0,16).map(m => m.midi),
                    [60,64,64,69,69,65,65,62,71,74,74,79,77,76,76,71]);
                for (const i of [1,5,9,13]) assert(Math.abs(markers[i].y - markers[i+1].y) < .01);
                const max = Math.max(...markers.slice(0,16).map(m => Math.hypot(m.dx,m.dy)));
                const flagged = markers.filter(m => Math.hypot(m.dx,m.dy) > 1);
                console.log(JSON.stringify({width,zoom,green,count,beamMax:+max.toFixed(3),flagged}));
                assert(max < 1,'Beam markers must stay on their own heads');
                if (dir && width === 1100 && zoom === 100) {
                    await page.locator('#osmd-container svg').first().screenshot({
                        path:path.join(dir,green ? 'beam-green.png' : 'beam-red.png')
                    });
                }
            }
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
