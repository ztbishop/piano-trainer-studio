# Audiveris beat positions on a photographed Träumerei

On this page, a score-assisted preview placed **151 of 162 sounding positions** within four pixels of a printed notehead at an 820-pixel page width. It left eleven positions open. Nine could be selected from positions already in the export. Two had to be placed directly on the photograph. These corrections covered five bars. After review, all 215 visits to sounding positions aligned in Chrome, including both passes through the repeat.

## Page and digital score

Printed page 10 of the 1907 *Scenes from Childhood* contains all of Schumann's *Träumerei* on five grand staffs, followed by the first line of *By the Fireside*. The University of Toronto digitization records a Canon EOS 5D Mark II. The input was archive leaf 14, a 2925 × 3912 image converted losslessly from JPEG 2000 to PNG. The same uncropped image was wrapped as a one-page PDF for Piano Trainer. [Photographed page](https://archive.org/details/scenesfromchildh00schu/page/10/mode/1up) · [Camera and source-file metadata](https://archive.org/metadata/scenesfromchildh00schu)

Standalone Audiveris 5.11.0 ran once with `-batch -transcribe -save -export`. It separated the two pieces. The trial used the untouched first export, `dream.mvt1.mxl`. Piano Trainer opened a separate digital score, DCML's `MS3/n07.mscx` exported to MusicXML with MuseScore Studio 4.7.6. The trainer supplied the sounding events, expected pitches and repeat order. [DCML score and attribution](https://dcmlab.github.io/schumann_kinderszenen/) · [Audiveris release](https://github.com/Audiveris/audiveris/releases/tag/5.11.0)

The independent corpus is by Johannes Hentschel, Yannis Rammos, Markus Neuwirth, Fabian C. Moss and Martin Rohrmeier (2024). The study uses the score as a playback reference. [Corpus publication](https://doi.org/10.18061/emr.v18i1.8903)

## What the player would have to correct

| Printed measure | Select an existing column | Place a missing column |
| --- | ---: | ---: |
| 2 | 1 | 2 |
| 10 | 1 | 0 |
| 14 | 3 | 0 |
| 16 | 1 | 0 |
| 22 | 3 | 0 |
| **Total** | **9** | **2** |

![Five sounding columns in measure 2. The first two matched automatically, the middle one was selected from the export, and the last two were placed on the photograph.](fixtures/traumerei-measure-2.jpg)

All 25 measure boxes, including pickup 0, could also be reconstructed from the MXL on this full-frame photograph. Their left and right edges were within 2.93 pixels of the independently marked barlines at a 1024-pixel page width. The five reconstructed staff pairs lined up with the photograph. The trial applied all 25 through the existing editor; none needed repositioning. The current selected-area PDF detector returned zero boxes for the five systems.

An exact count, pitch and rhythm comparison would flag 20 of the 25 bars for inspection. Only five required a change to a strip position with the score-assisted method. The experiment exercised the eleven corrections as browser pointer actions using visually reviewed coordinates. It measured the work in positions and bars. Human review time, navigation clicks and confirmations in a finished importer remain unmeasured.

## How the positions were checked

The reference was read from enlarged images of both staves before comparing Audiveris positions. Each new digital attack got one horizontal target, including simultaneous notes and chords. A continuation tied from a preceding note has no new target unless another note sounds at that time. Accuracy uses the same four-pixel tolerance at an 820-pixel page width as the [Bach study](PDF_BEAT_POSITION_STUDY.md). The [per-attack CSV](fixtures/traumerei-position-study.csv) stores coordinates at the 1024-pixel reference width and counts each written position once.

| Placement method in Chrome, using MXL-derived measure boxes | Written positions within tolerance | Visits within tolerance |
| --- | ---: | ---: |
| Built-in time-proportional guide | 36 / 162 | 47 / 215 |
| Bach method, left-to-right when raw counts agree | 78 / 162 | 110 / 215 |
| Left-to-right after omitting recognized grace notes and tie stops, when counts agree | 83 / 162 | 115 / 215 |
| Also use the digital score to resolve bars with unequal counts | 151 / 162 | 201 / 215 |
| After eleven reviewed corrections | **162 / 162** | **215 / 215** |

The preliminary methods leave unassigned positions blank. In the score-assisted run, all 151 suggestions were within tolerance and eleven positions were blank. A separate run using 25 manually drawn boxes put the built-in guide within tolerance on 37 of 162 positions. The ordinary guide estimates elapsed time across the box, so a low note-center count measures visual alignment only.

The experiment estimated the center of a head six MusicXML tenths beyond its left edge and grouped candidates within the photo tolerance. It normalized horizontal positions to the full bar rectangle, including the highlighted border. For the automatic boxes it used the export's page content width, system margins, cumulative measure widths, staff distances and system distances. A different crop, changed aspect ratio or different edition would require a fresh alignment check.

When the recognized attack-column count equaled the digital count, the preview paired the columns in written order. In other bars it selected a column only if it had a uniquely best overlap with the digital pitches at the same digital onset. Ambiguous or out-of-order assignments stayed blank. This rule used the export and the digital score; the photograph reference was used to judge its suggestions and supply the eleven corrections. Audiveris supplied 21 extra candidate columns after filtering tie stops and supplied no usable candidate for the final two attacks in measure 2. Blindly advancing once per column would lose alignment.

During Realtime playback the experimental overlay measured the live strip and suppressed eight visits containing only tied continuations. Printed measures 1 through 8 were visited twice, the pickup once. On the second pass every reviewed strip returned to its first-pass horizontal position. The median reviewed offset was 0.53 pixels and the largest was 2.27 pixels at the 820-pixel reference width.

This was a local playback experiment using a temporary overlay. Piano Trainer's shipping PDF reader, score import and grading were unchanged. These two photographed pages support a reviewable optional position import. They establish neither a general hands-free accuracy rate nor reliability on cropped phone photos.
