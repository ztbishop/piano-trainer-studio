// OSMD can put the default ink on the SVG page instead of individual glyphs.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage();
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => {
            localStorage.setItem('pt_firstRunIntroSeen','true');
            Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined});
        });
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.locator('#file-input').setInputFiles(path.join(__dirname,'fixtures','osmd-repeat-timing.musicxml'));
        await page.waitForFunction(() => hasPlayableScore && !activeScoreLoads);
        const svg = await page.locator('#osmd-container svg').first().elementHandle();
        // Model explicit score ink and a hidden glyph alongside the uncolored heads.
        await svg.evaluate(root => {
            const heads = root.querySelectorAll('.vf-notehead');
            heads[1].setAttribute('fill', '#2468ac');
            heads[2].setAttribute('fill', '#00000000');
        });
        const head = page.locator('.vf-notehead').first();
        const bounds = await head.boundingBox();
        for (const theme of ['soft-light','dark','light']) {
            await page.locator('#appearance').selectOption(theme, {force:true});
            const colors = await svg.evaluate(root => {
                const fill = selector => getComputedStyle(root.querySelector(selector)).fill;
                const heads = root.querySelectorAll('.vf-notehead');
                return {
                    ink: ['.osmd-title text','.osmd-part-name text','.osmd-tempo text','.vf-stavetie path',
                        '.vf-clef path','.vf-timesignature path','.vf-notehead'].map(fill),
                    staff: getComputedStyle(root.querySelector('.vf-stave path')).stroke,
                    explicit: [heads[1], heads[2]].map(node => getComputedStyle(node).fill)
                };
            });
            const ink = theme === 'dark' ? 'rgb(232, 237, 242)' : 'rgb(0, 0, 0)';
            assert.deepEqual([...new Set(colors.ink)], [ink], theme);
            assert.equal(colors.staff, ink, theme);
            assert.deepEqual(colors.explicit, ['rgb(36, 104, 172)', 'rgba(0, 0, 0, 0)'], theme);
            assert.deepEqual(await head.boundingBox(), bounds, theme);
        }
        console.log('Score text, notation, staff ink, explicit colors, transparency and head position passed.');
    } finally { await browser.close(); }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
