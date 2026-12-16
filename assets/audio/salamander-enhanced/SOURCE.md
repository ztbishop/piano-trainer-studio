# Enhanced piano recordings

[Salamander Grand Piano V3](https://sfzinstruments.github.io/pianos/salamander/) by Alexander Holm, Yamaha C5. These adapted recordings retain the [Creative Commons Attribution 3.0 Unported license](https://creativecommons.org/licenses/by/3.0/). The [license text](LICENSE) accompanies this folder.

The [SFZ Instruments edition](https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404) was remapped by kinwie. The 120 inputs are unmodified stereo FLAC recordings from its `Samples` folder at commit `3382bf9496bba2486f5ab0de55a264d1dfc38404`. We used the 30 pitches in minor thirds from A0 through C8, takes 3, 7, 11 and 15 of 16. We did not include the SFZ engine, effects, pedal noises or separate release samples.

Piano Trainer Studio trims the lead-in, fades the tails, low-pass filters and resamples to 24 kHz stereo, then matches the first 300 ms of each take to the RMS of its corresponding [Standard piano](../salamander/README) OGG and encodes MP3. Sharp names use `s`, for example `D#4v7.flac` becomes `Ds4v7.mp3`. Lower, middle and upper recordings last at most 12, 9 and 6 seconds respectively, with up to two seconds of fade included. Very long holds can fade earlier than in Standard.

## Rebuild the MP3 files

The application ships with the files. These steps are only for rebuilding them.

1. Check out the linked revision of SalamanderGrandPiano separately. The builder only reads its `Samples` subdirectory and the existing Standard OGG files in this project.
2. In an isolated Python environment use NumPy 2.3.5 and SoundFile 0.14.0 with libsndfile 1.2.2 and MP3 encoding support.
3. From the trainer root, run `python tools/build-salamander.py "path/to/SalamanderGrandPiano" --out "path/to/preview"`. Check the printed size, decoded memory and attack levels. Omit `--out` to rebuild the bundled MP3s. Encoder builds can differ across platforms.

The [builder](../../../tools/build-salamander.py) decodes and checks every output. See [listening and browser checks](../../../docs/DEVELOPMENT.md#enhanced-piano-checks).

## Lossless desktop piano

The eight-layer option uses the same [Salamander Grand Piano V3 by Alexander Holm](https://sfzinstruments.github.io/pianos/salamander/) and [CC BY 3.0 license](LICENSE). The [source folder](https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404/Samples) contains the recordings from kinwie's SFZ Instruments edition. The trainer requests takes 1, 3, 5, 7, 9, 11, 13 and 15 for each of the same 30 roots. GitHub serves the original FLAC files separately. The browser stores them unchanged. Playback adjusts the start and gain in memory, including a one-millisecond entrance ramp. It preserves the stereo channels, 48 kHz sample rate and natural tails.

To reproduce the [manifest](../salamander-lossless.json), use the same checkout and environment as above with Python 3.10 or later. Run `python tools/build-lossless-manifest.py "path/to/SalamanderGrandPiano" --out "path/to/preview.json"`. The [generator](../../../tools/build-lossless-manifest.py) checks the combined digest of the source set before writing. The browser uses the SHA-256 and size of each file to check downloads. Changing upstream versions requires rechecking the source, file list, level matching, cache name and attribution.
