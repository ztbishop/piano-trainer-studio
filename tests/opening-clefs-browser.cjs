const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const xml = `<?xml version="1.0"?>
<score-partwise version="3.0">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>1</divisions><time><beats>1</beats><beat-type>4</beat-type></time><staves>2</staves>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <attributes><clef number="1"><sign>G</sign><line>2</line></clef></attributes>
      <attributes><key><fifths>0</fifths></key></attributes>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><staff>1</staff></note>
      <backup><duration>1</duration></backup>
      <note><pitch><step>G</step><octave>2</octave></pitch><duration>1</duration><type>quarter</type><staff>2</staff></note>
    </measure>
    <measure number="2">
      <attributes><clef number="2"><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><staff>1</staff></note>
      <backup><duration>1</duration></backup>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type><staff>2</staff></note>
    </measure>
  </part>
</score-partwise>`;

async function main() {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
        const page = await browser.newPage();
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort());
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'requestMIDIAccess', { value: undefined });
            localStorage.setItem('pt_firstRunIntroSeen', 'true');
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        const filename = 'split-opening-clefs.musicxml';
        await page.locator('#file-input').setInputFiles({
            name: filename, mimeType: 'application/xml', buffer: Buffer.from(xml)
        });
        await page.waitForFunction(name => !activeScoreLoads && AppState.currentScoreFileName === name, filename);
        const result = await page.evaluate(() => {
            const clefAtStart = (measure, staff) => {
                const timestamp = osmd.Sheet.SourceMeasures[measure].AbsoluteTimestamp.RealValue;
                const clef = getFeedbackClef(measure, staff, timestamp);
                return clef ? opensheetmusicdisplay.ClefEnum[clef.ClefType] + clef.Line : null;
            };
            return {
                clefs: [clefAtStart(0, 0), clefAtStart(0, 1), clefAtStart(1, 1)],
                original: AppState.currentScoreData,
                rendered: !!GeometryEngine.getSvg()
            };
        });
        assert.deepEqual(result.clefs, ['G2', 'F4', 'G2'], 'Opening treble/bass and a later written clef change');
        assert(result.rendered, 'The score opens in the notation view');
        assert.equal(result.original, xml, 'The editable source keeps the uploaded bytes');
        console.log('Opening treble/bass, later clef change, and source preservation passed.');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
