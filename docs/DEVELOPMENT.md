# Development and regression checks

Project rules live in `../AGENTS.md`; module ownership lives in `ARCHITECTURE.md`. This guide describes the development workflow and verification evidence expected for future changes.

Use the [developer index](README.md) for task-specific guides. The [October 20 review](CODE_REVIEW_2026-10-20.md) lists known reproduced defects and conditional risks; do not treat them as passing regression checks. Record meaningful future changes using [CHANGELOG.md](CHANGELOG.md).

## Practice sheet checks

December 20, 2026. The [converter dialog test](../tests/homr-browser.cjs) checks failed and successful states, keyboard expansion, identical masked bytes on retries and opening the untouched PDF. The [file drop test](../tests/score-file-drop-browser.cjs) checks matching-score choices, screenshot shortcuts and the Soundslice notice. Chrome also switched between valid and invalid simulated movements and recovered the original file through **Back to PDF**. The installed official homr, Audiveris and browser homr each opened the eight-measure **Five White Keys** example. Physical touch and native tablet paste remain separate checks.

Run `node tests/desktop-audiveris.cjs` for both local routes, origin and host restrictions, missing installations, malformed requests and homr page logging. Run `node tests/homr-browser.cjs` with Chrome, Playwright and the loopback server for simulated engine selection, retry, invalid exports, exclusions, pairing and offline positioning. Set `PT_TEST_HOMR=1` to use an installed official homr for the final conversion. The expected eight measures refer to 1.0.0. Set `PT_TEST_ORIGIN` to the local server origin when using a different port. Run real converter suites sequentially. The two engines share a job slot.

`node tools/homr/setup.cjs --check` reports discovery without installing anything. [Player setup](../README.md#optional-desktop-pdf-analysis) uses a private Python environment. The Windows setup check in an isolated home with Python 3.12 installed 1.0.0, initialized six CPU models and checked for the latest compatible stable version, which stayed at 1.0.0. A two-page Faber trial reported progress on both pages and returned 32 measures. A competing Audiveris request returned 409. Aborting a separate request during recognition released the job and stopped the observed child processes. This checks the transport and output shape. See [distribution review](HOMR_DISTRIBUTION.md) before changing packaging.

Run `node tools/homr/verify-browser.cjs` to check the pinned reader files. With Playwright, Chrome and the test server, run `node tests/web-homr-browser.cjs` for static HTTPS under a subdirectory, cancellation, page assembly, cached conversion after reload, removal and attachment. Use `PT_WEB_PDF` and `PT_WEB_BARS` for a private multi-page fixture and its expected measure count. Set `PT_WEB_RANGE=1` for HTTP 206 model downloads. The default exercises whole-file HTTP 200 responses. Keep user scores out of Git. See [browser updates](HOMR_DISTRIBUTION.md#proposed-web-release-and-updates).

Run `node --test tests/score-excerpt-layout.mjs` and [the image checks](#images-and-scanned-pdfs). With Chrome, Playwright and the local server, run `node tests/score-excerpts-browser.cjs`. Set `PT_TEST_AUDIVERIS=1` for installed desktop recognition and `PT_TEST_SCREENSHOTS` to a temporary directory for layout screenshots. Run `node tests/pdf-first-score-browser.cjs` for the unchanged whole-document route.

Run `node tests/score-excerpt-tools-browser.cjs` for suggestions, bookmarks, exclusions and the manual converter handoff. Run installed Audiveris checks sequentially because the launcher accepts one job at a time. With `PT_TEST_AUDIVERIS=1`, Chrome opened eight measures from a copy of Five White Keys with the title hidden and verified that the attached original was byte-identical. The two-page test intercepts the local request and checks that selected pixels are white, other music remains and page sizes match. The attached-score analysis test uses a simulated launcher error to check recovery. The external conversion test pairs a local MusicXML fixture with the exact downloaded PDF and finds four written measures. No external service receives a file.

The same test opens source PDFs through both pickers and checks direct reopening, separate page and zoom settings, starring, unstarring, eviction after six more files and **Forget**. It verifies the remaining IndexedDB keys and inspects a narrow layout. A separate check in a temporary Chrome profile starred a two-page fixture, closed the browser, moved the original fixture copy and started a new Chrome process. Selecting the favorite restored page 2 at 200% zoom.

The marker regression now waits for the note-position review to close after saving before reloading the library. Reloading immediately after the click could interrupt the asynchronous save.

December 19, 2026. Chrome assembled three passages from two pages, matched the downloaded PDF to the attachment byte for byte, found six measures with the matching MIDI and reopened the library entry. A synthetic 264-page book jumped to the last page with 297,459 bytes read from a 10 MB local file. This measures the PDF viewer’s range requests. Recent PDFs now also save a full local copy of each source. A real book with a different page tree, compressed images or fonts can require more. The direct and excerpt workflows each opened eight measures of Five White Keys through installed Audiveris. The two selected rows yielded the same PDF bytes in the desktop request and the attachment. These checks establish handoff and measure counts only. They do not verify every transcribed pitch or duration.

Inspected the editor at 320, 390, 768, 1024 and 1280 pixels. Chrome retargeted a second touch near a handle to the first passage and consumed the next tab tap following a fast drag. The [browser regression](../tests/score-excerpts-browser.cjs) now exercises the corrected drawing, resizing and tab switch at 390 pixels. Also checked simulated screenshot pastes, an image with two separate areas, the low-detail warning, different sizes, page breaks and cancellation with an existing attachment. Physical tablet interaction, native clipboard permissions and recognition on a personal method book remain owner checks.

## PDF row repair

The [split navigation check](../tests/split-navigation-browser.cjs) also uses the direct Tool selector at phone width. Check splitting on two pages without reopening a row dialog, joining back, the saved count, note review and library reopen. Keep some of the PDF visible in a narrow side-by-side view.

In **Mark measures**, move both outside **↔** handles on each line. Drag a shared divider normally, then tap it and drag each edge independently. Close the gap by bringing the edges together. The split navigation test checks draft cancellation, arrow keys, dragging, both edges on a single measure, reopening a gap, a reviewed note’s page position and library reopen.

On December 18, isolated Chrome showed both line starts on Five White Keys. At 390 px, canceling a simulated touch drag restored the box. After dragging past the time signature and choosing **Done marking**, the first Wait for Me marker lined up with middle C at 1366 px. A physical touchscreen remains unchecked.

In Mark measures, test the top and bottom handles with **Height** set to **Measure** and **Whole row**. The split navigation test checks a pending height change and cancellation, a bottom drag in each mode, repeated keyboard adjustment of the top, unchanged barlines and untouched boxes on the next page. Height edits on saved boxes keep embedded note positions and flag the geometry as manually edited.

Run `node --test tests/pdf-measure-detection.mjs` and `node tests/split-navigation-browser.cjs` with the local server. The browser checks cancellation, splits and joins across a page break, overflow, and reviewed positions through a library reopen. On the six-page Tall & Tan PDF the original detector returned 62 boxes. A fresh scan in both trainers found 80, and each box contained its corresponding printed measure number. On page 5 all four rows had four measures.

## Headless score collections

Run `node tests/score-collection-browser.cjs "path/to/scores" "new-report.jsonl"` with Node 22+, Playwright and Chrome. The [runner](../tests/score-collection-browser.cjs) starts its own loopback server. It recursively opens MusicXML, XML, MXL and Guitar Pro inputs through the real file picker in isolated headless Chrome. Use a directory outside the app and public site. `PT_PREFIX` filters filenames, `PT_JOBS` defaults to 2 and `PT_TIMEOUT_MS` to 30000 per file. Omit the report path for standard output. A successful process exit indicates a completed scan. Inspect the individual rows for findings.

Each score uses the default practice selection. The runner walks the OSMD iterator, records the first 100 measure visits and checks tempo validity. It sends eligible optional pitches and every whole-number target through a simulated Web MIDI input in Realtime, advancing the score directly between steps. It checks the centers of actual green hits and separately painted red misses against individual VexFlow SVG paths within one CSS pixel, including repeat visits. It also looks for extra circles. TAB digits and unavailable paths are counted separately. The [written onset comparison](../tests/osmd-onset-audit-browser.cjs) uses the loaded XML, including the conversion output for GP. Its differences and unsupported inputs are independent of replay status. A clean replay cannot prove correct import, intended repeat order, physical latency or audible timing.

### Playback order review

All 40 files with different performed routes reopened in both apps. Eleven now agree with independently checked routes. Three changed in Piano and nine in Guitar, with one shared correction. Of the 29 remaining differences, 14 involve unclosed repeat signs, ten involve competing GP directions or endings, and five have unclear or unnumbered XML instructions. In LilyPond 45e, for example, all four ending numbers in the opening pair are empty. The first ending repeats in Piano. A general rule to relabel unnumbered endings could also change their engraving.

The [measure boundary tests](../tests/measure-boundaries-browser.cjs) cover silence, matched jumps, negative controls, unchanged source and all three modes. The [empty measure reference](https://github.com/musescore/MuseScore/blob/2ee8a343fe02dd85b088aad4838013e32920f278/src/importexport/musicxml/tests/data/testEmptyMeasure_ref.xml) specifies three beats of hidden rest. Expect one extra rest against the blank input in the written XML audit. The [misplaced Coda reference](https://github.com/musescore/MuseScore/blob/2ee8a343fe02dd85b088aad4838013e32920f278/src/importexport/musicxml/tests/data/testDSalCodaMisplaced_ref.mscx) agrees with the normally placed example. Both now return from 10 to 2, play 3 and continue at 11.

The [three-pass regression](../tests/three-pass-endings-browser.cjs) checks the first ending, an early Fine, MIDI input and unchanged engraving across redraw. Pass the alphaTab guitarpro8/timer.gp path as the optional argument to check the original conversion. Its timers and endings require 19 visits. Each live mode credited 76 attacks with zero wrong. The synthetic study retained the stopped iterator and cursor position after reflow in all three modes. A separate Wait probe also repeated the full study twice using a loop.

The 40-file replay credited 3,946 attacks and checked 3,938 feedback positions. Eight visits on slash notation had no measurable head. The wider rerun opened 1,005 of 1,010 XML and MXL inputs with the same five known rejections. Only the two expected XML routes changed. All 42,607 attacks and 41,827 measured head positions passed. The simulated input checks do not evaluate audible timing, hardware MIDI or LEDs.

### Score import and MIDI recheck

The second December 16 run opened 1,540 of the same 1,548 files. The five unmarked UTF-16LE MuseScore exports and MozaChloSample.mxl now open. The [import regression](../tests/score-import-compat-browser.cjs) checks the bytes delivered to OSMD, recovery of the declared big-endian root, saved source identity and failed replacements. The initial run below remains the comparison baseline.

LilyPond 01d previously waited for MIDI 58.5. All four scores with fractional pitches finished Wait in isolated Chrome after the fix. They kept 34 microtonal notes in the engraving and accepted the other 14 attacks with zero errors. The [mixed chord test](../tests/fractional-pitches-browser.cjs) exercises Wait, Follow and Realtime, including a deliberately wrong neighboring key. The collection report counts unsupported written pitches separately from impossible grading targets. This includes eight out-of-range visits in two converted high-pitch files.

All 65,770 required inputs earned credit, 461 optional inputs added no errors and 152 files had no targets. All 64,990 measured notehead visits passed the green and red placement checks, including 6,326 repeat visits, 6,008 with accidentals and 2,018 with dots. The same 135 visits with measure-repeat signs lacked measurable heads. The scan also excluded 1,362 TAB digits.

The 13 independent XML flags comprise five staff or voice identity differences, two backups before the bar start, two inconsistent rest lengths and four conflicts between duration and tuplet notation. These scores passed input replay. The flags do not establish a scheduler error. The comparison could not evaluate 64 other files.

Eight inputs still fail. Three GP probes have unsupported headers. LilyPond 13a exceeds the supported key range, 33e uses invalid octave shifts and 33j connects dotted quarters with tremolo beams rejected by VexFlow. MuseScore testInvalidTimesig has an invalid meter and testOctaveShift requests a size 22 shift. These five notation errors now explain the relevant limit. The app preserves the prior score and does not rewrite the music to force rendering.

### December 16, 2026 collection run

| External collection | Files | Opened | Graded inputs | Head visits checked |
|---|---:|---:|---:|---:|
| [LilyPond 2.26](https://lilypond.org/doc/v2.26/input/regression/musicxml/collated-files.html) | 161 | 158 | 1,880 | 1,861 |
| [alphaTab 1.9.0 GP3–8](https://github.com/CoderLine/alphaTab/tree/v1.9.0/packages/alphatab/test-data) | 220 | 220 | 19,870 | 19,822 |
| [MuseScore GP and bends](https://github.com/musescore/MuseScore/tree/2ee8a343fe02dd85b088aad4838013e32920f278/src/importexport/guitarpro/tests) | 318 | 315 | 3,290 | 3,338 |
| [MuseScore XML inputs](https://github.com/musescore/MuseScore/tree/2ee8a343fe02dd85b088aad4838013e32920f278/src/importexport/musicxml/tests/data) | 310 | 303 | 3,944 | 3,891 |
| [OSMD 3.0.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/tree/7194ae69ccaf2f333f6c1ea1940ac2ab21aefc06/test/data) | 503 | 503 | 28,274 | 27,862 |
| [MusicXML.com XML and MXL pairs](https://www.musicxml.com/music-in-musicxml/example-set/) | 36 | 35 | 7,944 | 7,648 |

At 1100 × 900, 65,202 required inputs earned credit and 461 optional pitches caused no errors. All 64,422 measured head visits had centered green and red feedback, including 6,326 repeat visits, 5,860 with accidentals and 2,017 with dots. Categories overlap. The scan excluded 1,362 TAB digits and could not measure 135 entries in eight scores with measure-repeat symbols. The [double-sharp control](../tests/osmd-marker-placement-browser.cjs) showed zero displacement with indexed placement. Forcing the indexed mapping off still puts the legacy fallback 14.03 pixels from the head. No live misplacement was reproduced.

Of 1,548 paths, 150 produced no practice targets, four scores contained 34 fractional targets and eight had the unavailable heads above. Of the 1,534 opened scores, the independent XML audit flagged 13 for review and could not compare 64. Examples include missing voice identifiers, unusual staff assignments and tuplet durations in conflict with notation. No timing changes followed from these flags.

The 14 rejections include LilyPond 13a (extreme keys), 33e (invalid octave shift) and 33j (beamed tremolos), three deliberately unsupported GP headers, five MuseScore UTF-16LE exports without a byte order mark, MuseScore testInvalidTimesig and testOctaveShift, and MozaChloSample.mxl. The last has the same XML bytes as the working uncompressed file. Keep the original MXL path for any investigation.

The [live MIDI regression](../tests/hidden-notes-browser.cjs) runs separately against the local server. A two-note study went from two correct and one error when playing a hidden D to two correct and zero errors. The extended study checks a hidden chord member, skipped beats, a hidden grace, a visible unison and an unrelated wrong note. All three modes returned six correct and only the intentional error. The [ornament tests](../tests/ornaments-browser.cjs), repeat, cross-staff, unison, queued-input, marker placement, beam reflow and 23 bundled score onset checks also passed. Physical MIDI, listening, LEDs and real tablet checks remain open.

## Qualifying OSMD updates

Run the [maintainer tool](../tools/osmd/qualify-osmd.cjs) from the `dev` Git checkout with Node 22 or newer, Git, `tar`, Playwright, and Chrome. Use a version such as the currently bundled 3.0.0 to rehearse the workflow.

```powershell
node tools/osmd/qualify-osmd.cjs 3.0.0
```

If Playwright is installed outside the checkout, set `PT_PLAYWRIGHT_MODULE` to its module folder. The tool checks the exact npm archive against npm's SHA-512, stages the unmodified browser bundle in a temporary copy of tracked app files, and starts a private loopback server. It runs the existing feedback, beam reflow, clef, unison, cross-staff, repeat, alternate-ending, and rest checks. The [native and hooked rest comparison](#oversized-rest-investigation) blocks installation if upstream behavior changes, even if notes still land correctly with the hook. Read the reported temporary folder for `report.json`, per-check logs, and the upstream license. `--archive FILE` can reuse a downloaded archive. It still checks the exact version against npm.

For a changed bundle, prepare a reviewed notice that includes the complete package license and the relevant bundled dependency notices. Supply it with `--notice FILE`. The notice for the already recorded bundle is reusable. After all required checks pass, the tool offers to install. In a noninteractive shell, use `--install` to request installation after a fresh run of the checks in that invocation. Close app tabs first. The tool verifies the checkout is still the one tested, backs up replaced files under `tools/osmd/.backups/`, and installs the tested bytes with an updated asset revision and [vendor record](../assets/js/osmd-vendor.json). The report identifies the backup. Review the resulting Git diff and source notes. To roll back an installation, restore the listed files together from the backup.

Before publishing, check listening, physical MIDI/LEDs, tablet feedback, and owner scores such as Mozart K.397. The automated run reports these as manual checks. The updater is a Git-checkout tool and is excluded from player ZIPs.

## Updating webmscore

Use `node tools/check-webmscore.cjs` from the project root with Node 18 or later. It compares the converter used by the importer with the npm latest tag and checks the local files are present. It runs only when requested, makes one registry request and writes nothing. On December 16, 2026 both versions were 1.2.1 and the ten source archive checksums matched.

1. Review the tagged core license and changelog, JavaScript wrapper, third-party terms, source downloads and build inputs. The npm license field alone does not specify a GPL version. Check [source and notice requirements](VENDOR_INVENTORY.md#webmscore-sources).
2. Verify the npm tarball against the registry’s SHA-512, extract the complete package into a fresh version directory and update `js/midi-import.js` to use its local `webmscore.js`. A new directory keeps the loader, WASM, data and memory files together across cached upgrades. Preserve upstream bytes in Git. Remove superseded packages from the distribution.
3. Refresh [source instructions](../assets/vendor/webmscore/SOURCE.md), checksums, licenses, notices, the vendor inventory and links in the guide and release notes. Run `node assets/vendor/webmscore/fetch-sources.cjs --check` to verify the ten source downloads (about 225 MiB). Check the extracted ZIP and live site. Keep equivalent access to matching sources available.
4. In isolated Chrome run `midi-hands-browser`, `score-file-drop-browser`, `gpx-pickup-browser`, `first-session-browser`, `transpose-reset-browser` and `practice-transfer-browser` from `tests/` as Node .cjs scripts. Check real files from different versions too. Preserve original MXL bytes for OSMD and test the metadata fallback separately.

**December 15, 2026 migration.** The official 1.2.1 engine first produced incorrect grading targets for the MIDI string fixture in formats 0 and 1. A contrabass G2 became G3. A mixed fixture also changed a clarinet G4 to A4. Applying the MusicXML transposition interval on new MIDI file imports restored the sounding notes. Both formats passed with staff assignments, D-major accidentals, octave crossings, four target keys and reopening. File drops, generated MSCX/MSCZ, converter retry, original MXL bytes, transposition reset and practice transfer passed. The [upstream converter fixtures](https://github.com/LibreScore/webmscore/tree/v1.2.1/src/importexport/guitarpro/tests/data) `repeated-bars.gp`, `tempo.gp3`, `fade-in.gp4` and `heavy-accent.gp5` all opened through the file-drop test. The [pinned GPX](#real-gpx-pickup-check-november-29-2026) produced 22 measures with a quarter-beat pickup. Using the repeat-study PDF as a mapping fixture, labels 0/1, seeking and library reopen passed. This checks mapping mechanics independently of the printed edition. Forcing direct MXL extraction to fail returned all 28 Musette measures via webmscore and preserved the original input bytes. No independent WebAssembly rebuild or physical-device acceptance.

## Release rehearsal

[Owner checklist](RELEASE_CHECKLIST.md) · [Release notes](RELEASE_NOTES.md) · [Packaging and unresolved distribution questions](VENDOR_INVENTORY.md#release-review)

**v1.63.** `main` now uses the [unmodified OSMD 3.0.0 bundle](VENDOR_INVENTORY.md#engraving-notices). For the final build, rehearse upgrades from both v1.61 and v1.62-rc.1. Verify the page loads the new renderer and matching trainer scripts from a warm cache. Repeat the [feedback](#feedback-comparison-checks), [tempo](#metronome-timing), [rest](#oversized-rest-investigation), [same-pitch](#same-pitch-comparison) and [queued MIDI](OSMD3_RESULTS.md#queued-input-in-wait-and-follow) checks. The [OSMD comparison results](OSMD3_RESULTS.md) identify the exact builds tested.

### December 16 checks for v1.63

Chrome reopened the score, hand edits, PDF and markings, routing and calibration after upgrading from both v1.61 and v1.62-rc.1. Each pair of backups also restored in a fresh profile. Use the [upgrade test](../tests/release-upgrade-browser.cjs) below for v1.61. For the second pass, set `PT_OSMD_UPGRADE=1` and pass the extracted v1.62-rc.1 folder first. Remove that override afterward. The second pass checks the switch from 1.9.7 to 3.0.0.

All 26 Node suites passed, including the [startup order](../tests/hosting-paths.cjs) with `score-tempo.js` and `score-rests.js`. Isolated Chrome checks covered indexed placement and fallback, unisons and early credit, queued Wait and Follow input, both repeat timings, tempo steps and the independent Wait click.

The [private Mozart replay](../tests/osmd-midi-score-browser.cjs) matched all 1,099 steps and 1,610 correct presses with no wrong notes. The [passage check](../tests/osmd-passage-browser.cjs) covered printed measures 30, 34, 44, 53–56, 60 and 69. It flagged zero of 199 sources in each layout and recovered all 447 beam paths after resize and zoom. [Backup, transposition, reset and reopen](../tests/osmd-rest-roundtrip-browser.cjs) passed for the MXL and a synthetic score. The [four known rest length differences](OSMD3_RESULTS.md#hidden-rest-timing-in-practice) remain documented. These checks used simulated input and muted sound. See the [device checklist](RELEASE_CHECKLIST.md).

**Published v1.63.** The [stable release](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.63) and the Pages build both used `b4cdd78`. All 1,114 files in the GitHub ZIP matched their Git objects, including 480 layered samples and the three executable Mac launchers. The packaged app opened all five demos, played the Quick start keys, reopened a marked PDF and passed guide, startup, practice transfer and library PDF checks. Checksums of 85 hosted files matched the ZIP. Both the apex and www addresses served 1.63. The switch to `main` as the Pages source kept the same commit, custom domain and HTTPS.

### December 15 rehearsal for v1.62-rc.1

**Returning users.** Extract an archive of tag `v1.61` (commit `3b9bf0a`) outside the app. Run [`node tests/release-upgrade-browser.cjs "path to v1.61" "path to candidate"`](../tests/release-upgrade-browser.cjs) with Playwright and Chrome. The candidate defaults to the working tree. The loopback fixture keeps JS and CSS fresh in Chrome's cache for one hour and serves each build's actual manifest. It uses disposable contexts without MIDI or external requests. No version files are edited.

Before the fix the old PDF module failed while binding to the updated page. Reusing a browser profile now loads the candidate reader and dependencies. The grand staff repeat score, PDF bytes, measure box, mapping, hand change, dark appearance, routing, volume and LED calibration survived. A second profile restored both v1.61 payloads through the import controls. Run `practice-transfer-browser` and `library-pdf-browser` separately to cover current hand overrides, history, loops, merge behavior, storage faults and PDF adjustments. Keep the release version and fallback synchronized when publishing. The loopback test cannot verify a live CDN or an installed shortcut.

**Salamander deployment.** With the previous main branch (`9d93ae5`) cached, Chrome reused the older trainer scripts at version 1.61. The new menu appeared but selecting Concert never showed Apply. With the asset revision in place, the same profile fetched matching scripts and styles and showed Apply without starting a sample load. The cached upgrade and fresh backup import from the v1.61 tag also passed with both builds reporting 1.61.

### Restoring older backups in v1.62-rc.1

December 15, 2026. Tested the downloaded candidate ZIP in disposable Chrome profiles with example scores and preferences. The [upgrade test](../tests/release-upgrade-browser.cjs) passed with both the official v1.61 download (`3b9bf0a`) and the earlier website (`03a27ab`). These builds display the same version but use different library database versions. Opening the original v1.61 build after a database upgrade can prevent access to the library. Preserve browser data and use the newer build to reopen it.

- Settings from all 35 earlier tags (v1.0.0 through v1.6.0) passed validation with their defaults. Customized exports from each restored through the candidate's file input and reloaded. Import replaces global preferences. Missing piano quality defaults to Enhanced. Missing expressive playback stays off. Retired Simple synth and virtual LED flags are ignored. Separate MIDI Out left/right flags from before v1.1.3 do not select Assigned hands. Input velocity and live low-latency monitoring stay enabled.
- **Legacy zoom exception.** v1.0.0 through v1.0.7 could save 151–200% zoom. The candidate rejects the settings file before writing anything. Changing only `pt_trainerZoom` to `"150"` in a copy of a 200% v1.0.7 backup allowed it to import. Starting with v1.0.8 the control caps zoom at 150%.
- Library exports from all 35 tags merged into the candidate. Repeating imports and reloading retained 109 fixture scores, 35 folders and four PDF attachments without duplicates. Checked MusicXML and MXL data, folder placement, PDF bytes and measure markings. These tests used generated backups and did not access personal libraries.

### First session and practice checks

**First session.** With the local server running, use `node tests/first-session-browser.cjs`. The desktop and 390 px checks covered menu labels, denied MIDI permission, no devices, a lost and restored input, the last accepted key, DDP helper loss and recovery, HTTP JSON fallback, and a valid MIDI import after rejected files. Requests to the helper and controller were intercepted. The score stayed usable after failed opens. The guide test also covers denied storage. The MIDI stall comparison now loads the original application scripts with their matching HTML and CSS. The old miss reproduced, and the current on-time, late, untimestamped and expired cases passed.

**Practice.** Chrome 159, simulated MIDI at 120 BPM, feedback enabled. Run `node tests/practice-latency-browser.cjs` with each set of arguments. Each trial included one intentional extra note. All three finished with the expected grades. These are controlled short sessions with muted browser output.

| Arguments | Correct | Wrong |
| --- | ---: | ---: |
| `realtime 32 120 on fixed one notation` | 1,536 | 1 |
| `wait 8 120 on cued one pdf` | 384 | 1 |
| `follow 8 120 on cued one split` | 256 | 1 |

**Reflow.** Used the inspection function in [the geometry comparison](../tests/staff-geometry-comparison-browser.cjs) at 1280 × 820 and 100%, then 740 × 820 and 125%, then back. This run predates the demo selection change. Feedback painting left beam paths unchanged. Für Elise measures 1, 2, 6 and 15 returned to identical marker coordinates. Moonlight Sonata measures 1, 2, 15, 40, 52 and 60 showed a first-return vertical difference up to 0.8492 SVG units across 97 marks. All 300 beam shapes matched after accounting for vertical translation. The 568 endpoints close enough to compare to stems shifted by less than 0.00043 SVG units relative to them. The other 32 were outside the proximity check. The second cycle matched the preceding layouts exactly. Keep the [separate notehead investigation](FEEDBACK_AND_OSMD_PLAN.md) and real long-session checks open.

### Candidate checks on December 15

Windows and Chrome 159 in disposable profiles. The long run, listening measurements, launcher and upgrade rehearsals started on `18903eb`. The two fixes below have separate regression tests. See the [owner checklist](RELEASE_CHECKLIST.md) for physical checks.

- **Long session.** A local variant of [practice latency](../tests/practice-latency-browser.cjs) ran Wait for Me with feedback on for 11 min 15 s. At 40 BPM, simulated MIDI played 1,600 three-key groups across 100 measures with one deliberate extra key. All 4,800 targets and the one wrong note were counted. The peak live marker counts sampled after attacks in successive quarters were 4, 3, 3 and 3. All three anchors remained distinct at seven checkpoints across 960–1280 px and 85–115% zoom. The longest animation gap was 3.67 s during zoom under concurrent load. Retest on an ordinary score before judging playing latency.
- **Timing and sound.** Repeat and ending order, D.C., D.S., Coda and Fine, count-in, metronome, timestamped MIDI during a stall and transport recovery passed their browser checks. For the Expressive Playback Demo at 96 BPM the muted Web Audio capture showed 32 attacks in each take. Velocity stayed at 100 when disabled. With expression enabled the repeated C rose from 40 to 104 and returned to 40. Its measured attack level more than doubled and fell again. The short notes had markedly quieter tails. Check audible timing and balance on the actual output.
- **Desktop and tablet.** The extracted Windows launchers handled spaces, missing Node and a busy port. Successful starts used alternate loopback ports with browser launch and adapter discovery simulated. The QR codes decoded at 320, 390, 768 and 1280 px. The Mac checks covered shell syntax, line endings and executable bits. Chrome touch emulation covered rotating 1180 × 820 to portrait, split scrolling and divider movement, a partial chord, floating Pause, both guide pages and downloading and restoring both backups in separate profiles. PDF bytes, boxes, volume and LED calibration survived.
- **Public site.** Opened all five demos, played the four Quick start keys, checked the Musette credit and reopened its 28 measures with a test PDF attachment after visiting both guides. The PDF tested persistence only. The hosted check used a clean profile and the current 1.61 manifest. The cached v1.61 upgrade above used a simulated next version.
- **Desktop PDF recognition.** Windows Audiveris 5.11.0 without OCR language packs rejected the sparse second pages of the repeat and wide studies with “No system found”. The app surfaced the failure. For `piano-entrances.pdf`, it preserved both repeat signs but returned only 10 of 16 measures. Compare the digital score to the original page for missing music even when generation succeeds.

**Regression tests for this candidate**

Run these with Playwright, Chrome and the local server. Use `PT_TEST_ORIGIN` for a non-default address.

- [WLED shutdown](../tests/wled-shutdown-browser.cjs) intercepts HTTP JSON and DDP requests. Switching outputs with keys held previously left the last lit packet on the strip. Reset could clear and immediately resend it. Test both paths, Stop Test with a delayed packet, key release during the test, rapid reactivation and loss of the helper. A separate loopback run with the real Node helper and a UDP receiver checked 88 and 500 LEDs, the direction and endpoints, repeated clears, stale sequences and fallback. Helper loss can take a few seconds to detect. Packet capture cannot confirm what a physical strip displays.
- [PDF cursor](../tests/pdf-score-cursor-browser.cjs) pairs a MIDI repetition of the opening bar with a PDF that changes after bar one. webmscore 1.2.1 supplied new spacing that led to 87 suggestions. Only seven were justified. A fresh import now finds those seven, keeps them on reopen and leaves later bars empty. The genuine MusicXML study still finds all 126 positions. MIDI hands, file drops, PDF attachments, library merge and transpose reset passed in Chrome. All 45 PDF module tests passed with Playwright available.

### Simulated devices and final measures

Follow-up to `730c08f`, December 15, 2026. Chrome 159 used disposable browser profiles, simulated MIDI ports, muted audio and intercepted WLED requests. Run the linked browser scripts individually with Node, Playwright and the [local server](#alternative-local-server-and-launchers). Set `PT_TEST_ORIGIN` if the port differs.

- **MIDI input.** Connection check reported A0, C4 and C8 at velocities 1 and 127 on channel 3. Input channels 1 and 16 were filtered. Velocity-zero releases, unplugging a held key, reconnecting with the saved IDs and keeping the monitoring route across practice modes passed. Live monitoring already released held notes on their original destinations.
- **Score playback.** [MIDI output switching](../tests/midi-output-switch-browser.cjs) changes the device or channel during a two-note chord. The original notes previously lost their releases. All 12 combinations of a different port, different channel, None or unchanged routing with natural release, Pause or Reset passed. The next attack follows the selected route.
- **MIDI lights.** [Simulated MIDI strips](../tests/midi-lights-browser.cjs) previously kept six notes lit after a mode change. Switching ports or channels could leave six lit on each. Confirmed the previous destination now receives releases. Reconnection, both velocities and interrupting the strip test also passed.
- **WLED.** [Practice with a virtual strip](../tests/wled-practice-browser.cjs) checks all 88 RGB values independently against both `LedEngine.frame` and the outgoing HTTP JSON or DDP helper request. It plays simulated MIDI into C Major Chords in Wait for Me. Tested direction, calibration, current and upcoming hands, one wrong key, a partial chord, advancement, Pause and Reset. The isolated [palette diagnostic](diagnostics/led-colors.html) passed 227 checks at both 1100 and 390 px.
- **Final measure.** The [metronome test](../tests/metronome-browser.cjs) now loops through the last rest in 6/8. In Realtime with both count-ins off, the Expressive Playback Demo at 96 BPM, loop 8–8, took 2,509 ms from the last attack to the restart before the fix. Afterward the local sampler schedule measured 629 ms against 625 ms expected. C Major Scale, loop 4–4, changed from 3,331 ms to 1,669 ms at 72 BPM. The [repeat study](../tests/fixtures/grand-staff-repeat.musicxml) at 80% with two count-in beats restarted after 2,505 ms against 2,500 ms expected. Written repeats, alternate endings and a loop ending before the final bar kept time.

**Zoom comparison.** Musette in D is a demo piece. The same zoom control and engraving code ran for each score. In a single 1280 × 820 session at the opening Wait for Me chord, moving the slider to 115%, 85% and 100% gave the following times from the change event through two animation frames. The earlier 3.67 s gap occurred during the longer session under concurrent load.

| Score | Measures | Rendered noteheads | Zoom time |
| --- | ---: | ---: | ---: |
| Musette in D | 28 | 243 | 108–192 ms |
| Dense three-note chords | 28 | 1,344 | 226–291 ms |
| Dense three-note chords | 100 | 4,800 | 1,104–1,285 ms |

## Player guides and Quick start

Edit [the README](../README.md), [LED setup](LED-Setup.md) and [companion PDF walkthrough](COMPANION_PDF.md) directly. Both welcome and toolbar Help render the README between the exact heading `## Quick start` and the next level-two heading. Keep the overview brief and playable with the on-screen keys. The note-by-note example belongs beside the [feedback screenshot](../README.md#read-the-feedback). The Full Guide link in the Help header must work even if the steps fail to load. Put pictures and longer instructions after that boundary. Keep PDF implementation and handoff material in [developer notes](COMPANION_PDF_NOTES.md).

Check player-facing changes against the running app. Follow the steps from a fresh browser profile, compare the labels and results, and refresh affected screenshots without personal data. Download the linked sample from the reader and try that copy against the bundled demo. For [Five White Keys](examples/five-white-keys.pdf), check both rows of four boxes, C D E G, the move to F and any missing whole notes before saving and reopening.

Use relative paths from each Markdown source. Check links, case, images and heading fragments on disk and in the readers, including a project subdirectory and the local launcher with external requests blocked. Check incoming links before renaming headings, especially the PDF exercise and desktop setup. [The six trusted routes](../js/quick-start-content.js) serve the player and LED guides plus `README.html?guide=pdf`, `?guide=controls`, `?guide=storage` and `?guide=audio`. Keep query navigation on the root reader and the separate LED address. Test a failed chapter load and Help retry.

The existing Markdown renderer is bundled for local use. [Marked 17.0.5](https://www.npmjs.com/package/marked/v/17.0.5) supplies the unmodified `lib/marked.esm.js` and [license](../assets/vendor/marked/LICENSE.md) in `assets/vendor/marked/`. The module’s SHA-256 with LF endings is `0b4487359ce6b85108708e7a532e1242a27f4718241e7b2de109ac6cd307d2dc`.

Run [`node tests/guides-browser.cjs`](../tests/guides-browser.cjs) with Playwright and Chrome against the [local server](#alternative-local-server-and-launchers). Set `PT_TEST_ORIGIN` for a different origin. Run `node tests/first-session-browser.cjs`, `node tests/menu-appearance-browser.cjs`, `node tests/icon-toolbar-browser.cjs` and `node tests/local-web-server.cjs`. Check keyboard and touch, saved appearance, image zoom, section jumps and layouts at 320 px, tablet and laptop widths. For PDF changes include the [marker checks](#pdf-placement-and-menu-checks).

December 19, 2026. Isolated Chrome checked the Full Guide link during a failed Help load, retry, matching Quick start text from both buttons, the first four notes and the printed exercise. The guide, first session, menu appearance, toolbar and local server checks passed. Checked Help at 320 and 1366 pixels. No physical MIDI, LED or public site checks.

December 18, 2026. In isolated Chrome the downloaded study matched all eight measures and 22 of 24 notes without Audiveris. Placing the two whole notes in measures 4 and 8, saving and reopening restored all 24 positions. Playing the full study in Wait for Me on screen scored 24 correct and zero wrong. The shortcuts worked before setup and with a loop and split view active. Verified both readers at 320, 768 and 1366 px. A separate Windows desktop run with Audiveris opened an eight-measure transcription beside the page. Measure count alone cannot verify its musical accuracy.

December 15, 2026. Isolated Chrome with external requests blocked loaded both guides and four linked chapters. Local links, the old Quick start address, the PDF setup jump, screenshots, phone navigation, image zoom, Help retry, and identical steps in Help and the reader passed. The updated Quick start uses *Five White Keys*. The first four on-screen notes earned four correct after the default count-in. Playing the full study through the on-screen keys in Wait for Me yielded 24 correct and zero wrong. Inspected light and dark layouts at phone, tablet and desktop widths. The LED settings and calibration captures use a simulated controller. Physical MIDI, WLED, iPad, Mac launchers and public hosting still need [release checks](TODO.md#before-the-next-release).

## Metronome timing

OSMD supplies score steps. The trainer interprets tempo changes along the played route and owns the clock and note-by-note cursor. Wait for Me keeps the metronome at the player's setting. Run `node tests/osmd-tempo.cjs` for the Wait pulse and invalid tempo fallback, then `node tests/osmd-tempo-steps-browser.cjs` for the [two-tempo study](../tests/fixtures/osmd-tempo-steps.musicxml). Repeat `node tests/osmd-repeat-timing-browser.cjs` with and without `--slow-ending`. [Results and Mozart checks](OSMD3_RESULTS.md#iterator-tempo-trial)

Run `node tests/osmd-tempo-route-browser.cjs` for simulated MIDI, Realtime grading windows and reverse seeks across six studies. Repeat with `wait` and `follow` as arguments in separate runs. Run `node tests/osmd-wait-metronome-browser.cjs` for uneven input and outgoing channel 10 clicks. For a broader scan, `node tests/osmd-tempo-audit-browser.cjs` loads demos and fixtures in a disposable Chrome profile. Append local MusicXML or MXL paths to include other scores. Review differences from the previous iterator and measure policies and marks between steps. These counts flag places to inspect and cannot establish elapsed playback time. [Results and limits](OSMD3_RESULTS.md#tempo-on-the-played-route)

December 15, 2026. Run [metronome-browser.cjs](../tests/metronome-browser.cjs) with Playwright and Chrome against a local server. The study starts with four sixteenths and a syncopated passage, then a half note, half rest and full rest. At 180 BPM the old scheduler produced seven clicks in three 4/4 bars. It multiplied offsets within notes by four, so later note changes cancelled beats that had yet to sound.

Chrome recorded four count-in and twelve score clicks on the local synth, then twelve simulated MIDI channel 10 attacks at 80% speed (144 BPM). The Tempo pulse matched the counts. Follow kept all four beats in the silent bar. Wait ticked at the first note and stopped on Pause. The count-in, transport recovery, Speed Trainer, playback lifecycle and loop gate checks also passed. The optional MIDI stall comparison timed out with historical modules on current markup. Running its original page and scripts together reproduced the old result, and all four current cases passed separately.

At 120 quarter notes per minute in 6/8, Chrome reproduced 500 ms between count-in clicks and 250 ms between score clicks. Realtime and Follow now use the same 250 ms interval across the transition. The second study has twelve sixteenth notes followed by a silent measure. Wait kept its independent 500 ms pulse during rapid input. The count-in length remains six clicks.

Listen for even spacing across the last count and first played beat, then through a long rest, on both speakers and a physical MIDI output. Browser checks measure requests and simulated output. Audible latency and hardware remain for separate checks.

## Toolbar and floating Pause

Loop expands only when enabled. With a PDF attached, touch tests on all six tablet layouts measured 44 px when off, about 61 px for measures 1–4, then 44 px again when turned off. A four-digit range fit without hiding other controls. The View menu still marks the selected layout.

In Light, Soft Light and Dark, Scores, View, Practice and Settings use the results button colors. The other icons share the thin outline over the toolbar color. Play stays blue, and the metronome pulses blue so the icon stays visible. The tablet regression checks the controls with a companion PDF. Check the amber offline, mint ready and bright green active MIDI light on hardware. In Dark, check the pale fullscreen icon next to Pause over the notation and PDF.

December 15, 2026. Run [icon toolbar](../tests/icon-toolbar-browser.cjs) and [fullscreen practice](../tests/fullscreen-practice-browser.cjs) with Chrome and Playwright against the local server. Use `PT_TEST_ORIGIN` for a different port.

Both passed with isolated profiles. The Grand staff repeat study with an attached PDF in Split view covered 320–1440 px, a four-digit loop label, 44 px touch targets, private browser settings, keyboard focus, overflow and taps. Coarse pointer tests with hover off checked 1194 × 834, 1366 × 1024 and 1376 × 1032 and each portrait orientation. At 834 px the speaker, monitor, Transpose and Help move into **⋯ More**. All six tablet layouts used one 66 px toolbar row. Play and the floating Pause worked in each orientation. Verified count-in cancellation, Wait, Follow, Realtime at the score tempo and natural completion. The fullscreen checks include native Chrome and simulated iPad and MIDIWeb profiles.

Chrome also passed the practice UI, menu appearance, startup, live input simulation, count-in, voice fill, track visibility, measure shading, transposition, PDF companion, divider and notation layout checks. Node checks covered hosting, settings backups, playback lifecycle and transport guidance. Browser emulation leaves touch comfort on a physical iPad, Safari, real MIDI, LED and audible output for local acceptance.

## Hand assignment backup checks

December 15, 2026. Run [practice transfers](../tests/practice-transfer-browser.cjs) and [hand overrides](../tests/hand-overrides-browser.cjs) in disposable Chrome profiles. Check that **Done** confirms a changed assignment, a failed write reports temporary changes and unchanged drafts and Cancel stay quiet. The transfer test covers full and folder scope, saved versus draft assignments, older backups, invalid records, denied storage, quota errors and edits between preview and import. [Transfer rules](SCORES_AND_STORAGE.md#practice-data-in-library-transfers)

In both *Clair de Lune* MXL files, saved the [measure 27 and A♭3 test choices](#hand-override-checks). Exported both under the same title with a second copy of the duet. The library backup contained two assignment records for three scores. A folder export of the duet contained only its assignment. After importing the full backup in a fresh profile, all three entries reopened with the original roles and both overrides. Inspected the confirmation at 1280 and 320 px and the import dialog and report at 390 px.

To check **Reset hands**, downloaded a full library backup and reset each edition separately in the same Chrome profile. Checked the original piano roles and the ignored violin in the duet, Undo reset, Escape and Done. Each import reported one assignment to add, one local assignment kept and zero new scores. Reopening restored the exact voice, measure and note choices. Inspected the editor at widths from 320 to 1280 px. The browser tests above also cover a stored assignment identical to the defaults, Cancel, clearing overrides alone, new edits after reset, failed removal, and preservation of other assignments, loops and history.

## Hand override checks

December 15, 2026. Run [hand overrides](../tests/hand-overrides-browser.cjs) with a local server, Playwright and Chrome. It covers adjacent chord pitches, note priority over a measure, unrelated voices, single-hand targets, a tie across the barline, repeats, reopen, review and clearing. [Settings backup](../tests/settings-backup.cjs) checks optional override keys, round trips and rejection before writing. See the [assignment rules](SCORES_AND_STORAGE.md#handvoice-roles).

In disposable Chrome sessions, accept **Use suggested voices** in each *Clair de Lune* MXL. In measure 27 set Voice 5 to the right for **This measure**, then return the first A♭3 to the left for **This note**. Compared all 1,513 playable attacks in the duet, including the violin, and 1,501 in the solo. The first change moved 18 attacks in the duet and 15 in the solo. The second changed one attack in each. These are test choices, independent of the pianist's preferred fingering.

Both files passed single-hand target, virtual keyboard and internal LED cue checks, reopen, transpose up two semitones, reset, jump, individual clear and Cancel. Clearing both overrides restored the original attack assignments. With count-in off, a simulated MIDI A♭3 earned one hit in Wait, Realtime and left-hand Follow Me. Checked light and dark layouts, including a 320 px phone viewport. Physical touchscreen, audible playback, piano and LED checks remain open.

## Hand preview and Display checks

**Preview/Edit** appears above the assignments. The [browser test](../tests/hand-preview-browser.cjs) checks desktop clicks and emulated taps at 320 and 390 px, a note that moves between staves, overlapping voices, ignored parts, score replacement and a later passage after zoom. Selecting a note must reveal its control without moving the playback cursor or changing roles. On both *Clair de Lune* files, selecting A♭3 in measure 27 showed Piano Staff 1 and switching to Voice kept that note selected on Piano Voice 5. Repeated clicks on the shared notehead in measure 30 reached voices 5 and 2 before clearing. Also checked selection on all four staves in both MIDI imports below.

December 15, 2026. With a local server and isolated Chrome, run [hand preview](../tests/hand-preview-browser.cjs) for cross-staff roles, hover and pin, zoom, fill and undo, draft isolation, keyboard and PDF restoration and score-specific persistence. Run [MIDI hands](../tests/midi-hands-browser.cjs) for standard MIDI formats 0 and 1. Channels 1, 2, 5 and 16 converted to four staves. Assigning two to each hand produced the expected four pitches and roles before and after reopening the converted score. Other files may convert differently.

Both [Clair de Lune editions](#clair-de-lune-voice-comparison) passed an additional comparison after **Use suggested voices**. All 1,645 eligible notes in the duet and 1,617 in the solo had a rendered head with the expected hand color or neutral ink. Switching between Staff, Voice and Undo preserved SVG path data. In both editions Voice 5's A♭3 in measure 27 changed from right to left after Fill and back to right with Undo. These checks verify the selected assignments, not editorial intent. Zoom originally returned the preview to the beginning. After the fix the same passage stayed in view from 80% through 110%.

Opening preview paused Realtime, Wait for Me, Follow Me and an active count-in. Checked blocked starts, resuming after exit, replacing the score, and PDF-only, notation and split views including divider movement. Inspected Display and preview at phone and desktop sizes down to 320 px. Run [instrument visibility](../tests/instrument-visibility-browser.cjs), [notation layout](../tests/notation-layout-browser.cjs), [menu appearance](../tests/menu-appearance-browser.cjs) and [divider reflow](../tests/divider-reflow-browser.cjs) for the expandable sections, saved selections, dark controls and split view. Physical tablet, MIDI piano, audible output and LED checks remain open.

## Clair de Lune voice comparison

December 15, 2026. In isolated Chrome, compare [hand assignment choices](SCORES_AND_STORAGE.md#handvoice-roles) from a fresh score state with both piano hands active and Violin ignored. Counts below show changes relative to Staff. **Use suggested voices** matched direct **Voice → Fill from staff** for every piano note, key color and internal LED state. **Undo fill** reproduced the previous strong suggestions. Returning Voice 5 to Follow staff also reproduced those results at the checked passages.

| Edition | Attack times | Keys to play | Changes after Undo fill | Changes with Fill included |
| --- | ---: | ---: | --- | --- |
| Violin and piano | 730 | 1,184 | 2 notes, 2 key colors | 133 notes, 132 key colors |
| Solo piano | 773 | 1,491 | 4 notes, 4 key colors | 124 notes, 121 key colors |

The duet has 51 upper and two lower pitches in piano Voice 2. The lower B♭2 in measure 17 is its only note in that measure. The voice number also appears on the upper staff elsewhere. In measure 30, G4 on the lower staff is followed by F4 and D♭4 on the upper staff in that voice. Both lower pitches go from left to right under the strong suggestions. Voice 5 has 581 lower and 133 upper pitches, including two upper tie continuations. Fill moves its 131 upper attacks to the left, including A♭3 and D♭4 in measure 27. Reused voice numbers alone cannot establish a pianist’s hand choices.

At `c0cc766`, playing each key once could leave a second target for Wait for Me or a miss in Realtime. After the fix, simulated MIDI in both modes advanced with one credit per distinct pitch and zero misses at all six affected stops after accepting the suggestion. Check the duet’s F3 in measure 9 (step 55) and F4 in measure 17 (step 108), then the solo’s A♭4, G4, A♭5 and C♯7 in measures 28, 30, 36 and 39 (steps 199, 225, 343 and 397). The duet’s F4 also passed in Staff. Follow Me advanced with either hand in duet measure 9 and solo measure 30.

Checked all 1,235 duet and 1,501 solo source attacks against the cached notehead anchors. After resize and 115% zoom, one press painted both distinct F3 positions in duet measure 9, both staves for F4 in duet measure 17 and one overlapping G4 position in solo measure 30. [Browser regression](../tests/tab-grading-browser.cjs) covers shared and separate attacks, early input, one-hand practice, separate instruments and TAB. [Voice regression](../tests/voice-fill-browser.cjs) covers the combined action, Undo and manual choices. No physical MIDI, LED or listening checks.

## Piano quality checks

December 15, 2026. Use the [local server](#alternative-local-server-and-launchers), Playwright and Chrome. All [piano choices](MIDI_AUDIO_LED.md#piano-quality) are bundled. Run these Node scripts against the working tree. None needs the original FLAC checkout.

- [Studio and Concert](../tests/studio-piano-browser.cjs) exercises all 480 stereo MP3s with external requests blocked. Allow at least 2.4 GiB for the sample buffers alone. The test checks a soft strike at the audio bus, layer boundaries, boosted MIDI, simultaneous keys, mode switches, cancellation, failed upgrade and retry. Studio to Concert requests 240 additional files. Returning to Studio requests none. Held keys on both shared and retiring samplers must release correctly. A simulated iPad restores either desktop preference as Enhanced without changing the saved choice.
  - A desktop preview must make no sample requests. **Apply** may write the new preference only after a successful load. Keep the desktop bank idle on reload even with MIDI In monitoring enabled. The first monitored key should sound on Standard while the requested files are held back. Check **Reset to Standard** before loading, during loading and during score playback. The test uses delayed and failed requests to exercise recovery without exhausting system memory.
- [Enhanced](../tests/salamander-browser.cjs) covers Standard fallback, injected failure and retry, the four levels at 24 kHz, recorded attack levels, MIDI output, retriggers, live velocity with score expression off and migration from the old synth setting, the expressive demo and a delayed handoff to Standard. Hold a bass key during the handoff. The demo itself retriggers C5.
- [Practice UI](../tests/practice-ui-browser.cjs) checks that a fresh profile defaults to Enhanced, starts without audio requests and reuses its 120 recordings. [Startup](../tests/startup-browser.cjs) covers the single-key and 30-file Standard path. [Settings](../tests/settings-backup.cjs) checks saved choices, older backups, reset and validation.

The [builder](../tools/build-salamander.py) checks the combined digest of all 480 inputs before conversion. The shared MP3s occupy 87.4 MiB on disk. Chrome measured 1,260,300,344 bytes of decoded stereo audio for Studio and 2,532,605,680 bytes for Concert. Enhanced decodes its four takes at 24 kHz and limits sustain in memory to about 189 MiB. Standard uses about 155 MiB at 48 kHz output. These estimates exclude the page, decoder overhead and a previous sound still in use during a switch. [Sources and reproduction](../assets/audio/salamander-studio/SOURCE.md)

A separate muted Chrome check opened the Expressive Playback Demo with a saved Concert preference. It requested zero samples on startup, then 480 distinct recordings. Score playback used multiple layers and Pause cleared the voices. Listening, physical keyboard latency, sustained memory use and native Mac and tablet behavior still need [device checks](TODO.md).

### Simple synth comparison and removal

December 15, 2026. On Windows, an isolated muted Chrome 159 tab at 48 kHz played four-note chords every 125 ms through `playScheduledPlaybackNote`, with 96 ms gates and 128 requested notes per four-second run. All instruments were warm. Each comparison alternated three trials per instrument. It measured sound generation separately from score traversal, grading and rendering.

- On `fd842fd` the old Simple synth dropped 24 of 128 notes in a dense trial. Tone used a one-second release instead of the intended 120 ms. A temporary corrected configuration accepted all 128, but showed no consistent CPU advantage over sampled playback.
- With the corrected configuration the median Chrome renderer CPU times per four-second run were 816 ms for synth, 676 ms for Standard and 670 ms for Enhanced. The ranges overlapped. These totals include page overhead and exclude browser, GPU and audio service processes. Under 4× main-thread throttling, timing the 32 chord dispatch calls gave median totals of 705, 423 and 457 ms respectively. Throttled CPU totals were too noisy for comparison. These figures do not measure perceived latency or performance on a physical low-end device.
- The old synth could avoid loading piano samples with live monitoring off. With the on-screen keyboard and its monitoring enabled it still loaded the live piano. After removal, Standard and Enhanced each started all 128 requested sample voices in a separate trial, with signal present at the bus for all 32 chords and no held voices left.

## Practice notice and piano sample reuse

December 15, 2026. In isolated Chrome, `tests/voice-fill-browser.cjs` checked the toolbar marker, notice above the modes with Hand assignment closed, explicit keyboard activation, focus on the resulting choices and removal on score change. `tests/practice-ui-browser.cjs` checked one **App plays** label in every mode at 320 pixels. Inspected the notice at 1280, 844, 760, 390 and 320 pixels including short landscape and dark mode. See the [updated voice comparison](#clair-de-lune-voice-comparison) for both editions.

`tests/startup-browser.cjs` uses Standard to check that switching from the Expressive Playback Demo to the repeat study reuses the loaded piano without showing the message again. For a separate Standard transfer measurement, open the public site in a fresh Chrome profile with caching enabled and request interception off. Check Resource Timing entries for `/audio/salamander/`. The first score loaded 30 OGG files totaling 6,941,896 bytes of audio. Changing scores and reopening the first added zero requests. An immediate page reload and a new tab each showed the loading message and reused all 30 files with zero bytes transferred. The C4 OGG and MP3 responses specified `max-age=600`. A conditional request for the unchanged C4 OGG returned 304 with no body. Browser eviction and host changes can affect later visits.

On December 15 a separate hosted Chrome check forced revalidation with `fetch(url, {cache: 'no-cache'})` for all 30 cached OGG files. The network responses were all 304 with no audio bodies. This exercised [conditional requests](https://developer.mozilla.org/en-US/docs/Web/API/Request/cache) without waiting for ten minutes of inactivity. The C4 file's ETag changed across deployments despite identical file contents. A request with its previous ETag returned 200 and the full 265,879 bytes. For [GitHub Pages capacity planning](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), count full transfers across the whole site. Score changes within a loaded page reuse the decoded recordings.

## Filling voice assignments from staves

December 15, 2026. Run `node tests/voice-fill-browser.cjs` with Playwright, Chrome and a local server. The CC0 duet uses voice 1 in both instruments. The piano’s opening D stayed on the lower staff while its practice hand and key color changed. The test passed for the evenly divided voice, hidden pitch, cue, ignored violin, manual accompaniment, Undo fill, renamed score and custom staff roles. Inspected the Practice popup at 1280, 390 and 320 pixels, including dark mode at 320.

In isolated Chrome the former demo *Moonlight Sonata* showed no Staff prompt. Voices 1 and 2 had 268 of 379 and 364 of 545 counted notes on the upper staff. Fill assigned both to the right hand and voices 5 and 6 to the left. Engraved paths stayed identical. In a separate score, a voice with 9 of 10 notes on the upper staff triggered the existing suggestion. A 2–2 split with the other voice ID omitted offered no fill.

In a copy of the repeat study with the first C4 on staff 2, simulated right-hand MIDI earned one correct note, advanced to D4 on staff 1 and returned to C4 on seek in Realtime, Wait for Me and Follow Me at default tempo. Filling during Wait paused playback and cleared the queue. Settings export, undo, import and reopen restored the filled roles. These checks do not establish the intended fingering of every edition or physical MIDI and LED response.

## Count-in, results and PDF rests

December 15, 2026. In isolated Chrome, use `tests/count-in-browser.cjs` to check Play and Resume independently in Realtime, Wait for Me and Follow Me. Check start, Pause, seek, cancelled counts, completion, resetting a score or loop, fake MIDI clicks and independent repeat counts. Also run `tests/practice-ui-browser.cjs`, `tests/menu-appearance-browser.cjs`, `tests/transport-recovery-browser.cjs`, `tests/practice-history-browser.cjs` and `tests/speed-trainer-browser.cjs`.

All six checks above passed, including switching songs and reloading with different count-in choices. The compact menu test reads both checkbox positions in one frame during the opening animation. Click volume controls both uses. The thin divider below the metronome group marks the separate Play and Resume settings. All 45 PDF unit tests passed, along with the companion PDF, entrances, marker controls, score cursor and hidden notes browser checks.

The PDF entrance regression checks two visits to a leading rest, neighboring symbols, ambiguous estimates, silent-bar motion and the independent cursor switch. Compared with `03a27ab` in isolated Chrome, the two *Clair de Lune* editions each gained three neutral rest positions. The solo part had three matching symbols. In the duet with violin ignored, the opening was estimated and the final two matched. All 801 solo and 808 duet playback columns now showed the line with automatic or saved positions. All previously visible cursor locations, 773 and 730 pitched onsets and their simulated feedback were unchanged. The owner confirmed the earlier sustained-note fix in piano and violin. Physical timing, MIDI, LED output and owner acceptance of this change remain open.

## PDF cursor during sustained notes

December 14, 2026. The owner reported disappearing marks on the eight-page violin and piano *Clair de Lune*. The earlier tie fix covered written continuations. A separate interruption occurred when the score stepped through rests in another voice, hidden notes or the ignored violin while the piano was still sounding. Reproduced in the owner's Chrome session with saved positions, 70 BPM, both piano hands, Violin set to Ignore, 70% PDF zoom and both guides on. Reloaded the local update, reopened the saved entry, played measures 5–8, observed the held line and reset playback to the beginning.

Compared every playback column with commit `20ea715` in separate Chrome profiles. In the duet, 60 missing cursor positions during holds fell to zero. There were 24 rest columns and 36 inactive entries, including seven violin-only steps during measure 7. In the solo version, 17 fell to zero, including 11 rests under holds and six hidden subdivisions in measure 26. Automatic and saved runs agreed. Both editions cleared the vertical cursor during the opening rest and the last two rests. All 730 duet piano starts and 773 solo starts retained their times, pitches, positions and simulated feedback. No physical keyboard or LEDs were tested.

Run the PDF unit suite with Chrome available and the browser checks for PDF entrances, marker controls, score cursors and hidden notes. All 45 PDF tests and the four browser checks passed. The entrance fixture now covers unequal voices, a rest during the longer note, a hidden subdivision, a real rest and a discontinuity.

## PDF placement and menu checks

The Chrome menu appearance test checks that **Attach PDF or images…** stays hidden before loading a score at 1440 and 390 pixels wide. It then opens the attachment picker with a loaded score and checks **Detach PDF or images**. The excerpt tools test scrolls the shared **Favorites** and **Recent PDFs** dialog to its final row and Cancel at 1280 × 720 and 320 × 680.

December 14 follow-up. Checked scrolling to the second page before entering Mark measures, direct access to the scan and clear actions, independent confirmations and full reset, library persistence, and responsive light and dark menus. The four Chrome suites were `companion-pdf`, `pdf-marker-controls`, `library-pdf` and `menu-appearance` under `tests/*-browser.cjs`. Check the brief beat hint on first accepting measure boxes and confirm that reopening corrections leaves it out. No hardware or fresh Audiveris conversion was needed for these menu checks.

December 14, 2026. For automatic placement, attach a matching PDF and map its measures. Try **Find notes automatically**, review the proposed locations and save. Reopen **Edit note positions…**, correct one point, then search again. Check that it keeps the correction and fills the remaining gaps. Check that cancelling leaves the saved points alone. Try **Place manually…** as well. Check the independent cursor and beat marker switches during playback, pause and review. A dashed mark indicates estimated timing.

- All 44 checks in `node --test tests/pdf*.mjs` passed. Chrome coverage included `pdf-score-cursor`, `pdf-entrances`, `companion-pdf`, `pdf-marker-controls`, `library-pdf` and `score-images` under `tests/*-browser.cjs`. With print spacing removed, the 16-measure fixture yielded 126 of 126 positions. A repeat search kept one saved correction and supplied the other 125. Converted MIDI matched all seven starts in the matching bar and left the 15 deliberately mismatched bars empty.
- Checked Practice mode and hand choices including Follow Me, measure highlighting, the library drawer and menu appearance in Chrome at desktop and phone widths, including dark mode. Additional checks covered numeric controls, output initialization, expressive playback and backup. Timing benchmarks were outside this run.
- Pending owner checks include physical MIDI and LEDs, tablet reading, and a fresh Audiveris conversion. Counts describe placement coverage only. [Player workflow](COMPANION_PDF.md#place-notes-without-audiveris)

## Run with VS Code Live Server

1. Open this repository folder in VS Code.
2. Open `index.html` with Live Server and use the served localhost/loopback URL in your MIDI-testing browser.
3. Allow browser MIDI access, select the MIDI device/channel in Settings, and load a score.
4. Check the browser Console and Network panels while testing.

There is no frontend build step or root npm package. No dependency installation is needed for the bundled app. Keep the same hostname and port to retain the same browser library/settings: `localhost` and `127.0.0.1`, or different ports, are different origins.

Opening `index.html` directly as a file is not the supported development workflow: manifest loading, fetched resources, and browser APIs should be tested through a server.

## Alternative local server and launchers

With Node.js installed, from the repository root:

```powershell
node local-web-server.js
```

Use the existing `http://127.0.0.1:5500/index.html` Live Server origin. Launchers share port 5500 by default. Run only one app server at a time. A port collision reports a useful message without stopping the other server. The Wi-Fi launcher opens the connection page on loopback and prints LAN URLs for other devices. WLED remains on 4818. Old port-8080 browser data is untouched. Export and import both backup types if moving to 5500.

Default app URL: `http://127.0.0.1:5500/`. Node is needed for this server and the helper, not for the static frontend served by Live Server.

- Windows desktop: `Windows Launchers/Piano Trainer - Desktop.bat`
- Windows LAN: `Windows Launchers/Piano Trainer - iPad (Wi-Fi).bat`
- Mac equivalents: `Mac Launchers/Piano Trainer - Desktop.command` and `Mac Launchers/Piano Trainer - iPad (Wi-Fi).command`
- Server configuration: `PIANO_TRAINER_APP_HOST` and `PIANO_TRAINER_APP_PORT`.
- LAN hosting binds the app to `0.0.0.0`. The [Wi-Fi connection page](../README.md#connect-your-tablet) at `/connection-info` lists local IPv4 addresses and explains MIDIWeb on iPad. Its QR codes encode the local app root. The hosted site and desktop-only server leave the QR link hidden.

**QR checks.** The server tests simulate adapter changes, duplicate and invalid addresses, and no network. They check two known QR matrices. Independently decoded 40 rasterized SVGs including both test vectors with jsQR 1.4.0 outside the project. In isolated Chrome, two codes per page decoded to their displayed URLs at 320, 390, 740 and 1280 px. Checked the link into the trainer and back through Help. The server listened on loopback with simulated interfaces. Check real camera scanning and MIDIWeb on [your network](RELEASE_CHECKLIST.md#on-your-lights-and-tablet).

The shortcuts pass `--open`. The server launches the browser after listening and uses the assigned port. Direct Node startup leaves the browser closed. Run `node tests/launcher-addresses.cjs` and `node tests/local-web-server.cjs`. On December 15, 2026, both Windows launchers ran from an extracted ZIP in a folder with spaces. Missing Node and a busy port produced no browser request. A successful start served the app and requested one loopback tab. The opener and LAN interfaces were simulated. Chrome checked the connection page at 320, 390, 1024 and 1280 px. The active Mac scripts passed Bash syntax checks. Verify native Mac launch, default browser handoff and physical network access separately.

Enter in the interactive launcher opens the original desktop or Wi-Fi URL using the same server. The address check covers both routes and assigned ports, browser errors and repeated opens. The Windows batch files start a minimized console. On Mac, a successful initial open can minimize the matching Terminal window if it has only one tab. Restore the window from the taskbar or Dock to use Enter.

Both Windows batch files opened in real minimized consoles on temporary ports. Sending Enter to each console requested the same address twice, and isolated Chrome loaded the app and connection page. The default-browser opener was intercepted and the Wi-Fi server was limited to loopback for this check. Native Mac Terminal and physical tablet access remain separate checks.

The optional server returns HTTP 400 for malformed URL encoding/parsing or decoded NUL paths, and 404 for disallowed/missing files or paths escaping the site root. It treats URL/Windows separators consistently, checks the normalized path against both the site boundary and existing root allowlist, and checks the actual file's canonical path before reading (including directory indexes and junction/symlink targets). Root names sharing the site's prefix do not count as contained. Normal asset query strings, MIME types and `/connection-info` remain supported. These checks belong to `local-web-server.js`; they do not change VS Code Live Server or the separate WLED helper.

The server uses Node's WHATWG `URL` parser and retains path segments until the file resolver can check containment. Run `node --throw-deprecation tests/local-web-server.cjs` to check for parser warnings alongside the existing request and file access tests. On Node 24, isolated Chrome loaded the Windows Desktop app and the iPad/Tablet Wi-Fi connection page and app with `--throw-deprecation` enabled. The Wi-Fi listener was limited to loopback and the default browser opener was intercepted.

## Optional WLED helper

The helper requires Node.js 18 or newer and has no external npm dependencies:

```powershell
node helper/server.js
```

It binds to `127.0.0.1:4818`; `GET /api/health` checks availability. It forwards frames/clear requests through HTTP JSON or DDP/UDP port 4048. The app's helper address is fixed to localhost port 4818, even though the helper's port can be overridden using `PORT`.

The low-latency launcher is `Windows Launchers/WLED Helper - Low Latency (DDP).bat` or its Mac equivalent. App hosting and helper hosting are separate processes. DDP selected without an available helper falls back to HTTP JSON.

The iPad Wi-Fi launcher starts only the app server. It does not start a WLED helper or make the computer's localhost bridge accessible on the iPad. Test iPad HTTP JSON behavior on the actual device/browser/network. See `LED-Setup.md` for calibration and hardware setup.

On Node 24, both Windows WLED scripts passed health, DDP color and clear packets, and HTTP JSON forwarding with a simulated loopback controller. The helper already uses the WHATWG parser. The **Future Use** tablet helper script starts the same loopback service, so its check covers local operation. Remote tablet DDP remains tracked in [TODO](TODO.md).

## Checks available today

### Images and scanned PDFs

December 14, 2026. Isolated Chrome checks with the same score files in both trainers.

- The original *Clair de Lune* retained 72 boxes and all 773 checked automatic note starts. The violin arrangement retained 72 boxes with 278 violin, 730 piano and 773 combined starts shown in each trainer.
- Both Arirang editions retained all 145 boxes. On the eight-page tablature edition, independent reference positions matched 1,695 of 1,695 Piano starts and 1,693 of 1,694 Guitar starts. The previously unmatched Guitar start remains. On the six-page image-only edition, the no-change cleanup path returned the original file byte for byte.
- First pages of solo *Clair de Lune* and Arirang with TAB were rendered as PNG, JPEG tilted 1° and faded WebP tilted −2°. Each import produced 17 and 23 boxes respectively. A separately prepared 1° scanned PDF of each page went from zero detected boxes to 17 and 23 after cleanup. These checks count measure boxes. They do not establish perfect note recognition in photos.
- The tests exposed two problems. A printed frame could look like the edge of a page. Cropping now requires darker material outside all four edges. Re-encoding a level image-only PDF reduced precise cursor coverage, so a review with no effective edits keeps the original file.

Installed Audiveris opened a one-page *Clair de Lune* PNG as 17 measures with the prepared PDF attached. The [oversized PDF check](../tests/oversized-pdf-browser.cjs) opened the six-page Arirang scan at 160 DPI, attached the original PDF and credited the first simulated input. Audiveris recognized 142 measures on that scan. Pairing the same scan with the existing MXL yielded 145 measure boxes. Check recognition before grading.

With Playwright and Chrome, run `node --test tests/score-image-cleanup.mjs` for staff detection, shadows, crop safety and perspective. Against the local server, `node tests/score-images-browser.cjs` covers multiple image formats, pairing, scanning, saving, reopening, unchanged and replaced scans, canceling, invalid images, dropping and pasting. See also [file replacement](#welcome-replacement-and-catalog-checks).

### Measure-only PDF view

December 13, 2026. [Marker controls](../tests/pdf-marker-controls-browser.cjs) in isolated Chrome verified measure-only and cursor-only display, live and paused results, unchanged grades, and saved choices after copying and reopening. [Menu checks](../tests/menu-appearance-browser.cjs) covered widths from 320 to 1440 px. [Measure highlighting](../tests/measure-highlight-browser.cjs) checked local storage across two digital scores. Digital highlighting is independent of the PDF attachment's `showBeatGuide` value. Older attachments default to beat feedback when the box is visible.

### Instrument shortcuts and Display

December 13, 2026, isolated Chrome. [Practice UI](../tests/practice-ui-browser.cjs) checks the **×** and **Show keyboard** actions, keyboard focus, the Display checkbox, persistence, key size, panning and access to all 88 keys. It checks full-width fit from 320 to 1440 px and taps the highest black and white keys just below the close button on an emulated 568 × 320 touch screen. [Measure shading](../tests/measure-highlight-browser.cjs) operates **More → Display** at desktop and phone widths and checks the saved setting during Wait and repeat visits.

[Companion PDF](../tests/companion-pdf-browser.cjs) checks that the shortcut stays clear of PDF editing, the zoom bar and the split divider at both limits on a 320 px touch viewport. [Split practice](../tests/split-practice-browser.cjs), [menu appearance](../tests/menu-appearance-browser.cjs) and [fullscreen](../tests/fullscreen-practice-browser.cjs) also passed. Physical touch and MIDI hardware remain unchecked.

### Optional ornaments and measure shading

December 13, 2026, isolated Chrome with simulated MIDI. [Ornaments](../tests/ornaments-browser.cjs) exercises Wait, Follow and Realtime at 90 BPM, bunched graces, simultaneity, accidental and key changes to the trill neighbor, wrong notes, loop restart and a required next pitch. [Measure shading](../tests/measure-highlight-browser.cjs) checks opt-in, held chords, navigation, repeat visits, resizing, zoom and persistence. [Companion PDF](../tests/companion-pdf-browser.cjs) checks the lighter 14% fill and the unchanged 23% feedback marks.

In *Clair de Lune* at 48 BPM with both hands, a separate Wait run in split view compared each chord with pitch onsets read directly from the source XML. Both runs reached the end with 1,491 correct pitches and no errors across 773 groups in 72 measures, once omitting and once playing the E♭ grace in measure 18. The tinted measure followed all 773 groups. Checked the 13% digital fill at 1440 px and the small-screen control at 390 px. This does not measure notehead detection accuracy. Physical keyboard, LED, tablet and audible checks remain pending.

### Welcome, replacement and catalog checks

December 12, 2026, disposable Chrome profiles with muted audio and no physical MIDI devices.

- [Library drawer](../tests/library-drawer-browser.cjs) checks seven dated entries, the three-entry cap, visible controls at seven viewport sizes, recent opening, no whole-score reads while browsing, and canceling or accepting a backup that would omit PDF changes. The [paging test](../tests/library-pages-browser.cjs) checks 500 and 3,200 scores, 50 rows per page and embedded-title search across pages.
- [Live input](../tests/live-input-browser.cjs) checks simulated MIDI selection, accepted and filtered notes and disconnection. A separate comparison with the previous toolbar at 16 viewport sizes, in welcome and split views, found no button position or size changes across offline, ready and active states.
- [File replacement](../tests/score-file-drop-browser.cjs) checks a malformed file and a forced engraving failure after grading two notes with a mapped PDF. The old SVG, iterator, split view, markings and results survived. Resuming practice and loading a valid replacement worked. [Transport recovery](../tests/transport-recovery-browser.cjs) checks a multi-step pointer drag during Speed Trainer, one reset and save at release, keyboard changes, and partial final chords in all three modes.
- [Library PDFs](../tests/library-pdf-browser.cjs) covers the version 1 database upgrade and PDF backup round trips. A separate version 2 profile held XML, MXL, a marked PDF and 128 synthetic 512 KiB entries. After the version 3 upgrade, recent IDs and exported music, folders, PDF data and markings matched the originals. Five local reads of the 130 records took a median of 600 ms for full records and 37 ms for the catalog. These timings exclude migration and UI rendering.

Repeat on iPad and MIDIWeb with a physical keyboard to check text sizing, touches and port behavior.

### Practice and library audit checks

Use a disposable Chrome profile with the local server, Chrome and Playwright. Set `PT_TEST_ORIGIN` if the server differs from `http://127.0.0.1:5500`. Run each script with Node from the project root.

| Script | Regression coverage |
| --- | --- |
| [practice-ui-browser.cjs](../tests/practice-ui-browser.cjs) | First launch, keyboard focus and Escape, all 88 key targets at 320, 390, 768 and 1280 px, deferred samples, stable transport height, grading, loop retry and saved key size |
| [menu-appearance-browser.cjs](../tests/menu-appearance-browser.cjs) | Dark toolbar menus, library actions, PDF controls, disabled labels, Tempo in all themes and marker row alignment at 320–1440 px |
| [practice-history.cjs](../tests/practice-history.cjs) | Isolated history recorder, 50-entry merge cap, exact duplicates, eligibility, deferred writes, repeated completions, corrected review ranking, malformed data, quota and blocked storage |
| [practice-transfer-browser.cjs](../tests/practice-transfer-browser.cjs) | Disposable Chrome profiles, full and folder transfers, preview, pending history, score and hand mismatch, legacy rows, temporary loop protection, Speed Trainer, keyboard focus, phone layout, MXL identity, conflicts, stale transaction, quota and access denial. Uses injected grades and storage errors. |
| [practice-history-browser.cjs](../tests/practice-history-browser.cjs) | Simulated Web MIDI, zero and partial grades, pause, single-measure and range selection from results, cursor and saved loop state, repeated loops in all modes, reload, clear confirmation, saved loop and results preservation, light and dark layouts from 320 to 1280 px. Set `PT_SCREENSHOTS` to an existing output directory for screenshots. |
| [library-drawer-browser.cjs](../tests/library-drawer-browser.cjs) | Recent entries, hidden reads, responsive search and selection, choosing a PDF destination, cancellation, intervening edits and separate copies |
| [transpose-reset-browser.cjs](../tests/transpose-reset-browser.cjs) | Bach Musette MXL with custom staff and voice roles and a test PDF, two shifts, save as a new score, reset and reopen with the same source bytes and mapping |
| [transpose-spelling-browser.cjs](../tests/transpose-spelling-browser.cjs) | Written letters, VexFlow accidentals, sounding pitches and simulated Wait grading for [issue #11](#transpose-spelling-checks) |
| [transport-recovery-browser.cjs](../tests/transport-recovery-browser.cjs) | Unloaded controls, draft loop edits, pausing on a partial final chord in each practice mode, wrapping once and replay after completion |
| [live-input-browser.cjs](../tests/live-input-browser.cjs) | Delayed sound, overlapping contacts, simulated MIDI port and channel changes, monitoring and setup help |
| [transport-guidance.cjs](../tests/transport-guidance.cjs) | In-memory timers, keyboard refreshes, MIDI lighting messages and WLED frame cleanup. Runs without a browser. |

On December 12, 2026, isolated desktop Chrome with external requests blocked loaded about **2.48 MB** of same-origin resource bodies on a fresh profile, down from **9.40 MB** at `78376fc`. Compare `encodedBodySize` on same-origin Resource Timing entries before opening a score or pointing at the keyboard. No piano files loaded initially. Opening a demo requested all 30 samples with default routing. Saved live instrument monitoring can request samples immediately. These sizes measure local resource bodies, not audible latency.

For the drawer, insert 500 distinct copies of the small grand-staff MusicXML fixture in a disposable library. Count calls to the scores store's `getAll()` and `createScoreRow()` during startup and five isolated height changes at 1280 px. The closed drawer made zero full reads and built zero rows on resize, down from five reads and 2,500 rows. Opening it still read the library once and built 500 rows.

The [grading benchmark](#midi-grading-latency-benchmark) finished six measures at 120 BPM with feedback on in all three modes. Fixed Realtime and Wait each credited 288/288 notes. Cued Follow credited 192/192. Each run counted its one deliberate error. Test physical MIDI, first sounding attack, touch chords, LED cleanup and iPad layouts separately.

The [geometry comparison](../tests/staff-geometry-comparison-browser.cjs) for measures 1–4 of the bundled Bach Musette MXL matched `fdcbd9d` in each layout at 1280 px / 100%, 740 px / 125% and 1280 px / 100%. Each comparison covered 110 beam entries, 42 groups and 72 feedback positions. On both builds the round trip changed 60 beam path strings, with zero measured marker displacement. This checks agreement with the baseline and does not establish visual equivalence of all editions.

### Startup and large library checks

After navigation or reload in browser tests, await `page.evaluate(() => window.__PT_READY__)`. Diagnostic frames use the same promise on their content window. The browser's load event can fire before the controls are ready.

- [Hosting paths](../tests/hosting-paths.cjs) covers root and subpath deployments, manifest errors and timeout, versioned asset paths, CSS and script order, delayed markup and failed requests. [Chrome startup](../tests/startup-browser.cjs) holds the manifest until parsing completes and delays storage until the last application script has downloaded. It also exercises saved preferences, PDF readiness, a missing manifest and the piano signal in a muted browser.
- [Practice UI](../tests/practice-ui-browser.cjs) checks the Tempo and Loop labels in both menu locations, persistent BPM after pausing, the compact loop indicator, and the keyboard visibility shortcuts linked to [Display](#instrument-shortcuts-and-display). At 844 × 390, hiding the keyboard increased the visible music area from 254 to 333 px in Chrome.
- [Score pages](../tests/library-pages-browser.cjs) checks 500 and 3,200 entries, page controls, selection across pages, search and moves. The 3,200-entry test built 50 rows on open, down from 3,200. Page changes reused the same results without another IndexedDB read. Opening still reads and sorts the full library.

In a local Chrome comparison with `29dfc1a`, each version ran twice in a fresh page, alternating which ran first. Playwright delayed the version response by 400 ms and each JS and CSS response by 55 ms. With external requests blocked, the practice UI and companion PDF were ready after 2,210–2,275 ms before and 905–906 ms after. A first held C4 requested one recording instead of 30. The muted Web Audio piano bus crossed amplitude 0.001 after 65–74 ms from pointer down, previously 332–414 ms. These are small controlled samples. They exclude hardware and speaker latency and do not predict public hosting performance.

### Fork contribution checks

- [Opening clefs](../tests/opening-clefs-browser.cjs) loads a grand-staff MusicXML file with separate opening attributes in reverse staff order. It checks the two opening clefs, an authored change in the next measure and preservation of the source text. [Transpose Reset](../tests/transpose-reset-browser.cjs) and [score drops](../tests/score-file-drop-browser.cjs) check original MXL rendering.
- [Speed Trainer](../tests/speed-trainer-browser.cjs) checks both loop count-in settings, unsaved and saved scores, reopening at a saved loop entrance, and retaining a disabled loop's bounds after reload. [Settings backup](../tests/settings-backup.cjs) covers older backups, round trips and rejection of invalid loop bounds.
- [Fullscreen practice](../tests/fullscreen-practice-browser.cjs) uses native fullscreen in desktop Chrome and simulates an iPad reporting a desktop identity, the MIDIWeb bridge and the MIDIWeb user agent. It checks both fullscreen entry points, toolbar clearance in three viewport sizes, an authored heading revealed on Play, Wait input, Reset and the View menu hit target. Physical iPad, MIDIWeb and MIDI input still need device acceptance.

### Other focused checks

There is no unified application test runner or CI test workflow. Run the standalone scripts below for the affected areas.

The focused numeric-button adapter regression is standalone: `node tests/numeric-controls.cjs`. See [Menu controls](UI_CONTROLS.md) for its scope and browser checks; it does not verify real rendering or hardware.

Playback lifecycle regressions: `node tests/playback-lifecycle.cjs` covers actual core functions with fake timers/frames, stale count-in callbacks, loop count-in cancellation, score MIDI note-off ownership and asynchronous startup cancellation/rejection. These mocks do not establish real browser/device timing or output cleanup.

Loop-gate regressions: `node tests/loop-gate.cjs` exercises actual playback and Wait/Follow advance functions with a fake iterator/clock. Covers unsatisfied/partial chords at range and score-end boundaries, early/late satisfaction, accompaniment release, sustain startup, count-in, cancellation, score reset, rests/inactive hands, Realtime and interior Wait timing. For the historical isolated reproduction only, use `node tests/loop-gate.cjs --baseline=ee9bd60`; do not use a post-fix revision as a known-bug baseline. Real-score/device acceptance remains separate.

Transpose octave regressions: `node tests/transpose-octaves.cjs` exercises actual pitch/harmony helpers using minimal node mocks: 2,352 combinations of step, integer alter, octave, direction and spelling bias, explicit boundary spellings, malformed-alter fallback, harmony wrapping and public zero-shift text preservation. Browser DOMParser/OSMD checks use the original [enharmonic fixture and instructions](../tests/fixtures/README.md); helper mocks do not establish full MusicXML compatibility or physical playback.

Optional-server regressions: `node tests/local-web-server.cjs` runs the actual source with Windows/POSIX resolver cases and a real temporary loopback HTTP listener using generated fixture files. Tests malformed requests followed by valid requests, encoded/mixed-separator traversal, normalized allowlisting, junction/symlink escapes, valid assets/MIME/query strings, directory indexes, HEAD and `/connection-info`. It closes its own listener and removes only its generated OS-temp directory; existing servers, launchers, browser data and the WLED helper are untouched. Restricted environments may need permission for loopback connections. If junction creation is denied, the test reports a mocked canonical-target check instead of claiming a physical junction pass. LAN/iPad and launcher execution remain separate acceptance checks.

Launcher-address regressions: `node tests/launcher-addresses.cjs` checks the server default/override port, loopback URLs, LAN console messages, collision handling and unchanged WLED endpoint with a fake listener. Actual Mac/LAN execution remains separate.

Hosting regressions: `node tests/hosting-paths.cjs` exercises the actual bootstrap using isolated network mocks: relative manifest/assets, version fallback, version display, removed updater behavior, and manifest/icon paths. `node tests/library-appearance.cjs` covers demo isolation, scoped/full backups, binary backup validation, search filtering and appearance persistence with isolated stores/DOM; neither establishes browser layout or engraving.

MIDI output initialization: `node tests/midi-output-init.cjs` exercises actual asynchronous setup, output restoration, expression helpers and manual output/channel listeners with in-memory devices/storage. Covers all modes, 0/65/100% levels, channels, reconnect, missing/disconnected/None outputs, separate LED destinations and unchanged routing flags. It captures CC11 bytes without opening hardware or modifying browser data; audible piano acceptance remains separate.

The read-only diagnostic probes added under docs can be rerun separately:

```powershell
node docs/diagnostics/review-probes.cjs
```

These source-extraction/mocked probes report observed issues, not application pass/fail. `issueObserved: true` identifies a reproduced issue; a zero process exit only means the diagnostics completed. They neither replace tests for a future fix nor verify real rendering/MIDI. See [the review](CODE_REVIEW_2026-10-20.md) for each finding's evidence level.

Read-only application/helper syntax checks from the repository root:

```powershell
$appScripts = @(Get-ChildItem -LiteralPath js -Recurse -Filter *.js) + @(Get-Item -LiteralPath local-web-server.js,helper/server.js,debug-overlay.js)
foreach ($appScript in $appScripts) {
    node --check $appScript.FullName
    if ($LASTEXITCODE -ne 0) { throw "Syntax check failed: $($appScript.FullName)" }
}
git diff --check
git status --short --branch
```

For documentation-only changes, review links, commands, and consistency and run `git diff --check`; browser/hardware checks are unnecessary unless runtime files changed. Syntax checks do not test DOM integration or inline HTML scripts.

Do not launch, close, restart, or replace the user's Live Server or browser session unnecessarily. Prefer a separate test browser/tab on the supplied origin. Its MIDI permissions, browser storage, and devices can differ from the user's usual browser; describe that limitation. Opening the app can seed first-run preference defaults in the test profile, and opening a library song updates its recent-open timestamp.

## MIDI grading latency benchmark

Run [the browser benchmark](../tests/practice-latency-browser.cjs) with Playwright, installed Chrome and the local app server. Set `PT_TEST_ORIGIN` if the server uses a different loopback port. Run one case at a time. Each starts a fresh headless browser at 1280 × 820 with local score audio routed as usual and the speaker muted. No MIDI hardware or saved library is required.

```powershell
node tests/practice-latency-browser.cjs realtime 64 180 on fixed
node tests/practice-latency-browser.cjs realtime 64 180 off fixed
node tests/practice-latency-browser.cjs wait 64 180 on fixed
node tests/practice-latency-browser.cjs wait 64 180 off fixed
node tests/practice-latency-browser.cjs follow 12 120 on fixed
node tests/practice-latency-browser.cjs follow 12 120 on fixed none
node tests/practice-latency-browser.cjs follow 12 120 on cued
```

The generated grand staff has a two-note right-hand chord and one bass note on each sixteenth. Realtime and Wait practice both hands. Follow practices the right hand with the bass played by the app. A Web Worker sends note-on/off groups to the registered Web MIDI callback. Its first attack is 27% of a sixteenth after the first group opens. **Fixed** keeps the original tempo thereafter. **Cued** waits for each new target before scheduling that same offset. The player adds one out-of-score pitch in the sixth group. Append `none` to omit it.

The JSON compares expected and actual grading and reports first- and last-quarter 95th percentiles in milliseconds. `queue` measures scheduled attack to handler entry, including worker timer jitter. On instrumented runs, `playerLate` is the delay before the worker sends and `delivery` measures from send until the main thread handles it. `chord` measures synchronous handling of every note-on in the chord, including score and SVG updates. `overlay` measures the portion spent in staff feedback redraws. `frame` measures scheduled attack to the next animation-frame callback, an opportunity to paint. Physical key travel, USB/Bluetooth MIDI, audio output, display scanout and LED transport require separate measurement. A reserved early note can earn credit on the next group, so use the final score when evaluating grading. A completed benchmark can report a grading mismatch.

### Animation frame diagnostics

Run [the latency benchmark](../tests/practice-latency-browser.cjs) in a disposable test shell with a loopback origin. The [frame probe](../tests/fixtures/practice-frames.cjs) is optional. Repeat with `PT_FRAME_MODE` set to `headless` and `window`. Keep the window in front for normal trials. Run one case at a time.

```powershell
$env:PT_FRAME_MODE = 'window'
node tests/practice-latency-browser.cjs wait 64 180 on fixed one
$env:PT_FRAME_TRACE = '1'
node tests/practice-latency-browser.cjs follow 12 120 on cued one
node tests/practice-latency-browser.cjs realtime 64 180 on fixed each
# Deliberate interruption control only. Switch to another disposable tab for 800 ms.
$env:PT_FRAME_SWITCH = '1'
node tests/practice-latency-browser.cjs realtime 10 180 on fixed one
$env:PT_FRAME_MODE = $env:PT_FRAME_TRACE = $env:PT_FRAME_SWITCH = $null
```

`frameReport` compares the frame timestamp to actual callback entry, simulated attack to next callback, target changes and long tasks. It counts target intervals with no callback and those with no connected green circle observed at a callback. Use the latter with notation, feedback enabled and known correct input. The last target is excluded. Optional tracing adds Chrome renderer draw and browser display events. It can affect timing. Neither these events nor automated focus flags prove what reached a physical screen. [Comparison and controls](OSMD3_RESULTS.md#animation-gaps-during-practice)

### Queued MIDI in Wait and Follow

Use `node tests/queued-practice-browser.cjs` against the local branch with the same Chrome setup as the latency benchmark. It sends timestamped chords through the registered MIDI input, including a controlled 210 ms main-thread stall. Check distinct and nearly simultaneous attacks, partial chords, wrong pitches, invalid timestamps, early reservations and on-time versus late Follow input. Run `node tests/loop-gate.cjs` and `node tests/playback-lifecycle.cjs` for cancellation, the delayed callback of an already-complete chord and the final loop hold. Repeat the independent clock tests and the sustained session below. [Results and limits](OSMD3_RESULTS.md#queued-input-in-wait-and-follow)

### Sustained practice on one page

Run the [session test](../tests/osmd-session-browser.cjs) once per local build in a separate test shell. Use the same test files on both origins. Let one run finish before starting the next.

```powershell
$env:PT_TEST_ORIGIN = 'http://127.0.0.1:5500'
$env:PT_TEST_PIANO = 'enhanced'
node tests/osmd-session-browser.cjs 6 64 100
```

The arguments are passes, measures and target chord spacing in milliseconds. Use `2 4 65` for a smoke test. One disposable Chrome page keeps the same score loaded through Play, end review and Reset. Wait for Me cues the next chord when ready. Each chord has three required notes and one deliberate error. The simulated MIDI input uses live monitoring with rotating velocities. The test checks grades after each chord, the active piano layers, the live marker limit, full review and cleanup after Reset. Use the independent fixed-clock benchmark above for deadline misses.

Each pass writes a JSON line with synchronous note-on handling, actual chord spacing and animation-frame gaps during play. Chrome collects garbage on request only at idle checkpoints after loading, review and Reset. Compare successive warm resets for retained JS heap, DOM nodes and listeners. Chrome may report separate embedder and backing storage estimates. These figures do not measure total process, GPU or decoded audio memory. See [paired runs](OSMD3_RESULTS.md#sustained-practice-comparison).

### November 30, 2026 measurements

The following cases ran serially in Chrome 158.0.8127.38 on Windows against application commit `59d25c3`, after the concurrent Guitar Trainer test was paused. Times are for a whole chord. At 120 BPM, sixteenths arrive every 125 ms. At 180 BPM they arrive every 83.3 ms.

| Mode and pacing | Measures / BPM | Staff feedback | Intended correct / wrong | Actual correct / wrong | Chord handling p95, first → last quarter |
| --- | --- | --- | --- | --- | --- |
| Realtime, fixed (two runs) | 12 / 120 | On | 576 / 1 | 576 / 1 both times | 3.2 → 5.4 ms and 2.6 → 6.3 ms |
| Wait for Me, fixed | 12 / 120 | On | 576 / 1 | 576 / 1 | 4.2 → 5.8 ms |
| Follow Me, cued | 12 / 120 | On | 384 / 1 | 384 / 1 | 3.6 → 4.4 ms |
| Follow Me, fixed (two runs) | 12 / 120 | On | 384 / 1 | 328 / 36 and 336 / 31 | 3.8 → 3.1 ms and 3.0 → 3.1 ms |
| Follow Me, fixed | 12 / 120 | Off | 384 / 1 | 344 / 26 | 2.9 → 1.7 ms |
| Follow Me, fixed, perfect input | 12 / 120 | On | 384 / 0 | 336 / 30 | 3.1 → 3.2 ms |
| Realtime, fixed | 32 / 180 | On | 1,536 / 1 | 1,536 / 1 | 7.9 → 14.3 ms |
| Realtime, fixed | 32 / 180 | Off | 1,536 / 1 | 1,536 / 1 | 4.6 → 4.1 ms |
| Wait for Me, fixed | 32 / 180 | On | 1,536 / 1 | 1,536 / 1 | 9.0 → 16.5 ms |
| Realtime, fixed | 64 / 180 | On | 3,072 / 1 | 2,884 / 189 | 12.6 → 29.7 ms |
| Realtime, fixed | 64 / 180 | Off | 3,072 / 1 | 3,072 / 1 | 7.4 → 7.0 ms |
| Wait for Me, fixed | 64 / 180 | On | 3,072 / 1 | 3,066 / 7 | 16.6 → 31.3 ms |
| Wait for Me, fixed | 64 / 180 | Off | 3,072 / 1 | 3,072 / 1 | 15.7 → 12.8 ms |

In the 32-measure Realtime run, last-quarter p95 was 9.8 ms inside staff overlay redraw and 25.4 ms from scheduled attack to the next frame callback. With staff feedback disabled those measurements were 0 and 9.9 ms. The enabled overlay ended with 1,537 SVG markers. That build cleared the group and redrew accumulated feedback on each hit and each new group. [Overlay implementation](../js/feedback-engine.js)

At 64 measures, Realtime completed the score but 100 of 1,024 chords arrived outside their own target. The first was chord 692 in measure 44. Last-quarter p95 reached 81.5 ms from scheduled attack to handler entry and 151.1 ms to the next frame opportunity. The latter spans almost two sixteenths at this tempo. No unexpected wrong-key increments occurred inside the note-on handlers. The extra penalties were consistent with uncredited targets being marked missed at advancement. With staff feedback disabled, every chord arrived in its own target, grading matched exactly and last-quarter p95 to the next frame opportunity was 17.0 ms.

With fixed-tempo Follow Me and staff feedback enabled, the 12th chord arrived while the 11th was still current. Only 165 of 192 groups opened in that run. In the repeat run, the first unexpected wrong grade occurred on chord 40 while the active target was chord 38. That input reached the handler within 0.7 ms of its scheduled time. With feedback disabled, 173 groups opened. In the cued control, every group opened and earned credit, and the final target opened 1.21 seconds behind a fixed grid over a nominal 24-second passage. This identifies a pacing mismatch under steady input. The individual contributions of target preparation, adaptive waits and timer scheduling still need isolation. [Follow timing and early reservations](PRACTICE_ENGINE.md#early-input-and-follow-me-waits)

Wait for Me accepted the first 1,022 chords of the 64-measure run with staff feedback enabled. The final two arrived before their targets opened. Six intended notes were counted wrong and the score remained waiting. The elapsed time to the next frame opportunity for the first affected chord was 84.6 ms. Both the 32-measure run with staff feedback and the 64-measure run with it disabled finished with exact grading.

### Feedback-on retest

The same Chrome version, generated scores, tempos and simulated MIDI callback ran serially with feedback enabled. Chord handling includes painting each new staff mark. The overlay timer measures whole-group redraws.

| Mode and input | Intended correct / wrong | Graded correct / wrong | Last-quarter chord p95, before → after | Last-quarter attack to next frame p95, before → after |
| --- | ---: | ---: | ---: | ---: |
| Realtime, 64 measures at 180 BPM (two successive trials) | 3,072 / 1 | 3,072 / 1 both times | 29.7 → 0.5 and 0.6 ms | 151.1 → 23.0 and 21.6 ms |
| Wait, 64 measures at 180 BPM | 3,072 / 1 | 3,072 / 1 | 31.3 → 0.8 ms | 45.8 → 17.8 ms |
| Follow, 12 measures at 120 BPM, fixed and mistake-free | 384 / 0 | 384 / 0 | 3.2 → 2.3 ms | 9.4 → 17.8 ms |

Follow's final target opened 5.9 ms from the original grid in the mistake-free run, with zero late-hit adjustments. Both fixed runs with one deliberate wrong key and the cued run finished at 384 / 1. Late-hit adjustments still occur when a player takes longer to satisfy a chord. Wait also scored exactly at 12 and 32 measures. Both 12-measure Realtime runs scored 576 / 1. At 32 measures, Realtime scored 1,528 / 9, then 1,536 / 1 on repeat. The first affected chord in the former arrived 80.9 ms after its scheduled attack.

All 1,024 chords in each of the final two Realtime runs reached the intended target. The simulated player was at most 31.8 and 24.3 ms late sending them. Worker-to-handler delivery took at most 14.8 and 16.0 ms. An earlier completed 64-measure Realtime run scored 3,058 / 15 (last-quarter chord p95 0.8 ms, next frame 21.0 ms). Five chords arrived outside their active target. The first arrived 122 ms late with 2.2 ms inside its note-on handlers. A separate interrupted trial recorded an 86-second gap between animation frames. Its incomplete score of 2,850 / 106 is excluded from the timing comparison. The browser trace does not identify the cause of the interruption. A sixteenth at this tempo lasts 83.3 ms.

The live overlay now draws one new mark per note and clears on cursor advance. The keyboard remembers each key element and its displayed state. Profiling an intermediate build also found a 480 ms call to OSMD's cursor image styling function. The app reuses the native cursor image while its paint inputs match. OSMD continues to size and position the cursor. The focused review test checks bitmap reuse during cursor movement, pause, resume, written repeats, missed notes, and red review through desktop and phone reflow.

For protected note placement, run `node tests/staff-geometry-comparison-browser.cjs <local-score.mxl> <printed-measures>` against the local app server. This compares the current build with `fdcbd9d` at 1280 px / 100%, 740 px / 125%, then 1280 px / 100%. Mozart K.397 measures 53–56 and 69 matched in all 51 tested groups, 67 red and green positions, and 457 beam paths and transforms. Chopin Op. 9 No. 2 measures 8, 14 and 16 matched in all 55 groups, 118 positions, and 281 beams. Neither build graded hidden/cue targets in these passages. The Mozart round trip changed 448 local beam path strings and shifted a marker by up to 0.179 SVG units on both builds. Each individual layout matched its counterpart exactly. Chopin returned to its initial coordinates exactly. Painting the feedback preserved beam geometry in all six layouts. This comparison detects changes from the previous build. Editorial placement and physical MIDI, audio, LED and display latency require separate acceptance.

The isolated Chrome diagnostics passed 175 notehead comparison, 716 clef, 853 unison, 157 keyboard-range and 173 resize checks. The comparison still reported two differences between the production anchor and the diagnostic's direct notehead center. The normal notation layout, speed trainer/count-in and companion PDF browser suites also passed.

### Two-measure staff feedback

Run `node tests/staff-feedback-review-browser.cjs` for the live measure window, pause/resume, written repeats, coda jumps, phone and desktop reflow, and end-of-song review. The timestamped MIDI stall test below checks that correcting a miss also removes its live red marker.

The two-measure change also passed the Mozart and Chopin geometry comparisons above. Across the three layouts, all 185 tested marker positions and 738 beam paths matched their respective baseline layouts.

For sustained error traffic, run `node tests/practice-latency-browser.cjs realtime 64 180 on fixed each`, repeat with `wait`, and use `follow 12 120 on fixed each`. The independent player adds one wrong pitch to every sixteenth-note chord. The report samples red SVG circles during play and counts review markers at completion.

| Mode | Correct / wrong, intended → graded | Peak live red marks | Red marks in final review | Whole-chord handling p95, first → last quarter |
| --- | --- | ---: | ---: | ---: |
| Realtime | 3,072 / 1,024 → 3,066 / 1,030 | 35 | 1,030 | 1.0 → 1.0 ms |
| Realtime, second run | 3,072 / 1,024 → 3,062 / 1,034 | 38 | 1,030 | 0.8 → 0.8 ms |
| Wait for Me | 3,072 / 1,024 → 3,072 / 1,024 | 32 | 1,024 | 1.2 → 1.1 ms |
| Follow Me | 384 / 192 → 384 / 192 | 32 | 192 | 1.5 → 1.5 ms |

These Chrome runs used simulated MIDI. In the first Realtime run the first affected chord was generated 68.7 ms after the intended attack and reached the handler another 20.4 ms later. The nominal interval was 83.3 ms, with the attack scheduled 22.5 ms into the interval. These timings do not identify the cause of every miss in that run.

In the second Realtime run all ten uncredited pitches came from four chords generated after their target windows closed. The source timestamps were late by 141.9, 144.0, 100.0 and 39.5 ms respectively. Review restores every recorded red mark. Realtime already suppresses extra missed-note marks when a wrong key has been marked in the same group, so the number of red marks can be lower than the wrong-note score.

### Realtime early attacks

Run `node tests/realtime-early-attack-browser.cjs` against the local server. The [test](../tests/realtime-early-attack-browser.cjs) uses real OSMD columns and a simulated MIDI port. It steps the clock directly to check 50 vs 51 ms, the 40% cap at fast tempos, playback speed, delayed delivery, released taps, rests, repeats, wrong keys, ties, grace and hidden notes, and the loop boundary. Keep the [stall test](#timestamped-midi-during-a-cpu-stall) for the opposite delivery order.

On December 16, 2026 all 18 cases passed. A separate two-staff Chrome replay at 120 BPM moved four right-hand notes 35 ms early. It improved from 9/12 hits and five errors to 12/12 with zero errors. The same notes 35 ms late retained full credit. Across 16 simulated performances with up to 40 ms variation, repeated quarters improved from 390/512 hits to 512/512 and half notes from 265/512 to 512/512. These are synthetic inputs. Verify playing feel on a physical keyboard separately.

The six [score collections](#headless-score-collections) replay on the target step, so they complement the early-input cases. All 1,548 per-file reports matched the baseline at `6b991c3` apart from elapsed time. All 65,763 required inputs earned credit, 461 optional inputs added no errors, and 64,983 measurable head visits passed both placement checks. Eight known import failures and eight files with unavailable noteheads remained unchanged.

### Timestamped MIDI during a CPU stall

Run `node tests/realtime-midi-stall-browser.cjs` against the local server. An independent worker timestamps and posts the chord while a 150 ms busy loop spans the first Realtime deadline. The playback callback advances before Chrome dispatches the queued input. At revision `adb0c69` both first-bar misses remained and the repeated pitch earned credit in bar two. With the fix, both first-bar notes earned credit, the false red marks disappeared and the repeated pitch in bar two remained available. An attack timestamped after the boundary, missing timestamps and a delay exceeding 200 ms retained ordinary grading. The simulation uses the registered input callback. Confirm the timestamp and delay on the owner’s hardware separately. [Web MIDI receipt-time semantics](https://www.w3.org/TR/webmidi/#midiinput-interface)

In the final controlled run the worker generated the on-time chord 51.5 ms before the boundary. The handler received it 125.8 ms later. Both notes recovered. The late control arrived at the worker 16.8 ms after the boundary and retained both original misses. A separate 300 ms stall delivered the on-time event after 274.1 ms, outside the recovery limit. The companion PDF regression verified that a recovered two-note chord changes its strip to correct only after both pitches are credited.

Two serial 64-measure Realtime benchmarks at 180 BPM with feedback on graded 3,069 / 4 and 3,066 / 7 against a nominal 3,072 / 1. In the first run the first affected chord was generated 73.6 ms late and reached the handler 2.4 ms later. On the final build the first affected chord was generated 106.6 ms late and reached the handler 0.2 ms later. Each sixteenth lasts 83.3 ms, with the simulated player aiming 22.5 ms into each group. Neither first discrepancy was an on-time attack delayed in the main-thread queue. Late-run whole-chord processing p95 was 0.7 and 1.0 ms respectively.

In the 3,066 / 7 run, the saved detail identifies group 851 (measure 54, sixteenth 4). Its F3, F4 and A4 all used the same late worker timestamp. The report counted two chords delivered outside their target but printed timing detail only for the first. The other three uncredited notes cannot be classified from that run.

The Realtime benchmark now prints every finally uncredited pitch in `uncredited`, grouped by chord. It compares the worker's actual note-on timestamp to the intended group's opening and scheduled deadline, and reports the offset from the actual close and the delay until the MIDI handler ran. Negative deadline offsets mean the player sent before the deadline. A note can also arrive before the window opens. Recovered misses are excluded. For a completed full pass, the listed pitches must account for the entire shortfall in correct grades.

Three serial reruns at the same 64 measures, 180 BPM and feedback-on settings each scored 3,072 / 1. Every uncredited list was empty. A separate four-measure control deliberately delayed worker attacks for groups 10 and 26. The report identified all six uncredited pitches and placed the two chords 34.1 and 30.5 ms past their respective deadlines. This control validates the report. It cannot recover the missing historical timestamps.

Run `node tests/score-navigation-browser.cjs` for standalone OSMD versus Realtime traversal of the same four written jump patterns.

## Desktop score drops

The [file drop test](../tests/score-file-drop-browser.cjs) checks attaching a PDF over the toolbar, replacing it over the PDF pane and cancelling during graded practice. In a separate isolated Chrome check, dropping the reported Guitar Pro file followed by its two-page PDF opened Mark measures on the same score. A physical Explorer or Finder drag remains a manual check.

[Single-score replacement](../tests/score-file-drop-browser.cjs) uses the same loading path as **Open File**. Chrome verified a drop during graded Wait for Me practice, a drop over the toolbar and replacement from the PDF pane. Successful replacement stopped playback, reset results and detached the previous PDF. A malformed score and a forced engraving failure preserved the original renderer, iterator, results and split PDF view. The dashed outline covers both panes in split view and clears on drop.

[Score and PDF pairs](../tests/score-file-drop-browser.cjs) passed in isolated Chrome in both orders, including a MIDI conversion with a competing drop, replacement over a different PDF, the Open File picker and restoring saved boxes. Duplicate or mixed files and a broken score left the current pairing intact. An invalid PDF left the new score open with a hint. **View → Mark measures** kept the selected reading mode at 320, 390 and 1280 px, preserved a pending scan and cleared the amber dot on accepting boxes. For manual acceptance, drag a matching pair from Explorer or Finder over a different score and check the printed page and markings.

The PDF cases in `tests/score-file-drop-browser.cjs` exercise an unavailable desktop launcher, a missing Audiveris installation and an available converter. They check the digital-score picker, cancellation, attachment to an open score and zero conversion submissions for those choices. `tests/pdf-first-score-browser.cjs` uses **Open File** with a real piano PDF and checks for exactly one conversion after confirmation.

Run `node tests/score-file-drop-browser.cjs` with the app served locally, Chrome installed and Playwright available to Node. Set `PT_TEST_ORIGIN` for a different loopback port. Optional trailing paths exercise additional converter fixtures. The test sends disk-backed files through Chrome's drag protocol in a disposable profile. It uses the repeat study for MusicXML, uppercase XML, MIDI and MuseScore exports, and compares the original pickup MXL bytes with the file passed to OSMD.

The December 5 check also opened the Brouwer GPX from the [pickup regression](#real-gpx-pickup-check-november-29-2026). It exercised a malformed score, a failed converter download followed by a successful retry, and a second drop during conversion. A PDF, audio file, unknown file, directory and unsupported batch preserved the score, cursor, grade and PDF during Wait for Me practice. Open File was exercised by keyboard and emulated touch. The startup panel was inspected at 1280 × 820 and 390 × 820. Physical Finder/Explorer gestures and individual legacy Guitar Pro and Power Tab files remain outside this run.

## Library workflow checks

`node tests/library-workflow.cjs` runs actual UI/library functions with isolated stores and controls: text/binary matching, partial import failures, busy/reentry recovery, deliberate copies, transformed saves and status, and backup preview/apply/cancellation.

Open `docs/diagnostics/library-workflow.html` through the existing server and click **Run isolated checks** for 19 real IndexedDB checks; enable the interactive option and confirm both default previews for 21 total. It loads the current library source into a uniquely named temporary database and the workflow functions with isolated UI adapters, then closes/deletes only that test database. It does not open the application database, seed preferences, connect hardware or render notation. The checks include repeated backups, uncertain legacy copies, explicit association persistence, changed versions, stale previews and rollback of earlier writes after a simulated storage failure. Save-title/folder dialogs and responsive menus still need actual app inspection.

`node tests/library-merge.cjs` covers actual validation/planning/apply functions with isolated store adapters: intentional copies, known IDs and aliases, local rename/move preservation, changed-version repeat imports, export/restore identity, uncertain defaults and manual choices, one-to-one matching, same-name/empty folders, binary payloads, malformed backups and stale previews. Compare the real IndexedDB checks above before claiming storage correctness.

## Verification layers and a useful first test suite

| Layer | What it establishes | What it does not establish |
| --- | --- | --- |
| JS syntax, inline-script parsing, diff/link checks | Parsable code and internally consistent documentation | DOM behavior, sound, musical timing, or device correctness |
| Isolated deterministic source probes/unit tests | Behavior for explicit inputs and mocked clocks/data | Real OSMD object topology or full browser lifecycle |
| Browser smoke/integration | Actual script boot, controls, SVG score loading, affected UI behavior | Physical MIDI/LED output or measured audio latency |
| Owner device acceptance | Behavior on the actual piano/browser/controller/network | Every score/browser/device combination |

Prioritize focused tests for final Wait-loop gating, timer-run ownership, transpose octave crossings, server path/request handling, and `PTTiming` structural jumps. Then add small redistributable MusicXML fixtures for hidden notes, clef changes, cross-staff voices, unisons, and multi-segment ties. Keep production scheduler/rendering changes separate from test harness setup; do not copy Guitar Trainer's renderer or MIDI policies into this app.

## Feedback comparison checks

Practice markers use the indexed SVG notehead when available. The original anchor still controls grading and supplies the fallback position. Compare both points in the [whole-score audit](OSMD3_RESULTS.md#repeating-this-comparison). See the [OSMD regression commands](OSMD3_RESULTS.md#reproduce) for passage checks, repeat timing, MIDI replay and cache upgrades. Use disposable profiles on separate loopback origins. Keep private scores, JSON and screenshots outside the checkout.

Run `node tests/feedback-comparison.cjs` with resize-geometry, unison-feedback, clef-feedback, multi-segment-ties, playback-lifecycle and loop-gate. The 66 comparison checks use the actual bundled renderer's index/SVG methods with DOM adapters for shifted chord indices, affine transforms, missing or hidden geometry, fallback, source identity, separate caches, bounded snapshots and observer failure containment. Run `node tests/osmd-marker-placement-browser.cjs` for live MIDI, paused review, same-pitch priority, geometry reuse and forced fallback in Chrome.

Open `docs/diagnostics/feedback-comparison.html` on the existing server, load the isolated app and run comparison checks. The original CC0 `fixtures/feedback-noteheads.musicxml` includes dotted/double-dotted shifted chords, both stem directions, beams, fingering, a grace lead-in, trill and open heads. The harness also loads the Musette, Voice layers and Clef crossings. It compares diagnostic positions against indexed SVG head elements independently of the production resolver, checks Debug off/on input/paint/scoring equality, existing cache identity, source preservation, 75/100/125% zoom and 740/1100-pixel widths. Duplicate resize preserves engraving/cache while clearing transient debug records through the existing sticky-debug lifecycle; subsequent cached lookup repopulates them. Preferences are memory-only; IndexedDB/MIDI are blocked and live output/advancement helpers are stubbed.

Use **Preview first difference** to inspect an actual disagreement, **Desktop width / Phone width** for layout, and **Existing Debug control** to exercise the app's checkbox handler. A disagreement does not establish which resolver is correct. Historical Mozart/Chopin editions, broader complex clef/cross-staff/hidden-note cases, continuous playback and physical devices remain separate acceptance; do not promote the diagnostic path based on these tests alone. [Marker legend and ownership](RENDERING_AND_TRANSPOSE.md#observational-notehead-comparison).

On November 15, 2026, 175 browser checks passed: 37 indexed-head comparisons, 10 shifted-chord observations and two differences above the diagnostic threshold. Preview also exposed a 29.91-SVG-unit disagreement in bundled Waltz in A Minor, app measure 13. This is a reproducible comparison case, not a correction or proof of the owner's reported dot issue. Desktop (1100 px) and phone (390 px) layouts and actual Debug checkbox off/on were inspected; normal feedback remained on the production positions. All listed Node suites and changed JavaScript/inline syntax checks passed.

## Expression grading checks

`node tests/expression-grading.cjs` adds 88 checks using actual playback, timing, expression, expected-note, pitch-matching, key-up, waiting and missed-note functions with a synthetic score/iterator, deterministic clocks and captured output/geometry. In each practice mode with expression off/on, a 500 ms event retains its 425 ms visual sustain while output gates are 450/250 ms. A correct attack at 400 ms remains accepted after the staccato gate. One-millisecond/two-second holds and velocities 1/127 retain credit. An unanswered Realtime event misses at its normal 500 ms boundary; Wait/Follow continue accepting the required pitch after five seconds. These are existing policies, not a grading change. Real scores can have shorter event boundaries than a sustained note's full length; expression does not change those boundaries.

Run expressive-playback, score-expression and hairpin-expression alongside the timing/input suites above. The existing `docs/diagnostics/basic-expression.html` provides real parsed-score off/on checks of targets, anchors, rhythmic waits, virtual-key grading, ties and output routing; its 427 checks passed again on November 15, 2026. This is captured browser output, not continuous listening or MIDI hardware acceptance. [Expression scope](MIDI_AUDIO_LED.md#optional-expressive-score-playback).

## Speed Trainer checks

The browser regression types into each field and operates its arrow buttons by pointer and keyboard. It also checks the phone layout, disabled buttons during training, loop slider positions after reloading a score, and the PDF highlight when a paused loop start moves from measure 2 back to 1.

Run `node tests/speed-trainer-browser.cjs` against the normal local app server with Playwright and Chrome. The test uses the two-hand repeat study with different written tempos at the loop entrance and ending. It records piano output events, Web Audio signal level, click intervals and missed-note processing while the normal transport plays. At Start 60, Target 68, Increase 5 and Every 2, each complete two-measure loop includes the written repeat. Six passes should run at 60, 60, 65, 65, 68 and 68 percent with loop count-in on and off.

The test covers keyboard and pointer disclosure, desktop and phone layout, partial seeks, pause/resume, Reset, range edits, leaving Realtime, manual tempo, score load and the existing notation/PDF shading. Use `PT_TEST_ORIGIN` to select the local server and `PT_TEST_SCREENSHOTS` to save menu screenshots. The isolated Chrome run uses local Web Audio and no device permissions.

## Lesson Bridge PDF positions

See the [message contract and sender handoff](LESSON_BRIDGE.md). With the local server and Playwright, run `node tests/lesson-bridge-browser.cjs` and optionally pass the path to the private positioned Clair de Lune JSON as the first argument. Keep the export outside the repository. The test constructs offers from the original files and posts them to the running page. It checks legacy sends, invalid metadata, repeat visits, saved edits, stopped playback, an empty library until explicit save and reopening.

On December 18, 2026, isolated Chrome received the two-page reference and reproduced all 26 measures in 9/8. Wait for Me showed 150 saved printed positions over 175 playable steps. Virtual input scored 545 correct and zero wrong. The simulated sender leaves real extension interoperability and physical device checks pending.

## Companion PDF checks

### Recovering generated practice scores

Run `node --test tests/pdf-scan-layout.mjs tests/pdf-scan-octaves.mjs`. Retry only after a layout failure. Require increasing integer labels starting at 1 and ending at the detected box count, at least 80% coverage, no gap longer than two measures, matching page breaks and widths within 14%. Check cancellation, scan reuse, original downloads, saving and offline reopen. Never infer missing notes or grade by marker count.

December 14, 2026. Chrome replayed six recorded Audiveris 5.11 exports for solo Clair de Lune, Arirang and Chopin. Clair de Lune opened with unfinished octave warnings at 33 and 53 and skipped measure numbers 30 and 31. Its draft covered 577 of 588 indexed positions. The Chopin scan with TAB hidden opened with a repeated measure 10 warning and 311 of 315 positions. The full Chopin scan still needed manual boxes for incompatible parts. The eight-page Arirang scan with TAB hidden stopped at a width mismatch in measure 48. All previously usable drafts retained their markers. Independent digital score and PDF comparisons retained all 4,709 baseline events. These checks used saved exports without a fresh desktop scan or hardware.

### Checking gaps in generated cursor drafts

Run `node --test tests/pdf-column-match.mjs` for ordering, conflicting and estimated centers, printable margins, unreadable pages and cancellation. Compare the same Audiveris export and original PDF before and after a change. Check every existing position and playback event, then cancel the first draft, reuse the scan, save and reopen offline.

December 14, 2026. Chrome tests replayed Audiveris 5.11 exports. On the six-page Arirang scan, coverage rose from 1,080 to 1,089 of 1,090 positions. The unmasked eight-page edition stayed at 1,256 of 1,266. The solo Clair de Lune transcription still failed to open and the Chopin export still had inconsistent part layouts. All previous positions, prompts and playback events were unchanged. The additional markers lined up with visible noteheads on visual inspection. Counts measure draft coverage. Transcribed pitches and rhythms can still be wrong.

With separately supplied MXL and PDF pairs, all 4,709 simulated events matched the baseline across solo Clair de Lune (773 starts), Chopin and both Arirang editions, including existing gaps. No physical MIDI device or audio output was tested.

### Audiveris PDF highlight import

Run `node tests/pdf-highlight-review-browser.cjs` with Playwright, Chrome and the local server. It exercises the [Guitar Trainer ordering fix](https://github.com/ztbishop/guitar-trainer-studio/commit/515b65e36f9b331cb1f313d136edecaf8c9becca) on Piano’s two-hand fixture. It checks undoing one slider drag, excluding rejected clicks from history, resetting history after Save, retaining it on a failed save, collisions across gaps, suggestions, partial saves, reloads, cancellation, stale reviews, failed library writes and reimport around corrected positions. It checks that the missing count stays visible at 1366 × 695 and while scrolling on a narrow screen. It also checks the original grand-staff scale, preview padding and page boundaries at laptop and narrow widths. Set `PT_TEST_SCREENSHOTS` to an output directory to inspect the previews and warning footer.

The marker-controls test checks **Show suggestions automatically** with two candidate positions and with a gap that has none. It cycles between candidates, advances to another gap, and reopens the saved score to compare an unconfirmed preview, an accepted suggestion and a direct PDF click.

The marker-controls and highlight-review tests exercise all four combinations of automatic previews and auto-advance. Check that **Use suggestion** and PDF clicks follow the same rules within and across measures, that accepting the last suggestion stops navigation, and that a dashed preview alone stays missing after save and reopen. It checks the grand staff against a C3–C4 chord, including middle C on the shared ledger line, then a single D4 after navigation. A saved multi-attack score exercises automatic selection of the next gap within the same measure.

The marker-controls check steps between two marked measures using buttons and arrow keys, checks the missing counts after edits, and follows **Next missing** across measures and back to the first gap. It checks that the slider keeps its own arrow keys and that the review controls fit at a width of 390 pixels. During playback at a saved gap, it checks that switching the measure box off hides the horizontal guide and that switching it back on restores it. The test also reopens an incomplete saved position, previews a stored suggestion, tests both Cancel and Save, and checks the resting PDF cursor’s color, opacity and soft edges. The PDF-first piano check accepts an incomplete scan, reopens it from Notation view, edits the printed position and verifies it after another library reopen with the converter unavailable.

Run `node tests/pdf-marker-controls-browser.cjs` against the local server with Chrome. It opens a legacy repeat fixture and checks the visible box, beat markers and vertical cursor in all four switch combinations during Wait for Me. It grades clean and wrong inputs, checks feedback visibility during playback and paused mistake review, and compares the score across switch changes. It also tests library save, separate clears, backup restore and redrawing a box around existing note positions. Pass a single-score library backup with Audiveris positions in measure one to repeat the checks on a real score.

Run `node tests/audiveris-note-cursor-browser.cjs <score> <six-page-Arirang.pdf> <audiveris.mxl>` with Chrome and the local server. The test replays the actual converter output into **Analyze PDF with Audiveris**. It starts with an unmarked PDF, saves the positions, checks that the cursor crosses the staff and moves within the first measure, and reopens the saved score. Use either the generated MXL or the original Arirang MusicXML for the score.

Run `node tests/oversized-pdf-browser.cjs <six-page-Arirang.pdf>` with the desktop launcher, Chrome and Audiveris. Use the author's original six-page edition (94,792 bytes). At 300 DPI Audiveris 5.11 rejected the pages at 55,591,028 pixels each. The regression opens the file through **Create practice score from PDF**, checks the 160 DPI request, verifies the original PDF attachment and plays the opening input in Wait for Me. The eight-page Soundslice edition is a different fixture.

Windows Chrome opened one movement spanning all six pages and credited the opening input. This export contained 142 measure elements, compared with 145 in the separate digital score. The converter flagged uncertain rhythms that still need musical review. A mixed-size PDF with a large second page also selected 160 DPI, and an older launcher showed restart guidance before submission.

Run `node tests/pdf-first-score-browser.cjs` with Chrome, the loopback launcher and installed Audiveris to try the single-page Five White Keys download. Pass the [Träumerei photograph](diagnostics/TRAUMEREI_PHOTO_STUDY.md) as a PDF argument for the longer case. That check selects the first of two movements on a phone-sized viewport, saves 25 proposed boxes, grades the opening C in Wait for Me and reopens the MXL with its PDF. After **Reset all PDF markings**, the saved score supplies the scan even with the converter unavailable. The check also covers cancellation and the single-movement shortcut. Mac execution, physical MIDI and full musical proofreading remain separate checks.

Run `node tests/audiveris-endings-browser.cjs <essentials.pdf> <raw.mxl> <corrected-endings.mxl>` for the two-page *Some Day My Prince Will Come* notation-plus-TAB edition. The first half replays the 5.11 export that misread endings and skipped written bars 5–28. The second half runs the installed converter against the score with corrected endings. It checks the two-page map, movement within a bar, the repeat order and library backup import. These score files are local fixtures.

On Windows, the corrected score reopened with 36 boxes, 74 placed positions and the printed sequence 1–32, 1–28, 33–36. The cursor advanced between notes in bar 2. A separate live **Analyze** run on the binarized Träumerei photograph, paired with the study’s earlier Audiveris score, placed 151 positions across 25 measures and left nine for review. These counts describe saved positions. This check did not proofread every pitch or position against the page.

Run `node tests/audiveris-photo-browser.cjs <original.musicxml> <photograph.pdf> <audiveris.mxl>` with Playwright, Chrome and the local server. This acceptance case uses the [Träumerei study inputs](diagnostics/TRAUMEREI_PHOTO_STUDY.md): DCML's n07 exported with MuseScore 4.7.6, archive leaf 14 wrapped uncropped in a one-page PDF, and Audiveris 5.11.0’s first movement export. The CSV in the study supplies independently reviewed notehead centers.

Chrome found 151 positions and 11 gaps, saved 25 measure boxes and restored the corrected highlights after a library reload. All 215 Realtime sounding visits, including the repeat, landed within four pixels at an 820-pixel reference width. Wait for Me credited the original score's opening C. The checks also cover cancellation, the practice toggle, malformed imports, desktop and phone review layout, and box resizing. No physical piano or speaker measurements were taken.

The same test previews candidate positions against the independent CSV. Using the archived MXL from the photograph, the first suggestion matched nine of the eleven gaps. The last two in measure 2 required clicks on the page. To exercise the launcher, run the loopback server with Audiveris installed and set `PT_TEST_DESKTOP_AUDIVERIS=1` for the test. On Windows, Audiveris 5.11.0 read the attached PDF and returned two movements. The first movement again had eleven gaps, and all eleven first suggestions matched on that fresh export. Both runs verified all 215 visits after reopening. These counts depend on the recognition output and edition. Mac execution and human review time remain unmeasured.

Run `node tests/desktop-audiveris.cjs` for desktop availability, missing-installation guidance, local access restrictions and input checks without a converter. The browser test also exercises a missing-installation response in the editor.

Run `node tests/audiveris-result-browser.cjs` to replay live page progress and unsuccessful highlight imports on desktop and phone viewports, including byte-identical MXL recovery. Run `node tests/arirang-audiveris-browser.cjs <original.xml> <original.pdf> <audiveris.mxl>` with Yenne Lee’s eight-page *Arirang Fantasy* edition. It exercises the normal review and save flow, an explicitly labeled TAB staff in one or two parts, and rejection of a second unidentified sounding part. Set `PT_TEST_STATIC=1` to exercise manual MXL import on a simulated public hostname with no desktop service. Both tests use Chrome and accept `PT_TEST_ORIGIN`.

On Windows with Audiveris 5.11, a live two-page Arirang conversion reported the current page, recognition stage and completed-page percentage. The full export produced 145 reviewable boxes on eight pages. Against the corresponding OMR staff lines, every new box covered the upper notation and excluded the lower TAB. The largest horizontal boundary difference was 1.47 pixels at a page width of 820 pixels. The importer placed 1,038 of 1,316 attack positions. Individual note alignments were not independently proofread.

Run `node tests/pdf-entrances-browser.cjs` with Chrome, Playwright and the local app server. The four-system image-only piano study checks a leading rest on both repeat visits, a bass-first entrance, a simultaneous chord and faster notes over a held bass. It also checks full-box seeking, ambiguous staff evidence, written pitches on both staves, conflicting repeat sources and the actual second strip in the bass-first measure. The [Bach position study](diagnostics/PDF_BEAT_POSITION_STUDY.md) records the separate standalone Audiveris experiment and its per-attack measurements.

### Automatic PDF beat line

On December 13, 2026, isolated Chrome profiles opened the six-page *Clair de Lune* PDF with the matching MXL, ran **Find boxes in score → Use score boxes** and left the precise cursor unset. No Audiveris analysis or saved positions were used. After each page scan, compare the center of the rendered strip in PDF coordinates with [the printed attack reference](#pitch-and-timing-checks-for-pdf-cursors). Count one start per note or chord within two PDF points of any participating notehead center.

| Viewport width | Before (`e656b9b`) | After |
| --- | ---: | ---: |
| 1440 px | 773/773 | 773/773 |
| 720 px | 772/773 | 773/773 |
| 600 px | 772/773 | 773/773 |
| 390 px | 569/773 | 773/773 |

The old strips still covered the heads, but the active box border shifted their centers toward the middle of the measure. Full Realtime playback at 200% and 1440 px also passed 773/773, with a maximum error of 1.11 PDF points. The six hidden playback notes in measure 26 produced no additional strips. Rests, tied continuations and grace notes are outside the printed attack count.

Separately cleared two marks in the vertical cursor editor, filled them by clicking, confirmed automatic selection across measures and reopened the saved positions. Run `tests/pdf-entrances-browser.cjs`, `tests/pdf-marker-controls-browser.cjs` and `tests/pdf-highlight-review-browser.cjs` for repeatable checks without the private files. Other editions, physical tablets and MIDI hardware remain separate checks.

### Automatic vertical PDF cursor

On December 13, 2026, the same *Clair de Lune* MXL and PDF were opened in isolated Chrome profiles. After accepting the 72 boxes, checking **Precise note cursor** required no setup, saved positions or Audiveris. At 1440 × 910 and 390 × 844, driving the reader at the written starts put the vertical line within two PDF points of all 773 printed attacks, both alone and with the horizontal guide. The reference used the [independent glyph comparison](#pitch-and-timing-checks-for-pdf-cursors). Realtime and simulated Wait input also exercised the opening two attacks and all four visibility combinations.

In live Realtime playback at 200% through measure 17, the old cursor disappeared at all eight tie-only columns. After the fix, all eight were within 0.32 PDF points of their printed heads with zero expected attacks. All 97 new attacks, including chords with simultaneous ties, were within 0.38 points. Rests stayed clear. The same checks passed with saved positions and the horizontal guide hidden.

Wait for Me and Follow Me advanced past the two tie-only events in measures 1–2 with simulated input. With saved positions, boxes cleared and feedback off, both ties held the previous line until the next attack. Reset removed the line.

Run [the entrance checks](../tests/pdf-entrances-browser.cjs) for automatic placement, consecutive holds, mixed voices, rests and cancellation, and [the marker checks](../tests/pdf-marker-controls-browser.cjs) for saved gaps and reopening a checkbox-only preference. Physical MIDI, touch devices and tied notes across structural jumps need separate checks.

### Same-pitch comparison

Run `node tests/osmd-unison-browser.cjs` with Chrome, Playwright and `PT_TEST_ORIGIN` set to the local app. Optionally set `PT_CONTROL_ORIGIN` to a separate loopback server for the pre-upgrade commit `fef11d4`. Use origins without trailing slashes. The paired run also serves the archived 1.9.7 script to a disposable page running the current trainer to isolate the renderer. Run this comparison from a Git checkout because [release archives omit the old bundles](VENDOR_INVENTORY.md#packaging-and-verification).

The [study](OSMD3_RESULTS.md#same-pitch-grading) checks grouping and first-match priority for 216 cases per layout at three zooms. The MIDI checks cover Wait, Realtime review, one-hand practice, same-hand staves, held early input and released Follow taps. One early press must earn a single credit. A duplicate on the historical control is reported separately. Verify the remaining independent target receives a Realtime miss or waits for a second Follow press. A shared piano target must mark both staves with one credit. Run `node tests/unison-feedback.cjs` as well for history, future reservations, multiple pitches and a shared target competing with another part.

### Oversized rest investigation

**Before upgrading OSMD**, check whether its reader now preserves overlong rests in irregular measures. The app's [XML hook](../js/score-rests.js) runs before that reader, so an app-only check can hide an upstream fix. Review changes to `InstrumentReader`, rest durations, `forward` and `onXMLRead`. Keep the vendor bundle unmodified.

1. Run `node tests/osmd-duration-cases-browser.cjs` with Chrome and Playwright from a Git checkout. It checks the archived 1.9.7 renderer and the current bundle. Pass a local path to an official candidate bundle as the only argument to check that build alone before installing it. No server or private score is needed.
2. Compare `first` (native), `hooked` and `written`. In the hidden breve case 1.9.7 and 3.0.0 give **216, 408, 408** divisions. The test fails on a change to native rest lengths or bass onsets even if the hook still produces 408. Investigate the cause before updating expectations. Check for lost or doubled time, extra silent steps and accidental changes to ordinary full-measure rests.
3. If native timing is correct, try the new build with the `onXMLRead` option removed from `createScoreRenderer` in a disposable checkout. Verify all eligible cases, Mozart 44 and 87, the controls and the checks below. Retire the hook and script registration if the fix covers every case. For a partial fix, narrow the hook to demonstrated failures and keep both fixed and affected cases in the suite. Keep native regression coverage after removal.

With a local `PT_TEST_ORIGIN` use the normal app. The first two checks work without a private file. Set `$mozart` to the [owner's K.397 MXL](OSMD3_RESULTS.md#hidden-rest-timing-in-practice) for the remaining checks. Keep scores, screenshots and MIDI traces outside Git.

```powershell
node tests/osmd-onset-audit-browser.cjs
node tests/osmd-rest-roundtrip-browser.cjs
node tests/osmd-onset-audit-browser.cjs --onsets-only $mozart
node tests/osmd-rest-roundtrip-browser.cjs $mozart
node tests/osmd-measure-time-browser.cjs $mozart 517 45
node tests/osmd-passage-browser.cjs $mozart 44,87
node tests/osmd-midi-score-browser.cjs $mozart
```

The onset audit compares XML with source columns in pitched partwise scores with numeric voice IDs. Extra arguments accept local MusicXML and MXL files. Review transposing instruments, unpitched parts and nonnumeric voices separately. The strict scan fails on any difference. Adding Mozart to the strict scan currently exits 1 with [four individual rest lengths](OSMD3_RESULTS.md#hidden-rest-timing-in-practice). `--onsets-only` reports lengths but fails only on early, late, missing or extra entries. Review any change in those four flags. Use a fresh MIDI trace for each distinct route. Correcting measure 44 adds ten steps.

### Hidden notes and cross-voice ties

Run `node tests/hidden-notes-browser.cjs` with the local server and Chrome. Wait for Me, Follow Me and Realtime use a printed chord containing a hidden pitch, a hidden voice, an explicit MusicXML `none` notehead and a cue. A second score puts a tie stop before its start in XML order. Only the fresh tone of the second chord counts. An ordinary reattack still counts. The test also checks preview notes, PDF columns, combined duration and the guards for unisons, gaps, incomplete ties, conflicting numbers and repeats.

In *Clair de Lune* on December 13, 2026, the practice targets matched all 1,492 distinct written pitch and time pairs from a separate MusicXML check across 72 measures, including the visible grace note. In Chrome with the PDF and simulated MIDI at 200%, measure 26 scored 15/15 and advanced to 27 in Wait. Silence produced 15 misses and two red marks in Realtime. The six hidden playback notes added no targets. In measure 61, the C-flat on staff 2 moves from voice 8 to voice 6. Before the fix, holding the key left Wait stuck at 18 correct. With the recovered tie, 18/18 advanced to 62. Silence produced 18 misses.

Recovery needs matching explicit endpoints, pitch spelling, staff, timing, distinct voice IDs and unique OSMD notes. Unsupported metadata, existing multi-note chains and ambiguous structural boundaries retain native behavior. This check leaves the original engraving intact. Simulated input cannot establish physical MIDI timing, LED behavior or the audible result on a hardware piano.

### Horizontal PDF feedback and ties

On December 13, 2026, Chrome played measures 1–17 of *Clair de Lune* at 200% with no input. Before and after the change, 276 expected pitches at 97 starts produced 276 misses and 97 red markers. Neither the eight tie-only columns nor rests added a miss. Previously, saved positions stretched adjacent red markers across all eight tied columns. The timed blue strip could miss the center of a tied head by up to 34.78 PDF points.

With automatic positions, saved positions and the horizontal guide alone, all 97 red markers were within 0.38 PDF points of a printed head. All eight blue continuations were within 0.32 points and stayed clear of the red markers. Widths were 6.19–6.32 PDF points in this edition. Simulated correct input through measure 2 scored 14/14 with seven green markers and no marks left on the two continuations.

Run [the entrance checks](../tests/pdf-entrances-browser.cjs) for centered raster matches and neutral tie holds and [marker controls](../tests/pdf-marker-controls-browser.cjs) for the four display combinations and compact red and green results. [Fullscreen practice](../tests/fullscreen-practice-browser.cjs) checks the transparent target and resting icon opacity.

### Pitch and timing checks for PDF cursors

Run `node --test tests/pdf-column-match.mjs` and `node tests/pdf-entrances-browser.cjs` for chord order, repeated pitches, omissions, changed clefs, accidentals, unseen playback events and projection across a brace.

Tested the same six-page *Clair de Lune* PDF, matching MXL and a fresh local Audiveris 5.11.0 export before and after the change. The baseline used the previous committed code in an isolated Chrome profile. For each of 773 printed note or chord starts, the check compared the draft x coordinate to the nearest participating notehead center at that written time, within two PDF points. The reference paired the original MusicXML notes with individual PDF glyphs extracted separately from the app. Chords count once. This checks placement on one edition, not transcription or grading accuracy.

| Positions within tolerance | Before | After |
| --- | ---: | ---: |
| Place notes from score | 621 | 773 |
| Import Audiveris with marked boxes | 143 | 773 |
| Import Audiveris without boxes | No review | 773 |

The export omitted measures 30 and 31. The old importer shifted the remaining music and ended at 70. The improved importer with the final score/PDF position check disabled for diagnosis placed 519 within tolerance and left 254 printed gaps. Normal review placed all 773 within 1.12 PDF points with two estimates from the score alone and one with Audiveris. Audiveris still produced 69 measure warnings about differences in pitches or timing. Guitar also has six unprinted playback events in measure 26, which stayed blank.

Checked cancel, save, reopen, Realtime movement through the first three attacks and both orders of combining saved marks. Physical MIDI, tablet, D.C. al Coda playback and other editions were not part of this comparison.

### Vertical cursor without Audiveris

Run `node tests/pdf-score-cursor-browser.cjs` with Playwright, Chrome and the local app server for manual placement, a partial save, reopen, cancellation and the Wait for Me cursor. The shared cases in `tests/pdf-xml-beats.cjs` run with `node tests/pdf-entrances-browser.cjs` and check estimates, unreadable pages, old marks and conflicting positions.

With *Clair de Lune* in isolated Chrome sessions at 1440 and 390 pixels, both trainers proposed 621 positions in 60 of 72 measures. Of those, 564 aligned directly with PDF notehead centers and 57 used MusicXML spacing. Checked cancellation, phone correction, save, reopen and Realtime cursor movement through the first three attacks. This was a coordinate check, without individual proofreading, a live Audiveris comparison, physical tablet or MIDI hardware. Piano left 152 of 773 attacks open.

### MusicXML beat placement

The browser regression in `tests/pdf-xml-beats.cjs` checks chords, a second voice, a leading rest, ties, a brace and rejection of conflicting layouts. In local Chrome tests with *Clair de Lune*, the MusicXML comparison matched 60 of 72 measures. The first sounding strip was within one pixel of the printed head at a 1440-pixel page width. Other measures retained the existing guide. Individual notes were not all proofread. Also split and rejoined a box and checked transparent fullscreen entry and exit at 1366 and 390 pixels. Physical tablet and MIDI checks remain open. Run the checks with `node tests/pdf-entrances-browser.cjs`.

### PDF and Split grading latency

With the local server running, use `node tests/practice-latency-browser.cjs realtime 64 180 on fixed each pdf`. Repeat with `wait`, then use `follow 12 120 on fixed each pdf`. Change the final argument to `split` to test both panes together. Run one browser at a time. The independent MIDI player adds an intentional wrong pitch to every sixteenth-note chord. The reader opens the two-page PDF fixture with a synthetic grid of measure boxes. The benchmark samples the live strip count after input handling and counts red and green strips again after the song.

Before the two-measure PDF change (`fbd7722`), all six runs graded as intended, with 1,024 strips at the end of each long run and 192 in Follow Me. The shorter split-practice test below uses actual printed measure positions for visual and page-turn checks.

| View and mode | Correct / wrong notes | Peak sampled live strips | Red strips in review | Chord handling p95, first → last quarter |
| --- | ---: | ---: | ---: | ---: |
| PDF Realtime | 3,069 / 1,027 | 32 | 1,024 | 0.9 → 1.0 ms |
| PDF Wait | 3,072 / 1,024 | 32 | 1,024 | 0.8 → 0.7 ms |
| PDF Follow | 384 / 192 | 31 | 190 | 1.6 → 0.7 ms |
| Split Realtime | 3,063 / 1,033 | 32 | 1,024 | 1.3 → 1.2 ms |
| Split Wait | 3,072 / 1,024 | 32 | 1,024 | 1.5 → 0.8 ms |
| Split Follow | 384 / 192 | 32 | 183 | 1.8 → 1.2 ms |

In PDF Realtime the independent player generated one three-note chord 21.2 ms after its target window closed. In Split Realtime it generated three late chords, respectively 49.1, 35.1 and 22.8 ms past their deadlines. These account for every uncredited pitch in both runs. The score counts individual notes. The PDF marks a printed beat once even if it contains multiple errors.

The companion reader regression also plays the same printed beat wrong on the first pass and clean on the second. It pauses mid-chord after a wrong key, switches views, resumes and finishes. Only the two printed beats with mistakes appear in the paused and completed reviews. The delayed-MIDI check verifies that recovering both pitches removes a false red from review.

In an additional fixed-tempo PDF Follow run, the worker was up to 125 ms late and Follow Me shifted its clock four times by 533 ms in total. The player stopped with 189 of 192 groups opened and 376 correct notes. The benchmark reports this as unfinished and can use Pause to inspect the review when a gated mode is still waiting. Use `cued` in place of `fixed` to have the player respond to each opened group. These browser measurements do not cover a physical piano or tablet.

Four further Follow tests counted distinct beats directly when the grader reported a wrong key. Both fixed-tempo tests graded 384 correct notes and 192 wrong keys across 191 distinct wrong beats. Both cued tests graded the same notes across 192 distinct wrong beats. The PDF and Split reviews matched those counts exactly, with no green strips.

### Split-view practice checks

Run `node tests/divider-reflow-browser.cjs` for the long-score divider comparison. The default is a 69-measure study generated from the original wide-measure fixture. On November 30, isolated Chrome at 3440 × 1440 loaded bundled Moonlight Sonata (69 measures). A full Single line reflow took 306 ms. Its width-only divider release reached the next frame in 23 ms with zero renderer calls and the same SVG, target, anchor, iterator and grades. Auto-fit still required one re-engraving and reached the next frame in 370 ms. Profiling attributed most calculation time to OSMD's hidden-canvas skyline checks. Changing the supported collision backend and canvas read settings gave no consistent speedup.

On December 12, 2026, at 3440 × 1440, Moonlight Auto-fit showed the resized panes in 26–57 ms, compared with 922 ms before the change in the same environment. The full layout settled 484–986 ms after release. Three quick arrow adjustments triggered one engraving. A Wait for Me attack between the width change and redraw retained its credit, iterator position and updated note anchor. With `PT_DIVIDER_DEMO` set to `The Entertainer`, the 92-measure MXL reached the first frame in 31 ms and settled in 683 ms. The original *Clair de Lune* source was unavailable. The renderer can still block during engraving.

Run `node tests/split-practice-browser.cjs` against the local server with Playwright and Chrome. The [wide-measure piano study](../tests/fixtures/wide-measure.musicxml) and its [printed edition](../tests/fixtures/wide-measure.pdf) span two pages. The first bar has eight eighth notes and occupies 81% of the printed width. At 200% PDF zoom the test checks sideways following in Realtime and Wait, single credit per attack, the turn to page two and the loop back. It checks released slider values, reopening at 100% notation and 200% PDF zoom, divider keys, guide-only dragging, one notation redraw on release, and manual scrolling with Auto Scroll off.

For another edition, pass the score and PDF paths. An optional third path supplies a JSON array of printed boxes with one-based `number` and `page` and page-relative `x, y, w, h`. The test draws those boxes in the marking editor and reopens the saved map. This lets a small, verified passage serve as a test even when a whole-score scan needs correction.

On November 29, isolated Chrome opened the original 72-measure *Clair de Lune* MXL and its matching eight-page MuseScore Studio PDF. Measures 14 and 15 were marked using MuseScore’s printed measure positions. At 3440 × 1440 and 100% notation / 200% PDF zoom, all three views played through the page turn and looped back. Measures that fit stayed steady through their beats. At 390 px the test manually scrolled the split notation and PDF on both axes and checked their offsets through playback and Reset.

| View | Playback frame interval, 95th percentile | Longest playback frame interval |
| --- | ---: | ---: |
| Notation | 8.5 ms | 33.5 ms |
| PDF | 8.5 ms | 25.2 ms |
| Side by side | 8.5 ms | 33.5 ms |

These are browser animation-frame intervals for the same loop. Piano Trainer has no synced video player to supply decoded or dropped video-frame counts. A separate divider drag during playback triggered zero engravings while moving and one on release. On this machine OSMD took 695 ms to engrave the 72-measure score, with a noticeable 775 ms frame gap around release. Timing varies with the score and device. The shorter wide-measure study produced a 42 ms release gap in the initial run.

The companion, library PDF, Speed Trainer and split-practice Chrome regressions passed. The real-score resize, clef and notehead diagnostics completed 173, 716 and 175 checks respectively. The notehead comparison recorded two differences above one SVG unit between its diagnostic positions and production anchors. The split-view tests used injected key events. Physical piano, LED and iPad acceptance remain open.

### Overprinted TAB digits

December 14, 2026. Some digital guitar PDFs draw a second copy of a fret number at a slight horizontal offset. The old TAB check rejected the entire measure as two frets on the same string. In isolated Chrome we loaded the original *All of Me* PDF and supplied the four pitched starts in measure 1 to the TAB gap reader. The previous reader at `2fea6df` returned 0 of 4. The updated reader returned all four. This isolates the PDF match using known pitches. It does not test Guitar Pro conversion or add muted strokes as piano targets.

Compared the previous and updated guides in isolated Chrome. Replayed the digital score's practice starts, including repeats, and simulated misses. Each event retained the same pitches, timing, live marker, precise cursor and feedback position. Counts below cover precise cursor placement.

| Score and PDF | Before | After |
| --- | ---: | ---: |
| Chopin Nocturne, guitar TAB | 546/546 | 546/546 |
| Arirang, eight-page TAB | 1,695/1,695 | 1,695/1,695 |
| Arirang, six-page scan | 1,662/1,695 | 1,662/1,695 |
| Clair de Lune, piano | 773/773 | 773/773 |
| Clair de Lune, violin and piano, default selection | 730/730 | 730/730 |

All 45 checks in `node --test tests/pdf*.mjs` passed, including a decimal width difference, isolated and conflicting copies and a repeated fret. The Chrome tests for PDF entrances, TAB grading and score cursor editing also passed. Physical MIDI and owner review remain pending.

### Notation and TAB checks

December 14, 2026. In fresh Chrome sessions, load the guitar MXL and matching PDF, accept boxes and check **Precise note cursor** with no saved positions. Compare the beat line, precise cursor and simulated missed-note centers with the corresponding upper-staff noteheads on the correct page and bar. The Chopin Nocturne went from 0 to 546 of 546 precise positions. The eight-page Arirang went from 13 to 1,695 of 1,695 including repeats. **Place notes from score…** saved all 546 and 1,316 written starts without changing the mappings. The separate image-only Arirang PDF provided 1,662 positions across 1,695 starts. Its centers lack an independent reference.

The note times and distinct pitches stayed unchanged. Simulated Wait input advanced on one B3 for Chopin and one D2 plus A3 for Arirang. In Arirang measure 59, OSMD still associates F♯ with an earlier attack than the print. The matching onset sequence allows the PDF guide to follow the notes. The parser's timing remains unchanged. Both *Clair de Lune* editions retained their previous placements, including violin alone, piano alone and both together.

Run `node --test tests/pdf*.mjs`, then `node tests/pdf-entrances-browser.cjs` and `node tests/tab-grading-browser.cjs` with the local app running. Coverage includes conflicting fret text, short chords, alternate staff metadata, ordinary piano unisons, hand selection, cue-sized copies, Wait, Follow, Realtime and anchor refresh. Physical MIDI and LED checks remain separate.

### Three-staff beat and cursor checks

In isolated Chrome, accept the 72 boxes on the eight-page *Clair de Lune* duet and check **Precise note cursor**. Leave saved positions empty. Switch hand assignments between violin, piano and both. Compare each attack time and pitch with the MusicXML and the center of the corresponding PDF notehead, allowing half its width. Count chords once. The live strip, automatic cursor and simulated missed-note marks aligned for 278/278 violin, 730/730 piano and 773/773 combined attacks. Removing the printed instrument names gave identical coordinates. This checks one aligned edition.

The guides followed all 40, 15 and 8 respective tie-only starts without requiring a strike. With the other instrument assigned to Accompaniment, its 461 attacks during violin silence and 36 during piano silence produced no extra targets, strips or feedback. A separate Wait check used simulated input. **Place notes from score…** suggested all 773 positions, preserved a manual edit and filled a deliberately cleared gap. [MusicXML checks](../tests/pdf-xml-beats.cjs) run under `node tests/pdf-entrances-browser.cjs` and include mismatched durations, TAB, missing staves and conflicting pitches.

Against the previous version, automatic positions stayed unchanged for the six-page solo edition (773/773 starts) and a generated guitar example with notation and TAB (12/12). On real notation and TAB, the Chopin Nocturne guitar arrangement had 36 boxes and 546 timed starts with no precise cursor matches in either version. The eight-page Arirang arrangement had 145 boxes and 13 precise matches across 1,695 starts in both versions, counting repeat visits. These tests compare rendered positions and timing. Physical MIDI and tablet checks remain separate.

### Automatic measure boxes

In isolated Chrome profiles the eight-page violin and piano arrangement of *Clair de Lune* went from 63 boxes to 72 across 28 systems. The page totals were 14, 11, 8, 6, 8, 9, 11 and 5. All 44 internal dividers were within one pixel of a printed piano barline on a 1440 px raster. Removing non-music text from a disposable PDF copy left every box unchanged. Against the preceding commit, the six-page solo edition and four fixture PDFs (repeat, excerpts, piano entrances and wide measure) retained identical coordinates.

Run `node tests/pdf-corrections-browser.cjs` with the app server and Chrome to check offsetting detection errors on two rows. Verify both previews, navigation after comparison and that only acceptance changes the map. `tests/pdf-scan-hints.mjs` also covers protected pages, uncertain matches, missing widths, retained PDF coordinates and multiple corrections per row.

In isolated Chrome profiles at 1440 and 390 pixels, replaying the earlier *Clair de Lune* scan produced 19 proposed joins. All 72 resulting rectangles matched the current detector. Removing the divider before measure 32 from a test scan produced a split within 2.2 pixels of the printed line at a 1440-pixel page width. Checked navigation through all 19 changes, comparing drafts, manual editing, cancellation, acceptance and reopening. The current detector already finds all 72 boxes for this PDF, so it offers no corrections on a normal scan.

Run `node --test tests/pdf-scan-hints.mjs` for the first mismatch, printed labels, neighboring strokes, offsetting errors on different rows, missing widths and incompatible layouts. `tests/pdf-entrances-browser.cjs` joins two boxes in a widthless score, checks the row hint and cancels. In disposable Chrome profiles at 1440 and 390 pixels, replaying the old *Clair de Lune* detector from `c869a4a` located the first extra divider inside measure 20 on page 2, row 1. Joining that pair moved the marker to the next extra divider. With the current 72-box scan, joining 31 and 32 highlighted the missing barline before 32 on page 3. Splitting there removed the warning. Both checks covered **Show issue**, correction after resizing and cancellation.

Run `node --test tests/pdf-measure-detection.mjs` for aligned stems, separated and partially broken bars, cropped systems, independent rows, repeat dots, courtesy key changes, short closing measures and notation with TAB. In Chrome, `tests/pdf-entrances-browser.cjs` requires four boxes on each of four rows before the manual placement test. `tests/split-practice-browser.cjs` requires one box on the opening page and two on the next. Those two PDFs previously produced 19 and 4 boxes respectively.

On December 13, 2026, the six-page MuseScore *Clair de Lune* PDF produced 91 boxes before the change. Seventeen aligned note columns and two key changes after double bars accounted for the excess. The revised Chrome scan matched the MXL on all 29 rows, with **17, 13, 10, 10, 11, 11** measures per page. All 43 interior dividers fell within 2.5 pixels of the positions derived from the written widths at a 1440-pixel scan width. Accepted the draft at phone width, reopened both files and sought measures 18, 36, 42, 72 and 1. The comparison used local files. The app does not assume matching print layouts or force a count.

Cropping off the left brace on the first row of page 2 previously yielded separate boxes for the two staves. The revised scan found the three printed measures. On an image-only page of *Arirang Fantasy* with notation and TAB, all 23 box coordinates matched the previous detector.

### Correcting PDF repeats

Run `node --test tests/pdf-repeat-controls.mjs` for automatic shifts, later jumps, gaps, edits, overlaps and exact preservation of older saved orders. In isolated Chrome, [companion PDF](../tests/companion-pdf-browser.cjs) checked both entry points, the current measure default, temporary split view, selecting a PDF box without seeking, preview highlights on both sides, restored marking controls, the note positions shortcut, automatic continuation, a missing introduction, individual ending, repair, restoration, repeated seeking and phone layout. [Library checks](../tests/library-pdf-browser.cjs) covered duplicate pickup labels, save, reopening and backup. [Marker controls](../tests/pdf-marker-controls-browser.cjs) shifted playback onto a box with a different saved position, toggled the beat strip in Wait, restored the original order and compared saved boxes. Physical MIDI and tablets were outside these checks.

### Reader and library checks

The library PDF regression opens the compressed pickup-label study, scans both pages and checks labels **0**, **1**, **7a**, **7a** in the editor, numbered preview and repeat selector. It maps a visit to the second **7a**, reopens the library entry, compares the saved numeric boxes and visits, and seeks to the second pass of the pickup. It also checks the repeat selector at phone width.

The library PDF regression also runs `tests/pdf-excerpts.cjs` using the annotated, two-page [excerpt study](../tests/fixtures/grand-staff-excerpts.pdf). It draws a single-staff crop and then a complete grand staff, selects page two first, and draws the lower passage before the upper passage on page one. It checks undo, overlap, starting numbers, correction, overflow, collisions, cancellation and the saved boxes and repeat assignments after reopening. In Realtime it measures the three spacing choices, checks that Extra reveals the printed annotation, and verifies the short-viewport limit and the reader position during playback and Reset with Auto Scroll off.

`node tests/companion-pdf-browser.cjs` operates View beside Scores at widths from 320 to 1280 CSS pixels. It checks tab order, toolbar reachability, single-view layouts and the PDF zoom bar. The phone layouts use Chrome touch emulation. During Wait practice at 110% zoom, it switches to split view with a correct and a wrong key held, checks the rendered notation, keyboard and PDF feedback, then completes the chord. It checks the visit, accumulated grades, beat marks and repeat mapping across all three views and also switches away from an unsaved scan and back before accepting the boxes.

After the scan, the browser regression checks the numbered draft on both pages, scrolls to the second page before saving, and verifies the numbering on both pages after a first-page correction. One acceptance returns to the full-height reader. A separate Chrome check with the Arirang Fantasy MIDI and eight-page TAB PDF started the scan from page eight, previewed 145 boxes and accepted them in one action in an isolated profile.

The library PDF browser regression exercises **Reset all PDF markings** on a MIDI/PDF pair opened from disk, checks that cancellation preserves the draft, reloads the empty map in reading mode, then chooses **Mark measures** to rescan. With two saved arrangements sharing one PDF, it resets one from notation view and verifies the other arrangement’s saved and cached markings and the shared PDF survive.

The menu regression checks that the PDF viewport fills the score pane at 1160 and 390 CSS pixels, opens page two from Scores → PDF, marks the page in view and returns to reading. It also exercises repeat-visit selection through the menu and full-height reading after whole-score acceptance.

The Arirang Fantasy MIDI/PDF check used a fresh mapping in isolated Chrome. Clicking 2 then 1, reducing the paused loop start to 1, playing a 1–1 loop and resetting from the last PDF page all returned to the first measure. The owner identified an unassigned first printed measure in the saved mapping. The fixture regression removes that assignment, clicks the first box, confirms the proposed single-visit repair and resets from page two. The owner's browser data and physical MIDI devices were outside the test.

Run `node tests/library-pdf-browser.cjs` with the same local server and Chrome setup as the companion reader test below. It saves a two-page PDF with a MIDI arrangement, removes, redraws and adjusts page-two boxes, reopens the library entry, and verifies the corrected box during Realtime playback. A second MIDI arrangement uses independent mappings for the same PDF. The test downloads a backup, compares the PDF bytes to the fixture, then imports it in an empty browser context. It also covers replacing an edition, shared-file deletion, a folder export, a version-1 database upgrade, and merging into scores with missing or existing attachments.

The browser regression covers both first-attachment choices. It scans a new MIDI/PDF pair on request, pairs the same PDF with a different MusicXML score, draws a box from scratch, and reloads the partial map in reading view.

Run `node tests/companion-pdf-browser.cjs` against the local app server with Playwright available to Node and Chrome installed. Use `PT_TEST_ORIGIN` for a different loopback origin. The check creates a disposable browser context, blocks external requests and uses injected virtual-key input. The app itself needs no Playwright installation.

The November 24 Chrome run used MuseScore Studio 4.7.6 exports of the original two-page fixture. Four printed boxes cover both staves across six written-out MIDI measures. The run checks the resting left hand, divider adjustment, repeated range, individual ending override, unmapped visit, loop shading, both seek directions between passes, wrong/partial/correct Wait input, loop restart, Realtime at 150%, Follow Me, automatic page turn, saved edits after reload, and a second-pass seek in the repeat-bearing MusicXML. The desktop and phone layouts were inspected at 1160 × 800 and 390 × 844. Physical MIDI/LED response, listening, iPad and third-party PDFs remain owner checks. [Fixture and workflow](COMPANION_PDF.md)

Additional Chrome smoke checks opened a MuseScore MXL export and the pinned Guitar Trainer `first-notes.gp` demo with their corresponding PDFs and sought to digital measure 2. The MXL yielded four printed boxes for four measures. The Guitar Pro example yielded four suggestions for three digital measures, illustrating the need to review numbering and geometry.

The whole-score regression starts in the editor on page two and verifies the scan reports pages one and two in that order. It removes a proposal on page one, checks the first number on page two, saves and reloads the score and PDF. It also exercises whole-score acceptance, hand-mark preservation, cross-page collisions, exceeding the written measure count, cancellation, and both native repeat passes after reopening. The Scores menu was checked at 320, 390, 768 and 1280 CSS pixels in Chrome, including keyboard dismissal, the import file chooser and a library backup download.

### Real GPX pickup check (November 29, 2026)

At `97adfe8`, an isolated desktop Chrome profile opened Leo Brouwer’s [Estudio Sencillo No. 16 GPX](https://github.com/otnemrasordep/gp-classical-guitar/blob/1a54990e905b68bdf0676bd75a1b7c013e3d5490/brouwer/gpx/brouwer_estudio16.gpx) through the normal score file picker. The original GPX SHA-256 is `eb677269d18024b6c288ac42f31ee5f849e34ec6c4bcb7f617502bd856cbd066`. Independently reading it with alphaTab confirmed 22 written bars, an opening anacrusis of 240 ticks and a full 4/4 bar of 3,840 ticks.

- **Pickup labeling failed.** Piano Trainer’s bundled webmscore conversion produced MusicXML measure numbers **1** and **2**, with no implicit pickup attribute. OSMD reported four quarter notes of duration for each bar. The PDF marker showed **1**, **2** on import and after reopening. The expected labels were **0**, **1**.
- **Library mapping passed.** A two-page PDF was exported from the same GPX with MuseScore Studio 4.7.6. After marking its first two bars, clicking the full bar and then the pickup selected digital positions 2 and 1. Saving to Library, reloading the app, and reopening the entry preserved the PDF hash, both box rectangles and the complete visit mapping. Clicking both boxes again produced the same cursor positions and highlights.

After the import correction, Chrome opened the same GPX from disk, displayed **0**, **1** in the PDF marker and kept its 4/4 meter. OSMD measured the two bars at **0.25** and **4** quarter notes. The test drew both boxes, sought in both directions, saved, reloaded the app, and reopened the library entry. Both rectangles, their one-based IDs and the visit mappings matched.

At the source tempo of 60 BPM, Realtime scheduled the first full downbeat **0.250 seconds** after the pickup, measured at the two score-note attacks after count-in. Twelve subsequent instrumented Chrome runs measured **0.240–0.259 seconds** between the actual sampler attack timestamps. Some earlier runs measured only **0.008–0.011 seconds** between those attacks despite the correct transport interval. Four control runs that opened the corrected MusicXML directly measured 0.251–0.261 seconds. The original runs did not capture the cause of the stall. Physical speaker and MIDI timing were outside this check.

Six regular Chrome runs with audio enabled measured 248–261 ms before the handoff correction. Adding a one-time 225 ms delay to cursor display after count-in shortened the sampler interval to 29 ms. Realtime now starts its score clock at the first event after startup display work. The same delayed run then measured 269 ms. The loop-gate regression checks the exact 250 ms target with a simulated startup delay.

Run `node tests/gpx-pickup-browser.cjs` against the local server for generated GP6 cases covering an ordinary first bar, rests, chords, grace notes, tuplets, independent voices, a resting part, preserved repeats and unrecognized data. To repeat the full real-file check, append the paths to the pinned GPX above and its MuseScore 4.7.6 PDF export. The script verifies the GPX hash and uses a disposable Chrome profile.

### Visible instruments

Run `node tests/instrument-visibility-browser.cjs` with the local server running and Playwright and Chrome available. The test adds a violin and a pedal across systems to the grand-staff fixture. It checks all three Visible tracks modes, the expandable Custom list, staff and voice assignments, Follow Me hand changes, a partially played chord in Wait, desktop and 390 px layouts, and reopening both current and legacy selections. `node tests/settings-backup.cjs` checks valid and malformed mode and selection data.

In isolated Chrome, the violin and piano arrangement of *Clair de Lune* retained all 72 measures in the supplied MXL and MIDI. Violin alone used one staff, piano alone used two, and both used three in source order. Checks covered all 808 MXL and 847 MIDI cursor steps, measure highlighting and navigation in all three layouts, and a Wait loop at measure 27 using simulated input. The selector also worked on generated Guitar Pro 3, 4 and 5 duets. Physical MIDI and tablet checks remain pending.

### Notation layout checks

The [notation layout test](../tests/notation-layout-browser.cjs) checks Auto-fit at 100% across the former 760 px breakpoint. In Chrome touch emulation, extra padding on the full-width canvas caused 24 px of horizontal overflow at 320, 390, 744 and 760 px. Removing the duplicate mobile rule brought that to zero for *Wide measure study* at all four widths. At 744 px the solo *Clair de lune* also fits. At 390 px its [wide measures](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions) still require horizontal scrolling.

At 150% zoom on `9a2ffb4`, the first eight notes of *Wide measure study* overlapped by up to 15.18 px at 320 px and 13.31 px in a 25% notation pane beside a PDF at 1280 px. With the [Auto-fit width guard](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions), the smallest gap was about 14 px in both cases. Check [opening bar spacing and cursor movement](../tests/notation-layout-browser.cjs) and [divider reflow](../tests/divider-reflow-browser.cjs). In isolated Chrome, simulated practice at 120 BPM followed the notes and returned to the next row in all three modes. With Auto Scroll off, manual positioning held. In Wait for Me, resizing and zooming on the last C5 kept the cursor on the note until it was played.

The [notation layout test](../tests/notation-layout-browser.cjs) checks that the [Wide measure study](../tests/fixtures/wide-measure.musicxml) title stays centered inside the page at 320 px, including 150% notation zoom, and returns to its original size at 1440 px. At 320 px and 100% zoom, Chrome previously clipped about 20 px at each edge. The fitted title leaves about 7 px on each side. Across 12 local width and zoom comparisons with `57dd791`, all 13 notehead bounds, their grading and feedback anchors and four beam paths and transforms matched.

[Auto Beam](RENDERING_AND_TRANSPOSE.md#auto-beam) uses the bundled OSMD option. Run `node tests/notation-layout-browser.cjs` for saved opt-out, partial written beams, toggling within a held chord and responsive controls. Check the cursor and grading as well as the drawn flags. Run `node tests/settings-backup.cjs` and `node tests/resize-geometry.cjs` for import and reflow. The [beam study](../tests/osmd-beams-browser.cjs), [cross-staff check](../tests/osmd-cross-staff-browser.cjs) and [Musette](../tests/musette-credits-browser.cjs) cover pre-existing groups, assignments and original MXL rendering. At a renderer upgrade, retest whether switching off still leaves stale beams or widths before removing the graphic refresh.

Run `node tests/wait-row-scroll-browser.cjs` against the local server with Chrome and Playwright. The test unrolls the four-bar grand-staff fixture into a multi-row score. A simulated Web MIDI port sends the printed pitches through the app's registered message handler. Before each row change the test positions the pane, plays the preceding bar, then leaves the new bar unplayed for 1.4 seconds. It checks the cursor and the outer VexFlow staff lines against the visible notation pane. Split runs map the repeated passage to its original two-page PDF and measure both panes independently.

At 1366 × 768 and 3440 × 1440 with 100% zoom, the original Auto-fit view recovered clipped and fully offscreen rows, but moved an already visible row by 386–991 pixels. At 1280 × 600 and 150% zoom, the bottom 7.5 pixels of the bass staff stayed clipped in both notation-only and side-by-side views. In the split case the PDF moved 1,214 pixels while the notation stayed still. Book mode also shifted an already visible row by 404 pixels at laptop size. The [Wait row visibility fix](RENDERING_AND_TRANSPOSE.md#notation-layout) covers these cases.

After the fix, all 28 row transitions passed in desktop Chrome. At 150% the clipped row moved 195 pixels, bringing both staves inside the 408-pixel pane. Across all seven configurations, fully visible rows and manually positioned panes with Auto Scroll off moved zero pixels. Wait held each new measure until more input arrived. These checks use simulated MIDI. Piano Trainer has no companion video layout.

For the timed modes, run `node tests/wait-row-scroll-browser.cjs follow` and `node tests/wait-row-scroll-browser.cjs realtime`. Each case seeks to the bar before a row change, starts playback and plays the preceding bar through the MIDI handler. Follow Me receives the right-hand note and holds the incoming bar until more input. Realtime receives both parts as printed and continues on its clock. The test measures both staves on row entry and again during the bar. Each mode also checks Book mode on the laptop with and without the PDF.

Before the timed-mode fix, both modes left 7.5 pixels of bass staff outside the 408-pixel pane at 150% zoom. The mapped PDF moved 1,214 pixels independently. A visible Auto-fit row moved 386 pixels on the laptop and up to 991 pixels on the ultrawide. A visible Book mode row moved 404 pixels. Fully offscreen rows returned to view, and disabling Auto Scroll preserved manual placement.

After extending the staff visibility check to all modes, all 32 Follow Me, 32 Realtime and 32 Wait for Me cases passed in Chrome. Both staves were visible on entry and during the bar. Visible rows and manually positioned panes moved zero pixels. At 150% zoom the digital pane moved 195 pixels to reveal the clipped staff, with the same 1,214-pixel independent PDF scroll in split view.

The notation layout regression saves 125% before opening any score, reloads the app and measures the rendered SVG scale. It then selects 75% and verifies the next score opens at that scale.

The authored-row test keeps a dense opening measure and its neighbor together at 1440 and 390 pixels. It compares all three engraved measure widths, checks that centered rows fit inside the SVG, and follows the overflow measure and the return to the next line.

At 125% zoom in a 900-pixel-wide Chrome window, all line starts matched the bundled scores: 11 systems in Prelude I, 28 in Moonlight Sonata and 22 in The Entertainer. Every final barline fit inside the SVG. The repeat fixture also checked barline turns during Realtime, Wait for Me and Follow Me.

Run `node tests/notation-layout-browser.cjs` with the app served locally, Chrome installed and Playwright available to Node. The test uses a disposable browser profile and accepts `PT_TEST_ORIGIN` for a different loopback origin. At 1440 × 900 the three-measure piano fixture fit on one line in Auto-fit and on three lines with the authored page and system breaks. The test checks both switch directions, reopening with the saved setting, and a score without break markings at desktop and 390 × 844 phone widths. In Wait for Me it switches layouts after the first pitch of a two-note chord, checks the held note's refreshed feedback anchor, completes the chord and checks progression and grading.

The same test measures the gap between rendered eighth notes for all three spacing presets at a fixed zoom and checks that the layout and spacing survive a reload. In Single line, eight events of an oversized bar keep the same horizontal position in Realtime, Wait for Me and Follow Me. The next clipped bar scrolls into view, the following visible bar holds still and a backward repeat returns to the opening bar. It also checks manual panning with Auto Scroll off, turning it back on and a one-bar transport loop after a manual pan.

At 125% zoom, separate Chrome checks opened the bundled Prelude I MXL as a single system and displayed the last bar of a generated 96-measure, 41,725-pixel-wide score. The default-layout engraving diagnostic passed 173 checks. Physical MIDI input and iPad touch scrolling remain untested for these controls.

## Transpose spelling checks

Run `node tests/transpose-octaves.cjs` and, with the local server, Playwright and Chrome, `node tests/transpose-spelling-browser.cjs` and `node tests/transpose-reset-browser.cjs`. The spelling check compares the [demo scores](../assets/Starter_Scores.json) and [Accidentals and dots](diagnostics/fixtures/accidentals-and-dots.musicxml) with specific expected letters, printed signs and pitches. It also checks the raised seventh in G♯ minor with signature updates on and off.

On December 17 the browser check reproduced E♮5 instead of E♭5 in Bach Musette measure 13 on `d141383`. After the [spelling fix](RENDERING_AND_TRANSPOSE.md#transposition-data-flow), Wait for Me and Follow Me accepted MIDI 75 and rejected 76 for that last right-hand note, both at +1 and with E♭ major selected. Muted Realtime scheduled 75 at +1. In F major the second right-hand note of measure 17 printed and graded as F♯5. A saved +1 copy retained the corrected pitches after reopening. With swapped hand assignments, two passes of a measure 13 loop each earned eight correct and zero wrong using simulated MIDI.

The wider one-time Chrome 159 check applied all 14 other signatures and 24 nonzero slider values to each of the five demos, resetting after each score. Across 13,642 notes, mismatched spellings fell from 539 to zero, conflicting accidental elements from 204 to zero and pitch differences after OSMD import from 51 to zero. The final check also compared VexFlow letters and signs with the requested pitch. A separate engine sweep of eight-note major, natural minor and harmonic minor scales across 15 source signatures, 15 key choices and 25 semitone values found no spelling or pitch differences in 1,800 cases.

In one local comparison at +1, alternating the previous and updated engines in Chrome, median Musette Apply time including reload was 89.8 and 89.2 ms respectively (20 runs each). Transforming only the XML for 20 copies of the measures, 4,860 notes, took 121.8 and 108.2 ms (20 runs each). These timings describe this computer. Physical MIDI and audible output still need device verification.

## Manual regression checklist

Run checks relevant to the changed area. Timing/input/rendering changes need the corresponding protected-system checks, not just syntax validation. Record score, measure, browser, input device, mode, tempo, expected result, and actual result. Separate passed checks from those awaiting hardware or sample scores. Use backups before tests that intentionally change library/settings; never clear storage as a shortcut.

For two-hand Follow Me, run [the accompaniment test](../tests/follow-accompaniment-browser.cjs) and [the Practice menu test](../tests/practice-ui-browser.cjs) in local Chrome. The accompaniment test uses a CC0 piano study with a separate violin part. With simulated MIDI near 100 BPM, it holds a partial chord for three seconds, completes it, and taps the next correct note early. Check that accompaniment waits for the whole chord, the early tap earns one credit with zero wrong notes, and opening a solo score restores the one-hand default with adaptation off. The menu test checks the desktop and 320 px layouts. Listening and physical MIDI checks are separate.

The same accompaniment test switches to Wait for Me with both backing routes enabled and grades the opening chord through the intervening violin notes. It checks for zero score attacks in App Audio and MIDI Out while the stored routes stay enabled. It switches back to Follow Me and verifies both outputs resume, with labels and playback checked for one- and two-hand practice.

Run [the tempo recovery test](../tests/follow-tempo-recovery-browser.cjs) with a separate simulated MIDI player clock. The selected tempo is 100 BPM. The player keeps 80 BPM, hesitates for three seconds, then resumes at 100 BPM. At `8aa376e`, the enabled estimate stayed near 85 BPM and five inputs were marked wrong. The regression requires 54 correct notes and zero wrong notes with the option off and on, no tempo change during the hesitation, and recovery to within 4 BPM of the resumed pace when enabled. [Estimator checks](../tests/follow-dynamic-tempo.cjs) cover isolated early intervals and pauses. Physical piano and listening checks remain separate.

| Area | Cases and expected behavior |
| --- | --- |
| Load/import | XML, MusicXML, original MXL, and an affected converted format load; MXL engraving preserves slurs/grace notes/grouping. Conversion failures give useful feedback. |
| Feedback geometry | Resize and zoom without beam drift or displaced overlays. Test simultaneous and side-shifted chord notes, clef changes, accidentals, dots, fingering, annotations, and lead-ins. Feedback anchors remain attached to rendered noteheads. |
| Hidden notes/ties | Hidden/non-rendered notes do not block practice. Tie continuations do not require fresh attacks; tied playback duration and visual sustain remain correct. |
| Realtime | Continuous tempo progression; correct, wrong, and missed notes grade correctly. Test early held notes, score tempo changes, tempo scaling, and metronome alignment. |
| Wait for Me | Required chord notes must all be satisfied before progression. Wrong input cannot release the wait. Rests/inactive-hand gaps do not deadlock. Saved routing preferences survive mode changes. |
| Follow Me | Default Right with opposite-hand playback. Switch directly between Left, Right and Both, and verify accompaniment status and routing. Test on-time, late and early input, repeated notes, rests and cross-hand gaps. With adaptive tempo off and on, verify an early tap after a hesitation advances once without a wrong-note mark. |
| Navigation/timing | Backward repeats and first/second endings have no added stall or playback burst. Test pickup measures, long final notes, ties, click-to-start, loops, count-in, and metronome handoff. |
| Hand assignment | Staff and voice modes, cross-staff voices, multiple parts with reused voice IDs, accompaniment/ignore, missing-voice fallback, persistence on reopening, settings backup/restore and [library transfers](#hand-assignment-backup-checks). Assignment changes stop queued playback and refresh colors/expected notes. |
| Audio/MIDI | Device/channel selection, reconnect, velocity-zero note-off, virtual input, routing controls, pause/reset cleanup without stuck notes, and audio recovery after minimizing/focus changes. |
| Transpose | Key/semitone changes and reset; notation, playback pitch, expected notes, hand assignments, library identity, and loop behavior remain coherent. |
| Library/settings | Starter import, add/open/rename/move, folders, bulk import, both backup types, and restore preserve data. Test intentional deletions only with disposable data. |
| LEDs | Simulator and hardware colors match expected/correct/wrong/future states. Test calibration, brightness, test-stop cleanup, HTTP JSON, DDP helper availability/fallback, and clear on pause/reset. |

Run the [score navigation test](../tests/score-navigation-browser.cjs) to compare the normal route with Loop enabled across repeat barlines, alternate endings, D.S. al Coda and D.C. al Fine. Check that the selected bars play in written order and return to the beginning of the loop.

Additional regression cases identified during the deep dive:

- Leave the final practiced note/chord of an enabled loop unplayed in Wait and Follow; verify it does not restart until satisfied. Compare Realtime's intended timed behavior. FIX-003 addresses the former boundary-gate defect; retain this regression case.
- Pause during count-in, immediately Play again, then test reset/load/mode change before old callbacks fire. Observe cursor, clicks, notes, and count-in starts, not only the button label.
- Transpose B-sharp/C-flat around octave boundaries and test a tie extending over at least three score events.
- Reopen with different hand toggles and test both backup types, preserving the distinction between in-memory choices, routing flags, and assignment keys.
- Test a 61-key or other smaller instrument's actual endpoints, not only the selected key count.

### Evidence record template

```text
Revision and change:
Browser/profile/origin/viewport:
Score/edition and exact measure/event:
Mode, hand/voice roles, tempo, loop/count-in:
MIDI device/channel and audio/LED routing (or explicitly unavailable):
Steps and expected behavior:
Observed result and diagnostic evidence:
Checks completed:
Checks pending and why:
```

Historical score examples in `DEV_NOTES.md` include Mozart Fantasy in D minor K.397 around measures 53–56 (ghost notes) and 69 (lead-in anchoring), plus Chopin Nocturne Op. 9 No. 2 measures 8, 14, and 16 (anchoring). These are references, not checked-in regression fixtures; numbering can differ between editions. Future bug fixes should record the exact score/edition and a reproducible case, adding redistributable minimal fixtures where appropriate.

## Version and release policy

- GitHub opens on `main`. **Code → Download ZIP** downloads the selected branch, so a visitor on the repository home page gets the current approved build. For a specific numbered version, download its tagged ZIP from [GitHub Releases](https://github.com/ztbishop/piano-trainer-studio/releases).
- Keep regression tests, diagnostic fixtures and development findings in the repository. The [archive rules](../.gitattributes) omit them from GitHub's generated ZIPs. Before tagging, run `git archive --format=zip -o piano-trainer-check.zip HEAD` from the candidate checkout and extract it to a temporary directory. Check the archive exclusions, both launcher folders, the five demos, Quick start and the LED and companion guides, bundled licenses and corresponding source information. Start the local server from the extracted ZIP and open a demo and the guides. After publishing, repeat the ZIP check using the tagged GitHub download.
- Use `dev` for routine development under the [standing instructions](../AGENTS.md#git-and-completion-handoff). A fresh clone starts on `main`. Run `git switch dev` in the clean clone and verify `git status -sb` shows `dev...origin/dev`. Push validated work to `origin/dev`.
- GitHub Pages serves the root of `main` at [pianotrainerstudio.com](https://pianotrainerstudio.com/). The [main ruleset](https://github.com/ztbishop/piano-trainer-studio/rules/29744361) restricts updates to the owner account through pull requests and protects the branch from deletion. Codex uses the owner's account, so always obtain explicit approval for the proposed promotion before merging.
- Fetch the remote branches and review `git log --oneline origin/main..origin/dev` and `git diff --stat origin/main...origin/dev` before promotion. Set the pull request base to `main` and head to `dev`. Verify the approved head before merging. Keep `dev` for subsequent work. Confirm the Pages build commit and the live site after the merge. A GitHub release and the Latest selection are separate actions.
- Documentation-only changes do not change application versions.
- For an explicitly requested version/release update, keep `version.json` and `index.html`'s `FALLBACK_ASSET_VERSION` consistent. Set `downloadUrl` to the matching tagged ZIP. Verify the tag, release notes, GitHub Latest and Pages build separately. Publish only to the destinations the owner requested.
- `trainer-state.js` derives `APP_VERSION` from bootstrap/manifest data; it has no separate hardcoded release number to bump.
- Scripts and styles share the manifest version (or fallback) and the `ASSET_REVISION` in `index.html`. Update the revision when deploying changed assets. On public hosts, Settings → About shows **Web edition** and exposes this revision under **Build details**. Loopback, private network addresses and local hostnames show the bundled version. The release link uses GitHub’s `/releases/latest` redirect without querying GitHub at startup. Keep release numbers out of player instructions. Backups still use the manifest version. Legacy URL `appv` and stored overrides are ignored and not deleted.
- Historical version instructions in `DEV_NOTES.md` are superseded by this section.

## Black-key LED color checks

The November 24 palette editor extends the isolated browser diagnostic to 226 checks. It exercises picker, hex and RGB changes, invalid RGB recovery, custom scaled frames, optional black-key inheritance, palette reset and a custom settings round trip. The checks passed with the existing LED, settings-backup, storage-unavailable, keyboard-range and numeric-controls Node suites. The expanded editor was inspected at 1100 and 390 pixels, including typed hex entry on the phone layout. Physical strip color and brightness acceptance remains pending.

Run `node tests/led-colors.cjs` with settings-backup, storage-unavailable, keyboard-range and numeric-controls. The isolated LED suite executes the actual palette/frame/preference functions across all 88 pitches, output modes and on/off states, preserving non-guidance colors, brightness multiplication, desired-state identity and backup/legacy/reset behavior. No native browser storage or hardware is used.

Open `docs/diagnostics/led-colors.html` on the existing server, load the isolated app and run color checks. It installs memory-only preferences, blocks IndexedDB/MIDI and external fetches, omits analytics and suppresses WLED queue output. The Musette supplies actual OSMD targets; stationary Realtime/Wait/Follow comparisons check identical targets, cursor, score, virtual-key styles and engraving paths while palette behavior changes. Backup restore, old-backup defaults and in-session Reset All Settings are exercised. Use Desktop/Phone width and the real Settings checkbox to inspect layout and interaction; Inspect preference displays only the isolated setting.

On November 15, 2026, 6,369 Node LED checks and 212 browser assertions passed, alongside settings-backup (46 cases), storage-unavailable, keyboard-range, numeric-controls, playback-lifecycle and loop-gate. The actual checkbox, saved value and wrapping were inspected at iframe widths 1100 and 390; Space activation and WLED→MIDI→WLED preference retention also passed. Changed JavaScript and inline scripts parsed, and diff whitespace checks passed. These are captured colors and stationary mode comparisons, not continuous practice/input/timing, physical MIDI or HTTP/DDP/LED acceptance. Native library/settings were untouched. Physical-strip hue/visibility, especially very dim future colors, remain [pending](TODO.md#acceptance-of-implemented-changes).

## Basic expression checks

December 15, 2026. New profiles and Reset All Settings enable expression. Existing profiles without the setting, explicit opt-outs and imports of older backups retain their previous behavior. Isolated Chrome passed 429 basic, 813 hairpin, 897 demo and 20 offline audio checks. The hairpin diagnostic uses `setLooperRange` to commit its five-measure loop because editing the fields alone creates a draft. Simulated desktop-mode iPadOS and Android tablet profiles both omitted Studio and Concert and preserved the imported desktop choice.

The separate Concert listening comparison used the shipped 16-layer sampler with +24 and +18 accent boosts. Identical timings and a shared gain allow direct comparison. From velocity 100, the accented attacks use 124 and 118 (takes 16 and 15). From 56, they use 80 and 74 (both take 10). The owner chose to keep +24. [Device checks](RELEASE_CHECKLIST.md#salamander-playback) still cover the balance on real outputs.

Run `node tests/score-expression.cjs` and `node tests/expressive-playback.cjs`, plus playback-lifecycle, loop-gate, multi-segment-ties, settings-backup, midi-output-init, resize-geometry, unison-feedback and clef-feedback. They cover shared dynamics across staves and voices, simultaneous staff differences, backward queries, separate sheets and parts, unsupported markings, ties, new-profile defaults, saved opt-outs and backup/reset compatibility, deferred output, MIDI note-off cancellation, attack-time release restoration and checkbox pause behavior. Resolver tests use bundled OSMD classes with synthetic expression metadata. Integration tests use isolated adapters and memory stores.

Open `docs/diagnostics/basic-expression.html` on the existing server, choose **Load isolated app**, then **Run expression checks**. Preferences are replaced with memory stores before app startup, IndexedDB/MIDI are blocked, and analytics are omitted. Original CC0 fixtures are `docs/diagnostics/fixtures/basic-expression.musicxml` and `expressive-unison.musicxml` (under `docs` so the optional server can serve them without broadening its root allowlist). **Inspect fixture metadata** exposes parsed values; **Open audio controls**, **Desktop width** and **Phone width** support manual layout checks.

On November 15, 2026, all 427 browser assertions passed using both fixtures, original bundled Prelude I MXL, Moonlight Sonata XML and Fur Elise XML. Checks include actual parsed dynamics/articulations and backward repeat traversal, off/on playback events in Realtime/Wait/Follow at 75% tempo, unchanged cursor destinations/expected anchors/visual durations/rhythmic waits, tie continuation, normal Follow accompaniment deferral, final-loop satisfaction gate, virtual-key correct/wrong grading, local/MIDI routing parameters, default-off checkbox/backup behavior, in-session Reset All Settings, mixed/all-staccato unison output arbitration with unchanged source anchors, sheet reloads, unchanged engraving paths and original MXL source preservation. The loop comparison suppresses future callbacks/output and forces both practice/playback hands in Wait to exercise the common engine branch; it does not change the product's Wait controls or establish continuous mode timing. The separate Follow case uses normal one-hand practice.

Open `docs/diagnostics/expression-audio.html` and choose **Run offline audio checks**. Twenty checks passed using actual bundled Tone.js and the real Salamander A4 OGG sample, with no speakers, MIDI or native storage access. Offline waveforms establish a 2.000000× attack RMS ratio for velocity 112 versus 56, the current 80/56 ordinary-accent ratio (1.428571×, approximately 3.10 dB), proportional modest dynamic steps at 56/64/72, unchanged pre-release waveform, silence after the 80 ms staccato tail, preserved one-second ordinary tails for both simultaneous attack orders, default restoration, and eventual silence. This validates the vendor envelope/gain behavior, not acoustic quality or hardware latency.

The Audio/Routing option was visually inspected with the app frame at 1100 and 390 pixels wide. Actual checkbox interaction, Realtime Play/end and checkbox cancellation during startup were exercised through the UI; the latter returned Pause to Play. Native browser library/settings remained untouched.

On November 15, 2026, the owner reported that staccato, `pp`, and the return to forte were audibly noticeable in the supplied `chopin-nocturne-op-9-no-2-e-flat-major.mxl`. This records subjective acceptance of those effects on that score; the practice mode and output device were not specified. Ordinary-accent listening, broader release/velocity balance, physical MIDI/VST/LED response, measured metronome/latency behavior, other complex-score cases and ambiguous author-intended dynamic scope remain unverified. See [expression semantics](MIDI_AUDIO_LED.md#optional-expressive-score-playback) and [TODO](TODO.md).

### Written pedal checks

Run `node tests/source-hairpins.cjs`, `node tests/expressive-playback.cjs` and `node tests/loop-gate.cjs`. Check [pedal behavior](MIDI_AUDIO_LED.md#written-sustain-pedal) with both staff preferences, separate instruments, missing stops, changes, timed sound controls, mid-rest releases, repeated pitches, output switching, backward repeats, skipped endings and loop count-in.

In isolated Chrome, the original `mozart-fantasy-in-d-minor-k397.mxl` had 16 complete pedal spans. Full traversal at 100% speed used a simulated clock, simulated MIDI input and captured sampler and MIDI output. Each run visited 1,099 positions. Realtime sustained 232 attacks across both hands. Follow Me sustained 109 left-hand or 123 right-hand attacks, including runs with delayed input. All three runs used every span. Realtime with expression off had no holds. Wait for Me played no score notes. No held voices remained at completion.

With normal browser timers, the Standard sampler and simulated MIDI output, loop measure 1 inside the two-measure hold, start Follow Me at measure 7 and compare Realtime at measure 13. Verify the two separate holds in each of measures 7 and 13, including the eighth-note gap in 13. The loop restarted cleanly and pause and reset cleared tracked output. Wait advanced on simulated input with no score output. Physical MIDI and listening remain separate checks.

### Clementi dynamics

December 21, 2026. In the [issue #26](https://github.com/ztbishop/piano-trainer-studio/issues/26) MXL, the first movement places *p* on staff 1 in measure 6 and *f* on staff 2 in measure 11. The old lookup held the lower staff at velocity 104 through measure 92 and missed the upper staff’s later changes. The [instrument-wide rule](MIDI_AUDIO_LED.md#optional-expressive-score-playback) also lets the crescendo in measure 10 reach the other staff’s forte.

Isolated Chrome loaded the original MXL and checked 252 playback events on second visits to the two repeated sections at 100% speed, alternating the accompaniment hand in Realtime, Wait for Me and Follow Me. With expression enabled, both hands reached 80 midway through measure 10, 104 in measure 11 and 116 in measure 13. The late piano in measure 23 reached the right hand there and the next left-hand attack in measure 24 at 56. Both hands returned to 56 within measure 35 and changed from 104 to 56 within measure 50. Expression off stayed at 100. The check captured App Audio and MIDI Out requests, simulated satisfaction of required notes and suppressed future callbacks. Listening and physical devices remain pending. The supplied MXL is external to the repository.

Use these cases to check [expressive playback](MIDI_AUDIO_LED.md#optional-expressive-score-playback) on a two-staff piano part with **Respect staff-specific dynamics** off. Compare new attacks without accents. The numbers are MIDI velocities.

| Written dynamics | Right hand | Left hand |
| --- | --- | --- |
| One *p* between the staves | *p* (56) | *p* (56) |
| One *f* attached to either staff | *f* (104) | *f* (104) |
| Right-hand *f* and left-hand *p* at the same position | *f* (104) | *p* (56) |
| Right-hand *f*, then a later *p* intended for the left hand alone | 104 → 56 | 104 → 56 |

**Known limitation.** The last case can sound too soft in the right hand. The Clementi export records which staff carries a marking but omits MuseScore’s playback scope. Treating staff attachment alone as proof of independent dynamics would bring back issue #26.

With **Respect staff-specific dynamics** on, a *p* explicitly below the lower staff in the last example changes only that staff. The source reader matches the staff, symbol and timestamp to the parsed direction. Do not infer scope from OSMD’s default placement when the XML omits it. Cache independent timelines for affected instruments so a seek or repeat retains the other staff’s level. The [source tests](../tests/source-hairpins.cjs) also check independent hairpin targets and scope recovery after a toggle.

In isolated Chrome, all 4,493 pitched note visits in the original Clementi MXL matched the previous resolver with the option off. Enabling it changed only 24 upper-staff velocities in second-movement measures 27–29 (app 119–121). The upper staff kept *p* (56) over the lower *pp* (40) until the shared *f* (104) in measure 29. All note lengths stayed the same. At 100% speed, 756 captured playback cases covered both settings, both accompaniment hands, all three modes and repeat visits. Required input was simulated and future callbacks suppressed. Listening and physical MIDI remain separate.

Run `node tests/score-expression.cjs` and `node tests/hairpin-expression.cjs` for the alternating staff and ramp cases. The [basic](diagnostics/basic-expression.html) and [hairpin](diagnostics/hairpin-expression.html) browser checks also cover simultaneous differences followed by shared changes.

### Forzando and sforzando checks

[Playback rules](MIDI_AUDIO_LED.md#optional-expressive-score-playback) · [Resolver](../js/score-expression.js) · [Browser fixture](diagnostics/fixtures/basic-expression.musicxml)

The bundled OSMD exposes *fz*, *sfz*, *sf* and *sffz* as instantaneous dynamics 23, 21, 14 and 22. Apply the boost only at the matching source timestamp. Keep these marks out of the fixed levels used to calculate ramp targets. A lone mark covers simultaneous attacks across the instrument. A concurrent fixed marking on the other staff keeps that staff’s attack independent.

Run the two expression suites above and the [basic browser check](diagnostics/basic-expression.html). In measure 3, check that *fz* raises the third beat of the crescendo from 72 to 104 and the next beat continues at 80. In measure 4, *sfz* raises the second beat from 88 to 120, the third returns to 88 and *sf* raises the fourth to 120.

The same browser check loads the [three-bar attack and release study](diagnostics/fixtures/attack-dynamics.musicxml). On both passes, measure 1 plays 56 → 88 → 96 → 56 for *p*, *sf*, *sffz* and the following note. Measure 2 tests both marcato orientations and independent staccatissimo in either hand. In measure 3, *fp* and *sfp* give 104 → 56 → 116 → 56. Compare expression on and off in all three modes for duration, velocity, routing, cursor, feedback and rhythmic timing.

December 21, 2026. Compared the original Clementi MXL with the resolver at `b1a7d21` in isolated Chrome. All 16 *fz* positions recurred on the second pass. The 44 marked notes gained emphasis and the other 2,499 pitched notes kept their velocities. The file has no *sfz* or *sf*, so two in-memory MusicXML copies substituted each at those same positions. Captured 576 playback cases across the three versions, both accompaniment hands, expression on and off and all three modes at 100% speed. These targeted checks simulated completion of required notes and suppressed future callbacks.

Only the three right-hand staccatissimo D5s changed duration, from 90% to 25%. Checked six positions in the original file on both passes with both accompaniment hands, all three modes and expression on and off (144 cases). In first-movement measure 23, the three left-hand attacks use 50% while the right hand uses 90%, 50%, 50%. In second-movement printed measures 23–24 (app 115–116), the left hand uses 50%, 50%, 90% under the three short D5s. A separate Follow Me run using simulated MIDI captured the first movement’s opening pair of releases in measure 23 at about 298 ms left and 535 ms right, and the first short D5 at 72 ms.

In a separate Follow Me run, simulated MIDI input released the accompaniment in measure 27 on the second pass with either hand practicing. Standard piano and MIDI Out both received 88 with expression on and 100 with it off. Listening and physical hardware checks remain open.

## Hairpin expression checks

Run `node tests/hairpin-expression.cjs` alongside the basic expression suites and related regressions above. Its 554 assertions passed on November 15, 2026: explicit/default targets, fixed-mark interruption, contradictory/equal/distant levels, paired/overlapping and cross-bar spans, seeks, bounds, staff/part isolation and inheritance, accents, ties/staccato, invalid spans, frozen metadata and duplicate references. The comparison-demo pass added successive targetless crescendos/diminuendos through the upper/lower bounds, fixed-mark resets and repeated/backward queries without drift. It also uses the bundled `ExpressionReader` with XML adapters to verify positive/negative/zero stop offsets. These are source-class tests, not a browser parser replacement.

Open `docs/diagnostics/hairpin-expression.html`, choose **Load isolated app**, then **Run hairpin checks**. The original CC0 fixture `fixtures/hairpin-expression.musicxml` supplies explicit p→f and f→p, default ±16 changes, a cross-bar span and repeat. All 541 browser checks passed: actual parsed boundaries, retained endpoints, backward queries, Realtime/Wait/Follow off/on output at 75% tempo, unchanged cursor/feedback anchors/visual sustain/rhythmic waits, tie continuation, deferred Follow accompaniment, unsatisfied loop gate, correct/wrong grading, engraving paths, audio/MIDI router parameters, fixed-mark interruption and fresh-sheet reload. Like the basic harness, it captures output and suppresses future callbacks; Wait's shared branch uses both hands for practice/playback. It does not establish continuous timer accuracy or hardware behavior. The existing 427 browser checks also passed after updating their formerly ignored hairpin expectation. The revised checkbox text was inspected at 1100- and 390-pixel app widths.

The optional local-file inspector loads the original MXL through the actual application loader in memory, with native storage, MIDI and analytics blocked. At the initial hairpin pass, the supplied Chopin Nocturne retained the original render payload; all 1,253 unique pitched source notes produced valid parameters, with no uncaught errors. Its first crescendo (app measure 3 / printed measure 2) produced captured velocities 56→61→67→72. App measure 10 / printed measure 9 produced RH velocities 56→71→56→40 for the opening F5–accented G5–F5–F5, confirming the then-+15 accent reached output despite the owner's report that it was not noticeable. Expression-off uses 100 throughout, making absolute on/off loudness a poor isolated accent comparison. Source-boundary corrections and the later requested accent increase are recorded below. The supplied score is not included in the repository.

The initial pass exposed four zero-length OSMD wedges in that file (app measures 7, 19, 22 and 31), plus other shortened stops. Source recovery below addresses those boundaries. Parsed OSMD metadata remains the fallback for unavailable/ambiguous source parts and for text cresc./dim.; its stops can attach to the preceding onset and text spans can be auto-closed at score end. See [canonical rules](MIDI_AUDIO_LED.md#optional-expressive-score-playback) and [tracked follow-ups](TODO.md).

## Source hairpin boundary checks

Run `node tests/source-hairpins.cjs` (82 assertions) and `node tests/expression-source-loading.cjs` (77 checks), plus the 197 basic resolver, 520 hairpin and 81 integration checks above. All passed on November 15, 2026, together with hand-assignment-identity, playback-lifecycle, loop-gate, multi-segment-ties, settings-backup, midi-output-init, resize-geometry, unison-feedback and clef-feedback. Source tests exercise the actual parser/resolver with DOM structure adapters and frozen metadata: grace/chord non-advancement, duration/divisions, backup/forward, playback-only offsets, pickup/part/staff mapping, numbered wedges, malformed-source fallback, recovered spans and cache clearing. Loader tests use the actual load/clone/payload functions with adapters to verify current/transposed source selection, exact original MXL bytes, extraction failure, and load → bind → render ordering. Neither establishes browser or device behavior by itself.

The hairpin browser harness now passes 812 checks, including a new original CC0 `fixtures/source-hairpins.musicxml` with four short spans, grace notes, a hidden cue voice, a chord, ornament, divisions change, backup/forward and playback offset. Off/on Realtime/Wait/Follow comparisons preserve attack counts, note durations, cursor destinations, expected notes/anchors, visual sustains and rhythmic waits. Hidden cues remain excluded; source note lengths, grace/cue/visibility/tie data and rendered paths remain unchanged. Clearing source binding reproduces the collapsed-span output, then rebinding restores the intermediate LH velocity. The 427 basic browser checks also pass with corrected source endpoints and +24 accents. These captures suppress future callbacks and retain the previously documented mode/hardware limits.

The supplied original Chopin MXL was loaded in the isolated browser without storing or committing it. Its source map contains all 17 positive wedge spans; all four formerly collapsed spans are recovered, with 23 source-note results differing from the OSMD fallback. Captured playback confirms these sequences across the spans:

| App measure | Recovered expression | Velocity sequence |
| --- | --- | --- |
| 7 | Diminuendo | 72 → 67 → 61 → 56 |
| 19 into 20 | Crescendo to written f | 72 → 83 → 93 → 104 |
| 22 | Diminuendo | 104 → 96 → 88 |
| 31 | Diminuendo | 104 → 96 → 88 |

All 1,253 unique pitched source notes still produce bounded expression parameters. Original MXL render data, note/grace/cue data and SVG paths are unchanged, and no uncaught errors occurred. The first crescendo now spans its full source duration (1.625→2.25 whole notes), with attacks 56→59→62→66→69→72. The melody often sustains while LH notes carry the progression; no sustained note is retriggered or continuously amplified. G5 in app measure 10 now resolves to 80 against nearby 56, and all 20 offline sample checks pass with the revised 80/56 gain ratio. This +24 boost was requested after the owner found the original +15 subtle; neither amount is prescribed by notation.

Listening acceptance remains pending: the owner reported not noticing the earlier crescendos. App measures 19–20 offer a stronger written-target comparison. Physical MIDI/VST/LED response, measured continuous timing/latency and broader ambiguous-source acceptance were not tested. Malformed or unmappable parts intentionally retain parsed OSMD behavior rather than guessing boundaries; no renderer, scheduler, grading, grace-note handling or storage policy was changed.

## Demo and diagnostic fixtures

Run [the Musette credits test](../tests/musette-credits-browser.cjs) with `node tests/musette-credits-browser.cjs` against the local server. The original credit crossed the first system at 1440 × 826 and the composer overlapped the subtitle at 390 px. Checked the corrected header at 320–1440 px and 75–150% zoom across Auto-fit, Book mode and Single line. Verified the original MXL bytes and 28 measures. Compared 463 relative positions including 110 beams with an unmodified OSMD render at desktop width. All 11 diagnostic pages below passed again with the same two comparison observations.

Run [the C major exercise test](../tests/demo-studies-browser.cjs) with `node tests/demo-studies-browser.cjs` against the local server. In isolated Chrome, both studies passed Wait for Me with both hands, left only and right only. The six runs checked 120 virtual key presses, pitches, hand assignments, durations and tempos. Partial chords waited for the final key. The scale starts on C3 and C4 at 72 BPM. Five root-position triads follow I–IV–V–IV–I at 80 BPM. Both scores were inspected at 1320 and 390 pixels. The [guide checks](#player-guides-and-quick-start) cover the beginner melody.

December 15, 2026. Keep diagnostic files independent of the [player demo selection](VENDOR_INVENTORY.md#starter-scores). The original CC0 fixtures in `docs/diagnostics/fixtures/` include Voice layers (compressed MXL with independent voices, beams, ties and unisons), Clef crossings and Tied phrases. Browser checks now load retained demos by ID. Older results below with named repertoire describe earlier snapshots.

Eleven isolated Chrome pages passed 2,801 assertions. Basic expression 427, expressive demo 897, unavailable storage 11, hand identity 14, keyboard range 157, LED colors 227, unison feedback 188, resize geometry 174, multi-segment ties 183, clef feedback 350 and feedback comparison 173. The comparison inspected 36 indexed heads and 10 shifted-chord cases. Two differences exceeded one SVG unit. Preview showed a 12.33-unit difference in Feedback noteheads measure 2. Inspect the printed note before drawing a conclusion about production placement.

## Expressive comparison demo checks

The original CC0 **Expressive Playback Demo** keeps ID `__demo_16` in `assets/Starter_Scores.json`. The asset is the single score source for both the app and `docs/diagnostics/expressive-demo.html`. See the [listening guide](MIDI_AUDIO_LED.md#expression-comparison-demo).

On November 15, 2026, `library-appearance`, `library-workflow` and all 554 `hairpin-expression` assertions passed. Asset checks confirmed the prior entries and other JSON metadata were unchanged. Changed test scripts and diagnostic inline JavaScript passed syntax checks. No production JavaScript, expression strengths, scheduler, renderer, grading, storage schema or application version changed.

Open the diagnostic on the existing server, choose **Load isolated app**, then **Run demo checks**. All 897 browser assertions passed using the actual demo loader, original MusicXML and OSMD: 32 quarter-note attacks, staccato/accents, explicit crescendo velocities 40→49→58→67→77→86→95→104 and the reverse diminuendo, and off/on outputs in Realtime/Wait/Follow at 75% tempo. Comparisons preserve cursor destinations, expected-note anchors, visual sustains and rhythmic waits, including the existing score-end fallback. Direct/backward seeks, three simulated Realtime loop callbacks returning to pp, Wait/Follow loop satisfaction gates, virtual-key grading, unchanged engraving paths and absence of uncaught errors also passed.

The diagnostic uses memory-only preferences, blocked native IndexedDB/MIDI, omitted analytics and frame-only library read adapters. Output/metronome calls are captured and future callbacks suppressed; Wait/Follow enable both practice and playback hands to exercise the shared branch. These checks do not establish continuous wall-clock timing, normal end-to-end Wait/Follow performance, physical MIDI/VST/LED response or subjective audibility. Desktop demo search/open and score notation were inspected at 1100 pixels; the demo opened and its section labels, articulations and cross-system hairpins were inspected at 390 pixels. The long score title uses the existing horizontal overflow at phone width. Native browser scores/settings were not accessed or cleared.

The owner tentatively reported that the stronger accent was more noticeable, while crescendos remained unclear. Listening acceptance of this explicit-target demo remains pending; engine strengths are unchanged in this pass.

## Keyboard size checks

Run `node tests/keyboard-range.cjs` plus unison-feedback, resize-geometry, multi-segment-ties, playback-lifecycle, loop-gate, settings-backup, storage-unavailable and midi-output-init. The range suite runs actual range/mapping/target functions with isolated adapters: all eight unchanged spans, inclusive endpoints, adjacent exclusions, reversed/calibrated LED endpoints, expansion/shrink, pause/count-in delegation, unchanged accuracy, same-size preservation and startup/persistence.

Open `docs/diagnostics/keyboard-range.html` through the existing server, load the isolated app and run checks. It installs memory-only preferences before startup, blocks IndexedDB/MIDI and omits analytics. Original generated MusicXML chords test both endpoints plus adjacent outside pitches for each size, using actual OSMD and `triggerVirtualKey` matching in Realtime/Wait/Follow. The Musette MXL supplies a real event for shrinking/expanding the current range in all three modes. The 157 assertions include virtual-key endpoint styling, forward/reverse LED mapping, size persistence, retained accuracy and engraving, and same-size preservation.

Live audio/MIDI routing, early-input reservations and Wait/Follow advancement are stubbed to hold events for inspection. This is not continuous playback, physical MIDI/WLED acceptance or proof that all keyboards of a given size share these endpoints. Native scores/settings are never opened. Check the real device's lowest/highest MIDI notes before proposing custom-range support; the owner's 88-key A–C instrument fits the existing full-range model.

### Hosting and version display

The relative `version.json` bootstrap supplies the running version and asset cache keys, with an embedded fallback if unavailable. Settings displays that version and a fixed GitHub Releases link. Automatic/manual update checks, forced reloads and remote manifest overrides have been removed. Legacy updater keys/URL parameters are ignored without clearing browser data. Manifest start/scope/icons stay deployment-relative. Test root/subpath hosting and installed shortcuts after deployment; local mocks cannot establish public-host behavior.

## Completion and suggested commit text

Follow the current commit/push authorization in [AGENTS.md](../AGENTS.md). Use an accurate commit title and description including validation; provide suggested text if work remains uncommitted.

Example format:

```text
Title: Fix Follow Me progression through inactive-hand rests

Description:
Explain the specific problem and resulting behavior.
Mention relevant documentation changes.

Validation: List checks actually performed and their results.
Pending: State any browser/MIDI/hardware verification not performed.
```

Scale the description to the change. Avoid claiming manual validation from syntax checks, or describing changes not present in the final diff. Review `git diff` and Git status before handing work back.

### Isolated large-library and storage-failure checks

Run `node tests/library-scale.cjs` and `node tests/library-storage.cjs`. The scale test counts exact-content comparisons as a deterministic regression guard; optional `PIANO_SCALE_COUNT=10000` increases the generated fixture. `--baseline=da96116` on either script reports the pre-fix behavior without enforcing the new assertions. Failure-event mocks verify retry, original error preservation and waiting for rollback.

Open `docs/diagnostics/library-stress.html` through the existing server and run its button. It substitutes a unique disposable database name before loading the library code, creates 3,200 mixed text/binary scores and 100 folders, and removes only that database afterward. The optional preview uses in-memory data after database removal; cancel it. The test injects QuotaExceededError after a bounded 64 KiB test-write budget into a real transaction, checks rollback and retry, and uses an opaque-origin sandbox for actual storage denial. It never opens the app database or changes preferences. This is not physical quota exhaustion: do not fill shared-origin storage to test failure. Record fixture timings, browser/environment and remaining limits rather than extrapolating to unlimited libraries.

### Unavailable storage across the app

`node tests/storage-unavailable.cjs` checks blocked getters, read/write failure fallback, no delayed write-through, preserved readable values, settings batch rollback, healthy imports and non-overwriting first-run defaults. It also guards against direct preference-store access outside `storage.js`.

Open `docs/diagnostics/storage-unavailable.html` on the existing server, then **Load isolated app** and **Run isolated app checks**. This loads the full current app in a frame with localStorage, sessionStorage and IndexedDB getters blocked before any app code. The native stores are never opened. MIDI access is disabled and external analytics scripts are omitted. Checks cover startup, warning, failed settings operations, library retry, demo/direct-file rendering and session appearance changes. Inspect/dismiss the warning at desktop and narrow widths. This controlled denial is not device permission revocation, physical quota exhaustion, or MIDI/WLED hardware acceptance.

### Settings backup validation checks

Run `node tests/settings-backup.cjs` for shared isolated cases covering all supported keys, current and legacy formats, clamping at both ends of every integer preference range, calibration offsets, assignments, replacement, round trips, rejection without writes and commit rollback. The harness uses memory-only stores and a throwing IndexedDB getter. Also run `node tests/storage-unavailable.cjs` for unavailable preference storage. When changing a control’s range, update `INTEGER_PREFERENCE_RANGES` in [trainer-state.js](../js/trainer-state.js) and keep the HTML limits and regression cases in sync.

Open `docs/diagnostics/settings-backup.html` through the existing server and choose **Run isolated checks**. It patches the storage providers and alert/reload sinks before loading the current modules. Native browser stores are never opened. It runs the shared cases and uses FileReader to check malformed JSON, an unsupported version and a legacy file with 200% score zoom. The diagnostic records reload requests. Use a disposable browser profile to verify the actual reload and restored controls.

December 16, 2026. The Node suite passed 90 shared cases and 21 hand override checks. Chrome passed the 93 diagnostic checks and the full file input and reload at 1280 × 860 and 390 × 844. The full app restored the expected score zoom, PDF zoom and piano volume at both ends of their ranges. Physical MIDI and LED behavior were outside these checks.

### Hand-assignment identity checks

Run `node tests/hand-assignment-identity.cjs` for unchanged canonical-key compatibility (a recorded pre-change fingerprint), ignored/preserved empty-XML keys, distinct source bytes, reopen behavior, Blob/buffer/view equivalence, text/binary domain separation, missing/malformed XML and no initialization writes. It runs actual initialization with minimal DOM/OSMD adapters and memory-only preferences.

Open `docs/diagnostics/hand-assignment-identity.html` on the existing server, then load the isolated app and run its checks. Before app startup it substitutes memory-only preference stores, blocks IndexedDB and disables MIDI. It forces only the canonical XML extraction helper to return null in the test frame; the real OSMD renderer loads the original Musette and Voice layers MXL files. Fourteen checks cover normal/fallback restoration, same-name isolation, renamed source persistence, backup round trip, identity-less loads, staff-only messaging, original MXL bytes and unchanged SVG path geometry for the compared score. The final frame displays the fallback notice for inspection. This is controlled extraction failure, not a test of every corrupt ZIP/converter failure or physical MIDI/WLED setup. Existing complex-score geometry/timing acceptance remains separate.

### Multi-segment tie checks

Run `node tests/multi-segment-ties.cjs`, `node tests/playback-lifecycle.cjs` and `node tests/loop-gate.cjs`. The tie helper cases cover the exact three-segment length patterns observed in bundled scores, four segments, two/untied notes, same-pitch guarding, explicit links and cycle termination. Lifecycle/gate suites retain their existing mocked coverage.

Open `docs/diagnostics/multi-segment-ties.html` through the existing server, load the isolated app, then run its checks. Native preferences are replaced with memory stores before startup; IndexedDB and MIDI are blocked. Real OSMD loads Voice layers and Tied phrases. Checks cover four two-segment, ten three-segment and one four-segment tie, plus SVG paths before and after traversal.

For each long tie, it invokes the actual playback loop in Realtime/Wait/Follow at 75% speed with both practice/playback hands enabled to reach the duration calculation. Output requests are captured, future playback/metronome/visual-start callbacks suppressed, and overrides restored afterward. Checks verify the existing 90% output and 85% visual factors and use real continuation notes to verify no fresh required attack/visual. These 183 assertions exercise parsed scores. Continuous playback, listening and physical MIDI/WLED acceptance remain separate. The documented renderer and timing protections still apply.

### Same-pitch unison feedback checks

Run `node tests/unison-feedback.cjs`, `node tests/multi-segment-ties.cjs`, `node tests/playback-lifecycle.cjs`, `node tests/loop-gate.cjs` and `node tests/numeric-controls.cjs`. Unison cases execute the actual grouping/feedback functions with isolated adapters: multiple/overlapping/missing anchors, one credit/penalty, early carry, staff/role separation, hidden/rest/tie exclusions and Realtime wrong-note suppression.

Open `docs/diagnostics/unison-feedback.html` through the existing server; load the isolated app, then run checks. Memory-only preferences are installed before startup; IndexedDB and MIDI are blocked. Real OSMD loads the Musette, Voice layers and Expressive unison. It scans eligible unisons, tests actual virtual-key input, misses and early carry in each mode, checks original engraving paths, then exercises Voice layers measure 2 at 75/100/125% zoom with resize/rebuilt feedback. Live audio/MIDI routing and Wait/Follow advancement are stubbed to hold each event for inspection; this is not continuous playback or hardware acceptance. Check Practice popup status and button sizing at desktop and phone widths separately.

### Resize geometry checks

Run `node tests/resize-geometry.cjs` with the unison-feedback, numeric-controls, multi-segment-ties, playback-lifecycle and loop-gate suites. The resize suite executes the actual render wrapper and debounced handler with geometry adapters, checking width gating, explicit renders, source-note anchor refresh, missing-anchor fallback and preserved practice state.

Open `docs/diagnostics/resize-geometry.html` on the existing server. Load the isolated app and run checks. It uses memory-only preferences, blocks IndexedDB/MIDI, and disables live audio/MIDI routing and Wait/Follow advance while asserting input results. Voice layers, the Musette and Feedback noteheads are rendered at 75/100/125% and frame widths 1100/740/1100. Repeated same-width and height-only events must retain the identical SVG and engraving paths (including beams); changed widths/zoom must refresh current targets without rebuilding scoring state. Actual key input is then checked in all three modes. The final view shows Voice layers measure 2 feedback after zoom. Native library/settings are never opened.

Different-width renders intentionally reflow notation; unchanged path strings across different widths are not a useful assertion. Inspect beam/stem attachment, noteheads/rests and feedback at the rendered widths. OSMD can change spacing/slur/rest placement between explicit renders; do not introduce a second beam-layout pass or vendor changes to force path equality. Physical MIDI/audio and the historical complex geometry cases remain separate acceptance checks.

### Clef-change feedback checks

Run `node tests/clef-feedback.cjs` plus resize-geometry, unison-feedback, multi-segment-ties, playback-lifecycle and loop-gate. Clef unit cases execute the real resolver with source-instruction adapters: exact/inherited/mid-measure/end boundaries, backward queries, independent global staffs, G/F/C lines and octave displacement, chromatic-step policy, expected-context precedence, explicit anchors/exact Y and absent geometry. C-clef/octave cases are synthetic coverage, not real-score acceptance.

Open `docs/diagnostics/clef-feedback.html` through the existing server and run its isolated app. The Clef crossings fixture, its two-treble-clef variant, Tied phrases and the Musette check mid-measure changes and inherited clefs on both staves. Forward and reverse queries check navigation independence. Natural-note fallback heights are compared with actual cached rendered noteheads around the changes, while explicit anchors (including accidentals) must be returned unchanged. Wrong/correct virtual-key input and missed-note scoring are checked in each mode at 75/100/125%, along with same-width resize.

The harness substitutes memory-only preferences, blocks IndexedDB/MIDI, and stubs live audio/MIDI, Wait/Follow advance and early-note reservation helpers to isolate placement. It never opens native scores/settings. It does not establish hardware, continuous playback, early-grace timing, every enharmonic spelling or real C/octave/transposing-instrument clef behavior. The final view displays the first lower-staff change in Clef crossings with correct and wrong feedback for visual inspection.
