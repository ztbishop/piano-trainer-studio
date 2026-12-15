// Maintainer command. The app never contacts npm or updates itself.
const fs = require('node:fs');
const path = require('node:path');

async function check() {
    const root = path.resolve(__dirname, '..');
    const importer = fs.readFileSync(path.join(root, 'js/midi-import.js'), 'utf8');
    const url = importer.match(/assets\/vendor\/webmscore\/(\d+\.\d+\.\d+)\/webmscore\.js/);
    if (!url) throw Error('Cannot find the versioned webmscore loader in js/midi-import.js.');
    const folder = path.dirname(path.join(root, url[0]));
    const pkg = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'));
    if (pkg.name !== 'webmscore' || pkg.version !== url[1]) throw Error('Loader and package versions disagree.');
    for (const file of ['webmscore.js', 'webmscore.lib.js', 'webmscore.lib.data', 'webmscore.lib.wasm',
                        'webmscore.lib.mem.wasm', 'webmscore.lib.symbols']) {
        if (!fs.statSync(path.join(folder, file)).size) throw Error('Empty file ' + file);
    }
    console.log('Bundled webmscore ' + pkg.version);
    const response = await fetch('https://registry.npmjs.org/webmscore/latest', {
        signal: AbortSignal.timeout(15000), redirect: 'error'
    });
    if (!response.ok) throw Error('npm registry returned HTTP ' + response.status);
    const latest = await response.json();
    if (latest.name !== pkg.name || !/^\d+\.\d+\.\d+$/.test(latest.version)) {
        throw Error('Unexpected npm package or release version. Check the registry manually.');
    }
    console.log('npm latest ' + latest.version);
    if (latest.version === pkg.version) {
        console.log('The bundled version matches npm latest.');
    } else {
        console.log('Versions differ. Review https://github.com/LibreScore/webmscore/releases');
        console.log('Check licenses, sources and the import tests in docs/DEVELOPMENT.md before replacing files.');
    }
}

check().catch(error => {
    console.error('Could not check webmscore.', error.message, error.cause?.message || '');
    process.exitCode = 1;
});
