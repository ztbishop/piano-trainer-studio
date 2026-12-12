// Optional arguments: score, matching PDF, JSON array of normalized printed boxes.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const study = path.join(__dirname, 'fixtures', 'wide-measure');
const [score = study + '.musicxml', pdf = study + '.pdf', mapFile] = process.argv.slice(2);

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:3440, height:1440}});
        const el = id => page.locator('#' + id);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_fullscreenOnPlay','false');
            if (!localStorage.getItem('pt_trainerZoom')) localStorage.setItem('pt_trainerZoom','110');
        });
        async function openPair() {
            await el('file-input').setInputFiles(score);
            await page.waitForFunction(() => !document.querySelector('#pdf-attach').disabled);
            await el('pdf-file').setInputFiles(pdf);
            await el('pdf-view').waitFor();
        }
        async function choose(mode) {
            await el('pdf-toggle').click();
            await page.locator('[data-view="' + mode + '"]').click();
        }
        const active = () => page.locator('.pdf-box.current');
        const scrolls = () => page.evaluate(() => ['music-area','pdf-scroll'].map(id => {
            const pane = document.getElementById(id);
            return [pane.scrollLeft,pane.scrollTop];
        }));
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await openPair();
        assert.equal(await el('pdf-zoom').inputValue(), '110');
        if (mapFile) {
            for (const box of JSON.parse(fs.readFileSync(mapFile,'utf8'))) {
                await el('pdf-page').selectOption(String(box.page));
                await el('pdf-measure').selectOption(String(box.number));
                const rect = await el('pdf-sheet').evaluate(async (sheet,b) => {
                    const scroll = document.querySelector('#pdf-scroll');
                    let r = sheet.getBoundingClientRect(), frame = scroll.getBoundingClientRect();
                    scroll.scrollBy(r.x+r.width*(b.x+b.w/2)-frame.x-scroll.clientWidth/2,
                        r.y+r.height*(b.y+b.h/2)-frame.y-scroll.clientHeight/2);
                    await new Promise(requestAnimationFrame);
                    r = sheet.getBoundingClientRect();
                    return {x:r.x+r.width*b.x, y:r.y+r.height*b.y, w:r.width*b.w, h:r.height*b.h};
                }, box);
                await page.mouse.move(rect.x,rect.y); await page.mouse.down();
                await page.mouse.move(rect.x+rect.w,rect.y+rect.h); await page.mouse.up();
            }
            await el('pdf-map').click();
        } else {
            await el('pdf-find').click();
            await el('pdf-use-score').waitFor();
            if (score === study + '.musicxml' && await el('pdf-use-score').isDisabled()) {
                // The time signature can produce an extra boundary before the first note.
                await el('pdf-correct-page').click();
                await el('pdf-action').selectOption('join');
                const first = el('pdf-boxes').locator('.pdf-box').first();
                await first.scrollIntoViewIfNeeded();
                const box = await first.boundingBox();
                await page.mouse.click(box.x+box.width/2, box.y+box.height/2);
                await el('pdf-use').click();
            }
            assert(await el('pdf-use-score').isEnabled(), await el('pdf-status').innerText());
            await el('pdf-use-score').click();
        }
        const turn = Number(await page.locator('[data-page="2"] [data-measure]').first().getAttribute('data-measure'));
        console.log(path.basename(score), 'page two begins at', turn);
        await el('slider-zoom').evaluate(e => {e.value=100; e.dispatchEvent(new Event('change'));});
        const slider = await el('pdf-zoom').boundingBox();
        const initialWidth = await el('pdf-pages').evaluate(e => e.offsetWidth);
        await page.mouse.move(slider.x + slider.width * .4, slider.y + slider.height / 2);
        await page.mouse.down();
        await page.mouse.move(slider.x + slider.width, slider.y + slider.height / 2, {steps:8});
        assert.equal(await el('pdf-zoom-percent').innerText(), '200%');
        assert.equal(await el('pdf-pages').evaluate(e => e.offsetWidth), initialWidth);
        await page.mouse.up();
        assert(await el('pdf-pages').evaluate(e => e.offsetWidth > e.parentElement.clientWidth * 1.99));
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await openPair();
        assert.equal(await el('slider-zoom').inputValue(), '100');
        assert.equal(await el('pdf-zoom').inputValue(), '200');
        await el('pdf-zoom').press('Home');
        assert.equal(await el('pdf-zoom-percent').innerText(), '50%');
        await el('pdf-zoom').press('ArrowRight');
        assert.equal(await el('pdf-zoom-percent').innerText(), '55%');
        await el('pdf-zoom').press('End');
        assert.equal(await el('pdf-zoom-percent').innerText(), '200%');
        assert.equal(await el('pdf-map').isVisible(), false);
        await choose('split');
        const sizes = () => page.evaluate(() => ['music-area','pdf-view'].map(id => document.getElementById(id).offsetWidth));
        const [left,right] = await sizes();
        assert(Math.abs(left-right) <= 1);
        const divider = el('pdf-divider');
        await divider.press('ArrowRight');
        assert.equal(await divider.getAttribute('aria-valuenow'), '55');
        await divider.press('ArrowLeft');
        await el('btn-looper').click();
        await el('val-loop-max').fill(String(turn)); await el('val-loop-max').press('Tab');
        await el('val-loop-min').fill(String(turn-1)); await el('val-loop-min').press('Tab');
        await el('check-looper').check(); await el('check-loop-countin').uncheck();
        await el('btn-looper').click();
        await el('btn-reset').click();
        await page.evaluate(() => {
            window.practiceSamples = [];
            const begin = CompanionPDF.beginBeat;
            CompanionPDF.beginBeat = (...args) => {
                begin(...args);
                const box = document.querySelector('.pdf-box.current');
                const scroll = document.querySelector('#pdf-scroll');
                const mark = box?.querySelector('.active-event');
                const bounds = box?.getBoundingClientRect(), frame = scroll.getBoundingClientRect();
                practiceSamples.push({time:performance.now(), bar:AppState.currentExpectedContext.measureIndex+1,
                    page:box?.closest('[data-page]').dataset.page,
                    top:scroll.scrollTop, left:scroll.scrollLeft, width:scroll.clientWidth,
                    markX:mark && mark.getBoundingClientRect().left-scroll.getBoundingClientRect().left,
                    boxWidth:box?.offsetWidth, boxLeft:bounds && bounds.left-frame.left,
                    boxTop:bounds && bounds.top-frame.top, boxBottom:bounds && bounds.bottom-frame.top, height:scroll.clientHeight});
            };
            window.frameGaps = [];
            window.measureFrames = false;
            let last;
            function frame(time) {
                if (measureFrames && last) frameGaps.push(time-last);
                window.lastFrameTime = time;
                last = time;
                requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
        });
        const report = {};
        for (const mode of ['notation','pdf','split']) {
            await choose(mode);
            await el('btn-reset').click();
            await page.evaluate(() => {practiceSamples.length=0;});
            await el('btn-play').click();
            await page.waitForFunction(() => practiceSamples.length);
            await page.evaluate(() => {frameGaps.length=0; measureFrames=true;});
            await page.waitForFunction(turn => {
                const pageTurn = practiceSamples.findIndex(s => s.bar === turn);
                return pageTurn >= 0 && practiceSamples.slice(pageTurn+1).some(s => s.bar === turn-1);
            }, turn, {timeout:90000, polling:25});
            const data = await page.evaluate(() => {
                measureFrames=false;
                const gaps = frameGaps.slice().sort((a,b) => a-b);
                return {samples:practiceSamples.slice(), frames:gaps.length, p95:gaps[Math.floor(.95*gaps.length)], max:gaps.at(-1)};
            });
            report[mode] = {beats:data.samples.length, frames:data.frames, p95:data.p95, max:data.max};
            if (mode !== 'notation') {
                for (const s of data.samples) {
                    if (s.boxWidth <= s.width) assert(s.boxLeft >= -1 && s.boxLeft+s.boxWidth <= s.width+1);
                    if (s.boxBottom-s.boxTop <= s.height) assert(s.boxTop >= -1 && s.boxBottom <= s.height+1);
                }
                for (let i=1; i<data.samples.length; i++) {
                    const a = data.samples[i-1], b = data.samples[i];
                    if (a.bar === b.bar && b.boxWidth <= b.width) assert.equal(a.left,b.left);
                }
                assert(data.samples.some(s => s.bar===turn && s.page==='2'));
                const restart = data.samples.findLast(s => s.bar === turn-1);
                assert.equal(restart.page,'1');
                assert(restart.top < data.samples.find(s => s.bar===turn).top);
                if (score === study + '.musicxml') {
                    const wide = data.samples.filter(s => s.bar === 1);
                    assert(wide.every(s => s.boxWidth > s.width && s.markX >= -1 && s.markX < s.width));
                    assert(Math.max(...wide.map(s => s.left)) - wide[0].left > 100);
                }
            }
            if (mode === 'split') {
                await page.evaluate(() => {
                    const divider = document.getElementById('pdf-divider');
                    window.releaseStats = {};
                    const count = () => osmd.EngravingRules.RenderCount;
                    divider.addEventListener('pointerdown', () => {releaseStats.before = count();}, {once:true});
                    divider.addEventListener('pointerup', () => {
                        const start = performance.now();
                        releaseStats.duringDrag = count()-releaseStats.before;
                        const render = osmd.render;
                        osmd.render = function (...args) {
                            const before = performance.now();
                            try { return render.apply(this,args); }
                            finally { releaseStats.engraveMs = performance.now()-before; osmd.render = render; }
                        };
                        let previousFrame = lastFrameTime;
                        releaseStats.maxFrameGapMs = 0;
                        requestAnimationFrame(function measure(frame) {
                            releaseStats.nextFrameMs ??= performance.now()-start;
                            releaseStats.maxFrameGapMs = Math.max(releaseStats.maxFrameGapMs, frame-previousFrame);
                            previousFrame = frame;
                            if (scoreRenderWidthChanged()) requestAnimationFrame(measure);
                            else {
                                releaseStats.settledMs = performance.now()-start;
                                releaseStats.renders = count()-releaseStats.before;
                            }
                        });
                    }, {once:true, capture:true});
                });
                const bounds = await divider.boundingBox();
                await page.mouse.move(bounds.x+bounds.width/2, bounds.y+bounds.height/2);
                await page.mouse.down();
                await page.mouse.move(bounds.x+320, bounds.y+bounds.height/2, {steps:12});
                assert.deepEqual(await sizes(), [left,right]);
                assert.notEqual(await divider.evaluate(d => getComputedStyle(d).transform), 'none');
                await page.mouse.up();
                await page.waitForFunction(() => releaseStats.renders !== undefined);
                report.release = await page.evaluate(() => releaseStats);
                assert.equal(report.release.duringDrag, 0);
                assert.equal(report.release.renders, 1);
                assert(await page.evaluate(() => AppState.isPlaying));
            }
            await el('btn-play').click();
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS,mode+'-ultrawide.png')});
        }
        console.log('3440 × 1440 Chrome rendering measurements (ms)', JSON.stringify(report));
        if (score === study + '.musicxml') {
            await el('mode-wait').evaluate(e => e.click());
            for (const mode of ['pdf','split']) {
                await choose(mode);
                await el('btn-reset').click();
                await el('btn-play').click();
                let last = -1;
                const leftPositions = [];
                for (let i=0; i<8; i++) {
                    await page.waitForFunction(last => AppState.isAudioBusy && AppState.currentExpectedContext?.timestamp > last, last);
                    last = await page.evaluate(() => AppState.currentExpectedContext.timestamp);
                    leftPositions.push((await scrolls())[1][0]);
                    const result = await page.evaluate(() => {
                        const notes = AppState.expectedNotes.filter(n=>!n.hit).map(n=>n.midi);
                        const before = AppState.score.correct;
                        for (const n of notes) {triggerVirtualKey(n,true,'midi'); triggerVirtualKey(n,false,'midi');}
                        return [notes.length,AppState.score.correct-before];
                    });
                    assert.equal(result[0],result[1]);
                }
                assert(leftPositions.at(-1) > leftPositions[0]+100);
                await page.waitForFunction(() => document.querySelector('.pdf-box.current')?.dataset.measure === '2');
                await el('btn-play').click();
                await el('btn-reset').click();
                assert.equal(await active().getAttribute('data-measure'), '1');
                for (const action of ['seek','reset']) {
                    const before = await el('pdf-scroll').evaluate(s => {
                        s.scrollLeft = s.scrollWidth;
                        return s.scrollLeft;
                    });
                    if (action === 'seek') await active().evaluate(box => box.click());
                    else await el('btn-reset').click();
                    assert((await scrolls())[1][0] < before-100, action+' reveals the wide measure start');
                }
            }
        }
        await el('mode-realtime').evaluate(e => e.click());
        await el('check-autoscroll').evaluate(e => e.click());
        await page.setViewportSize({width:390,height:844});
        // Let the app's debounced window-resize engraving settle before manual scrolling.
        await page.waitForTimeout(500);
        for (const mode of ['pdf','split']) {
            await choose(mode);
            if (mode === 'split') await divider.press('Home');
            await el('btn-reset').click();
            await page.evaluate(() => {
                for (const id of ['music-area','pdf-scroll']) document.getElementById(id).scrollTo(120,400);
                practiceSamples.length=0;
            });
            const manual = await scrolls();
            assert.deepEqual(manual[1], [120,400]);
            if (mapFile && mode === 'split') assert.deepEqual(manual[0], [120,400]);
            await el('btn-play').click();
            await page.waitForFunction(turn => practiceSamples.some(s => s.bar === turn), turn, {timeout:90000});
            await el('btn-reset').click();
            assert.deepEqual(await scrolls(),manual, mode+' playback and Reset with Auto Scroll off');
        }
        if (!mapFile) {
            await choose('notation');
            await el('mode-wait').evaluate(e => e.click());
            await el('check-autoscroll').evaluate(e => e.click());
            await el('btn-reset').click();
            await el('btn-play').click();
            await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length === 2);
            await page.evaluate(() => triggerVirtualKey(60,true,'midi'));
            assert(await page.locator('.key[data-midi="60"].pressed-r').isVisible());
            assert.equal(await page.evaluate(() => AppState.score.correct),1);
            await page.evaluate(() => triggerVirtualKey(60,false,'midi'));
            await el('btn-play').click();
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1;});
