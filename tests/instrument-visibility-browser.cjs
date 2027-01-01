// Multi-instrument engraving must leave the practice timeline and roles intact.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const piano = fs.readFileSync(path.join(__dirname, 'fixtures/grand-staff-repeat.musicxml'), 'utf8');
const violin = [1,2,3,4].map(i => `<measure number="${i}">
    ${i === 1 ? '<attributes><divisions>2</divisions><time><beats>2</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : ''}
    ${i === 3 ? '<print new-page="yes"/>' : ''}
    ${'<note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>eighth</type></note>'.repeat(4)}
</measure>`).join('');
const pedal = type => `<direction placement="below"><direction-type><pedal type="${type}" line="yes"/></direction-type><staff>2</staff></direction>`;
const duet = piano.replace('<part-list>', '<part-list><score-part id="V"><part-name>Violin</part-name></score-part>')
    .replace('<part id="P1">', '<part id="V">' + violin + '</part><part id="P1">')
    .replace('<barline location="left">', pedal('start') + '<barline location="left">')
    .replace(/<\/measure>\s*<\/part>\s*<\/score-partwise>/, pedal('stop') + '$&');

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:820}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        const el = id => page.locator('#' + id);
        const tracks = page.locator('details#visible-instruments > summary');
        const parts = page.locator('#instrument-choices input');
        const practice = el('view-practice-only');
        const all = el('view-all-tracks');
        const custom = el('view-custom-tracks');
        const toggleHand = hand => el('practice-' + hand).evaluate(input => input.click());
        async function violinRole(role) {
            await page.locator('#assignment-details select').first().evaluate((select, role) => {
                select.value = role;
                select.dispatchEvent(new Event('change', {bubbles:true}));
            }, role);
        }
        async function load(xml, name) {
            await el('file-input').setInputFiles({name, mimeType:'application/xml', buffer:Buffer.from(xml)});
            await page.waitForFunction(name => !activeScoreLoads && AppState.currentScoreFileName === name && HandAssignment.ready(), name);
        }
        async function display() {
            if (!await page.locator('#display-popup.is-open').count()) {
                if (await el('btn-display').isVisible()) await el('btn-display').click();
                else {
                    await el('btn-more').click();
                    await el('btn-more-display').click();
                }
                await page.locator('#display-popup.is-open').waitFor();
            }
        }
        async function expectStaves(...names) {
            const rows = await page.evaluate(() => osmd.GraphicSheet.MusicPages.flatMap(p => p.MusicSystems)
                .map(s => s.StaffLines.map(line => line.ParentStaff.ParentInstrument.Name)));
            assert(rows.length);
            for (const row of rows) assert.deepEqual(row, names);
        }
        const play = midi => page.evaluate(n => {
            triggerVirtualKey(n,true,'midi');
            triggerVirtualKey(n,false,'midi');
        },midi);
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await load(duet,'first.musicxml');
        await display();
        assert(await tracks.isVisible() && await practice.isHidden() && await el('notation-layout').isHidden());
        assert.match(await tracks.innerText(), /Visible tracks.*Practice/is);
        const options = page.locator('#display-popup input[type=checkbox]:visible');
        assert.deepEqual(await options.evaluateAll(inputs => inputs.map(input => input.id).sort()),
            ['check-autoscroll', 'check-fullscreen-on-play', 'check-hide-toolbar', 'check-keyboard', 'check-measure-highlight']);
        assert(await options.evaluateAll(inputs => {
            const top = document.querySelector('#visible-instruments').getBoundingClientRect().top;
            return inputs.every(input => input.getBoundingClientRect().bottom <= top);
        }), 'All five display switches sit above Visible tracks');
        assert(await el('keyboard-size').isVisible());
        await tracks.click();
        const roles = await page.evaluate(() => HandAssignment.snapshot().state);
        assert.deepEqual(roles.staff, {1:'ignore',2:'right',3:'left'});
        assert(await practice.isChecked() && await el('instrument-choices').isHidden());
        await expectStaves('Piano','Piano');
        await toggleHand('lh');
        await toggleHand('rh');
        await expectStaves('Violin','Piano','Piano');
        await toggleHand('lh');
        await toggleHand('rh');
        await expectStaves('Piano','Piano');
        await all.check();
        await tracks.filter({hasText:/All tracks/i}).waitFor();
        assert(await el('instrument-choices').isHidden());
        await expectStaves('Violin','Piano','Piano');
        await custom.check();
        await tracks.filter({hasText:/Custom/i}).waitFor();
        assert(await parts.first().isVisible());
        assert.equal(await parts.count(), 2);
        assert(await parts.first().isEnabled() && await parts.last().isDisabled());
        await expectStaves('Piano','Piano');
        await parts.first().check();
        await expectStaves('Violin','Piano','Piano');
        await page.locator('#display-layout > summary').click();
        await el('notation-layout').selectOption('score-breaks');
        await parts.first().uncheck();
        await expectStaves('Piano','Piano');
        assert(await parts.last().isDisabled());
        await page.setViewportSize({width:390,height:844});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        assert(await page.evaluate(() => {
            const rows = osmd.GraphicSheet.MusicPages.flatMap(p => p.MusicSystems);
            return rows.length > 1 && rows.every(s => s.StaffLines[1].Pedals.length) &&
                visibleSystemMeasure(0).ParentStaffLine === rows[0].StaffLines[0];
        }), 'Pedal and measure geometry follow the visible piano across rows');
        await display();
        await practice.check();
        await custom.check();
        assert(await el('instrument-choices').evaluate(list =>
            list.getBoundingClientRect().bottom <= list.closest('.toolbar-popup').getBoundingClientRect().bottom),
        'Expanding Custom reveals both tracks at phone width');
        assert(await el('visible-instruments').evaluate(panel => panel.scrollWidth <= panel.clientWidth));
        await page.setViewportSize({width:1280,height:820});
        await page.waitForFunction(() => !scoreRenderWidthChanged());
        await violinRole('accompaniment');
        await expectStaves('Piano','Piano');
        await violinRole('right');
        await expectStaves('Violin','Piano','Piano');
        assert(await parts.first().isChecked() && await parts.first().isDisabled());
        assert(await parts.last().isChecked() && await parts.last().isDisabled());
        await toggleHand('rh');
        await expectStaves('Piano','Piano');
        assert(await parts.first().isEnabled() && await parts.last().isDisabled());
        await toggleHand('rh');
        await expectStaves('Violin','Piano','Piano');
        await violinRole('ignore');
        await expectStaves('Piano','Piano');
        const assignmentMode = mode => el('assignment-mode').evaluate((select, value) => {
            select.value = value;
            select.dispatchEvent(new Event('change'));
        },mode);
        await assignmentMode('voice');
        await violinRole('left');
        await expectStaves('Violin','Piano','Piano');
        assert(await parts.first().isDisabled());
        await el('mode-follow').evaluate(input => input.click());
        await expectStaves('Piano','Piano');
        await el('follow-hand-left').evaluate(input => input.click());
        await expectStaves('Violin','Piano','Piano');
        await violinRole('');
        await assignmentMode('staff');
        await expectStaves('Piano','Piano');
        await el('mode-wait').evaluate(input => input.click());
        await el('btn-play').click();
        await page.waitForFunction(() => AppState.expectedNotes.length === 2);
        await play(60);
        await display();
        assert(await all.isVisible(), 'Reopening Display retains the expanded track picker');
        await all.check();
        await expectStaves('Violin','Piano','Piano');
        await custom.check();
        await expectStaves('Piano','Piano');
        assert.deepEqual(await page.evaluate(() => HandAssignment.snapshot().state),roles);
        assert.deepEqual(await page.evaluate(() => AppState.expectedNotes.filter(n => n.hit).map(n => n.midi)),[60]);
        await play(48);
        await page.waitForFunction(() => AppState.expectedNotes.some(n => n.midi === 62));
        assert.equal(await page.evaluate(() => AppState.score.correct),2);
        await el('btn-reset').click();
        await display();
        await all.check();
        await load(duet.replaceAll('Violin','Flute'),'another.musicxml');
        assert(await practice.isChecked());
        await expectStaves('Piano','Piano');
        await load(duet,'renamed.musicxml');
        await display();
        assert(await all.isHidden(), 'Loading a score collapses the track picker');
        assert.match(await tracks.innerText(), /All tracks/i);
        await tracks.click();
        assert(await all.isChecked() && await el('instrument-choices').isHidden());
        await expectStaves('Violin','Piano','Piano');
        await custom.check();
        await expectStaves('Piano','Piano');
        await page.evaluate(() => HandAssignment.setCompact(null,1));
        await expectStaves('Violin','Piano','Piano');
        await display();
        assert(await parts.first().isChecked() && await parts.first().isDisabled());
        await parts.last().uncheck();
        await expectStaves('Violin');
        await load(duet,'violin-solo.musicxml');
        assert(await custom.isChecked());
        await expectStaves('Violin');
        await display();
        assert.match(await tracks.innerText(), /Custom/i);
        await tracks.click();
        await practice.check();
        await page.evaluate(() => HandAssignment.setCompact(3,2));
        await expectStaves('Piano','Piano');
        // Earlier builds stored only the selected indices. Restore that view as Custom.
        await page.evaluate(() => {
            const key = 'pt_visibleInstruments_v1_' + HandAssignment.scoreIdentity().slice(-32);
            localStorage.setItem(key, JSON.stringify({indices:[0]}));
        });
        await load(duet,'old-selection.musicxml');
        assert(await custom.isChecked());
        await expectStaves('Violin','Piano','Piano');
        assert(await parts.last().isChecked() && await parts.last().isDisabled());
        await load(piano,'solo.musicxml');
        assert(await el('visible-instruments').evaluate(panel => panel.hidden));
        assert.deepEqual(errors,[]);
        console.log('Practice, All and Custom views, locked parts, saved and legacy choices, Wait and pedal layout passed.');
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
