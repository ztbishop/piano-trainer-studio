// Usage: node tests/release-upgrade-browser.cjs <extracted v1.61 folder> [candidate folder]
// Set PT_OSMD_UPGRADE=1 to start with the cached 1.62-rc.1 control and verify the renderer switch.
// Simulate a static host through a real HTTP cache. Playwright routing disables caching.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const fixture = ext => path.join(__dirname,'fixtures','grand-staff-repeat.' + ext);
const old = process.argv[2] && fs.realpathSync(process.argv[2]);
const candidate = fs.realpathSync(process.argv[3] || path.resolve(__dirname,'..'));
const osmdUpgrade = process.env.PT_OSMD_UPGRADE === '1';
const previous = osmdUpgrade ? '1.62-rc.1' : '1.61';
assert(old && old !== candidate && require(path.join(old,'version.json')).version === previous,
    'Pass the extracted v' + previous + ' folder as the first argument.');
const release = require(path.join(candidate, 'version.json')).version;
const requests = new Set();
let root = old;
const mime = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
    '.css':'text/css','.svg':'image/svg+xml','.wasm':'application/wasm','.png':'image/png','.md':'text/plain'};
const server = http.createServer((req,res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    if (!/^(index\.html|style\.css|version\.json|README\.(md|html)|(js|assets|docs)\/)/.test(file)
        || /\\|\.\.|:/.test(file) || !fs.existsSync(path.join(root,file))) return res.writeHead(404).end();
    const source = fs.realpathSync(path.join(root,file));
    if (!source.startsWith(root + path.sep) || !fs.statSync(source).isFile()) return res.writeHead(404).end();
    if (root === candidate) requests.add(file);
    res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control',/\.m?js$|\.css$/.test(file) ? 'public, max-age=3600' : 'no-store');
    res.setHeader('Content-Security-Policy',"default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:");
    res.end(fs.readFileSync(source));
});

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
        const site = 'http://127.0.0.1:' + server.address().port + '/';
        const errors = [];
        async function profile() {
            const page = await browser.newPage({viewport:{width:1280,height:860}});
            page.on('pageerror',e => errors.push(e.message));
            page.setDefaultTimeout(12000);
            await page.addInitScript(() => Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined}));
            return page;
        }
        const warm = await profile();
        await warm.goto(site);
        await warm.waitForFunction(() => !!window.CompanionPDF);
        if (osmdUpgrade) assert.match(await warm.evaluate(() => osmd.Version), /^1\.9\.7\b/);
        await warm.locator('#file-input').setInputFiles(fixture('musicxml'));
        await warm.waitForFunction(() => HandAssignment.ready() && !document.querySelector('#pdf-attach').disabled);
        await warm.locator('#pdf-file').setInputFiles(fixture('pdf'));
        await warm.waitForFunction(() => !!CompanionPDF.attachment());
        const {library,settings,key} = await warm.evaluate(async () => {
            const attachment = CompanionPDF.attachment();
            attachment.pdf.boxes[1] = {page:1,x:.08,y:.22,w:.38,h:.16};
            await ScoreLibrary.saveScore({title:'Upgrade study',fileName:'grand-staff-repeat.musicxml',
                fileType:'musicxml',rawData:AppState.currentScoreData,attachment});
            HandAssignment.setCompact(1,2);
            const key = HandAssignment.scoreIdentity();
            for (const [name,value] of Object.entries({pt_appearance:'dark',pt_midiOutVirtualKeyboard:'true',
                pt_ledCount:'240',pt_ledCalibration:'{"60":-2,"64":1}',pt_trainerPianoVolume:'47'}))
                appLocalStorage.setItem(name,value);
            return {library:await ScoreLibrary.exportBackup(),settings:buildSettingsBackupPayload(),key};
        });
        assert.equal(settings.appVersion,previous);
        assert.equal(JSON.parse(settings.settings[key]).staff['1'],'left');
        assert.equal(library.scores[0].pdf.boxes[1].x,.08);
        assert.equal(library.pdfs.length,1);
        console.log('v' + previous + ' created both backups with a marked PDF and non-default hands.');

        root = candidate;
        async function visit(page) {
            await page.goto(site + 'index.html');
            await page.evaluate(() => window.__PT_READY__);
            assert.equal(await page.evaluate(() => APP_VERSION),release);
            if (osmdUpgrade) assert.match(await page.evaluate(() => osmd.Version), /^3\.0\.0\b/);
            assert.deepEqual(errors,[]);
            assert(await page.evaluate(() => typeof CompanionPDF.hasUnsavedPdf === 'function'),
                'The old cached PDF reader survived the release change');
        }
        await visit(warm);
        if (osmdUpgrade) {
            for (const file of ['assets/js/opensheetmusicdisplay.min.js','style.css','js/trainer-core.js',
                'js/feedback-engine.js','js/hand-assignment.js']) assert(requests.has(file), 'Cached ' + file);
        }
        for (const name of ['pdf-companion','pdf-box-review','pdf-editor-layout','pdf-reading-pages','pdf-visits'])
            assert(requests.has('js/' + name + '.js'),name + ' should load from the new release');
        assert(!requests.has('js/score-image-review.js'),'Photo review should stay lazy');

        async function check(page) {
            const saved = await page.evaluate(async () => {
                await ScoreLibrary.init();
                return {library:await ScoreLibrary.exportBackup(),settings:buildSettingsBackupPayload().settings};
            });
            assert.equal(saved.library.scores.length,1);
            assert.deepEqual(saved.library.scores[0].rawData,library.scores[0].rawData);
            assert.deepEqual(saved.library.scores[0].pdf,library.scores[0].pdf);
            assert.deepEqual(saved.library.pdfs,library.pdfs);
            for (const name of ['pt_appearance','pt_midiOutVirtualKeyboard','pt_ledCount','pt_ledCalibration','pt_trainerPianoVolume'])
                assert.equal(saved.settings[name],settings.settings[name],name);
            await page.locator('#btn-scores').click();
            await page.locator('.scores-item-button').filter({hasText:'Upgrade study'}).click();
            await page.locator('#pdf-view').waitFor({state:'visible'});
            await page.locator('.pdf-boxes button[data-measure="1"]').first().waitFor();
            assert(await page.evaluate(() => performance.getEntriesByType('resource')
                .some(entry => entry.name.endsWith('/pdf.min.mjs'))), 'PDF.js loaded on demand');
            assert.equal(await page.evaluate(() => HandAssignment.roleForStaff(1)),'left');
            await page.locator('#btn-help').click();
            await page.locator('#quick-start-steps ol').waitFor();
        }
        await check(warm);
        console.log('Cached upgrade reopened the score, original PDF, markings, hands, routing and calibration.');
        const fresh = await profile();
        await visit(fresh);
        const upload = (id,data) => fresh.locator('#'+id).setInputFiles({name:'Backup.json',
            mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
        await fresh.locator('#btn-scores').click();
        await upload('library-backup-input',library);
        await fresh.locator('dialog').getByRole('button',{name:'Import',exact:true}).click();
        await fresh.waitForFunction(() => document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
        const message = fresh.waitForEvent('dialog').then(async dialog => {
            await dialog.accept();
            return dialog.message();
        });
        const navigation = fresh.waitForEvent('load');
        await upload('input-settings-import',settings);
        assert.match(await message,/Settings imported/);
        await navigation;
        await fresh.evaluate(() => window.__PT_READY__);
        await check(fresh);
        assert.deepEqual(errors,[]);
        console.log('Both v' + previous + ' backups imported and reopened in a separate profile.');
    } finally {
        await browser.close();
        server.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
