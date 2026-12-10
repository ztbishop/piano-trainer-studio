# Piano PDF beat positions · December 9, 2026

## Four system openings

The image-only study has four piano systems. In Chrome at 1280 × 900, four manually marked boxes were clicked to seek from before the first note. Realtime playback then ran through the opening repeat. The table gives the left edge of the live strip and the visually identified center of the first note, expressed in pixels on a 1440-pixel-wide page. [Browser regression](../../tests/pdf-entrances-browser.cjs) · [Digital score](../../tests/fixtures/piano-entrances.musicxml) · [Printed study](../../tests/fixtures/piano-entrances.pdf)

| Written bar | Entrance | Strip | Printed center | Sounding events checked |
| --- | --- | ---: | ---: | --- |
| 1 | Both hands rest for an eighth, then enter together | 350.7 | 352.5 | 7 on each of two visits |
| 5 | Bass on the downbeat, treble after a quarter rest | 177.7 | 178.7 | 7 |
| 9 | Two-hand entrance with a treble chord | 177.7 | 178.7 | 8 |
| 13 | Fast treble above a held bass | 177.8 | 178.7 | 8 |

All four first strips were within two pixels. Later events were checked for their source offsets and one visible strip per attack. Exact alignment of every later note on this fixture was outside that check. The browser regression also exercises full-box fallback with a missing staff, insufficient evidence on a simultaneous staff or disagreement between the two staves.

## Bach photograph

Standalone Audiveris 5.11.0 processed the original 1936 × 2592 JPEG in one batch run. The command was `Audiveris -batch -transcribe -save -export -output out -- BachInvention5.jpg`. There were six piano systems and 17 written measures on the page. Piano Trainer opened Mutopia’s independent MIDI of BWV 776 for playback. All 269 distinct sounding columns in those measures matched an independent MIDI decode in time and pitch. The photograph was wrapped in a single-page PDF without cropping. [Photograph](https://github.com/Audiveris/audiveris/blob/master/data/examples/BachInvention5.jpg) · [Mutopia score and MIDI](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=55) · [Audiveris release](https://github.com/Audiveris/audiveris/releases/tag/5.11.0)

The reference was a visual reading of the printed notehead centers across both staves, at an 820-pixel page width. Disputed readings were inspected again on enlarged crops of the original. A strip counted as aligned when its left edge was within four pixels of the center, approximately half a staff space. These are horizontal position measurements from one reviewed photograph. [All 269 observations, pitches and browser positions](fixtures/bach-position-study.csv)

| Source of horizontal position | Within four pixels | Median error | Largest error |
| --- | ---: | ---: | ---: |
| Current Piano Trainer guide in Chrome, with all 17 boxes supplied | 3 / 269 | 12.87 px | 92.02 px |
| Native Audiveris OMR slot positions, measured against the photograph | 269 / 269 | 0.55 px | 3.01 px |
| Exported MXL note positions, used by a temporary Chrome playback overlay | 269 / 269 | 0.87 px | 3.27 px |

The built-in image detector found zero staff rows and zero measure boxes in this photograph at its working resolution. With the 17 boxes supplied, it distributed the digital events by time across each box. That explains the large error at a line opening where clefs and the key signature occupy space.

The native result uses each physical measure's left edge plus the slot's horizontal offset in the source image. For the MXL, the experiment grouped simultaneously printed notes by horizontal position, estimated the notehead center six MusicXML tenths to the right of its exported left edge, then divided by the exported measure width. This yields a horizontal fraction within a reviewed measure box. Both methods matched columns by written bar and left-to-right attack order after checking the counts.

The Chrome trial drew the boxes through Mark measures and captured both the ordinary strip and a temporary MXL-positioned strip during actual MIDI-driven Realtime playback. The first overlay used the inside of the highlighted button and got 268 of 269. Accounting for its two-pixel border put the last note in bar 8 within tolerance as well. The adjustment applied to every box. The app contains no Audiveris reader from this experiment.

## Review and correction effort

- **Box setup:** 17 boxes drawn once through the editor, using visually read barlines. A player who already mapped this edition would start with those boxes.
- **Recognition review:** All 17 bars checked. Audiveris's rhythms disagree with the digital score in bars 1 and 16. Matching by recognized time would miss or misplace 15 columns. Seven printed columns differ in recognized pitches across bars 4, 8, 9, 15 and 16. The final two exported measures both carry the label 16. Physical order resolves the duplicate.
- **Position correction:** Zero individual note positions moved, zero changes to the digital score, and zero edits in Audiveris. The 17 bars had matching attack-column counts. A preview flagging any pitch, rhythm or numbering disagreement would call for review of seven distinct bars (1, 4, 8, 9, 15, 16 and 17). This is a count of flagged bars under that rule. Review time and the number of clicks in a future importer were not measured.

## Smallest optional import

Keep Audiveris on the desktop. Trial one command in the companion PDF editor, **Import beat positions from Audiveris MXL**, for a player who already has the matching digital score and has reviewed the PDF boxes. Preview positions above the existing boxes. Use the digital score’s written measures and sounding events across both staves. Check column counts, pitch sets, rhythms and measure order before accepting matches. Let the player confirm a flagged bar visually or leave its existing guide in place. A count mismatch needs an explicit correspondence before positions can be used.

Save only approved horizontal fractions for that score/PDF pair, keyed to written measure and attack, so each repeat visit reuses them. Use the full marked rectangle for placement and seeking. Keep MIDI or MusicXML as the authority for playback, note expectations and grading. The MXL carried enough geometry for this page. A native OMR reader would mainly be worth revisiting if automatic box placement becomes a separate goal.

The Bach study covers one photograph, one edition pair and Audiveris 5.11.0. A [second trial on Schumann’s Träumerei](TRAUMEREI_PHOTO_STUDY.md) measured how much correction chords and ties required and replayed the reviewed positions through a repeat. Both trials used a test-only overlay. Sidecar persistence and hardware were outside their scope.
