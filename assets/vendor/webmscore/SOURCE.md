# webmscore 1.2.1 source and notices

[Download the converter source](https://codeload.github.com/LibreScore/webmscore/tar.gz/78db5eb5437ccf1d17e0c4820374ee12f8862ce9) and the **three submodules** below. The [source download helper](fetch-sources.cjs) retrieves all ten archives, including library and build sources, and verifies each SHA-256 digest. These downloads are free and require no account.

Piano Trainer Studio uses LibreScore's [webmscore 1.2.1](1.2.1/) locally for score conversion. The [JavaScript entry point](1.2.1/src/index.js) and supporting modules ship in `1.2.1/src/`. The [MuseScore core](https://github.com/LibreScore/webmscore/blob/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/src/engraving/libmscore/score.cpp) uses [GNU GPL version 3](LICENSE.GPL). The trainer has its [own license](../../../LICENSE). The component notices below apply independently.

## Get the sources

Run the following from this directory using Node.js 18 or later. Choose a new destination outside the app. The helper downloads about 225 MiB and leaves the files compressed. It never installs or executes the downloads.

```sh
node fetch-sources.cjs /path/to/new-source-directory
```

For manual downloads, choose a component in the first column. The second column opens the exact source tree. GitHub's main source archive omits the contents of the [submodules](https://github.com/LibreScore/webmscore/blob/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/.gitmodules).

| Source archive | Revision | Contents or destination |
| --- | --- | --- |
| [webmscore 1.2.1](https://codeload.github.com/LibreScore/webmscore/tar.gz/78db5eb5437ccf1d17e0c4820374ee12f8862ce9) | [`78db5eb543`](https://github.com/LibreScore/webmscore/tree/78db5eb5437ccf1d17e0c4820374ee12f8862ce9) | MuseScore core, converter, fonts, scripts and patches |
| [Brotli](https://codeload.github.com/google/brotli/tar.gz/e61745a6b7add50d380cfd7d3883dd6c62fc2c71) | [`e61745a6b7`](https://github.com/google/brotli/tree/e61745a6b7add50d380cfd7d3883dd6c62fc2c71) | `thirdparty/brotli` |
| [FreeType 2.10.2](https://codeload.github.com/freetype/freetype/tar.gz/132f19b779828b194b3fede187cee719785db4d8) | [`132f19b779`](https://github.com/freetype/freetype/tree/132f19b779828b194b3fede187cee719785db4d8) | `thirdparty/freetype-2-10` |
| [libsndfile](https://codeload.github.com/libsndfile/libsndfile/tar.gz/153b6c222844c1cb2957fb3ad9e71ac2261dafed) | [`153b6c2228`](https://github.com/libsndfile/libsndfile/tree/153b6c222844c1cb2957fb3ad9e71ac2261dafed) | `thirdparty/libsndfile` |
| [Qt Base 5.15.2](https://codeload.github.com/qt/qtbase/tar.gz/40143c189b7c1bf3c2058b77d00ea5c4e3be8b28) | [`40143c189b`](https://github.com/qt/qtbase/tree/40143c189b7c1bf3c2058b77d00ea5c4e3be8b28) | Qt Core, GUI and offscreen plugin |
| [Emscripten 2.0.6](https://codeload.github.com/emscripten-core/emscripten/tar.gz/b22065b0d6efe302dab860118588678e98d1e267) | [`b22065b0d6`](https://github.com/emscripten-core/emscripten/tree/b22065b0d6efe302dab860118588678e98d1e267) | Compiler driver, runtime and [port recipes](https://github.com/emscripten-core/emscripten/tree/b22065b0d6efe302dab860118588678e98d1e267/tools/ports) |
| [emsdk 2.0.6](https://codeload.github.com/emscripten-core/emsdk/tar.gz/aec1e16f518517ab140a25f59af0840ae754c86c) | [`aec1e16f51`](https://github.com/emscripten-core/emsdk/tree/aec1e16f518517ab140a25f59af0840ae754c86c) | Toolchain installer |
| [Ogg](https://codeload.github.com/emscripten-ports/ogg/tar.gz/9b2ba419aecb4a1c97114545d57174593dc13111) | [`9b2ba419ae`](https://github.com/emscripten-ports/ogg/tree/9b2ba419aecb4a1c97114545d57174593dc13111) | Emscripten port `version_1` |
| [Vorbis](https://codeload.github.com/emscripten-ports/vorbis/tar.gz/7187e7a48f0c3ba32cc080f6bc3d921fe4ec6cc2) | [`7187e7a48f`](https://github.com/emscripten-ports/vorbis/tree/7187e7a48f0c3ba32cc080f6bc3d921fe4ec6cc2) | Emscripten port `version_1` |
| [zlib](https://codeload.github.com/emscripten-ports/zlib/tar.gz/69f24a21cab163b09c81f85857ef1b2c850f8707) | [`69f24a21ca`](https://github.com/emscripten-ports/zlib/tree/69f24a21cab163b09c81f85857ef1b2c850f8707) | Emscripten port `version_1` |

The main archive includes the [font sources and notices](https://github.com/LibreScore/webmscore/tree/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/fonts), [other embedded libraries](https://github.com/LibreScore/webmscore/tree/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/thirdparty), [C++ and WebAssembly build files](https://github.com/LibreScore/webmscore/tree/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/web), [preload list](https://github.com/LibreScore/webmscore/blob/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/build/cmake/EmbedFiles.cmake) and [JavaScript build](https://github.com/LibreScore/webmscore/tree/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/web-public). Piano Trainer's integration is in [midi-import.js](../../../js/midi-import.js).

## Notices

- [Converter and support libraries](notices/LIBRARIES.txt) include the BeatRoot tracker by Simon Dixon and Chris Cannam, Centre for Digital Music, Queen Mary University of London, and FreeType.
- [Fonts](notices/FONTS.txt) covers all 29 WOFF2 files in `webmscore.lib.data`. The individual notices identify 23 SIL Open Font License files and six GPLv3-or-later files with font exceptions. Those exceptions concern embedding fonts in documents.
- [Audio components](notices/AUDIO.txt) include [LAME](https://lame.sourceforge.io/), FluidSynth and libsndfile. [Qt Base](notices/QT.txt) and [Emscripten and runtime libraries](notices/WASM.txt) have separate notices.
- Additional license texts include [GPLv2](notices/GPL-2.0.txt), [GNU Library GPLv2](notices/LGPL-2.0.txt), [LGPLv2.1](notices/LGPL-2.1.txt) and [LGPLv3](notices/LGPL-3.0.txt). The notices collect upstream texts and source headers, with whitespace normalized.

## Rebuild the converter

These instructions follow the [release workflow](https://github.com/LibreScore/webmscore/blob/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/.github/workflows/build.yml) and [upstream build guide](1.2.1/README.md#compiling). Use an isolated Linux environment with GNU tar, make, CMake, Python, Perl and a C++ build toolchain. Use the downloaded archives in a new working directory. On Linux, run these commands from the directory created by the helper.

```sh
mkdir webmscore emsdk
tar -xzf webmscore.tar.gz --strip-components=1 -C webmscore
for name in brotli freetype libsndfile
do
    target="$name"
    if [ "$name" = freetype ]; then target=freetype-2-10; fi
    mkdir -p "webmscore/thirdparty/$target"
    tar -xzf "$name.tar.gz" --strip-components=1 -C "webmscore/thirdparty/$target"
done
tar -xzf emsdk.tar.gz --strip-components=1 -C emsdk
./emsdk/emsdk install 2.0.6
./emsdk/emsdk activate 2.0.6
. ./emsdk/emsdk_env.sh
```

The release build used Node.js 12 and TypeScript's `tsc` command. Make them available on the build path. The SDK installs Emscripten and retrieves the three ports during compilation. The helper includes their source archives for inspection and modification. The commands below patch the **build environment's private copy** of Emscripten so that the memory file stays separate.

```sh
cd webmscore
python3 -m pip install 'aqtinstall==2.1.*'
aqt install-qt linux desktop 5.15.2 wasm_32 --outputdir "$PWD/build.qt5" --archives qtbase
export Qt5_DIR="$PWD/build.qt5/5.15.2/wasm_32"
export PATH="$Qt5_DIR/bin:$PATH"
cp -r build/qt/* "$Qt5_DIR/"
sed -i -r 's/(shared.Settings.MEM_INIT_IN_WASM = )True/\1False/' "$(command -v emcc).py"
cd web-public
npm install
npm run build:no-clean
npm pack
```

The [Qt patch directory](https://github.com/LibreScore/webmscore/tree/78db5eb5437ccf1d17e0c4820374ee12f8862ce9/build/qt) supplies the prebuilt offscreen plugin and Qt configuration. To rebuild the plugin, use the [offscreen source](https://github.com/qt/qtbase/tree/40143c189b7c1bf3c2058b77d00ea5c4e3be8b28/src/plugins/platforms/offscreen) in the Qt Base archive. The upstream guide gives the `qmake` and `make` steps. Replace the plugin in the build tree before copying the patches. Rebuild and relink by running `npm run build` in `web-public`. Use a fresh build tree after changing linked sources.

The output is in `web-public`. To use a local build, extract the resulting package into the `1.2.1` directory of a separate trainer checkout, keeping `webmscore.js` and its `webmscore.lib.*` files together. Restart the local server and reload the page before testing file imports.

## Verify a distribution

The [official GitHub package](https://github.com/LibreScore/webmscore/releases/download/v1.2.1/webmscore-1.2.1.tgz) and [npm package](https://registry.npmjs.org/webmscore/-/webmscore-1.2.1.tgz) share the [published SHA-512 integrity value](https://registry.npmjs.org/webmscore/1.2.1).

```text
sha512-TB0HxsX+KBAA3qRzvDOn2SEnA/Fxm//AJkFhTMOblUIrhcgcXygfWELLg54AIW0yPo73xOiBjs3BVTveCQ5OLQ==
```

Source and package downloads were verified. The full toolchain build has not been independently reproduced. The workflow resolves some build dependencies at install time, so rebuilt files may differ from the published package.

Keep this page, the license and the notices alongside the converter. Provide clear directions to these sources at each download location. Run `node fetch-sources.cjs --check` to test source access and archive hashes without saving the files. Maintain equivalent access for recipients if a host changes or goes offline.
