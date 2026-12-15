const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const title = 'Opening passage';
const work = path.join(__dirname, 'fixtures/wide-measure');
const score = fs.readFileSync(work + '.musicxml', 'utf8')
    .replace('<note>', `<direction placement="above"><direction-type><words>${title}</words></direction-type></direction><note>`)
    .replace('<measure number="3">', '<measure number="3"><print new-system="yes"/>');

async function checkProfile(browser, device) {
    const touch = device !== 'desktop';
    const page = await browser.newPage({ viewport: { width: 1024, height: 680 }, hasTouch: touch,
        ...(device === 'midiweb-agent' ? { userAgent: 'MIDIWeb' } : {}) });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort());
        await page.addInitScript(device => {
            Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined });
            if (device === 'ipad') {
                Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
                Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
            }
            if (device === 'midiweb-bridge') window.midiweb = { openBluetoothMIDI: () => false };
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            localStorage.setItem('pt_notationLayout', 'score-breaks');
            localStorage.setItem('pt_virtualKeyboardVisible', 'false');
            localStorage.setItem('pt_fullscreenOnPlay', 'false');
        }, device);
        const activate = locator => touch ? locator.tap() : locator.click();
        const enter = page.getByRole('button', { name: 'Enter full screen' });
        const exit = page.getByRole('button', { name: 'Exit full screen' });
        const heading = page.locator('#osmd-container text').filter({ hasText: title }).first();
        const toolbar = page.locator('#static-menu');
        const play = page.locator('#btn-play');
        const reset = page.locator('#btn-reset');
        const native = () => page.evaluate(() => !!(document.fullscreenElement || document.webkitFullscreenElement));
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.locator('#file-input').setInputFiles({
            name: 'fullscreen-practice.musicxml', mimeType: 'application/xml', buffer: Buffer.from(score)
        });
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        const idle = await enter.evaluate(button=>{
            const css = getComputedStyle(button);
            return [Number(css.opacity),css.backgroundColor,css.borderTopColor,css.borderTopWidth,css.borderTopStyle];
        });
        assert.deepEqual(idle,[.75,'rgba(255, 255, 255, 0.16)','rgba(22, 78, 124, 0.56)','1px','solid']);
        await activate(enter);
        await exit.waitFor();
        assert.equal(await native(), !touch);

        if (device.startsWith('midiweb')) {
            for (const [width, height] of [[1024, 680], [768, 1024], [844, 390]]) {
                await page.setViewportSize({ width, height });
                const playBox = await play.boundingBox();
                assert(playBox.y >= 64, 'Play stays below MIDIWeb controls');
                assert(playBox.y + playBox.height < height && playBox.x + playBox.width <= width);
                assert((await toolbar.boundingBox()).height < height / 2, 'The score retains usable height');
            }
            await page.setViewportSize({ width: 1024, height: 680 });
        }
        await activate(page.locator('#btn-practice'));
        await page.locator('#mode-wait').check();
        await activate(page.locator('#btn-practice'));
        const clipped = await heading.evaluate(element => {
            const area = document.getElementById('music-area');
            area.scrollTop += element.getBoundingClientRect().top - area.getBoundingClientRect().top + 6;
            return element.getBoundingClientRect().top < area.getBoundingClientRect().top;
        });
        assert(clipped, 'The authored heading starts just above the visible notation');
        await activate(play);
        await page.waitForFunction(() => AppState.isPlaying && !AppState.countInActive && AppState.expectedNotes.length);
        assert(await heading.evaluate(element =>
            element.getBoundingClientRect().top >= element.closest('#music-area').getBoundingClientRect().top - 1));
        await page.evaluate(() => {
            const notes = AppState.expectedNotes.map(note => note.midi);
            for (const pitch of notes) triggerVirtualKey(pitch, true, 'ui');
            for (const pitch of notes) triggerVirtualKey(pitch, false, 'ui');
        });
        await page.waitForFunction(() => AppState.score.correct > 0);
        await activate(reset);
        assert.deepEqual(await page.evaluate(() => [AppState.isPlaying, osmd.cursor.Iterator.CurrentMeasureIndex, AppState.score.correct]), [false, 0, 0]);
        await activate(exit);
        await enter.waitFor();
        assert.equal(await native(), false);

        await activate(page.locator('#btn-display'));
        await page.getByRole('checkbox', { name: 'Hide toolbar during playback' }).check();
        await page.getByRole('checkbox', { name: 'Full Screen on Play' }).check();
        await activate(play);
        await exit.waitFor();
        assert.equal(await native(), !touch);
        const pause = page.locator('#btn-floating-pause');
        await pause.waitFor();
        assert(await toolbar.isHidden());
        if (device.startsWith('midiweb')) assert((await pause.boundingBox()).y >= 64);
        await activate(pause);
        assert(await toolbar.isVisible() && await pause.isHidden() && await exit.isVisible());
        await activate(reset);
        await activate(exit);
        await enter.waitFor();

        await page.locator('#pdf-file').setInputFiles(work + '.pdf');
        const view = page.locator('#pdf-toggle');
        await view.waitFor();
        await activate(view);
        const split = page.locator('#pdf-view-menu [data-view="split"]');
        const before = await split.boundingBox();
        await page.mouse.move(before.x + 12, before.y + 12);
        await page.waitForFunction(() => getComputedStyle(document.querySelector('#pdf-view-menu [data-view="split"]')).transform === 'none');
        assert.deepEqual(await split.boundingBox(), before, 'Hover leaves the View choice in place');
        await activate(split);
        await page.locator('#score-stage.pdf-split').waitFor();
        assert.deepEqual(errors, []);
        console.log(device + ': fullscreen entry, practice controls, heading reveal and PDF view passed');
    } finally {
        await page.close();
    }
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        for (const device of ['desktop', 'ipad', 'midiweb-bridge', 'midiweb-agent']) await checkProfile(browser, device);
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
