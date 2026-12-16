// Exercise the existing isolated HTML checks on a complete, locally served build.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';
const dir = process.env.PT_TEST_SCREENSHOTS;
const names = process.argv.slice(2);
if (!names.length) names.push('feedback-comparison','resize-geometry','unison-feedback',
    'clef-feedback','multi-segment-ties','basic-expression','expressive-demo');

async function run(browser, name) {
    const page = await browser.newPage({viewport:{width:1280,height:1080}});
    const errors = [];
    try {
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.goto(origin + '/docs/diagnostics/' + name + '.html');
        await page.locator('#run,#load').click();
        await page.locator('#checks').click();
        await page.waitForFunction(() => /Completed \d+ checks|FAIL/.test(document.querySelector('#results').textContent),
            null, {timeout:120000});
        const report = await page.textContent('#results');
        console.log(name, report.split('\n')[0]);
        assert.match(report,/^Completed \d+ checks/,report.slice(-1000));
        const preview = page.locator('#preview');
        if (await preview.count()) {
            await preview.click();
            await page.waitForFunction(() => !document.getElementById('preview').disabled);
            const message = await page.textContent('#preview-status');
            console.log(message);
            assert(message && !/fail/i.test(message));
        }
        if (dir) {
            fs.mkdirSync(dir,{recursive:true});
            await page.locator('#app').screenshot({path:path.join(dir,name + '.png')});
        }
        assert.deepEqual(errors,[]);
    } finally { await page.close(); }
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        for (const name of names) {
            try { await run(browser, name); }
            catch (error) { console.error(name, error.message); process.exitCode = 1; }
        }
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
