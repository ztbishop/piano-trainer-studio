// Pass the pinned Brouwer GPX and its matching MuseScore PDF (see DEVELOPMENT.md).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {chromium} = require('playwright');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const [gpx, pdf] = process.argv.slice(2);

async function checkImportCases(page) {
    // A BCFS container with one directory entry and one GPIF sector.
    const gpif = '<GPIF><MasterTrack><Anacrusis/></MasterTrack><MasterBars><MasterBar><Time>4/4</Time><Bars>0 1</Bars></MasterBar></MasterBars>' +
        '<Bars><Bar id="0"><Voices>0 1 -1</Voices></Bar><Bar id="1"><Voices>-1</Voices></Bar></Bars>' +
        '<Voices><Voice id="0"><Beats>0</Beats></Voice><Voice id="1"><Beats>1 2 3</Beats></Voice></Voices>' +
        '<Beats><Beat id="0"><Rhythm ref="0"/></Beat><Beat id="1"><GraceNotes>BeforeBeat</GraceNotes><Rhythm ref="0"/></Beat>' +
        '<Beat id="2"><Notes>2 3</Notes><Rhythm ref="1"/></Beat><Beat id="3"><Rhythm ref="0"/></Beat></Beats>' +
        '<Rhythms><Rhythm id="0"><NoteValue>16th</NoteValue></Rhythm><Rhythm id="1"><NoteValue>Eighth</NoteValue>' +
        '<AugmentationDot count="1"/><PrimaryTuplet num="3" den="2"/></Rhythm></Rhythms></GPIF>';
    async function length(source, sector = 2) {
        const archive = Buffer.alloc(4 + 3 * 4096);
        archive.write('BCFS');
        const entry = 4 + 4096;
        archive.writeUInt32LE(2,entry);
        archive.write('score.gpif',entry + 4);
        archive.writeUInt32LE(Buffer.byteLength(source),entry + 140);
        archive.writeUInt32LE(sector,entry + 148);
        archive.write(source,4 + 2 * 4096);
        return page.evaluate(bytes => GpxPickup.readLength(Uint8Array.from(bytes)), Array.from(archive));
    }
    assert.equal(await length(gpif), .75); // Grace + dotted tuplet chord + written sixteenth rest.
    assert.equal(await length(gpif.replace('<Anacrusis/>','')), 0);
    assert.equal(await length(gpif.replace('4/4','3/16')), 0); // Already a full measure.
    assert.equal(await length(gpif.replace('ref="1"','ref="99"')), 0);
    assert.equal(await length(gpif, 99), 0);

    const attributes = '<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
    const pitched = '<note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note>';
    const rest = n => '<note><rest/><duration>' + n + '</duration></note>';
    const first = attributes + pitched + pitched.replace('<pitch>','<chord/><pitch>') + rest(1) + rest(13) +
        '<backup><duration>16</duration></backup><forward><duration>16</duration></forward><barline><repeat direction="forward"/></barline>';
    const part = (id, contents) => '<part id="' + id + '"><measure number="1">' + contents + '</measure><measure number="2"/></part>';
    const xml = '<score-partwise>' + part('P1',first) + part('P2',attributes +
        '<note><rest measure="yes"/><duration>16</duration><type>whole</type></note>') + '</score-partwise>';
    const result = await page.evaluate(xml => {
        const fixed = GpxPickup.restore(xml, .75);
        const doc = new DOMParser().parseFromString(fixed, 'application/xml');
        return {
            numbers:Array.from(doc.querySelectorAll('measure'), m => m.getAttribute('number')),
            implicit:doc.querySelectorAll('measure[implicit="yes"]').length,
            durations:Array.from(doc.querySelectorAll('duration'), n => n.textContent),
            repeats:doc.querySelectorAll('barline > repeat[direction="forward"]').length,
            clippedWhole:!!doc.querySelector('#P2 type, #P2 rest[measure]'),
            ordinaryUnchanged:GpxPickup.restore(xml, 0) === xml
        };
    }, xml);
    assert.deepEqual(result, {numbers:['0','1','0','1'],implicit:2,durations:['2','2','1','3','3','3'],
        repeats:1,clippedWhole:false,ordinaryUnchanged:true});
    // An unexpected sounding note in a later part cancels the whole correction.
    const mismatch = xml.replace('<rest measure="yes"/>','<pitch><step>E</step><octave>4</octave></pitch>');
    assert(await page.evaluate(xml => GpxPickup.restore(xml,.75) === xml, mismatch));
    console.log('GPX import cases passed (uncompressed archive, multiple voices and parts, written rests, tuplets, repeats and fallback).');
}

async function main() {
    assert.equal(Boolean(gpx), Boolean(pdf), 'Pass both the Brouwer GPX and its PDF');
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1160,height:960}});
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        const el = id => page.locator('#' + id);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await checkImportCases(page);
        if (!gpx) return;
        assert.equal(createHash('sha256').update(fs.readFileSync(gpx)).digest('hex'),
            'eb677269d18024b6c288ac42f31ee5f849e34ec6c4bcb7f617502bd856cbd066');
        await el('file-input').setInputFiles(gpx);
        await page.waitForFunction(name => AppState.currentScoreFileName === name && !document.querySelector('#pdf-attach').disabled,
            path.basename(gpx).replace(/\.gpx$/i,'.musicxml'));
        const lengths = () => page.evaluate(() => osmd.Sheet.SourceMeasures.slice(0,2).map(m => m.Duration.RealValue * 4));
        assert.deepEqual(await lengths(), [.25,4]);
        assert.deepEqual(await page.evaluate(() => {
            const bars = osmd.Sheet.SourceMeasures;
            return [bars.length, bars[0].ActiveTimeSignature.Numerator, bars[0].ActiveTimeSignature.Denominator];
        }), [22,4,4]);
        await openPdfMenu(page);
        const [picker] = await Promise.all([page.waitForEvent('filechooser'),el('pdf-attach').click()]);
        await picker.setFiles(pdf);
        await el('pdf-map').waitFor({state:'visible'});
        const labels = () => el('pdf-measure').locator('option').evaluateAll(nodes => nodes.slice(0,2).map(n => [n.value,n.text]));
        assert.deepEqual(await labels(), [['1','0'],['2','1']]);
        const sheet = await el('pdf-sheet').boundingBox();
        for (const [left,right] of [[77,250],[250,429]]) {
            await page.mouse.move(sheet.x + sheet.width * left/696, sheet.y + sheet.height * 124/900);
            await page.mouse.down();
            await page.mouse.move(sheet.x + sheet.width * right/696, sheet.y + sheet.height * 207/900, {steps:8});
            await page.mouse.up();
        }
        await el('pdf-map').click();
        const mapping = () => page.evaluate(() => CompanionPDF.attachment().pdf);
        const marked = await mapping();
        assert.deepEqual(Object.keys(marked.boxes), ['1','2']);
        async function seek(position) {
            await page.locator('.pdf-boxes button[data-measure="'+position+'"]').click();
            assert.deepEqual(await page.evaluate(() => [osmd.cursor.Iterator.CurrentMeasureIndex,
                document.querySelector('.pdf-box.current').dataset.measure]), [position-1,String(position)]);
        }
        await seek(2);
        await seek(1);
        await el('btn-scores').click();
        await el('btn-scores-save-current').click();
        await page.getByLabel('Score title').fill('Brouwer pickup');
        await page.getByRole('button',{name:'Save',exact:true}).click();
        await page.locator('dialog').getByRole('button',{name:'Unfiled',exact:true}).click();
        await page.waitForFunction(() => document.querySelector('#scores-status').textContent.startsWith('Saved '));
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await el('btn-scores').click();
        await page.locator('.scores-item-button').filter({has:page.getByText('Brouwer pickup',{exact:true})}).click();
        await el('pdf-view').waitFor({state:'visible'});
        const reopened = await mapping();
        assert.equal(reopened.hash, marked.hash);
        assert.deepEqual(reopened.boxes, marked.boxes);
        assert.deepEqual(reopened.mapping, marked.mapping);
        assert.deepEqual(await labels(), [['1','0'],['2','1']]);
        assert.deepEqual(await lengths(), [.25,4]);
        await seek(2);
        await seek(1);
        await el('btn-practice').click();
        await el('mode-realtime').check();
        await el('btn-practice').click();
        await page.evaluate(async () => {
            await ensurePianoSamplerLoaded();
            window.attacks = [];
            const attack = pianoSampler.triggerAttack;
            pianoSampler.triggerAttack = function(note, time, ...rest) {
                attacks.push({measure:osmd.cursor.Iterator.CurrentMeasureIndex, note, time, wall:performance.now(), anchor:AppState.anchorTime,
                    bpm:AppState.baseBpm * AppState.speedPercent});
                return attack.call(this, note, time, ...rest);
            };
        });
        await el('btn-play').click();
        await page.waitForFunction(() => attacks.some(n => n.measure === 1));
        assert.equal(await page.locator('.pdf-box.current').getAttribute('data-measure'), '2');
        await el('btn-play').click();
        const notes = await page.evaluate(() => attacks);
        const pickup = notes[0], downbeat = notes.find(n => n.measure === 1);
        assert.equal(pickup.measure, 0);
        assert.equal(downbeat.bpm, 60);
        assert(Math.abs(downbeat.anchor - pickup.anchor - .25) < .000001);
        const elapsed = downbeat.time - pickup.time;
        assert(Math.abs(elapsed - .25) < .05, 'Sampler attacks: ' + JSON.stringify([pickup,downbeat]));
        assert.deepEqual(errors, []);
        console.log('PDF labels 0/1, box IDs 1/2, library reopen and seeks passed. At 60 BPM, downbeat target 0.250 s, sampler attack interval ' + elapsed.toFixed(3) + ' s.');
    } finally {
        await browser.close();
    }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
