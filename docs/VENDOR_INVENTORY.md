# Bundled software and notices

This inventory covers the local libraries, samples and starter scores shipped with Piano Trainer Studio. The [project license](../LICENSE) covers the trainer. Keep each upstream notice with its component. See [Release review](#release-review) for the outstanding questions about distribution.

## Runtime files

| Component | Loaded by the trainer | Source and local changes |
| --- | --- | --- |
| OpenSheetMusicDisplay 1.9.7, including VexFlow | [index.html](../index.html) loads `assets/js/opensheetmusicdisplay.min.js` for engraving | Exact [GitHub release asset](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/1.9.7). [BSD 3-Clause and component notices](../assets/js/opensheetmusicdisplay.min.js.LICENSE.txt). |
| Tone.js 14.8.49 | [index.html](../index.html) loads `assets/js/Tone.js` for audio | Exact `build/Tone.js` from [tone](https://registry.npmjs.org/tone/-/tone-14.8.49.tgz). The [banner notice](../assets/js/Tone.js.LICENSE.txt) and [MIT license](../assets/js/Tone.js.LICENSE.md) come from the same package. |
| webmscore-webpack5 0.21.0-a | [Score import](../js/midi-import.js) loads `assets/vendor/webmscore/webmscore.js` on demand | All 13 retained [package](https://registry.npmjs.org/webmscore-webpack5/-/webmscore-webpack5-0.21.0-a.tgz) files match upstream. The npm `src/` directory is omitted. See [webmscore sources](#webmscore-sources). |
| PDF.js 6.5.438 | [PDF reader](../js/pdf-companion.js), [score images](../js/score-images.js) and [desktop analysis](../js/pdf-desktop-analysis.js) | All 205 retained files match [pdfjs-dist](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz). [Source note](../assets/vendor/pdfjs/SOURCE.md) and [Apache 2.0 license](../assets/vendor/pdfjs/LICENSE). Keep the 12 additional notices in `cmaps`, `iccs`, `standard_fonts` and `wasm`. |
| Marked 17.0.5 | [Guide reader](../js/quick-start-content.js) renders Help and the Markdown guides | Exact `lib/marked.esm.js` and [MIT license](../assets/vendor/marked/LICENSE.md) from [marked](https://registry.npmjs.org/marked/-/marked-17.0.5.tgz). |
| Salamander Grand Piano by Alexander Holm | [Piano sampler](../js/trainer-core.js) chooses OGG or MP3 | All 60 audio files and the [original README](../assets/audio/salamander/README) match [Tonejs/audio](https://github.com/Tonejs/audio/tree/efd8296360f9526e379bfbe5c1698ff54d6a1d34/salamander). [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Both formats cover the same 30 pitches. The full instrument's 16 velocity layers described in that README are absent from this sample set. |

The [PDF implementation credits](COMPANION_PDF.md#implementation-and-credits) cover code adapted from Guitar Trainer Studio. Players install Node.js and Audiveris separately when needed. The hosted analytics scripts referenced by `index.html` are external.

## Engraving notices

The OSMD banner names `opensheetmusicdisplay.min.js.LICENSE.txt`. Neither the 1.9.7 release assets nor the [npm package](https://registry.npmjs.org/opensheetmusicdisplay/-/opensheetmusicdisplay-1.9.7.tgz) supplied that generated file. Piano Trainer assembles the [local notice](../assets/js/opensheetmusicdisplay.min.js.LICENSE.txt) from OSMD's package license, the JSZip banner and copyright credits in the [release source map](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/download/1.9.7/opensheetmusicdisplay.min.js.map), and the following upstream licenses.

- OSMD pins [VexFlow 1.2.93](https://registry.npmjs.org/vexflow/-/vexflow-1.2.93.tgz). Its bundled sources differ from standalone VexFlow. Those differences are already in OSMD's published build.
- The mapped sources match [loglevel 1.9.2](https://registry.npmjs.org/loglevel/-/loglevel-1.9.2.tgz), [typescript-collections 1.3.3](https://registry.npmjs.org/typescript-collections/-/typescript-collections-1.3.3.tgz) and [JSZip 3.10.1](https://registry.npmjs.org/jszip/-/jszip-3.10.1.tgz) after normalizing line endings and source map references.
- The notice includes JSZip's MIT option and the MIT text from [pako 1.0.11](https://registry.npmjs.org/pako/-/pako-1.0.11.tgz). JSZip's banner credits pako. The exact embedded pako patch version was not independently identified.

## webmscore sources

The [package metadata](../assets/vendor/webmscore/package.json) says `GPL` without a version. The [webpack package commit](https://github.com/LibreScore/webmscore/tree/7ead7634f613791e096b2baa5f651226a16cb55e) includes JavaScript sources and compiled assets. Its npm archive omits a standalone license file.

The five `webmscore.lib.*` files, including both WebAssembly files, match the [original webmscore 0.21.0 package](https://registry.npmjs.org/webmscore/-/webmscore-0.21.0.tgz) byte for byte. The browser wrapper differs at one call from `this.load` to `WebMscore.load`. This change is upstream in the webpack package.

The [v0.21.0 source tree and build instructions](https://github.com/LibreScore/webmscore/tree/9206a10412bc26ab825ce46ad0beef57428f04ae) include [MuseScore's GPL v2 notice with a font exception](https://github.com/LibreScore/webmscore/blob/9206a10412bc26ab825ce46ad0beef57428f04ae/LICENSE.GPL). The [local copy](../assets/vendor/webmscore/LICENSE.GPL) normalizes trailing whitespace and the final newline. Keep the loader, data, memory file and WebAssembly together. See [import file notes](../assets/vendor/webmscore/README.txt) for the recommended set, including debug symbols.

## Release review

- **webmscore.** Review distribution of this GPL v2 component alongside the AGPL v3 trainer, including access to corresponding build sources and notices for embedded fonts and libraries. Comparing packaged files does not establish a reproducible build or resolve license compatibility.
- **Starter scores.** Check redistribution terms for each edition in [Starter_Scores.json](../assets/Starter_Scores.json). Of 17 scores, three have MusicXML `rights` fields. The Expressive Playback Demo identifies an original CC0 study. The Bach Musette identifies a public-domain PianoXML edition. **Ecossaise in G** credits “2008 The Frederick Harris Music Co.” without an explicit grant in that field. The remaining 14 lack a `rights` field. Some name specific arrangements, including Canon in D by lemontart, Für Elise by E Muirhead and Ode to Joy by Torby Brand. Retain the credits and confirm permission or choose a documented replacement before distributing an uncertain edition.

## Packaging and verification

The [archive rules](../.gitattributes) exclude two unused OSMD copies under `assets/js/OSMD - old versions/` and the jsDelivr Internet shortcut under `assets/vendor/webmscore/` from Git archives. A checkout still contains them. Search the application, launchers, guides and tests again before deleting files. Ordinary folder copies bypass `export-ignore`.

Both archived filenames contain **OSMD 1.9.7** code. The file labeled `_1.8.8_` matches the npm build, which lacks the final 54-byte source map reference. The file labeled `_1.9.7_` matches the active GitHub release asset. Neither provides a 1.8.8 rollback.

When updating, verify each npm tarball against the registry's `dist.integrity` SHA-512 before comparing extracted files. Compare GitHub releases against the published asset digest and the sample set against Git blob IDs at the pinned commit. Use repository bytes to avoid checkout line-ending conversions. Recheck the banner filenames, resource notices and archive contents.

| File or reference | SHA-256 |
| --- | --- |
| Active OSMD 1.9.7 | `8106ef86933153c333e3e8f223b8356a9a26b24579ca6e806f0b9fc951678907` |
| npm OSMD 1.9.7 | `f36574f6232fca6a3b534bffc9e54aa01dccc9484859fde552ca41cf22d632cd` |
| Tone.js | `1261cdd3331d826237e7b0b954b5ed7d2381c8df4331d2018acea8c7a64a9a7b` |
| webmscore.js | `fc7e9c9c6fe4fec3c7ef0e59c1296747d7bcbdb569798f8b74081c93586755a8` |
| marked.esm.js | `0b4487359ce6b85108708e7a532e1242a27f4718241e7b2de109ac6cd307d2dc` |
