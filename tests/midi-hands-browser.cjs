// Real MIDI conversion and hand assignment in disposable Chrome contexts.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

// Four quarter-note chords on channels 1, 2, 5 and 16.
// Format 0 interleaves the channels. Format 1 puts each on its own track.
function midi(format, programs) {
    const parts = [0,1,4,15].map((channel,i) => ({
        channel, program:programs[i],
        notes:programs[i] === 71 ? [67,59,61,64] : Array(4).fill([76,67,55,43][i])
    }));
    const tracks = format ? parts.map(part => [part]) : [parts];
    const header = Buffer.from([0,0,0,6,0,format,0,tracks.length,0,96]);
    return Buffer.concat([Buffer.from('MThd'), header, ...tracks.map(track => {
        const data = programs.includes(71) ? [0,0xff,0x59,2,2,0] : []; // D major
        for (const {channel,program} of track) data.push(0,0xc0+channel,program);
        for (let beat=0; beat<4; beat++) {
            for (const {channel,notes} of track) data.push(0,0x90+channel,notes[beat],90);
            track.forEach(({channel,notes}, i) => data.push(i ? 0 : 96,0x80+channel,notes[beat],0));
        }
        data.push(0,0xff,0x2f,0);
        return Buffer.concat([Buffer.from('MTrk'), Buffer.from([0,0,0,data.length,...data])]);
    })]);
}

async function check(browser, format, programs) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await page.addInitScript(() => {
        localStorage.setItem('pt_firstRunIntroSeen','true');
        Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
    });
    const el = id => page.locator('#' + id);
    const load = async file => {
        await el('file-input').setInputFiles(file);
        await page.waitForFunction(name => !activeScoreLoads && AppState.currentScoreFileName === name &&
            HandAssignment.ready(), file.name.replace(/\.mid$/, '.musicxml'));
    };
    const roles = () => page.evaluate(() => Object.values(HandAssignment.snapshot().state.staff));
    const targets = () => page.evaluate(() => {
        buildExpectedNotesFromEntries(osmd.cursor.Iterator.CurrentVoiceEntries, 0, 0);
        return AppState.expectedNotes.map(n => [n.midi,n.handRole]).sort((a,b) => b[0]-a[0]);
    });
    await page.goto(origin);
    await page.evaluate(() => window.__PT_READY__);
    await load({name:'channels.mid', mimeType:'audio/midi', buffer:midi(format, programs)});
    assert.deepEqual(await roles(), ['right','left','ignore','ignore']);
    await el('btn-practice').click();
    await page.locator('.practice-hand-assignment summary').click();
    await el('assignment-preview').click();
    await el('hand-preview').waitFor();
    const choices = page.locator('#hand-preview-items .hand-preview-item select');
    assert.equal(await choices.count(), 4);
    const assigned = ['right','right','left','left'];
    for (const [index,role] of assigned.entries()) await choices.nth(index).selectOption(role);
    for (const role of ['left','right']) {
        assert.equal(await page.locator('svg [data-hand-preview-role="' + role + '"]').count(), 8);
    }
    await el('hand-preview-done').click();
    assert.deepEqual(await roles(), assigned);
    const chord = [[76,'right'],[67,'right'],[55,'left'],[43,'left']];
    assert.deepEqual(await targets(), chord);

    // Library entries retain the converted XML, including the score identity.
    const xml = await page.evaluate(() => AppState.currentScoreData);
    assert.doesNotMatch(xml, /<transpose\b/, 'The saved notes must not transpose a second time in other readers');
    const pitches = ['E5','G4','G3','G2'].map(name => Array(4).fill(name));
    // Clarinet C#4 becomes B3, D#4 becomes C#4 and F#4 becomes E4.
    if (programs.includes(71)) pitches[1] = ['G4','B3','C#4','E4'];
    assert.deepEqual(await page.evaluate(() => {
        const doc = new DOMParser().parseFromString(AppState.currentScoreData, 'application/xml');
        return Array.from(doc.querySelectorAll('part'), part => ({
            key:Number(part.querySelector('key > fifths').textContent),
            pitches:Array.from(part.querySelectorAll('note > pitch'), pitch => {
                const alter = Number(pitch.querySelector('alter')?.textContent || 0);
                return pitch.querySelector('step').textContent + (alter === 1 ? '#' : alter || '')
                    + pitch.querySelector('octave').textContent;
            })
        }));
    }), pitches.map(notes => ({key:programs.includes(71) ? 2 : 0, pitches:notes})));
    await load({name:'reopened.musicxml', mimeType:'application/xml', buffer:Buffer.from(xml)});
    assert.deepEqual(await roles(), assigned);
    assert.deepEqual(await targets(), chord);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('MIDI format', format, 'programs', programs, 'passed with four channels, two staves per hand and converted score reopen.');
}

(async () => {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        for (const format of [0,1]) {
            await check(browser, format, [40,41,42,43]); // strings including octave-transposing contrabass
            await check(browser, format, [0,71,24,32]); // piano, B-flat clarinet, guitar and bass
        }
    }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
