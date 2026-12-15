// Compare the pre-fix and current browser app using the same timestamped input.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const bars = [['C','E'],['C','D'],['G']];
const xml = '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P"><part-name>Piano</part-name></score-part></part-list><part id="P">' +
    bars.map((pitches,i) => '<measure number="' + (i+1) + '">' + (i ? '' :
        '<attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><words>Moderato</words></direction-type><sound tempo="120"/></direction>') +
        pitches.map((p,j) => '<note>' + (j ? '<chord/>' : '') + '<pitch><step>' + p + '</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>').join('') + '</measure>').join('') +
    '</part></score-partwise>';

function player() {
    const now = () => performance.timeOrigin + performance.now();
    onmessage = ({data:{boundary, late}}) => {
        setTimeout(() => {
            postMessage(now());
        }, Math.max(0,boundary + (late ? 15 : -55) - now()));
    };
    postMessage('ready');
}

async function trial(browser, originals, scenario) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.route(/^https?:/, r => {
            const u = new URL(r.request().url());
            if (u.origin !== origin) return r.abort();
            const file = u.pathname.slice(1) || 'index.html';
            if (!originals?.has(file)) return r.continue();
            const body = execFileSync('git',['show','adb0c69:' + file]);
            const contentType = file === 'index.html' ? 'text/html' :
                file === 'style.css' ? 'text/css' : 'application/javascript';
            return r.fulfill({body,contentType});
        });
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_savedMidiIn','probe');
            window.input = {id:'probe',name:'Probe',type:'input',state:'connected'};
            Object.defineProperty(navigator,'requestMIDIAccess',{value: async () => ({inputs:new Map([['probe',input]]),outputs:new Map()})});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => typeof window.input.onmidimessage === 'function');
        await page.locator('#file-input').setInputFiles({name:'stall.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)});
        await page.waitForFunction(() => AppState.currentScoreFileName === 'stall.musicxml');
        await page.locator('#btn-practice').click();
        await page.locator('#mode-realtime').check();
        if (!originals) await page.locator('#practice-feedback > summary').click();
        await page.locator('#check-feedback').setChecked(true);
        await page.evaluate(async ({code,scenario}) => {
            const url = URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
            const worker = new Worker(url);
            await new Promise(resolve => { worker.onmessage = resolve; });
            URL.revokeObjectURL(url);
            const schedule = schedulePlaybackTimeout;
            let boundary, stallStart, stallEnd;
            // Exercise the adverse task order deterministically: the playback task
            // occupies the main thread across its deadline, then advances normally.
            // The independent player posts immediately during that CPU work.
            schedulePlaybackTimeout = function(callback, delay) {
                if (boundary || AppState.currentExpectedContext?.measureIndex !== 0 || !callback.toString().includes('processMissedNotes')) {
                    return schedule(callback,delay);
                }
                boundary = performance.now() + delay;
                worker.postMessage({boundary:performance.timeOrigin + boundary, late:scenario === 'late'});
                return schedule(() => {
                    stallStart = performance.now();
                    const duration = scenario === 'expired' ? 300 : 150;
                    while (performance.now() < stallStart + duration) { /* Controlled main-thread stall. */ }
                    stallEnd = performance.now();
                    callback();
                }, delay - 90);
            };
            worker.onmessage = ({data}) => {
                const attack = data - performance.timeOrigin;
                const handled = performance.now();
                const bar = AppState.currentExpectedContext.measureIndex + 1;
                const before = {...AppState.score};
                const visibleReds = () => document.querySelectorAll('#pt-feedback-group circle[fill^="rgba(231,"]').length;
                const redsBefore = visibleReds();
                const notes = scenario === 'late' ? [64] : [60,64,60];
                for (const midi of notes) {
                    const stamp = scenario === 'unstamped' ? undefined : attack;
                    input.onmidimessage({data:[144,midi,90], timeStamp:stamp});
                    input.onmidimessage({data:[128,midi,0], timeStamp:stamp});
                }
                const hit = AppState.expectedNotes.filter(n => n.hit).map(n => n.midi);
                const redsAfter = visibleReds();
                pausePlaybackFromToolbar();
                window.stallResult = {bar,before,after:{...AppState.score},hit,redsBefore,redsAfter,delay:handled-attack,
                    attackOffset:attack-boundary,stall:stallEnd-stallStart,during:attack>=stallStart && attack<=stallEnd,
                    firstBarReds:AppState.releasedIncorrectFeedback.filter(m=>m.measureIndex===0).length};
                worker.terminate();
            };
        }, {code:'('+player.toString()+')()',scenario});
        await page.locator('#btn-play').click();
        await page.waitForFunction(() => window.stallResult);
        assert.deepEqual(errors, []);
        const r = await page.evaluate(() => window.stallResult);
        console.log(originals ? 'before' : 'after',scenario,JSON.stringify(r));
        assert.equal(r.bar,2);
        assert(r.during && r.stall >= 149 && r.delay > 0);
        assert.equal(r.delay > 200,scenario === 'expired');
        assert.equal(r.attackOffset < 0, scenario !== 'late');
        assert.deepEqual(r.before,{correct:0,wrong:2});
        if (!originals && scenario === 'on-time') {
            assert.deepEqual(await page.evaluate(()=>[PracticeHistory.missed, PracticeHistory.reviewMeasures()]),[0,[]]);
            assert.equal(r.redsBefore,2);
            assert.equal(r.redsAfter,0);
            assert.deepEqual(r.after,{correct:2,wrong:0});
            assert.deepEqual(r.hit,[]);
            assert.equal(r.firstBarReds,0);
        } else {
            assert.equal(r.firstBarReds,2);
            assert(r.after.wrong >= 2);
            assert.deepEqual(r.hit,scenario === 'late' ? [] : [60]);
        }
    } finally { await page.close(); }
}

(async () => {
    // The old core expects its own menu elements. Mixing current HTML and old
    // scripts can fail before the score loads, long before the simulated stall.
    const originals = new Set(execFileSync('git',['ls-tree','-r','--name-only','adb0c69','--',
        'index.html','style.css','js'],{encoding:'utf8'}).trim().split(/\r?\n/));
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        await trial(browser,originals,'on-time');
        for (const scenario of ['on-time','late','unstamped','expired']) await trial(browser,null,scenario);
    } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
