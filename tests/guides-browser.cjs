// Start local-web-server.js first. Use isolated browser data and no MIDI or external services.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:900}});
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
        assert.equal(await at('#quick-start + ol > li').count(),5);
        const steps = await at('#quick-start + ol').allTextContents();
        assert.match(steps[0], /Five White Keys/);
        assert.match(steps[0], /C\s+D\s+E\s+G/);
        await click('#contents a[href="#optional-desktop-pdf-analysis"]');
        await checkJump('optional-desktop-pdf-analysis');
        await click('article .zoom:has(img)');
        await at('dialog[open] img').waitFor();
        await page.keyboard.press('Escape');
        await at('dialog').waitFor({state:'hidden'});
        await page.getByRole('link',{name:'Connect piano lights'}).click();
        await at('#connect-piano-trainer').waitFor();
        await click('article a[href$="/README.html"]');
        await at('#quick-start').waitFor();

        const links = new Set();
        const headings = new Map();
        for (const path of ['/README.html','/docs/LED-Setup.html',
            ...['controls','pdf','storage','audio'].map(key => '/README.html?guide=' + key)]) {
            await guide(path);
            headings.set(origin + path, await at('article [id]').evaluateAll(nodes => nodes.map(n => n.id)));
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
                assert((await page.request.get(url)).ok(), link);
            }
        }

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

        // A missing Markdown file must leave access to the guides and allow retry.
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.route('**/README.md', route => route.fulfill({status:503}), {times:1});
        await click('#welcome-guide');
        await at('#quick-start-steps').filter({hasText:'retry'}).waitFor();
        await click('#btn-help-close');
        await click('#welcome-guide');
        await at('#quick-start-steps ol').waitFor();
        assert.deepEqual(await at('#quick-start-steps ol').allTextContents(),steps);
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
        await click('#btn-play');
        for (const midi of [60,62,64,67]) {
            const key = at('.key[data-midi="' + midi + '"].expected-r');
            await key.waitFor();
            const {width,height} = await key.boundingBox();
            await key.click({position:{x:width/2,y:height*0.85}});
        }
        assert.deepEqual(await page.evaluate(() => [AppState.score.correct,AppState.score.wrong]),[4,0]);
        await click('#btn-play');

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
        console.log('Guides, ' + links.size + ' local links, narrow layouts, Help retry and four demo notes passed.');
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
