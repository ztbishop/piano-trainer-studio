// Exercise the actual demo and compare it with a separate, unmodified OSMD render.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.PT_TEST_ORIGIN || 'http://127.0.0.1:5500';

async function main() {
    const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
    try {
        const page = await browser.newPage({viewport:{width:1440, height:826}});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route(/^https?:/, r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.addInitScript(() => Object.defineProperty(navigator, 'requestMIDIAccess', {value:undefined}));
        await page.goto(origin);
        await page.evaluate(() => window.__PT_READY__);
        await page.click('#welcome-demo');
        await page.getByText('Bach Musette in D BWV anh 126', {exact:true}).first().click();
        await page.waitForFunction(() => !activeScoreLoads && document.querySelector('#osmd-container .vf-notehead'));

        async function checkHeader() {
            const header = await page.evaluate(() => {
                const svg = document.querySelector('#osmd-container svg');
                const bounds = svg.getBoundingClientRect();
                const text = [...svg.querySelectorAll('text')];
                const labels = ['Musette in D', 'BWV Anh. 126', 'Anna Magdalena Bach Notebook',
                    'Public Domain (PianoXML typeset)', 'Johann Sebastian Bach'];
                const boxes = labels.map(label => {
                    const element = text.find(t => t.textContent === label);
                    if (!element) throw Error('Missing credit: ' + label);
                    const {left, top, right, bottom} = element.getBoundingClientRect();
                    return {label, top, bottom, fits:left >= bounds.left && right <= bounds.right};
                });
                const firstInk = Math.min(...Array.from(svg.querySelectorAll('.vf-notehead, .vf-beam'),
                    node => node.getBoundingClientRect().top));
                return {boxes, firstInk, count:osmd.Sheet.SourceMeasures.length};
            });
            assert.equal(header.count, 28);
            assert(header.boxes.every(b => b.fits), JSON.stringify(header.boxes));
            const [title, number, notebook, credit, composer] = header.boxes;
            assert(title.bottom <= number.top && number.top < notebook.top && notebook.top < credit.top);
            assert(credit.bottom < composer.top && composer.bottom < header.firstInk, JSON.stringify(header));
        }
        await checkHeader();
        const comparison = await page.evaluate(async () => {
            const container = document.getElementById('osmd-container');
            const source = (await (await fetch('assets/Starter_Scores.json')).json()).scores.find(s => s.demoId === 0);
            const bytes = new Uint8Array(source.rawData.bytes);
            if (!ScoreLibrary.sameScoreData(AppState.currentScoreData, bytes.buffer)) throw Error('MXL changed');
            const reference = document.createElement('div');
            reference.style.cssText = 'position:absolute;visibility:hidden;width:' + container.offsetWidth + 'px';
            document.body.append(reference);
            const renderer = createScoreRenderer(reference);
            await renderer.load(new File([bytes], source.fileName));
            renderer.render();
            // OSMD 3 can round a system's Y differently after a header change.
            // Check motion against the staff lines, independently of the ink.
            function positions(root, display) {
                const svg = root.querySelector('svg');
                const x = svg.getBoundingClientRect().left;
                const matrix = svg.getScreenCTM();
                const rows = display.GraphicSheet.MusicPages[0].MusicSystems.map(system =>
                    system.StaffLines.map(staff => new DOMPoint(0, staff.PositionAndShape.AbsolutePosition.y * 10)
                        .matrixTransform(matrix).y));
                function point(left, top) {
                    const row = rows.findIndex((lines, i) => i === rows.length - 1 ||
                        top < (lines.at(-1) + 40 + rows[i + 1][0]) / 2);
                    return [left - x, top - rows[row][0], row];
                }
                const points = Array.from(svg.querySelectorAll('.vf-notehead'), head => {
                    const box = head.getBoundingClientRect();
                    return point(box.left, box.top);
                });
                const beams = svg.querySelectorAll('.vf-beam path, path.vf-beam');
                for (const beam of beams) {
                    for (const fraction of [0, .5]) {
                        const p = beam.getPointAtLength(beam.getTotalLength() * fraction).matrixTransform(beam.getScreenCTM());
                        points.push(point(p.x, p.y));
                    }
                }
                return {points, beams:beams.length, rows:rows.map(lines => lines.map(y => y - rows[0][0]))};
            }
            const before = positions(reference, renderer), after = positions(container, osmd);
            reference.remove();
            return {before, after};
        });
        const {before, after} = comparison;
        assert(before.beams > 0 && before.beams === after.beams);
        assert.equal(before.points.length, after.points.length);
        assert.equal(before.rows.length, after.rows.length);
        before.rows.forEach((lines, row) => {
            const current = after.rows[row];
            assert.equal(lines.length, current.length);
            assert(Math.abs(current[0] - lines[0]) < 1.01, 'Header changed system spacing by more than one pixel');
            lines.forEach((y, i) => assert(Math.abs((y - lines[0]) - (current[i] - current[0])) < .1));
        });
        before.points.forEach(([x,y,row], i) => {
            const [a,b,system] = after.points[i];
            assert.equal(system, row);
            assert(Math.abs(x - a) < .1 && Math.abs(y - b) < .1, 'Geometry changed at point ' + i);
        });
        for (const [width, zoom, layout] of [[390,100,'auto-fit'], [320,150,'auto-fit'],
            [390,125,'score-breaks'], [740,75,'single-line'], [1440,100,'auto-fit']]) {
            await page.setViewportSize({width, height:826});
            await page.waitForTimeout(450); // Allow the 300 ms resize debounce to finish.
            await page.evaluate(({zoom, layout}) => {
                const select = document.getElementById('notation-layout');
                select.value = layout;
                select.dispatchEvent(new Event('change'));
                applyZoom(zoom);
            }, {zoom, layout});
            await checkHeader();
        }
        assert.deepEqual(errors, []);
        console.log('Musette credits fit across six layouts. Original MXL and ' +
            before.points.length + ' relative positions checked, including ' + before.beams + ' beams.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
