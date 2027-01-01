# Piano Trainer Studio to-do list

Reconciled October 30, 2026 against current source and the [change history](CHANGELOG.md). This is an outstanding-work list, not a list of known failures. An unchecked test means evidence is still needed. Recording an item does not authorize implementation; follow [AGENTS.md](../AGENTS.md).

## Loop navigation

- [x] Chrome verified Musette in D measures 7–8 return to 7, plus repeats, alternate endings, D.S. al Coda, D.C. al Fine and disabling Loop at a pending repeat. [Route regression](../tests/score-navigation-browser.cjs)
- [ ] Owner acceptance for [issue #34](https://github.com/ztbishop/piano-trainer-studio/issues/34). Replay Musette in D measures 7–8 with a physical MIDI piano and confirm the loop returns to measure 7. Check count-in and audible timing on a score with alternate endings or a coda. [Chrome route regression](../tests/score-navigation-browser.cjs)

## Score appearance

- [x] Remove the redundant mobile score padding. [Chrome measurements](DEVELOPMENT.md#notation-layout-checks) confirmed the extra 24 px of horizontal scrolling is gone on scores that fit.

- [x] Restore Dark mode contrast for notation and TAB, including titles, part names, directions and ties. The [score appearance check](../tests/score-appearance-browser.cjs) covers the inherited fill regression. Chrome also verified both *Clair de lune* MXL editions and the guitar score below at phone and desktop widths. With violin and piano visible, all 4,084 black fills became light at 1410 px and the SVG paths stayed unchanged.

- [x] Match [fret backgrounds](RENDERING_AND_TRANSPOSE.md#appearance) to the score and use light digits in Dark. In Chrome at 390 and 1440 px, all 329 fret numbers in *All The Things You Are – Essentials* stayed in place across Light, Soft Light and Dark.
- [x] Lighten the TAB clef, measure numbers and time signatures in Dark and match the fret backgrounds to the highlighted bar. [TAB browser checks](../tests/tab-grading-browser.cjs) cover theme changes and moving and clearing the highlight. Verified all 42 measures of the same score at 390 and 1440 px.
- [ ] Deferred TAB cursor offset. In Chrome at 1280 px and 100% zoom, the cursor center was 10.3 px to the right of the first fret number in measure 1. Preserve [native cursor geometry](RENDERING_AND_TRANSPOSE.md#score-cursor-appearance).

## PDF note positions

- [x] Undo individual edits across measures and keep the missing count visible while scrolling. [Review checks](../tests/pdf-highlight-review-browser.cjs) · [Auto-advance checks](../tests/pdf-marker-controls-browser.cjs)

## PDF repeat corrections

- [x] Separate the digital and PDF measure ranges with a vertical divider on wide screens. Inspected the [Chrome preview](../tests/companion-pdf-browser.cjs) at 1160 and 390 pixels. The stacked controls omit the divider.
- [x] Preview both ranges above a temporary split view, select the starting PDF box by clicking, restore the previous view on Done and open note positions from Mark measures. [Browser checks](../tests/companion-pdf-browser.cjs)
- [x] Add **Correct repeats and endings…** to both entry points, show when to use it, shift subsequent measures and allow editing, removing and restoring assignments. [Guide](COMPANION_PDF.md#repeats-and-endings) · [Regression checks](DEVELOPMENT.md#correcting-pdf-repeats)
- [ ] Player acceptance on a personal arrangement with alternate endings and previously placed notes. Verify the correct PDF bar on each pass and check the precise cursor wherever digital measures changed.

## PDF and image excerpts · 2026-12-19

- [x] Clarify opening, pairing and [conversion results](COMPANION_PDF.md#if-you-only-have-a-piano-pdf). Chrome checked menu order, screenshot instructions, the paid export notice, the [non-music exclusion hint](../tests/homr-browser.cjs), collapsed and expanded retries, recovery and all three converters. [Verification](DEVELOPMENT.md#practice-sheet-checks) · [Guitar handoff](AUDIVERIS_GUITAR_HANDOFF.md#menus-and-review-behavior-to-carry-over)
- [x] Prepare a sheet in Piano Trainer before choosing a playable score. [Chrome and Audiveris checks](DEVELOPMENT.md#practice-sheet-checks) cover the PDF picker, multiple areas, clipboard images, layout, download and pairing.
- [x] Suggest passages, match Auto staff sizes, resume a book, export for manual conversion and blank regions for a single Audiveris request. [Test coverage and limitations](DEVELOPMENT.md#practice-sheet-checks)
- [x] Replace the generic file picker shortcut with named **Recent PDFs** and **Favorites**. Automatically retain five unstarred source PDFs and restore per-book page and zoom. [Player guide](COMPANION_PDF.md#make-a-practice-sheet) · [Restart and eviction checks](DEVELOPMENT.md#practice-sheet-checks)
- [x] Hide **Attach PDF or images…** in Piano Trainer until a score is ready. Keep the direct shortcut and **Detach** with a score open. [Menu checks](DEVELOPMENT.md#pdf-placement-and-menu-checks)
- [ ] **Guitar Trainer port** — mirror Piano Trainer’s PDF menu. Hide **Attach PDF or images…** when no score is loaded, show the shortcut with a playable score, and switch to **Detach** when pages are attached. Keep **Open PDF or images…** available throughout. Check keyboard access and narrow screens.
- [ ] Owner acceptance with a real method book, a physical tablet and native clipboard permissions. Check dense passages, short screenshots and memory on a large scan. [Player guide](COMPANION_PDF.md#make-a-practice-sheet)
- [ ] After Piano acceptance, port the shared editor to Guitar Trainer. Check standard notation, six-line TAB and combined systems before enabling suggestions there. [Editor handoff and embedded TAB checks](AUDIVERIS_GUITAR_HANDOFF.md#practice-sheet-editor)
- [x] Compare recognition engines outside the trainers. In nine Faber excerpts, desktop homr matched 685/712 pitched attacks by measure and beat, Audiveris 661/712. Audiveris won on French Dance (69/69 vs 55/69 for both homr builds). The isolated Chrome trial rendered nine assembled scores in OSMD. K397 required a page 3 retry at 200 DPI after the 300 DPI scan produced incompatible parts. Its 111 measures still had 83 missing and 37 extra attacks. Keep third-party uploads manual.
- [x] Integrate the separately installed official homr CLI for Desktop alongside Audiveris. [Installer, launcher and Chrome checks](DEVELOPMENT.md#practice-sheet-checks) cover version detection, converter selection, failure recovery and attaching the original PDF. Keep Audiveris-specific highlights separate.
- [ ] Confirm Mac setup on a real Mac and qualify newer official releases before changing the tested default. Check the [conversion workflow](COMPANION_PDF.md#if-you-only-have-a-piano-pdf) with the owner before the [Guitar port](AUDIVERIS_GUITAR_HANDOFF.md#recognition-options-for-the-planned-port).
- [x] [Match the 21 browser trial files and 12 locked Rust dependency archives](HOMR_DISTRIBUTION.md#what-was-verified) to their sources. This confirms artifact identity only.
- [x] Integrate experimental browser homr in Piano with [licenses and source](../assets/vendor/web-homr/credits.html). Chrome under a simulated static HTTPS subdirectory opened the 8-measure sample and two-page 32-measure Faber score, retained both PDFs, reused cached models on reload and removed the dedicated cache. [Tests](../tests/web-homr-browser.cjs) also passed whole and ranged downloads, rejection of a corrupted cache entry, page-boundary checks, simulated lower-resolution retry and failure without a partial score.
- [ ] Before future [browser updates](HOMR_DISTRIBUTION.md#proposed-web-release-and-updates), revisit training provenance, independently rebuild the reader and test version rollover and rollback. Check physical tablets, actual host headers and bandwidth, storage eviction and octave errors that structural warnings miss. Keep [muted notes](AUDIVERIS_GUITAR_HANDOFF.md#recognition-options-for-the-planned-port) review-only.
- [ ] Consider preparing several exercises in one session after the single-sheet workflow has been tested on real books.
- [ ] **Deferred beyond the Guitar port · WebGPU acceleration.** Keep [browser homr](../js/pdf-browser-homr.js) on CPU by default. If revisited, benchmark opt-in GPU recognition against cached CPU runs on the same PDFs. Compare pitch, beat, hand, memory and elapsed time across Windows, macOS, Android and iPadOS. Check recovery on CPU when the GPU is unavailable or fails mid-scan.

## Help and Quick start · 2026-12-19

- [x] Show **Full Guide** at the top of Help, introduce all three modes and formats, and keep the [first four notes](../README.md#read-the-feedback) with the screenshot. [Guide checks](DEVELOPMENT.md#player-guides-and-quick-start)

## Scores toolbar · 2026-12-18

- [x] Group PDF with Open File and keep the save actions together before Library backup & restore. [Change record](CHANGELOG.md#december-18-2026--scores-toolbar)

## Direct PDF row splits · 2026-12-18

- [x] Draw multiple rows in **Mark measures**, then split or join boxes directly across pages with immediate progress feedback. Chrome passed the [PDF row repair checks](DEVELOPMENT.md#pdf-row-repair) at 390 and 1100 pixels, including renumbering and reopening saved boxes and notes.
- [ ] Check touch placement on a physical narrow screen and confirm the edited PDF reopens on the owner's device.

## Lesson Bridge · 2026-12-17

- [x] Receive optional [PDF positions](LESSON_BRIDGE.md) with both files. [Simulated Chrome sends](../tests/lesson-bridge-browser.cjs) covered fallback, manual edits and the 175-step Clair de Lune Wait run.
- [ ] Once the separate sender supports the capability, check a real send to the updated tab and a legacy receiver with the [sender checklist](LESSON_BRIDGE.md#sender-handoff).
- [x] [Open a digital score and optional PDF automatically](SCORES_AND_STORAGE.md#lesson-bridge) without a confirmation or setting. Verified in disposable Chrome with the unpacked extension.
- [x] Check that Lesson Bridge loads after the trainer core on [all tested hosting paths](../tests/hosting-paths.cjs) and exactly once under a [nested URL in Chrome](../tests/startup-browser.cjs).
- [ ] Confirm the saved URL and automatic import in the owner's regular Chrome profile. Hosted acceptance requires a separate deployment.

## Library transfers · 2026-12-17

- [x] Open Manage folders even with no custom folders. Check that Cancel stays on the same line after Select All. Verified in Chrome.
- [x] Show score and folder selection totals, explain empty score views and count affected scores before bulk folder deletion. See [drawer checks](DEV_NOTES.md).
- [x] Keep folder highlights visible under the pointer and show the active song during selection. Restore saved-song actions on reopening. Explain Manage folders when only system views exist. Checked in isolated Chrome.
- [ ] Confirm these controls in the owner’s normal Piano Trainer library, especially the saved-song menu across folders.
- [x] **Phase 1. Flexible exports.** Download Trainer File below the saved music download, Export beside score and folder selection actions, and one compatible JSON per selection. Include saved attachments, markings, loops and hand assignments. Keep personal history exclusive to full backups. Verify with the owner's own marked scores on another device.
- [x] **Phase 2. Import preview.** Accept multiple compatible JSON files together. Validate each, allow adding or removing files, explain invalid files and flag overlaps within and across files and the library before writing. Default to everything with optional searchable folder and song checkboxes. Preview totals, include dependencies and preserve locations of existing matches. Keep original folders by default, prefer the current folder for individual files and offer Unfiled, existing or new destinations. Allow advanced per-folder mapping and optional PDF/markings, loops, hands and history. Default history on only for a full personal restore.
- [ ] Check Phase 2 with personal backups on a second device. Confirm selected PDF markings and hand assignments after reopening.
- [x] **Phase 3. Independent song copies.** Give each copy its own title, folder, PDF, markings, loop and hand assignments. Preserve old libraries and backups. Audit content-based lookups before allowing independent edits. Test editing and deleting one copy without affecting another.
- [ ] Try an independent copy of a personal song. Change its loop and hands, reopen both entries and check the original.
- [x] **Phase 4. Conflict management.** Explain differences and offer merge missing information by default, add as a copy (Copy 1, Copy 2…), confirmed replacement or skip. Allow a batch default and per-song overrides. Never replace on title alone.
- [ ] Check Phase 4 using a spare library and a personal backup. Verify numbered copies and reopen a replaced song to check hands and PDF markings.
- **Phase 5 applies only to Guitar Trainer.** Track profile management in the Guitar Trainer TODO.
- [x] **Phase 6. Direct opening.** Recognize compatible Trainer JSON in Open File and drag and drop. Offer import and opening for one song, or the preview for collections. Preserve normal music and PDF opening.
- [ ] Check a personal Trainer File on another device with Import and open. Verify the saved markings, loop and hand assignments.


## Before the next release

- [x] Prepare [v1.66](RELEASE_NOTES.md) with matching local version, fallback and download link. See the [release checklist](RELEASE_CHECKLIST.md) for device and listening checks.

- [x] Show the bundled version on local copies and **Web edition** with optional build details on public sites. [Hosting tests](../tests/hosting-paths.cjs) and isolated Chrome checked both labels and the download links. Checked the Settings layout at 320 and 1280 pixels and verified the latest stable release redirect. See [deployment conventions](DEVELOPMENT.md#version-and-release-policy).
- [x] Verify the v1.65 fallback, manifest and PDF module cache keys in the [hosting check](../tests/hosting-paths.cjs). Chrome passed the guides, practice sheets, recent and favorite books, PDF row edits and browser homr with the eight-measure sample and cached models. The [release checklist](RELEASE_CHECKLIST.md#pdf-practice-sheets-and-recognition) records outstanding acceptance on physical devices and personal scores.

- [x] Add [Auto Beam](RENDERING_AND_TRANSPOSE.md#auto-beam) for scores without written beams. Verified the switch, saved setting, grouping, cursor and simulated practice in Chrome. [Checks](DEVELOPMENT.md#notation-layout-checks)
- [ ] Check reading comfort on the usual practice display with Auto Beam on and off, especially in irregular meters.

- [x] [Trim either end of each PDF line and leave gaps between measures](COMPANION_PDF.md#after-saving-boxes). The [editor check](../tests/split-navigation-browser.cjs) verified draft cancellation, gap opening and closing, a reviewed note and library reopen in Chrome.

- [x] Adjust a PDF measure or row vertically while preserving barlines. The [editor check](../tests/split-navigation-browser.cjs) covers keyboard and mouse edits at phone width. Physical touchscreen use remains unverified.

- [x] Repair a saved PDF row and preview later numbering across page breaks. Check interrupted TAB lines at both staff margins. The split navigation regression covers row edits, cancellation, numbering bounds and saved note positions.

- [x] Verify two-way measure navigation in split view, including same-measure clicks and saved note positions without boxes. [Browser check](../tests/split-navigation-browser.cjs)

- [x] Add [Detach PDF or images](COMPANION_PDF.md) to the score menu. Chrome checked image and PDF detachment, cancellation, reattachment availability and retention of a shared PDF on a second score.

See the [owner checklist](RELEASE_CHECKLIST.md) for remaining device tests and [release rehearsal](DEVELOPMENT.md#release-rehearsal) for automated coverage. The v1.63 baseline includes [OSMD 3 and indexed feedback](OSMD3_RESULTS.md#decisions-and-next-checks).

- [x] Rehearse the [player ZIP exclusions](DEVELOPMENT.md#version-and-release-policy). Checked archive paths, launcher and license bytes, Mac launcher syntax, all five demo entries, and the extracted local server. Chrome opened Five White Keys, Quick start, the player guide, LED setup and the companion PDF guide.
- [x] Verified the [v1.64 GitHub ZIP](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.64) against the [archive rules](DEVELOPMENT.md#version-and-release-policy). Checked exclusions, launchers, licenses, source notices and five demos. Chrome passed the guides, 55 links, PDF save/reopen and both C major studies from the extracted ZIP. Pages served v1.64 at fed5a0d.
- [x] Rehearse the [OSMD maintainer tool](DEVELOPMENT.md#qualifying-osmd-updates) with the official 3.0.0 package. All 11 required checks passed in a disposable checkout. The already installed build needed no replacement. The updater tests cover changed checkout refusal, backup contents and recovery from a failed file replacement.
- [ ] Qualify the next OSMD candidate with the [maintainer tool](DEVELOPMENT.md#qualifying-osmd-updates). Check the first new version with physical MIDI, LEDs, listening, tablet feedback, and the owner's Mozart K.397 score before release.
- [x] Refresh the [player guide](../README.md), [LED setup](LED-Setup.md), screenshots and in-app Quick start. [Guide checks](DEVELOPMENT.md#player-guides-and-quick-start)
- [x] Add [built-in PDF help](../README.md#built-in-pdf-tools) and the two menu shortcuts. Verified the printed example, eight measures, two corrections and library reopen in [isolated Chrome](DEVELOPMENT.md#player-guides-and-quick-start).
- [ ] After the next approved deployment, check the PDF and LED shortcuts, example download and saved markings on the live site and a physical tablet. Include a MIDI piano and lights in the [device checks](RELEASE_CHECKLIST.md#on-your-lights-and-tablet).
- [x] Check the first session in isolated Chrome. Verify menu labels and Help, opening a local file, MIDI denial and reconnect, conversion errors, and HTTP JSON fallback after switching to DDP. Add **Settings → Connection check**. [First-session test](../tests/first-session-browser.cjs)
- [x] Make the Windows and Mac launchers wait for the correct server. Check Windows paths with spaces, missing Node and occupied ports. Record executable permissions and LF for active Mac launchers. Keep the existing desktop origin and show MIDIWeb directions on the Wi-Fi page. [Launcher checks](DEVELOPMENT.md#alternative-local-server-and-launchers)
- [ ] [Restore the launcher and press Enter to reopen](../README.md#run-a-local-copy). `node tests/launcher-addresses.cjs` covers desktop and Wi-Fi URL reuse and startup-only minimization requests. Verify native Mac Terminal minimization and browser handoff from Finder.
- [x] Remove the Node 24 URL-parser warning from both app launchers. Request regressions and isolated Chrome passed with `--throw-deprecation`. Both Windows WLED scripts passed loopback checks. [Launcher and helper validation](DEVELOPMENT.md#alternative-local-server-and-launchers)
- [x] Rehearse opening a cached v1.61 profile and importing its two backups into a fresh profile. Cover newer loops, hand overrides and history separately. [Upgrade test](../tests/release-upgrade-browser.cjs)
- [x] Audit the bundled software and credits, exclude the redundant OSMD files and obsolete shortcut from Git archives, and draft [release notes](RELEASE_NOTES.md).
- [x] Replace uncertain demo editions with [five documented scores](VENDOR_INVENTORY.md#starter-scores). Update Quick start and replace retired diagnostic scores with [original fixtures](DEVELOPMENT.md#demo-and-diagnostic-fixtures). Saved library entries remain unchanged.
- [x] Move to [webmscore 1.2.1](DEVELOPMENT.md#updating-webmscore), preserve concert pitches for new MIDI file imports, and include the license, notices, matching source downloads and a manual version checker.
- [x] Fix the Musette credit overlapping the first treble staff. Preserve the original MXL and compare notehead and beam positions with OSMD. [Browser checks](DEVELOPMENT.md#demo-and-diagnostic-fixtures)
- [x] Show [locally generated QR codes](../README.md#connect-your-tablet) and the full addresses in the Windows and Mac Wi-Fi launchers. Verify decoding and Help access in isolated Chrome. [Launcher checks](DEVELOPMENT.md#alternative-local-server-and-launchers)
- [x] **[Candidate rehearsal](DEVELOPMENT.md#candidate-checks-on-december-15).** Checked a long simulated session, playback dynamics, navigation, tablet emulation, backups, hosted guides and demos. Physical acceptance remains below.
- [x] **Clear stale WLED notes.** Reproduced held lights after Reset and output changes. Verified both transports, delayed test packets, stopping and restarting, and helper loss in [Chrome](../tests/wled-shutdown-browser.cjs) and checked loopback output.
- [x] **Ignore artificial MIDI spacing on PDFs.** A mismatched edition produced 87 proposed positions. The [reader regression](../tests/pdf-score-cursor-browser.cjs) found the seven justified matches after a fresh import and preserved them on reopen.
- [x] **Candidate distribution review.** Checked the archive and 48 hosted files against `18903eb`, all 24 webmscore package files against npm and ten source downloads against their checksums. Replaced the hosted JavaScript directory link that returned 404 with the [source entry point](../assets/vendor/webmscore/1.2.1/src/index.js).
- [x] **[Simulate practice with external outputs](DEVELOPMENT.md#simulated-devices-and-final-measures).** Reproduced stale MIDI lights and score notes after port or channel changes. Verified original note releases, reconnection and both WLED transports with simulated devices. Actual sound and strip appearance still need hardware.
- [x] **Remove the extra wait when looping the final bar.** Verified the [6/8 rest](../tests/metronome-browser.cjs), the Expressive Playback Demo, C Major Scale, written repeats and alternate endings. [Before and after timing](DEVELOPMENT.md#simulated-devices-and-final-measures)
- [x] **[Historical listings](VENDOR_INVENTORY.md#release-review).** Removed 21 older GitHub release listings and verified that v1.61 remained Latest and unchanged. All 36 tags retained their original targets.
- [x] **Prepare [v1.62-rc.1](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.62-rc.1) as a prerelease.** Matched the manifest and fallback, verified the cached upgrade and fresh restore from v1.61, and checked all ten converter source archives. The notes link to the tagged source instructions. GitHub Latest stayed at v1.61 during testing.
- [x] **Separate the website from development.** The former production branch served v1.62-rc.1 at `211c74f`, with v1.61 still Latest. Tested [settings and library imports from all 35 earlier tags](DEVELOPMENT.md#restoring-older-backups-in-v162-rc1). The owner deferred handling zoom above 150% in v1.0.0–v1.0.7 settings files.
- [x] Restore settings files with older numeric limits, including 200% score zoom. [Import regression checks](DEVELOPMENT.md#settings-backup-validation-checks)
- [x] **Prepare [v1.63](RELEASE_NOTES.md) for GitHub Latest and the live site.** Pinned the ZIP and source links to the tag. Verified the converter version and all ten source checksums. Cached upgrades and fresh restores from both v1.61 and v1.62-rc.1 passed in isolated Chrome.
- [x] **Publish v1.63 and simplify the [branch workflow](DEVELOPMENT.md#version-and-release-policy).** Verified [GitHub Latest, the ZIP and website](DEVELOPMENT.md#december-16-checks-for-v163) at `b4cdd78`. GitHub defaults to `main` for stable ZIP downloads and website deployment. Validated work goes to `dev` until the owner approves promotion. Retired the merged experiment and former deployment branches.
- [ ] **Maintain [source access](VENDOR_INVENTORY.md#release-review).** Recheck downloads while builds remain available. The v1.61 ZIP and earlier tags still contain the previous converter and demo editions. Keep any review of those files separate from the 1.2.1 package.
- [x] **Merge Salamander into main without a numbered release.** Verified the [cached upgrade and backup restore](DEVELOPMENT.md#release-rehearsal) with both builds reporting 1.61. The v1.61 release ZIP still contains the previous sounds.
- [ ] **Complete the [Salamander listening and device checks](RELEASE_CHECKLIST.md#salamander-playback).** The owner chose to keep the +24 accent. [Concert comparison](DEVELOPMENT.md#basic-expression-checks)
- [ ] **Complete the [device checks](RELEASE_CHECKLIST.md#on-your-piano).** Native Mac launch, browser handoff, backup of real scores, long-session playing and listening, physical MIDI and WLED remain open. The one-off QR worked. Test the [built-in code and MIDIWeb on your own Wi-Fi](RELEASE_CHECKLIST.md#on-your-lights-and-tablet).
- [ ] **Check the [measured zoom pause](DEVELOPMENT.md#candidate-checks-on-december-15).** The longest gap was 3.67 s on a dense synthetic score under load. A [separate run](DEVELOPMENT.md#simulated-devices-and-final-measures) measured 1.10–1.29 s for the same dense score and 0.11–0.19 s for the Musette demo. Repeat on the release machine and note the score, zoom levels and whether input or playback stalls. Live marker counts stayed bounded.
- [ ] **If using PDF-only conversion**, compare the result with a known score. [Audiveris on Windows](DEVELOPMENT.md#candidate-checks-on-december-15) missed six measures in one fixture and rejected two sparse second pages. Keep the experimental warning.
- [ ] **Check installed shortcuts on the owner's devices.** Confirm v1.63 in Settings → About and reopen a saved score and companion PDF. [Version policy](DEVELOPMENT.md#version-and-release-policy)

## After the next release

- [x] **Evaluate OSMD 3 and feedback placement separately on `codex/osmd3`.** Adopted both on `main` for v1.63, retaining the previous marker fallback and trainer clock. [Decisions and follow-up](OSMD3_RESULTS.md) · [Regression plan](FEEDBACK_AND_OSMD_PLAN.md)
  - [x] Capture the shipped baseline. Added whole-score comparisons, timed jumps, beam, grading and memory checks. [Control and Mozart results](OSMD3_RESULTS.md)
  - [x] Evaluate pinned 3.0.0 with the existing resolver. [Release review, compatibility checks, timing and memory](OSMD3_RESULTS.md#release-review-from-197)
  - [x] Compare both methods on 2,023 attacks per build, including the owner's Mozart. [Whole-score results and double-sharp images](OSMD3_RESULTS.md#whole-score-comparison)
  - [x] Record [separate decisions](OSMD3_RESULTS.md#decisions-and-next-checks) for the renderer and feedback.
  - [x] Enable [indexed markers](OSMD3_RESULTS.md#indexed-marker-trial). Retain matching coordinates and the original fallback. Check real marker drawing, the forced missing-head case, grading and Mozart.
  - [x] **Use the iterator tempo.** The [tempo trial](OSMD3_RESULTS.md#iterator-tempo-trial) corrected Mozart 34 and verified seek, count-in, resume, scaling, loop handoff, repeat timing and alternate endings. The trainer continues to control the clock and cursor.
  - [x] **Check tempo along the played route.** Verified unmarked second endings, D.S. al Coda, mixed words and numeric marks, offsets, note equations and unambiguous pass restrictions. Checked 52 playback steps, seeks and grading windows plus the [24-score audit](OSMD3_RESULTS.md#tempo-on-the-played-route).
  - [x] **Keep Wait's metronome at the selected BPM.** Verified uneven input, silence, manual BPM and speed, written changes, pause, resume, mode switching and loop count-in. [Click measurements](OSMD3_RESULTS.md#wait-metronome)
  - [ ] **More tempo checks.** Check real editions with pass-specific markings, nested repeats and multiple sounds at the same BPM in one measure. An isolated mark between steps takes effect on the next step. Revisit splitting an interval only if real scores justify a scheduler change. [Limits](OSMD3_RESULTS.md#tempo-on-the-played-route)
  - [x] **Isolate the early bass in printed 44.** Both OSMD builds shorten overlong rests before engraving. The [24-score investigation](OSMD3_RESULTS.md#mozart-44-and-oversized-rests) found all 13 displaced pitches here, plus rest discrepancies in X2 and 87. Hidden pitches kept their timing.
  - [x] **Enable the hidden rest correction in v1.63.** [Verified in practice](OSMD3_RESULTS.md#hidden-rest-timing-in-practice) with 24 scores, simulated MIDI, beams, markers, backup restore, saved PDF boxes and transposition. All 13 early bass notes and five early rest entries now start on time. The strict scan still flags four individual rest lengths.
  - [ ] **Check other editions and OSMD upgrades.** Mozart supplies every hidden rest in this sample. Check independent irregular bars, ordinary whole-rest exports in short meters and a matching printed PDF. [Compare the native reader with the hook before each OSMD update](DEVELOPMENT.md#oversized-rest-investigation). Retire or narrow the hook if upstream fixes the cap.
  - [x] **Investigate A4 staff priority.** The [same-pitch comparison](OSMD3_RESULTS.md#same-pitch-grading) traced it to displaced matching coordinates on 1.9.7. The first credited staff changed for some dotted chords in separate parts. On-time totals and piano unison grouping agreed. Retain the more accurate matching positions.
  - [x] **Limit early input to one credit in v1.63.** [Paired MIDI replay](OSMD3_RESULTS.md#single-credit-for-early-input) reproduced six duplicates on the 1.9.7 control and none on the corrected build. Realtime counts a missed independent target, Follow waits for the next attack and shared piano notes retain both markers. The [browser test](DEVELOPMENT.md#same-pitch-comparison) now enforces this by default.
  - [x] **Compare sustained practice with the pre-upgrade build.** [Six passes per page and 28 short and long MIDI trials](OSMD3_RESULTS.md#sustained-practice-comparison) on `887c247`. All twelve passes graded correctly and cleared on Reset. All missed Realtime chords in the independent runs were sent late.
  - [x] **Queued Wait and Follow input in v1.63.** [Controlled stalls and repeated comparisons](OSMD3_RESULTS.md#queued-input-in-wait-and-follow) verified the due transition, expired visual sustain and late-player checks. All eight Wait and Follow runs on the corrected build completed, and the Mozart Wait trace matched the pre-change trace exactly.
  - [x] **Compare windowed and headless Chrome on both builds.** [Frame and compositor tests](OSMD3_RESULTS.md#animation-gaps-during-practice) found no skipped target intervals across 13,040 uninterrupted samples. A controlled tab switch produced long drawing gaps with correct grades on both builds.
  - [ ] **Device timing and responsiveness.** Check short Wait feedback flashes and visible cursor response on the desktop and tablet with independent MIDI and display timestamps. The original long gaps and incomplete runs have no confirmed single cause. Check multi-hour practice, ambiguous split chords, the original Chopin edition, listening and LED timing separately.

The following ideas are separate from the renderer upgrade.

- [x] **Written sustain pedal.** Included in Expressive score playback for paired damper events. [K.397 and regression checks](DEVELOPMENT.md#written-pedal-checks) covered both hands, releases, repeated notes, jumps, loops, Wait silence and output cleanup. Listening remains open under expressive playback acceptance.
- [x] **Respect staff-specific dynamics per score.** The optional placement rule defaults off. [Clementi checks](DEVELOPMENT.md#clementi-dynamics) verified independent levels, the shared return to forte and unchanged default output. Checked score switching, reopening, settings backup and disabled styling in Chrome. Physical listening remains under expressive playback acceptance.
- [x] **Enable expression for new players and retire Simple synth.** Existing profiles keep their expression choice and selected piano. Verified [defaults, opt-outs, backup compatibility and the accent comparison](DEVELOPMENT.md#basic-expression-checks). [Dense chord tests](DEVELOPMENT.md#simple-synth-comparison-and-removal) checked sample playback after removal.
- [x] **Bundle the piano choices.** [Piano quality](MIDI_AUDIO_LED.md#piano-quality) lists Standard, Enhanced (default), Studio and Concert. The layered pianos share one MP3 set. [Browser checks](DEVELOPMENT.md#piano-quality-checks) verified all 16 layers, reuse between Studio and Concert, failed upgrades, held notes, saved choices and tablet fallback.
- [x] **Confirm Studio and Concert before loading.** [Browser checks](DEVELOPMENT.md#piano-quality-checks) verified preview without loading, saving after success, deferred startup with MIDI monitoring and **Reset to Standard**. [Listening and sustained memory use on real devices](RELEASE_CHECKLIST.md#salamander-playback) remain open.
- [ ] **Investigate opt-in DDP from iPad through a computer.** Review the Windows and Mac `Future Use` scripts alongside the browser and [helper](DEVELOPMENT.md#optional-wled-helper), which currently use loopback. The Wi-Fi launcher alone cannot provide DDP. Design a paired relay restricted to the intended tablet and controller before enabling LAN access. Test disconnects, latency and HTTP JSON fallback on real devices.

## Confirmed problems and limitations

- [x] **Keep the metronome ticking between notes.** Verified syncopation, holds, rests, 6/8 count-in and rapid input in Wait in Chrome. Listening and physical MIDI checks remain open. [Metronome timing](DEVELOPMENT.md#metronome-timing)
- [x] **Compact Loop button.** Show the measure range only while enabled. Checked touch sizing, four-digit ranges and returning to icon width. [Checks](DEVELOPMENT.md#toolbar-and-floating-pause)
- [x] **Responsive toolbar and optional floating Pause.** Verified the icon menus, compact labels, overflow order and saved Display choice in Chrome, including simulated iPad sizes and all three practice modes. [Checks](DEVELOPMENT.md#toolbar-and-floating-pause)
- [ ] **Physical iPad acceptance.** Open a score with a PDF and a loop. Rotate the iPad, open Display, enable Hide toolbar during playback and try Pause during count-in and a passage. Check touch reach, restored controls and MIDI input with the usual piano, including MIDIWeb fullscreen.

- [x] **Reset hands and restore from backup.** Checked both *Clair de Lune* files in the same library. Reset, Undo, Cancel, Clear all and reimport after Done passed in Chrome. [Reset and restore checks](DEVELOPMENT.md#hand-assignment-backup-checks)
- [x] **Back up score-specific hand assignments and confirm saves.** Verified full and folder transfers, existing local edits, older backups, both override scopes, save confirmation and storage failure feedback in Chrome. [Checks on both Clair de Lune files](DEVELOPMENT.md#hand-assignment-backup-checks)
- [x] **Override one note or a voice in one measure.** Verified precedence, reviewing and clearing, persistence, settings backup and both *Clair de Lune* files. [Regression checks](DEVELOPMENT.md#hand-override-checks)

- [x] **Preview hand colors and edit assignments on the score.** Checked both *Clair de Lune* files, PDF-only and split views, zoom and four-channel MIDI imports in Chrome. [Preview checks](DEVELOPMENT.md#hand-preview-and-display-checks)
- [x] **Find an assignment by selecting a note.** Moved Preview/Edit above the list. Checked staff and voice lookup, overlapping notes and automatic scrolling of the bottom panel. [Click and tap checks](DEVELOPMENT.md#hand-preview-and-display-checks)
- [x] **Compact Display menu.** Checked responsive checkboxes, expandable track and layout sections, summaries and saved preferences. [Track choices](../tests/instrument-visibility-browser.cjs) · [Layout controls](../tests/notation-layout-browser.cjs)
- [ ] **Device acceptance.** Try scrolling and pinning voices on a physical tablet. Check practice after Done and Cancel using a MIDI piano and LEDs. [Browser coverage](DEVELOPMENT.md#hand-preview-and-display-checks)

- [x] **One press for a shared piano pitch.** Wait and Realtime passed at all six affected stops across both *Clair de Lune* scores. Verified hand selection and original feedback anchors in Chrome. [Evidence](DEVELOPMENT.md#clair-de-lune-voice-comparison) · [Grouping rules](PRACTICE_ENGINE.md#matching-and-scoring)
- [x] **Include Fill from staff in Use suggested voices.** [Both editions](DEVELOPMENT.md#clair-de-lune-voice-comparison) matched manual Fill for every piano attack. [Browser check](../tests/voice-fill-browser.cjs) covers Undo and explicit hand, Ignore and Accompaniment choices. Musical fit and physical MIDI and LED checks remain player-specific.
- [ ] **Historical MIDI stall comparison.** The [test](../tests/realtime-midi-stall-browser.cjs) timed out before the old MIDI input connected when loading selected scripts from `adb0c69` with current HTML. The four current scenarios passed independently. The comparison also passed when replayed with the old revision’s matching HTML and scripts. Update the historical fixture separately. [Scenario](DEVELOPMENT.md#timestamped-midi-during-a-cpu-stall)
- [x] Offer a manual voice assignment from staff choices without changing the default or adding controls to Staff mode. [Duet and Moonlight Sonata checks](DEVELOPMENT.md#filling-voice-assignments-from-staves). Musical fit on the player’s own scores and physical MIDI and LED response remain unverified.
- [x] Show a cross-staff suggestion above the Practice modes and keep one **App plays** row at phone widths. Reproduced the duplicate on `23f57ad` and checked all three modes after the fix. [Practice checks](DEVELOPMENT.md#practice-notice-and-piano-sample-reuse)
- [ ] **Repeated piano loading message.** The player reported seeing it on each score. [Chrome measurements](DEVELOPMENT.md#practice-notice-and-piano-sample-reuse) showed one message per fresh page and no new audio requests on score changes. If it recurs without a page reload, capture the host, score-opening path and audio transfers.

- [x] Split Play and Resume in Tempo, keep the repeat count in Loop and align results Reset with the toolbar. Follow PDF rests while preserving held notes. [Regression and replay evidence](DEVELOPMENT.md#count-in-results-and-pdf-rests)
- [ ] Check on a physical keyboard that the selected counts are audible on start, resume and loop repeat, including with MIDI click output. Confirm the first played note and the moving rest cue at playing speed.

- [x] Keep the PDF line on sustained notes under rests, hidden entries and ignored instruments. [Verified with both Clair de Lune scores](DEVELOPMENT.md#pdf-cursor-during-sustained-notes). A physical keyboard check remains open.

- [x] Label practice generation experimental, flag incomplete scans and retry safe layout failures. Missing music still requires a corrected digital score. [Checks and limits](DEVELOPMENT.md#recovering-generated-practice-scores)

- [x] Check the printed page for missing cursor positions when creating a practice score or reusing its scan. [Regression results](DEVELOPMENT.md#checking-gaps-in-generated-cursor-drafts)

- [x] Import and review image pages and straighten existing PDF scans. [Chrome checks](DEVELOPMENT.md#images-and-scanned-pdfs) cover both Clair editions, Arirang, cleanup and marker storage.
- [ ] Review the three-measure difference between the desktop transcription of the six-page Arirang scan and the matching MXL before using that transcription for grading. [Observed counts](DEVELOPMENT.md#images-and-scanned-pdfs)
- [ ] Check real phone photos with glare and curved paper on a touch device. Current evidence covers simulated lighting, skew and perspective.

- [x] **Group connected ensemble staves into one box per written measure.** [Scanner checks](DEVELOPMENT.md#automatic-measure-boxes) cover the violin and piano arrangement, unlabeled staves, independent rows and TAB.
- [x] Follow the active practice lines across a single staff and a grand staff. [Three-staff checks](DEVELOPMENT.md#three-staff-beat-and-cursor-checks) cover the duet, hidden instrument labels, ties and saved corrections.
- [ ] Check additional duet editions with missing or reordered accompaniment. Verify that uncertain matches keep the timing fallback.
- [x] Recognize overprinted fret numbers on notation-plus-TAB PDFs while preserving repeated attacks. [Comparison and limits](DEVELOPMENT.md#overprinted-tab-digits)
- [x] Match guitar notation above TAB and grade a doubled pitch once. [Notation and TAB checks](DEVELOPMENT.md#notation-and-tab-checks) cover the automatic cursor, saved review and Wait input.
- [ ] Investigate the imported F♯ onset in measure 59 of Arirang separately from [verified PDF positions](DEVELOPMENT.md#notation-and-tab-checks). Verify more image-only editions and physical MIDI input.

- [x] **Remove the empty strip beside the virtual keyboard.** [Keyboard checks](DEVELOPMENT.md#instrument-shortcuts-and-display) cover full-width fit, touch targets near the close button and navigation in Large keys.
- [x] **Match Guitar Trainer’s three Visible tracks options.** [Chrome checks](DEVELOPMENT.md#visible-instruments) cover the expandable Custom list, practice locks and saved views from the previous picker.
- [x] **Show optional instruments per score and keep every practiced instrument visible.** [Chrome checks](DEVELOPMENT.md#visible-instruments) cover assignments, saved views, cursor placement and grading continuity.
- [ ] **Modern Guitar Pro import.** Two GP 8.1.3 examples failed in the existing converter before display selection. A duet export triggered a conversion error and a seven-track file produced no playable measures. [Earlier formats passed](DEVELOPMENT.md#visible-instruments).
- [ ] **Directions from hidden instruments.** In the violin and piano *Clair de Lune* MXL, OSMD still displays the violin instruction and a duplicate expression above the piano-only staff. The [visibility checks](DEVELOPMENT.md#visible-instruments) found no displaced notes.

- [x] **Offer just the current PDF measure for different printed arrangements.** [Chrome checks](DEVELOPMENT.md#measure-only-pdf-view) covered independent feedback visibility, saved choices and cross-score digital highlighting.

- [x] **Move keyboard controls off the toolbar and measure shading to Display.** [Chrome checks](DEVELOPMENT.md#instrument-shortcuts-and-display) covered the saved choices, all 88 key targets, PDF marking and narrow split layouts with touch emulation.

- [x] **Allow slight anticipation in Realtime.** Repeated pitches, short taps and entries after long notes or rests now pass the [early attack checks](DEVELOPMENT.md#realtime-early-attacks). All six score collections matched the baseline. Physical keyboard feel remains unverified.
- [x] **Accept optional hidden pitches when played.** Verified hidden chord members, individual hidden attacks, null heads, a hidden grace, required reattacks and unrelated errors in all modes with [simulated MIDI](DEVELOPMENT.md#headless-score-collections). Physical input acceptance remains open.
- [x] Recover five unmarked UTF-16LE scores and the UTF-16BE root of MozaChloSample.mxl. [Import checks and limits](DEVELOPMENT.md#score-import-and-midi-recheck)
- [x] Reproduce and fix the Wait stall on fractional pitches. Verify all four examples, previews, live modes and scheduled output. Classify the 13 XML differences separately from grading. [Results](DEVELOPMENT.md#score-import-and-midi-recheck)
- [x] Review 40 cross-app route differences. Recover a blank measure, a D.S. al Coda at bar boundaries and a three-pass ending. Preserve the stop at Fine during cursor updates. [Playback order review](DEVELOPMENT.md#playback-order-review)
- [ ] Investigate unnumbered alternate endings with a safe way to preserve their printed labels. LilyPond 45e still visits bar 2 on the return despite the author's description. Keep the other [unresolved routes](DEVELOPMENT.md#playback-order-review) for comparison against complete editions or authoritative performances.
- [ ] Recheck the [remaining engraving limitations](DEVELOPMENT.md#score-import-and-midi-recheck) on the next renderer evaluation. Keep the written keys, octave shifts and long-note tremolo beams intact.
- [x] **Exclude hidden attacks and recognize explicit ties between voices.** [Chrome checks](DEVELOPMENT.md#hidden-notes-and-cross-voice-ties) covered mixed chords, *Clair de Lune* measures 26 and 61, Wait, Follow and Realtime. The [fullscreen check](../tests/fullscreen-practice-browser.cjs) covers the restored outline and translucent center.
- [x] **Optional grace notes, trill alternations and digital measure shading.** [Chrome checks](DEVELOPMENT.md#optional-ornaments-and-measure-shading) cover all modes, the Wait transition and the separate notation and PDF controls.
- [ ] Verify ornament timing with a physical MIDI keyboard, including fast trills and an adjacent chord sharing the upper pitch.
- [ ] Review overlapping title credits above the first system in narrow digital views of *Clair de Lune*. Seen in Chrome at 390 px and in a split pane. The measure shading uses the existing measure bounds. No engraving changes were made.
- [x] Fit the [Wide measure study](../tests/fixtures/wide-measure.musicxml) title inside the 320 px phone layout. Verified [title fit and unchanged notation geometry](DEVELOPMENT.md#notation-layout-checks) in Chrome.
- [x] Keep the [Wide measure study](../tests/fixtures/wide-measure.musicxml) eighth notes separate in narrow Auto-fit panes. [Chrome checks](DEVELOPMENT.md#notation-layout-checks) cover 150% zoom at 320 px and beside a PDF on desktop, including cursor tracking and the return to the next row.

- [x] **Separate adjacent PDF results and align both guides on ties.** [Chrome comparison](DEVELOPMENT.md#horizontal-pdf-feedback-and-ties) confirmed that the old saved markers covered tie continuations without adding misses. Checked red and green results and improved fullscreen icon visibility.
- [x] **Follow automatic PDF matches and tied notes with the vertical cursor.** [Chrome checks](DEVELOPMENT.md#automatic-vertical-pdf-cursor) cover saved and automatic positions, ties without new attacks, pauses and rests.
- [x] **Align PDF marker actions and keep unavailable menu labels readable in dark mode.** [Menu regression](../tests/menu-appearance-browser.cjs) covers the toolbar, nested menus, library actions and the PDF layout from 320 to 1440 px.
- [ ] **Verify on hardware.** Check the automatic cursor on a touch tablet with a MIDI piano, including a tie at a page break or repeat. Browser checks used simulated input.

- [x] **Check the automatic PDF beat line without cursor setup.** [Chrome results](DEVELOPMENT.md#automatic-pdf-beat-line) cover the active border at four widths, hidden notes in measure 26, manual corrections and reopening saved positions.

- [x] **Check cursor matches by pitch and timing and recover omitted Audiveris measures.** [Clair de Lune results and limits](DEVELOPMENT.md#pitch-and-timing-checks-for-pdf-cursors) include both setup paths and the effect of the final PDF check.

- [x] **Place vertical cursor marks from MusicXML or manually without Audiveris.** [Browser checks and remaining hardware checks](DEVELOPMENT.md#vertical-cursor-without-audiveris) cover review, partial saves, playback and the limits of automatic matches.

- [x] **Use printed MusicXML positions for the beat line and keep music visible under fullscreen.** [Chrome checks](DEVELOPMENT.md#musicxml-beat-placement) also verified the existing split and join tools.

- [x] **Preview MusicXML corrections before saving.** [Browser checks](DEVELOPMENT.md#automatic-measure-boxes) covered automatic joins and splits, switching drafts, editing, cancellation and reopening. Review other editions against the printed page.

- [x] **Locate the first extra or missing PDF divider.** [Browser checks](DEVELOPMENT.md#automatic-measure-boxes) verified the MusicXML hint for measure 20 and the missing barline before 32, plus the row fallback. [Correction guide](COMPANION_PDF.md#correct-the-printed-boxes)

- [x] **Extra PDF measure boxes.** Reproduced 91 suggestions for 72 measures in *Clair de Lune*. [Chrome and scanner checks](DEVELOPMENT.md#automatic-measure-boxes) verified the corrected rows, saved boxes and navigation. Faint barlines and other editions still need review during marking.

- [x] Move optional cursor tools out of measure marking. Improve beat line alignment from the digital score and PDF without a scan. [Grand-staff checks](../tests/pdf-entrances-browser.cjs) and [marker checks](../tests/pdf-marker-controls-browser.cjs) cover playback, repeats and independent cursor settings. Physical playing and tablet acceptance remain open.

- [x] **Temporary review loops from results and history.** [Chrome history checks](../tests/practice-history-browser.cjs) covered graded attempts, range and single-measure selection, multiple suggestions, Save, Return, disabled ranges and focus. [Transfer checks](../tests/practice-transfer-browser.cjs) covered matching scores and hands, Speed Trainer and phone layout. Physical iPad and MIDIWeb acceptance remain open.

- [x] **Practice data in library transfers.** [Fresh-profile checks](../tests/practice-transfer-browser.cjs) verified full and folder scope, preserving local loops, repeated imports, pending history, older files, malformed optional data, transaction failure, blocked storage and quota. [Recorder checks](../tests/practice-history.cjs) covered the 50-entry limit and exact duplicates.

- [x] **Practice history and measure suggestions.** Added [history and review](UI_CONTROLS.md#practice-history). [Recorder tests](../tests/practice-history.cjs), [Chrome history checks](../tests/practice-history-browser.cjs) and [delayed MIDI recovery](../tests/realtime-midi-stall-browser.cjs) passed. Physical MIDI and iPad/MIDIWeb acceptance remains open.

- [x] **Practice toolbar.** Removed the duplicate BPM on Tempo, retained hands and BPM on pause, and moved the range to Loop. The compact status shows ↻ while looping. [Practice UI checks](../tests/practice-ui-browser.cjs) passed in Chrome. Checked toolbar height and overlap with and without the PDF controls at 17 widths from 320 to 1428 px. Physical iPad verification remains open.

- [x] **Welcome screen and practice safeguards.** The lowest controls used to fall below the visible area at 1024 × 680. Short screens now adapt recent shortcuts. Fixed failed replacements losing the session, silent omissions of unsaved PDF changes from backups, repeated loop resets while dragging and whole-library reads during browsing. [Browser and migration checks](DEVELOPMENT.md#welcome-replacement-and-catalog-checks)

- [x] **December practice audit.** Chrome reproduced and then verified fixes for ambiguous PDF saves, MXL identity after transpose, final-loop pause, draft loop edits, virtual contacts and unloaded controls. Added direct start actions, recents, results and retry, keyboard navigation, responsive controls, on-demand samples and deferred Scores work. [Regression cases and measurements](DEVELOPMENT.md#practice-and-library-audit-checks)

- [x] **Audit follow-up.** Replaced synchronous startup, limited Scores to 50 rows at a time and added effective tempo and landscape keyboard controls. The first virtual note can sound using one recording before a score is open. [Startup and large-library checks](DEVELOPMENT.md#startup-and-large-library-checks)

- [x] **Limit PDF and Split feedback to two live measures.** Desktop Chrome verified wrong-only review on pause and completion, written repeats, mid-chord pause, resume and delayed MIDI credit. The main six-run matrix completed. In an additional fixed-tempo Follow run, the player stopped while the app was waiting after several timing adjustments. Physical Follow Me acceptance remains open. [PDF grading measurements](DEVELOPMENT.md#pdf-and-split-grading-latency)
- [x] **Keep recent wrong notes visible.** Realtime, Wait for Me and Follow Me show red staff marks for the current and previous measure visits. Pause and completion restore the full review. [Browser checks and stress measurements](DEVELOPMENT.md#two-measure-staff-feedback)
- [x] **Follow Me steady-tempo grading.** The independent 120 BPM player finished the passage with all 384 intended notes credited, including a completely clean run. Check the playing feel and accompaniment on a physical piano. [Retest](DEVELOPMENT.md#feedback-on-retest)
- [ ] **Check two-hand Follow Me on the owner’s piano and iPad.** Compare the accompaniment after a hesitation, early attacks, and tempo recovery with adaptation off and on. Ricardo tested his contribution on iPad. The upstream layout and timing refinements still need physical acceptance. [Contribution](https://github.com/ztbishop/piano-trainer-studio/pull/32)
- [x] **Recover adaptive tempo after faster early input.** At `8aa376e` the estimate stayed near 85 BPM after a simulated player paused and resumed at 100 BPM. Chrome verified 54 correct notes, zero wrong notes and recovery to about 98 BPM after the fix. [Regression](../tests/follow-tempo-recovery-browser.cjs)
- [x] **Mute accompaniment in Wait for Me while preserving saved routes.** Chrome captured zero backing attacks on either route in Wait and verified that the saved routes resumed on returning to one- or two-hand Follow Me. Physical listening and MIDI output remain part of the pending piano and iPad check above. [Chrome regression](../tests/follow-accompaniment-browser.cjs)
- [x] **Wait grading during extended dense practice.** All 3,072 intended notes and the deliberate error were graded correctly with feedback on. [Retest](DEVELOPMENT.md#feedback-on-retest)
- [x] **Short Realtime MIDI delivery stalls.** A 150 ms simulated CPU stall reproduced a prior-group miss. Timestamped input now recovers the original chord and clears false red marks. Three subsequent 3,072-note runs graded exactly. The benchmark now reports every missed pitch against its grading window. Physical MIDI timestamp quality and stalls spanning multiple groups remain open. [Regression and limits](DEVELOPMENT.md#timestamped-midi-during-a-cpu-stall)

- [x] **Forzando and sforzando.** Verified one-time emphasis, repeat visits and continued hairpins with [Clementi and the expression fixture](DEVELOPMENT.md#forzando-and-sforzando-checks). For listening acceptance, compare measure 27 at *p* with measure 15 at *ff*, where MIDI velocity has less room to rise.
- [x] **Additional expressive markings.** Verified *sf*, *sffz*, *fp*, *sfp*, marcato and staccatissimo in the [repeated study and Clementi checks](DEVELOPMENT.md#forzando-and-sforzando-checks). The three staccatissimo D5s now use 25% of written duration. Ordinary staccato already worked independently in measure 23 of the first movement. Listening on a physical piano remains open below.
- [x] **[Issue #26](https://github.com/ztbishop/piano-trainer-studio/issues/26) · Clementi left-hand dynamics.** Reproduced a persistent forte after measure 11. Captured both hands in all three modes and the owner reported improved playback. [Test cases and the limitation for a later one-hand marking](DEVELOPMENT.md#clementi-dynamics)

The short-hairpin boundary defect is now fixed for valid source XML, with the four reported Chopin spans verified in captured playback. Malformed or ambiguous source parts retain the documented OSMD fallback. See [source recovery evidence](DEVELOPMENT.md#source-hairpin-boundary-checks).

The previously reproduced runtime defects FIX-001–FIX-007 have implementations and recorded regression results. Their remaining device/score acceptance is consolidated below; they are not outstanding unfixed bugs. This does not establish that the app has no other defects.

## Things still to test or investigate

- [ ] Check timing in [menu contrast](../tests/menu-appearance-browser.cjs), [Help dismissal](../tests/guides-browser.cjs) and [loop button width](../tests/icon-toolbar-browser.cjs). All three failed at full speed and passed with a 55 ms Playwright action delay during the score contrast checks. The menu and Help failures also reproduced with the previous stylesheet at `5503e55`.

- [ ] Try automatic PDF placement on another matching MIDI arrangement and a scanned edition with uneven print. Check saved corrections, dashed gaps and paused mistakes on a tablet. Confirm the updated Practice and Settings menus with a physical keyboard and LEDs, then check a fresh Audiveris conversion. [December 14 checks](DEVELOPMENT.md#pdf-placement-and-menu-checks)

- Check the [PDF beat guide](COMPANION_PDF_NOTES.md#beat-guide-trial-and-guitar-trainer-handoff) on physical piano. Try the [spacing choices](COMPANION_PDF.md#space-above-the-staff) at your usual playing zoom.
  - Four scanned grand-staff openings now pass in Chrome, including bass first and a repeated leading rest. Check additional editions and physical playing feel. [Study and regression](diagnostics/PDF_BEAT_POSITION_STUDY.md)
  - [x] Import optional Audiveris MXL positions and save reviewed corrections with the PDF. Chrome verified the photographed Träumerei after library reopen, including repeats and original-score grading. Cropped phone photos and human review time remain open. [Acceptance check](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Offer reviewable suggestions and run installed Audiveris from the desktop launcher. Verified both Träumerei workflows on Windows. The Mac installer and launcher combination still needs a device check. [Setup](../README.md#optional-desktop-pdf-analysis) · [Results](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Show Audiveris progress and keep unsuccessful highlight matches visible. Verified Windows recognition stages and page counts. Checked upper-notation box coverage on all 145 measures of the mixed notation/TAB Arirang edition. Other layouts and individual note positions still need musical review. [Checks](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Reuse a PDF-created score’s scan for optional highlight review. Allow written bars skipped by misread repeat endings to keep their PDF positions, and identify them in review. Reproduced with the 36-bar *Some Day My Prince Will Come* export. [Regression](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Give each score independent visibility and clear controls for PDF measure boxes and Audiveris positions. Store both in the score library and portable backup. [Marker regression](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Tie the horizontal beat line and completed feedback strips to **Measure box and beat line**, including paused mistake review. [Four marker combinations](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Expose saved Audiveris position editing directly in the Scores menu and match the resting PDF cursor to the notation cursor’s color and opacity. [Browser checks](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Replace the misleading fallback message and let players step through the highlight review one measure at a time. Chrome verified navigation, missing counts, draft cancellation and playback at an unplaced note with boxes on and off. [Review checks](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Let a player compare the selected digital chord with the PDF and click through missing positions in sequence. Chrome verified the middle-C ledger, within-measure and cross-measure advance, corrections and library reopening. [Editor checks](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Offer automatic dashed previews for missing PDF positions. Chrome verified manual and automatic review, advancing into a gap, and reopening a score saved with an unconfirmed preview. [Preview checks](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Document Piano’s shipped Audiveris workflows and their implementation commits for Guitar Trainer’s reuse assessment. Guitar runtime acceptance is pending a Guitar-side trial. [Cross-project handoff](AUDIVERIS_GUITAR_HANDOFF.md)
  - [x] Reproduced a crossed PDF mark blocking Save and resetting the selected attack. Chrome verified immediate rejection, saving with gaps, reimport around corrections, library failure handling and preview bounds at 1280 and 390 pixels. [Review regression](DEVELOPMENT.md#audiveris-pdf-highlight-import)
  - [x] Honor **Auto-advance on click** when accepting a PDF suggestion. Chrome verified all four review settings combinations, the next dashed preview, stopping at the last gap and saving only confirmed marks. [Review checks](DEVELOPMENT.md#audiveris-pdf-highlight-import)

### Companion scores and practice workflows

- [x] Display the reviewed Audiveris position across the printed staff during practice and handle a single five-line staff when proposing measure boxes. Checked the six-page Arirang scan with the recognized MXL and the separate digital score. [PDF highlights](COMPANION_PDF.md#optional-audiveris-highlights)

- [x] **Drop a PDF after opening a score.** Verified separate Guitar Pro and PDF drops, cancellation and PDF replacement in [isolated Chrome](DEVELOPMENT.md#desktop-score-drops).
- [x] **Drop a score and PDF together and mark measures from View.** [Chrome coverage](DEVELOPMENT.md#desktop-score-drops) includes both file orders, replacement, saved boxes and the selected view. A physical Explorer or Finder drag remains a manual check.
- [x] **Drop a single score to open or replace music.** [Chrome checks](DEVELOPMENT.md#desktop-score-drops) cover the notation, PDF and toolbar, replacing active practice and retaining the current session after a failed drop.
- [x] Accept PDFs in Open File and empty-pane drops. Offer local Audiveris conversion explicitly, flag transcription errors before grading, and offer attachment to an existing digital score. [Browser checks](DEVELOPMENT.md#desktop-score-drops)
- [x] **Practice with notation and a companion PDF side by side.** Verified shared grading, independent zoom, horizontal beat following and a loop across the printed page turn in *Clair de Lune*. [Browser checks and timings](DEVELOPMENT.md#split-view-practice-checks)
- [ ] **Reduce the divider-release pause on long piano scores.** At 3440 × 1440 the single re-engraving of the 72-measure *Clair de Lune* took 695 ms, with a 775 ms frame gap. The guide moved without re-engraving during the drag. [Measured comparison](DEVELOPMENT.md#split-view-practice-checks)
  - Single line reuses its SVG on width-only changes. Auto-fit paints the new panes before a single redraw and groups rapid keyboard adjustments. On Moonlight, the first frame took 26–57 ms. Completing the engraving still took up to 986 ms from release and can interrupt playback. Recheck full layout time with the original *Clair de Lune* score when available.
- [x] **Preserve marked GPX pickups on import.** Verified Brouwer’s opening sixteenth, the 0.25-second Realtime downbeat target at 60 BPM, PDF labels **0**, **1** and both saved box positions after reopening. [File and browser evidence](DEVELOPMENT.md#real-gpx-pickup-check-november-29-2026)

- [x] **Preserve the first Realtime interval after count-in.** A 225 ms cursor-display delay reproduced a compressed pickup in regular Chrome. The corrected handoff preserved its duration under the same delay. Physical speaker and MIDI timing remain unmeasured. [Timing evidence](DEVELOPMENT.md#real-gpx-pickup-check-november-29-2026)

- [x] **Show source measure labels in the PDF marker.** Chrome verified a pickup, repeated alphanumeric labels, repeat-pass seeking and reopening the numeric library mapping. [Companion PDF regression](DEVELOPMENT.md#companion-pdf-checks)

- [x] **Scan piano excerpts and choose PDF spacing.** Chrome verified cropped grand-staff detection, text-separated passages drawn out of page order, correction and renumbering, saved-map protection, library reopen and the three spacing choices. [Guide](COMPANION_PDF.md#find-measures-in-excerpts) · [Regression checks](DEVELOPMENT.md#companion-pdf-checks)

- [x] **Review a whole PDF scan at once.** Numbered boxes appear across all printed pages before saving. A single acceptance saves the draft, including optional page corrections. [Workflow](COMPANION_PDF.md#correct-the-printed-boxes)

- [x] **Reset all PDF markings for one score/PDF pair.** The PDF menu clears the active pair’s boxes, note positions and repeat overrides and leaves **Mark measures** available in the open menu. [Workflow](COMPANION_PDF.md) · [Regression checks](DEVELOPMENT.md#companion-pdf-checks)
- [x] **Full-height companion PDF reader.** The view switch stays beside Scores. Page navigation, marking and repeat-visit selection are in Scores → PDF. [Reader workflow](COMPANION_PDF.md) · [Desktop and phone layout checks](DEVELOPMENT.md#companion-pdf-checks)
- [x] **Companion PDF with digital score.** Local MuseScore PDF/MIDI and MusicXML regression covers paired staves, a resting hand, editable boxes, range and single-visit corrections, an unmapped passage, second-pass seeking, loops and Wait grading. [Acceptance procedure](DEVELOPMENT.md#companion-pdf-checks)
- [ ] **Owner acceptance.** Try a publisher's piano part with printed first and second endings and an imperfect scan. Check touch editing on iPad and play with physical MIDI. Review the extra suggested box in the three-measure Guitar Pro smoke fixture. [Observed results](DEVELOPMENT.md#companion-pdf-checks)
- [ ] **Manual recording sync.** If a piano recording becomes part of practice, test a small tap/anchor workflow against a repeated passage before considering the full Guitar Trainer editor.
- [ ] **Standalone PDF + recording.** Track separately as an optional tap-timed, ungraded Realtime workflow without a digital score.
- [x] Document graded practice starting with only a printed piano PDF. Chrome opened the real Träumerei Audiveris export as the sole score and credited its pickup in Wait for Me. [README walkthrough](../README.md#if-you-only-have-a-piano-pdf)
- [x] Start a practice score from the PDF picker through desktop Audiveris. The Windows launcher converted the Träumerei page, opened the selected movement, and saved and reopened the score with its source PDF. [PDF-first check](DEVELOPMENT.md#audiveris-pdf-highlight-import)
- [x] Fix the reproduced page-size failure with the six-page *Arirang Fantasy* PDF. The adjusted scan opened in Chrome and accepted the opening input. The export has 142 measure elements compared with 145 in the existing digital score, so musical proofreading remains necessary. [Reproduction and limits](DEVELOPMENT.md#audiveris-pdf-highlight-import)
- [ ] **Score-based Auto-sync.** Evaluate separately on actual piano recordings after manual recording mapping works.
- [x] **Looper Speed Trainer.** Realtime training increases the tempo after complete transport loops and holds at the target. [Behavior](PRACTICE_ENGINE.md#speed-trainer) · [Browser regression](DEVELOPMENT.md#speed-trainer-checks)
- [x] **Arirang opening measure and Speed Trainer editing.** Owner corrected the missing first-visit mapping. The reader now offers a repair for an unmapped box and reveals the mapped start on Reset. Verified first-measure seeking and looping on the local MIDI/PDF, plus typing and visible step buttons in the trainer. [Browser checks](DEVELOPMENT.md#companion-pdf-checks)

Reproduce the relevant case before deciding on a fix. The [October 20 review](CODE_REVIEW_2026-10-20.md#conditional-risks-and-design-questions) records the original hypotheses; the [development checklist](DEVELOPMENT.md#manual-regression-checklist) defines protected behavior.

### Score and input investigations

- [x] **Opening grand-staff clefs.** Reproduced the reversed clefs with a synthetic PlayScore-style input. `node tests/opening-clefs-browser.cjs` verifies treble and bass assignment, an authored change in the following measure, and preservation of the original source.

- [x] **Keep both staves in view in all three practice modes.** Reproduced a clipped bass staff and unnecessary scrolling of a fully visible row in Wait for Me, Follow Me and Realtime. [Before-and-after browser checks](DEVELOPMENT.md#notation-layout-checks) cover Auto-fit, Book mode, side-by-side PDF and manual positioning.

- [x] **Restore saved notation zoom before engraving.** Reproduced the first-load failure with 125% saved. Chrome verified the rendered SVG at 125% after reload and 75% on the next score. [Browser regression](DEVELOPMENT.md#notation-layout-checks)

- [x] **Preserve authored rows at the selected note spacing.** Center short systems and follow overflowing systems by measure. Scores without internal break marks use Auto-fit. [Browser checks](DEVELOPMENT.md#notation-layout-checks)
- [x] **Single-line notation and note spacing.** Chrome checked barline turns in all three practice modes, manual panning, repeats, a one-bar loop and spacing at the same zoom. [Notation layout checks](DEVELOPMENT.md#notation-layout-checks)

- [ ] **Feedback notehead acceptance.** The [indexed marker trial](OSMD3_RESULTS.md#indexed-marker-trial) corrected the confirmed double-sharp error in v1.63. The same-pitch and missing-mapping tests passed. Additional editions, the original measure 60 screenshot, augmentation dots, accents and device acceptance remain open. [Test plan](FEEDBACK_AND_OSMD_PLAN.md#what-prompted-the-work) · [Comparison checks](DEVELOPMENT.md#feedback-comparison-checks)

- [ ] **INV-005 — Physical smaller-keyboard acceptance.** All eight existing ranges now have isolated endpoint/input/LED tests; current-event expansion/shrink defects were reproduced and fixed. Compare a real smaller device's MIDI endpoints with the [documented ranges](MIDI_AUDIO_LED.md#virtual-input-and-playable-range). Physical smaller-keyboard/WLED acceptance remains unperformed; the owner's 88-key A–C instrument fits the full-range model. Endpoint learning/custom ranges remain optional pending a concrete mismatch, not a required new control.
- [ ] **INV-006 — MIDI connection changes.** Simulated switches, disconnects, reconnects, overlapping pitches and release to the original output passed in [Chrome](../tests/live-input-browser.cjs). Repeat with hardware, including legitimate input near echoed output.
- [x] **Enharmonic spelling and grading ([issue #11](https://github.com/ztbishop/piano-trainer-studio/issues/11)).** Fixed on dev. [Chrome checks](DEVELOPMENT.md#transpose-spelling-checks) passed for the Musette, both hands of C Major Scale, octave-shifted double accidentals and the wider demo and scale sweeps.
- [ ] **INV-008 — Complex transposition.** Timewise documents, multiple staff keys and microtones still need separate transposition tests. See [scope and limitations](RENDERING_AND_TRANSPOSE.md#supported-assumptions-and-open-edges).

### Acceptance of implemented changes

- [ ] **MIDIWeb fullscreen on a physical iPad.** Try the notation fullscreen button and Full Screen on Play in both orientations with physical MIDI. Check that the browser controls leave Play, Reset, Practice and View tappable. Check the recent shortcuts with the keyboard visible and the MIDI indicator on connection, playing and disconnection. The [browser checks](DEVELOPMENT.md#fork-contribution-checks) use simulated device profiles.

- [ ] **Practice audit device checks.** On an actual touchscreen and iPad, play overlapping chords, lift in either order, retap and try large keys in landscape. Check the first audible note from a cold load and release while sounds load. Verify MIDI lights and WLED go dark after pause/reset on a held chord. [Simulated checks](DEVELOPMENT.md#practice-and-library-audit-checks)

Each item consolidates checks previously repeated under several updates. Prior passing checks remain valid for their recorded scope; these are the remaining cases, not instructions to rerun everything after every update.

- [ ] **WLED palette acceptance on the strip.** Try default and custom hand, black-key, active, wrong and calibration colors on physical hardware. Compare expected and future notes at normal viewing distance and brightness, especially dim future tints. Browser frame checks cover the editor, reset and saved settings. Physical HTTP/DDP output and shade acceptance remain pending. [Behavior](MIDI_AUDIO_LED.md#optional-black-key-colors) · [Validation](DEVELOPMENT.md#black-key-led-color-checks)

- [ ] **Expressive playback acceptance.** [Automated checks](DEVELOPMENT.md#basic-expression-checks) cover staccato, accents, fixed dynamics and hairpins. Confirm the [demo ramps](MIDI_AUDIO_LED.md#expression-comparison-demo), note lengths and balance through your usual piano and MIDI or virtual instrument output. Complex scores may still have ambiguous staff or voice markings. Listen for clean pedal changes in K.397 measures 7 and 13. Rubato and advanced articulations remain outside this feature.

- [ ] **Playback and feedback (FIX-003/FIX-004 and later regression acceptance).** Real-score loop count-in, final-note sustain, early-input chords, rests/hidden notes, long ties, repeats/endings, and pause/restart/load during count-in; measured metronome synchronization and physical MIDI/audio/LED cleanup. Include original MXL and protected side-shifted chord, ornament, lead-in and complex clef-change geometry cases (including real C/octave/transposing-instrument clefs). Simple-score browser tests and mocked regressions have passed; use [practice](PRACTICE_ENGINE.md) and [rendering](RENDERING_AND_TRANSPOSE.md) guidance for the remaining cases.
- [ ] **Transformed scores (FIX-005 acceptance).** Physical MIDI and listening remain open. [Simulated input in Chrome](DEVELOPMENT.md#transpose-spelling-checks) passed transpose → save → reopen → hand assignment → loop.
- [ ] **Device settings (FIX-007 and later preference changes).** Verify audible saved MIDI output volume on startup/reconnect, and current audio/MIDI/WLED preferences and routing on actual hardware. No-device tests do not establish audible/device behavior. See [MIDI/audio/LED guidance](MIDI_AUDIO_LED.md).
- [ ] **Import and browser workflows.** Real converted-format imports and a disposable-data library/settings transfer between browser profiles/origins; verify the current app through VS Code Live Server. Isolated IndexedDB merge/rollback tests and Node-served browser checks already passed. Do not mutate or clear the user's library for testing. See [storage guidance](SCORES_AND_STORAGE.md).
- [ ] **Hosting and devices (remaining FIX-001/FIX-002/FIX-006 acceptance).** Check Mac launchers, remote LAN/iPad access, deployed assets, and install/relaunch with existing shortcuts. The v1.4.0 local Chrome check verified the displayed version and asset URLs with the manifest available and with its request blocked. The Windows launcher was exercised on October 30. [Hosting guidance](DEVELOPMENT.md#hosting-and-version-display)

### Storage limits (remaining INV-007 investigation)

- [ ] **Physical limits and interrupted access.** Actual quota exhaustion, permission revocation during settings rollback, extreme duplicate-heavy libraries and memory pressure. Use disposable profiles/origins; never fill the user's shared storage quota or clear site data. Completed coverage includes 3,200 real IndexedDB entries, 10,000-entry planner fixtures, bounded quota-error rollback/retry, opaque-origin denial, and full-app blocked-storage startup/control checks. See [stress results](CHANGELOG.md#2026-10-30--large-library-and-storage-failure-checks-no-application-release) and [unavailable-storage recovery](CHANGELOG.md#2026-10-30--unavailable-storage-recovery-no-application-release). Simulated failure is not physical quota testing.

## Optional improvements

These are maintenance or product recommendations, not confirmed runtime failures or approved feature work.

- [ ] **Large library reads.** Opening Scores still reads and sorts all records. First search extracts embedded titles. Profile large MXL collections before considering a separate metadata index or a storage migration. [Local measurements](DEVELOPMENT.md#startup-and-large-library-checks)

- [ ] **Regression fixtures and remaining coverage (ENG-001/ENG-002).** Expand timing-math coverage and add redistributable MusicXML fixtures for repeats/endings, one-hand gaps, hidden notes, unisons, clef changes, dots and long ties. The [voice fill duet](../tests/voice-fill-browser.cjs) now covers cross-staff voices and reused part voice IDs. The original request to establish focused regressions is fulfilled for loop gating, callback ownership, transpose octaves and server handling; see [existing checks](DEVELOPMENT.md#checks-available-today).
- [ ] **MIDI helper consolidation (ENG-003).** Consider removing duplicate global output helpers after channel, velocity, echo, routing and note-off coverage protects their behavior.
- [ ] **Diagnostic cleanup (ENG-004).** Correct misleading success-at-error-level logging and review legacy help fragments and stale comments. The unused synth cleanup function was removed with Simple synth.
- [x] **Vendor inventory (ENG-005).** Recorded [bundled versions, source comparisons and notices](VENDOR_INVENTORY.md). Distribution review is tracked [before release](#before-the-next-release).
- [ ] **Helper version guidance (ENG-006).** Reconcile package/runtime version reporting and document app versus helper/protocol version policy.

Maintenance evidence: [review recommendations](CODE_REVIEW_2026-10-20.md#maintenance-recommendations). Longer-term scales, triads, arpeggios, chord progressions and bundled desktop runtimes remain [unapproved product ideas](PROJECT_CONTEXT.md#future-ideas-not-implementation-requests).

## Completed or superseded work

- [x] Match Guitar Trainer’s PDF action order. Keep measure setup visible, flatten scan commands and return to reading on reset. [Controls and persistence](DEVELOPMENT.md#pdf-placement-and-menu-checks)

- [x] Put both clear actions and the full reset directly in the PDF menu. Keep page selection in the marking toolbar and explain automatic beat markers briefly after setup. [Menu checks](DEVELOPMENT.md#pdf-placement-and-menu-checks)

- [x] Offer automatic and manual note placement for every playable format, label PDF grading feedback and expose the scan tools directly. Reorganize Practice, Audio / Routing, Settings, Tempo and library actions. [Coverage](DEVELOPMENT.md#pdf-placement-and-menu-checks)

- **[Start screen](UI_CONTROLS.md#menu-organization-and-status).** Placed the Guitar Trainer Studio link below the file formats with a short note about stringed instruments and multimedia sync. Checked its new-tab target in Chrome at 320, 390 and 1280 px.

- Point the GitHub README to the LED setup guide in Markdown and use the HTML viewer from the website README. [Implementation and validation](CHANGELOG.md#december-9-2026---open-the-led-guide-from-the-readme)

- Library PDF storage and backups now retain score-specific boxes and repeat mappings. The version-1 backup regression checks all bundled entries without assuming a fixed demo count. [Library PDF checks](DEVELOPMENT.md#companion-pdf-checks)

- Matched Guitar Trainer's companion attachment flow. A new pair starts in Mark measures for drawing or optional detection. A pair with saved boxes returns to reading view. [Practice guide](COMPANION_PDF.md)

- Ported whole-score PDF detection and review from Guitar Trainer `85803aa`, including numbering checks, hand-mark protection and saved-map reopening. [Workflow](COMPANION_PDF.md#correct-the-printed-boxes) · [Browser checks](DEVELOPMENT.md#companion-pdf-checks)

- Corrected the uneven Scores action rows after adding Attach PDF. [Layout and viewport checks](CHANGELOG.md#2026-11-24--scores-menu-layout)

Keep detailed implementation and validation in [CHANGELOG.md](CHANGELOG.md), rather than repeating completed checklists here.

- **Expressive comparison demo:** added an original eight-measure study to permanent Demo Scores with staccato, accents and explicit crescendo/diminuendo targets. Playback strengths remain unchanged; listening acceptance remains above. See [validation](DEVELOPMENT.md#expressive-comparison-demo-checks).
- **Short hairpin boundaries:** separate source metadata now recovers all 17 Chopin wedges, including the four previously collapsed spans. Original MXL rendering, note/grace/cue data and engraving remain unchanged; off/on mode comparisons passed. See [validation and remaining limits](DEVELOPMENT.md#source-hairpin-boundary-checks).
- **UI-001/UI-002:** numeric controls and thinner cursor implemented; owner acceptance recorded October 20. That acceptance does not cover later playback patches.
- **FIX-001–FIX-007:** server request/path protection, final-loop note gating, playback callback ownership, enharmonic octave transposition, deployment-relative paths and saved MIDI output volume implemented. Remaining acceptance is listed once above.
- **October 30 requests:** updater removal/release link, permanent demos, appearance, downloads/folder exports/search, launcher alignment, import feedback, Save a copy/current status, menu cleanup and duplicate-aware backup merging implemented.
- **INV-001:** real bundled OSMD scores confirmed truncated multi-segment tie lengths; ordered traversal is fixed with Node and parsed-score playback/feedback regressions. Audible/device sustain and complex timing acceptance remain above. See [evidence](CHANGELOG.md#2026-10-30--multi-segment-tie-duration-no-application-release).
- **Resize geometry:** confirmed unnecessary same-width redraws move rest glyphs and active targets retain stale coordinates after zoom. Width-gated resize and source-note anchor refresh address these cases; see [validation and limits](CHANGELOG.md#2026-10-30--resize-geometry-and-pending-feedback-anchors-no-application-release). Broader geometry/hardware acceptance remains above.
- **INV-002:** same-pitch playable groups now retain all cached feedback anchors while keeping one credit/penalty. Real-score and isolated regression evidence, plus remaining geometry/hardware limits, are in [the change record](CHANGELOG.md#2026-10-30--unison-feedback-and-practice-button-no-application-release).
- **INV-004:** clef-change wrong/unanchored feedback now uses active score-position clefs rather than assuming staff 1 is treble and other staffs are bass. Real-score comparisons and input coverage are recorded in [the change history](CHANGELOG.md#2026-10-30--clef-change-feedback-no-application-release). Real C/octave/transposing-instrument and broader complex-geometry/hardware acceptance remain outstanding.
- **INV-003:** missing-XML assignment identity now uses original source contents, with isolated Node and real-MXL browser coverage. The old shared empty identity remains untouched and unused; see the [fix and limits](CHANGELOG.md#2026-10-30--hand-assignment-identity-without-xml-no-application-release).
- **Keyboard size changes:** current targets now rebuild when expanding/shrinking the selected range; active practice pauses through existing cleanup. All eight unchanged presets passed boundary checks and Moonlight passed real-score refresh checks in all modes. See [validation and limits](DEVELOPMENT.md#keyboard-size-checks); physical endpoint acceptance remains under INV-005.
- **Storage follow-ups:** large-library matching improvements, transaction rollback/error recovery and app-wide unavailable-preference handling implemented with isolated regression coverage. Settings backup schema/value validation is also implemented with legacy compatibility and isolated Node/browser tests. The storage-limit and real-profile acceptance cases above remain open.
- Removed obsolete updater acceptance, duplicate hardware/geometry/hosting checks, and the stale blanket request to establish tests. Historical change records retain their original evidence and limitations; this cleanup does not mark unperformed tests as passed.
