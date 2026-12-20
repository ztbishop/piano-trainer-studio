# Bundled software and notices

This inventory covers the local libraries, samples and starter scores shipped with Piano Trainer Studio. The [project license](../LICENSE) covers the trainer. Keep each upstream notice with its component. See [Release review](#release-review) for the outstanding questions about distribution.

## Runtime files

| Component | Loaded by the trainer | Source and local changes |
| --- | --- | --- |
| Browser homr | [Worker, models, attribution and reader source](../assets/vendor/web-homr/credits.html) loaded for on-device recognition | Partsong 514b29c6, homr-rs 0.2.0 (AGPL v3), five unchanged homr checkpoints (CC BY-SA 4.0), ONNX Runtime Web 1.30.0 (MIT). [Changes, verification and provenance limits](HOMR_DISTRIBUTION.md). |
| OpenSheetMusicDisplay, including VexFlow | [index.html](../index.html) loads `assets/js/opensheetmusicdisplay.min.js` for engraving. [Qualify an upgrade and check native rest handling](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#qualifying-osmd-updates). | The [vendor record](../assets/js/osmd-vendor.json) identifies the exact unmodified npm build and its hashes. [BSD 3-Clause and component notices](../assets/js/opensheetmusicdisplay.min.js.LICENSE.txt). |
| Tone.js 14.8.49 | [index.html](../index.html) loads `assets/js/Tone.js` for audio | Exact `build/Tone.js` from [tone](https://registry.npmjs.org/tone/-/tone-14.8.49.tgz). The [banner notice](../assets/js/Tone.js.LICENSE.txt) and [MIT license](../assets/js/Tone.js.LICENSE.md) come from the same package. |
| webmscore 1.2.1 | [Score import](../js/midi-import.js) loads `assets/vendor/webmscore/1.2.1/webmscore.js` on demand | Entire [npm package](https://registry.npmjs.org/webmscore/-/webmscore-1.2.1.tgz), including JavaScript sources. [GPLv3](../assets/vendor/webmscore/LICENSE.GPL) · [Component notices and corresponding source](../assets/vendor/webmscore/SOURCE.md) |
| PDF.js 6.5.438 | [PDF reader](../js/pdf-companion.js), [score images](../js/score-images.js) and [desktop analysis](../js/pdf-desktop-analysis.js) | All 205 retained files match [pdfjs-dist](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.5.438.tgz). [Source note](../assets/vendor/pdfjs/SOURCE.md) and [Apache 2.0 license](../assets/vendor/pdfjs/LICENSE). Keep the 12 additional notices in `cmaps`, `iccs`, `standard_fonts` and `wasm`. |
| Marked 17.0.5 | [Guide reader](../js/quick-start-content.js) renders Help and the Markdown guides | Exact `lib/marked.esm.js` and [MIT license](../assets/vendor/marked/LICENSE.md) from [marked](https://registry.npmjs.org/marked/-/marked-17.0.5.tgz). |
| Standard Salamander Grand Piano by Alexander Holm | [Piano sampler](../js/trainer-core.js) chooses OGG or MP3 | All 60 audio files and the [original README](../assets/audio/salamander/README) match [Tonejs/audio](https://github.com/Tonejs/audio/tree/efd8296360f9526e379bfbe5c1698ff54d6a1d34/salamander). [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Both formats cover the same 30 pitches. The full instrument's 16 velocity layers described in that README are absent from this sample set. |
| Enhanced, Studio and Concert Salamander Grand Piano V3 by Alexander Holm | [Shared layered piano](../js/salamander-piano.js) | 480 stereo MP3s adapted from the [SFZ Instruments edition](https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404). Enhanced uses 120 recordings, Studio uses 240 and Concert uses all 480. [CC BY 3.0](../assets/audio/salamander-studio/LICENSE) · [Source, changes and rebuild instructions](../assets/audio/salamander-studio/SOURCE.md) |

The [PDF implementation credits](COMPANION_PDF_NOTES.md#implementation-and-credits) cover code adapted from Guitar Trainer Studio. Players install Node.js, official homr and Audiveris separately when needed. See [homr distribution and model review](HOMR_DISTRIBUTION.md). The hosted analytics scripts referenced by `index.html` are external.

## Engraving notices

The OSMD 3.0.0 npm package used in v1.63 passed registry integrity verification during the upgrade (`sha512-aGQUsU2MGEXySz26DlWqAM11U7qdzp8aAZDRt5PJ9LI/793jb81ZPRNDmrybwECYfRnjE7s/I7HqsW4WjbhkBg==`). The [official release](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/3.0.0) adds only the 54-byte source-map comment. The [package](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/3.0.0/package.json) uses OSMD's patched VexFlow based on 1.2.93. The local notice includes OSMD's package license, the generated JSZip 3.10.2 banner and retained component notices. The prior loglevel notice is retained for the archived builds. No third-party library was rebuilt or patched here. The trainer handles [oversized hidden rests](../js/score-rests.js) through OSMD's `onXMLRead` hook. See [results and rollback](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/OSMD3_RESULTS.md).

### Archived OSMD 1.9.7

The OSMD banner names `opensheetmusicdisplay.min.js.LICENSE.txt`. Neither the 1.9.7 release assets nor the [npm package](https://registry.npmjs.org/opensheetmusicdisplay/-/opensheetmusicdisplay-1.9.7.tgz) supplied that generated file. For 1.9.7, Piano Trainer assembled its notice from OSMD's package license, the JSZip banner and copyright credits in the [release source map](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/download/1.9.7/opensheetmusicdisplay.min.js.map), and the following upstream licenses.

- OSMD pins [VexFlow 1.2.93](https://registry.npmjs.org/vexflow/-/vexflow-1.2.93.tgz). Its bundled sources differ from standalone VexFlow. Those differences are already in OSMD's published build.
- The mapped sources match [loglevel 1.9.2](https://registry.npmjs.org/loglevel/-/loglevel-1.9.2.tgz), [typescript-collections 1.3.3](https://registry.npmjs.org/typescript-collections/-/typescript-collections-1.3.3.tgz) and [JSZip 3.10.1](https://registry.npmjs.org/jszip/-/jszip-3.10.1.tgz) after normalizing line endings and source map references.
- The notice includes JSZip's MIT option and the MIT text from [pako 1.0.11](https://registry.npmjs.org/pako/-/pako-1.0.11.tgz). JSZip's banner credits pako. The exact embedded pako patch version was not independently identified.

## webmscore sources

The [matching source and build instructions](../assets/vendor/webmscore/SOURCE.md) cover LibreScore commit `78db5eb5437ccf1d17e0c4820374ee12f8862ce9`, submodules, toolchain, patches, libraries and fonts. The package metadata says GPL. The [actual core](https://github.com/LibreScore/webmscore/blob/v1.2.1/src/engraving/libmscore/score.cpp) specifies GPLv3. [AGPLv3 §13](https://opensource.org/license/agpl-3-0) permits the trainer and GPLv3 code to be combined under their respective terms.

The package is unchanged. The trainer’s [import wrapper](../js/midi-import.js) handles the MIDI pitch conversion outside the vendor files. Preserve the [component notices](../assets/vendor/webmscore/SOURCE.md#notices), including the individual font notices. BeatRoot by Simon Dixon and Chris Cannam, Centre for Digital Music, Queen Mary University of London.

## Starter scores

The [demo pack](../assets/Starter_Scores.json) contains five editions. The IDs remain stable when the list changes. Keep a source and redistribution record for any future addition.

| ID | Title | Edition and terms |
| --- | --- | --- |
| 0 | Bach Musette in D BWV anh 126 | Original MXL retained. The embedded MusicXML rights and credit both identify the PianoXML typesetting as public domain. |
| 16 | Expressive Playback Demo | Original Piano Trainer Studio comparison study, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). |
| 17 | Five White Keys | Original eight-bar Piano Trainer Studio study for Quick start, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). |
| 18 | C Major Scale | Piano Trainer Studio exercise for both hands, one octave up and down, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). |
| 19 | C Major Chords | Piano Trainer Studio two-hand I–IV–V–IV–I exercise, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). |

The other 15 editions were retired because we could not confirm redistribution rights for those files. This decision does not establish the copyright status of the underlying melodies. The change does not remove users’ saved copies.

## Release review

- **webmscore.** Preserve the local license and notices. Link the matching [source downloads](../assets/vendor/webmscore/SOURCE.md) next to each distributed build. Recheck access regularly and supply an equivalent mirror if needed. See [GPLv3 §6(d)](https://opensource.org/license/gpl-3.0) and [maintainer checks](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#updating-webmscore).
- **Starter scores.** Check the five titles and credits in the final archive and deployed app. A previous release or Git revision can still contain older editions and the former converter. Review any previous distributions separately.

**Historical downloads, December 15, 2026.** The project kept [v1.61](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.61) as Latest and removed 21 earlier release listings. None of the 22 had separately uploaded files. All 36 tags retained their original targets. GitHub can still generate [archives from tags and commits](https://docs.github.com/en/repositories/working-with-files/using-files/downloading-source-code-archives). At the time of the check, 34 tags contained the earlier demo pack and 31 contained the old converter. See the [previous converter audit](https://github.com/ztbishop/piano-trainer-studio/blob/24c244bfa019786a2e6998fdabd039efdf15e549/docs/VENDOR_INVENTORY.md#webmscore-sources) for webmscore-webpack5 0.21.0-a. The 1.2.1 source instructions apply only to builds that include 1.2.1.

## Packaging and verification

The [archive rules](../.gitattributes) exclude two unused OSMD copies under `assets/js/OSMD - old versions/` from Git archives. A checkout still contains them. Ordinary folder copies bypass `export-ignore`. The obsolete webmscore shortcut and old converter files were removed from the current tree.

Both archived filenames contain **OSMD 1.9.7** code. The file labeled `_1.8.8_` matches the npm build, which lacks the final 54-byte source map reference. The file labeled `_1.9.7_` matches the 1.9.7 GitHub release asset. Neither provides a 1.8.8 rollback.

When updating, verify each npm tarball against the registry's `dist.integrity` SHA-512 before comparing extracted files. Compare GitHub releases against the published asset digest and the sample set against Git blob IDs at the pinned commit. Use repository bytes to avoid checkout line-ending conversions. Recheck the banner filenames, resource notices and archive contents.

| File or reference | SHA-256 |
| --- | --- |
| Bundled npm OSMD 3.0.0 | `919b33bdc0e8142dec5f5d1c596535ed654a04447bc9c609f195c5907ddd5454` |
| GitHub OSMD 3.0.0 | `3243eec54a0798c0d848ed2344082ec1c74a4bdb076bbbb9a195aeb1c6404ebd` |
| Archived GitHub OSMD 1.9.7 | `8106ef86933153c333e3e8f223b8356a9a26b24579ca6e806f0b9fc951678907` |
| npm OSMD 1.9.7 | `f36574f6232fca6a3b534bffc9e54aa01dccc9484859fde552ca41cf22d632cd` |
| Tone.js | `1261cdd3331d826237e7b0b954b5ed7d2381c8df4331d2018acea8c7a64a9a7b` |
| webmscore 1.2.1 webmscore.js | `145877cffcc6490d56a21db7e080127fa748a6b67d3113703ecef8c15ec02d1d` |
| marked.esm.js | `0b4487359ce6b85108708e7a532e1242a27f4718241e7b2de109ac6cd307d2dc` |
