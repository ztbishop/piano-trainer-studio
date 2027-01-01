// Send OS file paths through Chrome's drag protocol, using a disposable browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { openPdfMenu } = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixtures = path.join(__dirname, 'fixtures');
const study = ext => path.join(fixtures, 'grand-staff-repeat.' + ext);

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'pt-score-drop-'));
    const broken = path.join(temp, 'broken.musicxml');
    const xml = path.join(temp, 'study.XML');
    const museFiles = ['mscx', 'mscz'].map(ext => path.join(temp, 'repeat.' + ext));
    try {
        await fs.writeFile(broken, '<invalid-score/>');
        await fs.copyFile(study('musicxml'), xml);
        const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, hasTouch: true });
        const cdp = await page.context().newCDPSession(page);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined });
        });
        const el = id => page.locator('#' + id);
        let setup = null, conversions = 0;
        await page.route('**/desktop/homr',route=>route.fulfill({status:404}));
        await page.route('**/desktop/audiveris',route=>{
            if (route.request().method()==='POST') conversions++;
            return setup ? route.fulfill({json:setup}) : route.fulfill({status:404,body:'Not found'});
        });
        async function drop(files, target = 'music-area', expectCue = true) {
            const box = await el(target).boundingBox();
            const drag = { x: box.x + box.width / 2, y: box.y + box.height / 2,
                data: { items: [], files, dragOperationsMask: 1 } };
            for (const type of ['dragEnter', 'dragOver']) await cdp.send('Input.dispatchDragEvent', { type, ...drag });
            const cue = () => el('score-stage').evaluate(n => getComputedStyle(n, '::before').outlineStyle);
            assert.equal(await cue(), expectCue ? 'dashed' : 'none');
            if (expectCue && await el('pdf-divider').isVisible()) {
                assert.equal(await el('score-stage').evaluate(n => getComputedStyle(n, '::after').outlineStyle), 'dashed');
            }
            await cdp.send('Input.dispatchDragEvent', { type: 'drop', ...drag });
            assert.equal(await cue(), 'none');
        }
        const hint = async pattern => assert.match(await el('score-file-hint').innerText(), pattern);
        async function loaded(name) {
            await page.waitForFunction(name => (AppState.currentScoreFileName === name && !activeScoreLoads) ||
                document.querySelector('#score-file-hint').textContent.startsWith('Could not open'), name);
            assert.equal(await page.evaluate(() => AppState.currentScoreFileName), name, await el('score-file-hint').innerText());
            assert(await el('score-empty-state').isHidden());
            assert(await page.locator('#osmd-container svg').count() > 0);
            assert.deepEqual(await page.evaluate(async () => [AppState.isPlaying, AppState.countInActive,
                AppState.currentScoreLibraryId, (await ScoreLibrary.getAllScores()).length]), [false, false, null, 0]);
        }
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const native = ['.musicxml', '.xml', '.mxl'];
        const converted = ['.mid', '.midi', '.mscz', '.mscx', '.gp', '.gp3', '.gp4', '.gp5', '.gpx', '.gtp', '.ptb'];
        assert.deepEqual((await el('file-input').getAttribute('accept')).split(','), [...native, ...converted, '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.json', 'application/json']);
        assert(await page.evaluate(extensions => extensions.every(ext => {
            const file = new File([], 'study' + ext.toUpperCase());
            return !scoreFileTypeWarning(file) && MidiImport.isConverterImportFileName(file.name);
        }), converted));
        for (const width of [1280, 390]) {
            await page.setViewportSize({ width, height: 820 });
            const lead = page.locator('.score-empty-lead');
            assert.match(await lead.innerText(), /demo/);
            assert.match(await page.locator('.score-empty-details').innerText(), /Drop a score here/);
            assert(await el('score-empty-state').evaluate(pane => {
                const bounds = pane.getBoundingClientRect();
                return [...pane.querySelectorAll('h2, p, a')].every(node => {
                    const r = node.getBoundingClientRect();
                    return r.width && r.left >= bounds.left && r.right <= bounds.right &&
                        r.top >= bounds.top && r.bottom <= bounds.bottom;
                });
            }));
        }
        await el('btn-scores').tap();
        const touchPicker = page.waitForEvent('filechooser');
        await el('btn-scores-open-file').tap();
        await (await touchPicker).setFiles([]);
        await el('btn-scores').tap();
        await el('scores-panel').waitFor({ state: 'hidden' });
        await page.setViewportSize({ width: 1280, height: 820 });
        assert(await page.evaluate(() => {
            const dataTransfer = new DataTransfer();
            dataTransfer.setData('text/plain', 'piano');
            return ['dragenter','dragover','drop'].every(type => document.querySelector('#music-area')
                .dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true })));
        }));
        await drop([study('musicxml')], 'btn-scores', false);
        await hint(/empty notation pane/);
        const pdfDialog = el('pdf-analysis');
        // The public site can still offer converters without the local launcher.
        await el('pdf-open').evaluate(button=>button.click());
        await pdfDialog.locator('.pdf-alternatives summary').click();
        assert.match(await pdfDialog.innerText(),/Ctrl\+V.*⌘V/);
        assert.equal(await pdfDialog.locator('.pdf-alternatives a:visible').count(),4);
        assert.equal(await pdfDialog.locator('.pdf-alternatives a').first().getAttribute('href'),'https://www.soundslice.com/sheet-music-scanner/');
        assert.match(await pdfDialog.innerText(),/MusicXML export requires a paid plan/);
        assert.match(await pdfDialog.innerText(),/upload your PDF/);
        await pdfDialog.getByRole('button',{name:'Cancel'}).click();
        for (const installed of [null,false,true]) {
            setup = installed===null ? null : {desktop:true,installed};
            await drop([study('pdf')], 'music-area', true);
            await pdfDialog.getByRole('button',{name:'Open digital score…'}).waitFor();
            assert.equal(await pdfDialog.locator('h2').innerText(),'Use this PDF');
            assert.match(await pdfDialog.innerText(),/matching MusicXML, MXL, MIDI or Guitar Pro/);
            assert.deepEqual(await pdfDialog.locator('h3:visible').allTextContents(),['Have a matching score?','Create a score from the PDF']);
            assert(await pdfDialog.getByRole('button',{name:'Create practice score (experimental)',exact:true}).isVisible());
            assert.equal(await pdfDialog.locator('[data-field="engine"]').inputValue(),installed?'audiveris':'browser');
            assert.equal(await pdfDialog.locator('.pdf-alternatives a').count(),4);
            if (installed===true) {
                const text=await pdfDialog.innerText();
                assert.match(text,/skip measures.*before grading/);
            }
            if (installed===false) {
                const nextFile = page.waitForEvent('filechooser');
                await pdfDialog.getByRole('button',{name:'Open digital score…'}).click();
                await (await nextFile).setFiles([]);
            } else await pdfDialog.getByRole('button',{name:'Cancel'}).click();
            assert.equal(conversions,0);
            assert(await el('score-empty-state').isVisible());
        }
        await drop([broken], 'music-area', true);
        await page.waitForFunction(() => document.querySelector('#score-file-hint').textContent.includes('Could not open broken'));
        assert(await el('score-empty-state').isVisible());
        await drop([xml], 'music-area', true);
        await loaded('study.XML');
        await el('file-input').setInputFiles(study('pdf'));
        await pdfDialog.getByRole('button',{name:'Attach to current score'}).waitFor();
        assert.match(await pdfDialog.innerText(),/replace the open score/);
        await pdfDialog.getByRole('button',{name:'Cancel'}).click();
        assert.equal(await page.evaluate(()=>CompanionPDF.attachment()),null);
        await el('file-input').setInputFiles(study('pdf'));
        await pdfDialog.getByRole('button',{name:'Attach to current score'}).click();
        await page.waitForFunction(()=>!!CompanionPDF.attachment());
        assert.equal(await page.evaluate(()=>AppState.currentScoreFileName),'study.XML');
        assert.equal(conversions,0);
        await page.unroute('**/desktop/audiveris');

        // A bad replacement must not abandon a graded practice session or its PDF.
        assert(await el('pdf-toggle').evaluate(b => b.hasAttribute('data-unmarked')));
        await el('pdf-find').click();
        await el('pdf-toggle').click();
        await el('pdf-view-mark').click();
        await el('pdf-use-score').click();
        assert.equal(await el('pdf-toggle').getAttribute('data-unmarked'), null);
        await el('pdf-toggle').click();
        await page.locator('[data-view=split]').click();
        await el('btn-practice').click();
        await el('mode-wait').check();
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length);
        await page.evaluate(() => {
            for (const key of [48,60]) {
                triggerVirtualKey(key,true,'ui');
                triggerVirtualKey(key,false,'ui');
            }
        });
        await el('btn-play').click();
        await page.evaluate(() => {
            window.original = {renderer:osmd, cursor:osmd.cursor.Iterator, pdf:CompanionPDF.attachment().pdf,
                svg:document.querySelector('#osmd-container svg')};
        });
        for (const failure of ['picker','parse','render']) {
            if (failure === 'render') await page.evaluate(() => {
                const render = engraveScore;
                engraveScore = () => { engraveScore = render; render(); throw Error('Test engraving failure'); };
            });
            if (failure === 'picker') await el('file-input').setInputFiles(broken);
            else await drop([failure === 'parse' ? broken : xml], 'pdf-view');
            await page.waitForFunction(() => !activeScoreLoads &&
                document.querySelector('#score-file-hint').textContent.startsWith('Could not open'));
            if (failure === 'render') await hint(/Test engraving failure/);
            assert(await el('btn-play').isEnabled());
            assert(await page.evaluate(() => original.renderer === osmd && original.cursor === osmd.cursor.Iterator &&
                original.svg === document.querySelector('#osmd-container svg') && AppState.score.correct === 2 &&
                document.getElementById('score-stage').classList.contains('pdf-split') &&
                JSON.stringify(original.pdf) === JSON.stringify(CompanionPDF.attachment().pdf)));
        }
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.isPlaying && AppState.expectedNotes.length);
        await el('btn-play').click();
        await el('file-input').setInputFiles(study('musicxml'));
        await loaded('grand-staff-repeat.musicxml');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment()),null);

        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        const mxl = path.join(fixtures, 'pickup-labels.mxl');
        await page.evaluate(() => {
            const load = osmd.load.bind(osmd);
            osmd.load = async (payload, ...args) => {
                if (payload instanceof File) window.renderBytes = Array.from(new Uint8Array(await payload.arrayBuffer()));
                return load(payload, ...args);
            };
        });
        await drop([mxl], 'music-area', true);
        await loaded('pickup-labels.mxl');
        assert.deepEqual(Buffer.from(await page.evaluate(() => window.renderBytes)), await fs.readFile(mxl));

        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await page.route('**/webmscore.js', route => route.abort(), { times: 1 });
        await drop([study('mid')], 'music-area', true);
        await page.waitForFunction(() => document.querySelector('#score-file-hint').textContent.includes('Could not open grand-staff-repeat.mid'));
        // Hold the actual converter download so the competing drop lands during preparation.
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.route('**/webmscore.js', async route => { await gate; await route.continue(); });
        const converterRequested = page.waitForRequest('**/webmscore.js');
        await drop([study('mid'), study('pdf')], 'music-area', true);
        await converterRequested;
        await drop([mxl, path.join(fixtures, 'wide-measure.pdf')], 'music-area', false);
        await hint(/score is opening/);
        await drop([mxl], 'music-area', false);
        await hint(/score is opening/);
        release();
        await loaded('grand-staff-repeat.musicxml');

        assert.equal(await page.evaluate(() => CompanionPDF.attachment().file.name), 'grand-staff-repeat.pdf');

        // Export the small repeat study as real MuseScore files for the drop protocol.
        const museBytes = await page.evaluate(async midi => {
            const score = await WebMscore.load('midi', Uint8Array.from(midi));
            try {
                return [Array.from(await score.saveMsc('mscx')), Array.from(await score.saveMsc('mscz'))];
            } finally { score.destroy(); }
        }, Array.from(await fs.readFile(study('mid'))));
        for (const [index, file] of museFiles.entries()) await fs.writeFile(file, Buffer.from(museBytes[index]));
        for (const input of [...museFiles, ...process.argv.slice(2)]) {
            await page.reload();
            await page.evaluate(() => window.__PT_READY__);
            await drop([path.resolve(input)], 'music-area', true);
            await loaded(path.parse(input).name + '.musicxml');
            console.log('Opened converted fixture:', path.basename(input));
        }
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await drop([study('musicxml')], 'music-area', true);
        await loaded('grand-staff-repeat.musicxml');
        await openPdfMenu(page);
        const pdfChooser = page.waitForEvent('filechooser');
        await el('pdf-attach').click();
        await (await pdfChooser).setFiles(study('pdf'));
        // The mapped fixture now reopens in reading view.
        await el('pdf-view').waitFor({ state: 'visible' });
        assert.equal(await page.evaluate(() => Object.keys(CompanionPDF.attachment().pdf.boxes).length),4);
        await el('pdf-toggle').click();
        await page.locator('[data-view="notation"]').click();
        await el('btn-practice').click();
        await el('mode-wait').check();
        await el('btn-practice').click();
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.isAudioBusy && AppState.expectedNotes.length);
        await page.evaluate(() => {
            for (const { midi } of [...AppState.expectedNotes]) {
                triggerVirtualKey(midi, true, 'ui');
                triggerVirtualKey(midi, false, 'ui');
            }
        });
        await page.waitForFunction(() => AppState.score.correct > 0 && AppState.isAudioBusy && AppState.expectedNotes.some(n => !n.hit));
        const session = () => page.evaluate(() => ({
            data: AppState.currentScoreData, playing: AppState.isPlaying, score: AppState.score,
            position: osmd.cursor.Iterator.CurrentSourceTimestamp.RealValue, pdf: CompanionPDF.attachment().pdf
        }));
        const before = await session();
        assert(before.playing && before.pdf.hash);
        for (const [files, warning] of [
            [[path.join(__dirname, '../assets/audio/salamander/C4.mp3')], /Audio and video/],
            [[path.join(fixtures, 'README.md')], /Unsupported file type/],
            [[fixtures], /folder/], [[xml, mxl], /one digital score file at a time/],
            [[study('pdf'), path.join(fixtures,'wide-measure.pdf')], /one matching PDF/],
            [[study('pdf'), path.join(__dirname,'../assets/audio/salamander/C4.mp3')], /one matching PDF/],
            [[study('pdf'), xml, mxl], /one matching PDF/],
            [[xml, study('pdf'), path.join(__dirname,'../version.json')], /JSON files separately/]
        ]) {
            await drop(files);
            await hint(warning);
            assert.deepEqual(await session(), before);
        }
        const cancelPdf = page.waitForEvent('dialog').then(async dialog => {
            const message = dialog.message();
            await dialog.dismiss();
            assert.match(message, /Replace .*grand-staff-repeat.pdf/);
        });
        await Promise.all([drop([path.join(fixtures,'wide-measure.pdf')]), cancelPdf]);
        assert.deepEqual(await session(), before);
        // Replace an active, graded session without carrying its PDF or results forward.
        await drop([mxl]);
        await loaded('pickup-labels.mxl');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment()), null);
        assert.equal(await page.evaluate(() => AppState.score.correct), 0);
        await drop([xml], 'btn-scores');
        await loaded('study.XML');
        await drop([study('mid')]);
        await loaded('grand-staff-repeat.musicxml');
        await el('btn-scores').press('Enter');
        await page.locator('#scores-panel.is-open').waitFor({ state: 'visible' });
        const picker = page.waitForEvent('filechooser');
        await el('btn-scores-open-file').press('Enter');
        await (await picker).setFiles(mxl);
        await loaded('pickup-labels.mxl');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment()), null);
        // A PDF by itself belongs to the existing score, without reloading or converting it.
        await page.evaluate(() => { window.loadedScore = osmd.Sheet; });
        await drop([study('pdf')], 'btn-scores');
        await el('pdf-map').waitFor();
        assert(await pdfDialog.isHidden());
        assert(await page.evaluate(() => osmd.Sheet === loadedScore && CompanionPDF.attachment().file.name === 'grand-staff-repeat.pdf'));
        page.once('dialog', dialog => dialog.accept());
        await drop([path.join(fixtures,'wide-measure.pdf')], 'pdf-view');
        await page.waitForFunction(() => !activeScoreLoads && CompanionPDF.attachment().file.name === 'wide-measure.pdf');
        assert(await page.evaluate(() => osmd.Sheet === loadedScore));
        // A pair is an explicit replacement in either order, even over the existing PDF.
        const wide = ext => path.join(fixtures, 'wide-measure.' + ext);
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await drop([wide('pdf'), wide('musicxml')], 'music-area', true);
        await loaded('wide-measure.musicxml');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment().file.name), 'wide-measure.pdf');
        assert(await pdfDialog.isHidden() && await el('pdf-map').isVisible());
        assert.equal(await el('pdf-toggle').evaluate(b => getComputedStyle(b, '::after').backgroundColor), 'rgb(255, 189, 85)');
        await el('pdf-map').click();
        for (const [view, width] of [['notation', 320], ['pdf', 390], ['split', 1280]]) {
            await page.setViewportSize({width, height:820});
            await el('pdf-toggle').click();
            await page.locator('[data-view=' + view + ']').click();
            await el('pdf-toggle').click();
            const menu = await el('pdf-view-menu').boundingBox();
            assert(menu.x >= 0 && menu.x + menu.width <= width && menu.y + menu.height <= 820);
            await el('pdf-view-mark').press('Enter');
            assert(await el('pdf-view-menu').isHidden() && await el('pdf-map').isVisible());
            const selected = () => page.locator('#pdf-view-menu [aria-pressed=true]').evaluateAll(nodes => nodes.map(n => n.dataset.view));
            assert.deepEqual(await selected(), [view]);
            await el('pdf-map').click();
            assert.deepEqual(await selected(), [view]);
            assert.equal(await el('pdf-view').isVisible(), view !== 'notation');
            assert.equal(await el('pdf-divider').isVisible(), view === 'split');
            assert(await el('pdf-toggle').evaluate(b => b.hasAttribute('data-unmarked')));
        }
        await drop([broken, study('pdf')], 'pdf-view');
        await page.waitForFunction(() => !activeScoreLoads && document.querySelector('#score-file-hint').textContent.includes('Could not open broken'));
        assert.equal(await page.evaluate(() => CompanionPDF.attachment().file.name), 'wide-measure.pdf');
        await drop([xml, study('pdf')], 'pdf-view');
        await loaded('study.XML');
        assert.equal(await page.evaluate(() => Object.keys(CompanionPDF.attachment().pdf.boxes).length), 4);
        assert(await el('pdf-map').isHidden());
        assert.equal(await el('pdf-toggle').getAttribute('data-unmarked'), null);
        await el('file-input').setInputFiles([wide('pdf'), wide('musicxml')]);
        await loaded('wide-measure.musicxml');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment().file.name), 'wide-measure.pdf');
        await drop([mxl], 'pdf-view');
        await loaded('pickup-labels.mxl');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment()), null);
        await drop([wide('pdf'), wide('musicxml')], 'btn-scores');
        await loaded('wide-measure.musicxml');
        assert.equal(await page.evaluate(() => CompanionPDF.attachment().file.name), 'wide-measure.pdf');
        await el('file-input').setInputFiles([
            {name:'study.XML', mimeType:'application/xml', buffer:await fs.readFile(xml)},
            {name:'invalid.pdf', mimeType:'application/pdf', buffer:Buffer.from('bad PDF')}
        ]);
        await loaded('study.XML');
        await hint(/PDF could not be attached/);
        assert.equal(await page.evaluate(() => CompanionPDF.attachment()), null);
        assert.deepEqual(errors, []);
        console.log('Single and paired score replacement, active practice, failed loads, competing drops, conversion, PDF views and keyboard opening passed.');
    } finally {
        await browser.close();
        for (const file of [xml, broken, ...museFiles]) await fs.rm(file, { force: true });
        await fs.rmdir(temp);
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
