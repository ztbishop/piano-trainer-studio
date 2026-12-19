// Real OSMD columns and registered Web MIDI input. Step the Realtime clock
// synchronously so a busy browser cannot move attacks across a 1 ms boundary.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function score(first, second, type, bpm, variant) {
    const duration = {half:8, quarter:4, '16th':1}[type];
    const pitch = step => step === 'rest' ? '<rest/>' :
        '<pitch><step>' + step + '</step><octave>4</octave></pitch>';
    const note = (step, position) => {
        const hidden = variant === 'hidden' && position === 'start';
        const tie = variant === 'tie' && position;
        return '<note' + (hidden ? ' print-object="no"' : '') + '>' + pitch(step) +
            '<duration>' + duration + '</duration>' + (tie ? '<tie type="' + tie + '"/>' : '') +
            '<type>' + type + '</type>' +
            (tie ? '<notations><tied type="' + tie + '"/></notations>' : '') + '</note>';
    };
    const grace = variant === 'grace' ? '<note><grace/>' + pitch(second) + '<type>eighth</type></note>' : '';
    return '<score-partwise version="4.0"><part-list><score-part id="P"><part-name>Piano</part-name>' +
        '</score-part></part-list><part id="P"><measure number="1"><attributes><divisions>4</divisions>' +
        '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>' +
        '</attributes><direction><direction-type><words>Study</words></direction-type><sound tempo="' + bpm +
        '"/></direction>' + note(first,'start') + grace + note(second,'stop') + note('rest').repeat(16 / duration - 2) +
        '</measure></part></score-partwise>';
}

function setup() {
    for (const [key,value] of Object.entries({pt_firstRunIntroSeen:true, pt_trainerMode:'realtime',
        pt_playCountInEnabled:false, pt_savedMidiIn:'keys'})) localStorage.setItem(key, String(value));
    const keys = window.keys = {id:'keys', name:'Test piano', type:'input', state:'connected'};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map([['keys',keys]]), outputs:new Map()
    })});
}

function replay({lead, pitch, age=0, first=true, hold=false, loop=false, speed=1}) {
    resetPlaybackForLoadedScore();
    osmd.cursor.reset();
    AppState.practice.left = AppState.practice.right = true;
    AppState.speedPercent = speed;
    AppState.isPlaying = true;
    let now = 10000;
    Object.defineProperty(performance,'now',{configurable:true, value:() => now});
    const send = (status,midi,at=now) => keys.onmidimessage({
        data:Uint8Array.of(status,midi,90), timeStamp:at
    });
    try {
        playbackLoop(true);
        const ctx = AppState.currentExpectedContext;
        if (first) {
            send(144,60);
            if (!hold) send(128,60);
        }
        if (loop) ctx.loopBoundary = true;
        if (pitch != null) {
            now = ctx.inputEnd - lead + age;
            send(144,pitch,now-age);
            send(128,pitch);
        }
        const reserved = AppState.earlyGraceReservations.get(pitch)?.allowTapCarry === true;
        now = ctx.inputEnd;
        processMissedNotes();
        playbackLoop(true);
        if (hold) send(128,60);
        const hit = AppState.expectedNotes.filter(n => n.hit).map(n => n.midi);
        processMissedNotes();
        return {ms:Math.round(ctx.inputEnd-ctx.inputStart), reserved, hit,
            correct:AppState.score.correct, wrong:AppState.score.wrong,
            pending:AppState.earlyGraceReservations.size};
    } finally {
        delete performance.now;
        resetPlaybackForLoadedScore();
    }
}

(async () => {
    const browser = await chromium.launch({headless:true,channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({serviceWorkers:'block'});
        await page.addInitScript(setup);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        async function load(first, second, type='quarter', bpm=120, variant) {
            await page.evaluate(async xml => {
                await loadScoreIntoApp(xml,{fileName:'timing.musicxml',fileType:'musicxml',notifyOnError:false});
                if (!hasPlayableScore || AppState.mode !== 'realtime' || !keys.onmidimessage) throw Error('Setup failed');
                for (const key in AppState.audioEnabled) AppState.audioEnabled[key] = false;
            }, score(first,second,type,bpm,variant));
        }
        let count = 0;
        async function check(label, input, ms, hit, correct, wrong) {
            assert.deepEqual(await page.evaluate(replay,input),
                {ms,reserved:!!hit.length,hit,correct,wrong,pending:0},label);
            count++;
        }
        await load('C','C');
        await check('50 ms tap', {pitch:60,lead:50}, 500,[60],2,0);
        await check('51 ms is outside', {pitch:60,lead:51}, 500,[],1,1);
        await check('receipt time beats delivery', {pitch:60,lead:55,age:45}, 500,[],1,1);
        await check('hold alone', {hold:true}, 500,[],1,1);
        await check('current pitch wins', {first:false,pitch:60,lead:35}, 500,[],1,1);
        await check('wrong key and missed repeat', {pitch:61,lead:35}, 500,[],1,2);
        await check('no tap into a loop restart', {pitch:60,lead:35,loop:true}, 500,[],1,1);
        await load('C','D');
        await check('short released tap', {pitch:62,lead:35}, 500,[62],2,0);
        await check('earlier taps still require holding', {pitch:62,lead:60}, 500,[],1,1);
        await load('C','D','half');
        await check('after a half note', {pitch:62,lead:35}, 1000,[62],2,0);
        await check('long gap outside allowance', {pitch:62,lead:51}, 1000,[],1,2);
        await load('rest','D','half');
        await check('after a half rest', {first:false,pitch:62,lead:35}, 1000,[62],1,0);
        await load('C','C','16th',150);
        await check('40% limit', {pitch:60,lead:40}, 100,[60],2,0);
        await check('outside 40%', {pitch:60,lead:41}, 100,[],1,1);
        await check('slower playback restores 50 ms', {pitch:60,lead:50,speed:0.5}, 200,[60],2,0);
        await load('C','C','quarter',120,'tie');
        await check('tie continuation is not an attack', {pitch:60,lead:35}, 500,[],1,0);
        await load('D','D','quarter',120,'hidden');
        await check('hidden pitch cannot satisfy the next D', {first:false,pitch:62,lead:35}, 500,[],0,1);
        await load('C','D','quarter',120,'grace');
        await check('grace cannot satisfy its principal', {pitch:62,lead:35}, 500,[],1,1);
        console.log(count + ' Realtime early attack cases passed.');
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode=1; });
