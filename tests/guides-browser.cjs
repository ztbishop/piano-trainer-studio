// Start local-web-server.js first. Use isolated browser data and no MIDI or external services.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {openPdfMenu, openCursorSetup} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function playOpening(page, withPdf = false) {
    await page.click('#btn-play');
    for (const midi of [60,62,64,67]) {
        const key = page.locator('.key[data-midi="' + midi + '"].expected-r');
        await key.waitFor();
        if (withPdf && midi === 67) {
            assert.equal(await page.locator('.pdf-box.current .correct-event').count(),3);
            await page.locator('.pdf-box.current[data-measure="1"] .active-event[data-printed-position]').waitFor();
        }
        const {width,height} = await key.boundingBox();
        await key.click({position:{x:width/2,y:height*0.85}});
    }
    await page.locator('.key[data-midi="65"].expected-r').waitFor();
    if (withPdf) await page.locator('.pdf-box.current[data-measure="2"] .active-event[data-printed-position]').waitFor();
    assert.deepEqual(await page.evaluate(() => [AppState.score.correct,AppState.score.wrong]),[4,0]);
    await page.click('#btn-play');
}

async function tryPrintedPage(page, file) {
    // This walkthrough also works on the static site without a desktop converter.
    let conversions = 0;
    await page.route('**/desktop/audiveris', route => {
        if (route.request().method() === 'POST') conversions++;
        return route.fulfill({status:404});
    });
    await page.click('#btn-reset');
    await openPdfMenu(page);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#pdf-attach')]);
    await chooser.setFiles(file);
    await page.getByRole('button',{name:'Find boxes in score'}).click();
    await page.getByRole('button',{name:'Use score boxes'}).click();
    const snapshot = () => page.evaluate(() => CompanionPDF.attachment().pdf.boxes);
    const boxes = await snapshot();
    assert.deepEqual(Object.keys(boxes),['1','2','3','4','5','6','7','8']);
    assert(boxes[4].y < boxes[5].y && boxes[8].page === 1);
    await openPdfMenu(page);
    for (const id of ['boxes','beats','notes']) await page.check('#pdf-show-' + id);
    await page.click('#btn-scores');
    await page.locator('.pdf-box[data-measure="1"]').click();
    await playOpening(page,true);

    await openCursorSetup(page);
    await page.getByRole('button',{name:'Find notes automatically'}).click();
    const field = name => page.locator('#pdf-highlight-review [data-field="' + name + '"]');
    await field('auto-next-missing').uncheck();
    // The two whole notes can be missed. Both heads are at x=513 on the 612-point page.
    const gaps = new Set(['4','8']);
    while (await field('missing').isEnabled()) {
        await field('missing').click();
        const bar = await field('bar').inputValue();
        assert(gaps.delete(bar), 'Unexpected missing position in measure ' + bar);
        const {width,height} = await field('picture').boundingBox();
        const x = (513/612 - boxes[bar].x) / boxes[bar].w;
        await field('picture').click({position:{x:x*width, y:height*(bar === '4' ? .8 : .86)}});
    }
    await field('save').click();
    await page.locator('#pdf-highlight-review').waitFor({state:'hidden'});
    const saved = await snapshot();
    const points = Object.values(saved).flatMap(box => box.highlights.points);
    assert.equal(points.filter(p => Number.isFinite(p.x)).length,24);
    await page.click('#btn-scores');
    await page.click('#btn-scores-save-current');
    await page.getByLabel('Score title').fill('Printed study');
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.locator('dialog').getByRole('button',{name:'Unfiled',exact:true}).click();
    await page.locator('#scores-status').filter({hasText:/^Saved /}).waitFor();
    await page.reload();
    await page.evaluate(() => window.__PT_READY__);
    await page.click('#btn-scores');
    await page.locator('.scores-item-button').filter({hasText:'Printed study'}).click();
    await page.locator('#pdf-view').waitFor();
    assert.deepEqual(await snapshot(),saved);
    assert.equal(conversions,0);
}

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1366,height:768},hasTouch:true});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(12000);
        await page.route(/^https?:/, route => new URL(route.request().url()).origin === origin
            ? route.continue() : route.abort());
        await page.addInitScript(() => Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined}));
        const at = selector => page.locator(selector);
        const click = selector => at(selector).click();
        const guide = async path => {
            await page.goto(origin + path);
            await at('article h1').waitFor();
            await page.evaluate(() => Promise.all([...document.querySelectorAll('article img')].map(img => img.decode())));
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
        };
        const checkJump = async id => {
            await page.waitForFunction(id => {
                const top = document.getElementById(id)?.getBoundingClientRect().top;
                return top > 40 && top < 150;
            }, id);
        };

        await guide('/quick-start.html');
        await checkJump('quick-start');
        const steps = await at('#quick-start').evaluate(heading => {
            const text = [];
            for (let node = heading.nextElementSibling; node && node.tagName !== 'H2'; node = node.nextElementSibling) {
                text.push(node.textContent);
            }
            return text;
        });
        for (const label of ['Five White Keys', 'You play', 'Wait for Me', 'Follow Me', 'Realtime',
            'MusicXML', 'MIDI', 'MuseScore', 'Guitar Pro', 'PDF']) assert(steps.join(' ').includes(label), label);
        assert.match(await at('#read-the-feedback + p').innerText(), /C, D, E.*G/);
        assert(await at('#contents[open]').isVisible());
        await click('#contents a[href="#built-in-pdf-tools"]');
        await checkJump('built-in-pdf-tools');
        const [download] = await Promise.all([
            page.waitForEvent('download'), click('article a[download]')
        ]);
        const file = {name:download.suggestedFilename(),mimeType:'application/pdf',buffer:fs.readFileSync(await download.path())};
        assert.equal(file.name,'five-white-keys.pdf');
        assert.deepEqual(file.buffer,fs.readFileSync(path.join(__dirname,'../docs/examples',file.name)));
        await click('#contents a[href="#optional-desktop-pdf-analysis"]');
        await checkJump('optional-desktop-pdf-analysis');
        await at('article .zoom:has(img[src$="five-white-keys-pdf.png"])').press('Enter');
        await at('dialog[open] img').waitFor();
        await page.keyboard.press('Escape');
        await at('dialog').waitFor({state:'hidden'});
        await page.getByRole('link',{name:'Connect piano lights'}).click();
        await at('#connect-piano-trainer').waitFor();
        await click('article a[href$="/README.html"]');
        await at('#quick-start').waitFor();

        const links = new Set();
        const headings = new Map();
        for (const [route,active] of [['/README.html','piano'],['/docs/LED-Setup.html','led'],
            ...['controls','pdf','storage','audio'].map(key => ['/README.html?guide=' + key,key])]) {
            await guide(route);
            const selected = await at('header [aria-current="page"]').evaluateAll(nodes => nodes.map(a => a.dataset.guide));
            if (active==='piano' || active==='pdf') {
                const text = await at('article').innerText();
                for (const label of ['Open PDF or images…','Practice score ready','Try another converter','Download MusicXML','Download MXL'])
                    assert(text.includes(label),active+' missing '+label);
                if (active==='pdf') {
                    assert(text.includes('Back to PDF'));
                    assert(text.includes('MusicXML export requires a paid plan'));
                    assert.equal(await at('article .zoom img[src$="practice-score-ready.png"]').count(),1);
                    assert.equal(await at('article a[href="https://www.soundslice.com/sheet-music-scanner/"]').count(),1);
                }
            }
            assert.deepEqual(selected,['piano','pdf','led'].includes(active) ? [active] : []);
            assert.equal(await at('header a[data-guide]').count(),3);
            assert.equal(await at('header a[data-guide="piano"]').innerText(),'Full Guide');
            headings.set(origin + route, await at('article [id]').evaluateAll(nodes => nodes.map(n => n.id)));
            const local = await at('article a, header a').evaluateAll(nodes =>
                nodes.filter(a => a.origin === location.origin).map(a => a.href));
            local.forEach(link => links.add(link));
        }
        for (const link of links) {
            const [url, hash] = link.split('#');
            if (headings.has(url)) {
                if (hash) assert(headings.get(url).includes(hash), link);
            } else {
                assert(!url.endsWith('.md'), link);
                const res = await page.request.get(url);
                assert(res.ok(), link);
                if (url.endsWith('.pdf')) assert.equal(res.headers()['content-type'],'application/pdf');
            }
        }

        // Simulate hosting the same static files below a project path.
        const prefix = '/piano-trainer-studio';
        await page.route(origin + prefix + '/**', async route => {
            const response = await route.fetch({url:route.request().url().replace(origin + prefix,origin)});
            await route.fulfill({response});
        });
        await page.setViewportSize({width:768,height:1024});
        await page.evaluate(() => localStorage.setItem('pt_appearance','light'));
        await guide(prefix + '/docs/LED-Setup.html');
        assert.equal(await at('html').getAttribute('data-theme'),'light');
        await at('header a[data-guide="pdf"]').tap();
        await at('#place-notes-without-audiveris').waitFor();
        assert.equal(page.url(),origin + prefix + '/README.html?guide=pdf');
        assert.equal(await at('article a[download]').getAttribute('href'),origin + prefix + '/docs/examples/' + file.name);
        assert.equal(await at('article img').first().getAttribute('src'),origin + prefix + '/docs/screenshots/five-white-keys-pdf.png');
        await at('article a[href$="#optional-desktop-pdf-analysis"]').first().click();
        await checkJump('optional-desktop-pdf-analysis');
        assert.equal(page.url(),origin + prefix + '/README.html#optional-desktop-pdf-analysis');
        await page.route('**/COMPANION_PDF.md', route => route.fulfill({status:503}), {times:1});
        await page.goto(origin + '/README.html?guide=pdf');
        await at('article [role=status]').filter({hasText:'could not load'}).waitFor();
        assert.equal(await at('article a').getAttribute('href'),origin + '/docs/COMPANION_PDF.md');
        await guide('/README.html?guide=untrusted');
        assert.equal(await at('header [aria-current]').getAttribute('data-guide'),'piano');

        await page.setViewportSize({width:320,height:640});
        await page.evaluate(() => localStorage.setItem('pt_appearance','dark'));
        await guide('/README.html#ipad-and-iphone');
        await checkJump('connect-your-tablet');
        assert.equal(await at('#connect-your-tablet').textContent(), 'Connect your tablet');
        await guide('/README.html#library-and-backups');
        await checkJump('library-and-backups');
        assert.equal(await at('html').getAttribute('data-theme'),'dark');
        assert.equal(await at('td').first().evaluate(td => getComputedStyle(td).display),'block');
        await click('summary');
        await click('#contents a[href="#practice-modes"]');
        await checkJump('practice-modes');
        assert.equal(await at('details[open]').count(),0);
        await guide('/docs/LED-Setup.html');
        await click('article a.zoom:has(img[src$="LED-Setup.png"])');
        assert(await at('dialog').evaluate(el => el.scrollWidth > el.clientWidth));
        await click('dialog button');
        await guide('/README.html?guide=pdf');
        await at('summary').tap();
        await at('#contents a[href="#correct-a-missing-or-misplaced-note"]').tap();
        await checkJump('correct-a-missing-or-misplaced-note');
        assert.equal(await at('details[open]').count(),0);

        // A missing Markdown file must leave access to the guides and allow retry.
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.route('**/README.md', route => route.fulfill({status:503}), {times:1});
        await click('#welcome-guide');
        await at('#quick-start-steps').filter({hasText:'retry'}).waitFor();
        const fullGuide = at('#help-overlay').getByRole('link',{name:'Full Guide',exact:true});
        assert.equal(await fullGuide.getAttribute('target'),'_blank');
        assert.equal(await fullGuide.getAttribute('href'),'README.html');
        assert(await fullGuide.evaluate(link => link.getBoundingClientRect().bottom <= innerHeight));
        const [reader] = await Promise.all([page.waitForEvent('popup'), fullGuide.tap()]);
        await reader.locator('#quick-start').waitFor();
        assert.equal(reader.url(), origin + '/README.html');
        await reader.close();
        await click('#btn-help-close');
        await click('#welcome-guide');
        await at('#quick-start-steps ol').waitFor();
        assert.deepEqual(await at('#quick-start-steps > *').allTextContents(),steps);
        assert(await at('#help-overlay').evaluate(el => el.scrollWidth <= el.clientWidth));
        assert(await at('#help-wifi-code').isHidden(), 'Only the Wi-Fi launcher offers QR codes');
        for (const href of await at('#help-overlay a:not([hidden]), #fs-about-updates a[href^="README"], #fs-about-updates a[href^="docs/"]')
            .evaluateAll(links => links.map(a => a.href))) {
            const [url, hash] = href.split('#');
            assert(headings.has(url) && (!hash || headings.get(url).includes(hash)),href);
        }
        await click('#btn-help-got-it');
        await page.setViewportSize({width:1440,height:900});
        await click('#btn-help');
        await at('#quick-start-steps ol').waitFor();
        assert.deepEqual(await at('#quick-start-steps > *').allTextContents(),steps);
        assert(await fullGuide.isVisible());
        assert(await at('.help-links a[href="README.html#built-in-pdf-tools"]').isVisible());
        await page.keyboard.press('Escape');
        await at('#help-overlay').waitFor({state:'hidden'});

        // Follow the printed instructions with real pointer input and the default count-in.
        await click('#welcome-demo');
        await at('#scores-panel.is-open').waitFor();
        await page.getByText('Five White Keys',{exact:true}).first().click();
        await at('#osmd-container svg').first().waitFor();
        await click('#btn-practice');
        await at('#mode-wait').check();
        await click('#btn-practice');
        await playOpening(page);
        await tryPrintedPage(page,file);

        // Simulate the Wi-Fi launcher without exposing a real network listener.
        await page.route('**/version.json?*', async route => {
            const response = await route.fetch();
            await route.fulfill({response, headers:{...response.headers(), 'x-piano-trainer-wifi':'1'}});
        });
        await page.reload();
        await page.evaluate(() => window.__PT_READY__);
        await click('#btn-help');
        await at('#help-wifi-code').waitFor();
        assert.equal(await at('#help-wifi-code').evaluate(a => a.href), origin + '/connection-info');
        assert.equal(await at('#help-wifi-code').getAttribute('target'), '_blank');

        // Denied preferences should still leave the guide and navigation usable.
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
            get() { throw new DOMException('Blocked in this test', 'SecurityError'); }
        }));
        await guide('/docs/LED-Setup.html#connect-piano-trainer');
        await checkJump('connect-piano-trainer');
        await click('#storage-warning button');
        await at('#storage-warning').waitFor({state:'hidden'});
        assert.deepEqual(errors,[]);
        console.log('Guides, ' + links.size + ' local links, subdirectory, Help retry, demo notes and PDF save/reopen passed.');
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
