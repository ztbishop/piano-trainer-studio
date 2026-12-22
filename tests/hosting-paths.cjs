// Run the real bootstrap with controlled network, markup and asset completion.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const release = JSON.parse(read('version.json')).version;
const html = read('index.html');
const loader = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const bootstrap = new vm.Script(loader, {filename: 'index.html'});
const manifest = JSON.parse(read('site.webmanifest'));
const roots = [
    'http://127.0.0.1:5500/index.html', 'http://localhost:8080/',
    'http://127.0.0.1:5500/nested/index.html?appv=ignored',
    'https://www.pianotrainerstudio.com/', 'https://ztbishop.github.io/piano-trainer-studio/'
];
const vendors = ['assets/js/Tone.js', 'assets/js/opensheetmusicdisplay.min.js'];
const app = [
    'storage', 'trainer-state', 'transpose/transpose-engine', 'transpose/transpose-ui',
    'toolbar-ui', 'content-fingerprint', 'library-pdf', 'score-library', 'library-import', 'scores-ui', 'led', 'midi',
    'gpx-pickup', 'midi-import', 'score-ties', 'score-tempo', 'score-rests', 'score-ornaments',
    'feedback-engine', 'feedback-debug', 'trainer-timing',
    'hand-assignment', 'hand-preview-notes', 'hand-preview', 'instrument-visibility', 'score-expression-source', 'score-expression', 'speed-trainer',
    'practice-history', 'practice-transfer', 'salamander-piano', 'trainer-core', 'lesson-bridge', 'numeric-controls', 'appearance', 'practice-ui'
].map(name => 'js/' + name + '.js');
const turn = () => new Promise(resolve => setImmediate(resolve));

async function checkBoot(href, options = {}) {
    const {body = {}, expected = release, failure, streaming, vendorLast, failAsset} = options;
    const window = {}, requests = [], nodes = [], listeners = [], errors = [], moduleSetup = [];
    const status = {textContent: 'Loading', remove() { this.removed = true; }};
    let starting = true, timeout, settled = false;
    const document = {
        baseURI: href, readyState: streaming ? 'loading' : 'complete',
        head: {appendChild(node) { nodes.push(node); }, append(node) { moduleSetup.push(node); }},
        createElement: tag => ({tag, async: true}),
        addEventListener(name, fn) { assert.equal(name, 'readystatechange'); listeners.push(fn); },
        getElementById: id => id === 'startup-status' && document.readyState !== 'loading' ? status : null,
        documentElement: {removeAttribute(name) { assert.equal(name, 'data-starting'); starting = false; }}
    };
    const fetch = async (url, options) => {
        requests.push({url: new URL(url, href), options});
        if (failure === 'offline') throw Error('offline');
        if (failure === 'timeout') return new Promise((_, reject) => {
            options.signal.addEventListener('abort', () => reject(Error('request aborted')));
        });
        return {ok: failure !== 'http', json: async () => {
            if (failure === 'json') throw SyntaxError('invalid JSON');
            return body;
        }};
    };
    bootstrap.runInNewContext({
        window, document, fetch, AbortController, URL, console: {error: message => errors.push(message)},
        setTimeout(fn, ms) { assert(ms > 0); timeout = fn; return 1; },
        clearTimeout() { timeout = null; }
    });
    const ready = window.__PT_READY__;
    ready.then(() => { settled = true; }, () => { settled = true; });
    assert.equal(nodes.length, 0, 'Manifest resolves before versioned requests begin');
    if (failure === 'timeout') timeout();
    await turn();
    assert.equal(requests.length, 1);
    const request = requests[0];
    assert.equal(request.url.origin + request.url.pathname, new URL('version.json', href).href);
    assert.equal(request.options.cache, 'no-store');
    assert.equal(timeout, null);
    assert.equal(window.__PT_ASSET_VERSION__, expected);
    if (expected !== release) assert.equal(window.__PT_APP_MANIFEST__.version, body.version);

    const [map, preload] = moduleSetup;
    assert.equal(map.type, 'importmap');
    assert.equal(preload.rel, 'modulepreload');
    const revision = new URL(preload.href, href).searchParams.get('rev');
    assert(revision, 'Same-version deployments need a cache key separate from the displayed version');
    assert.equal(window.__PT_ASSET_REVISION__, revision);
    const asset = file => new URL(file + '?v=' + encodeURIComponent(expected) + '&rev=' + revision, href).href;
    assert.equal(new URL(preload.href, href).href, asset('js/pdf-companion.js'));
    const {imports} = JSON.parse(map.textContent);
    // New reader imports should fail this check until they share the same cache key.
    const pending = new Set(['pdf-companion.js','toolbar-ui.js']);
    for (const name of pending) {
        for (const [, file] of read('js/' + name).matchAll(/(?:from\s+|import\()['"]\.\/([\w.-]+\.js)['"]/g)) {
            assert.equal(new URL(imports['./js/' + file],href).href,asset('js/' + file),file);
            pending.add(file);
        }
    }
    const scripts = () => nodes.filter(el => el.tag === 'script');
    const sources = () => scripts().map(el => new URL(el.src, href).href);
    const styles = nodes.filter(el => el.rel === 'stylesheet');
    assert.deepEqual(styles.map(el => new URL(el.href, href).href),
        ['style.css','assets/library-import.css','assets/toolbar.css'].map(asset));
    assert.deepEqual(sources(), vendors.map(asset));
    const [tone, osmd] = scripts();
    tone.onload();
    if (failAsset === 'vendor') osmd.onerror();
    else if (!vendorLast) osmd.onload();
    await turn();
    assert.equal(scripts().length, vendors.length, 'Wait for CSS before measuring controls');
    for (const style of styles.slice(1)) style.onload();
    if (failAsset === 'css') styles[0].onerror();
    else styles[0].onload();
    if (streaming) {
        await turn();
        assert.equal(scripts().length, vendors.length, 'Wait for markup before binding controls');
        document.readyState = 'interactive';
        for (const fn of listeners) fn();
    }
    if (vendorLast) {
        await turn();
        assert.equal(scripts().length, vendors.length, 'Both vendors must load before trainer scripts');
        osmd.onload();
    }
    await turn();
    if (failAsset === 'css' || failAsset === 'vendor') {
        assert.equal(scripts().length, vendors.length, 'A failed prerequisite prevents app initialization');
    } else {
        assert.deepEqual(sources(), [...vendors, ...app].map(asset));
        assert(scripts().every(el => el.async === false && !el.type), 'Ordered classic scripts');
        const pending = scripts().slice(vendors.length);
        const last = pending.pop();
        for (const el of pending) el.onload();
        await turn();
        assert.equal(scripts().length, vendors.length + app.length, 'PDF waits for all classics');
        if (failAsset === 'classic') last.onerror();
        else {
            last.onload();
            await turn();
            const pdf = scripts().at(-1);
            assert.equal(pdf.type, 'module');
            assert.equal(pdf.src, preload.href);
            assert(!settled && starting && !status.removed, 'App stays covered until PDF is ready');
            if (failAsset === 'pdf') pdf.onerror();
            else pdf.onload();
        }
    }
    await turn();
    assert(settled, 'The readiness promise must settle after the final load or failure');
    if (failAsset) {
        await assert.rejects(ready, /Could not load/);
        assert.equal(errors.length, 1);
        assert(starting && !status.removed);
        assert.match(status.textContent, /reload/i);
    } else {
        await ready;
        assert(!starting && status.removed);
        assert.deepEqual(errors, []);
    }
}

async function main() {
    for (const href of roots) {
        await checkBoot(href, {body: {version: ' 1.3.2+test '}, expected: '1.3.2+test', streaming: true});
        await checkBoot(href);
        await checkBoot(href, {failure: 'offline'});
        const folder = new URL('./', href), manifestUrl = new URL('site.webmanifest', folder);
        const shortcuts = [...html.matchAll(/<a class="guide-help" href="([^"]+)"/g)];
        assert.deepEqual(shortcuts.map(([, link]) => new URL(link, href).href),
            [folder.href + 'README.html#built-in-pdf-tools', folder.href + 'docs/LED-Setup.html']);
        assert.equal(new URL(manifest.start_url, manifestUrl).href, folder.href);
        assert.equal(new URL(manifest.scope, manifestUrl).href, folder.href);
        for (const icon of manifest.icons) {
            assert(new URL(icon.src, manifestUrl).pathname.startsWith(folder.pathname));
            assert(fs.existsSync(path.join(root, icon.src)));
        }
    }
    for (const failure of ['http', 'json', 'timeout']) {
        await checkBoot(roots[2], {failure, body: {version: 'ignored'}});
    }
    for (const version of ['  ', null, 123, {}, ['invalid']]) await checkBoot(roots[2], {body: {version}});
    await checkBoot(roots[2], {vendorLast: true});
    await checkBoot(roots[2], {failAsset: 'vendor', streaming: true});
    for (const failAsset of ['css', 'classic', 'pdf']) await checkBoot(roots[2], {failAsset});

    const led = read('js/led.js');
    const about = new vm.Script(led.slice(led.indexOf('function isLocalEdition'), led.indexOf('function hasAcceptedWledDdpWarning')));
    const localUrls = [...roots.slice(0, 3), 'http://[::1]/', 'http://192.168.1.10/', 'http://172.16.1.1/', 'http://10.1.1.1/', 'http://music.local/'];
    for (const href of [...localUrls, ...roots.slice(3), 'https://pianotrainerstudio.com/', 'https://172.32.0.1/', 'https://localhost.example.com/']) {
        const local = localUrls.includes(href), nodes = {};
        const context = vm.createContext({APP_VERSION: 'test-version', window: {location: new URL(href), __PT_ASSET_REVISION__: 'test-build'},
            document: {getElementById: id => nodes[id] ||= {}}});
        about.runInContext(context);
        context.initAboutControls();
        assert.equal(nodes['app-version-display'].textContent, local ? 'Version: test-version' : 'Web edition', href);
        assert.equal(nodes['app-releases-link'].textContent, local ? 'Download latest release' : 'Download desktop version');
        assert.equal(nodes['app-build-details'].hidden, local);
        if (!local) assert.equal(nodes['app-build-id'].textContent, 'test-build');
    }
    assert(!led.includes('checkForUpdates'));
    assert(!html.includes('btn-check-updates'));
    assert.doesNotMatch(html, /XMLHttpRequest|document\.write/);
    assert.doesNotMatch(loader, /localStorage/);
    assert.match(html, /https:\/\/github.com\/ztbishop\/piano-trainer-studio\/releases\/latest/);
    console.log('Hosting passed for deployment paths, manifest fallbacks, ordered assets, startup, errors and version display.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
