// Download the corresponding sources for webmscore 1.2.1. See SOURCE.md.
'use strict';

const { createHash } = require('node:crypto');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

// Repository, commit, SHA-256 of the compressed GitHub source archive.
const sources = [
    ['LibreScore/webmscore', '78db5eb5437ccf1d17e0c4820374ee12f8862ce9',
        '441918d5cee8b42ed7553132c4dec37c82696eb07d312a62b4066a96da7bae67'],
    ['google/brotli', 'e61745a6b7add50d380cfd7d3883dd6c62fc2c71',
        '280a7d0963ff6302f003c0bb4f414405924e1393ca70d5c61cc30d98ddaf2f49'],
    ['freetype/freetype', '132f19b779828b194b3fede187cee719785db4d8',
        '2f13c4ffcbab635e38bd3e112219be4777a05322400b339fee1446db539cb8ba'],
    ['libsndfile/libsndfile', '153b6c222844c1cb2957fb3ad9e71ac2261dafed',
        '96cbc1a010f5267ae0129df792c73608d4bb81718650405124fe11ba14d7b68d'],
    ['emscripten-core/emscripten', 'b22065b0d6efe302dab860118588678e98d1e267',
        'f33446bcd257291cbbb543b0401b4b1c275350de3489e881a21d41f2d1b3febf'],
    ['qt/qtbase', '40143c189b7c1bf3c2058b77d00ea5c4e3be8b28',
        'c20ba0ad0bba059f9b56a4331c7b313ef55c98e5bb0f1b9deff9a40883978860'],
    ['emscripten-ports/ogg', '9b2ba419aecb4a1c97114545d57174593dc13111',
        '7ab8d62ab58da111e5521e7bdc8837ace7cde82845864f63b71ce0a745a4489b'],
    ['emscripten-ports/vorbis', '7187e7a48f0c3ba32cc080f6bc3d921fe4ec6cc2',
        '7fe6800b342d5f090968a50a6e0ff9910c8e8f8bff28a329c39027d78ba62182'],
    ['emscripten-ports/zlib', '69f24a21cab163b09c81f85857ef1b2c850f8707',
        '2c55b0e7d8b95929a3e18cfc97b79f9121ea390e2f6421f420da9f7ee17de9d0'],
    ['emscripten-core/emsdk', 'aec1e16f518517ab140a25f59af0840ae754c86c',
        'bd089ddeb86bd4fb0fcc092f41513f7d1ea44817e512188dcdbd5b32a68123b3'],
];

async function main() {
    const directory = process.argv[2];
    const checkOnly = directory === '--check';
    if (process.argv.length !== 3 || !directory || (!checkOnly && directory.startsWith('-'))) {
        throw new Error('Usage: node fetch-sources.cjs <new-directory> or node fetch-sources.cjs --check');
    }

    // A new directory protects any existing sources. Never execute downloaded files.
    if (!checkOnly) await mkdir(directory);
    for (const [repo, commit, expected] of sources) {
        const url = `https://codeload.github.com/${repo}/tar.gz/${commit}`;
        console.log(`Fetching ${url}`);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${repo} returned HTTP ${response.status}`);

        const bytes = Buffer.from(await response.arrayBuffer());
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (digest !== expected) {
            throw new Error(`${repo} SHA-256 changed to ${digest}. Check upstream before using this archive.`);
        }
        const name = repo.split('/')[1] + '.tar.gz';
        if (!checkOnly) await writeFile(join(directory, name), bytes, { flag: 'wx' });
        console.log(`Verified ${name}  ${digest}`);
    }
}

main().catch(error => {
    console.error(error.message, error.cause?.message || '');
    process.exitCode = 1;
});
