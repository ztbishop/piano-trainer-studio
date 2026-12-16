// Run one complete build at a time. Heap samples exclude native DOM, audio and GPU memory.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {makeScore} = require('./fixtures/dense-chords.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function sample(browser, dense) {
    const page = await browser.newPage({viewport:{width:1280,height:820}});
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
    const cdp = await page.context().newCDPSession(page);
    const heap = async () => {
        await cdp.send('HeapProfiler.collectGarbage');
        const {usedSize} = await cdp.send('Runtime.getHeapUsage');
        return +(usedSize / 1048576).toFixed(2);
    };
    const baselineMiB = await heap();
    const result = await page.evaluate(async xml => {
        const score = xml ? {rawData:xml, fileName:'dense.musicxml', fileType:'musicxml', title:'100 measures'}
            : (await ScoreLibrary.getDemoScores()).find(s => s.id === '__demo_0');
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const samples = [];
        const render = osmd.render;
        osmd.render = function (...args) {
            const start = performance.now();
            const value = render.apply(this, args);
            samples.push(performance.now() - start);
            return value;
        };
        const times = [];
        for (const zoom of [null,75,125,100,75,125,100]) {
            await frame();
            const start = performance.now(), index = samples.length;
            if (zoom == null) await loadScoreIntoApp(score.rawData, {...score, notifyOnError:false});
            else applyZoom(zoom, {save:false});
            const returned = performance.now();
            await frame();
            const next = performance.now();
            if (samples.length !== index + 1) throw Error('Unexpected render count at ' + zoom);
            const svg = GeometryEngine.getSvg();
            times.push({zoom: zoom ?? 'load', renderMs:Math.round(samples[index]),
                elapsedMs:Math.round(returned - start), nextFrameMs:Math.round(next - start),
                nodes:svg.querySelectorAll('*').length, heads:svg.querySelectorAll('.vf-notehead').length,
                scale:+svg.getScreenCTM().a.toFixed(3)});
        }
        osmd.render = render;
        return {title:score.title, version:osmd.Version, piano:AppState.pianoQuality,
            debug:FeedbackDebug.isDebugEnabled(), measures:osmd.Sheet.SourceMeasures.length, times};
    }, dense ? makeScore(100,180) : null);
    await page.waitForTimeout(1000);
    const loadedMiB = await heap();
    await page.close();
    assert.deepEqual(errors,[]);
    assert.equal(result.piano,'standard');
    assert.equal(result.debug,false);
    if (dense) assert.equal(result.measures,100);
    for (const t of result.times) {
        assert.equal(t.scale,t.zoom === 'load' ? 1 : t.zoom / 100);
        assert(t.heads > 0);
        assert.equal(t.heads,dense ? 4800 : result.times[0].heads);
    }
    return {...result, baselineMiB, loadedMiB, deltaMiB:+(loadedMiB - baselineMiB).toFixed(2)};
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        for (const dense of [false,true]) {
            console.log(JSON.stringify({chrome:browser.version(), ...await sample(browser,dense)}));
        }
    } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
