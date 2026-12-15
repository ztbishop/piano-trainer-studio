// Use the local server, disposable Chrome storage, simulated MIDI and intercepted WLED calls.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const strip = '127.0.0.1:5867';

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const el = id => page.locator('#' + id);
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        page.setDefaultTimeout(15000);
        let helperUp = false;
        const sends = [];
        await page.route(/^https?:/, route => {
            const request = route.request();
            const url = new URL(request.url());
            const helper = url.host === '127.0.0.1:4818';
            if (helper && !helperUp) return route.abort();
            if (helper || url.host === strip) {
                if (request.method() === 'POST') sends.push(url.pathname);
                return route.fulfill({ json: { ok: true }, headers: {
                    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type',
                    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
                } });
            }
            return url.origin === origin ? route.continue() : route.abort();
        });
        await page.addInitScript(() => {
            window.ports = { inputs: new Map(), outputs: new Map() };
            Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => {
                if (sessionStorage.allowMidi !== 'yes') throw new DOMException('Denied', 'NotAllowedError');
                return ports;
            } });
        });
        async function fits(id) {
            await el(id).scrollIntoViewIfNeeded();
            assert(await el(id).evaluate(node => {
                const box = node.getBoundingClientRect();
                return box.height > 0 && box.left >= 0 && box.right <= innerWidth && node.scrollWidth <= node.clientWidth;
            }), id + ' should fit the viewport');
        }
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('welcome-guide').click();
        await page.locator('#quick-start-steps ol').waitFor();
        const steps = await el('quick-start-steps').innerText();
        for (const id of ['btn-scores', 'btn-play', 'btn-practice', 'btn-options']) {
            assert(steps.includes(await el(id).getAttribute('title')), id + ' tooltip matches Quick start');
        }
        for (const id of ['tempo', 'loop', 'audio', 'display', 'transpose', 'help']) {
            const title = await el(id === 'loop' ? 'btn-looper' : 'btn-' + id).getAttribute('title');
            assert.equal((await el('btn-more-' + id).textContent()).trim(), title);
        }
        await el('btn-help-close').click();
        await el('welcome-midi').click();
        assert.match(await el('midi-permission-help').innerText(), /Allow MIDI.*reload.*MIDI In.*on-screen/);
        await fits('midi-permission-help');
        await page.setViewportSize({ width: 390, height: 800 });
        await fits('midi-permission-help');

        // Grant access on reload. The saved piano can disappear while a different port remains.
        await page.evaluate(() => { sessionStorage.allowMidi = 'yes'; });
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await el('welcome-midi').click();
        assert.match(await el('midi-permission-help').innerText(), /No MIDI inputs.*MIDI In/);
        const connect = id => page.evaluate(id => {
            ports.inputs.set(id, { id, name: id, state: 'connected' });
            ports.onstatechange();
        }, id);
        const unplug = () => page.evaluate(() => { ports.inputs.delete('piano'); ports.onstatechange(); });
        await connect('piano');
        await connect('other');
        await el('midi-in').selectOption('piano');
        await page.locator('#connection-check > summary').click();
        await fits('connection-check');
        await el('connection-storage').filter({hasText:'Library open'}).waitFor();
        assert.match(await el('connection-in').innerText(), /piano/);
        assert.match(await el('connection-audio').innerText(), /MIDI In monitoring off/);
        await page.evaluate(() => {
            const piano = ports.inputs.get('piano');
            for (const data of [[0x92,60,81],[0x82,60,0]])
                piano.onmidimessage({data,timeStamp:performance.now()});
        });
        await el('connection-note').filter({hasText:/C4.*Ch 3.*81/}).waitFor();
        await unplug();
        await el('connection-note').filter({hasText:/Waiting for MIDI/}).waitFor();
        assert.equal(await el('toolbar-midi').textContent(), 'MIDI offline');
        assert.match(await el('midi-permission-help').innerText(), /Reconnect.*MIDI In/);
        await fits('midi-permission-help');
        await connect('piano');
        assert.equal(await el('midi-in').inputValue(), 'piano');
        assert.equal(await el('toolbar-midi').textContent(), 'MIDI ready');
        assert(await el('midi-permission-help').isHidden());
        await unplug();
        await el('midi-in').selectOption('other');
        assert(await el('midi-permission-help').isHidden());

        // Configure HTTP first, then switch in Settings, without a reload or changing the IP.
        await page.evaluate(() => {
            // Count live helper monitors across switches while retaining the browser's real clock.
            const start = window.setInterval, stop = window.clearInterval;
            window.monitors = new Set();
            window.setInterval = (fn, ms, ...args) => {
                const timer = start(fn, ms, ...args);
                if (ms === WLEDController.healthCheckIntervalMs) monitors.add(timer);
                return timer;
            };
            window.clearInterval = timer => { monitors.delete(timer); stop(timer); };
        });
        const monitors = () => page.evaluate(() => window.monitors.size);
        await page.locator('#settings-led > summary').click();
        await el('led-output-mode').selectOption('wled');
        await el('input-wled-ip').fill(strip);
        await el('input-wled-ip').press('Tab');
        const active = text => el('wled-transport-runtime').filter({ hasText: text }).waitFor();
        const fallback = () => active(/HTTP JSON .*fallback/);
        const ddp = () => active(/^Active: DDP$/);
        const select = mode => el('wled-transport').selectOption(mode);
        const frames = () => sends.filter(p => p === '/json/state').length;
        const verifyHttp = async () => {
            const before = frames();
            const sent = page.waitForResponse(response => response.url() === 'http://' + strip + '/json/state' &&
                response.request().method() === 'POST');
            await el('btn-resend-wled').click();
            await sent;
            assert(frames() > before);
        };
        await verifyHttp();
        page.once('dialog', dialog => dialog.accept());
        await select('ddp');
        await fallback();
        await el('connection-led').filter({hasText:/HTTP JSON.*fallback.*Helper/}).waitFor();
        await fits('connection-check');
        assert.equal(await monitors(), 1);
        await fits('wled-transport-hint');
        assert.match(await el('wled-transport-hint').innerText(), /WLED Helper.*computer/);
        await verifyHttp();
        helperUp = true;
        await ddp();
        await el('connection-led').filter({hasText:/Active: DDP.*Helper: Connected/}).waitFor();
        assert(sends.includes('/api/wled/frame'));
        helperUp = false;
        await fallback();
        await verifyHttp();
        helperUp = true;
        await ddp();
        await select('http-json');
        await active(/^Active: HTTP JSON$/);
        assert.equal(await monitors(), 0);
        await select('ddp');
        await ddp();
        assert.equal(await monitors(), 1);
        await el('led-output-mode').selectOption('none');
        assert.equal(await monitors(), 0);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('#connection-check').open);

        // Open an ordinary local score, then exercise the actual converter and recover.
        const open = file => el('file-input').setInputFiles(file);
        const study = ext => path.join(__dirname, 'fixtures', 'grand-staff-repeat.' + ext);
        await el('btn-scores').click();
        const chooser = page.waitForEvent('filechooser');
        await el('btn-scores-open-file').click();
        await (await chooser).setFiles(study('musicxml'));
        await page.waitForFunction(() => !activeScoreLoads && AppState.currentScoreFileName === 'grand-staff-repeat.musicxml');
        const original = await page.locator('#osmd-container svg').first().elementHandle();
        for (const [name, advice] of [
            ['bad.txt', /Unsupported file type.*MusicXML/],
            ['bad.musicxml', /Could not open bad.musicxml.*fresh MusicXML/],
            ['bad.gp5', /Could not open bad.gp5.*Export MusicXML/]
        ]) {
            await open({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('<invalid-score/>') });
            await el('score-file-hint').filter({ hasText: advice }).waitFor();
            await fits('score-file-hint');
            assert(await original.evaluate(svg => svg.isConnected));
            assert(await el('btn-play').isEnabled());
        }
        await open(study('mid'));
        await page.waitForFunction(() => !activeScoreLoads && !document.querySelector('#score-file-hint').textContent);
        assert.equal(await original.evaluate(svg => svg.isConnected), false);
        assert(await el('btn-play').isEnabled());
        assert.deepEqual(errors, []);
        console.log('First-session MIDI recovery, DDP loss/return, HTTP fallback and file retry passed.');
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
