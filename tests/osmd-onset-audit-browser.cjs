// Compare every written nongrace onset and duration with OSMD's source columns.
// Give optional local MusicXML/MXL files after the script name. Report times in
// quarter notes within the source measure, before repeats, ties or grading.
// --onsets-only still reports length discrepancies but only fails on displaced,
// missing or extra entries. Without this option all differences fail the run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const onsetsOnly = process.argv.includes('--onsets-only');
function inputs() {
    return ['fixtures','../docs/diagnostics/fixtures'].flatMap(dir => {
        const root = path.join(__dirname,dir);
        return fs.readdirSync(root).filter(name => /\.(musicxml|mxl)$/i.test(name)).map(name => path.join(root,name));
    }).concat(process.argv.slice(2).filter(arg => arg !== '--onsets-only'));
}

async function audit() {
    const sheet = osmd.Sheet;
    const raw = AppState.currentScoreData;
    const xml = typeof raw === 'string' ? raw : await extractMusicXmlFromMxl(raw);
    const doc = new DOMParser().parseFromString(xml,'application/xml');
    const parts = doc.querySelectorAll('score-partwise > part');
    if (!parts.length || doc.querySelector('parsererror')) throw Error('Expected partwise MusicXML');
    const same = (x,y) => Math.abs(x-y) < 1e-7;
    const text = (item,tag) => item.querySelector(tag)?.textContent.trim();
    const midi = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
    const counts = {notes:0,rests:0,hiddenNotes:0,hiddenRests:0,early:0,late:0,missing:0,extra:0,duration:0};
    const flags = [];
    for (const part of parts) {
        const id = part.getAttribute('id');
        const instrument = sheet.Instruments.find(i => i.IdString === id);
        const bars = part.querySelectorAll(':scope > measure');
        if (!instrument || bars.length !== sheet.SourceMeasures.length) throw Error('Unmatched part ' + id);
        const staffIds = instrument.Staves.map(s => sheet.Staves.indexOf(s));
        let divisions;
        for (const [index,bar] of bars.entries()) {
            const where = {part:id,bar:index+1,label:bar.getAttribute('number')};
            const groups = new Map();
            function add(side,n) {
                const key = JSON.stringify([n.staff,n.voice,n.pitch]);
                if (!groups.has(key)) groups.set(key,{expected:[],actual:[]});
                groups.get(key)[side].push(n);
            }
            let cursor = 0, onset = 0;
            for (const item of bar.children) {
                const tag = item.localName;
                if (tag === 'attributes') {
                    divisions = Number(text(item,'divisions')) || divisions;
                    continue;
                }
                if (!['note','backup','forward'].includes(tag) || item.querySelector('grace')) continue;
                const length = Number(text(item,'duration')) / divisions;
                if (!(length > 0 && Number.isFinite(length))) throw Error('Invalid duration at ' + JSON.stringify(where));
                if (tag !== 'note') { cursor += tag === 'backup' ? -length : length; continue; }
                if (!item.querySelector('chord')) { onset = cursor; cursor += length; }
                const pitch = item.querySelector('pitch');
                if (!pitch && !item.querySelector('rest')) throw Error('Unsupported unpitched note at ' + JSON.stringify(where));
                const hidden = item.getAttribute('print-object') === 'no' || text(item,'notehead') === 'none';
                const note = pitch ? 12*(Number(text(pitch,'octave'))+1) + midi[text(pitch,'step')] + Number(text(pitch,'alter') || 0) : null;
                add('expected',{staff:Number(text(item,'staff') || 1),voice:text(item,'voice') || '1',
                    pitch:note,at:onset,length,hidden});
                counts[pitch ? 'notes' : 'rests']++;
                if (hidden) counts[pitch ? 'hiddenNotes' : 'hiddenRests']++;
            }

            const seen = new Set();
            for (const col of sheet.SourceMeasures[index].VerticalSourceStaffEntryContainers) {
                for (const [st,staffId] of staffIds.entries()) {
                    for (const entry of col.StaffEntries[staffId]?.VoiceEntries || []) {
                        for (const n of entry.Notes) {
                            if (seen.has(n) || n.IsGraceNote) continue;
                            seen.add(n);
                            add('actual',{staff:st+1,voice:String(entry.ParentVoice.VoiceId),pitch:n.isRest() ? null : n.halfTone+12,
                                at:4*col.Timestamp.RealValue,length:4*n.Length.RealValue});
                        }
                    }
                }
            }

            function compare(exp,got) {
                const issues = [];
                if (!exp) issues.push('extra');
                else if (!got) issues.push('missing');
                else {
                    if (!same(exp.at,got.at)) issues.push(got.at < exp.at ? 'early' : 'late');
                    if (!same(exp.length,got.length)) issues.push('duration');
                }
                for (const issue of issues) counts[issue]++;
                if (issues.length) flags.push({...where,issues,exp,got});
            }
            // Match repeated pitches in time order within a staff and voice.
            // A missing note must not shift the rest of that comparison.
            const byTime = (a,b) => a.at-b.at || a.length-b.length;
            for (const {expected,actual} of groups.values()) {
                if (expected.length === actual.length) {
                    actual.sort(byTime);
                    expected.sort(byTime).forEach((exp,i) => compare(exp,actual[i]));
                    continue;
                }
                for (const exp of expected) {
                    const at = actual.findIndex(got => same(exp.at,got.at));
                    compare(exp,at < 0 ? null : actual.splice(at,1)[0]);
                }
                actual.forEach(got => compare(null,got));
            }
        }
    }
    return {file:AppState.currentScoreFileName,bars:sheet.SourceMeasures.length,...counts,flags};
}

async function main() {
    const files = inputs();
    assert(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname),'Use a local PT_TEST_ORIGIN');
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({serviceWorkers:'block'});
        const errors = [];
        page.on('pageerror',error => errors.push(error.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const demos = await page.evaluate(async () => (await ScoreLibrary.getDemoScores()).length);
        assert(demos > 0,'Missing demo corpus');
        for (let i = 0; i < demos + files.length; i++) {
            if (i < demos) {
                await page.evaluate(async index => {
                    const demo = (await ScoreLibrary.getDemoScores())[index];
                    await loadScoreIntoApp(demo.rawData,{...demo,notifyOnError:false});
                },i);
            } else {
                const file = files[i-demos];
                await page.locator('#file-input').setInputFiles(file);
                await page.waitForFunction(name => AppState.currentScoreFileName === name && !activeScoreLoads,
                    path.basename(file),{timeout:60000});
            }
            const result = await page.evaluate(audit);
            console.log(JSON.stringify(result));
            const displaced = result.early + result.late + result.missing + result.extra;
            if (!(result.notes + result.rests) || displaced || (!onsetsOnly && result.duration)) process.exitCode = 1;
        }
        assert.deepEqual(errors,[]);
    } finally {
        await browser.close();
    }
}

module.exports = audit;
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
