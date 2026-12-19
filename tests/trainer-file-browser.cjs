// Use a disposable browser library and the same score bytes for every edition.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const origin=process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
(async()=>{

    const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
    try {
        const page=await browser.newPage({viewport:{width:390,height:800}});
        page.setDefaultTimeout(12000);
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.addInitScript(()=>{
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        const scores=()=>page.evaluate(()=>ScoreLibrary.getAllScores());
        const song={id:'song',title:'Study',fileName:'study.musicxml',fileType:'musicxml',rawData:{kind:'text',
            text:fs.readFileSync(path.join(__dirname,'fixtures/grand-staff-repeat.musicxml'),'utf8')}};
        const data={version:1,folders:[],scores:[song]};
        const file=(payload,name='Study.JSON')=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
        const input=page.locator('#file-input');
        assert((await input.getAttribute('accept')).split(',').includes('.json'));
        const dialog=page.locator('dialog.trainer-import');
        const open=dialog.getByRole('button',{name:'Import and open'});
        const cancel=async()=>{await dialog.locator('[data-cancel]').click();await dialog.waitFor({state:'detached'});};
        const drop=async payload=>page.evaluate(payload=>{
            const dt=new DataTransfer();
            dt.items.add(new File([JSON.stringify(payload)],'Study.json',{type:'application/json'}));
            document.querySelector('#music-area').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
        },payload);
        await input.setInputFiles(file({settings:true}));
        await dialog.locator('.transfer-error').waitFor();
        assert(await dialog.locator('[data-import]').isDisabled());
        assert(!await open.isVisible());
        await cancel();
        await input.setInputFiles([file(data),file(data,'More.json')]);
        await dialog.getByText('Review overlaps (1)').waitFor();
        assert(!await open.isVisible());
        await cancel();
        const second={...song,id:'second',title:'Second',rawData:{kind:'text',text:'<score/>'}};
        await input.setInputFiles(file({...data,scores:[song,second]}));
        await dialog.getByText(/2 scores selected/).waitFor();
        assert(!await open.isVisible());
        await cancel();
        assert.equal((await scores()).length,0);
        await page.keyboard.press('Escape');
        await drop(data);
        await open.waitFor();
        assert(await open.evaluate(b=>{
            const rect=b.getBoundingClientRect();
            return document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===b;
        }));
        if(process.env.IMPORT_SHOT)await page.screenshot({path:process.env.IMPORT_SHOT});
        await open.click();
        await page.waitForFunction(()=>AppState.currentScoreLibraryId==='song');
        assert.equal((await scores()).length,1);
        await page.setViewportSize({width:1150,height:800});
        await input.setInputFiles(file(data));
        const policy=dialog.locator('[data-policy] select');
        await policy.selectOption('skip');
        await dialog.getByText(/Skip · 1/).waitFor();
        assert(!await open.isVisible());
        await policy.selectOption('copy');
        await dialog.getByText(/Add as a copy · 1/).waitFor();
        await open.click();
        await page.waitForFunction(()=>AppState.currentScoreLibraryId && AppState.currentScoreLibraryId!=='song');
        const saved=await scores();
        assert.equal(saved.length,2);
        const copy=saved.find(row=>row.copyId);
        assert.equal(copy.title,'Study (Copy 1)');
        assert.equal(await page.evaluate(()=>AppState.currentScoreLibraryId),copy.id);
        await input.setInputFiles(file(data));
        await open.waitFor();
        await dialog.locator('[data-import]').click();
        await page.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
        assert.equal(await page.evaluate(()=>AppState.currentScoreLibraryId),copy.id);
        // A colliding source ID with different bytes must open the newly allocated row.
        const changed={...song,title:'Revised study',rawData:{kind:'text',text:song.rawData.text+'\n'}};
        await input.setInputFiles(file({...data,scores:[changed]}));
        await open.click();
        await page.waitForFunction(()=>AppState.currentScoreTitle==='Revised study');
        const revised=(await scores()).find(s=>s.title==='Revised study');
        assert.notEqual(revised.id,'song');
        assert.equal(await page.evaluate(()=>AppState.currentScoreLibraryId),revised.id);
        assert.deepEqual(errors,[]);
        console.log('Passed direct Trainer JSON picker and drop, cancellation, collections, skip, exact copy opening and import without switching.');
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
