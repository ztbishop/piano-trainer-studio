# MusicXML regression fixtures

`enharmonic-octaves.musicxml` is an original CC0 fixture. Open it through Scores → Open File on the existing Live Server; saving into the library is unnecessary.

Measure 1 contains B-sharp 4, C-flat 4, B-double-sharp 4 and C-double-flat 4. Compare the piano keys in Wait for Me with the equivalents below. The [transposer](../../docs/RENDERING_AND_TRANSPOSE.md#transposition-data-flow) keeps the written interval where possible, so a printed B-double-sharp 4 after +1 corresponds to C-sharp 5 on the keyboard.

| Transform from original | First four MIDI pitches | Piano key equivalents |
| --- | --- | --- |
| Original/reset | 72, 59, 73, 58 | C5, B3, C-sharp 5, A-sharp 3 |
| Semitones +1 | 73, 60, 74, 59 | C-sharp 5, C4, D5, B3 |
| Semitones -1 | 71, 58, 72, 57 | B4, A-sharp 3, C5, A3 |
| Target D-flat major | 73, 60, 74, 59 | D-flat 5, C4, D5, B3 |

The harmony root/bass start at B-sharp/C-flat. Expected text after +1 is C-sharp/C, after -1 is B/A-sharp, and in D-flat key mode is D-flat/C. Inspect OSMD notation/key signature, play the corresponding virtual keys, and verify transpose Reset restores the original spelling. Each Apply must start from the original rather than accumulate shifts.

Measure 2 adds ordinary B4/C4 and endpoint A0/C8 notes. A shifted endpoint may lie outside the player's configured range; this fixture does not introduce a clipping policy. Unit tests check pitch arithmetic independently of player-range filtering.

This fixture deliberately omits explicit accidental elements. The [browser spelling regression](../transpose-spelling-browser.cjs) covers explicit accidentals and original MXL input. Microtones, timewise documents, staff-specific or mid-score keys, instrument transposition, long tie chains and physical hardware need separate tests.

## Companion PDF excerpts

`wide-measure.musicxml` is an original CC0 piano study. Its MuseScore Studio 4.7.6 PDF export prints eight eighth notes across the first page, then two compact measures on page two. At 200% PDF zoom the opening measure needs horizontal beat following. The browser regression requires one opening box, including the time signature, without manual correction.

`pickup-labels.mxl` is a compressed variant of the CC0 repeat study with a one-beat pickup numbered 0. The last two measures share the printed label `7a`. One uses the MusicXML `number` attribute and the other uses `text` to override `number="8"`. The library PDF regression pairs it with the original study PDF.

`grand-staff-excerpts.pdf` rearranges the original CC0 MuseScore passages from `grand-staff-repeat.pdf`. Page one repeats the opening system below a line of instructions, with an annotation above the lower passage. Page two contains the closing system. The library PDF browser regression pairs it with `grand-staff-repeat.mid` to exercise cropped detection, numbering and reader spacing.
