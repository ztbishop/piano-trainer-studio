// Exercise the real loader with delayed requests, deliberately out-of-order downloads,
// local subpath hosting and a missing manifest. No real MIDI or speaker output.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fallback = require('../version.json').version;

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:844, height:390}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
            localStorage.setItem('pt_trainerMode', 'wait');
            localStorage.setItem('pt_keyboardSize', 'large');
            localStorage.setItem('pt_pianoQuality', 'standard');
        });
        let releaseVersion, releaseStorage;
        const manifestGate = new Promise(resolve => { releaseVersion = resolve; });
        const storageGate = new Promise(resolve => { releaseStorage = resolve; });
        const requests = [];
        let missing = false;
        await page.route(/^https?:/, async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin || !url.pathname.startsWith('/nested/')) return route.abort();
            const file = url.pathname.slice('/nested/'.length);
            requests.push(file);
            if (file === 'version.json') {
                if (missing) return route.fulfill({status:404});
                await manifestGate;
                return route.fulfill({json:{version:'test-42'}});
            }
            if (file === 'js/storage.js') await storageGate;
            return route.continue({url:origin + '/' + file + url.search});
        });
        const visit = page.goto(origin + '/nested/index.html', {waitUntil:'domcontentloaded'});
        await visit;
        assert(await page.locator('#startup-status').isVisible());
        assert(await page.locator('#welcome-demo').isHidden());
        assert.equal(await page.locator('#welcome-demo').count(), 1, 'Markup parsed while version is pending');
        const lateScript = page.waitForResponse(r => r.url().includes('practice-ui.js?v=test-42'));
        releaseVersion();
        await lateScript;
        assert(await page.evaluate(() => typeof AppState === 'undefined'), 'Late downloads cannot overtake storage');
        releaseStorage();
        await page.evaluate(() => window.__PT_READY__);
        assert(await page.locator('#welcome-demo').isVisible());
        assert(await page.evaluate(() => !!window.CompanionPDF && !!window.PracticeUI));
        assert.equal(await page.locator('#app-version-display').textContent(), 'Version: test-42');
        assert.match(await page.locator('#practice-summary').textContent(), /Wait/);
        assert(await page.locator('#virtual-keyboard').evaluate(el => el.scrollLeft > 0));
        for (const file of ['js/trainer-core.js','js/lesson-bridge.js','js/pdf-companion.js','style.css','assets/toolbar.css']) {
            assert.equal(requests.filter(name => name === file).length, 1, file);
        }
        assert(!requests.some(name => name.includes('/audio/')));

        missing = true;
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        assert.equal(await page.locator('#app-version-display').textContent(), 'Version: ' + fallback);
        assert(await page.locator('#welcome-open').isVisible());

        // Listen at the app's piano bus. Chrome stays muted and no MIDI device is opened.
        await page.evaluate(() => {
            const meter = Tone.getContext().rawContext.createAnalyser();
            masterPianoVolume.connect(meter);
            const data = new Float32Array(meter.fftSize);
            window.hasSound = () => {
                meter.getFloatTimeDomainData(data);
                return data.some(value => Math.abs(value) > .001);
            };
        });
        const key = await page.locator('.key[data-midi="60"]').boundingBox();
        await page.mouse.move(key.x + key.width / 2, key.y + key.height * .9);
        await page.mouse.down();
        await page.waitForFunction(() => hasSound());
        await page.mouse.up();
        const files = () => requests.filter(name => name.includes('/audio/'));
        assert.equal(files().length, 1);
        assert.match(files()[0], /\/C4\.(ogg|mp3)$/);
        await page.waitForFunction(() => !hasSound() && AppState.pressedKeys.size === 0);
        // D4 and E4 share the D#4 recording. A released key must stay silent
        // while the other contacts play at their own pitches.
        const chord = await page.evaluate(async () => {
            const attack = pianoSampler.triggerAttack;
            const notes = [];
            pianoSampler.triggerAttack = function (pitch, ...args) {
                notes.push(pitch);
                return attack.call(this, pitch, ...args);
            };
            try {
                pressVirtualPointer(1, 62);
                pressVirtualPointer(2, 64);
                pressVirtualPointer(3, 67);
                releaseVirtualPointer(1);
                await Promise.all(pianoSampleLoads.values());
                return notes.sort();
            } finally {
                releaseVirtualPointers();
                pianoSampler.triggerAttack = attack;
            }
        });
        assert.deepEqual(chord, ['E4', 'G4']);
        assert.equal(files().length, 3);
        assert(await page.evaluate(() => !AppState.pressedKeys.size));
        await page.locator('#welcome-demo').click();
        await page.getByText('Expressive Playback Demo', {exact:true}).first().click();
        await page.waitForFunction(() => hasPlayableScore && pianoSamplerReady);
        assert.equal(files().length, 30, 'The full bank reuses the first piano sample');
        assert.equal(new Set(files()).size, 30);
        // Switching scores within this page must keep the decoded samples.
        await page.evaluate(() => {
            window.firstBank = pianoSamplerReadyPromise;
            window.repeatBanners = 0;
            new MutationObserver(events => { repeatBanners += events.length; })
                .observe(document.getElementById('piano-loading'), {attributes:true, attributeFilter:['hidden']});
        });
        await page.locator('#file-input').setInputFiles(require('node:path').join(__dirname, 'fixtures/grand-staff-repeat.musicxml'));
        await page.waitForFunction(() => !activeScoreLoads && AppState.currentScoreFileName === 'grand-staff-repeat.musicxml');
        assert(await page.evaluate(() => pianoSamplerReady && pianoSamplerReadyPromise === firstBank && !repeatBanners));
        assert.equal(files().length, 30, 'No new audio requests for the next score');
        assert.deepEqual(errors, []);
        console.log('Delayed script and version responses, subpath assets, saved preferences, PDF readiness, version fallback and sampled piano passed.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
