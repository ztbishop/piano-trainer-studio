// node tests/osmd-passage-browser.cjs score.mxl 30,53,54,55,56,60,69
// Use one complete app per PT_TEST_ORIGIN. Keep optional PT_TEST_SCREENSHOTS outside the repository.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');
const [file, bars] = process.argv.slice(2);
assert(file && bars, 'Supply a local score and comma-separated printed measures');
const labels = bars.split(',').map(s => s.trim());
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const dir = process.env.PT_TEST_SCREENSHOTS;

async function inspect({labels,green}) {
    const {sourceMeasureLabels} = await import('./js/pdf-visits.js');
    const printed = sourceMeasureLabels(AppState.currentScoreOriginalData,osmd.Sheet.SourceMeasures);
    const svg = GeometryEngine.getSvg();
    // Include merged paths too. Some renderer builds don't tag every beam.
    const paths = () => [...svg.querySelectorAll('path')]
        .filter(p => !p.closest('#pt-feedback-group,#pt-looper-group,#pt-debug-group'))
        .map(p => {
            const m = p.getCTM();
            return JSON.stringify([p.getAttribute('d'),m.a,m.b,m.c,m.d,m.e,m.f]);
        });
    const before = paths();
    const unchanged = () => {
        const after = paths();
        if (svg !== GeometryEngine.getSvg() || before.length !== after.length || before.some((p,i) => after[i] !== p))
            throw Error('Feedback changed the engraving');
    };
    clearVisuals();
    unchanged();
    osmd.cursor.reset();
    const it = osmd.cursor.Iterator;
    const seen = new Set(), excluded = {}, rows = [];
    const group = GeometryEngine.getFeedbackGroup();
    for (let step = 0; !it.EndReached && step < 100000; step++, it.moveToNext()) {
        const bar = it.CurrentMeasureIndex, label = printed[bar];
        if (!labels.includes(label)) continue;
        seen.add(label);
        osmd.cursor.update();
        const timestamp = it.currentTimeStamp.RealValue;
        AppState.currentExpectedContext = {measureIndex:bar,timestamp,enrolledTime:it.CurrentEnrolledTimestamp.RealValue};
        const entries = it.CurrentVoiceEntries || [];
        buildExpectedNotesFromEntries(entries,bar,timestamp);
        for (const entry of entries) for (const n of entry.Notes) {
            if (isRenderableAttackNote(n)) continue;
            const reason = n.isRest() ? 'rest' : n.IsGraceNote ? 'grace' : isHiddenOrCueNote(n) ? 'hiddenOrCue' : 'tie';
            excluded[reason] = (excluded[reason] || 0) + 1;
        }
        for (const target of AppState.expectedNotes) {
            const start = group.childElementCount;
            drawExpectedNoteFeedback(target,green);
            const circles = [...group.children].slice(start);
            for (const note of target.sourceNotes) {
                if (!isRenderableAttackNote(note) || note.PrintObject === false || note.Notehead === 'none')
                    throw Error('Excluded note graded in ' + label);
                const staff = getResolvedStaffAssignmentIdFromNote(note);
                const anchor = GeometryEngine.feedbackAnchorCache?.get(note) ?? GeometryEngine.noteAnchorCache.get(note);
                const circle = circles.find(c => anchor && Math.hypot(c.cx.baseVal.value-anchor.x,c.cy.baseVal.value-anchor.y)<.01);
                if (!circle || !circle.getAttribute('fill').startsWith(green ? 'rgba(46,' : 'rgba(231,'))
                    throw Error('Missing marker in ' + label);
                const x = circle.cx.baseVal.value, y = circle.cy.baseVal.value;
                const g = getGraphicalNote(note,bar,staff-1);
                const row = {label,staff,midi:target.midi,timestamp,index:g?.vfnoteIndex,x,y};
                rows.push(row);
                const heads = g?.getNoteheadSVGs?.(), head = heads?.[g.vfnoteIndex];
                if (g?.sourceNote !== note || !head || !svg.contains(head) || heads.length !== g.vfnote[0].note_heads.length ||
                    !head.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue;
                const r = head.getBoundingClientRect();
                if (!r.width || !r.height) continue;
                const center = new DOMPoint(r.left+r.width/2,r.top+r.height/2).matrixTransform(svg.getScreenCTM().inverse());
                // Comparing the two colors can involve different page scroll positions.
                row.dx = +(x - center.x).toFixed(3);
                row.dy = +(y - center.y).toFixed(3);
            }
        }
    }
    if (!it.EndReached) throw Error('Iterator limit');
    unchanged();
    AppState.currentExpectedContext = null;
    osmd.cursor.reset();
    osmd.cursor.update();
    osmd.cursor.hide();
    const beams = [...svg.querySelectorAll('.vf-beam path,path.vf-beam')].map(p => {
        // Compare geometry independently of where the entire system moved.
        const start = p.getPointAtLength(0), length = p.getTotalLength();
        const shape = [0.2,0.4,0.6,0.8,1].flatMap(t => {
            const point = p.getPointAtLength(t*length);
            return [point.x-start.x,point.y-start.y];
        });
        return {d:p.getAttribute('d'),shape};
    });
    const slurs = {ordinaryDrawn:0, crossStaffDrawn:0};
    for (const page of osmd.GraphicSheet.MusicPages) for (const system of page.MusicSystems) {
        for (const staff of system.StaffLines) for (const curve of staff.GraphicalSlurs) {
            if (!curve.SVGElement?.isConnected) continue;
            if (curve.slur.isCrossed()) slurs.crossStaffDrawn++;
            else slurs.ordinaryDrawn++;
        }
    }
    return {seen:[...seen], version:osmd.Version, rows, excluded, paths:before.length, beams, slurs, markers:group.childElementCount};
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1100,height:900}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_pianoQuality','standard');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        if (process.env.PT_TRY_HIDDEN_RESTS === '1') await require('./osmd-rest-trial.js')(page);
        await page.locator('#file-input').setInputFiles(file);
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads,null,{timeout:90000});
        if (dir) fs.mkdirSync(dir,{recursive:true});
        let first;
        for (const [width,zoom] of [[1100,100],[740,100],[1100,100],[1100,75],[1100,125],[1100,100]]) {
            await page.setViewportSize({width,height:900});
            await page.waitForFunction(() => !scoreRenderWidthChanged());
            await page.evaluate(z => { if (osmd.zoom !== z / 100) applyZoom(z,{save:false}); },zoom);
            let data;
            for (const green of [true,false]) {
                const result = await page.evaluate(inspect,{labels,green});
                if (data) assert.deepEqual(result,data);
                data = result;
                if (!first && dir) for (const label of labels) {
                    const points = data.rows.filter(r => r.label === label);
                    if (!points.length) continue;
                    await page.evaluate(points => {
                        const area = document.getElementById('music-area'), rect = area.getBoundingClientRect();
                        const y = points.reduce((s,r) => s + r.y,0)/points.length;
                        const p = new DOMPoint(0,y).matrixTransform(GeometryEngine.getSvg().getScreenCTM());
                        area.scrollBy({top:p.y-rect.top-rect.height/2,behavior:'instant'});
                    },points);
                    await page.locator('#music-area').screenshot({
                        path:path.join(dir,'passage-'+label.replace(/\W/g,'_')+(green ? '-green.png' : '-red.png'))
                    });
                }
            }
            const {seen,version,rows,excluded,paths,beams,markers} = data;
            assert.deepEqual(new Set(seen),new Set(labels));
            assert(markers && paths);
            const flags = rows.filter(r => !Number.isFinite(r.dx) || Math.hypot(r.dx,r.dy) > 1);
            const result = {version,width,zoom,paths,beams:beams.length,slurs:data.slurs,markersPerColor:markers,sources:rows.length,
                excluded,unavailable:flags.filter(r=>r.dx==null).length,flags:flags.length};
            if (first && width === 1100 && zoom === 100) {
                assert.equal(first.rows.length,rows.length);
                result.maxShift = Math.max(...rows.map((r,i) => Math.hypot(r.x-first.rows[i].x,r.y-first.rows[i].y)));
                assert.equal(first.beams.length,beams.length);
                result.changedBeamPaths = beams.filter((p,i)=>p.d!==first.beams[i].d).length;
                result.changedBeamShapes = beams.filter((p,i)=>p.shape.some((v,j)=>Math.abs(v-first.beams[i].shape[j])>.01)).length;
            }
            console.log(JSON.stringify({...result,review:flags.slice(0,5)}));
            first ??= data;
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
main().catch(e => {console.error(e); process.exitCode=1;});
