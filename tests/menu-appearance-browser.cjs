// Exercise the real menu states, including text dimmed by a parent row.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {openPdfMenu} = require('./pdf-menu.cjs');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

function lowContrast(panel) {
    const rgb = color => color.match(/[\d.]+/g).map(Number);
    const mix = (top, bottom, alpha = top[3] ?? 1) => bottom.map((c,i)=>c+(top[i]-c)*alpha);
    const luminance = color => color.reduce((sum,c,i) => {
        const v = c/255;
        return sum + [.2126,.7152,.0722][i]*(v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    },.05);
    const failures = [];
    for (const el of panel.querySelectorAll('*')) {
        if (!el.getBoundingClientRect().width || el.matches('option,svg *')) continue;
        const label = [...el.childNodes].find(n=>n.nodeType===3 && n.textContent.trim())?.textContent.trim()
            || (el.matches('input[type=number],select') && el.value);
        if (!label || getComputedStyle(el).visibility !== 'visible') continue;
        const layers = [];
        for (let node=el; node; node=node.parentElement) layers.push(getComputedStyle(node));
        let bg = [255,255,255], alpha = 1;
        for (const s of layers.reverse()) {
            alpha *= s.opacity;
            bg = mix(rgb(s.backgroundColor), bg, alpha*(rgb(s.backgroundColor)[3] ?? 1));
        }
        const text = rgb(getComputedStyle(el).color);
        const ratio = luminance(mix(text,bg,alpha*(text[3] ?? 1)))/luminance(bg);
        if (Math.max(ratio,1/ratio) < 4.5)
            failures.push([el.id || el.className || el.localName,label.slice(0,22),Math.max(ratio,1/ratio).toFixed(2)]);
    }
    return failures;
}

async function main() {
    const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1440,height:900}});
        page.setDefaultTimeout(15000);
        await page.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
        await page.addInitScript(()=>{
            localStorage.setItem('pt_firstRunIntroSeen','true');
            localStorage.setItem('pt_appearance','dark');
            Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});
        });
        const el = id=>page.locator('#'+id);
        const issues = {};
        async function audit(id, label=id) {
            const panel = id.startsWith('.') ? page.locator(id) : el(id);
            await panel.waitFor();
            await panel.evaluate(async node=>{
                const surface = node.closest('.popup-surface') || node;
                await Promise.allSettled(surface.getAnimations().map(a=>a.finished));
            });
            const failures = await panel.evaluate(lowContrast);
            if (failures.length) issues[label] = failures;
        }
        await page.goto(origin);
        await page.evaluate(()=>window.__PT_READY__);
        await audit('static-menu','empty');
        await el('btn-scores').click();
        await audit('scores-panel','empty scores');
        await openPdfMenu(page);
        for (const width of [1440,390]) {
            await page.setViewportSize({width,height:820});
            assert(await el('pdf-menu').isVisible());
            assert(await el('pdf-attach').isHidden());
            assert(await el('pdf-open').isVisible());
            assert(await el('pdf-cleanup').isVisible());
            assert.deepEqual(await page.locator('#pdf-menu button:visible').evaluateAll(nodes=>nodes.map(b=>b.id)),
                ['pdf-open','pdf-cleanup']);
            if (process.env.PT_TEST_SCREENSHOTS) await el('pdf-menu').screenshot({
                path:path.join(process.env.PT_TEST_SCREENSHOTS,'excerpt-empty-menu-'+width+'.png')
            });
        }
        await page.setViewportSize({width:1440,height:900});
        await el('btn-scores').click();
        await el('file-input').setInputFiles(path.join(__dirname,'fixtures','piano-entrances.musicxml'));
        await page.waitForFunction(()=>!document.querySelector('#pdf-attach').disabled);
        await openPdfMenu(page);
        assert.equal(await el('pdf-attach').innerText(),'Attach PDF or images…');
        const [picker] = await Promise.all([page.waitForEvent('filechooser'),el('pdf-attach').click()]);
        await picker.setFiles(path.join(__dirname,'fixtures','piano-entrances.pdf'));
        await el('pdf-find').click();
        await el('pdf-use-score').click();
        await el('btn-tempo').click();
        assert(await el('metronome-options').isVisible(), 'count-in uses the same click controls');
        await audit('tempo-popup','tempo-count-in');
        await el('check-play-countin').uncheck();
        await el('check-resume-countin').uncheck();
        for (const state of [false,true]) {
            await el('check-metronome').setChecked(state);
            assert.equal(await el('check-visual-pulse').isEnabled(),state);
            assert.equal(await el('metronome-options').isVisible(),state);
            if (state) await page.locator('#metronome-options > summary').click();
            await audit('tempo-popup',state?'tempo-on':'tempo-off');
        }
        await el('check-play-countin').check();
        await el('check-resume-countin').check();
        await el('btn-looper').click();
        await el('training-summary').click();
        await audit('looper-popup');
        await el('check-looper').check();
        await audit('looper-popup','loop-on');
        await el('btn-practice').click();
        await page.locator('.practice-hand-assignment summary').click();
        await page.locator('#practice-feedback > summary').click();
        for (const mode of ['wait','follow','realtime']) {
            await el('mode-'+mode).check();
            assert.equal(await el('enable-staff-lh').isVisible(),mode==='realtime');
            assert.equal(await el('practice-wait-note').isVisible(),mode!=='realtime');
            await audit('practice-popup',mode);
        }
        for (const name of ['display','audio','transpose','help']) {
            await el('btn-'+name).click();
            if (name==='audio') {
                assert(await el('slider-midiout-vol').isHidden());
                assert(await el('trainer-midi-out-summary-hint').isVisible());
                await page.locator('.routing-options > summary').first().click();
                await page.locator('#playback-sound > summary').click();
            }
            await audit(name==='help'?'help-overlay':name+'-popup');
            if (name==='display') {
                await page.locator('#display-layout > summary').click();
                await audit('display-popup','display-layout');
            }
            if (name==='transpose') {
                await el('transpose-mode').selectOption('semitone');
                await audit('transpose-popup','semitones');
            }
        }
        await el('btn-help-close').click();
        await el('btn-options').click();
        for (const id of ['settings-led','settings-backup','settings-advanced']) {
            await page.locator('#'+id+' > summary').click();
        }
        await audit('options-overlay');
        await el('btn-options').click();
        await audit('static-menu');
        await el('practice-status').click();
        await audit('practice-review');
        await el('review-history').click();
        await audit('practice-history');
        await page.keyboard.press('Escape');
        await el('pdf-toggle').click();
        await audit('pdf-view-menu');
        await el('btn-scores').click();
        await el('btn-scores-save-current').click();
        await audit('.scores-save-dialog');
        await page.getByLabel('Score title').fill('Menu study');
        await page.getByRole('button',{name:'Save',exact:true}).click();
        await audit('.scores-folder-picker-panel');
        await page.locator('dialog').getByRole('button',{name:'Unfiled',exact:true}).click();
        await page.getByLabel('Actions for Menu study').click();
        await audit('.scores-action-menu-panel');
        await page.keyboard.press('Escape');
        await page.locator('#scores-panel.is-closing').waitFor({state:'hidden'});
        if (!await el('scores-panel').isVisible()) await el('btn-scores').click();
        await el('scores-library-tools').click();
        await audit('scores-panel','library');
        await openPdfMenu(page);
        await audit('scores-panel','PDF');
        assert.equal(await el('pdf-attach').innerText(),'Detach PDF or images');
        assert(await el('pdf-page').isHidden());
        assert.equal(await page.locator('#pdf-menu details').count(),0);
        assert(await el('pdf-cleanup').isVisible());
        assert(await el('pdf-open').isVisible());
        assert.deepEqual(await page.locator('#pdf-menu button:visible').evaluateAll(nodes=>nodes.map(b=>b.id)),[
            'pdf-start-marking','pdf-start-order','pdf-resume-positions',
            'pdf-clear-boxes','pdf-clear-notes','pdf-forget','pdf-attach','pdf-open','pdf-cleanup'
        ]);
        assert(await el('pdf-show-beats').getAttribute('aria-description'));
        assert(await el('pdf-clear-boxes').isEnabled());
        assert(await el('pdf-clear-notes').isDisabled());
        assert(await el('pdf-forget').isEnabled());
        for (const width of [1440,760,620,561,560,501,390,320]) {
            await page.setViewportSize({width,height:820});
            await el('pdf-resume-positions').scrollIntoViewIfNeeded();
            const data = await el('pdf-marker-controls').evaluate(node=>{
                const menu = node.closest('.scores-tools-list');
                const bounds = menu.getBoundingClientRect();
                const centers = [...node.querySelectorAll('label,button')].map(el=>{
                    const rect = el.getBoundingClientRect();
                    return Math.round(rect.top+rect.height/2);
                });
                return {x:bounds.x,right:bounds.right,overflow:menu.scrollWidth-menu.clientWidth,centers};
            });
            const [edit,box,beat,notes,space,clearBoxes,clearNotes,reset] = data.centers;
            if (data.x<0 || data.right>width || data.overflow>1 ||
                !(edit<box && box<beat && beat<notes && notes<space && space<clearBoxes && clearBoxes===clearNotes && clearNotes<reset)) issues[width]=data;
        }
        await el('pdf-resume-positions').click();
        await audit('pdf-cursor-setup');
        assert(await el('pdf-cursor-setup').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        assert.equal((await el('pdf-from-score').boundingBox()).y,(await el('pdf-place-manually').boundingBox()).y);
        await el('pdf-close-setup').click();
        await page.keyboard.press('Escape');
        await page.setViewportSize({width:390,height:844});
        await el('btn-more').click();
        await audit('more-popup','compact');
        await el('btn-more-tempo').click();
        await el('check-metronome').uncheck();
        await audit('tempo-popup','compact-tempo');
        await el('btn-more').click();
        await el('btn-more-loop').click();
        await audit('looper-popup','compact-loop');
        for (const theme of ['soft-light','light']) {
            await el('btn-more').click();
            await el('btn-more-display').click();
            await el('appearance').selectOption(theme);
            await el('btn-more').click();
            await el('btn-more-tempo').click();
            await audit('tempo-popup',theme);
        }
        assert.deepEqual(issues,{});
        console.log('Dark menus, dependent options and responsive PDF marker rows passed.');
    } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
