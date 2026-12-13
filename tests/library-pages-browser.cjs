// Disposable Chrome profile. --measure reports opening cost without assuming a page size.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const context = await browser.newContext({viewport:{width:1280,height:840}});
        await context.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await context.addInitScript(() => Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined}));
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => window.ScoresUI && window.PracticeUI);
        const music = await fs.readFile(path.join(__dirname,'fixtures','grand-staff-repeat.musicxml'),'utf8');
        const observed = await page.evaluate(async music => {
            const folder = await ScoreLibrary.createFolder('Studies');
            const added = await ScoreLibrary.createFolder('Repertoire');
            let count = 0, built = 0, reads = 0;
            const row = createScoreRow, read = ScoreLibrary.getScoreCatalog;
            createScoreRow = (...args) => {built++; return row(...args);};
            ScoreLibrary.getScoreCatalog = function(...args) {reads++; return read.apply(this,args);};
            window.reads = () => reads;
            const results = [];
            const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
            const button = document.getElementById('btn-scores');
            const panel = document.getElementById('scores-panel');
            for (const size of [500,3200]) {
                await ScoreLibrary.transaction(['scores','catalog'],'readwrite',stores => {
                    while (count < size) {
                        const id = String(++count).padStart(4,'0');
                        const code = count > 3040 ? 'Night' : 'Day';
                        const rawData = music.replace('Grand staff repeat study',code+' study '+id);
                        ScoreLibrary.writeScore(stores,{id, title:'Song '+id, fileName:id+'.musicxml', fileType:'musicxml',
                            rawData, folderId:count>3040 ? folder.id : null});
                    }
                });
                for (let pass=0; pass<3; pass++) {
                    built=reads=0;
                    const start = performance.now();
                    button.click();
                    while (!panel.classList.contains('is-open')) {
                        if (performance.now()-start>8000) throw Error('Scores did not open');
                        await frame();
                    }
                    // Include layout through the next frame without waiting for the CSS fade.
                    panel.getBoundingClientRect();
                    await frame();
                    results.push({size,pass,built,reads,ms:Math.round(performance.now()-start)});
                    closeToolbarPanel(panel,true);
                    await frame();
                }
            }
            return {results,folder:folder.id,added:added.id};
        },music);
        console.table(observed.results);
        if (process.argv.includes('--measure')) return;
        // Checks below exercise row limits and the full filtered selection.
        for (const sample of observed.results) {
            assert.equal(sample.built,50);
            assert.equal(sample.reads,1);
        }
        const snap = async name => {
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({
                path:path.join(process.env.PT_TEST_SCREENSHOTS,name+'.png'), animations:'disabled'
            });
        };
        const button = name => page.getByRole('button',{name,exact:true});
        const range = page.getByLabel('Scores shown');
        const rows = page.locator('.scores-item-button');
        const reads = () => page.evaluate(() => window.reads());
        const all = page.locator('.scores-split-scores [data-select-all], .scores-browser-body [data-select-all]');
        const current = index => page.waitForFunction(n => document.querySelector('.scores-pages select')?.selectedIndex === n,index);
        const fit = async () => assert(await page.locator('.scores-pages').evaluate(nav => {
            const rect = nav.getBoundingClientRect();
            const controls = nav.previousElementSibling.querySelector('.scores-library-toolbar-actions');
            return nav.scrollWidth <= nav.clientWidth && rect.right <= innerWidth &&
                controls.getBoundingClientRect().bottom <= rect.top && nav.nextElementSibling.clientHeight > 0;
        }), 'Page navigation should fit above the list and below all toolbar buttons');
        const reachFirstRow = async () => {
            await rows.first().scrollIntoViewIfNeeded();
            assert(await rows.first().evaluate(el => {
                const rect = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
            }), 'A short screen should scroll to a usable score row');
        };
        await page.locator('#btn-scores').click();
        await current(0);
        assert.equal(await rows.count(),50);
        assert(await button('Previous').isDisabled());
        await fit();
        await snap('pages-desktop');
        await page.setViewportSize({width:1024,height:500});
        await fit();
        await reachFirstRow();
        await snap('pages-landscape');
        await page.setViewportSize({width:1280,height:840});
        const first = await reads();
        await button('Next').press('Enter');
        assert.equal(await rows.first().innerText(),'Song 0051\n0051.musicxml');
        await range.selectOption('62');
        await button('Next').press('Space');
        assert(await button('Next').isDisabled());
        assert(await range.evaluate(el => el === document.activeElement));
        assert.equal(await rows.last().locator('.scores-item-title').innerText(),'Song 3200');
        await button('Previous').click();
        assert.equal(await range.inputValue(),'62');
        assert.equal(await reads(),first,'Page changes should not trigger full reads');

        const search = page.locator('.scores-search');
        await search.fill('Night study');
        await current(0);
        assert.equal(await range.locator('option').count(),4);
        assert(await search.evaluate(el => el===document.activeElement && el.selectionStart===el.value.length));
        await range.selectOption('2');
        await button('Manage scores').click();
        await all.waitFor();
        assert.equal(await range.inputValue(),'2');
        assert.match(await all.innerText(),/Select All \(160\)/);
        await rows.last().click();
        assert(await rows.last().evaluate(el => el===document.activeElement && el.parentElement.scrollTop>0));
        await button('Next').click();
        assert.equal(await rows.count(),10);
        await rows.last().click();
        await button('Previous').click();
        assert.equal(await rows.last().getAttribute('aria-pressed'),'true');
        const beforeBulk = await reads();
        await all.press('Enter');
        await button('Deselect All (160)').waitFor();
        assert(await all.evaluate(el => el === document.activeElement));
        assert.equal(await reads(),beforeBulk);
        assert.equal(await page.evaluate(() => AppState.scoreLibrarySelectedScoreIds.length),160);
        assert.equal(await range.inputValue(),'2');
        await button('Next').click();
        assert.equal(await page.locator('.scores-manage-row-button.is-selected').count(),10);
        await rows.last().click();
        await button('Select All (160)').waitFor();
        assert.equal(await page.evaluate(() => AppState.scoreLibrarySelectedScoreIds.length),159);
        await page.setViewportSize({width:390,height:844});
        await button('Studies').waitFor();
        await button('Studies').click();
        await current(0);
        await button('Manage scores').click();
        await button('Select All (160)').click();
        await button('Deselect All (160)').waitFor();
        await fit();
        await snap('pages-manage-phone');
        await page.setViewportSize({width:320,height:700});
        await fit();
        await snap('pages-manage-narrow');
        await page.setViewportSize({width:320,height:568});
        await fit();
        await reachFirstRow();
        await snap('pages-manage-short');
        await page.setViewportSize({width:390,height:844});
        await range.selectOption('3');
        await rows.last().scrollIntoViewIfNeeded();
        assert(await rows.last().evaluate(el => el.getBoundingClientRect().bottom<=el.parentElement.getBoundingClientRect().bottom+1));
        await button('Move').click();
        const dialog = page.getByRole('dialog');
        assert.match(await dialog.innerText(),/160 selected scores/);
        await dialog.getByRole('button',{name:'Repertoire'}).click();
        await button('Manage scores').waitFor();
        await current(0);
        assert.equal(await page.evaluate(async id => (await ScoreLibrary.getAllScores()).filter(s=>s.folderId===id).length,observed.added),160);
        await fit();
        await snap('pages-phone');
        await range.selectOption('3');
        await button('Actions for Song 3200').click();
        page.once('dialog',d => d.accept('Song 3200 renamed'));
        await button('Rename').click();
        await button('Actions for Song 3200 renamed').waitFor();
        assert.equal(await range.inputValue(),'3');
        await search.fill('No match 999');
        await page.locator('.scores-folder-empty').waitFor();
        assert.equal(await range.count(),0);
        await search.fill('3200 renamed');
        await button('Actions for Song 3200 renamed').waitFor();
        await rows.first().click();
        await page.waitForFunction(() => AppState.currentScoreLibraryId==='3200');
        assert.equal(await page.evaluate(async () => (await ScoreLibrary.getRecentScores(1))[0].title),'Song 3200 renamed');
        assert.deepEqual(errors,[]);
        console.log('Passed bounded score pages, keyboard focus, full search and selection, moves, renaming and recent opening.');
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1;});
