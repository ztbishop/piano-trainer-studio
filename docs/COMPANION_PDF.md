# Practice with a companion PDF

For best results, start with clean MusicXML or MXL and attach the matching PDF. **Generating a practice score from a PDF alone is highly experimental.** The desktop launcher offers **Create practice score (experimental)** with Audiveris installed. Choose **View → Notation** to see what the trainer will grade. Keep the PDF in **Side by side** for comparison if the notes, rhythms or repeats differ. [Start from a PDF](../README.md#if-you-only-have-a-piano-pdf)

Open the digital score in **Scores**, then choose **PDF → Attach PDF or images…** and select the local printed edition. MusicXML, MXL and scores opened through the existing MIDI or Guitar Pro importer all supply the trainer's notes and timing. The PDF supplies the page you read. The virtual keyboard, hand assignments, grading and three practice modes still use the digital score.

To return to the digital score, choose **Scores → PDF → Detach PDF or images**. For a saved attachment, confirm to remove the link from that library entry. Other scores keep their copies. Reattaching the same pages restores markings remembered in this browser.

Attaching a PDF manually to a new score/PDF pair opens **Mark measures** with a blank map. Drag a box around the first measure, covering both piano staves even when one hand rests. The measure selector advances after each box. Or choose **Find boxes in score** to review suggested boxes. Choose **Done marking** when you are ready to practice. Reattaching the same pair with saved boxes opens directly in reading view, even if you marked only part of the score.

The marker uses the digital score’s measure labels. If the score labels a pickup **0** and the first full bar **1**, mark them in that order. Scan previews, the reader and **First printed measure** show the same labels, including letters such as **7a**. For MIDI and Guitar Pro imports, the labels come from the converted score. When a label is missing, the marker shows **0** for a recognized opening pickup and otherwise uses the bar’s one-based position.

Labels can repeat. The measure choices stay in score order, and a mapped range advances one bar at a time. For a multipart score, labels come from the first part whose measure count matches the loaded score. Saved boxes and repeat assignments still refer to the same bar positions, so existing library scores need no edits. Visit numbers count playback order, and the Loop menu uses digital score positions starting at 1.

For a Guitar Pro 6 (`.gpx`) score with a marked pickup, Piano Trainer reads its written length on import. A sixteenth-note pickup at 60 BPM lasts a quarter of a second. Mark it as **0** and the first full bar as **1**. If you saved the score before this correction, open the original GPX again to get the corrected timing. Saving the corrected import creates a separate arrangement. The earlier library entry keeps its PDF and markings.

The browser remembers boxes and repeat assignments even for files opened directly from disk. To start over, choose **Scores → PDF → Reset all PDF markings…** and confirm the score and PDF names. This removes boxes, saved note positions and custom repeat assignments. The attached PDF returns to page one in reading mode. The menu stays open with **Mark measures** at the top. Choose it when you want to draw or scan again. Reopening the cleared pair keeps it in reading mode. If you opened a library entry with its saved PDF, the reset also saves to that entry. Other arrangements using the same PDF keep their markings.

With a companion PDF attached, open **View** beside **Scores** and choose **Notation**, **PDF**, or **Side by side**. In the split view, notation starts on the left and the PDF on the right with equal space. Both use the same play position, loop and grades. The piano keyboard stays below the music. You can switch views in the middle of a chord.

Drag the divider and release it where you want the panes to resize. With the divider focused, Left and Right adjust the notation share by five percentage points. Home and End select 20% and 80%.

In **Auto-fit**, the panes resize first. The previous notation stays visible while the app fits the music to the new width. Several quick divider keystrokes share one redraw once you stop pressing the keys. The redraw can still interrupt playback on a long score. For those scores, set the width before playing or use **Single line**, which keeps its existing notation when you resize the panes.

In **Side by side**, click a digital measure to reveal its printed location, or click its marked region in the PDF to reveal the digital measure. A saved note-position region works when there is no measure box. Clicking works after manually scrolling away from the active measure and with playback Auto-scroll off. When a box and separate saved note positions disagree, clicking the digital measure reveals its box. Check the numbering and review the saved note positions after a correction.

**Display → Zoom** sets notation size. The **PDF zoom** slider below the printed page runs from 50% to 200% in five-point steps. Its percentage previews as you drag. Release to redraw the pages. PDF-only and split views use the same setting. On the first run after updating, PDF zoom starts at the nearest step to your saved score zoom. The browser then remembers the two settings independently.

With **Auto Scroll** on, notation follows the piano cursor and the PDF follows its mapped measure. A printed measure that fits stays steady across its beats. For a wider measure, the PDF pans when the next beat would leave the pane. Turn **Auto Scroll** off to scroll each pane yourself in either direction.

Click a box in reading view to pause and seek. Scroll to change pages. **Scores → PDF → Mark measures** opens on the page in view, with a **Page** selector for scans and corrections. When several score visits use the same box, the reader chooses the nearest visit allowed by the loop. **Score visit** in the same menu lets you choose another eligible pass.

### Photos and scans

1. Open the matching digital score. Under **Scores → PDF**, choose **Attach PDF or images…** and select one or more PNG, JPEG or WebP pages. You can also paste a screenshot or drop images onto the score. If you open images first, choose a matching score after review or use the desktop recognition option.
2. For a tilted or faint PDF, choose **Clean up scanned PDF…**. This command is under **Scores → PDF**. Open a clean digital PDF normally to keep its embedded music and text.
3. Compare **Original** and **PDF preview**. Drag the four corners onto the paper edges or use the arrow keys. Adjust rotation and **Boost contrast** as needed. **Reset to original** turns off corrections for that page. **Auto cleanup** tries them again. Drag pages into order or use **Up** and **Down**. Pages you skip get automatic cleanup.
4. Choose **Use PDF**. Canceling leaves the attachment alone. If nothing changed, the original PDF and its markings stay in use. Changes create an image-only copy. Confirm replacement, then mark measures, note positions and repeats on the new pages. Choose **Save a copy** to keep both editions in your library.

Processing stays in the browser. Automatic leveling looks for staff lines within 12° of horizontal. A dark background around all four edges helps the crop detector. Contrast correction converts to grayscale. Curved pages, glare and missing strokes may require a clearer photo. New copies have a 3,200-pixel limit on the long edge and a 100 MB file limit. Use smaller batches for long books.

### Space above the staff

In **Scores → PDF → Space above staff**, choose **Compact** (6% of the rendered page width), **Standard** (15%, the default), or **Extra** (24%). Extra leaves more room for high notes, fingerings and instructions above the staff. The reader limits that space at the page top and in short viewports so the whole highlighted measure fits whenever possible. The browser remembers the choice for this PDF, including when another arrangement uses the same file.

Playback and **Reset** use the selected spacing when **Auto Scroll** is on. Turn it off to keep reading where you scrolled while the highlight follows the digital score.

### Place notes without Audiveris

Under **Scores → PDF**, choose **Mark measures → Find boxes in score**, review the boxes and click **Use score boxes**. You can also draw the boxes yourself. **Practice markers** then offers three display choices. **Measure box** highlights the active measure. With this on, **Beat markers & feedback** shows the current note and results above the staff. **Precise note cursor** adds a vertical line at matched notes and works independently. These guides use automatic matches as you play, even before you save any positions.

For a duet with a single staff and a piano grand staff, use one box around all three staves for each measure. The matching MusicXML or MXL and PDF need the same printed order and spacing. Instrument names on the page are optional. Select either part or both in **Practice**. You can switch parts without rescanning. An accompaniment note can help locate a shared beat. An accompaniment-only attack adds no practice marker, and a tie advances the cursor without asking you to play again.

For guitar music with notation above tablature, include both staves in each measure box. When the MusicXML writes the same part twice, the guide follows the upper notes. Readable fret numbers can fill gaps if the entire measure agrees in standard or Drop D tuning. This works automatically and in **Find notes automatically**. Leave both copies active to keep notes that are playable on just one staff. [Grading rules](PRACTICE_ENGINE.md#matching-and-scoring)

To create or correct markers, open **Scores → PDF → Add note positions…**. After you save any positions, this becomes **Edit note positions…**. Choose **Review saved positions** to change only the positions you already saved.

- **Find notes automatically** works with any supported digital score, including imported MIDI and Guitar Pro. The trainer compares the written notes and rhythms with visible noteheads in your marked measures. A matching MusicXML or MXL with printed spacing can give it more clues. Check the results, especially any marked **estimated**. If it cannot match a note, the editor leaves a gap for you. A scan can return no matches.
- **Place manually…** skips the search. Select a measure and attack, then click the printed note or chord in the preview. **Next missing** finds a gap. The small reference staff shows the expected notes and may look different from your PDF.
- **Save positions** accepts a partial draft. The vertical cursor skips saved gaps, while other marked measures still use automatic matches. **Cancel** leaves your previous save alone. **Find notes automatically** can fill gaps around saved marks, including those from Audiveris. To move a saved mark, select it and click the correct position.

Neither option runs Audiveris. Without any boxes or saved positions, mark measures first or expand **Audiveris options** to propose boxes and positions together.

### Optional Audiveris highlights

When a matching score is open, the review uses its pitches and timing to check the Audiveris transcription. It can recover skipped measure numbers when the score layout and PDF boxes agree. An export warning means the recognized music differs from the score, even when the cursor is in the right place. Repeated visits reuse the printed position. If the editions take different routes, check **Map repeats and endings**.

If the PDF includes extra accompaniment or omits a staff, check the printed boxes against the measures you are practicing. Under **Scores → PDF → Practice markers**, leave **Measure box** checked and turn off **Beat markers & feedback** and **Precise note cursor** for just the active measure. Turning off beat feedback hides live, completed and paused results above the music. The cursor has its own switch. Grading, saved positions and the digital measure highlight setting stay unchanged.

Turning a guide off keeps its saved data. Under **Scores → PDF**, choose **Clear measure boxes…** to remove the rectangles and their automatic beat markers. Saved positions can still display without boxes. **Clear note positions…** removes saved note positions and turns off the precise cursor. Automatic beats can still appear above marked measures. Check **Precise note cursor** again to follow automatic matches. Both commands ask for confirmation, keep repeat assignments and leave the menu open.

**Save to Library** stores both sets of markers, including hidden markers and their display choices, with the score and PDF. Library backups carry them to another browser. Changes to an open library entry are also saved there.

During practice, a narrow translucent vertical band crosses the staff at each matched note or chord. When only tied notes continue, the cursor follows the continuation if the printed notehead can be confirmed. Otherwise it stays at the last visible position during the tie. A new attack in either hand takes priority. The cursor stays on a held piano chord when the other hand rests or a violin set to Ignore plays several notes. During silence, the cursor follows the printed rest when possible. A dashed line estimates its location if the symbol is uncertain. In a fully silent measure, the line travels across the bar in time with playback. Wait for Me continues to skip rests. Rests, ties and holds need no extra marks or keystrokes. If the automatic positions look right, you can skip **Add note positions**. Save positions when you want to keep your corrections.

**Create practice score (experimental)** lets you check the scan warnings and save the original Audiveris export before opening. This command is under **Scores → PDF**. Follow the digital score for Wait for Me and grading. Choose **View → Side by side** to compare it with the PDF. Opening the result attaches the original PDF and starts a highlight review from the same scan. **Save positions** accepts the measure boxes and positions together. **Cancel** discards the draft. Choose **Use existing scan** under **Add note positions…** or **Edit note positions…** to review it again, including after library reopen. During playback the PDF shows a measure box and a vertical strip at the current note or chord. Notes sounding together share the strip.

If an octave marking has no end, the trainer can ignore it in the practice copy and flag the affected measures. Check the pitches there. If the scan layout fails, the trainer can use boxes detected on the original page when measure numbers, widths and page breaks agree. Skipped numbers can indicate missing music. The trainer keeps those gaps and asks you to mark boxes manually if the alignment is uncertain.

When you create a practice score or choose **Use existing scan**, the trainer looks for printed noteheads to fill gaps in the review. It keeps existing positions and leaves uncertain matches open for you to check. Review the draft before saving. A filled gap does not correct the pitch or rhythm in the transcription.

If the review says playback skips a measure, the digital score’s repeat order never visits that written bar. You can still save its position. Compare the recognized endings with the print and correct the digital score if playback jumps to the wrong place.

1. Open **Scores → PDF → Add note positions…** (or **Edit note positions…** if saved). Expand **Audiveris options**. Choose **Import Audiveris MXL…** for an existing export, or use **Analyze PDF with Audiveris** in the desktop launcher to create the export locally. Select a movement if prompted. A full-score export starts at the first written measure. For a shorter passage, select its starting page and printed measure before importing. [Desktop setup](../README.md#optional-desktop-pdf-analysis)
2. Check the measure shown in the preview. Existing boxes take priority. For an uncropped matching page, the import can also propose boxes from the export. If the preview shows the wrong part of the page, cancel and mark the boxes first.
3. Use **← Previous** and **Next →** to step through measures, or pick a measure from the list to jump there. The left and right arrow keys also step through measures when you are outside a dropdown or input. Choose **Next missing** to go straight to an unplaced note or chord.
4. Look at **Digital score** to see which pitches start together. The small grand staff places middle C halfway between treble and bass. Find the same note or chord in the PDF and click its horizontal position once. To work through several gaps, check **Auto-advance after filling a gap**. Filling a gap by clicking the PDF or choosing **Use suggestion** selects the next missing position, even in another measure. A confirmation above **Save positions** shows which attack changed and how many gaps remain. The final placement stays selected. Moving an existing mark or using the slider also keeps the selection.
5. **Suggest a position** previews a dashed line when a printed note matches an expected pitch or falls near the expected position between neighboring marks. Check **Show suggestions automatically** to see the first candidate as soon as you reach a gap. It starts off by default and works independently of **Auto-advance after filling a gap**. If several positions qualify, **Next suggestion** cycles through them. Click the PDF to place the mark yourself, or choose **Use suggestion** to accept the dashed line. With both checkboxes on, the next gap immediately shows its first suggestion if one is available. You can also use the slider, or leave the spot open. Saving with only a dashed preview leaves that spot missing. To move an existing spot, select its attack first. The selected line is orange. Measures marked **check** have a pitch, rhythm or column-count disagreement worth inspecting.
6. Place attacks in left-to-right order. A chord takes one position. If a new mark lands on or crosses another attack, the editor keeps your previous position and tells you which attack is in the way beside **Save positions**. You can move that other mark, use **Clear spot**, or leave a gap.
7. Choose **Save positions** at any time. The missing count covers the whole review, with a separate count for the selected measure. If the library write fails, the review stays open so you can retry. **Cancel** discards the draft and keeps your last save.

During practice the vertical cursor skips unplaced notes and appears again at the next saved position. For a horizontal guide through those gaps, enable **Measure box** and **Beat markers & feedback** and make sure the measure has a box. The original digital score supplies the notes, timing, repeats and grading.

Repeat visits reuse the same positions. Save the score and PDF to the library to reopen them together. To touch up an accepted scan, open the saved song and choose **Scores → PDF → Edit note positions… → Review saved positions**. This opens the saved positions, even with Audiveris offline or the markers hidden. **Next missing** visits a gap. **Suggest a position** appears when a saved candidate fits. For an inaccurate position that was already filled, select its measure and attack, then click the correct printed note. **Save positions** keeps the edits and **Cancel** discards the draft.

Suggestions are saved with their measure for later review. For highlights saved before suggestions were introduced, import the matching MXL again to add candidates. Your saved positions take priority for the same written measure and note start. If a new automatic mark would overlap or cross one of them, the editor leaves a gap for you to review.

On a notation-plus-TAB page, the highlight importer can read the upper notation when Audiveris identifies the lower staff as TAB or exports it separately with only rests. For new boxes, the reader checks for a five-line staff above a six-line staff on the attached PDF. It proposes a box around the upper notation. If the rows cannot be aligned, use **Find boxes** or draw your boxes, then import the MXL again. Existing boxes keep the bounds you chose. Exports with two separately sounding parts and no clear TAB designation need a notation-only export or ordinary measure marking.

The two marking tools can work in sequence. Use **Find boxes** when you want whole-measure highlights, when you want to mark just an excerpt, or when the imported boxes need help. Add Audiveris highlights when you want more precise positions inside those measures. If you like the boxes Audiveris proposes, you can save them in the review and skip **Find boxes**.

## Repeats and endings

While paused at the beginning of a loop, moving **Beginning Measure** earlier also moves the cursor and PDF highlight to the new start. With **Auto Scroll** on, **Reset** brings the mapped start back into view, even after browsing to another page. If you click a box with no assigned visit, the reader opens **Map repeats and endings**. Check the proposed visit and choose **Map range** to save the link. If a loop excludes an already mapped box, the message shows the active range.

A **visit** is one measure in playback order. For a score with repeat signs, OSMD supplies the order and each pass initially points to the same printed measure. A MIDI export can instead contain separate digital measures for each pass. The reader starts with matching measure numbers. Check the mapping when the arrangement differs from the print.

For the included study, the PDF shows four measures and the MIDI plays six. The intended printed sequence is **1, 2, 1, 2, 3, 4**.

1. Open **Scores → PDF → Map repeats and endings**. Set **From visit** to 3, **Through visit** to 4 and **First printed measure** to 1. Click **Map range**. Both visits now point to the printed repeat.
2. Map visits 5–6 to printed measures starting at 3. To correct an individual ending, choose the same first and last visit and enter its printed measure.
3. Choose **Leave unmapped** for a digital introduction, interlude or other passage absent from the PDF. The trainer continues through it with the PDF highlight cleared. The visit selectors show the current assignments.
4. Use **Loop** with digital score measure numbers. In the MIDI study, set beginning 3 and ending 4 to practice the second pass. Both printed boxes highlight again and boxes outside the loop are shaded. In Wait mode, the highlight holds until all required notes have been played. **Auto-scroll** controls whether the PDF follows a highlighted box onto another page.

## Correct the printed boxes

In **Mark measures**, leave **Height** on **Measure** to resize one box, or choose **Whole row** to align an entire row. Drag the blue **↕** handle on the top or bottom edge. For example, pull the bottom down to include TAB. The opposite edge, barlines and measure numbers stay in place. For fine adjustments, focus the handle and press **↑** or **↓**. Saved boxes update on release. During a preview, use **Draw or redraw** to adjust the draft before accepting it.

In **Mark measures**, choose **Repair a row**, then select a saved row on the current page. Choose **Split at click** and click each missing divider inside its box. To remove a divider, choose **Join with next** and click the box to its left. Check **First measure** and the preview before **Save row repair**. Later consecutive boxes shift across page breaks. A gap can absorb the change and keep later numbers in place. **Cancel** discards the draft.

Automatic beat strips use the corrected boxes when you return to practice. Saved note positions keep their original score measure and page coordinates. Affected saved positions are marked for review. Custom repeat assignments keep their existing score-to-print links.

Choose **Mark measures → Find boxes in score** from any page. The scan starts at page one and previews numbered boxes across the entire PDF. Scroll freely or use **Page** to jump. When the boxes look right, choose **Use score boxes** once to save the whole score.

For a soloist above a piano or another group of three or more five-line staves, the scanner looks for a common opening line and aligned barlines. A single measure box can span all the instruments, even when you practice just one. Printed instrument names are optional. If the opening line is missing or unclear, check the preview for stacked boxes. You can use **Select multiple areas** to scan just the piano rows.

On a grand staff the scanner checks whether a barline joins the staves or appears as a separate straight line on each. This helps it ignore aligned note stems and time signatures. An opening repeat and a key change printed after the final double bar can stay inside the surrounding measure. Check the first number on each line, especially on faint or closely cropped pages. If numbering runs past the score, the warning identifies the page where the numbers run out. The extra box may be on an earlier page.

When the PDF and MusicXML or MXL layout agree, the preview automatically joins boxes divided by a stray line and splits boxes at likely missing barlines. Green marks show the changes. Choose **Show change**, then **Next change** to visit each one. **Show original** and **Show corrections** switch between drafts and remember your place. Once you change a box or set a first measure, comparison closes to protect your edits. **Use score boxes** saves the displayed draft. **Cancel** discards it.

For remaining mismatches, **Show issue** takes you to the first likely problem. Choose **Correct this page**. For an extra orange divider, select **Join with next** and click the box on its left. For a missing divider, select **Split at click** and click the printed barline near the orange guide. The hint updates after each edit. If only a row or page can be identified, check its boxes against the score.

Automatic corrections use the digital score’s print breaks and measure widths. They apply only to whole-score scans and skip pages with hand edits or older protected markings. Different editions can disagree. Check each proposed change against the printed page. The usual numbering checks and partial maps still work without layout data. No Audiveris setup is needed.

To fix a spot, navigate to it and choose **Correct this page**. Draw, split, join or remove a box, then choose **Review whole score** to see the result. Later pages renumber automatically unless you explicitly set their **First measure**. You can revisit pages in any order. **Cancel** discards the entire scan draft.

A rescan keeps hand-drawn boxes, adjusted dividers and boxes from older saved mappings. The editor flags a number claimed by two pages or numbering past the last written digital measure and blocks saving until you resolve it. Repeat and ending assignments survive a rescan.

To change a saved rectangle directly, select its measure and drag around the grand staff. A blue divider adjusts two neighbors together and supports the arrow keys. **Find on this page** limits detection to the current page. Select **Replace saved boxes on this page** when you want its proposals to replace existing marks. Choose **Done marking** to practice.

### Find measures in excerpts

For one passage, choose **Mark measures → Find in selected area** and drag around the passage. Include both piano staves and their barlines, even when one hand rests. Only the pixels inside the rectangle are scanned. Check the suggested boxes and set **Selection starts at** to the first printed measure you want to assign.

For several passages, choose **Select multiple areas** and draw a separate rectangle around each excerpt. Leave the text or exercises between them outside the rectangles. You can change pages as you work and use **Undo last area** to redraw your most recent rectangle. Choose **Find measures** when the selection is complete. The preview numbers pages in printed order. On each page, it numbers the excerpts in the order you drew them.

Use **Correct this page** to draw a missing box inside an excerpt, adjust a divider, split, join or remove a suggestion. **Review selected areas** shows how the corrections renumber the rest of the song. **Use area boxes** saves the entire selection together. **Cancel** discards the draft. A number already assigned to a saved box, or a range extending past the last written digital measure, blocks saving. Change the start or correct the proposals, then review again. Existing boxes and repeat assignments stay in place.

## Save and reopen a marked PDF

With the PDF attached, choose **Scores → Save to Library**. Opening that library score restores the PDF, its measure boxes and its repeat assignments, even if the original file has moved. Later box and repeat edits save automatically. To change editions, attach the replacement PDF and choose **Save to Library** again. **Save a copy** creates a separate library score with its own markings.

Two arrangements can share the same PDF file while keeping different boxes and repeat assignments. **Library tools → Backup Library** and folder exports include the PDF once per backup. Importing into a matching score fills a missing attachment and keeps an existing attachment with its local edits. For a score opened directly from disk, you can still reattach the PDF to recover the browser's local markings.

## Implementation and credits

The reading menu and the separate marking toolbar follow Guitar Trainer Studio’s companion PDF update. [Guitar Trainer commit b18beaf](https://github.com/ztbishop/guitar-trainer-studio/commit/b18beaf)

The view menu, split divider and independent PDF zoom follow Guitar Trainer Studio. Piano Trainer uses OSMD’s rendered note positions and its existing piano input and grading path. [Guitar Trainer commit d4de906](https://github.com/ztbishop/guitar-trainer-studio/commit/d4de906)

PDF follow spacing and cropped excerpt scans were adapted under the same project license. [Spacing](https://github.com/ztbishop/guitar-trainer-studio/commit/c00db95) · [Single area](https://github.com/ztbishop/guitar-trainer-studio/commit/74b7121) · [Multiple areas](https://github.com/ztbishop/guitar-trainer-studio/commit/fde5af7)

The page reader, editable box and divider tools, raster detector and editor layout come from Guitar Trainer Studio at commit `1e68d3e` under the project AGPL. Piano Trainer adapts them to OSMD visit positions and the existing looper. The detector recognizes the opening repeat dots on a paired piano staff. The local Mozilla PDF.js 6.5.438 distribution supplies the renderer, worker, maps, fonts and codecs with their accompanying licenses. [Guitar Trainer source](https://github.com/ztbishop/guitar-trainer-studio/tree/1e68d3e) · [Project license](../LICENSE) · [PDF.js provenance](../assets/vendor/pdfjs/SOURCE.md) · [PDF.js license](../assets/vendor/pdfjs/LICENSE)

The original CC0 two-page study and its MuseScore Studio 4.7.6 PDF and MIDI exports are checked in with the regression fixtures. [MusicXML](../tests/fixtures/grand-staff-repeat.musicxml) · [PDF](../tests/fixtures/grand-staff-repeat.pdf) · [MIDI](../tests/fixtures/grand-staff-repeat.mid)

The whole-score scan and numbering checks were ported from Guitar Trainer Studio under the same license. Piano Trainer uses OSMD's written measures for numbering and stages page corrections until the review is saved. [Guitar Trainer commit 85803aa](https://github.com/ztbishop/guitar-trainer-studio/commit/85803aa)

Library attachment storage, reference cleanup and portable backups were adapted from Guitar Trainer Studio under the project AGPL. [Guitar Trainer commit 3a7752b](https://github.com/ztbishop/guitar-trainer-studio/commit/3a7752b)

With **Measure box** and **Beat markers & feedback** enabled, the PDF shows a short translucent blue marker above the current note or chord. Its center follows the same saved or matched position as the vertical cursor, even when that cursor is off. The marker is 14 pixels high and about one printed notehead wide. It narrows in tight passages. A dashed outline means the trainer estimated the position from the beat’s timing. Estimates never create saved positions. Only rests can show an estimated vertical line.

When only tied notes continue, the blue marker follows the verified continuation or holds the previous position. There is no new note to play and no separate red or green result for the tie. A new attack in either hand at the same time still counts. **Practice → Visual feedback → Correct and incorrect notes on the staff** adds live green for held correct notes and live red for held wrong notes, with red taking priority. Completed graded events leave green for a clean event or red for a wrong or missed note.

In PDF and Side by side, completed markers stay above the current and previous measure in playback order. Pause or finish to see only the red markers from the attempt. A mistake on an earlier repeat pass still appears if you later play the same beat cleanly. Multiple mistakes at the same printed interval share one marker. A wrong key you already played appears if you pause mid-chord. Pausing does not grade the notes you still had to play.

Resume to return to the two-measure window. A loop restart clears the loop range for the next attempt. Reset or turning staff feedback off clears the feedback history.

### Beat guide trial and Guitar Trainer handoff

For a single part or a [three-staff duet](#place-notes-without-audiveris) with MusicXML or MXL print positions, the horizontal guide checks the rhythm and note spacing against the PDF. When they agree, it centers the strip on each new note or chord, including unevenly spaced passages. Image-only scores can use the same centered strips when the reader recognizes printed noteheads.

The [Audiveris handoff for Guitar Trainer](AUDIVERIS_GUITAR_HANDOFF.md) covers PDF-to-score conversion, optional printed-note highlights, the review editor, implementation commits and the existing guitar workflows to check before porting.

At a system opening, the guide can start over the first sounding note in either hand. If both hands begin with a rest, a neutral guide shows where to wait. A simultaneous chord gets one strip. Click anywhere in the measure box, including the clefs or leading rest, to go to that measure.

On a music-font PDF, the reader looks for a clef, a standalone notehead and later notes. A grouped run can confirm the later notes, as in Arirang measure 11. On an image-only page, it checks for filled noteheads on a pair of five-line staves and uses the digital score to determine which staff plays first. Indistinct photographs, ambiguous entrances and unsupported symbols use a compact dashed marker at the estimated onset.

The digital score sets the timing. The reader checks written pitches and clefs on five-line staves and skips six-line tablature. Saved positions take priority. For uncertain matches and conflicting repeat visits, the horizontal guide estimates where each attack starts. When the reader finds an opening notehead, it distributes the remaining time between that notehead and the right barline. This works locally without Audiveris or additional setup. See the [four opening examples and photographed Bach comparison](diagnostics/PDF_BEAT_POSITION_STUDY.md).

For an alphaTab trial after piano acceptance, use Guitar Trainer’s playback visit to resolve the printed box, then express the beat’s start, end and measure duration in the same tick coordinate system. Reuse Guitar Trainer’s live wrong-input state and finalize each segment from its grading outcome. Keep completed marks for review and clear the relevant marks on loop restart. Check pause, seek, repeats, wrong-key release and a correction in Wait mode.
