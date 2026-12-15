// Run with Playwright, Chrome and the trainer served at PT_TEST_ORIGIN.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// Original CC0 study. C4 and D4 share a stem. E4 ties across the barline.
// The first two measures repeat. The same chord returns after the repeat.
function upper(step, chord = false, tie = '') {
    return `<note>${chord ? '<chord/>' : ''}<pitch><step>${step}</step><octave>4</octave></pitch>
        <duration>1</duration>${tie ? `<tie type="${tie}"/>` : ''}
        <voice>1</voice><type>quarter</type><staff>1</staff>
        ${tie ? `<notations><tied type="${tie}"/></notations>` : ''}</note>`;
}
const chord = upper('C') + upper('D', true);
const bass = `<backup><duration>2</duration></backup>
    <note><pitch><step>G</step><octave>2</octave></pitch>
    <duration>2</duration><voice>5</voice><type>half</type><staff>2</staff></note>`;
const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
    <identification><rights>CC0</rights></identification>
    <part-list><score-part id="P"><part-name>Piano</part-name></score-part></part-list>
    <part id="P">
        <measure number="1">
            <attributes><divisions>1</divisions><key><fifths>0</fifths></key>
                <time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves>
                <clef number="1"><sign>G</sign><line>2</line></clef>
                <clef number="2"><sign>F</sign><line>4</line></clef></attributes>
            <barline location="left"><repeat direction="forward"/></barline>
            ${chord}${upper('E', false, 'start')}${bass}
        </measure>
        <measure number="2">
            ${upper('E', false, 'stop')}${upper('F')}${bass}
            <barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>
        </measure>
        <measure number="3">${chord}${upper('F')}${bass}</measure>
    </part>
</score-partwise>`;

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280, height:820}});
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
        });
        const el = id => page.locator('#' + id);
        const hint = el('score-file-hint');
        const scope = el('hand-preview-scope');
        const reset = el('hand-preview-reset');
        const list = el('hand-overrides-open');
        const hand = page.locator('.hand-preview-item:has(button[aria-pressed="true"]) select');
        const snapshot = () => page.evaluate(() => ({
            state:HandAssignment.snapshot().state,
            saved:JSON.parse(localStorage.getItem(HandAssignment.scoreIdentity()))
        }));
        async function load(name) {
            await el('file-input').setInputFiles({name, mimeType:'application/xml', buffer:Buffer.from(xml)});
            await page.waitForFunction(n => !activeScoreLoads && AppState.currentScoreFileName === n && HandAssignment.ready(), name);
        }
        async function open() {
            if (!await page.locator('#practice-popup.is-open').count()) await el('btn-practice').click();
            const section = page.locator('.practice-hand-assignment');
            if (!await section.evaluate(n => n.open)) await section.locator('summary').click();
            await el('assignment-preview').click();
            await el('hand-preview').waitFor();
        }
        const head = (bar, midi) => page.evaluateHandle(([bar, midi]) => {
            const note = osmd.GraphicSheet.MeasureList[bar - 1].flatMap(m => m.staffEntries)
                .flatMap(s => s.graphicalVoiceEntries).flatMap(v => v.notes)
                .find(n => n.sourceNote.halfTone + 12 === midi);
            return note.getNoteheadSVGs()[note.vfnoteIndex];
        }, [bar, midi]);
        async function pick(bar, midi) {
            const glyph = await head(bar, midi);
            await glyph.click();
            await glyph.dispose();
            assert.equal(await scope.inputValue(), 'entire', 'A new note starts with the whole voice selected');
        }
        async function expectInk(bar, midi, role, override = null) {
            const glyph = await head(bar, midi);
            assert.deepEqual(await glyph.evaluate(n => [n.getAttribute('data-hand-preview-role'),
                n.getAttribute('data-hand-override')]), [role, override], 'Measure ' + bar + ', MIDI ' + midi);
            await glyph.dispose();
        }
        const targets = () => page.evaluate(() => {
            const it = osmd.cursor.Iterator;
            buildExpectedNotesFromEntries(it.CurrentVoiceEntries, it.CurrentMeasureIndex, 0);
            return AppState.expectedNotes.map(n => [n.midi, n.handRole]).sort((a,b) => a[0] - b[0]);
        });

        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await load('overrides.musicxml');
        const original = await snapshot();
        await open();
        await el('hand-preview-mode').selectOption('voice');
        assert(await list.isHidden());
        assert(await scope.isHidden());
        await pick(1, 60);
        assert.equal(await scope.locator('option:checked').innerText(), 'Entire voice');
        await hand.selectOption('right');
        await scope.selectOption('measure');
        assert(await page.locator('.hand-preview-item:has(button[aria-pressed="false"]) select').isDisabled());
        await hand.selectOption('left');
        await expectInk(1, 60, 'left', 'measure');
        await expectInk(1, 62, 'left', 'measure');
        await expectInk(1, 43, 'left');
        await expectInk(2, 65, 'right');
        await expectInk(3, 60, 'right');
        await pick(1, 62);
        await scope.selectOption('note');
        await hand.selectOption('right');
        await expectInk(1, 62, 'right', 'note');
        await expectInk(1, 60, 'left', 'measure');
        assert(await list.isVisible());
        assert.deepEqual(await snapshot(), original, 'Live and saved hands stay unchanged during preview');
        await el('hand-preview-done').click();
        assert.equal(await hint.textContent(), 'Changes saved for this score.');
        assert(await hint.isVisible());
        const applied = await snapshot();
        assert.deepEqual(applied.saved, applied.state);
        assert.equal(Object.keys(applied.state.overrides).length, 2);
        assert.equal(applied.state.voice['["P","1"]'], 'right');
        assert.deepEqual(await targets(), [[43,'left'], [60,'left'], [62,'right']]);
        assert.equal(await page.locator('[data-hand-override]').count(), 0);
        await open();
        await el('hand-preview-done').click();
        assert.equal(await hint.textContent(), '', 'No confirmation on Done without edits');

        // Reset also clears a selected local scope. Undo recovers the pending
        // edit, while Cancel preserves the saved version of the score.
        await open();
        await pick(1, 62);
        await scope.selectOption('note');
        await hand.selectOption('left');
        await reset.press('Enter');
        assert.equal(await reset.innerText(), 'Undo reset');
        assert.equal(await el('hand-preview-mode').inputValue(), 'staff');
        assert(await scope.isHidden() && await list.isHidden());
        await expectInk(1, 60, 'right');
        await expectInk(1, 62, 'right');
        assert.deepEqual(await snapshot(), applied);
        await reset.click();
        assert.equal(await el('hand-preview-mode').inputValue(), 'voice');
        await expectInk(1, 60, 'left', 'measure');
        await expectInk(1, 62, 'left', 'note');
        await reset.click();
        await el('hand-preview-cancel').click();
        assert.deepEqual(await snapshot(), applied);

        // Exercise both one-hand filters on the actual chord, then restore both.
        await el('btn-practice').click();
        await el('practice-rh').uncheck();
        assert.deepEqual(await targets(), [[43,'left'], [60,'left']]);
        await el('practice-rh').check();
        await el('practice-lh').uncheck();
        assert.deepEqual(await targets(), [[62,'right']]);
        await el('practice-lh').check();
        await el('btn-practice').click();
        await load('renamed.musicxml');
        assert.deepEqual(await snapshot(), applied);
        const visits = await page.evaluate(() => {
            const it = osmd.Sheet.MusicPartManager.getIterator(), result = [];
            for (let step = 0; !it.EndReached && step < 24; step++, it.moveToNext()) {
                const notes = (it.CurrentVoiceEntries || []).flatMap(v => v.Notes)
                    .filter(n => n.halfTone + 12 === 64 || n.halfTone + 12 === 60);
                for (const n of notes) result.push([it.CurrentMeasureIndex + 1, n.halfTone + 12, HandAssignment.roleForNote(n)]);
            }
            return result;
        });
        const pass = [[1,60,'left'], [1,64,'left'], [2,64,'left']];
        assert.deepEqual(visits, [...pass, ...pass, [3,60,'right']], 'Ties follow the attack and repeats share written overrides');

        await open();
        await pick(1, 62);
        await scope.selectOption('note');
        await el('hand-preview-clear').click();
        await expectInk(1, 62, 'left', 'measure');
        await el('hand-preview-cancel').click();
        assert.deepEqual(await snapshot(), applied, 'Cancel discards the clear');
        assert.equal(await hint.textContent(), '', 'No confirmation on Cancel');
        await open();
        await expectInk(1, 62, 'right', 'note');
        await list.click();
        const rows = page.locator('#hand-overrides-list > div');
        assert.equal(await rows.count(), 2);
        await rows.filter({hasText:'Note 2'}).locator('button').first().click();
        assert.equal(await scope.inputValue(), 'note', 'Review jumps to the saved scope');
        assert.equal(await hand.inputValue(), 'right');
        await list.click();
        await rows.filter({hasText:'Note 2'}).locator('button').last().click();
        assert.equal(await rows.count(), 1);
        await expectInk(1, 62, 'left', 'measure');
        await page.keyboard.press('Escape');
        assert(await el('hand-preview').isVisible(), 'Escape dismisses the list before the preview');
        await el('hand-preview-cancel').click();
        assert.deepEqual(await snapshot(), applied);
        await open();
        await list.click();
        page.once('dialog', dialog => dialog.dismiss());
        await el('hand-overrides-all').click();
        assert.equal(await rows.count(), 2);
        page.once('dialog', dialog => dialog.accept());
        await el('hand-overrides-all').click();
        assert(await list.isHidden());
        await expectInk(1, 60, 'right');
        await expectInk(1, 62, 'right');
        await el('hand-preview-done').click();
        assert.equal(await hint.textContent(), 'Changes saved for this score.');
        await load('cleared.musicxml');
        const cleared = await snapshot();
        assert.deepEqual(cleared.state.overrides || {}, {});
        assert.deepEqual(cleared.state.voice, applied.state.voice);
        assert.deepEqual(await targets(), [[43,'left'], [60,'right'], [62,'right']]);

        // Fail only the assignment write in this disposable page. Live practice
        // still gets the edit, while the previously saved roles stay intact.
        await open();
        await pick(1, 60);
        await scope.selectOption('note');
        await hand.selectOption('left');
        await page.evaluate(() => {
            const key = HandAssignment.scoreIdentity();
            const setItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function(name, value) {
                if (this === localStorage && name === key) throw new DOMException('Test quota', 'QuotaExceededError');
                return setItem.call(this, name, value);
            };
        });
        await el('hand-preview-done').click();
        assert.equal(await hint.textContent(), 'Hand assignments applied for this session only.');
        assert.deepEqual((await snapshot()).saved, cleared.saved);
        assert.deepEqual(await targets(), [[43,'left'], [60,'left'], [62,'right']]);

        // Reload to remove the simulated write failure. New choices after
        // Reset must be saved, not discarded along with the old roles.
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await load('cleared.musicxml');
        assert.deepEqual(await snapshot(), cleared);
        await open();
        await reset.click();
        await pick(1, 60);
        await hand.selectOption('left');
        assert.equal(await reset.innerText(), 'Reset hands');
        await el('hand-preview-done').click();
        const customized = await snapshot();
        assert.deepEqual(customized.saved, {...original.state, staff:{1:'left',2:'left'}});
        assert.deepEqual(customized.state, customized.saved);

        // A failed removal must not claim the old assignment is gone.
        await open();
        await reset.click();
        await page.evaluate(() => {
            const key = HandAssignment.scoreIdentity();
            const remove = Storage.prototype.removeItem;
            Storage.prototype.removeItem = function(name) {
                if (this === localStorage && name === key) throw new DOMException('Test denial', 'SecurityError');
                return remove.call(this, name);
            };
        });
        await el('hand-preview-done').click();
        assert.equal(await hint.textContent(), 'Hand assignments applied for this session only.');
        assert.deepEqual(await snapshot(), {state:original.state, saved:customized.saved});
        assert.deepEqual(await targets(), [[43,'left'], [60,'right'], [62,'right']]);
        assert.deepEqual(errors, []);
        console.log('Hand overrides, chord, ties, repeats, single hands, persistence, save feedback, Reset, Undo, Cancel and clearing passed.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
