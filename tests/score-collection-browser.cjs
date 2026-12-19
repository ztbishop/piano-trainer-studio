// node tests/score-collection-browser.cjs <directory> [new-report.jsonl]
// Real file picker, OSMD SVG, performed iterator and registered MIDI input.
// Drive one step at a time without waiting for wall-clock playback. Comparing
// a trainer with its own targets checks consistency, not the written music.
// The separate onset audit compares written XML against the imported columns.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');
const onsetAudit = require('./osmd-onset-audit-browser.cjs');

function setup() {
    for (const [key,value] of Object.entries({pt_firstRunIntroSeen:true, pt_trainerMode:'realtime',
        pt_playCountInEnabled:false, pt_pianoQuality:'standard', pt_savedMidiIn:'probe'})) {
        localStorage.setItem(key,String(value));
    }
    const port = window.probe = {id:'probe', name:'Test piano', type:'input', state:'connected'};
    Object.defineProperty(navigator,'requestMIDIAccess',{value:async () => ({
        inputs:new Map([['probe',port]]), outputs:new Map()
    })});
}

function replay() {
    const sheet = osmd.Sheet, svg = GeometryEngine.getSvg();
    if (!svg?.querySelector('path') || !sheet?.SourceMeasures.length) throw Error('No rendered score');
    if (AppState.mode !== 'realtime' || !AppState.feedbackEnabled || !probe.onmidimessage) throw Error('Missing input or feedback');
    const result = {measures:sheet.SourceMeasures.length, steps:0, visits:0, route:[], targets:0,
        hidden:0, graces:0, optionalPlayed:0, nonMidi:0, unsupportedPitches:0, badTempo:0,
        checked:0, repeated:0, accidentals:0, dotted:0, shifted:0, unavailable:0, tab:0, missing:0,
        extraMarkers:0, examples:[]};
    const seen = new Set();
    const group = GeometryEngine.getFeedbackGroup();
    function send(midi) {
        for (const status of [144,128]) {
            probe.onmidimessage({data:Uint8Array.of(status,midi,90),timeStamp:performance.now()});
        }
    }
    // Compare the actual circle centers against the screen bounds of each
    // specific VexFlow head. No trainer anchor or cursor coordinates as truth.
    function center(el) {
        const box = el?.getBoundingClientRect();
        if (!box?.width || !box.height) return null;
        return {x:box.left+box.width/2, y:box.top+box.height/2};
    }
    function inspect(target, greens, reds, heads) {
        for (const n of target.sourceNotes) {
            const repeated = seen.has(n);
            seen.add(n);
            const staff = getResolvedStaffAssignmentIdFromNote(n);
            const g = getGraphicalNote(n,target.mIdx,staff-1);
            const head = g?.getNoteheadSVGs?.()?.[g.vfnoteIndex];
            const ink = head?.matches('path.vf-notehead') && g.sourceNote === n &&
                head.checkVisibility({opacityProperty:true, visibilityProperty:true}) && center(head);
            let issue, delta;
            if (!ink) {
                if (g?.isTabNote || g?.vfnote?.[0]?.getCategory?.()==='tabnotes' ||
                    (!g && osmd.GraphicSheet?.MeasureList?.[target.mIdx]?.[staff-1]?.isTabMeasure)) {
                    result.tab++;
                    continue;
                }
                issue='unavailable';
            }
            else if (!greens.length || !reds.length) issue = 'missing';
            else {
                result.checked++;
                if (repeated) result.repeated++;
                const chord=g.vfnote[0];
                const modifiers=(chord.getModifiers?.() || chord.modifiers || [])
                    .filter(m=>(m.getIndex?.() ?? m.index)===g.vfnoteIndex).map(m=>m.getCategory?.());
                if (modifiers.includes('accidentals')) result.accidentals++;
                if (modifiers.includes('dots')) result.dotted++;
                heads.push(ink);
                const nearest = points => Math.min(...points.map(p=>Math.hypot(p.x-ink.x,p.y-ink.y)));
                delta = Math.max(nearest(greens),nearest(reds));
                if (!(delta <= 1)) issue = 'shifted';
            }
            if (issue) {
                result[issue]++;
                if (result.examples.length < 8) result.examples.push({issue,bar:target.mIdx+1,
                    staff,midi:target.midi,at:n.ParentVoiceEntry.Timestamp?.RealValue,index:g?.vfnoteIndex,delta});
            }
        }
        if (target.tabCopy) inspect(target.tabCopy,greens,reds,heads);
    }
    const valid = midi=>Number.isInteger(midi) && midi>=0 && midi<=127;
    clearVisuals();
    osmd.cursor.reset();
    const it = osmd.cursor.Iterator;
    let last;
    for (const k of Object.keys(AppState.audioEnabled)) AppState.audioEnabled[k] = false;
    AppState.isPlaying = true;
    try {
        for (; !it.EndReached; it.moveToNext()) {
            if (++result.steps>100000) throw Error('Step limit');
            const bar=it.CurrentMeasureIndex, timestamp=it.currentTimeStamp.RealValue;
            if (bar!==last || it.JumpOccurred) {
                result.visits++;
                if (result.visits<=100) result.route.push(bar+1);
            }
            last=bar;
            const bpm=currentStepBpm();
            if (!Number.isFinite(bpm) || bpm<=0) result.badTempo++;
            const entries=it.CurrentVoiceEntries || [];
            // Count written attacks separately from impossible grading targets.
            for (const entry of entries) for (const note of entry.Notes || []) {
                if (isRenderableAttackNote(note) && !valid(note.halfTone+12)) result.unsupportedPitches++;
            }
            const ctx=AppState.currentExpectedContext={measureIndex:bar,timestamp,
                enrolledTime:it.CurrentEnrolledTimestamp?.RealValue,inputStart:performance.now()};
            buildExpectedNotesFromEntries(entries,bar,timestamp);
            ScoreOrnaments.open(entries);
            const targets=AppState.expectedNotes;
            result.hidden+=ctx.hidden.length;
            result.graces+=ctx.graces.length;
            for (const midi of new Set([...ctx.hidden,...ctx.graces])) {
                if (!valid(midi) || targets.some(t=>t.midi===midi)) continue;
                send(midi);
                result.optionalPlayed++;
            }
            for (const target of targets) {
                if (!valid(target.midi)) { result.nonMidi++; continue; }
                const match = findExpectedMatchForMidi(target.midi);
                const first = group.childElementCount;
                send(target.midi);
                result.targets++;
                if (!match?.hit) throw Error('Lost MIDI attack at bar '+(bar+1));
                const greens=Array.from(group.children).slice(first);
                const next=group.childElementCount;
                drawExpectedNoteFeedback(match,false);
                const reds=Array.from(group.children).slice(next);
                const heads=[], green=greens.map(center).filter(Boolean), red=reds.map(center).filter(Boolean);
                const before=result.tab+result.unavailable;
                inspect(match,green,red,heads);
                // Check the reverse direction too. Shared glyphs can legitimately
                // use one marker, but no extra circle may land on a modifier.
                if (before===result.tab+result.unavailable && heads.length) {
                    for (const p of [...green,...red]) {
                        if (!heads.some(h=>Math.hypot(p.x-h.x,p.y-h.y)<=1)) result.extraMarkers++;
                    }
                }
            }
            finishFeedbackBeat();
            for (const marker of AppState.releasedIncorrectFeedback) GeometryEngine.removeLiveFeedbackMarker(marker);
            AppState.releasedIncorrectFeedback.length=0;
        }
        result.correct=AppState.score.correct;
        result.wrong=AppState.score.wrong;
        result.status = result.nonMidi || result.badTempo || result.shifted || result.missing ||
            result.extraMarkers || result.unavailable ? 'review' :
            result.targets ? 'ok' : 'no-targets';
        if (result.wrong || result.correct!==result.targets || AppState.pressedKeys.size) result.status='grading';
        return result;
    } finally {
        AppState.isPlaying=false;
        clearVisuals();
        osmd.cursor.reset();
    }
}

async function scan(page,file) {
    await page.locator('#file-input').setInputFiles(file);
    await page.waitForFunction(()=>!activeScoreLoads && !document.querySelector('#file-input').value);
    const error=await page.evaluate(name=>{
        const hint=document.querySelector('#score-file-hint').textContent;
        if (hint.startsWith('Could not open')) return hint;
        if (!hasPlayableScore || AppState.currentScoreFileName!==name) return hint || 'File did not open';
    },path.basename(file).replace(/\.gp[345x]?$/i,'.musicxml'));
    if (error) throw Error(error);
    const xml=await page.evaluate(onsetAudit).catch(e=>({unsupported:e.message.split('\n')[0]}));
    if (xml.flags) xml.flags=xml.flags.slice(0,3);
    return {...await page.evaluate(replay),xml};
}

async function main() {
    const jobs=Number(process.env.PT_JOBS||2), limit=Number(process.env.PT_TIMEOUT_MS||30000);
    if (!process.argv[2] || !Number.isInteger(jobs) || jobs<1 || jobs>8 ||
        !Number.isInteger(limit) || limit<1 || limit>3600000) throw Error('Check directory, PT_JOBS and PT_TIMEOUT_MS');
    const root=fs.realpathSync(process.argv[2]),files=[];
    function visit(dir) {
        for (const e of fs.readdirSync(dir,{withFileTypes:true})) {
            if (e.isSymbolicLink()) continue;
            const item=path.join(dir,e.name);
            if (e.isDirectory()) visit(item);
            else if (e.isFile() && e.name.startsWith(process.env.PT_PREFIX || '') &&
                /\.(musicxml|xml|mxl|gp[345x]?)$/i.test(e.name)) files.push(item);
        }
    }
    visit(root);
    files.sort();
    if (!files.length) throw Error('No scores');
    const out=process.argv[3]?fs.openSync(process.argv[3],'wx'):null;
    const server=spawn(process.execPath,[path.join(__dirname,'../local-web-server.js')],{
        env:{...process.env, PIANO_TRAINER_APP_HOST:'127.0.0.1',PIANO_TRAINER_APP_PORT:'0'},windowsHide:true
    });
    let browser, next=0, done=0;
    const counts={};
    try {
        const origin=await new Promise((resolve,reject)=>{
            server.on('error',reject).on('exit',()=>reject(Error('Server stopped')));
            server.stdout.on('data',buf=>{
                const url=buf.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
                if (url) resolve(url[0]);
            });
        });
        browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
        async function worker() {
            let page,uses=0;
            while (next<files.length) {
                const file=files[next++], start=Date.now();
                if (!page) {
                    page=await browser.newPage({viewport:{width:1100,height:900},serviceWorkers:'block'});
                    await page.context().route('**/*',r=>{
                        const url=new URL(r.request().url());
                        return url.origin===origin && r.request().method()==='GET' && !url.pathname.startsWith('/desktop/')
                            ? r.continue() : r.abort();
                    });
                    await page.context().routeWebSocket?.('**/*',socket=>socket.close());
                    await page.addInitScript(setup);
                    await page.goto(origin);
                    await page.evaluate(()=>window.__PT_READY__);
                    uses=0;
                }
                let row,timer,onError,onDialog;
                try {
                    const failure=new Promise((_,reject)=>{
                        onError=error=>reject(error);
                        onDialog=d=>{reject(Error(d.message()));d.dismiss().catch(()=>{});};
                        page.on('pageerror',onError);
                        page.on('dialog',onDialog);
                        timer=setTimeout(()=>reject(Error('Collection timeout')),limit);
                    });
                    row=await Promise.race([scan(page,file),failure]);
                } catch (e) {
                    row={status:e.message==='Collection timeout'||e.name==='TimeoutError'?'timeout':'error',
                        error:e.message.slice(0,600)};
                } finally {
                    clearTimeout(timer);
                    page.off('pageerror',onError);
                    page.off('dialog',onDialog);
                }
                const line=JSON.stringify({file:path.relative(root,file).split(path.sep).join('/'),ms:Date.now()-start,...row})+'\n';
                if (out===null) process.stdout.write(line);
                else fs.writeFileSync(out,line);
                counts[row.status]=(counts[row.status]||0)+1;
                if (++done%50===0) console.error(done+'/'+files.length,counts);
                if (++uses===30 || row.error) { await page.context().close(); page=null; }
            }
        }
        await Promise.all(Array.from({length:Math.min(files.length,jobs)},worker));
        console.error(done+'/'+files.length,counts);
    } finally {
        if (out!==null) fs.closeSync(out);
        server.kill();
        await browser?.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
