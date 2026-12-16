// Compare each raw renderer with the trainer's XML-read hook.
// Optionally pass the path to a candidate OSMD bundle to test it before installation.
// No local server or private MXL required.
// "raw" documents the two pinned builds' behavior, including their rest cap.
// A changed result calls for reviewing the upstream reader and any workaround.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

// Each study uses 48 divisions per quarter. The lower voice has a spacer,
// an eighth rest, then 13 sixteenths. Correct bass entry is duration + 24.
const studies = [
    {name:'hidden breve', duration:384, raw:192},
    {name:'visible breve', duration:384, raw:192, visible:true},
    {name:'hidden pitched breve', duration:384, raw:384, pitched:true},
    {name:'visible pitched breve', duration:384, raw:384, pitched:true, visible:true},
    {name:'two whole rests', duration:384, raw:384, split:true},
    {name:'forward', duration:384, raw:384, forward:true},
    {name:'no type', duration:384, raw:192, type:''},
    {name:'measure flag', duration:384, raw:192, full:true, type:''},
    {name:'after an eighth', duration:384, raw:192, reverse:true},
    {name:'without backup', duration:384, raw:192, solo:true},
    {name:'long', duration:768, raw:192, type:'long'},
    {name:'dotted whole', duration:288, raw:192, type:'whole', dot:true},
    {name:'whole', duration:192, raw:192, type:'whole'},
    {name:'half', duration:96, raw:96, type:'half'},
    {name:'whole in 2/4', duration:192, raw:96, type:'whole', meter:2},
    {name:'dotted half in 2/4', duration:144, raw:96, type:'half', dot:true, meter:2},
    {name:'breve in 3/4', duration:384, raw:144, meter:3},
    {name:'breve in 6/4', duration:384, raw:288, meter:6},
    {name:'breve in 8/4', duration:384, raw:384, meter:8},
    {name:'breve in 12/4', duration:384, raw:384, meter:12},
    {name:'senza-misura after 4/4', duration:384, raw:192, meter:'free'}
];

function note(duration,type,staff,{pitch,visible=false,full=false,dot=false} = {}) {
    const symbol = pitch
        ? '<pitch><step>' + pitch + '</step><octave>' + (staff === 1 ? 5 : 3) + '</octave></pitch>'
        : full ? '<rest measure="yes"/>' : '<rest/>';
    return '<note' + (visible ? '' : ' print-object="no"') + '>' + symbol +
        '<duration>' + duration + '</duration><voice>' + (staff === 1 ? 1 : 5) + '</voice>' +
        (type ? '<type>' + type + '</type>' : '') + (dot ? '<dot/>' : '') +
        '<staff>' + staff + '</staff></note>';
}

function makeScore({duration,type='breve',meter,visible,full,dot,pitched,split,forward,reverse,solo}) {
    const spacer = split ? note(192,'whole',2).repeat(2)
        : forward ? '<forward><duration>' + duration + '</duration><voice>5</voice><staff>2</staff></forward>'
        : note(duration,type,2,{pitch:pitched ? 'C' : null, visible, full, dot});
    const eighth = note(24,'eighth',2);
    const lower = (reverse ? eighth + spacer : spacer + eighth) + note(12,'16th',2,{pitch:'B',visible:true}).repeat(13);
    // Both voices span the full irregular bar. No upper attack should share
    // the lower run. Keep the upper tail split into sub-measure rests.
    const upper = solo ? '' : note(12,'16th',1,{visible:true}) +
        note(12,'16th',1,{pitch:'D',visible:true}).repeat((duration + 24) / 12 - 1) +
        note(96,'half',1) + note(48,'quarter',1) + note(12,'16th',1) +
        '<backup><duration>' + (duration + 24 + 156) + '</duration></backup>';
    const change = meter === 'free' ? '<senza-misura/>' : '<beats>' + meter + '</beats><beat-type>4</beat-type>';
    return '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P">' +
        '<part-name>Piano</part-name></score-part></part-list><part id="P"><measure number="1"><attributes>' +
        '<divisions>48</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>' +
        '<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' +
        '</attributes>' + note(192,'whole',1,{pitch:'E',visible:true}) + '</measure><measure number="2">' +
        (meter ? '<attributes><time>' + change + '</time></attributes>' : '') + upper + lower +
        '</measure></part></score-partwise>';
}

async function read({xml,hook}) {
    let changed = false;
    document.getElementById('score').replaceChildren();
    const options = {autoResize:false};
    if (hook) options.onXMLRead = original => {
        const adjusted = preserveHiddenRestTiming(original);
        changed = adjusted !== original;
        if (preserveHiddenRestTiming(adjusted) !== adjusted) throw Error('Repeated application changed the XML');
        return adjusted;
    };
    const osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay('score',options);
    await osmd.load(xml);
    function scan() {
        const it = osmd.Sheet.MusicPartManager.getIterator();
        const start = osmd.Sheet.SourceMeasures[1].AbsoluteTimestamp.RealValue;
        const bass = [], upper = [], leadingLengths = [];
        let steps = 0;
        while (!it.EndReached) {
            if (++steps > 200) throw Error('Iterator did not terminate');
            if (it.CurrentMeasureIndex === 1) {
                const at = Math.round((it.currentTimeStamp.RealValue - start) * 192);
                for (const entry of it.CurrentVoiceEntries) for (const n of entry.Notes) {
                    if (entry.ParentVoice.VoiceId === 5 && !bass.length && (n.isRest() || n.halfTone + 12 !== 59)) {
                        leadingLengths.push(n.Length.RealValue * 192);
                    }
                    if (n.isRest() || !n.PrintObject) continue;
                    if (entry.ParentVoice.VoiceId === 1) upper.push(at);
                    if (n.halfTone + 12 === 59) bass.push(at);
                }
            }
            it.moveToNext();
        }
        return {bass,upper,leadingLengths};
    }
    const before = scan();
    osmd.render();
    return {version:osmd.Version,before,after:scan(),changed};
}

async function main() {
    const files = process.argv[2] ? [path.resolve(process.argv[2])] : [
        path.join(__dirname,'../assets/js/OSMD - old versions/_1.9.7_opensheetmusicdisplay.min.js'),
        path.join(__dirname,'../assets/js/opensheetmusicdisplay.min.js')
    ];
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        for (const file of files) {
            const page = await browser.newPage();
            await page.setContent('<div id="score" style="width:1800px"></div>');
            await page.addScriptTag({path:file});
            await page.addScriptTag({path:path.join(__dirname,'../js/score-rests.js')});
            for (const study of studies) {
                const xml = makeScore(study);
                const {version,before,after} = await page.evaluate(read,{xml});
                const label = version + ' ' + study.name;
                const together = before.bass.filter(at => before.upper.includes(at)).length;
                const lead = study.forward ? [24] : study.split ? [192,192,24]
                    : study.reverse ? [24,study.raw] : [study.raw,24];
                const hooked = await page.evaluate(read,{xml,hook:true});
                console.log(label,JSON.stringify({written:study.duration+24,lengths:before.leadingLengths,
                    first:before.bass[0],together,hooked:hooked.before.bass[0]}));
                // A correct result with the hook can mask a native fix. Check both.
                const review = label + ' native rest handling changed. Review or retire preserveHiddenRestTiming ' +
                    'before updating expectations. See docs/DEVELOPMENT.md#oversized-rest-investigation';
                assert.deepEqual(after,before,label + ' changed during render');
                assert.deepEqual(before.leadingLengths,lead,review);
                assert.deepEqual(before.bass,Array.from({length:13},(_,i) => study.raw + 24 + i*12),review);
                if (study.name === 'hidden breve') assert.equal(together,13,label);
                if (study.duration === study.raw) assert.equal(together,0,label);
                const eligible = study.duration > study.raw && !study.visible && !study.full &&
                    !study.solo && study.meter !== 'free';
                assert.equal(hooked.changed,eligible,label + ' eligibility');
                assert.deepEqual(hooked.after,hooked.before,label + ' hook changed during render');
                if (!eligible) assert.deepEqual(hooked.before,before,label + ' control');
                else {
                    assert.deepEqual(hooked.before.bass,Array.from({length:13},(_,i) => study.duration+24+i*12),label);
                    assert.deepEqual(hooked.before.upper,before.upper,label + ' upper voice');
                    assert.equal(hooked.before.leadingLengths.length,lead.length,label + ' extra silent step');
                }
            }
            // Ambiguous or annotated spacers must pass through byte for byte.
            const example = makeScore(studies[0]);
            const lower = '<duration>384</duration><voice>5</voice><type>breve</type>';
            const controls = [
                example.replaceAll('<voice>5</voice>',''),
                example.replace(/(<measure number="2">).*?<backup>/,'$1<forward><duration>564</duration></forward><backup>'),
                example.replace('<backup><duration>564','<backup><duration>540'),
                example.replace(lower,lower.replace('384','432')),
                example.replace(lower,lower.replace('>5<','>6<')),
                example.replace(lower,lower + '<time-modification><actual-notes>3</actual-notes>' +
                    '<normal-notes>2</normal-notes></time-modification>'),
                example.replace('<type>breve</type><staff>2</staff>', '<type>breve</type><staff>2</staff>' +
                    '<notations><fermata/></notations>'),
                example.replace('</backup>','</backup><attributes><divisions>48</divisions></attributes>')
            ];
            for (const xml of controls) {
                assert.notEqual(xml,example);
                assert.equal(await page.evaluate(data => preserveHiddenRestTiming(data),xml),xml);
            }
            await page.close();
        }
    } finally { await browser.close(); }
}

module.exports = {studies,makeScore};
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
