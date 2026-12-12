// Compare the bundled OSMD by itself with normal Realtime playback.
const assert = require('node:assert/strict');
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
        const app=await browser.newPage();
        await app.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
        await app.addInitScript(()=>{localStorage.setItem('pt_firstRunIntroSeen','true');Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});});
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
        }
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
