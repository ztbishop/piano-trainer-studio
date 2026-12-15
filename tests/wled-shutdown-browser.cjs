// Exercise the actual renderer and animation loop with captured HTTP and helper requests.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280, height:820}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
            localStorage.setItem('pt_wledIp', '192.0.2.1');
            localStorage.setItem('pt_playCountInEnabled', 'false');
            localStorage.setItem('pt_wledTransportWarningAccepted', 'true');
            const request = window.fetch;
            window.packets = [];
            window.fetch = async (url, options = {}) => {
                const {host, pathname} = new URL(url, location.href);
                if (host !== '192.0.2.1' && host !== '127.0.0.1:4818') return request(url, options);
                if (options.method === 'POST') {
                    const body = JSON.parse(options.body);
                    if (pathname === '/api/wled/clear' && window.failClear) throw Error('Helper disconnected');
                    const pixels = body.frame || body.seg?.i;
                    const lit = pixels?.some(rgb => rgb.some(Boolean)) ?? false;
                    if (lit && window.holdFrame) {
                        window.holdFrame = false;
                        await new Promise(resolve => { window.finishFrame = resolve; });
                    }
                    if (!lit && window.holdClear) {
                        window.holdClear = false;
                        await new Promise(resolve => { window.finishClear = resolve; });
                    }
                    packets.push({pathname, lit, count:body.ledCount ?? pixels.length, repeat:body.repeat});
                }
                return Response.json({ok:true});
            };
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const held = down => page.evaluate(down => {
            for (const note of [21,108]) triggerVirtualKey(note, down, 'midi', 85);
        }, down);
        const output = mode => page.evaluate(value => setLedOutputMode(value), mode);
        const ready = transport => page.waitForFunction(t => WLEDController.getActiveTransport() === t &&
            AppState.wledConnectionState === 'connected' && !WLEDController.sending, transport);
        async function assertDark(label, disabled) {
            // Let the continuously running LED loop attempt another frame after the clear.
            await page.waitForTimeout(300);
            const state = await page.evaluate(() => ({
                last:packets.at(-1), status:AppState.wledConnectionState,
                pending:WLEDController.pendingHexFrame, reconnect:!!WLEDController.reconnectTimer,
                testing:WLEDController.testPatternRunning
            }));
            assert.equal(state.last?.lit, false, label + ' left LEDs lit');
            assert.equal(state.last.count, 88);
            assert.equal(state.pending, null);
            assert.equal(state.testing, false);
            if (disabled) {
                assert.equal(state.status, 'none');
                assert.equal(state.reconnect, false);
            }
            return state.last;
        }
        for (const transport of ['http-json','ddp']) {
            await page.evaluate(t => { AppState.wledTransport = t; }, transport);
            const frame = transport === 'ddp' ? '/api/wled/frame' : '/json/state';
            for (const next of ['none','midi']) {
                await output('wled');
                await ready(transport);
                await page.evaluate(() => { packets.length = 0; });
                await held(true);
                await page.waitForFunction(path => packets.at(-1)?.lit && packets.at(-1).pathname === path, frame);
                await output(next);
                const last = await assertDark(transport + ' to ' + next, true);
                assert.equal(last.pathname, transport === 'ddp' ? '/api/wled/clear' : '/json/state');
                if (transport === 'ddp') assert.equal(last.repeat, 2);
                await held(false);
            }
            await output('wled');
            await ready(transport);
            await page.evaluate(() => { window.holdFrame = true; window.finishFrame = null; });
            await held(true);
            await page.waitForFunction(() => !!window.finishFrame);
            await page.evaluate(() => {
                window.failClear = true;
                setLedOutputMode('none');
                window.finishFrame();
            });
            assert.equal((await assertDark('delayed ' + transport, true)).pathname, '/json/state');
            await held(false);
            await page.evaluate(() => { window.failClear = false; });

            // The previous shutdown may finish after the user re-enables the strip.
            await output('wled');
            await ready(transport);
            await held(true);
            await page.waitForFunction(() => packets.at(-1)?.lit && !WLEDController.sending);
            await page.evaluate(() => { window.holdClear = true; window.finishClear = null; });
            await output('none');
            await page.waitForFunction(() => !!window.finishClear);
            await page.evaluate(() => { packets.length = 0; });
            await output('wled');
            await ready(transport);
            await page.waitForFunction(() => packets.at(-1)?.lit && !WLEDController.sending);
            await page.evaluate(() => { packets.length = 0; window.finishClear(); });
            await page.waitForFunction(() => packets.length > 1 && !packets[0].lit && packets.at(-1).lit);
            await held(false);
            await output('none');
        }
        await page.locator('#file-input').setInputFiles(path.join(__dirname,'fixtures','grand-staff-repeat.musicxml'));
        await page.waitForFunction(() => !activeScoreLoads && hasPlayableScore);
        await page.click('#btn-practice');
        await page.check('#mode-wait');
        await page.click('#btn-practice');
        for (const transport of ['http-json','ddp']) {
            await page.evaluate(t => { AppState.wledTransport = t; }, transport);
            await output('wled');
            await ready(transport);
            for (const action of ['btn-play','btn-reset']) {
                await page.click('#btn-reset');
                await page.click('#btn-play');
                await page.waitForFunction(() => AppState.expectedNotes.length > 0);
                await held(true);
                await page.waitForFunction(() => packets.at(-1)?.lit);
                await page.click('#' + action);
                await assertDark(transport + ' ' + action, false);
                assert(await page.evaluate(() => !AppState.isPlaying && !LedEngine.frame.flat().some(Boolean)));
                await held(false);
            }
            // A test packet may still be travelling when Stop Test is clicked.
            const testButton = page.locator('#btn-test-wled');
            await page.evaluate(() => {
                packets.length = 0;
                window.holdFrame = true;
                window.finishFrame = null;
            });
            await testButton.dispatchEvent('click');
            await page.waitForFunction(() => !!window.finishFrame);
            assert.equal(await testButton.textContent(), 'Stop Test');
            await testButton.dispatchEvent('click');
            await page.waitForTimeout(150);
            await page.evaluate(() => window.finishFrame());
            await assertDark(transport + ' manual Stop Test', false);
            assert(await page.evaluate(() => packets.some(p => p.lit)));
            assert.equal(await testButton.textContent(), 'Test LED Strip');

            await held(true);
            await page.waitForFunction(() => packets.at(-1)?.lit && !WLEDController.sending);
            await page.evaluate(() => {
                packets.length = 0;
                window.patternDone = WLEDController.testPattern();
            });
            await page.waitForFunction(() => packets.some(p => p.lit));
            await held(false);
            await page.evaluate(() => window.patternDone);
            await assertDark(transport + ' released keys during test', false);

            await page.evaluate(() => { packets.length = 0; void WLEDController.testPattern(); });
            await page.waitForFunction(() => packets.some(p => p.lit));
            await output('none');
            await assertDark(transport + ' strip test', true);
        }
        assert.deepEqual(errors, []);
        console.log('HTTP and DDP output changes, late frames, helper loss, held-key Pause/Reset and strip-test cancellation passed.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
