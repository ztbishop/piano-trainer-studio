# homr distribution review

## Desktop decision

Piano Trainer distributes its own launcher and integration source under the repository [AGPL v3](../LICENSE). The user can run an independent [official homr package](https://pypi.org/project/homr/1.0.0/) as a local executable. The trainer release contains no homr package, Python interpreter, runtime, checkpoint, training code or third-party recognition installer. The website cannot start setup. The [setup script](../tools/homr/setup.cjs) offers a tested version or an explicit update from the user's Python package index. The package downloads its own models from GitHub. The trainer passes a local PDF to the CLI with title recognition disabled and reads the resulting MusicXML.

The publisher identifies the code as AGPL v3 and grants [additional permission](https://github.com/liebharc/homr/blob/main/LICENSE_EXCEPTION.md) for the homr library under specific conditions. That permission excludes the training code, third-party components and weights. This integration does not depend on extending the permission to a port, SDK or browser bundle. Preserve the attribution in setup and the [player guide](../README.md#optional-desktop-pdf-analysis). Keep installer downloads separate from trainer archives and backups. Never package an installed virtual environment.

## Model provenance

The [upstream FAQ](https://github.com/liebharc/homr/blob/main/LICENSE_FAQ.md) identifies the weights as [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en) and permits redistribution with credit. It also records uncertainty about the original GrandStaff terms and restrictions associated with pretrained ImageNet backbones. This is an unresolved question about underlying rights. The license stated for the resulting checkpoints alone cannot settle it. Obtain clarification for the intended use before hosting or bundling weights. A separate optional download served by a trainer would still need review. This engineering review provides no legal clearance.

The isolated CPU installation of 1.0.0 fetched six models. SHA-256 checks confirmed byte equality with the five common files from the [Partsong fetch script](https://github.com/pzfreo/partsong/blob/514b29c6ae4b6b07dbdccf6a82914c0afaa01304/scripts/fetch-models.sh) trial. The Python build also fetched `numbers_v1.onnx`. These checks establish file identity only. No title model was needed. Check each version separately.

For a proposed distribution, record the exact [release artifacts](https://github.com/liebharc/homr/releases/tag/onnx_checkpoints), hashes and per-model rights for the encoder, decoder, segmentation, staff pieces, staff relations and any number or title model. Preserve supplied copyright, creator, source, license and warranty notices. Credit Christian Liebhardt and homr contributors, identify changes and retain the applicable ShareAlike terms for distributed adaptations.

## Browser decision

Keep the browser trial out of the public build for now. The tested code licenses have an AGPL path alongside this trainer. The remaining review concerns the exact binaries, sources, transitive notices, checkpoints and device behavior. Do not silently substitute a third-party upload service.

| Trial component | Evidence and release work |
| --- | --- |
| [Partsong](https://github.com/pzfreo/partsong/tree/514b29c6ae4b6b07dbdccf6a82914c0afaa01304) | Betwixt Limited, AGPL v3. Preserve the worker and reader notices, dated patches, lockfiles, build tools and build instructions. |
| [homr-rs](https://github.com/pzfreo/homr-rs/tree/51353c01804b18a1c0cbf2dfb00f5935e9086fe4) | The trial pinned 0.2.0, AGPL-3.0-only. Verify the Rust dependency notices, including ported routines, independently of the Python permission. |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) | The trial used 1.30.0. Retain MIT copyright and license, inventory third-party notices for the exact runtime and WebAssembly variants and verify their matching sources. |

All 21 local trial files still matched the recorded hashes. A hash inventory is insufficient to reproduce the reader binaries. Before distributing, rebuild or verify each shipped binary against its corresponding source. Supply matching source, licenses, download instructions and build scripts with each version and provide prominent source access for remote users. Review [AGPL sections 5, 6 and 13](../LICENSE) for the chosen distribution. Validate page joins, offline cache behavior, updates, rollback and actual tablet memory use separately. Repeat the review for changed artifacts. Release packaging, public deployment and Guitar Trainer changes are separate decisions.
