// Run with Playwright and the trainer served at PT_TEST_ORIGIN.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// Original CC0 duet. The piano D starts on the lower staff and crosses up.
// Voice 2 splits evenly once the hidden pitch and cue are excluded.
function line(voice, pitch, staves) {
    return staves.map((staff, i) => `<note${voice === 2 && i === 2 ? ' print-object="no"' : ''}>
        ${voice === 2 && i === 3 ? '<cue/>' : ''}
        <pitch><step>${pitch[0]}</step><octave>${pitch[1]}</octave></pitch>
        <duration>1</duration><voice>${voice}</voice><type>quarter</type><staff>${staff}</staff></note>`).join('');
}
const time = '<divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>';
const backup = '<backup><duration>4</duration></backup>';
const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
    <identification><rights>CC0</rights></identification>
    <part-list><score-part id="V"><part-name>Violin</part-name></score-part>
        <score-part id="P"><part-name>Piano</part-name></score-part></part-list>
    <part id="V"><measure number="1"><attributes>${time}<clef><sign>G</sign><line>2</line></clef></attributes>
        ${line(1, 'A4', [1,1,1,1])}</measure></part>
    <part id="P"><measure number="1"><attributes>${time}<staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef></attributes>
        ${line(1, 'D4', [2,1,1,1])}${backup}${line(2, 'G4', [1,2,1,1])}${backup}${line(5, 'C3', [2,2,2,2])}
    </measure></part></score-partwise>`;

// Piano voice 1 meets the suggestion threshold (11/12 upper).
// Voice 5 only meets the fill threshold (10/12 lower).
const longerDuet = xml.replace(/<\/part>/g, (_, offset) => {
    const piano = offset > xml.indexOf('<part id="P">');
    const upper = line(1, piano ? 'D4' : 'A4', [1,1,1,1]);
    const lower = piano ? backup + line(5, 'C3', [1,2,2,2]) : '';
    return [2,3].map(n => `<measure number="${n}">${upper}${lower}</measure>`).join('') + '</part>';
});

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280, height:820}});
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
        });
        const el = id => page.locator('#' + id);
        const fill = el('assignment-fill');
        const notice = el('cross-staff-notice');
        const practice = el('btn-practice');
        const assignment = page.locator('.practice-hand-assignment');
        const roles = () => page.evaluate(() => HandAssignment.snapshot().state.voice);
        const firstD = () => page.evaluate(() => {
            const note = AppState.expectedNotes.find(n => n.midi === 62);
            return [note.staffId, note.handRole, virtualKeys.get(note.midi).state];
        });
        async function load(name, music = xml) {
            await el('file-input').setInputFiles({name, mimeType:'application/xml', buffer:Buffer.from(music)});
            await page.waitForFunction(n => !activeScoreLoads && AppState.currentScoreFileName === n && HandAssignment.ready(), name);
        }
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await load('duet.musicxml');
        await el('btn-practice').click();
        await page.locator('.practice-hand-assignment summary').click();
        assert.equal(await el('assignment-mode').inputValue(), 'staff');
        assert(await fill.isHidden() && await notice.isHidden());
        assert(await el('assignment-notice').isVisible(), 'Ordinary extra-staff guidance stays under Hand assignment');
        assert.equal(await practice.getAttribute('aria-describedby'), null);
        await el('assignment-mode').selectOption('voice');
        assert.deepEqual(await roles(), {});
        assert.deepEqual(await firstD(), [3, 'left', 'expected-l']);
        assert.equal(await fill.innerText(), 'Fill from staff');
        await fill.click();
        assert.deepEqual(await roles(), {'["P","1"]':'right', '["P","5"]':'left'});
        assert.deepEqual(await firstD(), [3, 'right', 'expected-r'], 'The hand and key color change while D stays on the lower staff');
        assert.equal(await fill.innerText(), 'Undo fill');
        await fill.click();
        assert.deepEqual(await roles(), {});
        assert.deepEqual(await firstD(), [3, 'left', 'expected-l']);

        await page.setViewportSize({width:320, height:844});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        if (await el('practice-popup').isHidden()) await el('btn-practice').click();
        const voice = label => page.locator('.assignment-item').filter({hasText:label}).locator('select');
        const bass = voice('Piano — Voice 5');
        await bass.selectOption('accompaniment');
        assert(await el('practice-popup').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        assert(await fill.evaluate(btn => Math.abs(btn.offsetTop - document.getElementById('assignment-mode').offsetTop) < 2),
            'Fill stays beside Assign by at phone width');
        await fill.click();
        const saved = {'["P","1"]':'right', '["P","5"]':'accompaniment'};
        assert.deepEqual(await roles(), saved, 'Keep manual choices, tied voices and the ignored violin independent');
        await fill.click();
        assert.deepEqual(await roles(), {'["P","5"]':'accompaniment'});
        await fill.click();
        await load('renamed.musicxml');
        assert.equal(await el('assignment-mode').inputValue(), 'voice');
        assert.deepEqual(await roles(), saved);
        assert(await fill.isHidden(), 'No stale undo or eligible voices on reopen');

        // The current staff choices, including non-hand roles, control the next fill.
        if (!await page.locator('#practice-popup.is-open').count()) await el('btn-practice').click();
        await bass.selectOption('');
        await voice('Piano — Voice 1').selectOption('');
        await el('assignment-mode').selectOption('staff');
        const staff = page.locator('.assignment-item select');
        await staff.nth(1).selectOption('left');
        await staff.nth(2).selectOption('accompaniment');
        await el('assignment-mode').selectOption('voice');
        await fill.click();
        assert.deepEqual(await roles(), {'["P","1"]':'left'}, 'An accompaniment staff stays on Follow staff');
        await bass.selectOption('ignore');
        assert(await fill.isHidden(), 'Editing a voice retires Undo fill');

        await assignment.locator('summary').click();
        await practice.click();
        await el('practice-popup').waitFor({state:'hidden'});
        await load('crossings.musicxml', longerDuet);
        assert(await el('practice-popup').isHidden(), 'Loading a crossing score never opens the menu');
        assert.equal(await practice.getAttribute('aria-describedby'), 'cross-staff-message');
        await practice.press('Enter');
        await notice.waitFor();
        assert(!await assignment.evaluate(node => node.open));
        assert.equal(await el('assignment-mode').inputValue(), 'staff');
        assert.deepEqual(await roles(), {});
        assert(await notice.evaluate(node => node.getBoundingClientRect().bottom <=
            document.querySelector('.practice-mode-group').getBoundingClientRect().top));
        await el('use-suggested-voices').press('Enter');
        assert(await notice.isHidden() && await assignment.evaluate(node => node.open));
        assert.equal(await practice.getAttribute('aria-describedby'), null);
        assert.equal(await el('assignment-mode').inputValue(), 'voice');
        assert(await el('assignment-mode').evaluate(node => node === document.activeElement));
        assert.deepEqual(await firstD(), [3, 'right', 'expected-r']);
        const strong = {'["V","1"]':'ignore', '["P","1"]':'right'};
        const combined = {...strong, '["P","5"]':'left'};
        assert.deepEqual(await roles(), combined, 'One action also fills the less concentrated bass voice');
        assert.equal(await fill.innerText(), 'Undo fill');
        await fill.click();
        assert.deepEqual(await roles(), strong, 'Undo keeps the strong suggestions');
        await fill.click();
        assert.deepEqual(await roles(), combined, 'Manual fill produces the same choices');

        await voice('Violin — Voice 1').selectOption('accompaniment');
        await voice('Piano — Voice 1').selectOption('left');
        await bass.selectOption('ignore');
        const manual = await roles();
        await el('assignment-mode').selectOption('staff');
        assert(await notice.isVisible());
        await el('use-suggested-voices').click();
        assert.deepEqual(await roles(), manual, 'Neither pass replaces explicit voice choices');
        assert.deepEqual(await firstD(), [3, 'left', 'expected-l']);
        assert(await fill.isHidden(), 'No undo when the fill added nothing');
        await el('assignment-mode').selectOption('staff');
        await load('short-duet.musicxml', xml.replace('CC0', 'CC0 study'));
        assert.equal(await practice.getAttribute('aria-describedby'), null, 'Switching scores clears the marker');
        assert(await notice.isHidden());
        assert.deepEqual(errors, []);
        console.log('Voice fill, cross-staff targets, per-part roles, ties in note counts, undo, phone layout and reopen passed.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
