# Enhanced, Studio and Concert piano recordings

[Salamander Grand Piano V3](https://sfzinstruments.github.io/pianos/salamander/) by Alexander Holm, Yamaha C5. The adaptations in this folder retain the [Creative Commons Attribution 3.0 Unported license](https://creativecommons.org/licenses/by/3.0/). The [license text](LICENSE) accompanies the recordings.

The [SFZ Instruments edition](https://github.com/sfzinstruments/SalamanderGrandPiano/tree/3382bf9496bba2486f5ab0de55a264d1dfc38404) was remapped by kinwie. The inputs are the original stereo FLAC files in `Samples` at commit `3382bf9496bba2486f5ab0de55a264d1dfc38404`. We used all 16 velocity layers for 30 pitches from A0 through C8 in minor thirds. We did not include the SFZ engine, effects, pedal noises or separate release samples.

Piano Trainer Studio aligns each strike with a four-millisecond lead-in and a one-millisecond entrance ramp. The first 300 ms are level matched to the RMS of the corresponding [Standard piano](../salamander/README) OGG. Each recording is encoded once as a 48 kHz stereo MP3 with its full decay. Sharp names use `s`, for example `D#4v7.flac` becomes `Ds4v7.mp3`.

The three pianos share 480 recordings. The app loads only the takes needed for the selected piano.

| Piano | Takes per pitch | Playback |
|---|---|---|
| Enhanced | 3, 7, 11 and 15 | 24 kHz with shorter decays |
| Studio | 1, 3, 5, 7, 9, 11, 13 and 15 | 48 kHz with full decays |
| Concert | All 16 | 48 kHz with full decays |

Enhanced limits bass, middle and high notes to 12, 9 and 6 seconds respectively, including a fade of up to two seconds. These adjustments happen in the playback buffer. The app requires no separate sample installation.

## Rebuild the MP3 files

The application ships with the files. These steps are only for rebuilding them.

1. Check out the linked revision of SalamanderGrandPiano separately. The builder only reads its `Samples` subdirectory and the existing Standard OGG files in this project.
2. In an isolated Python environment use NumPy 2.3.5 and SoundFile 0.14.0 with libsndfile 1.2.2 and MP3 encoding support.
3. From the trainer root, run `python tools/build-salamander.py "path/to/SalamanderGrandPiano" --out "path/to/preview"`. Check the printed size, decoded memory and attack levels. Omit `--out` to rebuild the bundled MP3s. Encoder builds can differ across platforms.

The [builder](../../../tools/build-salamander.py) checks the combined digest of the original recordings against the pinned source set before writing. It then decodes and checks every output. See [listening and browser checks](../../../docs/DEVELOPMENT.md#piano-quality-checks).
