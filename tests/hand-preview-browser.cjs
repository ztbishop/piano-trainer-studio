// Run with Playwright, Chrome and the trainer served at PT_TEST_ORIGIN.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// Original CC0 duet. Violin and piano reuse voice 1. The piano melody
// starts with D4 on the lower staff and continues on the upper staff.
function line(voice, pitches, octave, staves) {
    return [...pitches].map((step, i) => `<note>
        <pitch><step>${step}</step><octave>${octave}</octave></pitch>
        <duration>1</duration><voice>${voice}</voice><type>quarter</type>
        <staff>${staves[i]}</staff></note>`).join('');
}
const time = '<divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>';
const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
    <identification><rights>CC0</rights></identification>
    <part-list><score-part id="V"><part-name>Violin</part-name></score-part>
        <score-part id="P"><part-name>Piano</part-name></score-part></part-list>
    <part id="V"><measure number="1"><attributes>${time}<clef><sign>G</sign><line>2</line></clef></attributes>
        ${line(1, 'ABAG', 4, [1,1,1,1])}</measure></part>
    <part id="P"><measure number="1"><attributes>${time}<staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef></attributes>
        ${line(1, 'DEFG', 4, [2,1,1,1])}<backup><duration>4</duration></backup>
        ${line(5, 'CDEF', 3, [2,2,2,2])}</measure></part>
</score-partwise>`;

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280, height:820}, hasTouch:true});
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
        });
        const el = id => page.locator('#' + id);
        const panel = el('hand-preview');
        const mode = el('hand-preview-mode');
        const fill = el('hand-preview-fill');
        const rows = page.locator('#hand-preview-items .hand-preview-item');
        const melody = rows.nth(1);
        const choices = () => rows.locator('select').evaluateAll(items => items.map(item => item.value));
        const snapshot = () => page.evaluate(() => ({
            state:HandAssignment.snapshot().state,
            saved:JSON.parse(localStorage.getItem(HandAssignment.scoreIdentity())),
            keyboard:localStorage.getItem('pt_virtualKeyboardVisible')
        }));
        async function load(name, score = xml) {
            await el('file-input').setInputFiles({name, mimeType:'application/xml', buffer:Buffer.from(score)});
            await page.waitForFunction(n => !activeScoreLoads && AppState.currentScoreFileName === n && HandAssignment.ready(), name);
        }
        async function open() {
            if (!await page.locator('#practice-popup.is-open').count()) await el('btn-practice').click();
            const section = page.locator('.practice-hand-assignment');
            if (!await section.evaluate(node => node.open)) await section.locator('summary').click();
            const launch = el('assignment-preview');
            assert.match(await launch.innerText(), /Preview\s*\/\s*Edit/);
            assert(await launch.evaluate(button => {
                const popup = document.getElementById('practice-popup');
                const box = button.getBoundingClientRect();
                const menu = popup.getBoundingClientRect();
                const list = document.getElementById('assignment-details').getBoundingClientRect();
                return box.bottom <= list.top + 1 && box.left >= menu.left && box.right <= menu.right + 1 &&
                    popup.scrollWidth <= popup.clientWidth + 1;
            }), 'Preview/Edit fits above the assignment list');
            await launch.press('Enter');
            await panel.waitFor();
            assert(await panel.evaluate(node => {
                const rect = node.getBoundingClientRect();
                return rect.left >= 0 && rect.right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1;
            }), 'Preview fits the viewport');
        }
        async function colors(left, right) {
            await page.waitForFunction(([l, r]) =>
                document.querySelectorAll('svg [data-hand-preview-role="left"]').length === l &&
                document.querySelectorAll('svg [data-hand-preview-role="right"]').length === r, [left, right]);
        }
        const dimmed = () => page.locator('svg [data-hand-preview-role][data-hand-preview-dim]').count();
        const marks = page.locator('svg [data-hand-preview-note], svg [data-hand-preview-role], svg [data-hand-preview-dim]');
        const pinned = rows.locator('button[aria-pressed="true"]');
        const position = () => page.evaluate(() => osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue);
        async function selectNote(midi, expected, touch = false) {
            const before = [await position(), await mode.inputValue(), await choices()];
            // Use the actual glyph for the pitch, including the ignored violin.
            const head = await page.evaluateHandle(pitch => {
                const note = osmd.GraphicSheet.MeasureList[0].flatMap(m => m.staffEntries)
                    .flatMap(s => s.graphicalVoiceEntries).flatMap(v => v.notes)
                    .find(n => n.sourceNote.halfTone + 12 === pitch);
                return note.getNoteheadSVGs()[note.vfnoteIndex];
            }, midi);
            if (touch) await head.tap();
            else await head.click();
            await head.dispose();
            assert.deepEqual([await position(), await mode.inputValue(), await choices()], before,
                'Selecting a note preserves the cursor, mode and draft assignments');
            if (!expected) return assert.equal(await pinned.count(), 0);
            assert.match(await pinned.innerText(), expected);
            await page.waitForFunction(() => {
                const strip = document.getElementById('hand-preview-items');
                const row = strip.querySelector('button[aria-pressed="true"]').parentElement.getBoundingClientRect();
                const bounds = strip.getBoundingClientRect();
                return row.left >= bounds.left - 1 && row.right <= bounds.right + 1;
            });
        }
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await load('preview.musicxml');
        const original = await snapshot();
        assert.equal(original.state.mode, 'staff');
        assert(await el('virtual-keyboard').isVisible());
        await open();
        assert(await el('virtual-keyboard').isHidden());
        assert.deepEqual(await choices(), ['ignore', 'right', 'left']);
        await colors(5, 3);
        const paint = role => page.locator(`svg [data-hand-preview-role="${role}"]`).first()
            .evaluate(node => getComputedStyle(node.querySelector('path') || node).fill);
        assert.notEqual(await paint('left'), await paint('right'));
        await melody.locator('button').hover();
        assert.equal(await dimmed(), 5, 'Hovering the upper staff isolates three notes');
        await page.mouse.move(2, 2);
        assert.equal(await dimmed(), 0);
        await selectNote(62, /Piano.*Staff 2/);
        assert.equal(await dimmed(), 3, 'D4 sits on the lower staff');
        await mode.selectOption('voice');
        assert.match(await pinned.innerText(), /Piano.*Voice 1/, 'Switching modes follows the selected note');
        await mode.selectOption('staff');
        assert.match(await pinned.innerText(), /Piano.*Staff 2/);
        await selectNote(62, null);
        await mode.selectOption('voice');
        assert.deepEqual(await choices(), ['', '', '']);
        await selectNote(69, /Violin.*Voice 1/);
        assert.equal(await dimmed(), 8, 'Violin voice 1 is distinct from piano voice 1');
        await selectNote(62, /Piano.*Voice 1/);
        assert.equal(await dimmed(), 4, 'D4 belongs to the melody that moves to the upper staff');
        await selectNote(62, null);
        assert.deepEqual(await snapshot(), original);
        await melody.locator('button').click();
        await page.mouse.move(2, 2);
        await mode.focus();
        assert.equal(await dimmed(), 4, 'Pin follows the piano melody across both staves');
        await el('hand-zoom-out').click();
        await colors(5, 3);
        assert.equal(await dimmed(), 4, 'Zoom keeps the same voice pinned');
        await melody.locator('button').click();
        await page.mouse.move(2, 2);
        await mode.focus();
        assert.equal(await dimmed(), 0);

        await mode.selectOption('staff');
        await melody.locator('select').selectOption('left');
        await colors(8, 0);
        await mode.selectOption('voice');
        await fill.click();
        assert.deepEqual(await choices(), ['', 'left', 'left'], 'Fill uses the draft staff roles');
        await fill.click();
        assert.deepEqual(await choices(), ['', '', ''], 'Undo preserves the draft staff roles');
        await melody.locator('select').selectOption('right');
        await colors(4, 4);
        await mode.selectOption('staff');
        await colors(8, 0);
        await mode.selectOption('voice');
        await colors(4, 4);
        assert.deepEqual(await snapshot(), original, 'Draft changes leave live and saved settings intact');
        await el('hand-preview-cancel').click();
        await panel.waitFor({state:'hidden'});
        assert.equal(await marks.count(), 0);
        assert.deepEqual(await snapshot(), original);
        assert(await el('virtual-keyboard').isVisible());

        await el('btn-hide-keyboard').click();
        await page.setViewportSize({width:390, height:844});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        const hidden = await snapshot();
        await open();
        await colors(5, 3);
        await mode.selectOption('voice');
        assert(await el('hand-preview-items').evaluate(n => n.scrollWidth > n.clientWidth));
        await selectNote(48, /Piano.*Voice 5/, true);
        await fill.click();
        await colors(4, 4);
        assert.deepEqual(await choices(), ['', 'right', 'left']);
        assert.deepEqual(await snapshot(), hidden);
        await el('hand-preview-done').click();
        await panel.waitFor({state:'hidden'});
        assert.equal(await marks.count(), 0);
        const applied = await snapshot();
        assert.deepEqual(applied.state, {...original.state, mode:'voice', voice:{'["P","1"]':'right', '["P","5"]':'left'}});
        assert.deepEqual(applied.saved, applied.state);
        assert.equal(applied.keyboard, hidden.keyboard);
        assert(await el('virtual-keyboard').isHidden() && await el('btn-show-keyboard').isVisible());
        assert.equal(await page.evaluate(() => AppState.expectedNotes.find(n => n.midi === 62).handRole), 'right');
        await page.setViewportSize({width:320, height:844});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await open();
        await selectNote(48, /Piano.*Voice 5/, true);
        await el('hand-preview-cancel').click();
        assert.deepEqual(await snapshot(), applied);
        await load('renamed.musicxml');
        assert.deepEqual(await snapshot(), applied);

        await page.setViewportSize({width:1280, height:820});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await el('pdf-file').setInputFiles(require('node:path').join(__dirname, 'fixtures', 'wide-measure.pdf'));
        await el('pdf-view').waitFor();
        for (const view of ['pdf', 'split', 'notation']) {
            if (view !== 'pdf') {
                await el('pdf-toggle').click();
                await page.locator('[data-view="' + view + '"]').click();
            }
            const notationActive = () => el('music-area').evaluate(node => !node.inert);
            assert.equal(await notationActive(), view !== 'pdf');
            await open();
            await colors(4, 4);
            assert(await notationActive());
            assert.equal(await el('pdf-view').isVisible(), view === 'split');
            assert.equal(await el('pdf-divider').isVisible(), view === 'split');
            assert(await el('pdf-order').isHidden());
            if (view === 'split') {
                assert(await el('pdf-pages').evaluate(node => node.inert));
                await el('hand-preview-done').click();
            } else await page.keyboard.press('Escape');
            await panel.waitFor({state:'hidden'});
            assert.equal(await notationActive(), view !== 'pdf');
            assert.equal(await el('pdf-view').isVisible(), view !== 'notation');
            assert.equal(await el('pdf-divider').isVisible(), view === 'split');
            assert.equal(await el('pdf-pages').evaluate(node => node.inert), false);
            assert.deepEqual(await snapshot(), applied);
        }
        // D4 is drawn in the same place for both piano voices. A tap must
        // reach each assignment even though one glyph covers the other.
        const shared = xml.replace(line(5, 'CDEF', 3, [2,2,2,2]), line(5, 'DDEF', 4, [2,2,2,2]));
        await load('shared.musicxml', shared);
        await open();
        await mode.selectOption('voice');
        const unison = await page.locator('svg [data-hand-preview-role="left"]').first().boundingBox();
        const tapShared = () => page.touchscreen.tap(unison.x + unison.width / 2, unison.y + unison.height / 2);
        const reached = new Set();
        for (let i = 0; i < 2; i++) {
            await tapShared();
            reached.add(await pinned.innerText());
        }
        assert.deepEqual(reached, new Set(['Piano · Voice 1', 'Piano · Voice 5']));
        await tapShared();
        assert.equal(await pinned.count(), 0);
        await el('hand-preview-cancel').click();

        const longScore = xml.replace(/<measure number="1">[\s\S]*?<\/measure>/g, bar =>
            Array.from({length:48}, (_, i) => bar.replace('number="1"', 'number="' + (i + 1) + '"')).join(''));
        await load('scroll.musicxml', longScore);
        await open();
        await colors(48 * 5, 48 * 3);
        const passage = page.locator('svg [data-hand-preview-role="right"]').nth(30 * 3);
        await passage.evaluate(n => n.scrollIntoView({block:'center'}));
        assert(await el('music-area').evaluate(n => n.scrollTop > n.clientHeight));
        await el('hand-zoom-in').click();
        const pane = await el('music-area').boundingBox();
        const note = await passage.boundingBox();
        assert(note.y > pane.y && note.y < pane.y + pane.height, 'Zoom keeps the inspected passage visible');
        const start = await position();
        await passage.click();
        assert.match(await pinned.innerText(), /Piano.*Staff 1/);
        assert.equal(await position(), start, 'Clicking a later measure never seeks while previewing');
        await el('hand-preview-cancel').click();
        assert.deepEqual(errors, []);
        console.log('Hand preview colors, note clicks and taps, hover, pin, zoom, draft roles, fill, undo, cancel, saved choices and keyboard and PDF restoration passed.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
