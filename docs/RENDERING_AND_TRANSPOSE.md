# Rendering, feedback geometry, and transposition

Sources: [feedback-engine.js](../js/feedback-engine.js), [feedback-debug.js](../js/feedback-debug.js), [trainer-core.js](../js/trainer-core.js), [transpose-engine.js](../js/transpose/transpose-engine.js), and [transpose-ui.js](../js/transpose/transpose-ui.js). Mandatory protections are in [AGENTS.md](../AGENTS.md).

## Ownership and redraw lifecycle

OSMD owns MusicXML interpretation and engraving through its bundled VexFlow renderer. Application geometry adapts to the existing rendered result. It must not become an independent notation layout engine.

The render wrapper for [OSMD 3.0.0](OSMD3_RESULTS.md#decisions-and-next-checks) disables `RenderSlursAcrossStaves` to preserve the 1.9.7 omission of cross-staff curves. With OSMD 3's default setting a slur crosses noteheads in Mozart K.397. Ordinary slurs remain enabled. This setting does not change beam layout or source notes.

For the [PianoXML Musette](VENDOR_INVENTORY.md#starter-scores), OSMD 1.9.7 reads a split italic credit and the footer as a four-line subtitle. OSMD 3 puts the footer in `CopyrightString`. Before rendering, `formatMusetteCredits` matches that edition’s parsed title and combined credit text, formats the notebook and PianoXML credit and reserves space above the first system. The adjustment also applies to renamed library copies and leaves the original MXL intact. [Regression checks](DEVELOPMENT.md#demo-and-diagnostic-fixtures)

`renderScoreAndRefreshGeometry()` calls OSMD render, records the score container width used, invalidates geometry caches, refreshes active expected-note anchors from their original logical notes, and redraws feedback, loop shading, and optional sticky diagnostics. Resize is debounced by 300 ms in the core and only re-engraves when the score container width changed; duplicate/height-only events retain the existing SVG. Explicit load/zoom renders still run normally; zoom is constrained to 50–150%. No custom beam recalculation or second layout pass is introduced.

`clearFeedbackVisualStatePreserveScoring()` clears live beat marks on window resize and zoom, retaining the wrong-note review and accuracy. When the score reflows, source-backed review marks follow their original notes. Fallback marks use their recorded visit time and staff offset through the existing reflow path. Anchor refresh changes only `anchor`/`anchors` on existing targets, using their `sourceNotes`. `clearVisuals()` additionally discards the review, cancels tracked visual timers, clears holds/reservations, and updates hardware state.

### Score titles

After each engraving, `fitScoreTitle()` checks the rendered title against its SVG page. Auto-fit uses the original pane width even when a wide measure extends beyond it. If either end would be clipped, the title is centered and uniformly scaled within 95% of the available width. Titles that already fit keep their original size and position. The score data, staff positions and feedback anchors stay unchanged. [Browser checks](DEVELOPMENT.md#notation-layout-checks)

### Hidden rests in extended measures

`createScoreRenderer` registers [preserveHiddenRestTiming](../js/score-rests.js) for initial loads, replacement scores and explicit transposition. OSMD receives the original MXL directly. Its `onXMLRead` hook sees XML after extraction and before the reader builds source columns. The adjustment stays in that copy. Source identity, the transposition source, companion PDF mappings, library data and backups retain the original score.

OSMD 3.0.0 caps individual rests at the meter. Only a plain, hidden rest exceeding a known simple meter qualifies. Require a complete backup, equal stream lengths, independent pitched music without overlong rests and a later entry in the same explicit voice. Preserve one silent onset with the largest fitting undotted rest up to a whole, then advance the balance with a MusicXML `forward` in the same voice and staff. This restores column times before engraving. The trainer uses those columns for practice as usual.

Leave visible, terminal, annotated and explicitly full-measure rests alone. Unsupported XML, uncertain meter, partial rewinds and unequal streams pass through. No extra layout pass or beam adjustment runs. [Measured effects](OSMD3_RESULTS.md#hidden-rest-timing-in-practice) · [Check native behavior before each OSMD upgrade](DEVELOPMENT.md#oversized-rest-investigation)

### Instrument visibility

After hand assignment, the [instrument control](UI_CONTROLS.md#display-and-practice-controls) sets OSMD instrument visibility in source order and uses the normal geometry refresh. The original score, staff numbering and playback iterator stay intact. Measure overlays and click targets use a currently visible staff line. For a pedal crossing systems, the sheet's pedal pass looks up the visible line by its original staff identity.

When only a hidden part has a new event, the cursor holds the preceding visible position in the bar or uses its first visible column. This lookup affects cursor drawing only. See [regression checks](DEVELOPMENT.md#visible-instruments).

### Notation layout

In **Realtime**, **Wait for Me** and **Follow Me**, Auto Scroll keeps the current treble and bass staves in view in multi-row notation. A visible row stays in place. When either staff is clipped, the notation pane reveals both if they fit. This also applies beside a companion PDF, which follows its own printed measures.

In **Display → Layout & spacing → Notation layout**, **Auto-fit** wraps the music to the available width. **Book mode (use score line breaks)** keeps each group between MusicXML system or page breaks together at the selected note spacing. Rows that fit are centered. Wider rows extend sideways, and Auto-scroll during playback reveals the current measure at a barline and returns to the beginning of the next row. With no marked breaks after the first measure, the score uses Auto-fit.

**Single line** keeps both piano staves together in one horizontal strip. With **Auto Scroll** on, the view stays still through the measure. On entering a measure, it brings the opening barline towards the left edge only if the whole measure is outside or partly outside the viewport. A repeat or loop follows the same rule. For a measure wider than the pane, you can pan manually during the measure, reduce zoom, or choose tighter spacing. With Auto Scroll off, you control the viewport.

**Note spacing** offers Compact, Standard and Spacious in all three layouts. It changes the horizontal space OSMD gives the notes at the current zoom. The visible difference depends on the music and how much space a line has. Standard uses the bundled engraver's usual spacing.

The app remembers both selections across scores and includes them in settings backups. New users and older backups start with Auto-fit and Standard. Changing either selection re-engraves the loaded notation through the same geometry refresh used for a pane reflow, preserving the current practice position and grading.

### Auto Beam

**Display → Layout & spacing → Auto Beam** starts on. For scores with no written beams, OSMD groups short notes by beat. Switching it off restores separate flags. A single written beam anywhere in the file preserves the entire score’s written grouping, including intentionally separate notes. This fallback follows the meter and may group an unusual rhythm differently from a printed edition. It leaves source files, downloads, hand assignments and practice targets intact.

The browser stores explicit changes in `pt_autoBeam`. Reset and older settings backups without the key use the default. The core checks the current MusicXML before OSMD measures the first system. An MXL still loads from the original archive. If its XML is unavailable, automatic grouping stays off for that score.

OSMD 3 caches generated beams and spacing. On an effective switch, `syncAutoBeam()` calls `updateGraphic()` once before the normal render, restores the live iterator and prepares the new calculator for hidden-track pedals. The render restores cursor visibility and refreshes the existing feedback anchors. Ordinary zoom and resize use the standard layout path. [Regression checks](DEVELOPMENT.md#notation-layout-checks)

## Coordinate and identity conventions

Width-only pane changes reuse the current Single line SVG and anchors. The strip's engraving is independent of viewport width. The divider and window-resize paths record the new pane width and reveal the current measure through existing scrolling. Explicit zoom, spacing and score changes still re-engrave.

`renderWrappedScore()` configures the bundled OSMD system builder during a single synchronous render. For authored rows, each row uses OSMD’s last-system spacing and receives its horizontal position before the renderer computes absolute coordinates. OSMD 3 caches `layoutContainerWidth` before the authored width is known. Update it together with the element width or the SVG clips long rows on narrow screens. The builder integration depends on OSMD internals. Run the [notation layout regression](DEVELOPMENT.md#notation-layout-checks) when upgrading OSMD.

In Auto-fit, OSMD always admits the first measure on a row. When its instructions and notes need more room than the staff provides, `fitAutoSystems()` gives that single measure a minimum width using the builder’s fixed and variable widths. Compact spacing retains at least 90% of the Standard multiplier in this calculation. Side margins shrink first. If necessary, the SVG extends horizontally while other rows keep the original wrapping width. Auto Scroll follows the cursor across the measure and returns to the clefs on the next row. With Auto Scroll off, pan manually.

- Geometry uses OSMD units converted at `unitsToPx: 10` and SVG coordinates, not raw screen pixels.
- `clientPointToSvg()` converts through the SVG's viewBox and client rectangle. Click-to-measure and cursor comparisons must use that conversion.
- OSMD logical notes are linked to graphical notes by exact `sourceNote` object identity in `getGraphicalNote()`.
- Global staff assignment IDs are one-based; graphical measure staff indexes are zero-based. The core builds a global staff identity map across instruments.
- `GeometryEngine.noteAnchorCache` and `feedbackAnchorCache` are WeakMaps keyed by the logical source note. Measure boxes use a separate Map. All three are invalidated after rendering.

`getNoteAnchor()` retains the established matching point. It ranks SVG candidates using the preferred graphical position and the existing safeguards against dots, fingering, lyrics and other glyphs. This is still the position that `findExpectedMatchForMidi()` uses to choose between simultaneous candidates for the same MIDI pitch.

With feedback enabled, the engine also caches a separate [display point](OSMD3_RESULTS.md#indexed-marker-trial) for each source while preparing the target. `getIndexedNoteheadAnchor()` checks source identity, the VexFlow chord index and head count, visibility, SVG ownership, bounds and transforms. It maps the individual head's center into the root SVG. If the mapping is unusable, the marker gets the original matching point. `getFeedbackAnchor()` can also resolve a stored source after reflow or when feedback was disabled during target construction. Keep SVG measurements out of normal key handling. Reuse the per-source positions until a real engraving invalidates them.

Expected correct feedback receives the note's cached rendered anchor. A playable unison group retains all source-note anchors and paints each distinct `(x,y)` once through `drawExpectedNoteFeedback()`, without changing geometry lookup or the primary matching anchor. Missing anchors retain the existing single fallback; valid anchors do not create extra cursor-derived copies. `resolveFeedbackAnchor()` also contains a cursor/pitch/staff fallback for wrong or unanchored feedback. The fallback keeps cursor X and the rendered staff top, but resolves the active clef from OSMD source instructions at the expected event (or cursor event when no matching expected context exists). `getFeedbackClef()` searches the global staff independently through measure-start, timed staff-entry and preceding measure-end instructions; it does not depend on traversal history, so backward navigation uses the same score-position result. G/F/C clef line and octave displacement determine the top-line diatonic reference. The existing sharp-based chromatic pitch map and staff-routing policy remain unchanged. Unknown/unpitched clefs retain the legacy staff-based approximation. Explicit rendered anchors and numeric exact-Y callers bypass this fallback. Its existence does not authorize replacing correct-note anchors with cursor positions.

## Layers and feedback lifetime

| SVG group | Owner/purpose |
| --- | --- |
| `pt-feedback-group` | Correct/wrong note markers |
| `pt-looper-group` | Measure loop highlighting |
| `pt-debug-group` | Observational sticky debug markers |

Overlay groups disable pointer events. During play, correct and incorrect marks appear immediately at the current cursor group. A red mark stays visible when the key is released. Green marks clear at the next cursor group. Red marks stay on the current and immediately preceding measure visits in playback order. At a repeat or coda jump, the measure just played stays visible for one more measure. Beat advances reuse the live red SVG nodes. A timestamp correction removes its false missed marks immediately. Pause or score completion shows the full red history, and resume restores the two-measure window. Reset, seeking, opening another score and restarting a loop clear the previous review. The staff feedback checkbox controls recording and display. Existing scoring and redundant missed-marker suppression still apply.

The matching engine retains one playable target per staff/role/pitch while keeping every eligible source-note identity for feedback. See [Practice engine](PRACTICE_ENGINE.md) for scoring and unison semantics.

### Score cursor appearance

The OSMD constructor in `trainer-core.js` retains the standard cursor type and follow behavior, with blue `#4DAEEA` at 0.4 alpha. The visual reference is Guitar Trainer Studio's soft blue cursor. A scoped CSS mask on OSMD cursor images narrows the painted band to approximately 16px at 100% score zoom (8px at 50%, 24px at 150%).

After engraving, `reuseCursorImage()` keeps the bitmap that OSMD painted for that cursor element. OSMD moves and sizes the image on every step. Changes to its width, type, color or alpha, a replacement image, or a new cursor after reflow go through OSMD's painter again. This avoids synchronous canvas PNG conversion on ordinary beat changes. [Timing evidence](DEVELOPMENT.md#feedback-on-retest)

Keep the native cursor image dimensions, position, and center intact: feedback fallbacks and auto-scroll read its bounding rectangle. The mask affects paint only; do not narrow the actual element or shift it to achieve this appearance. OSMD continues to own cursor height, movement, rendering, and zoom. Hand/note/LED colors are independent of this styling. Browser evidence and pending acceptance are recorded in the [change history](CHANGELOG.md#2026-10-20-thinner-blue-score-cursor-no-application-release).

### Appearance

Display offers Light, Soft Light (gray paper), and Dark (charcoal paper/light neutral notation). `js/appearance.js` persists `pt_appearance`; CSS changes surface and neutral SVG ink colors only. No renderer call, CSS inversion, beam recalculation, coordinate transform, or anchor invalidation occurs on a theme change. Authored score colors and feedback/debug/loop overlay ink are excluded from the neutral-ink override. Browser contrast, glyph coverage and protected geometry acceptance must be recorded separately from mocked preference tests.

For tablature, VexFlow draws a white rectangle behind each fret number to interrupt the string line. CSS fills those rectangles with `--score-paper`. When measure highlighting is on, `GeometryEngine.renderMeasureHighlight()` marks the current bar's TAB groups so CSS can mix the same 13% blue tint into the paper. Moving or clearing the highlight removes the previous tint.

OSMD 3 sets the default black fill inline on each SVG page. Dark overrides this page default so notation and text inherit light ink. Keep the override on the page itself so individual glyphs retain their own colors, transparent fills and unfilled paths. The [score appearance check](../tests/score-appearance-browser.cjs) covers notation, text, ties, explicit colors and head position. The [TAB check](../tests/tab-grading-browser.cjs) covers fret colors, markings and highlight transitions across all three themes.

## Debugging a placement problem

1. Record the score/edition, measure, pitch, staff/voice role, mode, zoom, and whether resize triggered it.
2. Enable the existing feedback Debug control only for the reproduction. It enables matching/event/anchor traces and sticky frames; ordinary debug output is disabled by default.
3. Check whether the expected note exists, whether the exact graphical note is found, and whether an anchor is cached. Missing expectations, wrong anchors, and stale rendered geometry are different failures.
4. Compare preferred and selected SVG candidates before changing rejection/tie-break rules. Preserve chord siblings and non-note-glyph rejection.
5. Retest the known Mozart/Chopin cases in `DEVELOPMENT.md`, plus a small score showing the new issue. Do not use historical replacement JS files as the baseline.

### Observational notehead comparison

For a whole score, run the [isolated scanner](diagnostics/feedback-comparison.html). It enumerates written sources, associates every playback visit, records exclusions and uses independent caches for inspection. Its [browser runner](OSMD3_RESULTS.md#reproduce) can compare two reports and collect matching crops. No scan runs during practice.

The in-app Debug toggle compares the original matching point with the indexed SVG head (`graphicalNote.getNoteheadSVGs()[graphicalNote.vfnoteIndex]`). Orange rings show matching points in practice and display points in the isolated scan preview. Cyan diamonds show the independently measured head centers. Magenta connectors and a delta label highlight differences greater than one SVG unit. This is a review threshold.

The comparison validates source identity, renderer index/count, visible head geometry and its transform into the existing root SVG coordinates. Unsupported or missing heads are reported as unavailable; they never provide fallback production positions. Wrong MIDI notes without a source note still use the existing clef-aware fallback and have no direct-head comparison.

`FeedbackDebug.noteheadComparisons` retains at most 48 plain snapshots, deduplicated by source object within the current render. The `NOTEHEAD_COMPARISON` console trace includes source measure/staff/pitch, index/count, both positions, delta and unavailable reasons. Turning Debug off, clearing sticky debug or invalidating geometry clears comparison records. Turning Debug on inspects already-cached current targets without replacing their anchors. All comparison paint stays in `pt-debug-group`. GeometryEngine owns the separate production lookup. Diagnostics do not write either production cache, change targets or grade input. See [comparison checks](DEVELOPMENT.md#feedback-comparison-checks).

The current successful-load path writes `File loaded successfully.` using `console.error()`. Treat that specific message as misleading logging, not proof of a failed load. It was observed during the review's browser smoke check; see the dated report.

## Transposition data flow

`TransposeUI` detects availability from original/canonical XML, maintains key/semitone controls, invokes `TransposeEngine.transposeXml()`, and reloads through `loadScoreIntoApp()` with `skipTransposeReset: true`. Each shift uses the same canonical XML. The first Apply also retains the original file data, title, library ID and companion PDF snapshot for the session. The original data keeps hand assignment identity stable. The shifted score has its own save destination. Reset reloads the original payload (including the exact ZIP bytes for MXL) and restores the original PDF, markings and view. Opening another score ends the session. See the [MXL regression](../tests/transpose-reset-browser.cjs).

The engine:

- Recognizes score-partwise/timewise roots for availability and parses with the browser DOMParser.
- Detects an initial key signature and offers grouped major/relative-minor signature presets.
- For key mode, chooses the nearest semitone shift in the range -6 through +6; semitone mode uses the selected integer shift.
- Iterates parts/measures and rewrites pitched note step/alter/octave and harmony root/bass.
- Computes a letter shift from the source and destination signatures. Each step around the circle of fifths advances four letter names. This preserves the scale degree in major and minor, including a raised leading tone. **Update key signature** controls whether the new signature appears on the page.
- Computes the sounding pitch from the original note, including its alteration. The destination letter determines the written octave and accidental, so B♯4 and C♭4 retain their correct pitches. Explicit MusicXML accidentals follow the new spelling. OSMD still handles implied signs and all engraving.

Transforming pitch changes the score intentionally, but durations, ties, slurs, and beam layout are not intended transformation targets. Ordinary MXL rendering continues to use original compressed data; transposed output is explicit transformed MusicXML.

## Supported assumptions and open edges

- The transformation implementation iterates part children that are measures. Recognizing a timewise root is not evidence of complete timewise transformation support.
- An octave shift preserves spelling even without a written key. Other shifts without a readable signature, or intervals requiring more than a double accidental, use a simple sharp or flat equivalent. For those substitutions, OSMD infers changed plain accidentals. Styled or cautionary signs keep their attributes. Harmony roots and bass notes still use pitch-class spelling.
- The engine uses the first key in each attributes block. Independent staff keys, complex key changes, transposing instruments and fractional alterations need separate coverage. Integer parsing and the existing output range are unchanged. See [spelling checks](DEVELOPMENT.md#transpose-spelling-checks) and [octave fixture](../tests/fixtures/README.md).
- A transposed save stores the transformed score, not a persistent original/transform history. Reopening it establishes a new original source.
- Assignment identity normally remains tied to the preserved canonical source during a transpose session. Verify hand roles when saving/reopening transformed scores.

Changes here require affected rendering and transpose checks from [Development](DEVELOPMENT.md). The [review](CODE_REVIEW_2026-10-20.md) records current evidence and priorities.
