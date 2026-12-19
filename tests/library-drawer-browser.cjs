// Disposable Chrome profile only. Run with Playwright against the local app server.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture = ext => path.join(__dirname, 'fixtures', 'grand-staff-repeat.' + ext);

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const context = await browser.newContext({viewport:{width:1160, height:840}});
        await context.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await context.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
            const getAll = IDBObjectStore.prototype.getAll;
            window.fullReads = 0;
            IDBObjectStore.prototype.getAll = function (...args) {
                if (this.name === 'scores') window.fullReads++;
                return getAll.apply(this, args);
            };
        });
        const page = await context.newPage();
        page.setDefaultTimeout(9000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const el = id => page.locator('#' + id);
        const button = name => page.getByRole('button', {name,exact:true});
        const reads = () => page.evaluate(() => window.fullReads);
        const resize = async (width, height = 840) => {
            await page.setViewportSize({width,height});
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        };
        const snap = async name => {
            if (process.env.PT_TEST_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PT_TEST_SCREENSHOTS, name+'.png')});
        };
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => window.ScoresUI && window.CompanionPDF);
        const music = await fs.readFile(fixture('musicxml'), 'utf8');
        // Desktop folder management and active score visibility across drawer visits.
        const review = await browser.newPage({viewport:{width:1160,height:840}});
        review.setDefaultTimeout(8000);
        await review.addInitScript(()=>localStorage.setItem('pt_firstRunIntroSeen','true'));
        await review.route(/^https?:/,route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
        await review.goto(origin);
        await review.evaluate(()=>window.__PT_READY__);
        const control = name=>review.getByRole('button',{name,exact:true});
        const panel = review.locator('#scores-panel');
        const reopen = async()=>{
            await review.keyboard.press('Escape');
            await panel.waitFor({state:'hidden'});
            await review.click('#btn-scores');
            await control('Manage scores').waitFor();
        };
        await review.click('#btn-scores');
        await control('Manage folders').click();
        await review.locator('.folder-management').getByText(/No custom folders/).waitFor();
        for (const name of ['Select All','Export','Delete']) assert(await control(name).isDisabled());
        await control('Cancel').click();
        await control('Manage folders').click();
        review.once('dialog',d=>d.accept('Scales'));
        await control('New Folder').click();
        await control('Scales').waitFor();
        await control('All Scores').click();
        await review.locator('.scores-folder-list-item.is-active',{hasText:'All Scores'}).waitFor();
        await control('Scales').click();
        const chosen = review.locator('.scores-folder-list-item.is-active',{hasText:'Scales'});
        await chosen.waitFor();
        assert(await chosen.evaluate(el=>el.matches(':hover') && getComputedStyle(el).backgroundImage!=='none'));
        await control('Manage scores').click();
        assert.match(await review.locator('#scores-status').textContent(),/No scores in this view/);
        await control('Manage folders').click();
        await control('Select All').waitFor();
        assert(await review.locator('.folder-management button').evaluateAll(buttons=>buttons.length===4 && buttons.every(b=>
            b.offsetWidth>0 && b.scrollWidth<=b.clientWidth+1 &&
            b.offsetTop===buttons[0].offsetTop)));
        const folderRow=review.locator('.scores-split-folders .scores-manage-row-button');
        await folderRow.click();
        assert.equal(await folderRow.getAttribute('aria-pressed'),'true');
        await review.getByText('1 selected',{exact:true}).waitFor();
        assert(await review.locator('.folder-management button').evaluateAll(buttons=>buttons.length===4 && buttons.every(b=>
            b.offsetWidth>0 && b.scrollWidth<=b.clientWidth+1 &&
            b.offsetTop===buttons[0].offsetTop)));
        await control('Cancel').click();
        const longTitle='Practice'.repeat(20);
        await review.evaluate(async ({music,longTitle})=>{
            const [folder]=await ScoreLibrary.getAllFolders();
            const song=await ScoreLibrary.saveScore({title:longTitle,rawData:music,fileName:'study.musicxml',fileType:'musicxml',folderId:folder.id});
            await ScoreLibrary.duplicateScore(song.id);
            await ScoresUI.openScore(song);
        },{music,longTitle});
        await panel.waitFor({state:'hidden'});
        await review.click('#btn-scores');
        const badge=review.locator('.scores-item-badge');
        await badge.waitFor();
        assert.equal(await badge.innerText(),'Active');
        const actions=control('Actions for '+longTitle);
        await actions.hover();
        assert(await actions.evaluate(b=>b.parentElement.scrollWidth<=b.parentElement.clientWidth+1));
        await control('Manage scores').click();
        await control('Move').waitFor();
        await control('Select All').click();
        await review.getByText('2 selected',{exact:true}).waitFor();
        assert.equal(await badge.count(),1);
        await control('Manage folders').click();
        await control('Select All').click();
        const warning = review.waitForEvent('dialog').then(async dialog=>{
            const text = dialog.message();
            await dialog.dismiss();
            return text;
        });
        await control('Delete').click();
        assert.match(await warning,/2 saved scores/);
        await control('Cancel').click();
        await control('Manage scores').click();
        await reopen();
        await actions.click();
        await control('Download Trainer File').waitFor();
        await review.close();
        console.log('Passed empty folder guidance, hover highlight, folder selection, active edition and row actions after reopening.');
        const pdf = await fs.readFile(fixture('pdf'));
        const ids = await page.evaluate(async ({music,pdf}) => {
            const ids = [];
            for (const [index,name] of ['First','Second'].entries()) {
                const folder = await ScoreLibrary.createFolder(name);
                const fileName = name+'.pdf';
                const file = new File([Uint8Array.from(pdf),'\n% '+name+'\n'], fileName, {type:'application/pdf'});
                const hash = LibraryPDF.hash(await file.arrayBuffer());
                const boxes = {1:{page:1,x:.1,y:.1,w:.5,h:.3}};
                const saved = await ScoreLibrary.saveScore({title:'Study',folderId:folder.id,fileName:'study.musicxml',
                    fileType:'musicxml',rawData:music,lastOpenedAt:10+index,
                    attachment:{file,pdf:{hash,fileName,pageCount:2,boxes,mapping:[1,2,1,2,3,4]}}});
                ids.push(saved.id);
            }
            await ScoreLibrary.transaction(['scores','catalog'],'readwrite',stores => {
                for (let n=0; n<100; n++) ScoreLibrary.writeScore(stores,{id:'s'+n,title:'Song '+n,fileType:'xml',fileName:n+'.xml',
                    rawData:'<score-partwise/>',lastOpenedAt:n < 5 ? n + 1 : null});
            });
            return ids;
        }, {music,pdf:[...pdf]});
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await page.waitForFunction(() => window.ScoresUI && window.CompanionPDF);
        assert.deepEqual(await page.evaluate(async () => (await ScoreLibrary.getRecentScores(1)).map(s=>s.id)), [ids[1]]);
        const recent = page.locator('#recent-list button').first();
        await recent.waitFor();
        assert.equal(await recent.getAttribute('title'),'Study · Second');
        assert.equal(await page.locator('#recent-list button').count(),3);
        for (const [width,height,expected] of [[1024,680,3],[1024,630,2],[320,568,1],[844,390,3],[667,375,2],[568,320,1],[1160,840,3]]) {
            await resize(width,height);
            assert.equal(await page.locator('#recent-list button:visible').count(),expected);
            assert(await el('score-empty-state').evaluate(node =>
                node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth), 'Welcome overflow at '+width+'x'+height);
        }
        await recent.press('Enter');
        await page.waitForFunction(() => CompanionPDF.attachment()?.pdf.fileName==='Second.pdf');
        assert.equal(await reads(),0,'Opening a recent score should use an ID lookup');
        const editions = await page.evaluate(async ids => {
            const rows = await ScoreLibrary.getScoresByIds(ids);
            return Promise.all(rows.map(row=>HandAssignment.sourceIdentity(row)));
        },ids);
        assert.notEqual(editions[0],editions[1],'Pre-existing editions become independent on open');
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await recent.waitFor();
        await resize(390);
        await resize(1160);
        for (let n=1;n<=10;n++) await resize(1160,840+n);
        assert.equal(await reads(),0,'No whole-library reads for startup, recent lookup or hidden resizes');
        await el('btn-scores').click();
        await button('Manage folders').waitFor();
        assert.equal(await page.evaluate(() => scoreSearchTitles.size),0);
        const initialReads = await reads();
        assert.equal(initialReads,0,'Ordinary browsing should use the catalog without reading all music');
        await resize(900);
        for (const label of ['Manage folders','Manage scores']) {
            assert(await button(label).evaluate(b => {
                const own = b.getBoundingClientRect(), pane = b.closest('.scores-split-pane').getBoundingClientRect();
                return own.left >= pane.left && own.right <= pane.right && b.clientWidth >= b.scrollWidth;
            }));
        }
        await snap('library-desktop');
        await resize(1160);
        assert.equal(await reads(),initialReads,'Same-layout resize should preserve the drawer');
        const exportSelection = async control => {
            const [file] = await Promise.all([page.waitForEvent('download'), control.click()]);
            const data = JSON.parse(await fs.readFile(await file.path(),'utf8'));
            assert(!('history' in data.practice));
            const target = await browser.newPage();
            try {
                await target.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
                await target.goto(origin);
                await target.evaluate(() => window.__PT_READY__);
                const restored = await target.evaluate(async data => {
                    await ScoreLibrary.importBackup(data);
                    return ScoreLibrary.exportBackup();
                }, data);
                // Merge assigns local timestamps and provenance to older entries.
                const content = ({title,fileName,rawData,folderId,pdf}) => ({title,fileName,rawData,folderId:folderId ?? null,pdf});
                assert.deepEqual(restored.scores.map(content), data.scores.map(content));
                assert.deepEqual(restored.pdfs, data.pdfs);
            } finally { await target.close(); }
            return data;
        };
        await button('Manage scores').click();
        const last = page.locator('.scores-item-button.scores-manage-row-button').last();
        await last.waitFor();
        const before = await reads();
        await last.click();
        assert.equal(await last.getAttribute('aria-pressed'),'true');
        assert(await last.evaluate(row => row===document.activeElement && row.parentElement.scrollTop>0));
        assert(await button('Move').isEnabled());
        await last.press('Space');
        assert(await button('Move').isDisabled());
        assert.equal(await reads(),before);
        assert(await button('Export').isDisabled());
        await page.locator('.scores-item-button').first().click();
        await last.click();
        const selected = await exportSelection(button('Export'));
        assert.equal(selected.scores.length,2);
        assert.equal(selected.folders.length,0);
        assert(!selected.pdfs);
        await button('Cancel').click();
        await button('Manage scores').waitFor();
        await resize(390);
        // Wait for the phone drawer to replace the desktop rows after resize.
        await page.locator('.scores-browser-body').getByRole('button',{name:'Manage folders'}).press('Enter');
        await page.locator('.scores-manage-row-button').filter({hasText:'First'}).press('Space');
        await snap('library-folders-phone');
        await button('Second').click();
        assert(await page.locator('.folder-management button').evaluateAll(buttons=>buttons.length===4 && buttons.every(b=>
            b.offsetWidth>0 && b.scrollWidth<=b.clientWidth+1 &&
            b.offsetTop===buttons[0].offsetTop)));
        const folders = await exportSelection(button('Export'));
        assert.equal(folders.folders.length,2);
        assert.equal(folders.scores.length,2);
        assert.equal(folders.pdfs.length,2);
        await button('Deselect All').click();
        await button('Select All').waitFor();
        assert(await button('Delete').isDisabled());
        await button('Cancel').click();
        await button('Manage folders').waitFor();
        await button('First').click();
        await button('Actions for Study').click();
        const single = await exportSelection(button('Download Trainer File'));
        assert.deepEqual(single.folders.map(f => f.name),['First']);
        assert.deepEqual(single.scores.map(s => s.pdf.fileName),['First.pdf']);
        assert.equal(single.pdfs.length,1);
        await page.locator('.scores-search').fill('Grand staff repeat study');
        await page.waitForFunction(() => scoreSearchTitles.size > 0);
        await snap('library-search-phone');
        assert.equal(await page.evaluate(() => scoreSearchTitles.size),1,'Only the active folder should be indexed');
        assert.equal(await page.locator('.scores-item-button').count(),1);
        await el('btn-scores').click();
        await el('scores-panel').waitFor({state:'hidden'});

        // Direct open deliberately has no library ID. Same music + title exist in two folders.
        await el('file-input').setInputFiles(fixture('musicxml'));
        await page.waitForFunction(() => !document.querySelector('#pdf-attach').disabled);
        await el('pdf-file').setInputFiles(fixture('pdf'));
        await el('pdf-view').waitFor();
        await el('btn-scores').click();
        await el('scores-library-tools').click();
        const prompts = [];
        page.once('dialog', async prompt => { prompts.push(prompt.message()); await prompt.dismiss(); });
        await el('btn-scores-export-library').click();
        assert.match(prompts[0], /omit unsaved PDF changes/);
        await el('scores-library-tools').click();
        page.once('dialog', prompt => prompt.accept());
        const [download] = await Promise.all([page.waitForEvent('download'),el('btn-scores-export-library').click()]);
        const backup = JSON.parse(await fs.readFile(await download.path(),'utf8'));
        assert.deepEqual(backup.scores.filter(s => s.pdf).map(s => s.pdf.fileName).sort(), ['First.pdf','Second.pdf']);
        const dialog = page.locator('dialog.scores-pdf-destination');
        const choices = dialog.getByLabel('Matching library entries');
        const save = async () => {
            await el('btn-scores-save-current').click();
            await dialog.waitFor();
        };
        const stored = () => page.evaluate(async ids => Promise.all(ids.map(async id =>
            (await ScoreLibrary.getScoreById(id)).pdf.fileName)), ids);
        await save();
        assert(await choices.evaluate(select => select===document.activeElement));
        assert(await button('Save PDF').isDisabled());
        await choices.selectOption({label:'Second / Study · Second.pdf'});
        assert.match(await dialog.innerText(), /Second\.pdf/);
        assert.match(await dialog.innerText(), /grand-staff-repeat\.pdf/);
        assert(await dialog.evaluate(d => d.scrollWidth<=d.clientWidth && d.getBoundingClientRect().right<=innerWidth));
        await snap('library-choice-phone');
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        await page.waitForFunction(() => document.activeElement.id==='btn-scores-save-current');
        assert.deepEqual(await stored(), ['First.pdf','Second.pdf']);

        await resize(1160);
        await save();
        await choices.selectOption({label:'Second / Study · Second.pdf'});
        await snap('library-choice-desktop');
        await page.evaluate(async id => {
            const {pdf} = await ScoreLibrary.getScoreById(id);
            await ScoreLibrary.updatePdfMapping(id,pdf.hash,{},pdf.mapping);
        },ids[1]);
        await button('Replace PDF').click();
        await page.waitForFunction(() => document.querySelector('#scores-status').textContent.includes('changed'));
        assert.deepEqual(await stored(), ['First.pdf','Second.pdf']);
        await save();
        await choices.selectOption({label:'Second / Study · Second.pdf'});
        await button('Replace PDF').click();
        await page.waitForFunction(id => AppState.currentScoreLibraryId===id, ids[1]);
        assert.deepEqual(await stored(), ['First.pdf','grand-staff-repeat.pdf']);
        await page.waitForFunction(() => document.querySelector('#scores-panel').getAttribute('aria-busy')==='false');
        await el('btn-scores').click();
        await el('scores-panel').waitFor({state:'hidden'});
        await page.evaluate(id => ScoresUI.openScore({id}), ids[0]);
        assert.equal(await page.evaluate(() => CompanionPDF.attachment().pdf.fileName),'First.pdf');
        await el('pdf-file').setInputFiles(fixture('pdf'));
        await page.waitForFunction(() => CompanionPDF.attachment()?.pdf.fileName==='grand-staff-repeat.pdf');
        await el('btn-scores').click();
        await save();
        assert.equal(await choices.count(),0,'Opening a library copy keeps the destination explicit');
        await dialog.getByRole('button',{name:'Save a copy'}).click();
        await page.getByLabel('Score title').fill('Separate study');
        await button('Save copy').click();
        await page.locator('dialog').getByRole('button',{name:'Unfiled',exact:true}).click();
        await page.waitForFunction(() => AppState.currentScoreTitle==='Separate study');
        assert.deepEqual(await stored(),['First.pdf','grand-staff-repeat.pdf']);
        assert.equal(await page.evaluate(async () => (await ScoreLibrary.getAllScores()).length),103);
        assert.deepEqual(errors,[]);
        console.log('Passed hidden and visible library reads, recents, scoped search, selection, PDF choices, stale save, exact replacement and separate copy.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
