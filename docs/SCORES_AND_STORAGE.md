# Score loading, hand assignment, and storage

Sources: [score-library.js](../js/score-library.js), [scores-ui.js](../js/scores-ui.js), [midi-import.js](../js/midi-import.js), [hand-assignment.js](../js/hand-assignment.js), [trainer-state.js](../js/trainer-state.js), and score-loading functions in [trainer-core.js](../js/trainer-core.js).

## Lesson Bridge

Open the updated Piano Trainer tab in the same Chrome profile as Lesson Bridge. In the extension, choose **Send to → + Add**, select **Piano Trainer** and save the exact tab address with its port. Check the destination and files in Bridge, then choose **Send selected lesson**. Piano opens the incoming score immediately, replacing the current score without a confirmation dialog or setting.

Bridge uses the digital music formats below, with a limit of 12 MiB per file. MIDI supplies notes for practice. This transfer excludes recording links, video, audio, sync points, images, Trainer JSON and backups. Piano attaches a PDF after opening its score. A PDF sent on its own attaches to the open score. When no score is open, send a digital score with the PDF. Use **Save to Library** to keep the score and pages. Nothing plays automatically.

When a sender includes matching measure boxes and note positions with both files, the PDF opens ready to practice. You can check the cursor under **Scores → PDF → Edit note positions…**. Your saved corrections take priority. If the sender has no positions or the map doesn't match, use the usual [PDF setup](COMPANION_PDF.md).

## Save, copy and transfer music

Use **Scores → Save to Library** to keep the open score. [Back up your library and settings](../README.md#library-and-backups) before changing browsers or devices.

- **Active** marks the open score. Closing and reopening Scores returns to browsing and restores the ⋯ menu beside saved songs. **Manage folders** selects folders you created. If you only have the built-in views, start with **New Folder**.
- **Import to library…** adds several files to the selected folder and skips exact duplicates. **Demo Scores** stays separate until you save your own copy.
- Search by title or filename. **Select All** includes matches on every page.

### Keep separate editions

- Choose **⋯ → Make a copy** beside a saved song. The new entry appears in the same folder with a name such as *Study (Copy 1)*. Open it before editing. It starts with the saved PDF, markings and loop. You can rename, move, edit or delete either entry independently. Piano also copies hand assignments. **Save a copy** switches the open score to the new edition immediately. When you open older entries with identical music files, the oldest keeps the original settings and the others start with copies of those settings. Backups containing independent copies require a trainer with copy support. Earlier backups still import. Use **Download Trainer File** to transfer one edition.

### Import songs and resolve duplicates

- Open a Piano Trainer JSON file with **Scores → Open File** or drop it into the empty notation area. For one song, choose **Import and open** to save it and start practicing, or **Import** to leave the current score open. If you choose **Add as a copy**, the new copy opens. Collections and multiple JSON files use the library preview. Choose JSON files separately from music, PDFs and images.
- With **Import Library (Merge)**, select one or more Trainer Files or library backups. Use **Add files** or remove a file before importing. The preview checks each file and shows overlaps. Remove invalid files to continue. To restore a subset, choose **Choose songs and folders**, then **Deselect all** and search. A folder checkbox selects its entire folder. **Select matches** affects just the search results.
- **Destination** applies to new songs. Keep the original folders, choose Unfiled or an existing folder, or create a folder. A one-song file without history defaults to the open folder. **Advanced options** lets you map individual folders and exclude attached PDFs and markings, saved loops, or hand assignments. History can include unrelated songs and defaults on only for one complete backup with Everything selected.
- **Matching songs** sets a choice for all matches in the library and across selected files. Open **Review overlaps** to compare entries, preview names and change individual choices. Changing the batch choice resets individual choices. A title alone never identifies a match.
  - **Merge missing information** is the default. Keep the saved song or first selected version and fill missing details.
  - **Add as a copy** keeps both versions. The incoming song gets the first available name such as *Study (Copy 1)* or *Study (Copy 2)* in the import destination.
  - **Replace existing** asks for confirmation. It keeps the song in its folder and updates its title and included details where supplied. This can replace PDF markings, loops and hand assignments. Reopen the song after importing.
  - **Skip** ignores the matched song. Library history is a separate option. **Cancel** leaves the library unchanged.

### Export music

- Choose **Download Trainer File** in a saved song’s ⋯ menu for one JSON file. For a collection, use **Manage scores** or **Manage folders** and choose **Export**. Each download keeps the selected music, folder names, saved PDFs and markings, loops and hand assignments. Only **Backup Library** includes personal practice history. Restore with **Import Library (Merge)** in Piano Trainer.
- Use **⋯** beside a song to download its saved MusicXML or MXL. Keep the original file if you imported a different format. **Export folder** saves a portable library backup without practice history.
- If storage is unavailable, restore browser storage access and choose **Retry library** or reload. **Do not clear site data.** That can erase your scores. You can still open files and demos during the session.

## Import paths and source identity

Drop a digital score into the empty notation pane or use **Scores → Open File**. Once a score is open, drop a new score anywhere in the trainer to replace it, including over the PDF or the toolbar. Save any work you want to keep first. The new score opens with playback stopped and the previous PDF detached. Drop a PDF by itself to attach it to the open score. Confirm before replacing an existing PDF. Drop [one score together with its PDF](COMPANION_PDF.md#attach-your-own-pages) in either order to open both.

Keep media files and timing JSON out of the selection. The open guard covers digital score reads, conversion, saved-score lookup and rendering. An unsupported combination or unreadable score leaves the current score and PDF in place. If only the PDF fails, a hint appears and the new score stays open.

| Input | Path and stored data |
| --- | --- |
| `.json` | Piano Trainer Files and library backups open an import preview. A single song offers **Import and open**. Selecting a copy opens its independent library entry. |
| `.png`, `.jpg`, `.jpeg`, `.webp` | Open, attach, drop or paste images. [Prepare sheet music](COMPANION_PDF.md#photos-and-scans) makes one local PDF. Only that PDF goes through the normal attachment and backup flow. |
| `.pdf` | Open File, Open PDF or images or a drop into empty notation offers the original PDF or [selected passages](COMPANION_PDF.md#make-a-practice-sheet). In **Use this PDF**, attach to the current score, open matching music or confirm [browser or desktop conversion](COMPANION_PDF.md#if-you-only-have-a-piano-pdf). Only the chosen PDF follows the score into the library. |
| `.xml`, `.musicxml` | Text MusicXML. Detect UTF-16 from the byte order mark or the opening XML declaration bytes before reading text. |
| `.mxl` | Original compressed `ArrayBuffer`/binary payload for OSMD; separate XML extraction for assignment/transpose and current-source expression metadata |
| `.mid`, `.midi`, `.mscz`, `.mscx`, `.gp`, `.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gtp`, `.ptb` | `MidiImport.convertFileToScore()` lazily loads bundled webmscore and returns `.musicxml` text |

OSMD always receives the original MXL first. If OSMD rejects it as unreadable MusicXML and the archive's declared root is big-endian UTF-16, the importer retries with that exact root decoded directly. This recovery leaves the original archive in storage. An older plain XML entry saved with damaged text needs a fresh import from the original file.

Conversion runs locally with [webmscore 1.2.1](../assets/vendor/webmscore/SOURCE.md). Even a supported file can fail to convert. Check rhythms, hands and repeats against the original. MIDI files can lack the composer's engraving or hand assignments.

On new MIDI file imports only, the converter may write notes for a transposing instrument while retaining the concert key signature. The importer applies the part or staff’s MusicXML transposition interval once and stores the resulting concert pitches for piano practice. It leaves independent clef octave markings alone. Reopening the converted score uses the saved XML. The import change leaves live MIDI, existing library copies, direct MusicXML and original MXL rendering unchanged.

New MIDI conversions also record `piano-trainer-import` with value `midi` as a MusicXML miscellaneous field. This survives saving and reopening. The [PDF reader](../js/pdf-scan-hints.js) skips the converter’s invented page layout when looking for printed note positions. It can still match printed noteheads. OSMD retains the generated spacing. Older saved conversions have no marker. Import the original MIDI separately to use the new behavior and keep the old copy with its markings. The changed XML can have a different score identity.

For GP6 `.gpx` files, `js/gpx-pickup.js` reads the opening anacrusis flag and measures the longest written voice across parts before webmscore takes ownership of the file buffer. The importer trims converter padding to that length and numbers the implicit opening measure 0. If the source rhythm cannot be established, or trimming would remove a sounding note, the importer uses the ordinary conversion. A library entry stores the resulting MusicXML. Correcting an older conversion requires the original GPX.

`loadScoreIntoApp()` prepares original and render sources, loads OSMD and binds expression metadata. When replacing a score, it keeps the live renderer until the new sheet can be engraved at the destination width. A load or engraving failure leaves the prior iterator, results and PDF available. Successful replacement stops old playback and resets speed to 100% unless preserving transpose state. The loader initializes the score UI and assignments, resets the cursor, invalidates preview, and updates current-score metadata. It restores [saved score loops](#saved-score-loops) after initializing the score identity. A library open also updates its recent-open timestamp.

Canonical MXL XML preparation for assignment/transpose reads ZIP entries and container metadata, supports stored/deflated entries through `DecompressionStream`, and falls back to converter export if needed. This fallback supports assignment/transposition only; ordinary OSMD rendering still uses original MXL. If canonical XML cannot be obtained, ordinary rendering may work while voice metadata/transpose are limited. See the review for empty-source assignment identity risk.

For plain MusicXML that declares the two numbered grand-staff clefs in consecutive opening attribute blocks, the loader combines those simple opening instructions in a render copy and puts the clefs in staff order. This handles PlayScore exports such as «Лирика». Library bytes and hand-assignment identity use the original source.

Expression metadata has a narrower source rule than canonical assignment/transpose XML: use the exact current render-source XML text, or directly extract the current MXL without a converter fallback. This preparation finishes before `osmd.load()`; `ScoreExpression.bindSource()` then binds synchronously to the newly loaded sheet before rendering/UI initialization. It never uses pre-transpose original XML in place of the current source and never substitutes XML for the ordinary MXL render payload. Invalid or unavailable source metadata leaves the relevant part on parsed OSMD expressions. Bindings are in-memory per-sheet caches, with no library, settings or backup schema change. See [expression rules](MIDI_AUDIO_LED.md#optional-expressive-score-playback).

Direct Open is temporary. Add File(s) uses the selected user folder, or Unfiled from All Scores/Unfiled/Demo Scores, without opening every score. It reports per-file progress, skips exact saved-content duplicates (including within the same batch), continues after read/conversion/storage failures, and lists added/already-saved/failed totals with filenames and errors. Added means stored, not a guarantee that every score will render. Conflicting library controls are disabled until completion; successful earlier writes remain if a later file fails.

The Current score area identifies the loaded score independently of search/folder selection. It shows Saved, Demo (not saved), or Not saved to library. Equality uses exact XML text or binary bytes, never filenames or converter-normalized MXL. Existing duplicates and starter copies are not removed. A retained library ID alone is insufficient after transposition.

**Save to Library** creates a new record only if the exact current music is not already saved. **Save a copy** creates a separate record. Title and folder selection for new entries use modal dialogs with cancellation. The save captures the current score and attachment before opening the dialogs.

When attaching a PDF, an exact match to the open library entry takes precedence. If you opened a file directly and several library copies match its music, choose the destination by folder, title and existing PDF. **Replace PDF** replaces the named entry’s PDF, markings and repeat assignments. **Save a copy** preserves the existing edition. Cancel or Escape leaves the library unchanged. The write transaction rechecks the selected entry and rejects the update if its music, title, folder or PDF data changed while the dialog was open. This confirmation applies to manual saves. The [existing autosave for markings on a bound PDF](COMPANION_PDF.md#save-and-reopen-a-marked-pdf) continues during editing.

Transpose starts from `currentScoreOriginalData` every time. Saving the current transposed score stores the transformed data; reopening that saved record treats it as its own source. The record does not retain a separate full original/transpose history. See [Rendering and transpose](RENDERING_AND_TRANSPOSE.md).

## Library schema

The `pianoTrainerLibrary` database upgrades in place to schema version 3. The first open builds the catalog one score at a time in the upgrade transaction. Large libraries can take longer on this first open. If an older tab blocks the upgrade, close it and retry. IDs use `crypto.randomUUID()` when available, with a timestamp/random fallback.

| Store | Fields | Indexes |
| --- | --- | --- |
| `folders` | `id`, `name`, `createdAt`, `updatedAt` | `by_name` |
| `catalog` | ID, title, folder, filename/type, updated and last-opened dates, source comparison key | `by_lastOpenedAt` |
| `scores` | Score identity, title, folder, filename/type, raw data, timestamps and optional `pdf` descriptor (hash, filename, page count, measure boxes, saved note positions, marker visibility including optional `showAutomaticNotes` and visit mapping) | `by_folderId`, `by_lastOpenedAt`, `by_title`, `pdfHash` |
| `pdfs` | Content hash and original PDF bytes | Primary key `hash` |

The library checks byte equality when reusing a hash. Replacing a PDF or deleting scores checks remaining references in the same write transaction. Mapping edits check the attachment hash and update the score and catalog together. **Backup Library** waits for pending marking saves and warns if unsaved PDF changes would be omitted. Cancel and use **Save to Library** to include them.

`ScoreLibrary.transaction()` owns IndexedDB transaction completion/errors. It preserves the original request failure and waits for abort/rollback before reporting failure; failed database opens may be retried. Keep asynchronous work such as conversion outside an active write transaction; queue IDB requests through the existing transaction pattern.

Recent scores use a descending cursor over the catalog's `by_lastOpenedAt` index. Opening a recent entry reads the current record by ID through the same guarded loader used in Scores. Legacy entries check catalog metadata for duplicates and compare only matching sources. The drawer sorts folders and catalog entries. The source key narrows saved-status candidates for exact comparison. Searching reads uncached sources in batches of 50 within the selected folder to include embedded titles. Keep catalog writes and deletes in the same transaction as their scores. Backups omit the derived catalog and rebuild its entries on import.

Resizing rebuilds the lists only when the open drawer crosses the 900-pixel layout breakpoint. UI folder IDs `__all__` and `__unfiled__` represent views. Real unfiled records have `folderId: null`.

Scores displays up to 50 songs at a time. **Previous**, **Next** and the range selector switch pages without another database read. Changing the search or folder starts at the first page. **Manage scores** keeps selections across pages. **Select All** applies to every matching score in the folder, including matches on other pages. Its count shows the scope when results span pages. **Manage folders** keeps the selected row in view while you choose individual entries. Multi-select move/delete and folder-with-scores deletion are explicit operations. Ordinary `deleteFolder()` requires an empty folder.

The **Demo Scores** folder reads [five scores](VENDOR_INVENTORY.md#starter-scores) from `assets/Starter_Scores.json` once per session. **Save to Library** creates an editable copy. Only saved copies appear in All Scores and backups. Changing the demo list leaves preexisting starter folders, scores and settings alone. See the [listening guide](MIDI_AUDIO_LED.md#expression-comparison-demo) for the Expressive Playback Demo.

Each bundled score has a stable numeric `demoId`. Its runtime ID is `__demo_` followed by that number. Never reuse a retired number. The fallback for earlier packs is the previous array index. This is separate from the backup record ID and the content fingerprint used for hand assignments.

Search filters the active folder by saved title, filename, and embedded MusicXML work/movement titles, case-insensitively. `scores-ui.js` extracts embedded titles for the active folder on demand when you enter a search and caches them for the session. Failed metadata extraction falls back to title/filename search and never prevents opening the original MXL. No stored title or raw data is rewritten.

Song menus download saved MusicXML or MXL. Folder exports include the selected folder, its scores and their referenced PDFs. Download Trainer File and both selection toolbars use the folder export rules for related PDFs and practice data. All exports use the same merge preview.

## Practice history

The newest 50 [completed MIDI attempts](UI_CONTROLS.md#practice-history) across all scores share the localStorage key `pts.practiceHistory.v1` on this browser origin. New summaries include the original score fingerprint when available, practiced hands and up to three final review measure numbers after grading corrections. The recorder assigns an attempt UUID when the browser supports it. No raw notes, MIDI events, recordings or score files are stored in history. Clearing history leaves the library, recent scores and saved loops intact.

Malformed entries are ignored. If access is denied or a write fails, new results stay in this tab's memory until reload or close. The section warns when changes are temporary. If deletion is blocked, earlier saved entries can reappear when storage is accessible again.

## Backups and restore semantics

| Backup | Format | Restore behavior |
| --- | --- | --- |
| Score library | Version 1 for score-only exports. Version 2 adds per-score PDF descriptors and a `pdfs` array with one base64 payload per referenced hash. | Version 3 adds independent copies. All versions use the identity-aware merge preview. Matched scores receive missing PDFs and preserve existing attachments. |
| Settings | `{version: 1, exportedAt, appVersion, settings}`; supported localStorage values, hand assignments and saved score loops | Snapshots affected keys, writes supported entries and removes omitted resettable preferences, sets the first-run marker, and reloads only on success. Attempts rollback on failure. Web Storage cannot guarantee atomicity if access is revoked during rollback. Existing score-specific entries absent from the backup remain. |
| LED calibration | Dedicated calibration JSON export/import in `led.js` | Applies calibration separately from songs; inspect calibration validation when changing its format. |

Both a library backup and settings backup are needed for a fuller move to a new browser/origin. Neither is a backup of source code, releases, or external analytics. Library backups validate version, unique IDs, folder references, metadata and text/binary payload structure before any write. Unsupported versions or malformed records reject the entire import. Settings backup validation follows the separate rules below.

### Practice data in library transfers

All three library versions support an optional `practice` section. Full backups and folder exports include saved loops and hand assignments for the exported music. Each `handAssignments` entry contains a score ID, its source identity and the saved assignment object, including staff and voice roles, mode, accompaniment and any [note or measure overrides](#handvoice-roles). Settings backups independently include all saved loops and assignments, even for scores outside the library.

Only a full backup includes up to 50 personal practice summaries across all scores, including completed attempts pending a deferred write. These can include titles from outside the library.

On import, Piano recomputes each referenced score's identity from its original source, including extracted MXL XML when available. It checks the supplied identity, validates loop bounds and applies the settings backup rules to assignments. Version 3 preserves copy identities for separate loops and assignments. Older identical entries separate on first open. With Merge, a local assignment wins as a whole, including its overrides. A local loop wins even when disabled. Reopen the score to use restored preferences.

To restore the entire song including hands, choose **Replace existing** in **Review overlaps** and confirm. To restore only missing hands through Merge, choose **Practice → Hand assignment → Preview/Edit → Reset hands → Done**, then **Scores → Library backup & restore → Import Library (Merge)** and reopen the score. Reset removes the assignment for that edition, even if the saved choices already matched the defaults. Loops, history and other scores' assignments stay intact. Making new hand choices before importing saves a new local assignment that takes priority again.

The merge preview counts additions, local preferences kept and skipped records. After the score transaction succeeds, the importer checks local data again, adds missing preferences, applies confirmed replacements and merges validated summaries by exact equality, keeping the newest 50. Different attempt IDs or timestamps preserve identical performances. History refreshes immediately. Malformed optional records are skipped. If storage fails, the report identifies skipped loops or assignments and session-only history. A successful library import stands. Older backups without assignments leave local assignments alone.

### Settings backup validation and compatibility

`validateSettingsBackupPayload()` is pure: it validates the entire payload before the importer touches either preference store. Supported inputs are the exported numeric `version: 1` wrapper, an older unversioned `{settings: {...}}` wrapper, and an older flat settings map. An explicit unsupported/non-numeric version, malformed wrapper, empty/unknown-only payload or malformed supported value rejects the whole import. Informational export/app-version metadata does not control compatibility. A library backup is not a settings backup.

Global values are checked against the supported enums and integer, boolean and text types. Older numeric strings and typed primitives normalize to storage strings. Legacy null entries count as absent. Unknown/obsolete keys are ignored and never written. Valid integers outside a setting’s current range are saved at the nearest limit without a warning. For example, a score zoom of 200% from v1.0.7 imports as 150%. LED calibration must be JSON object text mapping MIDI notes 0–127 to integer offsets, which clamp to −40 through 40. Out-of-range MIDI note identities and malformed values reject the whole backup. Fingerprinted hand assignments must be JSON object text with supported staff/voice modes, roles, positive staff IDs, paired part/voice identities and a boolean accompaniment flag when present. Optional assignment fields remain supported for older data.

Successful import retains the established replacement policy: resettable global preferences missing from the backup are removed, while unrelated keys, starter markers and hand assignments absent from the backup remain. Scores/folders are never accessed by settings import. Validation errors cause zero writes; storage failures during commit use the existing snapshot/rollback path, with an explicit warning if rollback itself fails. File read/parse failures do not import or reload. Export keeps version 1 and preserves stored values; it is not a repair operation for malformed saved preferences. See [isolated validation checks](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#settings-backup-validation-checks).

### Saved score loops

The app remembers the Loop switch and measure range for each original score. Turning Loop off keeps the selected measures. Reopening a score with Loop enabled moves the cursor to the saved start. A score without a saved loop opens with Loop off and the full range selected.

While trying a [review loop](UI_CONTROLS.md#menu-organization-and-status), range edits and switch changes remain temporary until **Save this loop**. Both backup types read the persisted preference. The range recorded in a completed attempt describes that performance and never sets a saved loop on restore.

Saved loops use the same content fingerprint as hand assignments, so renames and temporary transposition keep the same loop. Independent copies have separate loop keys. Settings backups include the enabled flag and ordered positive bounds. An older backup or Reset Settings leaves existing score-local loops in place.

### Library merge identity and preview

Version-1 library and folder backups remain supported. Imported entries retain their incoming ID when available. Collisions allocate a fresh local ID. Optional `mergeIds` arrays record source identities on folders and scores, including explicit associations with older imports. Export carries these arrays forward. Save a copy creates a new independent identity.

Matching reserves exact IDs first, then remembered identities, one-to-one. Import matches exact stored music and prefers known identities. A unique original with identical music can also match across files. Explicit copy identities stay separate. With Merge, a match can gain import identities and a missing PDF attachment. It keeps its local title, folder placement, timestamps, music and any existing PDF edits. Known identities with different music become separate versions. Their source identity is remembered for subsequent imports.

Ambiguous older imports that regenerated IDs cannot be linked with certainty. Exact content, title, filename, file type and resolved folder identify possible matches. The preview defaults to Keep separate, with an explicit Use existing entry option; that choice is remembered. A reused folder is matched by identity first, otherwise a unique case-insensitive trimmed name can be suggested. Users can keep a suggested folder separate instead. Ambiguous names and multiple distinct same-name incoming folders are not collapsed; empty folders are retained.

Identity, folder-name and score-metadata indexes narrow candidate searches. Exact content comparison and one-to-one reservation still decide matches. Preview totals update as choices change. Cancel/Escape writes nothing. Score comparison preserves the original MXL bytes and XML text. Commit rechecks both stores against the preview snapshot inside a single read/write transaction. Intervening edits require a fresh preview. Failed writes abort all folder, score and association changes. Library import leaves global settings and demos alone. See [practice data in library transfers](#practice-data-in-library-transfers) for score-specific preferences.

Use disposable data and backups for restore/deletion tests. Never clear the user's browser storage for routine debugging.

## Preferences and lifecycle

`RESETTABLE_PREFERENCE_KEYS` is the canonical global settings allowlist. Key families cover device IDs/names/channels, piano size, audio/MIDI routing, volumes, UI display, debug, LED transport/brightness/calibration, and trainer/metronome options. The display preference `pt_keyboardSize` accepts `fit` (default) or `large`. It leaves the physical piano range unchanged and can be omitted in older backups.

- `seedFirstRunDefaults()` uses `pt_firstRunInit_20260321`; imports set the persistent first-run marker; the legacy session skip marker remains readable for compatibility.
- Input velocity and live low-latency monitoring are explicitly forced on at startup, even though legacy storage keys exist.
- Per-mode practice/playback hand choices live in `AppState.modeSettings`; old corresponding storage keys remain in the backup/reset list but are not used by current change handlers/startup restoration.
- Hand assignments use dynamic `pt_handAssignment_v1_<32 hex characters>` keys. They are included in settings export/import, but not the resettable global-preference list.
- [Staff-specific dynamics](MIDI_AUDIO_LED.md#optional-expressive-score-playback) use `pt_staffDynamics_v1_<32 hex characters>` with the same identity. Transposition keeps the original preference. Library copies have independent keys. Settings backups carry these boolean choices, which survive a global settings reset. A missing value defaults to off.
- [Visible tracks](UI_CONTROLS.md#display-and-practice-controls) uses the same score identity under `pt_visibleInstruments_v1_<32 hex characters>`. Settings backups retain the mode and zero-based Custom indices. Earlier checkbox-only selections open as Custom. Missing or invalid preferences default to Practice tracks only. Active practice instruments always appear.
- Legacy starter-import and updater keys remain untouched but are no longer consumed. `pt_appearance` is included in settings backup/reset. Reset Settings is not a full wipe of the origin.
- All app preference access uses `appLocalStorage`/`appSessionStorage` from `storage.js`. Blocked getters, reads or writes produce a dismissible warning and session-only values. After a failure, writes remain in memory until reload; readable saved values remain available and no deferred defaults are flushed to disk. First-run defaults fill missing keys only. Settings export refuses incomplete/session-only data; import/reset reject unavailable storage and report failed rollback explicitly. Restore browser access and reload rather than clearing site data.
- IndexedDB remains a persistent-only library: failures never become an empty replacement database or a fake successful save. The drawer offers Retry library and bundled demos; direct Open File remains available. Saved status is unknown while reads fail, and a failed recent-open timestamp does not prevent score rendering.

There is no cross-origin/browser/device cloud sync. Hostname, scheme, and port define storage identity. A different Live Server port can appear to lose songs while leaving them in the previous origin.

## Hand/voice roles

`HandAssignment.initialize()` matches score-partwise XML parts to OSMD instruments and builds global staff identities. It defaults a unique recognized two-staff piano part to RH/LH when available, otherwise the first two staves; extras default to Ignore. Piano recognition uses the part name or MIDI program 1–8.

Voice keys combine part ID and XML voice ID. Only voices unambiguously matched to OSMD within their part appear as selectable voice mappings. Voice mode falls back to staff roles for unmapped or unavailable voices.

[Preview/Edit](UI_CONTROLS.md#hand-preview) stores optional left or right hand exceptions under `overrides` in the existing score-specific assignment. A note choice wins over a measure choice, followed by the active voice assignment and then the staff. Local overrides apply in both modes. A measure key is a JSON array of part ID, voice ID and zero-based written measure index. A note key appends the zero-based attack index within that voice and measure. These indices use written source order so a repeated passage, zoom or temporary transposition keeps the same identifiers. Tied continuations use the attack's identifier. Local editing requires a matched voice and playable source attack.

[OSMD 3.0.0](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/OSMD3_RESULTS.md#compatibility-and-coverage) can split a cross-staff chord into separate entries in staff order. For indexing saved choices, `writtenVoiceOrder()` reconstructs the XML staff sequence on a temporary list when part, measure count, voice, attack count, chord boundaries and staff membership agree. Otherwise it retains the renderer order. The score, iterator, storage keys and backup format are unchanged. Check ambiguous split chords against a saved 1.9.7 assignment before relying on their indices.

The settings backup validator accepts these optional keys and rejects malformed identities or hands before writing. Older settings without overrides still work. The music file and score library entry stay unchanged.

- **Staff** offers **Use suggested voices** when a voice crosses between roles and one hand’s staff carries at least 90% of its pitches, with at least 8 notes on that staff. Accepting the [Practice notice](UI_CONTROLS.md#display-and-practice-controls) applies those strong suggestions to unassigned voices, runs **Fill from staff** on the remainder, saves once and opens the voice list for review.
- **Voice → Fill from staff** appears when a voice set to **Follow staff** has more than half of its written pitches on one staff assigned to a hand. It uses that staff’s current hand, even for short voices. The count excludes hidden pitches, cue notes and grace notes. Even splits, voices without a majority, and those whose main staff is set to Accompaniment or Ignore stay on **Follow staff**.
- Both steps preserve explicit choices, including Ignore and Accompaniment. **Undo fill** reverses only the additional majority assignments, leaving any strong suggestions and manual choices in place. It appears only when Fill changed something and lasts until another assignment edit or score load. To reconsider a saved choice, set that voice back to **Follow staff**.

Roles are left, right, accompaniment, or ignore. Accompaniment has a separate enable flag and uses the Other audio/MIDI routing bucket. A visible mute hint can offer to enable local accompaniment output. Role changes pause active playback, clear pending audio/visuals/reservations, invalidate preview, and rebuild the current group.

The persistence fingerprint is a deterministic identity hash, not a security hash or filename ID. Valid canonical MusicXML keeps its existing fingerprint unchanged. Whitespace/converter output changes can change it; identical XML can share assignments.

When canonical XML is missing, blank or malformed, identity falls back to the original source contents passed by `loadScoreIntoApp()`. Text and binary inputs have separate hash prefixes, distinct from canonical XML; Blob/File, ArrayBuffer and byte-view inputs resolve to their exact bytes (respecting view bounds). Names and library IDs do not affect identity. Identical source copies share assignments, while changed contents get a different identity. The original source is used across transpose operations; OSMD still receives the original MXL render payload without converter substitution.

Fallback permits staff assignments, with a notice that voice metadata is unavailable. If no usable source exists or it cannot be read, assignments are temporary for that load and do not read/write a shared identity. The historical empty-XML entry is neither read, migrated nor deleted because its owner cannot be determined. Fallback and canonical-XML assignments remain separate: when extraction succeeds again, the normal XML identity takes precedence rather than guessing a staff/voice migration. Repacking an MXL can change its raw-byte identity even if the music is unchanged.

Fallback keys retain the `pt_handAssignment_v1_<32 hex characters>` format, so current settings export/import includes them without a schema/version change. See [identity regression checks](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#hand-assignment-identity-checks).

## Before changing this subsystem

Check existing backup compatibility, repeat imports and intentional copies, starter markers, source/original identity, transpose reset, and score-local assignments. For migrations, define behavior for old payloads and storage failure before changing schema versions. See [Development](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md) and [the GitHub review](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/CODE_REVIEW_2026-10-20.md).
