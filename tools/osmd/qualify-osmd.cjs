// Run only from a Git checkout. The live app never loads this tool.
'use strict';

const assert = require('node:assert/strict');
const {execFileSync, spawn, spawnSync} = require('node:child_process');
const {createHash, randomUUID} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createInterface} = require('node:readline/promises');
const {isDeepStrictEqual, parseArgs} = require('node:util');

const root = path.resolve(__dirname, '../..');
const registry = 'https://registry.npmjs.org';
const packageName = 'opensheetmusicdisplay';
const bundleFile = 'assets/js/opensheetmusicdisplay.min.js';
const noticeFile = bundleFile + '.LICENSE.txt';
const recordFile = 'assets/js/osmd-vendor.json';
const packageBundle = 'package/build/opensheetmusicdisplay.min.js';
const inputs = [
    'assets', 'js', 'tests', 'docs/diagnostics', 'index.html', 'style.css', 'local-web-server.js',
    'version.json', 'site.webmanifest', 'connection-qr.js', 'debug-overlay.js', 'desktop-audiveris.js',
    'README.html', 'README.md', 'quick-start.html'
];
const checks = [
    ['resize-geometry', 'tests/resize-geometry.cjs'],
    ['clef-feedback', 'tests/clef-feedback.cjs'],
    ['unison-feedback', 'tests/unison-feedback.cjs'],
    ['marker-placement', 'tests/osmd-marker-placement-browser.cjs'],
    ['beams', 'tests/osmd-beams-browser.cjs'],
    ['cross-staff', 'tests/osmd-cross-staff-browser.cjs'],
    ['repeats', 'tests/osmd-repeat-timing-browser.cjs'],
    ['alternate-endings', 'tests/osmd-repeat-timing-browser.cjs', '--slow-ending'],
    ['written-onsets', 'tests/osmd-onset-audit-browser.cjs'],
    ['rest-round-trip', 'tests/osmd-rest-roundtrip-browser.cjs']
];
const json = value => JSON.stringify(value, null, 2) + '\n';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const integrityOf = bytes => 'sha512-' + createHash('sha512').update(bytes).digest('base64');
const normalizeNotice = bytes => bytes.toString('utf8').trim().replace(/\s+/g, ' ');

function checkoutFiles(directory) {
    return execFileSync('git', ['ls-files', '-z', '--cached', '--deduplicate', '--', ...inputs],
        {cwd:directory, encoding:'utf8', windowsHide:true}).split('\0').filter(Boolean);
}

function readRegular(directory, file) {
    const absolute = path.join(directory, file);
    assert(fs.lstatSync(absolute).isFile() && fs.realpathSync(absolute) === absolute,
        'Expected a regular tracked file inside the checkout: ' + file);
    return fs.readFileSync(absolute);
}

function snapshotCheckout(directory, trial) {
    const snapshot = new Map();
    for (const file of checkoutFiles(directory)) {
        const bytes = readRegular(directory, file);
        snapshot.set(file, sha256(bytes));
        if (trial) {
            const dest = path.join(trial, file);
            fs.mkdirSync(path.dirname(dest), {recursive:true});
            fs.writeFileSync(dest, bytes);
        }
    }
    assert(snapshot.has(recordFile) && snapshot.has(bundleFile) && snapshot.has(noticeFile),
        'Run from a Git checkout with the OSMD bundle, notice, and vendor record tracked.');
    return snapshot;
}

async function request(url) {
    const response = await fetch(url, {redirect:'error', signal:AbortSignal.timeout(90000)});
    if (!response.ok) throw Error('npm returned HTTP ' + response.status + ' for ' + url);
    return response;
}

function getFileFromArchive(archive, member) {
    // Copy only named members to stdout. Never extract an upstream directory into the checkout.
    const bytes = execFileSync('tar', ['-xOzf', archive, member],
        {windowsHide:true, maxBuffer:32 * 1024 * 1024, timeout:60000});
    assert(bytes.length, 'Empty OSMD package member: ' + member);
    return bytes;
}

async function stagePackage(version, folder, localArchive) {
    const metadata = await (await request(registry + '/' + packageName + '/' + version)).json();
    const source = registry + '/' + packageName + '/-/' + packageName + '-' + version + '.tgz';
    assert(metadata.name === packageName && metadata.version === version && metadata.dist?.tarball === source,
        'npm returned an unexpected package, version or archive URL.');
    assert.match(metadata.dist.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/);
    const archive = path.join(folder, 'osmd.tgz');
    const bytes = localArchive ? fs.readFileSync(localArchive) : Buffer.from(await (await request(source)).arrayBuffer());
    assert.equal(integrityOf(bytes), metadata.dist.integrity, 'The OSMD archive failed npm SHA-512 verification.');
    fs.writeFileSync(archive, bytes);
    const manifest = JSON.parse(getFileFromArchive(archive, 'package/package.json'));
    assert(manifest.name === packageName && manifest.version === version, 'OSMD archive package identity did not match.');
    const bundle = getFileFromArchive(archive, packageBundle);
    const license = getFileFromArchive(archive, 'package/LICENSE');
    fs.writeFileSync(path.join(folder, 'OSMD-upstream-LICENSE'), license);
    return {bundle, license, record:{
        package:packageName, version, source, integrity:metadata.dist.integrity, bundleSha256:sha256(bundle)
    }};
}

function prepareInstallation(trial, candidate, reviewedNotice) {
    const previousRecord = readRegular(trial, recordFile);
    const previous = JSON.parse(previousRecord);
    assert.equal(sha256(readRegular(trial, bundleFile)), previous.bundleSha256,
        'The current OSMD bundle does not match its vendor record. Resolve this before qualifying an update.');
    const sameBundle = candidate.record.bundleSha256 === previous.bundleSha256;
    const sameRelease = isDeepStrictEqual(candidate.record, previous);
    const files = new Map([[bundleFile, candidate.bundle]]);
    const index = readRegular(trial, 'index.html').toString('utf8');
    const revision = /^([ \t]*const ASSET_REVISION = ')[^'\r\n]+(';)/gm;
    if (!sameBundle) {
        assert.equal([...index.matchAll(revision)].length, 1, 'Could not find a unique asset revision in index.html.');
        const next = 'osmd-' + candidate.record.version + '-' + candidate.record.bundleSha256.slice(0, 12);
        files.set('index.html', Buffer.from(index.replace(revision, (_, prefix, suffix) => prefix + next + suffix)));
    }
    if (sameRelease && !reviewedNotice) {
        files.set(noticeFile, readRegular(trial, noticeFile));
    } else if (reviewedNotice) {
        assert(normalizeNotice(reviewedNotice).includes(normalizeNotice(candidate.license)),
            'The reviewed notice must include the complete license from the candidate package.');
        files.set(noticeFile, reviewedNotice);
    }
    files.set(recordFile, sameRelease ? previousRecord : Buffer.from(json(candidate.record)));
    return files;
}

function writeAtomically(destination, bytes) {
    const temporary = destination + '.' + randomUUID() + '.tmp';
    try {
        fs.writeFileSync(temporary, bytes, {flag:'wx'});
        fs.renameSync(temporary, destination);
    } finally {
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
}

function installFiles(directory, backup, snapshot, files) {
    assert(files.has(noticeFile), 'Installation needs a reviewed OSMD notice for the changed bundle.');
    const lock = path.join(directory, 'tools/osmd/.install.lock.tmp');
    const lockFd = fs.openSync(lock, 'wx');
    const originals = new Map();
    const written = [];
    try {
        assert(isDeepStrictEqual(snapshotCheckout(directory), snapshot),
            'Tracked app files changed during qualification. Run the checks again against the current checkout.');
        for (const [file, bytes] of files) {
            const original = readRegular(directory, file);
            assert.equal(sha256(original), snapshot.get(file), file + ' changed after qualification.');
            if (!original.equals(bytes)) originals.set(file, original);
        }
        for (const [file, bytes] of originals) {
            const dest = path.join(backup, file);
            fs.mkdirSync(path.dirname(dest), {recursive:true});
            fs.writeFileSync(dest, bytes, {flag:'wx'});
        }
        try {
            for (const file of originals.keys()) {
                const dest = path.join(directory, file);
                assert(readRegular(directory, file).equals(originals.get(file)), file + ' changed during installation.');
                writeAtomically(dest, files.get(file));
                written.push(file);
                assert(readRegular(directory, file).equals(files.get(file)), 'Installed bytes differ: ' + file);
            }
        } catch (error) {
            const restoreErrors = [];
            for (const file of written.reverse()) {
                try {
                    assert(readRegular(directory, file).equals(files.get(file)), file + ' was edited after replacement.');
                    writeAtomically(path.join(directory, file), originals.get(file));
                }
                catch (restoreError) { restoreErrors.push(file + ': ' + restoreError.message); }
            }
            if (restoreErrors.length) throw Error(error.message + '\nRestore from ' + backup + '\n' + restoreErrors.join('\n'));
            throw error;
        }
        return [...originals.keys()];
    } finally {
        fs.closeSync(lockFd);
        fs.unlinkSync(lock);
    }
}

function startServer(trial, env, log) {
    const output = fs.createWriteStream(log);
    const server = spawn(process.execPath, ['local-web-server.js'], {
        cwd:trial, windowsHide:true, stdio:['ignore', 'pipe', 'pipe'],
        env:{...env, PIANO_TRAINER_APP_HOST:'127.0.0.1', PIANO_TRAINER_APP_PORT:'0'}
    });
    server.stderr.pipe(output, {end:false});
    server.on('close', () => output.end());
    return new Promise((resolve, reject) => {
        let startup = '';
        const fail = error => {
            clearTimeout(timeout);
            server.kill();
            reject(error);
        };
        const timeout = setTimeout(() => fail(Error('Trial server startup timed out. See ' + log)), 15000);
        server.once('error', fail);
        server.once('exit', code => fail(Error('Trial server exited (' + code + '). See ' + log)));
        output.once('error', fail);
        server.stdout.on('data', chunk => {
            output.write(chunk);
            if (!startup.includes('\nServing site files')) startup = (startup + chunk).slice(-16384);
            const match = startup.match(/^Piano Trainer app server listening on (http:\/\/127\.0\.0\.1:\d+)\r?\n/m);
            if (match) {
                clearTimeout(timeout);
                resolve({server, origin:match[1]});
            }
        });
    });
}

async function chooseInstall(requested) {
    if (requested) return true;
    if (!process.stdin.isTTY) return false;
    const prompt = createInterface({input:process.stdin, output:process.stdout});
    try { return /^y(?:es)?$/i.test((await prompt.question('Install this tested OSMD in the checkout? [y/N] ')).trim()); }
    finally { prompt.close(); }
}

async function main(args) {
    const {positionals, values} = parseArgs({args, allowPositionals:true, options:{
        install:{type:'boolean'}, notice:{type:'string'}, archive:{type:'string'}
    }});
    if (positionals.length !== 1 || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(positionals[0])) {
        throw Error('Usage: node tools/osmd/qualify-osmd.cjs VERSION [--notice FILE] [--install] [--archive FILE]');
    }
    const version = positionals[0];
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'piano-osmd-'));
    const trial = path.join(folder, 'trial');
    fs.mkdirSync(trial);
    const report = {
        version, status:'testing', checks:[],
        manualChecks:['Physical MIDI and LEDs', 'Listening and tablet feedback', 'Owner scores, including Mozart K.397']
    };
    console.log('Logs and report:', folder);
    const save = () => fs.writeFileSync(path.join(folder, 'report.json'), json(report));
    let server;
    try {
        const playwright = require.resolve(process.env.PT_PLAYWRIGHT_MODULE || 'playwright');
        const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PT_/i.test(key)));
        env.NODE_PATH = path.dirname(path.dirname(playwright));
        env.TMP = env.TEMP = env.TMPDIR = folder;
        const snapshot = snapshotCheckout(root, trial);
        const candidate = await stagePackage(version, folder, values.archive ? path.resolve(values.archive) : undefined);
        report.candidate = candidate.record;
        const notice = values.notice && fs.readFileSync(path.resolve(values.notice));
        const files = prepareInstallation(trial, candidate, notice);
        report.noticeReady = files.has(noticeFile);
        for (const [file, bytes] of files) fs.writeFileSync(path.join(trial, file), bytes);
        const startup = await startServer(trial, env, path.join(folder, 'server.log'));
        server = startup.server;
        env.PT_TEST_ORIGIN = startup.origin;
        const response = await fetch(startup.origin + '/' + bundleFile, {signal:AbortSignal.timeout(10000)});
        assert(response.ok && sha256(Buffer.from(await response.arrayBuffer())) === candidate.record.bundleSha256,
            'The trial server did not serve the exact staged bundle.');
        const planned = [
            ['native-and-hooked-rests', 'tests/osmd-duration-cases-browser.cjs', path.join(trial, bundleFile)],
            ...checks
        ];
        report.checks = planned.map(([name]) => ({name, status:'pending', log:name + '.log'}));
        save();
        for (const [index, [, ...command]] of planned.entries()) {
            const check = report.checks[index];
            const log = fs.openSync(path.join(folder, check.log), 'w');
            try {
                const result = spawnSync(process.execPath, command, {
                    cwd:trial, env, windowsHide:true, stdio:['ignore', log, log], timeout:240000
                });
                check.status = result.status === 0 && !result.error ? 'passed' : 'failed';
                if (result.error) check.error = result.error.message;
                console.log(check.status + ': ' + check.name);
            } finally {
                fs.closeSync(log);
                save();
            }
        }
        assert(report.checks.every(check => check.status === 'passed'),
            'One or more required checks failed. Review the report and named logs before installing.');
        for (const [file, bytes] of files) {
            assert(readRegular(trial, file).equals(bytes), 'The staged candidate changed during testing: ' + file);
        }
        server.kill();
        server = undefined;
        report.status = 'qualified';
        console.log('Required checks passed. Manual checks still pending:', report.manualChecks.join(', '));
        if (!report.noticeReady) {
            console.log('To install, review the upstream and bundled dependency notices and rerun with --notice FILE.');
            if (values.install) throw Error('A reviewed license notice is required for installation.');
        } else if (await chooseInstall(values.install)) {
            const backup = path.join(root, 'tools/osmd/.backups', path.basename(folder));
            try { report.installedFiles = installFiles(root, backup, snapshot, files); }
            finally { if (fs.existsSync(backup)) report.backup = backup; }
            report.status = report.installedFiles.length ? 'installed' : 'already installed';
            console.log(report.installedFiles.length
                ? 'Installed the tested files. Previous files: ' + backup
                : 'This exact OSMD is already installed.');
        } else {
            console.log('To install later, rerun this command with --install.');
        }
    } catch (error) {
        report.status = 'failed';
        report.failure = error.message;
        throw error;
    } finally {
        if (server) server.kill();
        save();
    }
}

module.exports = {installFiles, prepareInstallation, snapshotCheckout};
if (require.main === module) main(process.argv.slice(2)).catch(error => {
    console.error(error.code === 'MODULE_NOT_FOUND' && error.message.includes('playwright')
        ? 'Install Playwright for maintenance or set PT_PLAYWRIGHT_MODULE to its module folder. Chrome is also required.'
        : error.message);
    process.exitCode = 1;
});
