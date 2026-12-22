const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage({ viewport: {width:1280, height:800} });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => Object.defineProperty(navigator, 'requestMIDIAccess', { value:undefined }));
        const el = id => page.locator('#' + id);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await el('welcome-demo').click();
        await page.getByText('Bach Musette in D BWV anh 126', {exact:true}).first().click();
        await page.waitForFunction(() => AppState.currentScoreData instanceof ArrayBuffer && !activeScoreLoads);
        await el('btn-audio').click();
        await page.click('#playback-sound > summary');
        const staffDynamics = el('check-staff-dynamics');
        assert(await staffDynamics.isEnabled() && !await staffDynamics.isChecked());
        await staffDynamics.check();
        await el('btn-practice').click();
        await page.click('.practice-hand-assignment summary');
        await el('assignment-advanced').click();
        const assignment = page.locator('#assignment-details select').first();
        await assignment.selectOption('ignore');
        await el('assignment-mode').selectOption('voice');
        await assignment.selectOption('left');

        // The PDF is just a mapping fixture. Its pitches need not match the demo.
        await el('pdf-file').setInputFiles(require('node:path').join(__dirname, 'fixtures', 'grand-staff-repeat.pdf'));
        await el('pdf-find').click();
        await el('pdf-use-score').click();
        const save = async () => {
            await el('btn-scores').click();
            await el('btn-scores-save-current').click();
            await page.click('.scores-save-dialog button[type=submit]');
            await page.locator('.scores-folder-dialog').getByText('Unfiled', {exact:true}).click();
            await page.waitForFunction(() => AppState.currentScoreLibraryId &&
                document.querySelector('#scores-panel').getAttribute('aria-busy') === 'false');
        };
        await save();
        const roles = () => page.evaluate(() => [HandAssignment.scoreIdentity(), HandAssignment.snapshot().state,
            document.querySelector('#assignment-mode [value=voice]').disabled]);
        const original = await roles();
        assert.equal(original[1].staff['1'], 'ignore');
        assert(Object.values(original[1].voice).includes('left'));
        assert.equal(original[2], false);
        await page.evaluate(() => {
            window.beforeTranspose = {bytes: AppState.currentScoreData.slice(0), id: AppState.currentScoreLibraryId,
                name:AppState.currentScoreFileName, pdf:CompanionPDF.attachment().pdf};
        });
        async function controls() {
            await el('btn-transpose').click();
        }
        await controls();
        assert(await el('btn-transpose-reset').isDisabled());
        await el('transpose-mode').selectOption('semitone');
        for (const shift of [2, -1]) {
            await el('transpose-semitones').fill(String(shift));
            await el('btn-transpose-apply').click();
            await page.waitForFunction(() => AppState.transpose.active && !activeScoreLoads);
            assert(await staffDynamics.isChecked(), 'Transposition keeps the original dynamics preference');
            assert.deepEqual(await roles(), original);
            assert(await page.evaluate(() => typeof AppState.currentScoreData === 'string' &&
                AppState.currentScoreFileName.endsWith('.musicxml') && !AppState.currentScoreLibraryId &&
                !CompanionPDF.attachment()));
        }
        await save();
        assert(await page.evaluate(() => AppState.currentScoreLibraryId !== beforeTranspose.id));
        await controls();
        await el('btn-transpose-reset').click();
        await page.waitForFunction(() => !AppState.transpose.active && !activeScoreLoads);
        const checkSource = async () => {
            assert(await staffDynamics.isChecked(), 'Reset and reopen restore staff dynamics');
            assert.deepEqual(await roles(), original);
            assert(await page.evaluate(() => AppState.currentScoreLibraryId === beforeTranspose.id &&
                AppState.currentScoreFileName === beforeTranspose.name &&
                ScoreLibrary.sameScoreData(AppState.currentScoreData, beforeTranspose.bytes) &&
                JSON.stringify(CompanionPDF.attachment()?.pdf) === JSON.stringify(beforeTranspose.pdf)));
        };
        await checkSource();
        await el('btn-scores').click();
        await page.waitForFunction(() => document.querySelector('#scores-current-state').textContent.startsWith('Saved as'));
        assert.equal(await page.evaluate(async () => (await ScoreLibrary.getAllScores()).length), 2);
        await page.evaluate(() => ScoresUI.openScore({id:beforeTranspose.id}));
        await checkSource();
        console.log('Original MXL, staff/voice assignments, PDF mapping and library binding survived repeated shifts, saving a transformed copy, reset and reopen.');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
