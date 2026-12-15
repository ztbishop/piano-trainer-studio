// Inspect the production LED buffer and the packets it sends, without a visible simulator.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function testStrip(browser, transport) {
    const page = await browser.newPage({viewport:{width:1280, height:820}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const path = transport === 'ddp' ? '/api/wled/frame' : '/json/state';
    let packet;
    await page.route(/^https?:/, route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.host === '192.0.2.1' || url.host === '127.0.0.1:4818') {
            if (request.method() === 'POST') {
                const payload = request.postDataJSON();
                packet = {path:url.pathname, rgb:url.pathname === '/api/wled/clear'
                    ? Array.from({length:payload.ledCount}, () => [0,0,0])
                    : payload.frame || payload.seg.i};
            }
            return route.fulfill({json:{ok:true},headers:{'Access-Control-Allow-Origin':'*',
                'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
        }
        return url.origin === origin ? route.continue() : route.abort();
    });
    await page.addInitScript(transport => {
        window.piano = {id:'piano',name:'Test keys',state:'connected'};
        Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
            inputs:new Map([['piano',piano]]), outputs:new Map()
        })});
        Object.assign(localStorage,{pt_savedMidiIn:'piano', pt_firstRunIntroSeen:'true',
            pt_playCountInEnabled:'false', pt_ledOutputMode:'wled', pt_wledIp:'192.0.2.1',
            pt_wledTransport:transport, pt_ledCount:'88', pt_ledMasterBrightness:'100',
            pt_ledFuture1Pct:'10', pt_wledTransportWarningAccepted:'true'});
    }, transport);
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await page.waitForFunction(t => piano.onmidimessage && WLEDController.getActiveTransport() === t &&
        AppState.wledConnectionState === 'connected', transport);
    const keys = (notes, down) => page.evaluate(({notes, down}) => {
        for (const note of notes) piano.onmidimessage({
            data:[down ? 0x90 : 0x80, note, down ? 84 : 0], timeStamp:performance.now()
        });
    }, {notes,down});
    const gold = [185,130,25], white = [255,255,255], red = [255,0,0];
    const left = [0,0,255], right = [0,255,0], nextLeft = [0,0,26], nextRight = [0,26,0];
    async function compare(label, pixels, correct = 0, wrong = 0) {
        // Wait for the animation loop to post its last change and the request to settle.
        await page.evaluate(() => new Promise(done =>
            requestAnimationFrame(() => requestAnimationFrame(() => done()))));
        await page.waitForFunction(() => !WLEDController.sending && !WLEDController.pendingHexFrame);
        const state = await page.evaluate(() => ({frame:LedEngine.frame, score:AppState.score}));
        const expected = Array.from({length:88}, (_, i) => pixels[i] || [0,0,0]);
        assert.deepEqual(state.score, {correct,wrong}, label + ' score');
        assert.deepEqual(state.frame, expected, label + ' LED buffer');
        if (Object.keys(pixels).length) assert.equal(packet.path, path, label);
        assert.deepEqual(packet.rgb, expected, label + ' packet');
    }

    await keys([21,60,108],true);
    await compare('endpoints', {0:gold,39:gold,87:gold});
    await keys([21,60,108],false);
    await page.evaluate(() => {setLedCalibrationMode(true);});
    await keys([60],true);
    await keys([60],false);
    await compare('calibration', {39:white});
    await page.click('#btn-led-calibration-right');
    await compare('shifted', {40:white});
    await page.click('#btn-led-calibration-reset-key');
    await page.click('#btn-led-calibration-done');
    await page.evaluate(() => { setLedReverse(true); });
    await keys([21,60,108],true);
    await compare('reverse', {0:gold,48:gold,87:gold});
    await keys([21,60,108],false);
    await page.evaluate(() => { setLedReverse(false); });
    await page.click('#welcome-demo');
    await page.getByText('C Major Chords', {exact:true}).first().click();
    await page.waitForFunction(() => !activeScoreLoads && hasPlayableScore && HandAssignment.ready());
    await page.click('#btn-practice');
    await page.check('#mode-wait');
    await page.click('#btn-practice');
    await page.click('#btn-play');
    await page.waitForFunction(() => AppState.expectedNotes.length===6);
    // Physical positions are zero-based. The C4 shared with the next chord
    // stays green as a present right-hand target, ahead of the dim left preview.
    const chord = {27:left,31:left,34:left,39:right,43:right,46:right,
        32:nextLeft,36:nextLeft,44:nextRight,48:nextRight,51:nextRight};
    await compare('opening chord', chord);
    await keys([73],true);
    await compare('wrong key', {...chord,52:red}, 0,1);
    await keys([73],false);
    await keys([48,64],true);
    await compare('partial chord', {...chord,27:gold,43:gold}, 2,1);
    await keys([48,64],false);
    const remaining = [52,55,60,67];
    await keys(remaining,true);
    await keys(remaining,false);
    assert.equal(await page.evaluate(() => AppState.pressedKeys.size), 0);
    await page.waitForFunction(() => AppState.expectedNotes.some(n=>n.midi===53));
    await compare('next chord', {32:left,36:left,39:left,44:right,48:right,51:right,
        34:nextLeft,38:nextLeft,41:nextLeft,46:nextRight,50:nextRight,53:nextRight}, 6,1);
    await page.click('#btn-play');
    await compare('pause', {}, 6,1);
    await page.click('#btn-reset');
    await compare('reset', {});
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(transport, 'passed calibration, reversal, two-hand chords, preview, wrong and correct input, Pause and Reset.');
}
(async () => {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try { for (const transport of ['http-json','ddp']) await testStrip(browser,transport); }
    finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
