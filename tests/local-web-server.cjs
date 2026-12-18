// Real server source: cross-platform resolver cases and isolated loopback HTTP fixtures.
// No user's running server, browser storage, helper, or device is touched.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { qrSvg } = require('../connection-qr');
const source = fs.readFileSync(path.join(__dirname, '../local-web-server.js'), 'utf8');
function load(root, paths, httpModule, fileSystem = fs, networkInterfaces) {
    const env = { PIANO_TRAINER_APP_PORT: '0', PIANO_TRAINER_APP_HOST: networkInterfaces ? '0.0.0.0' : '127.0.0.1' };
    const context = vm.createContext({
        __dirname: root, process: { argv: [], env }, console: { log() {} },
        require(name) {
            if (name === 'http') return httpModule;
            if (name === 'path') return paths;
            if (name === 'fs') return fileSystem;
            if (name === 'node:url') return require(name);
            if (name === 'os') return networkInterfaces ? { networkInterfaces } : os;
            if (name === 'node:net') return require(name);
            if (name === './connection-qr') return { qrSvg };
            throw Error(`Unexpected module ${name}`);
        }
    });
    vm.runInContext(source, context, { filename: 'local-web-server.js' });
    return context;
}

// Record the module matrix, including the four-module quiet zone, independently
// of SVG metadata. Re-scan both addresses before accepting changed hashes.
for (const [address, expected] of [
    ['http://192.168.1.20:5500/', '2986687388fe422765e0d6021897c7ce7e0ee9a3fbc380617c005a8b50ed6f36'],
    ['http://192.168.100.200:65535/', '96e8ee4565c646fe999ca58801bc693cff87cb4d767840fb825cac54f2a5c102']
]) {
    const svg = qrSvg(address);
    assert.match(svg, /viewBox="0 0 37 37"/);
    const grid = new Uint8Array(37 * 37);
    for (const run of svg.matchAll(/M(\d+) (\d+)h(\d+)v1H\d+z/g)) {
        const [x, y, width] = run.slice(1).map(Number);
        assert(x >= 4 && y >= 4 && x + width <= 33 && y < 33);
        const start = 37 * y + x;
        grid.fill(1, start, start + width);
    }
    assert.equal(createHash('sha256').update(grid).digest('hex'), expected);
}
assert.throws(() => qrSvg('x'.repeat(43)), RangeError);

for (const [paths, root] of [[path.win32, 'C:\\test\\PianoApp'], [path.posix, '/test/PianoApp']]) {
    const context = load(root, paths, { createServer: () => ({ on() {}, listen() {} }) }, { realpathSync: p => p });
    for (const request of ['/%', '/%GG', '/%C0%AF', '/assets/%E0%A4', '/assets/%00.txt', 'http://[invalid']) {
        assert.equal(context.safeResolve(request)?.type, 'bad-request', request);
    }
    for (const request of [
        '/assets/../../PianoApp-other/secret.txt', '/assets/%2e%2e/%2e%2e/PianoApp-other/secret.txt',
        '/assets%5c..%5c..%5cPianoApp-other%5csecret.txt', '/assets/..\\..\\PianoApp-other/secret.txt',
        '/assets/../helper/server.js', '/assets%2f..%2fhelper/server.js', '/.git/config',
        '/helper/server.js', '/C:/Windows/win.ini', '/assets/../../../Windows/win.ini',
        '/assets/../../index.html', '/assets/%2e%2e/%2e%2e/index.html'
    ]) assert.equal(context.safeResolve(request), null, request);
    for (const [request, relative] of [
        ['/', 'index.html'], ['/index.html?v=1.2.9', 'index.html'], ['/js/trainer-core.js', 'js/trainer-core.js'],
        ['/assets/space%20name.txt', 'assets/space name.txt'], ['/assets/%C3%A9.txt', 'assets/é.txt'],
        ['/assets/../style.css', 'style.css'], ['/assets%5cscore.musicxml', 'assets/score.musicxml'],
        ['//index.html', 'index.html'], ['http://127.0.0.1/index.html?v=1', 'index.html']
    ]) assert.equal(context.safeResolve(request)?.fullPath, paths.resolve(root, relative), request);
    assert.equal(context.safeResolve('/connection-info?from=launcher')?.type, 'connection-info');
    if (paths === path.win32) {
        assert.equal(context.isWithinSite(root, 'D:\\test\\PianoApp\\index.html'), false);
        assert.equal(context.isWithinSite(root, 'c:\\TEST\\pianoapp\\index.html'), true);
    }
}

function request(port, requestPath, method = 'GET') {
    return new Promise((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, path: requestPath, method }, res => {
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
        });
        req.on('error', reject); req.end();
    });
}

async function checkWifi(root, fileSystem) {
    const marker = 'x-piano-trainer-wifi';
    let failRead = false;
    const files = { ...fileSystem, readFile(file, callback) {
        if (failRead) return callback(new Error('File unavailable'));
        fileSystem.readFile(file, callback);
    } };
    const ipv4 = address => ({ address, family: 'IPv4', internal: false });
    let adapters = {
        'USB <b>&': [ipv4('192.0.2.33')],
        'Wi-Fi': [{ ...ipv4('192.0.2.11'), family: 4 }],
        Duplicate: [ipv4('192.0.2.11')],
        Skip: [{ ...ipv4('192.0.2.44'), internal: true }, ipv4('127.0.0.1'), ipv4('0.0.0.0'),
            { family: 'IPv6', address: '::1' }, ipv4('192.0.2.55<script>')]
    };
    let server;
    try {
        // Exercise the Wi-Fi code path while allowing only a real loopback listener.
        await new Promise((resolve, reject) => {
            load(root, path, { createServer(handler) {
                server = http.createServer(handler);
                server.once('error', reject);
                return {
                    on() {},
                    listen(port, host, done) {
                        assert.equal(host, '0.0.0.0');
                        server.listen(port, '127.0.0.1', () => { done(); resolve(); });
                    },
                    address: () => server.address()
                };
            } }, files, () => adapters);
        });
        const { port, address } = server.address();
        assert.equal(address, '127.0.0.1');
        const info = await request(port, '/connection-info?address=invalid');
        assert.equal(info.status, 200);
        assert.equal(info.headers[marker], undefined);
        assert.match(info.body, /USB &lt;b&gt;&amp;/);
        assert.doesNotMatch(info.body, /<script|(?:src|href)="https?:|192\.0\.2\.44|:4818\//);
        assert.match(info.body, /href="\/">Open trainer on this computer/);
        assert.match(info.body, /MIDIWeb/);
        assert.match(info.body, /<h1>Connect your iPad over Wi-Fi<\/h1>/);
        assert.doesNotMatch(info.body, /phone/i);
        const cards = info.body.match(/<figure class="address">[\s\S]*?<\/figure>/g);
        assert.equal(cards.length, 2);
        for (const [index, ip] of ['192.0.2.11', '192.0.2.33'].entries()) {
            const url = `http://${ip}:${port}/`;
            assert(cards[index].includes(`<code>${url}</code>`));
            assert(cards[index].includes(qrSvg(url)), 'The QR code matches the printed LAN address');
        }
        assert.equal((await request(port, '/version.json?t=123')).headers[marker], '1');
        failRead = true;
        const failed = await request(port, '/version.json');
        assert.equal(failed.status, 404);
        assert.equal(failed.headers[marker], undefined);
        failRead = false;
        for (const url of ['/', '/missing', '/connection-qr.js', '/assets/module.wasm']) {
            const response = await request(port, url);
            assert.equal(response.headers[marker], undefined);
            if (url === '/connection-qr.js') assert.equal(response.status, 404);
        }
        adapters = {};
        const offline = (await request(port, '/connection-info')).body;
        assert.match(offline, /No LAN IPv4 address/);
        assert.doesNotMatch(offline, /<svg|192\.0\.2\./);
        adapters = { en0: [ipv4('192.0.2.77')] };
        const reconnected = (await request(port, '/connection-info')).body;
        assert(reconnected.includes(qrSvg(`http://192.0.2.77:${port}/`)));
        assert.doesNotMatch(reconnected, /Other addresses/);
    } finally {
        if (server?.listening) await new Promise(resolve => server.close(resolve));
    }
}

(async () => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'pts-server-'));
    const root = path.join(temporary, 'PianoApp'), sibling = path.join(temporary, 'PianoApp-other');
    let server;
    try {
        fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
        fs.mkdirSync(path.join(root, 'docs', 'examples'), { recursive: true });
        fs.mkdirSync(path.join(root, 'js')); fs.mkdirSync(path.join(root, 'helper')); fs.mkdirSync(sibling);
        for (const [relative, text] of [
            ['index.html', '<title>server regression</title>'], ['style.css', 'body {}'],
            ['version.json', '{"version":"test"}'], ['site.webmanifest', '{}'], ['js/app.js', '/* fixture */'],
            ['assets/space name.txt', 'space'], ['assets/é.txt', 'unicode'], ['assets/module.wasm', 'wasm'],
            ['assets/score.musicxml', '<score-partwise/>'], ['docs/examples/study.pdf', '%PDF-1.7'],
            ['helper/server.js', 'private fixture']
        ]) fs.writeFileSync(path.join(root, relative), text);
        fs.writeFileSync(path.join(sibling, 'secret.txt'), 'outside secret');
        fs.writeFileSync(path.join(sibling, 'index.html'), 'outside index');
        const link = path.join(root, 'assets', 'external');
        let fileSystem = fs, realLink = true;
        try {
            fs.symlinkSync(sibling, link, process.platform === 'win32' ? 'junction' : 'dir');
        } catch (error) {
            if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
            realLink = false;
            fs.mkdirSync(link); fs.writeFileSync(path.join(link, 'secret.txt'), 'mock link content');
            // Restricted hosts can still exercise the canonical-path rejection branch.
            fileSystem = { ...fs, realpath(target, callback) {
                if (target === path.join(link, 'secret.txt') || target === path.join(link, 'index.html')) {
                    callback(null, path.join(sibling, path.basename(target)));
                } else fs.realpath(target, callback);
            } };
        }
        fs.mkdirSync(path.join(root, 'assets', 'page'));
        fs.writeFileSync(path.join(root, 'assets', 'page', 'index.html'), 'inside index');
        const listening = new Promise((resolve, reject) => {
            load(root, path, { createServer(handler) {
                server = http.createServer(handler);
                server.once('listening', resolve); server.once('error', reject);
                return server;
            } }, fileSystem);
        });
        await listening;
        const port = server.address().port;
        for (const requestPath of ['/%', '/%GG', '/%C0%AF', '/assets/%00.txt']) {
            assert.equal((await request(port, requestPath)).status, 400, requestPath);
            assert.equal((await request(port, '/')).status, 200, 'Valid request after malformed URL');
        }
        for (const requestPath of [
            '/assets/../../PianoApp-other/secret.txt', '/assets/%2e%2e/%2e%2e/PianoApp-other/secret.txt',
            '/assets%5c..%5c..%5cPianoApp-other%5csecret.txt', '/assets/../helper/server.js',
            '/assets/external/secret.txt', '/assets/external/', '/missing', '/.git/config', '/helper/server.js'
        ]) assert.equal((await request(port, requestPath)).status, 404, requestPath);
        for (const [requestPath, type, body] of [
            ['/?v=1', 'text/html', 'server regression'], ['/js/app.js?v=1', 'application/javascript', 'fixture'],
            ['/version.json', 'application/json', 'test'], ['/site.webmanifest', 'application/manifest+json', '{}'],
            ['/assets/space%20name.txt', 'text/plain', 'space'], ['/assets/%C3%A9.txt', 'text/plain', 'unicode'],
            ['/assets/module.wasm', 'application/wasm', 'wasm'], ['/assets/score.musicxml', 'application/vnd.recordare.musicxml+xml', 'score-partwise'],
            ['/docs/examples/study.pdf', 'application/pdf', '%PDF-1.7'],
            ['/assets/page/', 'text/html', 'inside index'], ['/connection-info', 'text/html', 'Connect your iPad over Wi-Fi']
        ]) {
            const response = await request(port, requestPath);
            assert.equal(response.status, 200, requestPath); assert(response.headers['content-type'].startsWith(type), requestPath);
            assert(response.body.includes(body), requestPath); assert.equal(response.headers['cache-control'], 'no-store');
            assert.equal(response.headers['access-control-allow-origin'], '*');
        }
        const head = await request(port, '/index.html', 'HEAD');
        assert.equal(head.status, 200); assert.equal(head.body, '');
        const info = (await request(port, '/connection-info')).body;
        assert(info.includes(`http://127.0.0.1:${port}/`));
        assert(info.includes('desktop launcher') && info.includes('README.html#connect-your-tablet'));
        assert.doesNotMatch(info, /<svg/);
        assert.equal((await request(port, '/version.json')).headers['x-piano-trainer-wifi'], undefined);
        await checkWifi(root, fileSystem);
        console.log('Wi-Fi checks passed on loopback: QR matrix, manual addresses, adapter changes, escaping and version marker.');
        console.log('Server regressions passed: Windows/POSIX paths, controlled 400 + recovery, traversal/allowlist rejection, real HTTP assets/MIME/index/connection-info/HEAD.');
        console.log(realLink ? 'Physical junction/symlink rejection passed.' : 'Canonical link-target rejection passed with mocked realpath; physical junction creation unavailable (EPERM/EACCES).');
    } finally {
        if (server?.listening) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
        // Remove only this test's generated direct child of the OS temporary directory.
        assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir()));
        assert(path.basename(temporary).startsWith('pts-server-'));
        fs.rmSync(temporary, { recursive: true, force: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
