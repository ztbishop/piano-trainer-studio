// Disposable Chrome profiles. Use the same music for every edition.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const origin=process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const fixture=ext=>fs.readFileSync(path.join(__dirname,'fixtures','grand-staff-repeat.'+ext));
(async()=>{
    const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
    const errors=[];
    async function start() {
        const page=await browser.newPage({viewport:{width:1280,height:820}});
        page.setDefaultTimeout(10000);
        page.on('pageerror',e=>errors.push(e.message));
        await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
        await page.addInitScript(()=>{
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        return page;
    }
    try {
        const p=await start();
        const button=name=>p.getByRole('button',{name,exact:true});
        const menu=async()=>{if (!await p.locator('#scores-panel').isVisible()) await p.click('#btn-scores');};
        const original=await p.evaluate(async ({music,pdf})=>{
            const file=new File([new Uint8Array(pdf)],'print.pdf',{type:'application/pdf'});
            const hash=LibraryPDF.hash(await file.arrayBuffer());
            const source=await ScoreLibrary.saveScore({title:'Study',fileName:'study.musicxml',fileType:'musicxml',rawData:music,
                attachment:{file,pdf:{hash,fileName:file.name,pageCount:2,boxes:{1:{page:1,x:.1,y:.1,w:.5,h:.3}},mapping:[1,2,1,2,3,4]}}});
            const key=await HandAssignment.sourceIdentity(source);
            localStorage.setItem(key,JSON.stringify({mode:'staff',staff:{1:'right',2:'left'},voice:{},playAccompaniment:false}));
            localStorage.setItem(scoreLoopKey(key),JSON.stringify({enabled:true,min:1,max:3}));
            return source.id;
        },{music:fixture('musicxml').toString(),pdf:[...fixture('pdf')]});
        await menu();
        await button('Actions for Study').click();
        await button('Make a copy').click();
        await button('Actions for Study (Copy 1)').waitFor();
        const first=await p.evaluate(async()=> (await ScoreLibrary.getAllScores()).find(s=>s.copyId));
        const open=async id=>p.evaluate(async id=>{
            await ScoresUI.openScore({id});
            return {id:AppState.currentScoreLibraryId,key:HandAssignment.scoreIdentity(),hands:HandAssignment.snapshot().state,
                loop:AppState.looper,boxes:CompanionPDF.attachment()?.pdf.boxes};
        },id);
        const before=await open(first.id);
        assert.equal(before.id,first.id);assert.equal(before.hands.playAccompaniment,false);
        assert.equal(before.loop.min,1);assert(before.boxes[1]);
        const change=async min=>p.evaluate(min=>{
            setLooperRange(min,3);rememberScoreLoop();
            const input=document.getElementById('play-accompaniment');
            input.checked=!input.checked;input.dispatchEvent(new Event('change'));
        },min);
        await change(2);
        const source=await open(original);
        assert.notEqual(source.key,before.key);assert.equal(source.hands.playAccompaniment,false);
        assert.equal(source.loop.min,1);
        const changed=await open(first.id);
        assert.equal(changed.hands.playAccompaniment,true);assert.equal(changed.loop.min,2);
        await menu();
        await p.click('#btn-scores-save-copy');
        assert.equal(await p.getByLabel('Score title').inputValue(),'Study (Copy 2)');
        await button('Save copy').click();
        await p.locator('dialog').getByRole('button',{name:'Unfiled',exact:true}).click();
        await p.waitForFunction(()=>AppState.currentScoreTitle==='Study (Copy 2)');
        const second=await p.evaluate(()=>({key:HandAssignment.scoreIdentity(),id:AppState.currentScoreLibraryId}));
        assert.notEqual(second.key,changed.key);
        await change(1);
        const result=await p.evaluate(async ({first,second})=>{
            await ScoreLibrary.updatePdfMapping(second.id,first.pdf.hash,{},first.pdf.mapping);
            const scoped=await ScoreLibrary.exportBackup({kind:'scores',ids:[first.id]});
            const backup=await ScoreLibrary.exportBackup();
            return {scoped,backup};
        },{first,second});
        assert.equal(result.scoped.practice.handAssignments.length,1);
        assert.equal(result.scoped.practice.loops[0].min,2);
        assert.equal(result.backup.practice.loops.length,3);
        assert.equal(result.backup.practice.handAssignments.length,3);
        assert.equal(result.backup.pdfs.length,1);
        const target=await start();
        await target.click('#btn-scores');
        const file=data=>({name:'songs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
        await target.locator('#library-backup-input').setInputFiles([file(result.backup),file(result.scoped)]);
        await target.locator('[data-import]').click();
        await target.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
        const updated=structuredClone(result.scoped);
        updated.scores[0].pdf.boxes={};
        updated.practice.loops[0].min=1;
        updated.practice.handAssignments[0].assignment.playAccompaniment=false;
        const transfer=async action=>{
            await target.locator('#library-backup-input').setInputFiles(file(updated));
            await target.locator('[data-policy] select').selectOption(action);
            if(action==='replace')target.once('dialog',d=>d.accept());
            await target.locator('[data-import]').click();
            await target.waitForFunction(()=>document.querySelector('#scores-status').textContent.startsWith('Backup merged:'));
            return target.evaluate(()=>ScoreLibrary.exportBackup());
        };
        const copied=await transfer('copy');
        const additional=copied.scores.find(s=>s.title==='Study (Copy 3)');
        assert.deepEqual(additional.pdf.boxes,{});
        assert.equal(copied.practice.loops.find(l=>l.scoreId===additional.id).min,1);
        assert.equal(copied.practice.handAssignments.find(l=>l.scoreId===additional.id).assignment.playAccompaniment,false);
        assert.equal(copied.practice.loops.find(l=>l.scoreId===first.id).min,2);
        const replaced=await transfer('replace');
        assert.deepEqual(replaced.scores.find(s=>s.id===first.id).pdf.boxes,{});
        assert.equal(replaced.practice.loops.find(l=>l.scoreId===first.id).min,1);
        assert.equal(replaced.practice.handAssignments.find(l=>l.scoreId===first.id).assignment.playAccompaniment,false);
        await target.evaluate(id=>ScoreLibrary.deleteScores([id]),additional.id);
        const restored=await target.evaluate(async ({backup,first,second})=>{
            const repeat=await ScoreLibrary.importBackup(backup);
            const all=await ScoreLibrary.exportBackup();
            await ScoreLibrary.deleteScores([first.id]);
            const after=await ScoreLibrary.exportBackup();
            await ScoresUI.openScore({id:second.id});
            return {repeat,all,after,loop:AppState.looper,hands:HandAssignment.snapshot().state,boxes:CompanionPDF.attachment().pdf.boxes};
        },{backup:result.backup,first,second});
        assert.equal(restored.repeat.added,0);
        assert.equal(restored.all.scores.length,3);
        assert.equal(restored.all.practice.loops.length,3);
        assert.equal(restored.after.scores.length,2);
        assert.equal(restored.after.pdfs.length,1);
        assert(restored.after.scores.find(s=>s.id===original).pdf.boxes[1]);
        assert.equal(restored.loop.min,1);
        assert.equal(restored.hands.playAccompaniment,false);
        assert.deepEqual(restored.boxes,{});
        assert.deepEqual(errors,[]);
        console.log('Passed independent copies, live Save a copy, loops, hand assignments, PDF markings, scoped export, repeated restore and deletion.');
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
