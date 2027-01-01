# Piano Trainer Studio: current project context

This file records durable context for new chats. Verify changing details against the working tree rather than relying on prior chat history.

The [developer index](README.md) links subsystem guides. The [October 20 review](CODE_REVIEW_2026-10-20.md) records verified findings at revision `b40e412`; [CHANGELOG.md](CHANGELOG.md) separates actual Git anchors from future change records. Do not assume review findings have been fixed unless a later change records that evidence.

## Project and workflow

- Browser-based piano practice with MIDI input, MusicXML notation, scoring, optional audio/MIDI playback, and LED guidance.
- Repository: https://github.com/ztbishop/piano-trainer-studio
- Public site: https://www.pianotrainerstudio.com/
- GitHub Pages address: https://ztbishop.github.io/piano-trainer-studio/
- Work on `dev` and push validated work there automatically. GitHub opens on `main` so visitors get the stable ZIP. The same branch serves the website. Each promotion requires explicit owner approval and a pull request. See [AGENTS.md](../AGENTS.md#git-and-completion-handoff) and [website and release controls](DEVELOPMENT.md#version-and-release-policy).
- `main` uses [OSMD 3.0.0](OSMD3_RESULTS.md#decisions-and-next-checks) for v1.63. OSMD supplies the engraving and iterator steps. The trainer checks [tempo along the played route](PRACTICE_ENGINE.md#repeats-meter-ties-and-metronome), controls its clock and step cursor, and keeps the Wait metronome at the player's setting.
- Use the [OSMD qualification tool](DEVELOPMENT.md#qualifying-osmd-updates) to stage and test an exact official build before installing it in the checkout.
- [Indexed feedback](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions) places markers on individual SVG heads. The existing matching positions still govern grading and provide the fallback. The [hidden rest correction](RENDERING_AND_TRANSPOSE.md#hidden-rests-in-extended-measures) operates on OSMD's XML copy, preserving original MXL data and vendor files. [Check for a native fix before upgrading OSMD](DEVELOPMENT.md#oversized-rest-investigation).
- The user develops in VS Code and uses Live Server for browser/WebMIDI testing.
- The user authorized the assistant to commit and push completed updates on October 30, 2026. Review scope and validation first, report the resulting commit/push and outstanding checks, and follow the canonical policy in `../AGENTS.md`. Tags, merges and releases still need explicit authorization.
- Earlier ChatGPT project history was titled **Piano Trainer**. Relevant decisions should be recorded here or in the appropriate current document so new chats do not depend on recovering that history.

## Implemented capabilities

- [Prepare an exercise from a book or screenshots](COMPANION_PDF.md#make-a-practice-sheet) before choosing a digital score or running recognition. The editor builds an image-only PDF locally. Whole PDFs can still go straight to practice or recognition. The editor suggests passages, matches staff sizes and restores each PDF’s page and zoom from five automatic recent copies and separate starred favorites. Recognition exclusions affect only the temporary converter copy.

- In [Mark measures](COMPANION_PDF.md#after-saving-boxes), draw several rows and split or join directly. The toolbar shows the saved box count.

- [Lesson Bridge](SCORES_AND_STORAGE.md#lesson-bridge) opens a digital score and optional PDF automatically in the Piano Trainer tab when you click Send. Compatible senders can include [measure boxes and precise positions](LESSON_BRIDGE.md). Playback stays stopped and saving remains explicit. The separate extension remembers the destination.

- **Scores → PDF → Add note positions…** becomes **Edit note positions…** after saving. All supported playable formats can try **Find notes automatically** in mapped measures. Review the draft before saving or choose **Place manually…**. **Beat markers & feedback** controls the visible performance history above the music. The precise cursor has its own switch. [Placement guide](COMPANION_PDF.md#place-notes-without-audiveris)

- Drop one digital score [with or without its PDF](COMPANION_PDF.md#attach-your-own-pages) to open or replace a score. Open File and the empty notation pane also accept Trainer JSON files, a PDF or a set of [image pages](COMPANION_PDF.md#photos-and-scans). Opening a PDF offers [on-device browser homr](COMPANION_PDF.md#if-you-only-have-a-piano-pdf) on HTTPS or loopback, [installed desktop converters](../README.md#optional-desktop-pdf-analysis) and pairing with an existing score. Prefer official homr for a first transcription and Audiveris for precise scan positions. [Browser distribution review](HOMR_DISTRIBUTION.md) · [Score opening and replacement](SCORES_AND_STORAGE.md#import-paths-and-source-identity)

- Practice with notation, a mapped companion PDF, or both side by side. The panes have independent zoom and scroll positions and share the piano grading session. Library entries can retain the PDF and markings across reopening and backup restore. [Practice with a companion PDF](COMPANION_PDF.md)

- MusicXML/XML/MXL loading through OSMD; local browser conversion of MIDI, MuseScore, and Guitar Pro formats using bundled webmscore/WASM. Converted files vary in compatibility; MusicXML is preferred.
- Realtime mode advances at tempo. Wait for Me advances when required notes are satisfied. Follow Me waits for correct notes while maintaining rhythmic spacing, with [one- or two-hand practice and optional adaptive tempo](PRACTICE_ENGINE.md#modes-and-routing).
- Direct file, demo and recent-score access on the start screen. Larger libraries show 50 matches per page. The toolbar shows practice status, effective tempo and accuracy, with results and Reset for the score or loop.
- Correct/wrong/missed-note feedback, multitouch virtual input with fit and large key sizes, hand colors and future-note preview.
- Score tempo changes, tempo scaling, independently saved Play, Resume and Loop count-ins, metronome and MIDI click output, measure looping, Realtime loop Speed Trainer, click-to-start navigation, zoom, scrolling, and fullscreen.
- [Piano quality](MIDI_AUDIO_LED.md#piano-quality) offers Standard (1 layer), Enhanced (4 layers, default) and, on desktops, Studio (8) and Concert (16). Local audio and MIDI output have separate routing and volume controls.
- Expressive score playback starts enabled on new profiles. It follows staccato, staccatissimo, accents, marcato, fixed dynamics, *fz*, *sfz*, *sf*, *sffz*, *fp*, *sfp* and crescendos or diminuendos through existing audio and MIDI routing. MusicXML supplies hairpin boundaries and [written sustain pedal](MIDI_AUDIO_LED.md#written-sustain-pedal) independently of OSMD engraving. Gradual dynamics change successive note velocities, with a modest default when no suitable ending dynamic is present. An optional per-score setting limits explicitly placed outer dynamics to one staff of a two-staff instrument. It defaults off. See [scope and limitations](MIDI_AUDIO_LED.md#optional-expressive-score-playback).
- [Five bundled demos](VENDOR_INVENTORY.md#starter-scores) include Five White Keys for Quick start, a two-hand scale and chord progression in C major, and the Expressive Playback Demo with a [listening guide](MIDI_AUDIO_LED.md#expression-comparison-demo). The browser library supports search, folders, saved-score downloads, folder exports, bulk import, backup/restore and key/semitone transposition/reset.
- Optional WLED HTTP JSON/DDP, MIDI LED devices, strip tests, brightness settings, and calibration. [Virtual strip checks](DEVELOPMENT.md#simulated-devices-and-final-measures) run without displaying a simulator.
- Cloudflare Web Analytics and Google Analytics tags in `index.html`. No custom practice-event instrumentation was found in the reviewed application code.

## Hand assignment decisions

`js/hand-assignment.js` assigns performance roles. The [instrument view](UI_CONTROLS.md#display-and-practice-controls) always includes active practice instruments and uses the saved selection for the others.

- Roles: left hand, right hand, accompaniment, or ignore.
- Staff mode is the default; voice mode permits hands to retain identity across staff crossings.
- Unmapped/unavailable voices follow staff assignments. Voice IDs are resolved within their instrument/part, not globally.
- A unique two-staff piano part can be chosen from a multi-part score; otherwise initial assignments use the first two staves. Other staves start as Ignore.
- Cross-staff suggestions require user selection; the module does not silently switch to voice mode.
- [Hand preview](UI_CONTROLS.md#hand-preview) is optional. It shows all parts while editing and uses the same assignment rules on a draft. Only Done applies its roles to practice.
- Assignments persist in localStorage under a content fingerprint, not the filename. Valid canonical XML retains existing keys; failed extraction uses the original source contents with a separate identity and staff-only fallback. No usable source means temporary assignments. Changing source content can produce a different identity; see [storage semantics](SCORES_AND_STORAGE.md#handvoice-roles).
- Library backups and folder exports carry saved hand assignments and overrides for the music they contain. Settings backups include all saved assignments. [Transfer rules](SCORES_AND_STORAGE.md#practice-data-in-library-transfers)
- Assignment changes pause active playback and refresh expected notes, preview state, and visuals.

## Constraints and limitations

- This is a static app using ordered classic scripts/shared globals, not a bundled framework application.
- Scores are stored in IndexedDB and settings in localStorage. Guarded preference access supports session-only operation with a warning when storage fails; unavailable libraries retain direct file/demo access without pretending scores were saved. Different browser origins have separate data; there is no account/cloud synchronization.
- The trainer schedules iterator steps with an accumulated realtime anchor. Retest browser timers and complex structural navigation when changing timing. Keep the current scheduler unless a redesign is requested.
- Rendering relies on OSMD/VexFlow internals and stabilized feedback geometry heuristics. See `../AGENTS.md` for strict protections.
- Regression scripts run individually from `tests/`. The [browser grading benchmark](DEVELOPMENT.md#midi-grading-latency-benchmark) simulates MIDI input, and the [CPU-stall test](DEVELOPMENT.md#timestamped-midi-during-a-cpu-stall) checks delayed delivery. Physical piano response, audible timing and LED output are covered by the [manual regression checklist](DEVELOPMENT.md#manual-regression-checklist).
- Existing guidance uses MIDIWeb for iPad/iPhone MIDI. The DDP bridge binds to localhost on the computer running it; LAN app hosting does not expose that bridge to another device.
- Core libraries, all piano sounds and the [guide renderer](DEVELOPMENT.md#player-guides-and-quick-start) are bundled. Local Help and guides work through the launcher without a CDN. Analytics and external links still need internet access.
- Mode-specific practice/playback hand choices are in-memory; persistent routing flags and score-local assignments are separate. See [Scores and storage](SCORES_AND_STORAGE.md) for actual backup/reset behavior.
- Smaller keyboard sizes derive symmetric pitch ranges rather than configurable device endpoints. Verify the physical key range before assuming every keyboard with that key count fits the model.

## Future ideas, not implementation requests

Scales, triads, arpeggios, and chord-progression practice tools have been discussed. Bundled desktop runtimes have also been considered. These are unimplemented ideas and require a specific request before development.

## Starting a new chat

Open the current project checkout in Codex and use:

> Read AGENTS.md and the relevant project documentation, check Git status, and help implement: [describe changes]. Preserve existing behavior except for the changes requested. Follow AGENTS.md for commit/push authorization and report validation and outstanding checks.

Repository guidance must be accessible to the new chat. A separate ChatGPT chat needs repository access or the relevant files supplied to it. Documentation is maintained with changes; it does not automatically synchronize separate chats, checkouts, or GitHub.

After each meaningful update, record purpose, resulting behavior, validation, and pending acceptance in the relevant current doc and concise change history. Keep commits descriptive; a new application release/version is not required for every small change. Do not invent missing historical details.
