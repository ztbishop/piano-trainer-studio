// A held chord can leave the playback iterator one measure ahead of the cursor.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ?
            route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        const el = id => page.locator('#' + id);
        const toggle = el('check-measure-highlight');
        const mark = el('pt-measure-highlight');
        async function openDisplay() {
            if (await el('btn-display').isVisible()) await el('btn-display').click();
            else {
                await el('btn-more').click();
                await el('btn-more-display').click();
            }
            assert(await page.locator('#display-popup #check-measure-highlight').isVisible());
        }
        async function open() {
            await page.goto(origin);
            await page.evaluate(() => window.__PT_READY__);
            await el('file-input').setInputFiles(path.join(__dirname, 'fixtures', 'grand-staff-repeat.musicxml'));
            await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        }
        async function expectMeasure(index) {
            assert.equal(await mark.count(), 1);
            const matches = await mark.evaluate((rect, index) => {
                const box = GeometryEngine.getMeasureBox(index);
                return ['x','y','width','height'].every(k => Math.abs(rect[k].baseVal.value - box[k]) < .01) &&
                    rect.ownerSVGElement === GeometryEngine.getSvg() && getComputedStyle(rect).pointerEvents === 'none' &&
                    getComputedStyle(rect).fill === 'rgba(61, 164, 226, 0.13)';
            },index);
            assert(matches, 'Expected the shaded area to match printed measure ' + (index+1));
        }
        async function play(midi) {
            await page.evaluate(n => {triggerVirtualKey(n,true,'midi'); triggerVirtualKey(n,false,'midi');},midi);
        }
        await open();
        assert.equal(await toggle.isChecked(),false);
        assert.equal(await mark.count(),0);
        await el('btn-practice').click();
        await el('mode-wait').check();
        await page.locator('#practice-feedback > summary').click();
        await el('check-feedback').uncheck();
        assert.equal(await page.locator('#practice-popup #check-measure-highlight').count(), 0);
        await openDisplay();
        await toggle.check();
        await expectMeasure(0);
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length === 2);
        await play(60);
        await toggle.evaluate(box=>box.click());
        assert.equal(await mark.count(),0);
        await toggle.evaluate(box=>box.click());
        await expectMeasure(0);
        await page.evaluate(()=>applyZoom(125));
        await page.setViewportSize({width:390,height:844});
        await page.waitForFunction(()=>!scoreRenderWidthChanged());
        await expectMeasure(0);
        assert.deepEqual(await page.evaluate(()=>AppState.expectedNotes.filter(n=>n.hit).map(n=>n.midi)),[60]);
        await play(48);
        await page.waitForFunction(()=>AppState.expectedNotes.some(n=>n.midi===62));
        await expectMeasure(1);
        await play(62);
        await page.waitForFunction(()=>AppState.expectedNotes.some(n=>n.midi===60));
        await expectMeasure(0);
        await el('btn-reset').click();
        await expectMeasure(0);
        await open();
        assert(await toggle.isChecked());
        assert.equal(await el('check-feedback').isChecked(),false);
        await expectMeasure(0);
        await page.evaluate(()=>seekCompanionVisit(4));
        await expectMeasure(2);
        await el('file-input').setInputFiles(path.join(__dirname, 'fixtures', 'wide-measure.musicxml'));
        await page.waitForFunction(()=>hasPlayableScore && !activeScoreLoads);
        assert(await toggle.isChecked(), 'Highlighting follows the browser across scores');
        assert.equal(await page.evaluate(()=>localStorage.getItem('pt_measureHighlightEnabled')), 'true');
        await expectMeasure(0);
        await openDisplay();
        await toggle.uncheck();
        assert.equal(await mark.count(),0);
        assert.deepEqual(errors,[]);
        console.log('Measure highlight passed for Wait, repeats, resize, zoom, reset, seek and saved preferences.');
    } finally {
        await browser.close();
    }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
