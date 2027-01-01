# Architecture

Current project rules: [AGENTS.md](../AGENTS.md). Workflow and regression checks: [DEVELOPMENT.md](DEVELOPMENT.md). Capabilities and decisions: [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

Use the [developer index](README.md) to route a task to focused subsystem docs. Verified against local revision `b40e412` during the October 20, 2026 review; findings are recorded separately in [the dated review](CODE_REVIEW_2026-10-20.md).

## Lesson Bridge

[lesson-bridge.js](../js/lesson-bridge.js) handles a same-origin, same-window capability request and a version 1 `pts-lesson` offer on the top-level page after startup. The optional [PDF positions protocol](LESSON_BRIDGE.md) binds a map to both original files. Receipt means opening started. The app reports any later load failure through the normal score-file hint.

After PDF.js opens the document, [pdf-lesson-positions.js](../js/pdf-lesson-positions.js) checks the entire map against the page count, written measures, attack keys, visit order and library geometry rules. It combines compatible positions with saved edits before the companion reader initializes. The existing PDF attachment owns the result. The receiver supplies no timing, hand, grading or playback data.

Send calls `handleDirectScoreFileSelection` immediately. The existing score-open guard prevents overlapping imports. The companion controller exposes `attachFile` for the successful-open callback and for a PDF sent to the current score. No library write, playback or media synchronization is requested. See [the file workflow](SCORES_AND_STORAGE.md#lesson-bridge).

## Independent song copies

A copy ID scopes the hand and loop keys to both the source fingerprint and the saved edition. PDF storage follows the same identity. A new copy gets fresh IDs and no inherited merge aliases. Normal open, recent open, live Save a copy, transpose and reset retain that binding. For old duplicate rows, the catalog narrows candidates, exact source equality verifies them and the oldest retains the legacy key. On first open the other rows get deterministic copy IDs and a snapshot of the shared preferences. The v3 backup preserves those IDs. Versions 1 and 2 remain supported.

## Scores drawer state

The folder toolbar and list redraw directly from the displayed catalog. Outside-click detection uses the original event path because toolbar buttons may be replaced during a click. The management toolbar exposes the selection count as a live status. Bulk folder deletion counts affected scores from the full catalog before confirmation, independent of search or pagination.

Opening Scores resets both bulk selection modes without changing the chosen folder. Folder and score selection are mutually exclusive. The active row uses the verified saved ID or an unambiguous original for directly opened music. Catalog candidates prioritize the requested edition before originals. The demo view compares the current filename and source data without modifying the cached demos.

## Direct Trainer File opening

`openScoreSelection` accepts one digital score with an optional PDF anywhere in the main trainer when replacing an open score. A first single score still goes in the empty notation pane. With music loaded, a single PDF drop calls `CompanionPDF.openDropped` under the same guard. It confirms replacement of an existing PDF and keeps the current score and renderer. The file picker and empty-pane PDF drops still offer pairing or conversion. The score-open guard covers conversion, engraving and the subsequent `CompanionPDF.attachFile` callback. A failed score never attaches the new PDF.

The Open File picker and empty-pane drops route JSON through openScoreSelection and the existing ScoresUI library preview. The merge transaction returns the actual allocated or matched ID for openLibraryScore, including when a source ID collides with different music. Only an explicit **Import and open** click on a validated single-song file requests opening. Skip, deselection, validation failures and collections suppress the action. The normal library restore entry point remains import-only.

## Library import preview

The dialog keeps decisions outside the JSON and asks for confirmation before submitting replacements. Each override binds to the incoming row and its match. The adapter compares exact music, prefers saved identities and keeps explicit copies separate. It validates hands and loops against the source before mapping them to the destination identity. The write transaction rechecks the snapshot, updates the catalog and releases obsolete PDFs after score writes. Practice data is written after the library transaction. No new backup version is needed.

The native dialog in `js/library-import.js` owns the file list, search, selection, destinations and inclusion options. Text from backups uses DOM text nodes. New choices invalidate pending previews. The adapter in `js/scores-ui.js` combines validated rows, compares the original music before matching identities, and checks practice identities within each source file. The existing merge planner handles ambiguous copies, snapshot checks and the atomic library write. Practice storage follows the commit. No backup format or database version change.

## Selected library exports

ScoreLibrary.exportBackup applies the same score filter to PDF reads and practice collection. The existing folder practice scope excludes history and retains hand assignments. A score selection carries its referenced folders. A folder selection retains explicitly selected empty folders. Missing selections fail before download. The complete backup and existing single-folder calls retain their formats.


## Application model and dependencies

The frontend is static HTML/CSS/JavaScript with ordered classic scripts and shared globals, principally `AppState`. There is no frontend build step, framework, account service, or required application backend. OSMD uses VexFlow for engraving; Tone.js provides audio and metronome scheduling. Core libraries, Salamander piano samples, and webmscore/WASM conversion assets are bundled locally.

`index.html` reads `version.json` during bootstrap and applies version query strings to app assets. It loads Tone.js and OSMD first, then storage adapters, state, transpose engine/UI, toolbar, library/UI, LEDs, MIDI, import conversion, feedback/debug, timing, hand assignment, expression source/resolver modules, the trainer core and practice UI. Preserve dependency order. Earlier modules can define callbacks that are invoked only after core initialization.

## Current structure

- `/assets/js` = local third-party vendor libraries kept separate for offline use
- `/assets/audio` = static audio assets such as Salamander samples
- `/assets/vendor/webmscore` = browser-side score converter and WASM/data assets
- `/js` = extracted app modules with focused ownership
- `js/trainer-core.js` = remaining integration layer for rendering lifecycle, playback scheduling, metronome flow, repeat/jump handling, and cross-module orchestration
- `js/speed-trainer.js` owns the Loop menu disclosure and the current training run. Core signals actual transport loop completion after grading and before count-in. [Speed Trainer](PRACTICE_ENGINE.md#speed-trainer)
- `/docs` = architecture notes and development notes

## Current modules

[PDF repeat corrections](../js/pdf-repeat-controls.js) use one-based positions in playback order and consecutive PDF box IDs. Each explicit range sets the offset from its last written measure for subsequent bars, so written jumps retain their direction and size. A passage absent from the PDF reduces the offset by its length. Out-of-range destinations have no highlight. The next explicit PDF assignment sets its own offset. Overlapping changes split existing ranges, preserving untouched portions.

The correction toolbar temporarily requests split view without changing the saved view or leaving measure marking. It previews the selected bars using the existing geometry engine’s measure boxes and SVG transform and the PDF reader’s marked boxes. Layout changes refresh the preview. A PDF box click selects the start of a draft assignment without seeking. Only applied changes update the order.

The existing `mapping` array remains authoritative. Optional `corrections` records preserve the selected bounds in local storage, library entries and backups. On load, use them only if replay reproduces every saved destination. Otherwise group the differences as local overrides so old assignments stay intact until edited. The digital timeline, sound, grading and box coordinates are independent of these corrections.

- `js/score-ornaments.js` binds marked trill pitches to OSMD source notes without changing the rendered file. It reads hidden pitches and grace notes from the current voice entries and supplies a limited exception for otherwise unmatched input. See [optional note grading](PRACTICE_ENGINE.md#matching-and-scoring).
- `GeometryEngine.renderMeasureHighlight` in `js/feedback-engine.js` reuses the measure geometry for one noninteractive SVG rectangle behind the engraving. It follows the visible measure during practice and navigation, independently of note feedback and PDF boxes. The saved preference `pt_measureHighlightEnabled` defaults off.

- `js/pdf-xml-beats.js` groups visible written notes by onset and retains staff, pitch, alteration, transposition, clef and spacing. `js/pdf-pitch-match.js` projects from the right barline, checks onset against the player and looks for noteheads at the written staff height. A printed clef can override the source clef. The matcher checks individual PDF glyphs or the grayscale pixels around the expected head. At least 70% of columns need independent support. A lone attack requires direct evidence. For single parts, estimates require two confirmed attacks in the same measure, and the previous rhythm and spacing checks still apply if staff geometry is unavailable. The horizontal strips remain temporary. They use the outer measure rectangle at every zoom. The guide skips extra playback times explicitly hidden in the MusicXML when there is no printed attack at that time.
- For two aligned parts on three staves, the reader checks part IDs and order, stable staff counts, durations and widths. It merges simultaneous attacks while retaining each note’s printed staff and keeping tie continuations separate. It requires three five-line staves and verified noteheads for precise positioning. `js/pdf-written-beats.js` shares the editor’s full-score keys. At playback `js/pdf-companion.js` applies the current hand and voice assignments to distinguish attacks, ties and inactive parts without rewriting positions or grading.
- `printedColumn` reports the longest visible note at the current onset. At adjacent rests and hidden or inactive entries within that visit, `sustainCursor` reuses the original position until the chord ends. It respects saved gaps and keeps the existing horizontal result visible without adding another grade. A new attack or explicit tie takes priority. A seek, discontinuity, pause or full rest breaks this hold.
- `restSpan` in `js/pdf-written-beats.js` identifies explicit rests between written notes. The PDF reader matches aligned rest symbols between confirmed positions, or uses a dashed estimate. In a silent measure, `beginBeat` receives the remaining playback window from core to animate the line. Clearing the current guide removes the animation. Rest guides stay outside note registration, feedback history and grading.
- `js/pdf-column-match.js` aligns Audiveris columns in order by chord pitch overlap and onset. Competing alignments leave gaps with review candidates. `js/pdf-omr-layout.js` projects from page coordinates, allows for braces and courtesy changes, and cross-checks the proposed positions against the paired score and PDF. Recovering omitted bars requires a full numeric span, compatible widths and independently verified boxes. It excludes custom mappings and TAB imports. Previously saved positions take priority.
- For a practice score created from this same scan, `scanGapReader` in `js/pdf-score-positions.js` reads only pages with gaps and caches one page. It uses printable width for the draft and leaves the score layout and attack keys intact. After saved positions are restored, `fillScanGaps` accepts a detected center strictly between neighboring positions. It rejects estimated centers and disagreements over half a notehead wide. The scan cannot confirm its own missing measures. Custom mappings and separately imported files skip this pass.
- `js/pdf-scan-octaves.js` removes octave starts with no possible later stop on the same part, staff and number only in generated working copies. The original download stays intact. `js/pdf-generated-scan.js` reports scan warnings and retries a layout error only on a matching full scan without existing boxes or custom mappings. `js/pdf-scan-layout.js` checks the independent PDF detections against measure labels, printable widths and page starts. It keeps the generated score’s ordinal keys and leaves missing bars out of the draft.

- `js/score-images.js` prepares image batches and explicitly selected scans locally. It loads the dialog in `js/score-image-review.js` and pixel processing in `js/score-image-cleanup.js` on demand. Ordinary PDFs bypass cleanup. An unchanged PDF retains its original bytes. Changed pages use the approved corner coordinates, rotation and contrast settings to make a single image-only PDF for the existing reader, library or optional desktop conversion. No score timing or marker format changes. [Photo workflow](COMPANION_PDF.md#photos-and-scans)
- [Excerpt preparation](COMPANION_PDF.md#make-a-practice-sheet) loads `js/score-excerpts.js` on demand. Its input is a PDF, image files or an empty list. It returns a new PDF File or null. The view, layout and rendering modules use page fractions, a fixed sheet and one source preview. The renderer reads original crops for export and uses the same image PDF writer as cleanup. The editor owns no score, player or library state. The host offers the completed file through its normal pairing and recognition dialog. This is the integration point for Guitar Trainer.
- Passage suggestions reuse the raster measure detector on one source preview. Staff spacing is relative to the source width and matching affects only Auto layout. The host uses `js/pdf-recent-books.js` to retain five recent source PDFs plus starred favorites in a separate IndexedDB database. A transaction updates the index and evicts old unstarred files. The index keys on filename, size and modification time. Each editor bookmark also checks the document identifier. Changing page or zoom only writes metadata. Generated sheets and recognition copies bypass history. Library backups and score storage are unchanged. Exclusion mode reuses normalized selection controls, renders all pages at up to 300 DPI with their upright point dimensions, and whites out the marked pixels. Only the desktop request uses that temporary PDF. Pairing and library identity use the original.
- `js/pdf-companion.js` owns PDF attachment, editing, box highlights and the independent clear actions. Scrolling updates the active page. The page selector stays in the marking toolbar. A new score/PDF pair starts measure setup. An empty saved map reopens in reading mode. Clearing markings keeps the PDF menu open. Both Mark measures commands preserve a pending scan. The View menu tracks the selected reading mode separately from the temporary PDF shown for marking. Its amber dot follows the saved measure box count. A temporary message introduces automatic beats after initial box setup when the guide is enabled. `js/pdf-view-layout.js` controls the two viewports and commits divider changes on release. `js/pdf-reading-pages.js` follows mapped measures and oversized beats using the rendered PDF geometry. `js/pdf-visits.js` walks a separate OSMD iterator to index visits. Deliberate seeks step the live cursor through the trainer core. PDF.js loads on attachment. [Reader, mapping and upstream sources](COMPANION_PDF.md)
- For direct PDF marking, `js/pdf-row-repair.js` locates the one saved box containing a click and applies the existing page edit and row numbering rules. It rejects overlapping hits, numbering gaps inside a row and changes past the last measure. `js/pdf-companion.js` commits each valid split or join through the existing storage path and flags affected note positions for review. Scan suggestions and the single-row preview still wait for explicit acceptance.
- `js/pdf-measure-detection.js` proposes boxes from the printed staves and barlines, independently of the digital measure count. Two distinct connecting bars can establish a pair when the left brace is missing. Selected piano excerpts still require both staves. `js/pdf-box-review.js` checks proposed numbers against the written score and protected boxes before acceptance. [Scanner checks](DEVELOPMENT.md#automatic-measure-boxes)
- For three or more five-line staves the scanner follows a continuous opening stroke, checks for another shared vertical stroke and uses the adjacent pair with the most connecting bars. Interior dividers require support on every staff. Boxes span the group in print order. The scanner leaves attached notation and TAB pairs on the previous path. Instrument names and practice assignments are irrelevant to this geometry.
- `js/pdf-scan-hints.js` reads print breaks and widths from the same MusicXML document used for source labels. It compares written rows with the whole-score scan and retains matching PDF edges. It only proposes joins or splits when the remaining dividers agree, with at least one confirmed interior divider on that page. Pages with protected markings stay untouched. The first unresolved mismatch gets an advisory marker.
- `js/pdf-scan-review.js` prepares the two drafts once and handles comparison, change markers and navigation. Manual edits keep the chosen draft. The companion applies the same numbering checks and explicit acceptance path to either version. Markers and alternative drafts stay out of saved data.
- For a single part with a lower TAB staff, `js/pdf-tab-beats.js` verifies the two written pitch sets at every onset. The reader and editor share the upper staff's MusicXML and image matches. `js/pdf-tab-digits.js` reads fret text on six-line systems. Before grouping digits on a six-line system, `singlePrintItems` checks for two or more matching pairs of overprinted fret numbers. A pair must have the same value, baseline, height and width (allowing for rounding) and a nonzero horizontal offset below a tenth of the string spacing. Only a complete chord sequence under one supported tuning can fill gaps. These positions have no effect on [grading](PRACTICE_ENGINE.md#matching-and-scoring).
- `js/pdf-score-positions.js` builds a review draft from mapped measures and written attacks for any supported playable score. It uses MusicXML engraving information when available and can read printed staves without saved spacing. Compatible saved positions take precedence. Automatic placement skips uncertain matches and respects neighboring positions. Manual placement shares the editor and save path. The review keeps a history of changed positions in the open draft, including the original estimate flag and missing count. Undo restores one edit and selects its measure and attack. The saved marker format is unchanged. Closing the editor invalidates pending reads. [Placement and review](COMPANION_PDF.md#place-notes-without-audiveris)
- `js/pdf-highlight-review.js` edits a draft of the printed positions. Its grand staff in `js/pdf-reference-staff.js` draws the selected digital pitches from the loaded score. The review derives these pitches again when reopened.

- `js/storage.js` = guarded preference/session storage, session fallback and settings batch rollback; loads before state. IndexedDB scores never fall back to memory.
- `js/trainer-state.js` = shared state and persisted preference helpers
- `js/trainer-timing.js` = shared timing math for traversal waits, measure remainder checks, and playback scheduling inputs
- `js/score-expression-source.js` maps MusicXML wedges, dynamic placements and paired damper pedal events to OSMD instruments and score positions without editing XML, notes or engraving.
- `js/score-expression.js` resolves velocity, articulation and pedal release positions. The trainer core releases score notes as playback reaches those positions. See [expression rules](MIDI_AUDIO_LED.md#optional-expressive-score-playback).
- `js/salamander-piano.js` loads the local piano on demand and routes each release to its original sampler. Enhanced decodes four takes at 24 kHz and fades the tails in memory. Studio (8 takes) and Concert (16) share full-length 48 kHz samplers across switches. A canceled or failed load disposes only its new samplers. The trainer core owns scheduling, gain, MIDI and practice state. [Piano sound](MIDI_AUDIO_LED.md#piano-quality)
- `assets/toolbar.css` supplies local icon masks, room for results and responsive visibility. Loop uses the normal icon width until an active range from `js/practice-ui.js` needs space for measure numbers. The bootstrap loads it after `style.css` before binding controls. `js/toolbar-ui.js` pairs direct and overflow launchers with the same panels, updates shortcuts from visible buttons, and returns focus to an available launcher.
- `js/trainer-core.js` passes playback state to the toolbar at the existing Play, Pause and Reset updates. The floating button calls the regular pause handler. Display visibility changes the space available to the reader without modifying OSMD rendering or timing. [Controls](UI_CONTROLS.md#fullscreen-practice)
- `js/practice-ui.js` presents recent entries, virtual key sizing, practice status and results. Reset score and Reset loop share the toolbar Reset action and wait for Play. The core owns readiness, grading and transport.
- `js/practice-history.js` observes graded attacks, misses and recovered misses in memory. Core signals completion before a loop speed change or natural stop. The recorder defers [history storage](SCORES_AND_STORAGE.md#practice-history) until after transport handoff and flushes pending entries on page hide. Practice UI builds the list only when expanded.
- `js/practice-transfer.js` prepares and merges [optional practice data](SCORES_AND_STORAGE.md#practice-data-in-library-transfers). HandAssignment computes source fingerprints independently of the live sheet. ScoreLibrary commits the IndexedDB merge before requesting preference writes. Results and history share the core's temporary review loop and save/return controls.
- `js/appearance.js` = persisted Light/Soft Light/Dark selection; CSS paint changes only, without rerendering notation.
- `js/numeric-controls.js` = presentation-only coarse numeric buttons; existing modules retain setting application. See [Menu controls](UI_CONTROLS.md).
- `js/scores-ui.js` = score browser UI shell
- `js/score-library.js` = library persistence, backup validation, identity-based merge planning and atomic commit; see Scores and storage for merge semantics
- `js/led.js` = LED framebuffer, calibration, and hardware/WLED output
- `js/midi.js` = WebMIDI setup, selectors, and connection state wiring
- `js/midi-import.js` loads the [versioned webmscore package](../assets/vendor/webmscore/SOURCE.md) on demand for MIDI, MuseScore and Guitar Pro files. Only MIDI file imports apply the [concert-pitch adjustment](SCORES_AND_STORAGE.md#import-paths-and-source-identity) before saving MusicXML.
- `js/hand-assignment.js` = score-specific staff/voice performance roles, [written note and measure overrides](SCORES_AND_STORAGE.md#handvoice-roles), suggestions and persistence
- `js/hand-preview.js` = paused editor for a draft from `HandAssignment.beginPreview()`, temporary track and PDF views, and commit or cancel
- `js/hand-preview-notes.js` = maps rendered VexFlow noteheads to source notes for preview ink and isolation, rebinding after geometry refresh
- `js/instrument-visibility.js` combines the saved view with the instruments required by active hands. It adapts the [notation display](RENDERING_AND_TRANSPOSE.md#instrument-visibility) without changing score data, audio or grading.
- `js/transpose/transpose-engine.js` = MusicXML pitch/key transforms before rendering
- `js/transpose/transpose-ui.js` = transpose controls and reload/reset coordination
- `js/feedback-engine.js` owns matching, marker placement and shared hidden-note checks for grading, previews and PDF positions. It caches [indexed SVG notehead centers](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions) separately from the anchors used for matching and fallback.
- `js/score-ties.js` checks explicit MusicXML ties against the current OSMD source notes. A weak map links unambiguous cross-voice pairs for practice, preview, PDF guidance and output duration. Existing chains and engraving stay with OSMD. [Limits and regression cases](DEVELOPMENT.md#hidden-notes-and-cross-voice-ties)
- `js/score-tempo.js` checks OSMD 3 tempo expressions against numeric markings along the played route during the existing measure scan. A weak map stores only differing rates by score, measure and enrolled time. The original XML supplies repeat restrictions where unambiguous. The module never moves the cursor or schedules playback. [Tempo rules](PRACTICE_ENGINE.md#repeats-meter-ties-and-metronome)
- `js/score-rests.js` supplies `createScoreRenderer` with an `onXMLRead` hook. It preserves elapsed time for [verified hidden rests in extended bars](RENDERING_AND_TRANSPOSE.md#hidden-rests-in-extended-measures) in the renderer's input. It owns no score storage, timing or cursor state.
- `js/feedback-debug.js` = developer-only feedback diagnostics and sticky debug labels
- `js/trainer-core.js` = remaining trainer core and orchestration
- `index.html` links to the Full Guide from the Help header and Settings. `README.html` serves that guide and its PDF, controls, storage and audio chapters via `?guide=`. The separate `docs/LED-Setup.html` always opens LED setup. Both readers share `js/guide-view.js` and `assets/guide.css` for navigation, theme, tables and enlarged images. `js/quick-start-content.js` restricts rendering to six known Markdown files, uses bundled Marked and resolves links, images and downloads against each source. `js/toolbar-ui.js` loads the same module for both Quick start buttons. `quick-start.html` redirects to the README section. [Guide checks](DEVELOPMENT.md#player-guides-and-quick-start)
- `local-web-server.js` serves the optional local copy. After binding, `--open` opens the trainer on desktop or `/connection-info` on the Wi-Fi host. Both use the existing loopback origin. The Wi-Fi server sets `X-Piano-Trainer-WiFi` on the version response so Help can offer a link on the host. [Local QR generation](../connection-qr.js) encodes each LAN address with the bound port. Direct Node startup leaves the browser alone.
- `helper/server.js` = optional transport-only localhost WLED HTTP/DDP bridge
- `desktop-audiveris.js` owns the shared loopback guard, one-job limit and temporary file lifecycle for both converters. `desktop-homr.js` detects a separately installed CLI, reads page progress and checks for a single combined MusicXML export. [Distribution boundary](HOMR_DISTRIBUTION.md)
- `js/pdf-desktop-analysis.js` probes the two endpoints independently. **Create practice score (experimental)** offers a retry with the same prepared PDF and opens only a confirmed result. Retries start collapsed for a usable score and expanded on failure. `js/pdf-companion.js` keeps the original for **Back to PDF** and attachment. Only Audiveris supplies positions for scan review and the saved scan fingerprint. Both homr paths use normal score-based mapping.
- `js/pdf-browser-homr.js` renders the prepared PDF in PDF.js and transfers each PNG to a disposable same-origin worker. Browser conversion bypasses desktop submission. The worker verifies cached models against `checkpoints.js`. Cancellation terminates it and releases the PDF. `js/pdf-homr-pages.js` joins one-part page results in order and reports structural issues. [Reader sources and licenses](../assets/vendor/web-homr/credits.html). Manual imports and editing remain available without desktop converters.
- `js/pdf-written-beats.js` reads OSMD columns, written staff order and clefs for each unambiguous printed visit. `js/pdf-beat-placement.js` matches them against the five-line staves inside the box. `js/pdf-reading-pages.js` prepares matches and notehead widths for nearby pages and releases the grayscale data. Both guides and the graded horizontal markers share saved or matched centers. When those are unavailable, a short dashed beat marker indicates estimated timing. These display choices do not affect grades. Saved gaps suppress the vertical line. `js/pdf-xml-beats.js` checks tie-only columns separately. The companion draws a neutral marker outside the graded event lifecycle.
- `debug-overlay.js` = supplementary root diagnostic file; not loaded by the current app index. Do not assume it owns the production feedback debug layer.
- `style.css` and `index.html` = actual interface/layout/controls and static welcome content; toolbar code owns panel state rather than the entire markup

## Startup and integration boundaries

The loader registers a deployment-relative import map before preloading the versioned PDF entry point. Browser module imports resolve their own URLs, so the map applies the current version to the reader's dependencies, photo review and the app's on-demand Help module. Keep the import list current when adding a module. [Cache and upgrade checks](DEVELOPMENT.md#release-rehearsal)

1. The inline loader fetches the relative version manifest while parsing continues. It uses the embedded fallback on failure or a three-second timeout. CSS, Tone.js and OSMD can load in parallel. With the markup and prerequisites ready, dynamic classic scripts download in parallel and execute in insertion order using `async = false`.
2. State initializes storage and modules bind their controls directly. Both DOMContentLoaded and the window load event can precede app readiness. Browser tests and diagnostic frames await `window.__PT_READY__` after navigation.
3. Core constructs OSMD with `autoResize: false`, the Tone sampler and metronome, timing/visual state, and the remaining control listeners.
4. Core boot initializes virtual keys/LEDs, applies stored preferences, requests MIDI, renders output/status, applies the mode, and starts the animation-frame LED output loop. The library reads bundled demos on demand through score-drawer refresh without seeding browser storage.
5. Practice UI reads up to three recent entries via the [library catalog](SCORES_AND_STORAGE.md#library-schema) last-opened index. The preloaded PDF module executes after the classic scripts. The loader then reveals the controls and resolves the readiness promise. Opening Scores reads the catalog and presents up to 50 matching scores per page. Only a user selection starts a score. Sample loading starts on demand, including when a saved live monitoring route needs piano sound at boot.

Classic script declarations share a global lexical environment; not every top-level `const`/`let` is a property on `window`. Explicit `window.*` APIs coexist with global functions. Duplicate global function declarations can be replaced by later scripts: MIDI output helpers are an existing example. Script extraction/reordering therefore needs integration tests, not just independent syntax checks.

There is a web manifest but no registered service worker in the reviewed app scripts. Do not assume a complete offline/PWA caching architecture.

## Core navigation map

The core intentionally still spans several responsibilities. Use function names to locate the affected seam rather than extracting unrelated code during a feature fix.

| Area | Useful entry points | Detailed guide |
| --- | --- | --- |
| Mode/default/routing UI state | `getCurrentModeSettings`, `syncActiveHandStateFromMode`, `applyPersistedTrainerAndSettingsPreferences`, `applyModeSettings` | [Practice](PRACTICE_ENGINE.md), [Storage](SCORES_AND_STORAGE.md) |
| Audio/context/metronome | `applyToneLatencyProfileForMode`, `ensurePianoSamplerLoaded`, `scheduleMetronomeForPlaybackWindow`, `startWaitModeMetronome` | [MIDI/audio/LED](MIDI_AUDIO_LED.md) |
| Score/MXL lifecycle | `readScoreFile`, `extractMusicXmlFromMxl`, `getCanonicalMusicXmlForTranspose`, `getOsmdLoadPayload`, `loadScoreIntoApp`, `initSongUI` | [Scores](SCORES_AND_STORAGE.md) |
| Staff and hand resolution | `rebuildGlobalStaffIdentityMap`, `getResolvedStaffAssignmentIdFromNote`, `HandAssignment.roleForNote` | [Scores](SCORES_AND_STORAGE.md) |
| Preview/early input | `ensureLedPreviewTimelineBuilt`, `findSingleHandPracticeTimelineWindow`, `tryReserveSingleHandEarlyGrace`, `tryReserveRealtimeEarlyAttack`, `tryReserveRealtimeUpcomingHeldNote` | [Early input](PRACTICE_ENGINE.md#early-input-and-follow-me-waits) |
| Key/audio/output state | `triggerVirtualKey`, `renderVirtualKeyboard`, `schedulePlaybackForDestinations`, `startVisualSustains`, `clearVisuals` | [MIDI/audio/LED](MIDI_AUDIO_LED.md) |
| Transport/navigation | `startPlaybackFromToolbar`, `doCountInAndStart`, `stopPlaybackState`, `checkWaitModeAdvance`, `playbackLoop` | [Practice](PRACTICE_ENGINE.md) |
| Render/zoom/seek integration | `renderScoreAndRefreshGeometry`, resize handler, `applyZoom`, canvas click handler | [Rendering](RENDERING_AND_TRANSPOSE.md) |

## Data and event flow

1. A direct file or library entry supplies score data; converter formats become MusicXML through `MidiImport`.
2. `loadScoreIntoApp()` resets playback, keeps the original source, prepares current-source expression XML, selects the [Auto Beam fallback](RENDERING_AND_TRANSPOSE.md#auto-beam), loads OSMD, binds expression metadata synchronously to the new sheet, refreshes rendered geometry, and initializes hand assignment.
3. Ordinary MXL rendering uses the original compressed source. Separate XML supports assignment/transposition and expression metadata. Expression boundaries use the current XML or direct extraction from the current MXL, never converter-normalized or pre-transpose original XML; see [source identities](SCORES_AND_STORAGE.md#import-paths-and-source-identity). No extracted XML replaces the ordinary MXL render payload.
4. The OSMD 3.0.0 iterator supplies note events, measure visits and step tempos. Hand assignment resolves performance roles. The feedback engine builds expected-note groups and rendered-note anchors. The shared player range check accepts whole MIDI keys only. Fractional pitches stay engraved and have no grading, preview or LED target. Scheduled accompaniment can use any whole MIDI note from 0 through 127, independent of the selected keyboard size.
5. MIDI and virtual-key input pass through `triggerVirtualKey()` into matching, scoring, audio routing, and visual/LED state. Each early reservation can credit one target. [Queued MIDI in Wait and Follow](PRACTICE_ENGINE.md#queued-midi-in-wait-and-follow) can trigger a due transition before matching the new attack.
6. The trainer core advances the cursor according to practice mode, uses `PTTiming` for waits, and schedules audio/metronome/output cleanup. The [barline and ending corrections](PRACTICE_ENGINE.md#repeats-meter-ties-and-metronome) operate on OSMD's reader copy and playback metadata. They preserve the original source, score identity and scheduler.

## Hand assignment boundary

Display staff and clef remain owned by OSMD. `HandAssignment` resolves left/right/accompaniment/ignore roles by staff or part-scoped voice identity, with staff fallback. Assignment changes pause playback and rebuild transient matching/preview state. Do not infer performance hand solely from a note's current display staff or clef. See `PROJECT_CONTEXT.md` for defaults and persistence behavior.

## Persistence and external services

The companion PDF controller resets its reader when detaching pages and keeps the current score available for another attachment. For a saved companion, `ScoreLibrary.detachPdf` checks the entry and PDF fingerprint, updates the score and catalog, and releases the PDF only after its last reference in the same transaction.

- IndexedDB `pianoTrainerLibrary` stores scores, folders and shared PDF bytes. Each score owns its attachment name, boxes, note positions, marker visibility and visit mapping. When a measure box is removed, retained note positions carry their original PDF coordinates in `noteAnchors`. Older entries keep their positions inside the measure boxes. [Storage and backup formats](SCORES_AND_STORAGE.md)
- localStorage stores preferences, calibration, and content-fingerprinted hand assignments (legacy updater/starter keys remain unused). Settings backups and [library transfers](SCORES_AND_STORAGE.md#practice-data-in-library-transfers) share the same assignment validation rules.
- Storage is browser-origin-specific; changing hostname/port or browser creates a separate library/settings context. There is no automatic cloud sync.
- `led.js` sends HTTP JSON to WLED directly or uses the localhost helper for DDP. The helper owns transport, not practice decisions. LAN app hosting does not expose the helper.
- Cloudflare and Google Analytics use external scripts in `index.html`. The guides use local assets and still require a web server. External links need internet access.


## Timing module boundary

- `js/trainer-timing.js` is shared infrastructure for all practice modes
- It answers **how long** structural traversal should wait
- It must not directly move the cursor, render feedback, or update UI
- `trainer-core.js` remains the orchestrator that decides **when** each mode advances
- Realtime structural jumps should use current-measure remainder timing instead of first-note fallbacks or raw iterator deltas

## Why `trainer-core.js` stays together for now
The remaining file still owns the most timing-sensitive systems:
- playback scheduling
- repeat/jump traversal
- metronome behavior and drift fixes
- count-in handoff
- score render lifecycle coordination

Keeping those areas together is safer while playback/navigation behavior is still being stabilized.

Realtime uses an accumulated anchor with iterator-driven traversal and browser timers. Wait mode depends on satisfied input; Follow Me adapts remaining waits to player timing. A monotonic/hybrid scheduler was discussed historically but is not the current implementation or an authorized refactor.

## Fragile systems

- Feedback-note anchor positioning and resize stability
- Beam/layout rendering stability
- Playback repeat/jump timing
- Metronome sync and drift behavior
- LED shared frame pipeline

## Commenting standard
- Minimal HTML comments only when script order is non-obvious
- Short ownership header comments at the top of app JS files
- Targeted warning comments above fragile functions only
- Larger structure notes belong in `/docs`, not in `index.html`

## Debug rule
- `js/feedback-debug.js` is developer-only diagnostic tooling
- It must not own production feedback matching or anchor-placement rules

## Rename note
- `app.js` was renamed to `trainer-core.js` once the safer module boundaries were extracted
- The rename is organizational only; playback/rendering logic remains together on purpose

## First-run preferences

When displayed defaults differ from actual behavior, inspect persisted preference helpers and first-run seeding. A missing localStorage value must not accidentally become numeric zero when a nonzero default is intended.

