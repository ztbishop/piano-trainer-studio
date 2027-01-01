// Compare native navigation with normal and looped trainer playback.
const assert = require('node:assert/strict');
const starter = require('../assets/Starter_Scores.json');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const note = '<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>';
const direction = (sign,sound) => '<direction><direction-type>'+sign+'</direction-type><sound '+sound+'/></direction>';
const start = '<barline location="left"><repeat direction="forward"/></barline>';
const end = '<barline location="right"><repeat direction="backward"/></barline>';
const ending = (side,num,type,repeat='') => '<barline location="'+side+'"><ending number="'+num+'" type="'+type+'"/>'+repeat+'</barline>';
const examples = [
    ['repeat',[start+note,note+end,note],[1,2,1,2,3]],
    ['endings',[start+note,ending('left',1,'start')+note+ending('right',1,'stop','<repeat direction="backward"/>'),
        ending('left',2,'start')+note+ending('right',2,'discontinue'),note],[1,2,1,3,4]],
    ['ds-coda',[note,direction('<segno/>','segno="s"')+note,note+direction('<words>To Coda</words>','tocoda="c"'),
        note,note+direction('<words>D.S. al Coda</words>','dalsegno="s"'),direction('<coda/>','coda="c"')+note],[1,2,3,4,5,2,3,6]],
    ['dc-fine',[note,note+direction('<words>Fine</words>','fine="yes"'),note+direction('<words>D.C. al Fine</words>','dacapo="yes"')],[1,2,3,1,2]]
];
function score(bars) {
    const attrs='<attributes><divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
    return '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P"><part-name>Piano</part-name></score-part></part-list><part id="P">'+
        bars.map((bar,i)=>'<measure number="'+(i+1)+'">'+(i?'':attrs+direction('<words>Presto</words>','tempo="240"'))+bar+'</measure>').join('')+'</part></score-partwise>';
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const native=await browser.newPage();
        await native.setContent('<div id="score"></div>');
        await native.addScriptTag({path:'assets/js/opensheetmusicdisplay.min.js'});
        const app=await browser.newPage({viewport:{width:1366,height:820}});
        await app.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
        await app.addInitScript(()=>{localStorage.setItem('pt_firstRunIntroSeen','true');localStorage.setItem('pt_playCountInEnabled','false');Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});});
        await app.goto(origin);
        await app.evaluate(() => window.__PT_READY__);
        await app.waitForFunction(()=>typeof playbackLoop==='function');
        await app.evaluate(()=>{
            const build=buildExpectedNotesFromEntries;
            buildExpectedNotesFromEntries=function(entries,bar,time){
                if (AppState.isPlaying) window.visits.push(bar+1);
                return build(entries,bar,time);
            };
        });
        for(const [name,bars,expected] of examples) {
            const xml=score(bars);
            const order=await native.evaluate(async xml=>{
                const renderer=new opensheetmusicdisplay.OpenSheetMusicDisplay('score',{autoResize:false});
                await renderer.load(xml);
                const it=renderer.Sheet.MusicPartManager.getIterator(), result=[];
                while(!it.EndReached && result.length<32) {result.push(it.CurrentMeasureIndex+1);it.moveToNext();}
                return result;
            },xml);
            const filename=name+'.musicxml';
            await app.locator('#file-input').setInputFiles({name:filename,mimeType:'application/xml',buffer:Buffer.from(xml)});
            await app.waitForFunction(n=>AppState.currentScoreFileName===n,filename);
            await app.locator('#btn-practice').click();
            await app.locator('#mode-realtime').check();
            await app.evaluate(()=>{window.visits=[];});
            await app.locator('#btn-play').click();
            await app.waitForFunction(()=>window.visits.length && !AppState.isPlaying,null,{timeout:15000});
            const visited=await app.evaluate(()=>window.visits);
            console.log(name,JSON.stringify({written:expected,osmd:order,trainer:visited}));
            assert.deepEqual(visited,order);
            assert.deepEqual(order,expected);

            for (const mode of name === 'repeat' ? ['realtime','wait','follow'] : ['realtime']) {
                await app.locator('#btn-practice').click();
                await app.locator('#mode-' + mode).check();
                await app.locator('#btn-looper').click();
                await app.locator('#check-looper').check();
                const first = 2;
                const last = name === 'repeat' ? 2 : bars.length;
                for (const [field,value] of [['max',last],['min',first]]) {
                    await app.locator('#val-loop-' + field).fill(String(value));
                    await app.locator('#val-loop-' + field).press('Tab');
                }
                await app.locator('#btn-reset').click();
                await app.evaluate(() => { window.visits = []; });
                await app.locator('#btn-play').click();
                const written = Array.from({length:last-first+1}, (_,i) => i+first);
                const looped = [...written,first];
                for (let i = 0; i < looped.length; i++) {
                    await app.waitForFunction(index => window.visits.length > index, i);
                    if (mode !== 'realtime' && i < looped.length - 1) {
                        await app.evaluate(() => {
                            const pitch = AppState.expectedNotes.find(note => !note.hit).midi;
                            triggerVirtualKey(pitch, true);
                            triggerVirtualKey(pitch, false);
                        });
                    }
                }
                assert.deepEqual(await app.evaluate(n => window.visits.slice(0,n), looped.length),looped);
                if (mode === 'wait') {
                    // Disable Loop while the closing group is still waiting for input.
                    await app.locator('#btn-looper').click();
                    await app.locator('#check-looper').uncheck();
                    await app.evaluate(() => {
                        const pitch = AppState.expectedNotes.find(note => !note.hit).midi;
                        triggerVirtualKey(pitch, true);
                        triggerVirtualKey(pitch, false);
                    });
                    await app.waitForFunction(() => window.visits.length === 3);
                    assert.deepEqual(await app.evaluate(() => window.visits), [2,2,1]);
                }
                await app.locator('#btn-play').click();
                console.log(name, mode, 'loop', looped);
                if (!await app.locator('#looper-popup').isVisible()) await app.locator('#btn-looper').click();
                await app.locator('#check-looper').uncheck();
            }
        }

        const demo = starter.scores.find(entry => entry.fileName === 'bach-musette-in-d-bwv-anh-126.mxl');
        await app.locator('#file-input').setInputFiles({
            name:demo.fileName, mimeType:'application/vnd.recordare.musicxml', buffer:Buffer.from(demo.rawData.bytes)
        });
        await app.waitForFunction(name => AppState.currentScoreFileName === name && !activeScoreLoads, demo.fileName);
        if (!await app.locator('#looper-popup').isVisible()) await app.locator('#btn-looper').click();
        await app.locator('#check-looper').check();
        await app.locator('#check-loop-countin').uncheck();
        for (const [field,value] of [['max',8],['min',7]]) {
            await app.locator('#val-loop-' + field).fill(String(value));
            await app.locator('#val-loop-' + field).press('Tab');
        }
        await app.locator('#btn-reset').click();
        await app.evaluate(() => { window.visits = []; });
        await app.locator('#btn-play').click();
        await app.waitForFunction(() => window.visits.includes(8) && window.visits.at(-1) !== 8);
        await app.locator('#btn-play').click();
        const musette = await app.evaluate(() => window.visits.filter((bar,i) => bar !== window.visits[i-1]));
        assert.deepEqual(musette.slice(0,3),[7,8,7]);
        console.log('Musette in D, measures 7–8',musette);
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
