'use strict';

const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {installFiles, prepareInstallation, snapshotCheckout} = require('../tools/osmd/qualify-osmd.cjs');

const bundle = 'assets/js/opensheetmusicdisplay.min.js';
const notice = bundle + '.LICENSE.txt';
const record = 'assets/js/osmd-vendor.json';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function createTrial(t) {
    const temp = fs.realpathSync(os.tmpdir());
    const folder = fs.mkdtempSync(path.join(temp, 'osmd-updater-test-'));
    t.after(() => {
        assert.equal(path.dirname(fs.realpathSync(folder)), temp);
        assert.match(path.basename(folder), /^osmd-updater-test-/);
        fs.rmSync(folder, {recursive:true, force:true});
    });
    const write = (file, contents) => fs.writeFileSync(path.join(folder, file), contents);
    const read = file => fs.readFileSync(path.join(folder, file), 'utf8');
    fs.mkdirSync(path.join(folder, 'assets/js'), {recursive:true});
    fs.mkdirSync(path.join(folder, 'tools/osmd'), {recursive:true});
    const previous = {version:'3.0.0', bundleSha256:sha256('old bundle')};
    write(bundle, 'old bundle');
    write(notice, 'old notice');
    write(record, JSON.stringify(previous) + '\r\n');
    write('index.html', "  const ASSET_REVISION = 'old';\r\n");
    const git = (...args) => execFileSync('git', args, {cwd:folder, windowsHide:true, stdio:'pipe'});
    git('init', '-q');
    git('add', '--', bundle, notice, record, 'index.html');
    const bytes = Buffer.from('new bundle');
    const candidate = {
        bundle:bytes, license:Buffer.from('Required\n license text'),
        record:{version:'3.1.0', bundleSha256:sha256(bytes)}
    };
    return {folder, write, read, previous, candidate, backup:path.join(folder, 'backup')};
}

test('qualification prepares an exact bundle and revision and requires the matching reviewed notice for installation', t => {
    const {folder, read, candidate, previous} = createTrial(t);
    const pending = prepareInstallation(folder, candidate);
    assert.equal(pending.has(notice), false);
    assert.equal(pending.get(bundle), candidate.bundle);
    assert.match(pending.get('index.html').toString(), /const ASSET_REVISION = 'osmd-3\.1\.0-[0-9a-f]{12}';\r\n/);
    assert.throws(() => prepareInstallation(folder, candidate, Buffer.from('wrong notice')), /complete license/);
    const same = prepareInstallation(folder, {bundle:Buffer.from('old bundle'), record:previous});
    assert.equal(same.get(notice).toString(), 'old notice');
    assert.equal(same.get(record).toString(), read(record), 'An identical build preserves the recorded bytes');
    assert.equal(same.has('index.html'), false);
    assert.equal(read(bundle), 'old bundle', 'Preparing a candidate does not install it');
});

test('installation rejects a stale qualification and backs up existing bytes before installing', t => {
    const {folder, read, write, candidate, backup} = createTrial(t);
    const snapshot = snapshotCheckout(folder);
    const files = prepareInstallation(folder, candidate, Buffer.from('Required license text\nComponents'));
    write('index.html', 'edited during qualification');
    assert.throws(() => installFiles(folder, backup, snapshot, files), /changed during qualification/);
    assert.equal(read(bundle), 'old bundle');
    assert.equal(fs.existsSync(backup), false);
    write('index.html', "  const ASSET_REVISION = 'old';\r\n");
    const installed = installFiles(folder, backup, snapshot, files);
    assert.deepEqual(installed, [bundle, 'index.html', notice, record]);
    for (const [file, bytes] of files) assert.equal(read(file), bytes.toString());
    assert.equal(read('backup/' + bundle), 'old bundle');
    assert.equal(read('backup/' + notice), 'old notice');
    assert.equal(read('backup/index.html'), "  const ASSET_REVISION = 'old';\r\n");
});

test('a failed file replacement restores files already installed and leaves the backup available', t => {
    const {folder, read, candidate, backup} = createTrial(t);
    const snapshot = snapshotCheckout(folder);
    const files = prepareInstallation(folder, candidate, Buffer.from('Required license text\nComponents'));
    const rename = fs.renameSync;
    t.mock.method(fs, 'renameSync', (from, to) => {
        if (to === path.join(folder, 'index.html')) throw Error('simulated file replacement failure');
        return rename(from, to);
    });
    assert.throws(() => installFiles(folder, backup, snapshot, files), /simulated file replacement failure/);
    assert.deepEqual(snapshotCheckout(folder), snapshot);
    assert.equal(read('backup/' + bundle), 'old bundle');
    assert.equal(fs.existsSync(path.join(folder, 'tools/osmd/.install.lock.tmp')), false);
});

test('an edit after backup stops installation and survives rollback', t => {
    const {folder, read, write, candidate, backup} = createTrial(t);
    const snapshot = snapshotCheckout(folder);
    const files = prepareInstallation(folder, candidate, Buffer.from('Required license text\nComponents'));
    const rename = fs.renameSync;
    t.mock.method(fs, 'renameSync', (from, to) => {
        rename(from, to);
        if (to === path.join(folder, bundle) && read(bundle) === 'new bundle') write('index.html', 'new user edit');
    });
    assert.throws(() => installFiles(folder, backup, snapshot, files), /index\.html changed during installation/);
    assert.equal(read('index.html'), 'new user edit');
    assert.equal(read(bundle), 'old bundle');
    assert.equal(read('backup/index.html'), "  const ASSET_REVISION = 'old';\r\n");
});
