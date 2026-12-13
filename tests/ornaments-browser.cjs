// Exercise the actual OSMD iterator and MIDI grading path in isolated Chrome.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function note(step, {grace, voice=1, chord, trill, mark='', length=1}={}) {
    return '<note>' + (grace?'<grace/>':'') + (chord?'<chord/>':'') +
        '<pitch><step>'+step+'</step><octave>4</octave></pitch>' +
        (grace?'':'<duration>'+length+'</duration>') + '<voice>'+voice+'</voice><type>' +
        (grace?'eighth':length===2?'half':'quarter') + '</type>' +
        (trill?'<notations><ornaments><trill-mark '+trill+' />'+mark+'</ornaments></notations>':'') + '</note>';
}
const score = content => '<?xml version="1.0"?><score-partwise version="4.0"><part-list>' +
    '<score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">' +
    '<measure number="1"><attributes><divisions>1</divisions><key><fifths>1</fifths></key>' +
    '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' +
    '<direction><direction-type><words>Andante</words></direction-type><sound tempo="90"/></direction>' +
    content + '</measure></part></score-partwise>';
const study = score(note('D',{grace:true}) + note('E',{grace:true}) +
    note('F',{trill:'placement="above"'}) + note('A') +
    note('E',{trill:'placement="above"'}) + note('G'));
const voices = score(note('D',{grace:true}) + note('C',{length:2}) +
    note('E',{length:2,chord:true,trill:'placement="above"',mark:'<accidental-mark placement="above">natural</accidental-mark>'}) +
    note('F',{trill:'trill-step="half"'}) + note('B') + '<backup><duration>4</duration></backup>' +
    note('D',{voice:2}) + note('A',{voice:2}) + note('D',{voice:2,length:2}));

(async()=>{
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const p = await browser.newPage();
        const errors = [];
        p.on('pageerror',e=>errors.push(e.message));
        await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
        await p.addInitScript(()=>{
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await p.goto(origin);
        await p.evaluate(()=>window.__PT_READY__);
        async function load(name, xml) {
            await p.locator('#file-input').setInputFiles({name,mimeType:'application/xml',buffer:Buffer.from(xml)});
            await p.waitForFunction(n=>AppState.currentScoreFileName===n && !activeScoreLoads,name);
        }
        async function start(mode) {
            await p.locator('#btn-reset').click();
            await p.locator('#mode-'+mode).evaluate(el=>el.click());
            await p.locator('#btn-play').click();
            await p.waitForFunction(()=>AppState.isPlaying && !AppState.countInActive && AppState.expectedNotes.length);
        }
        const at = beat => p.waitForFunction(t=>AppState.currentExpectedContext?.timestamp===t,beat/4,{timeout:4500});
        const keys = (...midis) => p.evaluate(notes=>{
            for (const n of notes) {
                triggerVirtualKey(n,true,'midi');
                triggerVirtualKey(n,false,'midi');
            }
            return [AppState.score.correct, AppState.score.wrong];
        },midis);
        const targets = () => p.evaluate(()=>AppState.expectedNotes.filter(n=>!n.hit).map(n=>n.midi).sort());
        await load('ornaments.musicxml',study);
        assert.deepEqual(await p.evaluate(async()=>{
            const {writtenAttacks} = await import('./js/pdf-written-beats.js');
            return [writtenAttacks(1).attacks.map(a=>a.notes.length),
                ensureLedPreviewTimelineBuilt().map(e=>e.notes.map(n=>n.midi))];
        }),[[1,1,1,1],[[65],[69],[64],[67]]]);
        for (const mode of ['wait','follow','realtime']) {
            await start(mode);
            assert.deepEqual(await targets(),[65]);
            assert.deepEqual(await p.evaluate(()=>{
                // Neither a grace nor an upper-neighbor start can turn the
                // PDF green, reserve the later E, or satisfy the main F.
                for (const n of [62,64,67]) triggerVirtualKey(n,true,'midi');
                const result = [AppState.heldCorrectNotes.size,AppState.earlyGraceReservations.size,
                    AppState.correctFeedbackHistory.length,AppState.expectedNotes[0].hit,AppState.score.wrong];
                for (const n of [62,64,67]) triggerVirtualKey(n,false,'midi');
                return result;
            }),[0,0,0,false,0],mode);
            assert.deepEqual(await keys(65,67,65),[1,0]);
            await at(1);
            if (mode==='wait') assert.deepEqual(await keys(67,65),[1,0]);
            assert.deepEqual(await keys(69),[2,0]);
            await at(2);
            assert.deepEqual(await keys(64,66,64),[3,0],mode+' E trill uses F sharp in G major');
            await at(3);
            assert.deepEqual(await keys(67),[4,0]);
            await p.waitForFunction(()=>!AppState.isPlaying);
            assert.deepEqual(await keys(),[4,0]);
        }
        await start('wait');
        assert.deepEqual(await keys(65),[1,0],'omit both graces and the trill');
        await at(1);
        assert.deepEqual(await keys(65,66),[1,2],'unprompted reattack and wrong semitone during the tail');
        await p.waitForFunction(()=>performance.now()>AppState.currentExpectedContext.trills[0].waitUntil);
        assert.deepEqual(await keys(67),[1,3],'no permanent permission for the neighbor');
        await p.locator('#btn-reset').click();
        await load('voices.musicxml',voices);
        await start('wait');
        assert.deepEqual(await targets(),[60,62,64]);
        assert.deepEqual(await keys(62,60,65),[2,0],'grace pitch required by simultaneous voice');
        assert.deepEqual(await targets(),[64]);
        assert.deepEqual(await keys(64),[3,0]);
        await at(1);
        assert.deepEqual(await keys(65,64,69),[4,0],'trill continues over a shorter voice');
        await at(2);
        assert.deepEqual(await targets(),[62,65]);
        assert.deepEqual(await keys(62,65,66,65),[6,0],'explicit half-step trill');
        await at(3);
        assert.deepEqual(await keys(71),[7,0]);
        await p.waitForFunction(()=>!AppState.isPlaying);
        await load('unison.musicxml',score(note('F',{trill:'trill-step="unison"'}) +
            note('A') + note('C') + note('D')));
        await start('wait');
        assert.deepEqual(await keys(67),[0,1],'a unison does not excuse a neighboring pitch');
        assert.deepEqual(await targets(),[65]);
        await p.locator('#btn-reset').click();
        await load('loop.musicxml',score(note('B') + note('D',{grace:true}) + note('C') +
            note('D') + note('F',{trill:'placement="above"'})));
        await p.evaluate(()=>{
            document.getElementById('check-looper').click();
            const count = document.getElementById('check-loop-countin');
            if (count.checked) count.click();
        });
        await start('wait');
        await keys(71);
        await at(1);
        assert.deepEqual(await keys(62,60),[2,0]);
        await at(2);
        assert.deepEqual(await targets(),[62],'a played grace does not replace the next written D');
        await keys(62);
        await at(3);
        assert.deepEqual(await keys(65,67),[4,0]);
        await at(0);
        assert.deepEqual(await keys(65,67),[0,2],'trill expires across a loop restart');
        assert.deepEqual(errors,[]);
        console.log('Grace and trill grading passed in Wait, Follow and Realtime, including PDF targets and simultaneous voices.');
    } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
