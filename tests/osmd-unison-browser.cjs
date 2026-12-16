// Compare grouping, match priority and live MIDI credit. Optional PT_CONTROL_ORIGIN
// points at main. All instruments and inputs are generated in disposable profiles.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const control = process.env.PT_CONTROL_ORIGIN;

// The original probe is an A4/B4 double-dotted chord on staff 1, against
// A4 on staff 2. Vary the shared pitch, chord member, stem and chord staff.
const original = {lower:5,member:0,stem:'up',chordStaff:1,dots:2};
const midi = [60,62,64,65,67,69,71,72,74];
function study({lower,member,stem,chordStaff,dots}, layout, number) {
    const duration = [4,6,7][dots];
    function note(i, staff, chord = false) {
        const onOne = layout === 'voices';
        const pitch = '<step>' + 'CDEFGAB'[i%7] + '</step><octave>' + (i < 7 ? 4 : 5) + '</octave>';
        return '<note>' + (chord ? '<chord/>' : '') + '<pitch>' + pitch + '</pitch><duration>' + duration +
            '</duration><voice>' + (layout === 'parts' ? 1 : staff) + '</voice><type>quarter</type>' +
            '<dot/>'.repeat(dots) + '<stem>' + (staff === chordStaff ? stem : onOne ? 'down' : 'up') +
            '</stem><staff>' + (layout === 'piano' ? staff : 1) + '</staff></note>';
    }
    function line(staff) {
        return (chordStaff === staff ? note(lower,staff) + note(lower+1,staff,true)
            : note(lower+member,staff)) + '<note><rest/><duration>' + (8-duration) +
            '</duration><voice>' + (layout === 'parts' ? 1 : staff) + '</voice><type>' +
            ['quarter','eighth','16th'][dots] + '</type><staff>' + (layout === 'piano' ? staff : 1) + '</staff></note>';
    }
    const clef = id => '<clef number="' + id + '"><sign>G</sign><line>2</line></clef>';
    const attrs = '<attributes><divisions>4</divisions><time><beats>2</beats><beat-type>4</beat-type></time>' +
        (layout === 'piano' ? '<staves>2</staves>' + clef(1) + clef(2) : clef(1)) + '</attributes>';
    const bar = notes => '<measure number="' + number + '">' + (number === 1 ? attrs : '') + notes + '</measure>';
    return layout === 'parts' ? [bar(line(1)),bar(line(2))] :
        [bar(line(1) + '<backup><duration>8</duration></backup>' + line(2))];
}

function score(cases,layout) {
    const bars = cases.map((c,i) => study(c,layout,i+1));
    const ids = layout === 'parts' ? ['Upper','Lower'] : ['Piano'];
    return '<?xml version="1.0"?><score-partwise version="4.0"><part-list>' +
        ids.map(id => '<score-part id="' + id + '"><part-name>' + id + '</part-name></score-part>').join('') +
        '</part-list>' + ids.map((id,i) => '<part id="' + id + '">' + bars.map(b => b[i]).join('') +
            '</part>').join('') + '</score-partwise>';
}

async function open(browser,url,mode,errors,archived=false) {
    assert(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
    const page = await browser.newPage({viewport:{width:1100,height:900}});
    page.on('pageerror', e => errors.push(e.message));
    await page.route(/^https?:/,r => new URL(r.request().url()).origin === url ? r.continue() : r.abort());
    if (archived) {
        const path = require('node:path').join(__dirname,'../assets/js/OSMD - old versions/_1.9.7_opensheetmusicdisplay.min.js');
        await page.route('**/opensheetmusicdisplay.min.js*',r=>r.fulfill({path,contentType:'application/javascript'}));
    }
    await page.addInitScript(mode => {
        localStorage.setItem('pt_firstRunIntroSeen','true');
        localStorage.setItem('pt_trainerMode',mode);
        localStorage.setItem('pt_pianoQuality','standard');
        localStorage.setItem('pt_playCountInEnabled','false');
        localStorage.setItem('pt_savedMidiIn','keys');
        const keys = {id:'keys',name:'Test piano',type:'input',state:'connected'};
        Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
            inputs:new Map([['keys',keys]]),outputs:new Map()
        })});
        window.keyEvent = (status,pitch,channel=0) => keys.onmidimessage({
            data:Uint8Array.of(status+channel,pitch,90),timeStamp:performance.now()
        });
        window.sendKey = (pitch,channel=0) => {
            keyEvent(144,pitch,channel);
            keyEvent(128,pitch,channel);
        };
    }, mode);
    await page.goto(url);
    await page.evaluate(() => window.__PT_READY__);
    return page;
}

function matrix() {
    const cases = [];
    for (let lower=0;lower<8;lower++) for (const dots of [0,1,2]) {
        cases.push({lower,member:0,dots,chordStaff:0,stem:'up'});
        for (const stem of ['up','down']) for (const chordStaff of [1,2]) for (const member of [0,1]) {
            cases.push({lower,member,dots,chordStaff,stem});
        }
    }
    return cases;
}

async function scan(page, layout, cases, zoom) {
    const rows = await page.evaluate(async ({xml,pitches,zoom}) => {
        if (xml) await loadScoreIntoApp(xml,{fileName:'unisons.musicxml',notifyOnError:false});
        if (!hasPlayableScore || !HandAssignment.ready()) throw Error('Missing study');
        if (zoom !== 100) applyZoom(zoom,{save:false});
        osmd.cursor.reset();
        osmd.cursor.show();
        const it = osmd.cursor.Iterator, rows = [];
        while (!it.EndReached) {
            const index = it.CurrentMeasureIndex;
            if (rows.length === index) {
                osmd.cursor.update();
                buildExpectedNotesFromEntries(it.CurrentVoiceEntries,index,it.currentTimeStamp.RealValue);
                const pitch = pitches[index];
                const same = AppState.expectedNotes.filter(n => n.midi === pitch);
                const first = findExpectedMatchForMidi(pitch);
                rows.push({pitch,keys:AppState.expectedNotes.length,first:first?.staffId,x:getCursorSvgX(),
                    targets:same.map(n=>{
                        const g = getGraphicalNote(n.sourceNotes[0],index,n.staffId-1);
                        const box = g.getNoteheadSVGs()[g.vfnoteIndex].getBoundingClientRect();
                        const head = GeometryEngine.clientPointToSvg(box.x+box.width/2,box.y+box.height/2);
                        return {staff:n.staffId,x:n.anchor?.x,dx:n.anchor?.x-head.x,
                            dy:n.anchor?.y-head.y,sources:n.sourceNotes.length};
                    })});
            }
            it.moveToNext();
        }
        return rows;
    },{xml:zoom === 100 ? score(cases,layout) : null,pitches:cases.map(c=>midi[c.lower+c.member]),zoom});
    assert.equal(rows.length,cases.length);
    rows.forEach((row,i) => {
        const label = JSON.stringify({layout,zoom,study:cases[i],row});
        assert.equal(row.targets.length,layout === 'parts' ? 2 : 1,label);
        assert.equal(row.targets.reduce((n,t)=>n+t.sources,0),2,label);
        assert.equal(row.keys,row.targets.length + Number(!!cases[i].chordStaff),label);
        assert(row.first && Number.isFinite(row.x) && row.targets.every(t=>Number.isFinite(t.x) && Number.isFinite(t.dx)),label);
    });
    return rows;
}

// Hold the B until after the A press so we can inspect the live Wait target.
// In Realtime let the deadline pass to inspect the actual missed-note review.
async function play(browser,url,{layout,mode='wait',hand='both',sameHand=false,early=false,omit=false}) {
    const errors = [];
    const page = await open(browser,url,mode,errors);
    const lead = {...original,lower:4,dots:0,chordStaff:0};
    const xml = score(early ? [lead,original] : [original],layout);
    await page.evaluate(async ({xml,hand,sameHand,early}) => {
        await loadScoreIntoApp(xml,{fileName:'A4.musicxml',notifyOnError:false});
        if (sameHand) {
            const draft = HandAssignment.beginPreview();
            draft.assign(2,'right');
            draft.commit();
            if (HandAssignment.roleForStaff(2) !== 'right') throw Error('Missing hand assignment');
        }
        getCurrentModeSettings().practice = {left:hand!=='right',right:hand!=='left'};
        syncActiveHandStateFromMode();
        if (early) seekCompanionVisit(1); // Rest one quarter before the target.
    },{xml,hand,sameHand,early});
    await page.locator('#btn-play').click();
    let reserved;
    if (early) {
        await page.waitForFunction(() => AppState.currentExpectedContext?.timestamp === 0.25);
        reserved = await page.evaluate(() => {
            keyEvent(144,69);
            if (AppState.mode==='follow') keyEvent(128,69);
            return AppState.earlyGraceReservations.get(69);
        });
        assert.equal(reserved?.measureIndex,1);
    }
    await page.waitForFunction(() => AppState.isPlaying && AppState.expectedNotes.some(n=>n.midi===69));
    const result = await page.evaluate(({early,omit}) => {
        const group = AppState.expectedNotes;
        const shared = group.filter(n=>n.midi===69);
        if (early && AppState.mode==='realtime') keyEvent(128,69);
        if (!early && !omit) sendKey(69);
        const hits = shared.filter(n=>n.hit).map(n=>n.staffId);
        const greens = AppState.correctFeedbackHistory.filter(m=>m.midi===69).map(m=>m.staffId);
        if (group.some(n=>n.midi===71)) sendKey(71);
        const waiting = AppState.mode!=='realtime' && !!findExpectedMatchForMidi(69);
        const beforeSecond = {...AppState.score};
        if (waiting) sendKey(69);
        return {count:shared.length,sources:shared.map(n=>n.sourceNotes.length),hits,greens,waiting,beforeSecond,
            score:{...AppState.score},remaining:AppState.earlyGraceReservations.size};
    },{early,omit});
    if (mode === 'realtime' || early) {
        await page.waitForFunction(at => !AppState.isPlaying || AppState.currentExpectedContext?.timestamp > at,
            early ? 0.5 : 0);
    }
    if (mode === 'realtime') {
        const review = await page.evaluate(() => {
            if (AppState.isPlaying) pausePlaybackFromToolbar();
            return {misses:AppState.releasedIncorrectFeedback.filter(m=>m.midi===69).map(m=>m.staffId),
                score:{...AppState.score}};
        });
        Object.assign(result,review);
    }
    await page.close();
    assert.deepEqual(errors,[]);
    if (early) assert(result.hits.includes(reserved.staffId),'Lost the reserved staff');
    return result;
}

async function live(browser,url,isControl=false) {
    const voices = await play(browser,url,{layout:'voices'});
    assert.deepEqual(voices.sources,[2]);
    assert.deepEqual(voices.score,{correct:2,wrong:0}); // shared A4, B4
    for (const layout of ['piano','parts']) {
        const piano = layout==='piano';
        const hit = await play(browser,url,{layout});
        const [first] = hit.hits;
        assert.deepEqual(hit.sources,piano ? [2] : [1,1]);
        assert.equal(hit.hits.length,1);
        assert.deepEqual(hit.greens,piano ? [1,2] : [first]);
        assert.equal(hit.waiting,!piano);
        assert.deepEqual(hit.score,{correct:piano ? 2 : 3,wrong:0});
        for (const hand of ['left','right']) {
            const one = await play(browser,url,{layout,hand});
            assert.deepEqual(one.sources,[1]);
            assert.deepEqual(one.hits,[hand==='left' ? 2 : 1]);
            assert.deepEqual(one.score,{correct:hand==='left' ? 1 : 2,wrong:0});
        }
        const same = await play(browser,url,{layout,hand:'right',sameHand:true});
        assert.deepEqual(same.sources,[1,1]);
        assert(same.waiting && same.hits.length===1);
        assert.deepEqual(same.score,{correct:3,wrong:0});
        const review = await play(browser,url,{layout,mode:'realtime'});
        assert.deepEqual(review.hits,[first]);
        assert.deepEqual(review.misses,piano ? [] : [3-first]);
        assert.deepEqual(review.score,{correct:2,wrong:piano ? 0 : 1});
        const omit = await play(browser,url,{layout,mode:'realtime',omit:true});
        assert.deepEqual(omit.misses,[1,2]);
        assert.deepEqual(omit.score,{correct:1,wrong:piano ? 1 : 2});
        console.log(url,layout,{first,greens:hit.greens,waitForSecond:hit.waiting,misses:review.misses});
        for (const mode of ['realtime','follow']) for (const sameHand of [false,true]) {
            const hand = sameHand || mode==='follow' ? 'right' : 'both';
            const carried = await play(browser,url,{layout,mode,early:true,sameHand,hand});
            const independent = sameHand || (!piano && hand==='both');
            assert.equal(carried.count,independent ? 2 : 1);
            assert.equal(carried.remaining,0);
            const label = JSON.stringify({url,layout,mode,sameHand,carried});
            if (isControl && independent && carried.hits.length===2) {
                console.log('Control reproduced duplicate early credit',label);
                continue;
            }
            assert.equal(carried.hits.length,1,label);
            assert.deepEqual(carried.beforeSecond,{correct:2,wrong:0},label); // includes B4
            assert.deepEqual(carried.greens,piano && hand==='both' ? [1,2] : carried.hits,label);
            if (mode==='realtime') {
                assert.deepEqual(carried.misses,independent ? [3-carried.hits[0]] : [],label);
                assert.deepEqual(carried.score,{correct:2,wrong:independent ? 1 : 0},label);
            } else {
                assert.equal(carried.waiting,independent,label);
                assert.deepEqual(carried.score,{correct:independent ? 3 : 2,wrong:0},label);
            }
        }
    }
}

async function sweep(browser,url,archived=false) {
    const cases = matrix();
    const errors = [];
    const page = await open(browser,url,'wait',errors,archived);
    const version = await page.evaluate(()=>osmd.Version);
    if (archived) assert.match(version,/^1\.9\.7/);
    const result = {};
    for (const layout of ['parts','piano']) {
        for (const zoom of [100,75,125]) {
            const rows = await scan(page,layout,cases,zoom);
            result[layout+zoom] = rows;
            const off = rows.flatMap(r=>r.targets).filter(t=>Math.hypot(t.dx,t.dy)>1);
            console.log(version,layout,zoom,{studies:rows.length,offCenterPrimary:off.length});
            if (version.startsWith('3.0.0')) assert.equal(off.length,0);
        }
        await page.evaluate(()=>applyZoom(100,{save:false}));
    }
    await page.close();
    assert.deepEqual(errors,[]);
    return result;
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const current = await sweep(browser,origin);
        await live(browser,origin);
        if (control) {
            const prior = await sweep(browser,control);
            // Keep the current app and substitute just the archived bundle in a test page.
            const archived = await sweep(browser,origin,true);
            const cases = matrix();
            for (const [name,rows] of Object.entries(prior)) {
                const changes = [];
                rows.forEach((row,i)=>{
                    const now = current[name][i];
                    assert.equal(row.first,archived[name][i].first,name+' renderer isolation');
                    if (row.first!==now.first) {
                        const c = cases[i];
                        assert(name.startsWith('parts') && c.chordStaff && c.dots,name+JSON.stringify(c));
                        assert(row.targets.some(t=>Math.hypot(t.dx,t.dy)>1));
                        changes.push(row.pitch);
                    }
                });
                console.log(name,{changed:changes.length,pitches:[...new Set(changes)]});
            }
            await live(browser,control,true);
        }
    } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
