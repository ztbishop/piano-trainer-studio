// Normal app loading in disposable profiles. Optionally pass Mozart K.397 MXL.
// The attached PDF is a mapping fixture. Its pitches need not match the score.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');
const {makeScore,studies} = require('./osmd-duration-cases-browser.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const mozart = process.argv[2];
const xml = makeScore(studies.find(s => s.name === 'hidden breve'));

async function check(browser, file, bar, bass) {
    const errors = [];
    async function profile() {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        page.on('pageerror',e => errors.push(e.message));
        await page.route(/^https?:/,r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_pianoQuality','standard');
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.evaluate(() => ScoreLibrary.init());
        return page;
    }

    async function verify(page, shift = 0) {
        const result = await page.evaluate(bar => {
            const entries = osmd.Sheet.SourceMeasures[bar].VerticalSourceStaffEntryContainers;
            const notes = [];
            for (const col of entries) for (const entry of col.StaffEntries[1]?.VoiceEntries || []) {
                if (entry.ParentVoice.VoiceId !== 5) continue;
                for (const n of entry.Notes) if (isRenderableAttackNote(n)) {
                    notes.push([col.Timestamp.RealValue * 192,n.halfTone+12]);
                }
            }
            return {notes,key:HandAssignment.scoreIdentity(),role:HandAssignment.roleForStaff(1),
                data:serializeScoreRawData(AppState.currentScoreData),source:AppState.currentScoreOriginalData,
                pdf:CompanionPDF.attachment()?.pdf.boxes[bar]};
        },bar);
        assert.deepEqual(result.notes.map(n => n[0]),Array.from({length:13},(_,i) => 408 + 12*i));
        assert.equal(result.notes[0][1],bass + shift);
        assert.equal(result.key,key);
        assert.equal(result.role,'left');
        assert.equal(result.source,source);
        if (!shift) {
            assert.deepEqual(result.data,raw);
            if (page !== first) assert.deepEqual(result.pdf,box);
        } else {
            assert.equal(result.pdf,undefined);
            // Renderer-only spacer replacements must stay out of a shifted score.
            assert.deepEqual(result.data.text.match(/<forward\b/g),source.match(/<forward\b/g));
        }
    }

    const raw = file ? {kind:'arraybuffer',bytes:[...fs.readFileSync(file)]} : {kind:'text',text:xml};
    const first = await profile();
    await first.locator('#file-input').setInputFiles(file ||
        {name:'rest.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)});
    await first.waitForFunction(() => HandAssignment.ready() && !activeScoreLoads);
    const {key,source} = await first.evaluate(async () => {
        HandAssignment.setCompact(1,2);
        const rawData = AppState.currentScoreData;
        const key = await HandAssignment.sourceIdentity({rawData,
            fileName:AppState.currentScoreFileName,fileType:AppState.currentScoreFileType});
        return {key,source:typeof rawData === 'string' ? rawData : await extractMusicXmlFromMxl(rawData)};
    });
    assert(key);
    await verify(first);
    await first.locator('#pdf-file').setInputFiles(path.join(__dirname,'fixtures/grand-staff-repeat.pdf'));
    await first.waitForFunction(() => !!CompanionPDF.attachment());
    const box = {page:1,x:.08,y:.22,w:.38,h:.16};
    const backup = await first.evaluate(async ({bar,box}) => {
        const attachment = CompanionPDF.attachment();
        attachment.pdf.boxes[bar] = box;
        await ScoreLibrary.saveScore({title:'Rest study',fileName:AppState.currentScoreFileName,
            fileType:AppState.currentScoreFileType,rawData:AppState.currentScoreData,attachment});
        return ScoreLibrary.exportBackup();
    },{bar,box});
    assert.deepEqual(backup.scores[0].rawData,raw);
    await first.context().close();

    const restored = await profile();
    await restored.evaluate(data => ScoreLibrary.importBackup(data),backup);
    const reopen = () => restored.evaluate(id => ScoresUI.openScore({id}),backup.scores[0].id);
    await reopen();
    await verify(restored);
    const el = id => restored.locator('#' + id);
    await el('btn-transpose').click();
    await el('transpose-mode').selectOption('semitone');
    await el('transpose-semitones').fill('2');
    await el('btn-transpose-apply').click();
    await restored.waitForFunction(() => AppState.transpose.active && !activeScoreLoads);
    await verify(restored,2);
    await el('btn-transpose-reset').click();
    await restored.waitForFunction(() => !AppState.transpose.active && !activeScoreLoads);
    await verify(restored);
    await reopen();
    await verify(restored);
    assert.deepEqual(errors,[]);
    await restored.context().close();
    console.log(file ? 'Mozart MXL' : 'Synthetic MusicXML','passed original, backup import, transpose, reset and reopen.');
}

async function main() {
    assert(['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname));
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        await check(browser,null,1,59);
        if (mozart) await check(browser,mozart,44,58);
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
