// Run with Playwright and the trainer served at PT_TEST_ORIGIN.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function note(staff, step, cue = false) {
    return '<note><pitch><step>' + step + '</step><octave>4</octave></pitch><duration>1</duration>' +
        '<voice>' + staff + '</voice><type' + (cue ? ' size="cue"' : '') + '>quarter</type>' +
        '<staff>' + staff + '</staff></note>';
}

// The C is doubled, the E is cue-sized only on staff 1 and the ending
// has two different simultaneous pitches. The part name carries no hints.
function score(kind) {
    const alt = kind === 'alternate' ? '<staff-details number="2"><staff-type>alternate</staff-type>' +
        '<staff-lines>6</staff-lines><staff-tuning line="1"><tuning-step>E</tuning-step>' +
        '<tuning-octave>2</tuning-octave></staff-tuning></staff-details>' : '';
    return '<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Part</part-name>' +
        '</score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions>' +
        '<time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves>' +
        '<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2">' +
        (kind === 'tab' ? '<sign>TAB</sign><line>5</line>' : '<sign>G</sign><line>2</line>') +
        '</clef>' + alt + '</attributes>' + note(1,'C') + note(1,'E',true) + note(1,'F') +
        '<backup><duration>3</duration></backup>' + note(2,'C') + note(2,'E') + note(2,'G') +
        '</measure></part></score-partwise>';
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        async function load(name, xml) {
            await page.locator('#file-input').setInputFiles({name, mimeType:'application/xml', buffer:Buffer.from(xml)});
            await page.waitForFunction(n => AppState.currentScoreFileName === n && !activeScoreLoads, name);
        }
        for (const kind of ['tab','alternate','piano']) {
            // Include a printed measure number and a second highlight destination on TAB.
            const xml = kind === 'tab' ? score(kind).replace(/<measure number="1".*?<\/measure>/,
                bar => [1,2,3].map(n => bar.replace('number="1"', `number="${n}"`)).join('')) : score(kind);
            await load(kind + '.musicxml', xml);
            const notes = await page.evaluate(() => {
                const columns = osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers;
                const scan = () => columns.map(column => {
                    const entries = column.StaffEntries.flatMap(staff => staff.VoiceEntries);
                    buildExpectedNotesFromEntries(entries, 0, column.Timestamp.RealValue);
                    refreshExpectedNoteAnchors();
                    const pitches = list => list.map(n => n.midi).sort();
                    const result = pitches(AppState.expectedNotes);
                    for (const list of [AppState.visualNotesToStart, collectRenderablePreviewNotesFromEntries(entries,1)]) {
                        if (String(pitches(list)) !== String(result)) throw Error('Preview or active visuals disagree');
                    }
                    return result;
                });
                const practice = {...AppState.practice};
                AppState.practice.left = AppState.practice.right = true;
                const both = scan();
                AppState.practice.left = false;
                const right = scan();
                AppState.practice.right = false;
                AppState.practice.left = true;
                const left = scan();
                Object.assign(AppState.practice, practice);
                return {both, right, left};
            });
            assert.deepEqual(notes, {both:[[60],[64],[65,67]],
                right:[[60],[],[65]], left:[[60],[64],[67]]}, kind);
            if (kind === 'tab') {
                const fret = await page.locator('#osmd-container .vf-tabnote').first().elementHandle();
                const bounds = await fret.boundingBox();
                const markings = ['.vf-clef path', '.vf-timesignature path', '.osmd-measure-number text'];
                const toggle = () => page.locator('#check-measure-highlight').evaluate(box => box.click());
                const masks = () => page.evaluate(() => osmd.GraphicSheet.MeasureList.map(row =>
                    getComputedStyle(row[1].getSVGGElement().querySelector('.vf-tabnote rect')).fill));
                for (const theme of ['soft-light', 'dark', 'light']) {
                    await page.locator('#appearance').selectOption(theme, {force:true});
                    const colors = await fret.evaluate(group => ({
                        mask: getComputedStyle(group.querySelector('rect')).fill,
                        paper: getComputedStyle(document.getElementById('osmd-container')).backgroundColor,
                        ink: getComputedStyle(group.querySelector('text')).fill
                    }));
                    assert.equal(colors.mask, colors.paper, theme);
                    assert.equal(colors.ink, theme === 'dark' ? 'rgb(232, 237, 242)' : 'rgb(0, 0, 0)', theme);
                    for (const selector of markings) {
                        const ink = await page.locator('#osmd-container ' + selector + ':visible')
                            .evaluateAll(nodes => [...new Set(nodes.map(node => getComputedStyle(node).fill))]);
                        assert.deepEqual(ink, [colors.ink], theme + ' ' + selector);
                    }
                    await toggle();
                    const [tint] = await masks();
                    assert.notEqual(tint, colors.paper);
                    assert.deepEqual(await masks(), [tint, colors.paper, colors.paper]);
                    await page.evaluate(() => GeometryEngine.renderMeasureHighlight(1));
                    assert.deepEqual(await masks(), [colors.paper, tint, colors.paper]);
                    await toggle();
                    assert.deepEqual(await masks(), Array(3).fill(colors.paper));
                    await page.evaluate(() => GeometryEngine.renderMeasureHighlight(0));
                    assert.deepEqual(await fret.boundingBox(), bounds, theme);
                }
                continue;
            }
            for (const mode of kind === 'piano' ? ['wait','realtime'] : ['wait','realtime','follow']) {
                await page.locator('#btn-reset').click();
                if (mode === 'follow') {
                    // Both copies assigned to the practiced right hand.
                    await page.locator('#assignment-advanced').evaluate(el => el.click());
                    await page.locator('#assignment-details select').nth(1).evaluate(el => {
                        el.value = 'right';
                        el.dispatchEvent(new Event('change'));
                    });
                }
                await page.locator('#mode-' + mode).evaluate(el => el.click());
                await page.locator('#btn-play').click();
                await page.waitForFunction(() => AppState.isPlaying && AppState.expectedNotes.length);
                if (mode !== 'realtime') {
                    const anchors = await page.evaluate(() => {
                        GeometryEngine.invalidate();
                        refreshExpectedNoteAnchors();
                        const [target] = AppState.expectedNotes;
                        if (!target.tabCopy) return target.anchors.map(anchor => anchor.staffIndex);
                        return [target.anchor?.staffIndex, target.tabCopy?.anchor?.staffIndex];
                    });
                    assert.deepEqual(anchors, [0,1]);
                    for (const pitch of [60,64,65,67]) {
                        await page.waitForFunction(m => AppState.expectedNotes.some(n => n.midi === m && !n.hit),
                            pitch, {timeout:5000});
                        await page.evaluate(m => {
                            triggerVirtualKey(m,true,'midi');
                            triggerVirtualKey(m,false,'midi');
                        }, pitch);
                    }
                }
                await page.waitForFunction(() => !AppState.isPlaying, null, {timeout:6000});
                assert.deepEqual(await page.evaluate(() => [AppState.score.correct, AppState.score.wrong]),
                    mode === 'realtime' ? [0,4] : [4,0]);
            }
        }

        // Two voices share the upper C, then the same key must be played again.
        const shared = score('piano').replace(note(2,'C'), note(2,'C').replace('<staff>2', '<staff>1'))
            .replace(note(2,'E'), note(2,'C'));
        await load('shared.musicxml', shared);
        await page.locator('#assignment-mode').selectOption('voice', {force:true});
        await page.locator('.assignment-item').filter({hasText:'Voice 2'}).locator('select').selectOption('left', {force:true});
        const carried = await page.evaluate(() => {
            const columns = osmd.Sheet.SourceMeasures[0].VerticalSourceStaffEntryContainers;
            const build = i => buildExpectedNotesFromEntries(columns[i].StaffEntries.flatMap(s => s?.VoiceEntries || []),
                0, columns[i].Timestamp.RealValue);
            AppState.mode = 'wait';
            AppState.practice.left = AppState.practice.right = true;
            const correct = AppState.score.correct;
            AppState.earlyGraceReservations.set(60, {measureIndex:0, timestamp:0, allowTapCarry:true});
            build(0);
            const [first] = AppState.expectedNotes;
            const result = [AppState.expectedNotes.length, first.sourceNotes.map(HandAssignment.roleForNote).sort(),
                first.hit, AppState.score.correct - correct, AppState.earlyGraceReservations.size];
            build(1);
            return [...result, AppState.expectedNotes.map(n => [n.midi,n.hit])];
        });
        assert.deepEqual(carried, [1,['left','right'],true,1,0,[[60,false]]]);

        // Independent instruments playing a unison keep independent targets.
        const separate = score('piano')
            .replace('</part-list>', '<score-part id="P2"><part-name>Second</part-name></score-part></part-list>')
            .replace('<staves>2</staves>', '')
            .replace('<clef number="2"><sign>G</sign><line>2</line></clef>', '')
            .replace('<backup><duration>3</duration></backup>', '</measure></part><part id="P2"><measure number="1">' +
                '<attributes><divisions>1</divisions><clef><sign>G</sign><line>2</line></clef></attributes>')
            .replaceAll('<staff>2</staff>', '<staff>1</staff>');
        await load('parts.musicxml', separate);
        assert.deepEqual(await page.evaluate(() => {
            buildExpectedNotesFromEntries(osmd.cursor.Iterator.CurrentVoiceEntries, 0, 0);
            return AppState.expectedNotes.map(n => [n.midi,n.handRole]);
        }), [[60,'right'],[60,'left']]);
        assert.deepEqual(errors, []);
        console.log('TAB and shared piano pitches passed for cue, hand, feedback, carry, reattack and separate part cases.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
