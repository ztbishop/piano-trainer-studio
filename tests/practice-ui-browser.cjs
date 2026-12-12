const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ viewport: {width:1280, height:800} });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => Object.defineProperty(navigator, 'requestMIDIAccess', { value:undefined }));
        const el = id => page.locator('#' + id);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const samples = () => page.evaluate(() => performance.getEntriesByType('resource')
            .filter(entry => entry.name.includes('/audio/salamander/')).length);
        assert(await el('welcome-open').isVisible());
        assert(await el('btn-play').isDisabled() && await el('btn-reset').isDisabled());
        await el('btn-practice').press('Enter');
        await page.waitForFunction(() => document.querySelector('#practice-popup').contains(document.activeElement));
        await page.keyboard.press('Escape');
        assert(await el('btn-practice').evaluate(b => b === document.activeElement));
        for (const width of [1280,768,390,320]) {
            await page.setViewportSize({width, height:800});
            const reachable = await page.locator('#virtual-keyboard .key').evaluateAll(keys =>
                keys.filter(key => {
                    const r = key.getBoundingClientRect();
                    return key.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height * .85));
                }).length);
            assert.equal(reachable, 88, 'key targets at width ' + width);
        }
        assert.equal(await samples(), 0);
        await el('welcome-demo').click();
        await page.getByText('Hot Cross Buns', {exact:true}).first().click();
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads && pianoSamplerReady);
        assert.equal(await samples(), 30);
        await page.setViewportSize({width:1280, height:800});
        assert(await el('btn-keyboard-toggle').isHidden());
        await el('btn-tempo').click();
        await el('val-speed').fill('80');
        await el('val-speed').press('Tab');
        assert.match(await el('btn-tempo').textContent(), /96 BPM/);
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:844, height:390});
        const toggle = el('btn-keyboard-toggle');
        const area = () => el('music-area').evaluate(n => n.clientHeight);
        const before = await area();
        await toggle.click();
        assert.equal(await toggle.textContent(), 'Show keys');
        assert(await area() > before && !await el('check-keyboard').isChecked());
        await el('btn-more').click();
        assert.match(await el('btn-more-tempo').textContent(), /96 BPM/);
        await el('btn-more-display').click();
        await el('check-keyboard').check();
        assert.equal(await toggle.textContent(), 'Hide keys');
        assert.equal(await area(), before);
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:320, height:800});
        await el('btn-practice').click();
        await el('mode-wait').check();
        await el('btn-more').click();
        await el('btn-more-loop').click();
        await el('check-looper').check();
        const nav = el('static-menu');
        const top = (await nav.boundingBox()).height;
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length);
        assert.equal((await nav.boundingBox()).height, top);
        assert.equal(await el('session-mode').innerText(), 'Wait');
        const key = await page.locator('.key[data-midi="60"]').boundingBox();
        await page.mouse.click(key.x + key.width / 2, key.y + key.height * .85);
        await page.waitForFunction(() => AppState.score.wrong === 1);
        await el('btn-play').click();
        await el('practice-status').click();
        assert.equal(await el('review-accuracy').innerText(), '0%');
        assert.equal(await el('review-wrong').innerText(), '1');
        assert.equal(await el('retry-practice').innerText(), 'Retry loop');
        await el('retry-practice').click();
        await page.waitForFunction(() => AppState.isPlaying && !AppState.score.wrong);
        assert.equal(await samples(), 30);
        await el('btn-reset').click();
        await el('btn-more').click();
        await el('btn-more-display').click();
        await el('keyboard-size').selectOption('large');
        await page.keyboard.press('Escape');
        const offset = () => el('virtual-keyboard').evaluate(element => element.scrollLeft);
        const center = await offset();
        await el('keys-higher').click();
        assert(await offset() > center);
        await el('keys-lower').click();
        assert.equal(await offset(), center);
        await page.setViewportSize({width:844, height:390});
        await toggle.click();
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.equal(await el('keyboard-size').inputValue(), 'large');
        assert.equal(await toggle.textContent(), 'Show keys');
        assert(await el('virtual-keyboard').isHidden());
        await toggle.click();
        assert(await el('keys-higher').isVisible());
        console.log('Welcome, keyboard focus, 88 key targets, deferred samples, mobile controls, loop results and keyboard sizing passed.');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
