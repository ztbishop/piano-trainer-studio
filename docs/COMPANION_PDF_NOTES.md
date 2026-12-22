# Companion PDF development notes

For the player walkthrough, see [Practice with a companion PDF](COMPANION_PDF.md). For module responsibilities and current checks, see [Architecture](ARCHITECTURE.md) and [PDF placement and menu checks](DEVELOPMENT.md#pdf-placement-and-menu-checks).

## Implementation and credits

The reading menu and the separate marking toolbar follow Guitar Trainer Studio’s companion PDF update. [Guitar Trainer commit b18beaf](https://github.com/ztbishop/guitar-trainer-studio/commit/b18beaf)

The view menu, split divider and independent PDF zoom follow Guitar Trainer Studio. Piano Trainer uses OSMD’s rendered note positions and its existing piano input and grading path. [Guitar Trainer commit d4de906](https://github.com/ztbishop/guitar-trainer-studio/commit/d4de906)

PDF follow spacing and cropped excerpt scans were adapted under the same project license. [Spacing](https://github.com/ztbishop/guitar-trainer-studio/commit/c00db95) · [Single area](https://github.com/ztbishop/guitar-trainer-studio/commit/74b7121) · [Multiple areas](https://github.com/ztbishop/guitar-trainer-studio/commit/fde5af7)

The page reader, editable box and divider tools, raster detector and editor layout come from Guitar Trainer Studio at commit `1e68d3e` under the project AGPL. Piano Trainer adapts them to OSMD visit positions and the existing looper. The detector recognizes the opening repeat dots on a paired piano staff. The local Mozilla PDF.js 6.5.438 distribution supplies the renderer, worker, maps, fonts and codecs with their accompanying licenses. [Guitar Trainer source](https://github.com/ztbishop/guitar-trainer-studio/tree/1e68d3e) · [Project license](../LICENSE) · [PDF.js provenance](../assets/vendor/pdfjs/SOURCE.md) · [PDF.js license](../assets/vendor/pdfjs/LICENSE)

The original CC0 two-page study and its MuseScore Studio 4.7.6 PDF and MIDI exports are checked in with the regression fixtures. [MusicXML](../tests/fixtures/grand-staff-repeat.musicxml) · [PDF](../tests/fixtures/grand-staff-repeat.pdf) · [MIDI](../tests/fixtures/grand-staff-repeat.mid)

The whole-score scan and numbering checks were ported from Guitar Trainer Studio under the same license. Piano Trainer uses OSMD's written measures for numbering and stages page corrections until the review is saved. [Guitar Trainer commit 85803aa](https://github.com/ztbishop/guitar-trainer-studio/commit/85803aa)

Library attachment storage, reference cleanup and portable backups were adapted from Guitar Trainer Studio under the project AGPL. [Guitar Trainer commit 3a7752b](https://github.com/ztbishop/guitar-trainer-studio/commit/3a7752b)

## Measure numbering and detection

The marker uses the digital score’s measure labels. If the score labels a pickup **0** and the first full bar **1**, mark them in that order. Scan previews, the reader and **First printed measure** show the same labels, including letters such as **7a**. For MIDI and Guitar Pro imports, the labels come from the converted score. When a label is missing, the marker shows **0** for a recognized opening pickup and otherwise uses the bar’s one-based position.

Labels can repeat. The measure choices stay in score order, and a mapped range advances one bar at a time. For a multipart score, labels come from the first part whose measure count matches the loaded score. Saved boxes and repeat assignments still refer to the same bar positions, so existing library scores need no edits. Visit numbers count playback order, and the Loop menu uses digital score positions starting at 1.

For a Guitar Pro 6 (`.gpx`) score with a marked pickup, Piano Trainer reads its written length on import. A sixteenth-note pickup at 60 BPM lasts a quarter of a second. Mark it as **0** and the first full bar as **1**. If you saved the score before this correction, open the original GPX again to get the corrected timing. Saving the corrected import creates a separate arrangement. The earlier library entry keeps its PDF and markings.

For a soloist above a piano or another group of three or more five-line staves, the scanner looks for a common opening line and aligned barlines. A single measure box can span all the instruments, even when you practice just one. Printed instrument names are optional. If the opening line is missing or unclear, check the preview for stacked boxes. You can use **Select multiple areas** to scan just the piano rows.

On a grand staff the scanner checks whether a barline joins the staves or appears as a separate straight line on each. This helps it ignore aligned note stems and time signatures. An opening repeat and a key change printed after the final double bar can stay inside the surrounding measure. Check the first number on each line, especially on faint or closely cropped pages. If numbering runs past the score, the warning identifies the page where the numbers run out. The extra box may be on an earlier page.

Automatic corrections use the digital score’s print breaks and measure widths. They apply only to whole-score scans and skip pages with hand edits or older protected markings. Different editions can disagree. Check each proposed change against the printed page. The usual numbering checks and partial maps still work without layout data. No Audiveris setup is needed.

## Page layout and saved positions

In **Auto-fit**, the panes resize first. The previous notation stays visible while the app fits the music to the new width. Several quick divider keystrokes share one redraw once you stop pressing the keys. The redraw can still interrupt playback on a long score. For those scores, set the width before playing or use **Single line**, which keeps its existing notation when you resize the panes.

**Display → Zoom** sets notation size. The **PDF zoom** slider below the printed page runs from 50% to 200% in five-point steps. Its percentage previews as you drag. Release to redraw the pages. PDF-only and split views use the same setting. On the first run after updating, PDF zoom starts at the nearest step to your saved score zoom. The browser then remembers the two settings independently.

In **Scores → PDF → Space above staff**, choose **Compact** (6% of the rendered page width), **Standard** (15%, the default), or **Extra** (24%). Extra leaves more room for high notes, fingerings and instructions above the staff. The reader limits that space at the page top and in short viewports so the whole highlighted measure fits whenever possible. The browser remembers the choice for this PDF, including when another arrangement uses the same file.

Automatic beat strips use the corrected boxes when you return to practice. Saved note positions keep their original score measure and page coordinates. Affected saved positions are marked for review. Custom repeat assignments keep their existing score-to-print links.

## Audiveris review and recovery

When a matching score is open, the review uses its pitches and timing to check the Audiveris transcription. It can recover skipped measure numbers when the score layout and PDF boxes agree. An export warning means the recognized music differs from the score, even when the cursor is in the right place. Repeated visits reuse the printed position. If the editions take different routes, check **Correct repeats and endings…**.

If an octave marking has no end, the trainer can ignore it in the practice copy and flag the affected measures. Check the pitches there. If the scan layout fails, the trainer can use boxes detected on the original page when measure numbers, widths and page breaks agree. Skipped numbers can indicate missing music. The trainer keeps those gaps and asks you to mark boxes manually if the alignment is uncertain.

When you create a practice score or choose **Use existing scan**, the trainer looks for printed noteheads to fill gaps in the review. It keeps existing positions and leaves uncertain matches open for you to check. Review the draft before saving. A filled gap does not correct the pitch or rhythm in the transcription.

Suggestions are saved with their measure for later review. For highlights saved before suggestions were introduced, import the matching MXL again to add candidates. Your saved positions take priority for the same written measure and note start. If a new automatic mark would overlap or cross one of them, the editor leaves a gap for you to review.

On a notation-plus-TAB page, the highlight importer can read the upper notation when Audiveris identifies the lower staff as TAB or exports it separately with only rests. For new boxes, the reader checks for a five-line staff above a six-line staff on the attached PDF. It proposes a box around the upper notation. If the rows cannot be aligned, use **Find boxes in score** or draw your boxes, then import the MXL again. Existing boxes keep the bounds you chose. Exports with two separately sounding parts and no clear TAB designation need a notation-only export or ordinary measure marking.

## Feedback during practice

With **Measure box** and **Beat markers & feedback** enabled, the PDF shows a short translucent blue marker above the current note or chord. Its center follows the same saved or matched position as the vertical cursor, even when that cursor is off. The marker is 14 pixels high and about one printed notehead wide. It narrows in tight passages. A dashed outline means the trainer estimated the position from the beat’s timing. Estimates never create saved positions. Only rests can show an estimated vertical line.

When only tied notes continue, the blue marker follows the verified continuation or holds the previous position. There is no new note to play and no separate red or green result for the tie. A new attack in either hand at the same time still counts. **Practice → Visual feedback → Correct and incorrect notes on the staff** adds live green for held correct notes and live red for held wrong notes, with red taking priority. Completed graded events leave green for a clean event or red for a wrong or missed note.

In PDF and Side by side, completed markers stay above the current and previous measure in playback order. Pause or finish to see only the red markers from the attempt. A mistake on an earlier repeat pass still appears if you later play the same beat cleanly. Multiple mistakes at the same printed interval share one marker. A wrong key you already played appears if you pause mid-chord. Pausing does not grade the notes you still had to play.

Resume to return to the two-measure window. A loop restart clears the loop range for the next attempt. Reset or turning staff feedback off clears the feedback history.

## Beat guide trial and Guitar Trainer handoff

For a single part or a [three-staff duet](COMPANION_PDF.md#duets-and-tablature) with MusicXML or MXL print positions, the horizontal guide checks the rhythm and note spacing against the PDF. When they agree, it centers the strip on each new note or chord, including unevenly spaced passages. Image-only scores can use the same centered strips when the reader recognizes printed noteheads.

The [Audiveris handoff for Guitar Trainer](AUDIVERIS_GUITAR_HANDOFF.md) covers PDF-to-score conversion, optional printed-note highlights, the review editor, implementation commits and the existing guitar workflows to check before porting.

At a system opening, the guide can start over the first sounding note in either hand. If both hands begin with a rest, a neutral guide shows where to wait. A simultaneous chord gets one strip. Click anywhere in the measure box, including the clefs or leading rest, to go to that measure.

On a music-font PDF, the reader looks for a clef, a standalone notehead and later notes. A grouped run can confirm the later notes, as in Arirang measure 11. On an image-only page, it checks for filled noteheads on a pair of five-line staves and uses the digital score to determine which staff plays first. Indistinct photographs, ambiguous entrances and unsupported symbols use a compact dashed marker at the estimated onset.

The digital score sets the timing. The reader checks written pitches and clefs on five-line staves and skips six-line tablature. Saved positions take priority. For uncertain matches and conflicting repeat visits, the horizontal guide estimates where each attack starts. When the reader finds an opening notehead, it distributes the remaining time between that notehead and the right barline. This works locally without Audiveris or additional setup. See the [four opening examples and photographed Bach comparison](diagnostics/PDF_BEAT_POSITION_STUDY.md).

For an alphaTab trial after piano acceptance, use Guitar Trainer’s playback visit to resolve the printed box, then express the beat’s start, end and measure duration in the same tick coordinate system. Reuse Guitar Trainer’s live wrong-input state and finalize each segment from its grading outcome. Keep completed marks for review and clear the relevant marks on loop restart. Check pause, seek, repeats, wrong-key release and a correction in Wait mode.
