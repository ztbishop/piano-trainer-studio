// Isolated Chrome. Test real file pickers and confirm no writes before approval.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
async function main() {

    const browser = await chromium.launch({channel:'chrome',headless:true});
    try {
        const page = await browser.newPage({viewport:{width:390,height:800}});
        page.setDefaultTimeout(8000);
        await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
        await page.addInitScript(()=>Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined}));
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        const snapshot = () => page.evaluate(async()=>ScoreLibrary.exportBackup());
        await page.locator('#btn-scores').click();
        const file = (name,data)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
        const make = names => ({
            version:1,
            folders:[{id:'a',name:'Studies'},{id:'b',name:'Other'}],
            scores:names.map((title,i)=>({id:title,title,folderId:i?'b':'a',
                fileName:title+'.xml',fileType:'xml',rawData:{kind:'text',text:'<score>'+title+'</score>'}}))
        });
        const first = file('One.json',make(['Alpha','Beta','Unused']));
        const second = file('Two.json',make(['Alpha','Gamma']));
        const picker = page.locator('#library-backup-input');
        const dialog = page.locator('dialog.trainer-import');
        const button = name=>dialog.getByRole('button',{name,exact:true});
        await picker.setInputFiles([first,file('Invalid.json',{})]);
        await button('Remove Invalid.json').waitFor();
        assert(await button('Import').isDisabled());
        await button('Remove Invalid.json').click();
        await dialog.locator('[data-picker]').setInputFiles(second);
        await dialog.getByText('Review overlaps (1)').waitFor();
        assert.equal((await snapshot()).scores.length,0);
        await button('Cancel').click();
        assert.equal((await snapshot()).scores.length,0);
        await picker.setInputFiles([first,second]);
        await dialog.getByText('Review overlaps (1)').waitFor();
        await dialog.getByLabel('Choose songs and folders').check();
        await button('Deselect all').click();
        assert(await button('Import').isDisabled());
        const search = dialog.getByRole('searchbox');
        await search.fill('Studies');
        await button('Select matches').click();
        await search.fill('Gamma');
        await dialog.getByLabel('Gamma',{exact:true}).check();
        await search.fill('');
        await dialog.locator('[data-destination] select').selectOption('new');
        await dialog.locator('[data-destination] input').fill('Favorites');
        await dialog.getByText('Advanced options').click();
        await dialog.getByText('Map individual folders').click();
        await dialog.locator('[data-maps] select').last().selectOption('unfiled');
        await dialog.getByLabel('Saved loops').uncheck();
        assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth && el.querySelector('section').scrollWidth<=el.clientWidth+1));
        assert(await button('Import').evaluate(b => {
            const r=b.getBoundingClientRect();
            return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b;
        }), 'Import remains visible with advanced settings open');
        if (process.env.IMPORT_SHOT) await page.screenshot({path:process.env.IMPORT_SHOT});
        await button('Import').click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
        const saved = await snapshot();
        assert.deepEqual(saved.folders.map(f=>f.name),['Favorites']);
        assert.deepEqual(saved.scores.map(s=>s.title).sort(),['Alpha','Gamma']);
        assert.equal(saved.scores.find(s=>s.title==='Gamma').folderId,null);
        assert.equal(saved.scores.find(s=>s.title==='Alpha').folderId,saved.folders[0].id);
        await page.setViewportSize({width:1100,height:780});
        await picker.setInputFiles(first);
        await dialog.getByText('Review overlaps (1)').waitFor();
        await dialog.locator('[data-destination] select').selectOption('unfiled');
        await button('Import').click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.includes('2 scores added'));
        const merged = await snapshot();
        assert.equal(merged.scores.length,4);
        assert.equal(merged.scores.find(s=>s.title==='Alpha').folderId,saved.folders[0].id);
        const policy = dialog.locator('[data-policy] select');
        const review = dialog.locator('[data-overlaps]');
        const commit = async()=>{
            await button('Import').click();
            await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
        };
        const incoming = make(['Alpha','Beta']);
        incoming.scores[0].title='Revised';
        incoming.scores[1].title='Ignored';
        const edited=file('Edited.json',incoming);
        await picker.setInputFiles(edited);
        await policy.selectOption('skip');
        await review.locator('summary').click();
        await review.locator('select').first().selectOption('replace');
        await dialog.getByText(/Replace existing · 1/).waitFor();
        page.once('dialog',d=>d.dismiss());
        await button('Import').click();
        assert(await dialog.isVisible());
        assert.deepEqual((await snapshot()).scores,merged.scores);
        page.once('dialog',d=>d.accept());
        await commit();
        const replaced=await snapshot();
        assert.equal(replaced.scores.find(s=>s.title==='Revised').folderId,saved.folders[0].id);
        assert(replaced.scores.some(s=>s.title==='Beta'));
        assert.equal(replaced.scores.length,4);
        await page.setViewportSize({width:390,height:800});
        await picker.setInputFiles([edited,edited]);
        await policy.selectOption('copy');
        await review.locator('summary').click();
        await review.getByText('New song · Revised (Copy 2)').waitFor();
        assert(await dialog.evaluate(el=>el.querySelector('section').scrollWidth<=el.clientWidth+1));
        if (process.env.CONFLICT_SHOT) await page.screenshot({path:process.env.CONFLICT_SHOT});
        await commit();
        const copies=(await snapshot()).scores.filter(s=>s.copyId);
        assert.equal(new Set(copies.map(s=>s.copyId)).size,4);
        assert.deepEqual(copies.map(s=>s.title).sort(),['Ignored (Copy 1)','Ignored (Copy 2)','Revised (Copy 1)','Revised (Copy 2)']);
        const unrelated=make(['Unrelated']);
        unrelated.scores[0].title='Revised';
        await picker.setInputFiles(file('Different.json',unrelated));
        await button('Import').click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.includes('1 scores added'));
        assert.equal((await snapshot()).scores.filter(s=>s.title==='Revised').length,2);
        const base=make(['Duo']), revision=make(['Duo']);
        revision.scores[0].title='Duo revised';
        await picker.setInputFiles([file('Base.json',base),file('Revision.json',revision)]);
        await policy.selectOption('replace');
        await dialog.getByText(/Replace existing · 1/).waitFor();
        page.once('dialog',d=>d.accept());
        await commit();
        assert.deepEqual((await snapshot()).scores.filter(s=>s.title.startsWith('Duo')).map(s=>s.title),['Duo revised']);
        await picker.setInputFiles(file('Base.json',base));
        await policy.selectOption('skip');
        await dialog.getByText(/Skip · 1/).waitFor();
        await commit();
        assert.deepEqual((await snapshot()).scores.filter(s=>s.title.startsWith('Duo')).map(s=>s.title),['Duo revised']);
        console.log('Passed mixed decisions, cancelled and confirmed replacement, numbered copies, same-title safety.');
        console.log('Passed file validation, add/remove, cancellation, overlap review, filtered selection, mappings, repeat merge and mobile layout.');
    } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
