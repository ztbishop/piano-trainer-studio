# homr distribution review

## Desktop decision

Piano Trainer distributes its own launcher and integration source under the repository [AGPL v3](../LICENSE). The user can run an independent [official homr package](https://pypi.org/project/homr/1.0.0/) as a local executable. The trainer excludes the desktop package, Python environment, training code and third-party installers. The browser reader has its own runtime and five checkpoints. The website cannot start setup. The [setup script](../tools/homr/setup.cjs) offers a tested version or an explicit update from the user's Python package index. The package downloads its own models from GitHub. The trainer passes a local PDF to the CLI with title recognition disabled and reads the resulting MusicXML.

The publisher identifies the code as AGPL v3 and grants [additional permission](https://github.com/liebharc/homr/blob/main/LICENSE_EXCEPTION.md) for the homr library under specific conditions. That permission excludes the training code, third-party components and weights. This integration does not depend on extending the permission to a port, SDK or browser bundle. Preserve the attribution in setup and the [player guide](../README.md#optional-desktop-pdf-analysis). Keep installer downloads separate from trainer archives and backups. Never package an installed virtual environment.

## Model provenance

The publisher’s [weight license](https://github.com/liebharc/homr/blob/main/LICENSE_WEIGHTS.md) expressly covers ONNX files downloaded by homr, including older releases. It permits redistribution with attribution under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en). The app can have its own license. Preserve recipients’ ability to exercise the rights granted in the weights.

The [upstream FAQ](https://github.com/liebharc/homr/blob/main/LICENSE_FAQ.md) identifies two separate uncertainties about underlying rights.

- The [original GrandStaff listing](https://sites.google.com/view/multiscore-project/datasets) gives a download without an explicit license on that page. The [Hugging Face copy](https://huggingface.co/datasets/PRAIG/grandstaff) lists MIT. The latter does not establish the terms of the original training copy.
- The [ImageNet access agreement](https://image-net.org/accessagreement) restricts use of the image database to noncommercial research and education. The issue here is whether terms reach homr’s trained checkpoints through pretrained backbones. The upstream authors leave that question open. The trainer would distribute weights, not the image database. A free website alone cannot resolve the question.

The owner chose to distribute the unchanged files under the publisher’s express grant with the above uncertainties disclosed. Serving the files on demand is distribution. This review records the evidence and remaining uncertainty, without guaranteeing clearance from third parties.

The isolated CPU installation of 1.0.0 fetched six models. SHA-256 checks confirmed byte equality with the five common files from the [Partsong fetch script](https://github.com/pzfreo/partsong/blob/514b29c6ae4b6b07dbdccf6a82914c0afaa01304/scripts/fetch-models.sh) trial. The Python build also fetched `numbers_v1.onnx`. These checks establish file identity only. No title model was needed. Check each version separately.

For updates, record the exact [release artifacts](https://github.com/liebharc/homr/releases/tag/onnx_checkpoints), hashes and per-model rights for the encoder, decoder, segmentation, staff pieces, staff relations and any number or title model. Preserve supplied copyright, creator, source, license and warranty notices. Credit Christian Liebhardt and homr contributors, identify changes and retain the applicable ShareAlike terms for distributed adaptations.

## Browser decision

Piano Trainer packages browser homr for HTTPS and loopback, including static subdirectory hosting. The [notices and matching reader source](../assets/vendor/web-homr/credits.html) travel with the [pinned files](../assets/vendor/web-homr/sha256.json). The original worker is in source.zip. The deployed worker has a dated change notice for cache isolation and SHA-256 verification. The trainer integration is served as JavaScript source. Keep these files and links together in hosted and downloadable copies.

On the web the reader loads after confirmation. No PDF goes to a conversion server. Local downloads of the full trainer include these assets even for players who use only the CLI. The site serves about 190 MB on a first scan per browser profile. Budget for hosting bandwidth and cache eviction. Serve .wasm as application/wasm, .mjs as JavaScript and .onnx as binary. Range support is optional.

| Trial component | Evidence and release work |
| --- | --- |
| [Partsong](https://github.com/pzfreo/partsong/tree/514b29c6ae4b6b07dbdccf6a82914c0afaa01304) | Betwixt Limited, AGPL v3. Preserve the worker and reader notices, dated patches, lockfiles, build tools and build instructions. |
| [homr-rs](https://github.com/pzfreo/homr-rs/tree/51353c01804b18a1c0cbf2dfb00f5935e9086fe4) | The trial pinned 0.2.0, AGPL-3.0-only. Verify the Rust dependency notices, including ported routines, independently of the Python permission. |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) | The trial used 1.30.0. Retain MIT copyright and license, inventory third-party notices for the exact runtime and WebAssembly variants and verify their matching sources. |

### What was verified

All 21 trial file hashes matched the private inventory. A second comparison against upstream gave the following results.

| Files | Comparison |
| --- | --- |
| 4 reader WebAssembly variants | Byte-identical to the pinned Partsong archive. Its [build script](https://github.com/pzfreo/partsong/blob/514b29c6ae4b6b07dbdccf6a82914c0afaa01304/scripts/build-omr.sh) specifies Rust 1.99.0 and nightly-2026-11-02. An independent source rebuild is outstanding. |
| 7 worker and encoder scripts | Matched the same archive after normalizing line endings. |
| 5 runtime files | Byte-identical to the 1.30.0 npm package. Its SHA-512 matched the [registry metadata](https://registry.npmjs.org/onnxruntime-web/1.30.0). The package now includes the [license](https://github.com/microsoft/onnxruntime/blob/v1.30.0/LICENSE) and [third-party notices](https://github.com/microsoft/onnxruntime/blob/v1.30.0/ThirdPartyNotices.txt) from the tagged source. The npm archive had no standalone copies. |
| 5 ONNX checkpoints | Matched the official CPU installation byte for byte. Browser model content totaled 160,448,736 bytes. The extra desktop number model brings the desktop total to 174,674,928 bytes. |

All 12 registry archives matched SHA-256 entries in the reader’s [Cargo.lock](https://github.com/pzfreo/partsong/blob/514b29c6ae4b6b07dbdccf6a82914c0afaa01304/omr-rs/Cargo.lock). Each declares an MIT option. Retain the individual notices, including the additional Unicode-3.0 terms for unicode-ident. Include the [Microsoft MLAS notice](https://github.com/pzfreo/homr-rs/blob/51353c01804b18a1c0cbf2dfb00f5935e9086fe4/src/decoder/NOTICE.md) for the Rust decoder and encoder ports. The lockfile excludes the Rust standard library and does not inventory code ported into source files. The package includes the Rust library notices for both toolchains, the crate notices, port attributions, OpenCV and Pillow licenses and ONNX Runtime 1.30.0 notices. It ships three runtime files from Partsong’s fetch list, including the asyncify JS loader. The trial’s unused WASM variants are excluded.

### Proposed web release and updates

1. Recheck the publisher grant and model provenance on each update. Keep the [source download and build instructions](../assets/vendor/web-homr/credits.html) current and prominent. Verify the pinned reader against the upstream build and, when possible, rebuild independently. Review [AGPL sections 5, 6 and 13](../LICENSE) for that distribution.
2. Update the reader, runtime, worker, cache version and hashes together on dev. Verify each changed file against the new upstream revision before regenerating the manifest. Run `node tools/homr/verify-browser.cjs` and the [conversion checks](DEVELOPMENT.md#practice-sheet-checks) before promoting a new set. Roll back the whole set together. The browser build changes with the trainer and never installs a Python update.
3. Test fresh and interrupted downloads, upgrades, rollback, offline restart, page joins, hosted origin headers and tablet memory limits. Recheck changed artifacts at each release. The desktop setup tool updates the official Python package separately. A newer desktop release does not update the browser port.
