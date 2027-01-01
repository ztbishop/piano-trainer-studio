# Change history and future update records

## Follow written measure order in Loop

Loop plays the selected measures in order, then returns to the beginning of the range. While Loop is enabled, playback bypasses repeat barlines, alternate-ending skips, D.C., D.S., To Coda, and Fine. [Issue #34](https://github.com/ztbishop/piano-trainer-studio/issues/34)

## Keep backing tracks quiet in Wait for Me

Wait for Me mutes score accompaniment and retains the saved App Audio and MIDI Out routes. Follow Me lists enabled backing tracks alongside the other hand for one-hand practice and shows **Accompaniment only** when you practice both hands.

## Practice both hands with accompaniment in Follow Me

Choose **Left**, **Right** or **Both** in Follow Me. Selecting **Both** lets you play the piano part while the app plays enabled accompaniment. Correct early taps can carry into the next required group. **Adaptive tempo (experimental)** starts off. When enabled, it can pick up the pace after a hesitation once you play several correct groups at a steady faster pace. Thanks to Ricardo Jim for the contribution. [Pull request #32](https://github.com/ztbishop/piano-trainer-studio/pull/32) · [Practice engine](PRACTICE_ENGINE.md#early-input-and-follow-me-waits)

## Attach a PDF to open music

[Drop a PDF by itself](COMPANION_PDF.md#attach-your-own-pages) after opening a digital score. Piano Trainer asks before replacing an existing PDF.

## Mobile score width

Removed extra padding that caused [sideways scrolling](DEVELOPMENT.md#notation-layout-checks) on screens up to 760 px wide. Wide measures can still scroll when the music needs more room.

## Replace a score by dropping a file

With a score open, drop a [new score](../README.md#open-your-own-music) anywhere in Piano Trainer, with or without its PDF. Playback stops when the new score opens. Save any work you want to keep before switching.

## Dark mode score contrast

Restored light ink for notes, beams, ties, titles, instrument names and directions on [digital scores](RENDERING_AND_TRANSPOSE.md#appearance). These markings could appear black on charcoal after the OSMD 3 upgrade.

## Tablature in Soft Light and Dark

The gaps in the strings behind [fret numbers](RENDERING_AND_TRANSPOSE.md#appearance) now match the score background, including the highlighted measure. Dark mode uses light digits, clefs, measure numbers and time signatures on scores with tablature.

## Open a score and PDF together

Drop [a score and its matching PDF](COMPANION_PDF.md#attach-your-own-pages) together in either order. **View → Mark measures** keeps your reading view selected. An amber dot on **View** indicates that no measures are marked.

## Written sustain pedal

Expressive score playback now follows [timed sustain markings](MIDI_AUDIO_LED.md#written-sustain-pedal) in Realtime and Follow Me. A pedal on either piano staff covers both hands of that instrument. Unpaired starts are ignored.

## Staff-specific dynamics

A [per-score option](MIDI_AUDIO_LED.md#optional-expressive-score-playback) under Expressive score playback lets a marking outside the two piano staves change just one staff. It starts off so existing pieces keep their current balance.

## Piano Trainer Studio v1.66

The [release notes](RELEASE_NOTES.md) cover repeat corrections, note marker Undo, expressive playback and version details for local and web players.

## PDF note positions

[Undo](COMPANION_PDF.md#correct-a-missing-or-misplaced-note) reverses individual marker changes and returns to the previous attack after auto-advance. The taller editor keeps the missing count above the action buttons while the music scrolls.

## PDF repeats and endings

[Correct repeats and endings](COMPANION_PDF.md#repeats-and-endings) now previews the next measure, shifts subsequent PDF highlights and lets players edit or remove corrections. Compare both ranges side by side and click the first matching PDF box. Done restores your previous view. Mark measures now includes shortcuts for both repeat corrections and note positions.

## December 21, 2026 — Expressive accents and note lengths

[Expressive score playback](MIDI_AUDIO_LED.md#optional-expressive-score-playback) now emphasizes *fz*, *sfz*, *sf* and *sffz* for a single attack, then continues the written dynamic or hairpin. *fp* and *sfp* start strongly and leave the following notes soft. Marcato adds emphasis and staccatissimo shortens notes in the marked voice. [Clementi checks](DEVELOPMENT.md#forzando-and-sforzando-checks)

## December 21, 2026 — Expressive playback across both hands

Both hands now follow a [shared dynamic](MIDI_AUDIO_LED.md#optional-expressive-score-playback) even when the next marking moves to the other staff. If the score gives the hands different dynamics at the same beat, playback preserves both. [Issue #26](https://github.com/ztbishop/piano-trainer-studio/issues/26) · [Clementi checks](DEVELOPMENT.md#clementi-dynamics)

## Piano Trainer Studio v1.65

The [v1.65 release notes](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.65) cover practice sheets made from PDFs or screenshots, recent and favorite books, on-device recognition, and the updated Quick start. The hosting regression caught PDF editor imports that missed the release cache key. Those imports now use the same version as the rest of the PDF reader.

## December 20, 2026 — PDF choices and practice score results

**Open PDF or images…** now appears before **Clean up scanned PDF…** and shows the screenshot paste shortcuts. **Use this PDF** groups matching scores separately from experimental recognition. **Other PDF converters** recommends Soundslice and explains its paid MusicXML export.

After [conversion](COMPANION_PDF.md#if-you-only-have-a-piano-pdf), **Practice score ready** offers opening or downloading the result. **Try another converter** stays collapsed after success. A failed scan shows available retries and **Back to PDF**.

## December 19, 2026 — Recent PDFs and favorites

**Scores → PDF → Open PDF or images…** now lists five [recent PDF books](COMPANION_PDF.md#make-a-practice-sheet) and separate starred **Favorites**. Select a title to return to its page and zoom after a restart. **Forget** removes its browser copy and bookmark.

## December 19, 2026 — Select and arrange excerpts

**Scores → PDF → Open PDF or images…** brings together whole-document practice, [excerpt selection and pasted screenshots](COMPANION_PDF.md#make-a-practice-sheet). Download the assembled PDF, attach it to a matching score or choose experimental desktop recognition. Opening a matching digital score from the PDF dialog now attaches the chosen pages automatically.

Use **Suggest passages** to pick detected rows of music, **Match staves** for mixed screenshot sizes and **Continue selecting from…** to return to a book. Hide charts and instructions from Audiveris for a single scan. **Other PDF converters** now offers the prepared file for manual conversion and pairing.

## December 19, 2026 — Full Guide and Quick start

Help opens the [Full Guide](../README.md) from the top of the panel. [Quick start](../README.md#quick-start) introduces the demo, three practice modes and file types. The first four notes now appear alongside the [feedback example](../README.md#read-the-feedback).

## December 18, 2026 — Scores toolbar

Grouped PDF with Open File in [Scores](../README.md#open-your-own-music). Save to Library and Save a copy now sit beside Library backup & restore. Tab order follows the visible controls.

## December 18, 2026 — Split drawn rows

Draw several lines in [Mark measures](COMPANION_PDF.md#after-saving-boxes), then choose **Split at click** and click the printed barlines. Changes save as you work. The toolbar scrolls in narrow views to leave space for the page.

## December 18, 2026 — PDF line edges and gaps

In [Mark measures](COMPANION_PDF.md#after-saving-boxes), trim either end of a printed line or tap a shared divider to leave a gap between measures. Beat estimates follow the edited boxes. Score timing and measure numbers stay the same.

## December 18, 2026 — Lesson Bridge PDF positions

[Lesson Bridge](SCORES_AND_STORAGE.md#lesson-bridge) can now send measure boxes and precise note positions with a score and PDF. The receiver checks the files and positions, keeps manual corrections and falls back to normal PDF setup when needed. [Protocol and sender handoff](LESSON_BRIDGE.md)

## December 18, 2026 — Player guide and contextual help

The [Five White Keys exercise](../README.md#built-in-pdf-tools) now pairs the demo with a downloadable page and shows how to check the cursor, fix two whole notes and save the result. Scores and Settings open the PDF and LED guides directly. Both Help entry points use the same short README exercise. [Guide and menu checks](DEVELOPMENT.md#player-guides-and-quick-start)

## December 18, 2026 — Auto Beam

**Display → Layout & spacing** now groups short notes automatically for scores without written beams. Turn **Auto Beam** off to keep individual flags. The browser remembers your choice and includes it in settings backups. [Scope and behavior](RENDERING_AND_TRANSPOSE.md#auto-beam)

## December 17, 2026 — Lesson Bridge

Use [Lesson Bridge](SCORES_AND_STORAGE.md#lesson-bridge) to send a digital score and optional PDF to an open Piano Trainer tab. Sending a score replaces the current score immediately. A PDF sent alone attaches to the open score. Playback stays stopped until you press **Play**. Choose **Save to Library** to keep the lesson.

## December 17, 2026 — Transpose spelling and grading

Transposed scales keep their letter names relative to the new key. Written accidentals follow the pitch, including double sharps and flats. In Bach’s Musette up one semitone, the last right-hand note in measure 13 now displays, plays and grades as E♭5. Reapply the shift from the original if a previously saved copy contains wrong signs. [Behavior](RENDERING_AND_TRANSPOSE.md#transposition-data-flow) · [Checks for issue #11](DEVELOPMENT.md#transpose-spelling-checks)

## December 16, 2026 — Settings backup range compatibility

Older integer settings import at the nearest current limit. A 200% score zoom from v1.0.7 restores as 150% and the other preferences in the file still import. Malformed settings, including invalid loop bounds and MIDI note keys, still fail validation. [Import behavior](SCORES_AND_STORAGE.md#settings-backup-validation-and-compatibility) · [Regression checks](DEVELOPMENT.md#settings-backup-validation-checks)

## December 16, 2026 — Early attacks in Realtime

A fresh press up to 50 ms before the next step can now count even after a long rest or on a repeated pitch. The [allowance](PRACTICE_ENGINE.md#early-input-and-follow-me-waits) shrinks for closely spaced notes. [Regression checks](DEVELOPMENT.md#realtime-early-attacks) covered the cutoff and replayed all six score collections.

## December 16, 2026 — Optional hidden pitches and score checks

Playing a hidden pitch at its written step could reduce accuracy even though skipping it earned full credit. [Practice grading](PRACTICE_ENGINE.md#matching-and-scoring) now accepts either choice in all three modes. The [headless score checks](DEVELOPMENT.md#headless-score-collections) compare onsets, performed steps, simulated MIDI and painted feedback with the rendered music. No engraving or scheduler changes.

## December 16, 2026 — Development and website branches

After v1.63, routine development moved to `dev` and `main` became the GitHub Pages source. GitHub briefly defaulted to `dev` before returning to `main` so **Code → Download ZIP** on the repository home page delivers the stable build. The [approval process](DEVELOPMENT.md#version-and-release-policy) uses an owner-controlled pull request for each deployment. The merged OSMD, Salamander and former production branches were retired. The site stayed at `b4cdd78` throughout the switch.

## December 16, 2026 — Piano Trainer Studio v1.63

Integrated `codex/osmd3` through `aad0ea4` into `main`. The [renderer and feedback review](OSMD3_RESULTS.md#decisions-and-next-checks) records the move to OSMD 3.0.0, indexed noteheads with the previous fallback, tempo along the played route, hidden rest handling, single early credit and queued input in Wait and Follow. The trainer retains its clock, grading positions and step cursor.

The [stable release notes](RELEASE_NOTES.md) cover changes since v1.61 and v1.62-rc.1. Updated the manifest, embedded fallback, script revision and [hosting test](../tests/hosting-paths.cjs). See the [upgrade checks](DEVELOPMENT.md#release-rehearsal) and [remaining device checks](RELEASE_CHECKLIST.md).

## December 16, 2026 — Queued MIDI in Wait and Follow on codex/osmd3

Wait and Follow can now finish a due transition before grading the next timestamped MIDI attack. Follow accounts for delayed delivery and chords already complete at opening. The trainer keeps its existing late-player threshold and loop holds. [Tests and remaining limits](OSMD3_RESULTS.md#queued-input-in-wait-and-follow)

## December 16, 2026 — Sustained practice comparison on codex/osmd3

Added a [repeated-session test](DEVELOPMENT.md#sustained-practice-on-one-page) and input spacing details in the latency benchmark. [Comparison with main](OSMD3_RESULTS.md#sustained-practice-comparison) records grading, frame gaps, retained memory, timing and the remaining Wait and Follow risks. Tests and documentation only.

## December 16, 2026 — Single credit for early input on codex/osmd3

An early press can satisfy one independent target. Both hands sharing a piano note still receive [one credit with both markers](OSMD3_RESULTS.md#single-credit-for-early-input). Added tests for Realtime misses, Follow reattacks and reserved staff selection. No renderer, scheduler, expression, version or deployment change.

## December 16, 2026 — Same-pitch grading investigation on codex/osmd3

Added a [paired renderer and MIDI study](OSMD3_RESULTS.md#same-pitch-grading) for unisons, dotted chords, hand selection and missed-note review. Explained the A4 staff change and reproduced a separate early-credit defect on both versions. No application, vendor, version or deployment changes.

## December 16, 2026 — Hidden rest timing in practice on codex/osmd3

Enabled the [XML reading hook](OSMD3_RESULTS.md#hidden-rest-timing-in-practice) for confirmed oversized hidden rests. Mozart 44's 13 bass notes now enter at their written times. Added backup and transposition coverage and a [native reader comparison for OSMD upgrades](DEVELOPMENT.md#oversized-rest-investigation). The vendor bundle, playback clock, grading, app version and deployment are unchanged.

## December 16, 2026 — Mozart 44 investigation on codex/osmd3

Isolated [early bass grouping](OSMD3_RESULTS.md#mozart-44-and-oversized-rests) in both OSMD builds. Added browser comparisons, an independent MusicXML onset audit and an optional test of hidden rest spacing. No app, renderer, version or deployment change.

## December 16, 2026 — Tempo interpretation and Wait click on codex/osmd3

The [tempo checks](OSMD3_RESULTS.md#tempo-on-the-played-route) now cover unmarked endings, coda jumps, pass-specific sound tempos and mixed words and numbers. Wait keeps a steady metronome at the player's selected rate. A loop count-in owns a coincident click. Added whole-score tempo comparisons and simulated MIDI checks. The trainer still controls playback timing, grading and cursor advancement. No release, application version or deployment change.

## December 16, 2026 — Iterator tempo on codex/osmd3

The [tempo trial](OSMD3_RESULTS.md#iterator-tempo-trial) reads OSMD 3's BPM at each cursor step. The trainer still schedules the beat, takes input and advances the cursor. Mozart measure 34 now changes tempo on the final eighth. Automatic changes preserve the pending Wait click. Added tests for fractional tempos, count-ins, default tempo, speed, resume and a first ending that slows before the repeat. No application version or deployment change.

## December 16, 2026 — Indexed feedback on codex/osmd3

The [indexed marker trial](OSMD3_RESULTS.md#indexed-marker-trial) uses the rendered VexFlow head for correct and missed printed notes. The original geometry still decides which target receives credit and supplies fallback positions. Verified the double-sharp correction, forced fallback, same-pitch selection and the Mozart replay. The OSMD 3 timing issue remains open. No application version or deployment change.

## December 15, 2026 — OSMD 3 experiment on codex/osmd3

Recorded the 1.9.7 baseline and evaluated 3.0.0 with the existing feedback resolver. Added whole-score notehead comparison, paired marker previews, MIDI replay, timing and rendering probes. Adapted Book mode, Musette credits, cross-staff slurs, hand colors and saved split-chord choices. The [experiment log](OSMD3_RESULTS.md) records the remaining double-sharp error, changed tempo and staff selection, performance results and separate recommendations. No change to the application version, deployment or releases.

## December 15, 2026 — v1.62-rc.1

The [release candidate](RELEASE_NOTES.md) brings together layered Salamander playback, hand editing, saved practice loops, companion PDFs, the new demo scores and setup improvements since v1.61. The website and candidate ZIP report 1.62-rc.1. GitHub Latest remains on v1.61. [Device checks before stable release](RELEASE_CHECKLIST.md)

## December 15, 2026 — Piano sound choices

Merged Salamander into `main` for the website. The [asset revision](DEVELOPMENT.md#version-and-release-policy) refreshes cached scripts and styles for returning players. GitHub's v1.61 download remains unchanged.

[Piano quality](MIDI_AUDIO_LED.md#piano-quality) offers four bundled pianos. Enhanced is the default. Studio and Concert share recordings on desktop, and the menu shows estimated memory use. [Playback and memory checks](DEVELOPMENT.md#piano-quality-checks)

New profiles and Reset All Settings enable [expressive score playback](MIDI_AUDIO_LED.md#optional-expressive-score-playback). Existing profiles keep their previous expression setting. Removed Simple synth after [testing dense chords](DEVELOPMENT.md#simple-synth-comparison-and-removal). Score playback now uses the selected piano.

## December 15, 2026 — Final measure timing and MIDI destinations

Loops through the last bar use its written duration. Score playback releases each note on its original MIDI destination. Switching LED modes, ports or channels clears the previous MIDI lights and sends current guidance to the selected strip. Added [simulated device and timing checks](DEVELOPMENT.md#simulated-devices-and-final-measures), including a comparison of WLED packets with the shared RGB frame.

## December 15, 2026 — WLED cleanup and PDF matching

Switching away from WLED and resetting with keys held now clear stale lighting. Stopping a strip test waits for late packets. New MIDI imports keep the converter’s page spacing for notation and exclude it from PDF note placement. Existing library entries remain unchanged. [Candidate checks](DEVELOPMENT.md#candidate-checks-on-december-15)

## December 15, 2026 — Musette credits and local Wi-Fi codes

The Musette’s title, notebook, composer and PianoXML credit now fit above the first staff. The [display adjustment](RENDERING_AND_TRANSPOSE.md#ownership-and-redraw-lifecycle) keeps the MXL, saved score identity and relative note and beam positions intact.

The Windows and Mac [Wi-Fi launchers](../README.md#connect-your-tablet) open a local QR page with the address for each network adapter. Help on the host can reopen it. The desktop launcher still opens the trainer directly. Updated the [remaining release checks](RELEASE_CHECKLIST.md).

## December 15, 2026 — Demo scores and webmscore 1.2.1

The [demo library](VENDOR_INVENTORY.md#starter-scores) retains the Musette and Expressive Playback Demo with their original IDs. Fifteen editions with uncertain redistribution terms were removed from the pack. Five White Keys teaches the first four notes in Quick start. C Major Scale and C Major Chords support practice with either hand or both. Saved copies stay in the user’s library. [Demo checks and replacement diagnostic fixtures](DEVELOPMENT.md#demo-and-diagnostic-fixtures)

Switched to the GPLv3 webmscore 1.2.1 core. New MIDI file imports preserve sounding pitch for transposing instruments. Added [source downloads and notices](../assets/vendor/webmscore/SOURCE.md) and a [manual version check](DEVELOPMENT.md#updating-webmscore). OSMD, the practice scheduler, launcher addresses and application version are unchanged. The [player guide](../README.md) explains desktop and tablet addresses, QR sharing and the limits of PDF-only recognition. [Device and release checks](RELEASE_CHECKLIST.md) remain open.

## December 15, 2026 — Release rehearsal

The desktop and Wi-Fi launchers wait for the server to start. A returning browser loads matching versions of the PDF modules. Settings shows a connection check, MIDI and file opening errors offer recovery steps, and changing to DDP starts helper monitoring. Updated the [vendor notices](VENDOR_INVENTORY.md), [test evidence](DEVELOPMENT.md#release-rehearsal), [draft release notes](RELEASE_NOTES.md) and [remaining checks](RELEASE_CHECKLIST.md). The app version remains 1.61.

## December 15, 2026 — Player guides and Quick start

Help now opens the README’s five-step demo. The [player guide](../README.md) and [LED setup](LED-Setup.md) have updated screenshots, a shared local reader, section navigation and phone layouts. Both are available from Help and Settings. [Guide checks](DEVELOPMENT.md#player-guides-and-quick-start) · [Remaining release checks](TODO.md#before-the-next-release)

## December 15, 2026 — Post-release feedback and OSMD plan

Recorded the [investigation plan](FEEDBACK_AND_OSMD_PLAN.md) and [deferred tasks](TODO.md#after-the-next-release). The plan separates renderer evaluation from feedback placement and preserves regression cases for sloping beams, reflow, long sessions and repeat timing. Documentation only. Application behavior, version and bundled OSMD are unchanged.

## December 15, 2026 — Steady metronome

The local click, MIDI click and Tempo pulse continue through held notes, syncopation and rests. The count-in uses the same audio clock as the first played beat and matches the upcoming beat length in Realtime and Follow, including in 6/8. Wait keeps its independent pulse. [Timing checks](DEVELOPMENT.md#metronome-timing)

## December 15, 2026 — Reset hands for a score

**Reset hands** in Preview/Edit restores the original staff roles. **Undo reset** recovers the draft. Choosing **Done** with the reset in place removes the saved assignment so a library backup can restore it. **Overrides → Clear all** still keeps the staff and voice choices. [Restore instructions](SCORES_AND_STORAGE.md#practice-data-in-library-transfers) · [Checks](DEVELOPMENT.md#hand-assignment-backup-checks)

## December 15, 2026 — Hand assignments in library backups

Library backups and folder exports now carry saved hand assignments and their note and measure overrides. Import keeps local assignments intact. **Done** in Preview/Edit briefly confirms a successful save or warns when changes are temporary. [Transfer rules](SCORES_AND_STORAGE.md#practice-data-in-library-transfers) · [Checks](DEVELOPMENT.md#hand-assignment-backup-checks)

## December 15, 2026 — Toolbar and floating Pause

The toolbar opens more tools directly and moves only the ones that no longer fit into **⋯ More**. **Display → Hide toolbar during playback** optionally replaces the toolbar with a floating Pause button while practicing. [Controls](UI_CONTROLS.md#menu-organization-and-status) · [Checks](DEVELOPMENT.md#toolbar-and-floating-pause)

## December 15, 2026 — Note and measure hand overrides

Select a note in **Preview/Edit** to change just that note or its voice in one measure. Amber marks and an **Overrides** list let you locate and clear exceptions. The trainer saves them with score settings and includes them in settings backups. [Controls](UI_CONTROLS.md#hand-preview) · [Checks on both Clair de Lune files](DEVELOPMENT.md#hand-override-checks)

## December 15, 2026 — Hand preview and Display menu

**Practice → Hand assignment → Preview/Edit** lets you inspect the score and edit staff or voice assignments before saving. Select a notehead to reveal its assignment in the bottom panel. PDF-only view temporarily switches to notation. Side-by-side view keeps the printed page for comparison. **More → Display** groups the four checkboxes above expandable **Visible tracks** and **Layout & spacing** sections. [Controls](UI_CONTROLS.md#hand-preview) · [Verification](DEVELOPMENT.md#hand-preview-and-display-checks)

## December 15, 2026 — Shared piano keys and voice suggestions

One press satisfies both hands when they share a key in the same part at the same instant. Each printed note keeps its feedback position. **Use suggested voices** now includes **Fill from staff**, preserves manual assignments and offers **Undo fill** for the extra choices. [Checks on both Clair de Lune editions](DEVELOPMENT.md#clair-de-lune-voice-comparison)

## December 15, 2026 — Cross-staff notice in Practice

An amber dot on **Practice** points to a suggestion above the mode selector. **Use suggested voices** opens the assigned voices for review. Narrow screens show one **App plays** row per mode. [Menu checks and piano cache measurements](DEVELOPMENT.md#practice-notice-and-piano-sample-reuse)

## December 15, 2026 — Hand assignment for crossing voices

**Practice → Hand assignment → Voice** now offers **Fill from staff** and **Undo fill**. The manual action can assign shorter voices and voices that cross too often for the existing Staff suggestion. [Assignment rules](SCORES_AND_STORAGE.md#handvoice-roles) and [Chrome checks](DEVELOPMENT.md#filling-voice-assignments-from-staves)

## December 15, 2026 — Count-in, results and PDF rests

- Tempo remembers Play and Resume independently. Loop Count-in remains in Loop. Each setting applies across songs. Click options work during count-in alone, and keystrokes during the count are ungraded.
- Reset score and Reset loop use toolbar Reset without starting playback. Saved history remains available.
- During silence, the PDF follows printed rests or shows a dashed estimate. The cursor moves across a silent bar without creating an extra note or grade. [Replay and test details](DEVELOPMENT.md#count-in-results-and-pdf-rests)

## December 14, 2026 — PDF note placement and clearer menus

- Keep the PDF cursor on a held chord when another voice rests or an ignored part moves. [Clair de Lune checks](DEVELOPMENT.md#pdf-cursor-during-sustained-notes)

- Recognize repeated printing of the same fret number when a guitar PDF draws bold TAB. This helps the automatic guides and note editor place notes. Ordinary piano staves and grading are unchanged. [Checks](DEVELOPMENT.md#overprinted-tab-digits)

- Aligned the PDF menu with Guitar Trainer. **Mark measures** stays visible even during editing. Reset returns to reading mode and keeps the PDF menu open. New pairs still start measure setup. Cleanup and practice score creation are direct actions. Verified reset, cancellation, draft re-entry, library persistence, scanning and menu appearance in isolated Chrome. [Checks](DEVELOPMENT.md#pdf-placement-and-menu-checks)

- Follow-up after owner review. Put **Clear measure boxes…**, **Clear note positions…** and **Reset all PDF markings…** directly under **Scores → PDF**. Keep the page selector in the marking toolbar, move the two marker descriptions into accessible tooltips and introduce automatic beats briefly after the first boxes.

- **Scores → PDF** offers separate automatic and manual placement for mapped measures in all supported playable formats, including converted MIDI. The menu says **Add note positions…** before the first save and **Edit note positions…** afterward. Saved corrections take priority. **Beat markers & feedback** explains live and paused grading marks. Short dashed markers show estimates.
- Grouped advanced PDF actions and library backup tools. Practice now shows hand choices relevant to the mode, with separate hand assignment and visual feedback sections. Put volume first in Audio / Routing, grouped settings and metronome options, and clarified how to reset a transposition.
- [Automated evidence and outstanding device checks](DEVELOPMENT.md#pdf-placement-and-menu-checks). No changes to scoring or LED rules.

## December 14, 2026 — Guitar notation and tablature

The automatic PDF guides and note editor can follow guitar notation above TAB. Playing a doubled note once now satisfies both copies in practice. [PDF workflow](COMPANION_PDF.md#place-notes-without-audiveris) and [validation](DEVELOPMENT.md#notation-and-tab-checks)

## December 13, 2026 — Measure-only PDF view

Turn off **Beat line and feedback** and **Precise note cursor** in **Scores → PDF** to keep only the active measure highlighted. The PDF retains its positions and the trainer continues grading. [PDF controls](COMPANION_PDF.md)

## December 13, 2026 — Keyboard shortcuts and Display

Hide the keyboard with **×** beside the keys and restore it with **Show keyboard** near the bottom of the score. **Highlight current measure** moved to **More → Display**. Both settings keep your saved choices. [Controls](UI_CONTROLS.md#display-and-practice-controls)

## December 13, 2026 — Optional ornaments and measure shading

Play or skip grace notes and trill alternations. The trill's main pitch still counts. Practice can shade the current digital measure independently from the cursor. PDF measure boxes have a lighter fill, and **Adjust note positions…** opens optional corrections. [Verification](DEVELOPMENT.md#optional-ornaments-and-measure-shading)

## December 13, 2026 — Hidden notes and ties between voices

Practice skips playback-only pitches, including notes with an explicitly hidden notehead. The trainer follows confirmed ties between voices on the same staff and still grades the new pitches in a mixed chord. The fullscreen button has a thin outline and a translucent center. [Verification](DEVELOPMENT.md#hidden-notes-and-cross-voice-ties)

## December 13, 2026 — Compact PDF feedback markers

The horizontal guide and graded results center on saved or matched notes. Tied continuations move a blue marker without adding graded targets. The fullscreen icon is easier to see over the music and keeps its transparent background. [Playback comparison](DEVELOPMENT.md#horizontal-pdf-feedback-and-ties)

## December 13, 2026 — Automatic vertical PDF cursor and menu readability

Checking **Precise note cursor** uses the matches in marked measures. Saved corrections and gaps take priority. The cursor follows verified tie continuations or holds the previous position without adding practice targets. [Validation](DEVELOPMENT.md#automatic-vertical-pdf-cursor)

The PDF menu pairs each marker with its action and stacks them on narrow screens. Disabled metronome options and other muted controls stay readable in dark mode.

## December 13, 2026 — Automatic PDF beat line and note corrections

The automatic guide accounts for the current measure border and skips hidden playback notes. The PDF menu explains when the beat line runs and distinguishes a full reset from clearing boxes. The note editor confirms each accepted click above the save button. A rescan keeps manual positions even where the matcher returns no position. [Clair de Lune checks](DEVELOPMENT.md#automatic-pdf-beat-line)

## December 13, 2026 — Check printed cursor positions against the expected notes

The PDF matcher uses pitches, chords, timing and printed clefs. Audiveris imports can now recover omitted measures when the matching score and page layout agree. [Comparison on Clair de Lune](DEVELOPMENT.md#pitch-and-timing-checks-for-pdf-cursors)

## December 13, 2026 — Vertical note cursor without Audiveris

After marking measures, [use MusicXML positions or place notes by hand](COMPANION_PDF.md#place-notes-without-audiveris). The review flags estimated positions, keeps saved marks and lets you save with gaps.

## December 13, 2026 — PDF beat placement and fullscreen

The [horizontal beat guide](COMPANION_PDF_NOTES.md#beat-guide-trial-and-guitar-trainer-handoff) can use printed MusicXML positions without Audiveris. The fullscreen button keeps its touch area with a transparent background and a dimmer icon while idle.

## December 13, 2026 — Review automatic measure corrections

[Find boxes in score](COMPANION_PDF.md#correct-the-printed-boxes) uses matching MusicXML widths to propose joins and splits. Review the green marks, compare the original scan and save the displayed draft with **Use score boxes**. [Regression results](DEVELOPMENT.md#automatic-measure-boxes)

## December 13, 2026 — Locate PDF scan errors

When the MusicXML includes matching print layout, [Show issue](COMPANION_PDF.md#correct-the-printed-boxes) jumps to the first likely extra or missing divider. The orange guide updates as you correct the draft. [Regression results](DEVELOPMENT.md#automatic-measure-boxes)

## December 13, 2026 — Automatic PDF measure boxes

[Find boxes in score](COMPANION_PDF.md#correct-the-printed-boxes) better distinguishes barlines from aligned notes, opening repeats and trailing key changes. It can pair staves when the left brace is missing. [Regression results](DEVELOPMENT.md#automatic-measure-boxes)

## December 12, 2026 — PDF beat line and note cursor

The [horizontal beat guide](COMPANION_PDF_NOTES.md#beat-guide-trial-and-guitar-trainer-handoff) can adjust uneven spacing from the digital score and five-line notation. A separate optional note cursor dialog collects Audiveris setup, import, scan reuse, edits and clearing. Desktop Chrome checks cover the reader and cursor workflow. Physical piano and tablet testing remain open.

## December 12, 2026 — Review past attempts and transfer practice data

[Review loops](UI_CONTROLS.md#practice-history) in results and new history entries are temporary until explicitly saved. Return restores the previous range and switch. [Full library backups](SCORES_AND_STORAGE.md#practice-data-in-library-transfers) include practice summaries and saved loops. Folder exports carry only their scores’ saved loops alongside the music and PDFs.

## December 12, 2026 — Set a loop from practice results

Choose a [suggested measure or range](UI_CONTROLS.md#menu-organization-and-status) to cue it for practice. Playback waits for **Play**.

## December 12, 2026 — Practice history and measure suggestions

Practice results separate wrong and missed notes, suggest measures to review and link to [Practice history](UI_CONTROLS.md#practice-history). The last 50 completed MIDI attempts stay in the browser, including individual loop passes in all three modes.

## December 12, 2026 — Keep tempo visible while looping

The practice status keeps hands and BPM visible while playing and paused. Tempo has a shorter label. Loop shows its measure range when enabled, with a compact ↻ in the status when Loop moves into More. [Toolbar details](UI_CONTROLS.md#menu-organization-and-status)

## December 12, 2026 — Welcome screen and practice safeguards

Recent shortcuts adapt to the space above the keys. Settings shows MIDI input status, and thin rounded outlines separate the score, PDF and keyboard. Failed score loads and engraving errors preserve practice. Library backups warn about unsaved PDF changes. Loop sliders apply on release, and a metadata catalog speeds up browsing. [Validation and remaining device checks](DEVELOPMENT.md#welcome-replacement-and-catalog-checks)

## December 12, 2026 — Fullscreen practice on iPad and MIDIWeb

iPad, iPhone and MIDIWeb use the app's fullscreen view, with extra room above the toolbar in MIDIWeb. Fullscreen Auto Scroll reveals engraved section headings when they fit above the staves. Companion PDF View options stay in place when tapped or hovered. Thanks to Nikolay Sergeev for these improvements. [Browser checks](DEVELOPMENT.md#fork-contribution-checks)

## December 12, 2026 — Remember each score's loop

Reopening a score restores its Loop switch and measure range. Turn Loop off to keep the range without repeating it. Settings backups include saved loops. Thanks to Nikolay Sergeev for the original implementation. [Original contribution](https://github.com/Nikolay-Sergeev/piano-trainer-studio/commit/a205782)

## December 12, 2026 — Opening grand-staff clefs

Plain MusicXML with numbered opening clefs in separate attribute blocks now displays the clefs on their intended staves. The original source stays available for the library, hand assignments and transpose. Thanks to Nikolay Sergeev for the fix and regression test. [Original contribution](https://github.com/Nikolay-Sergeev/piano-trainer-studio/commit/8f11f15)

## December 12, 2026 — Faster startup and large libraries

The app loads scripts in parallel while preserving their order. Playing a virtual key on the start screen can use one piano sample. Opening a score reuses that recording. Large score lists show 50 matches per page, with search and selection across pages.

Tempo shows the current BPM. In short landscape windows, **Hide keys** makes more room for music. The split divider shows the new pane sizes before Auto-fit redraws the score. Long scores can still briefly interrupt playback. [Measurements and checks](DEVELOPMENT.md#startup-and-large-library-checks)

## December 12, 2026 — Practice controls, score protection and startup

Open a file, demo or recent score directly from the start screen. Review results and retry a score or loop from the toolbar. Large virtual keys, improved keyboard navigation and MIDI setup messages are available. Typed loop limits commit once, and pausing on a loop's last chord preserves the notes already credited.

Saving a PDF can prompt for the exact library copy and confirms replacement. Transpose Reset returns to the original MXL, assignments, library entry and companion PDF. The closed Scores drawer skips full reads on resize. Piano sounds load on demand. Touch and MIDI notes track releases separately and guidance clears on pause.

[Checks and measurements](DEVELOPMENT.md#practice-and-library-audit-checks) · [Device checks still needed](TODO.md#acceptance-of-implemented-changes)

## December 12, 2026 — Advance after accepting a PDF suggestion

With **Auto-advance on click** enabled, **Use suggestion** selects the next missing position. Enable **Show suggestions automatically** to preview the next candidate when available. The last correction stays selected. [PDF review](COMPANION_PDF.md#optional-audiveris-highlights)

## December 12, 2026 — Save partial PDF highlights without losing your place

The editor flags overlapping or crossed positions as you place them. Save, Cancel and warnings stay visible while you scroll. Reimporting preserves corrections and leaves conflicting automatic positions blank. Short staff previews show more of the notes above and below the staff. [PDF review](COMPANION_PDF.md#optional-audiveris-highlights)

## December 12, 2026 — Preview suggested PDF positions automatically

Enable **Show suggestions automatically** to see the first candidate at each missing position. The dashed line stays a preview until you place a mark or choose **Use suggestion**. [PDF review](COMPANION_PDF.md#optional-audiveris-highlights)

## December 12, 2026 — Compare pitches while placing PDF highlights

The highlight editor shows the selected digital note or chord on a grand staff. Turn on **Auto-advance on click** to move directly to the next gap when you click a missing position in the PDF. [PDF review](COMPANION_PDF.md#optional-audiveris-highlights)

## December 12, 2026 — Step through the PDF highlight review

Previous and Next move one measure at a time. The review shows how many printed positions are missing in the selected measure and across the review, and explains which practice guide appears at a gap. [Review controls](COMPANION_PDF.md#optional-audiveris-highlights)

## December 12, 2026 — Edit accepted PDF note positions from Scores

Open **Scores → PDF → Edit saved note positions…** to revisit gaps or move an inaccurate position. The resting PDF note cursor uses the notation cursor’s light blue, 40% opacity and soft edges. [PDF highlights](COMPANION_PDF.md#optional-audiveris-highlights)

## December 11, 2026 — Show the PDF beat line and feedback with measure boxes

**Measure box and beat line** controls the horizontal beat guide and feedback strips during playback and mistake review. Choosing **Audiveris note positions** alone shows just the vertical cursor. [Practice markers](COMPANION_PDF.md#optional-audiveris-highlights)

## December 11, 2026 — Open a PDF from the score picker

Open File and empty-pane drops accept PDFs. The prompt offers local Audiveris conversion when available, explains recognition errors and lets you attach the PDF to an open score. [PDF workflow](../README.md#if-you-only-have-a-piano-pdf)

## December 11, 2026 — Independent PDF practice markers

Show, hide or clear measure boxes and Audiveris note positions separately. Library saves and backups keep both sets and their visibility. [PDF guide](COMPANION_PDF.md#optional-audiveris-highlights)

## December 11, 2026 — Reuse the PDF scan for practice highlights

Creating a practice score from a PDF now offers its measure boxes and note positions from the same scan. Highlight review flags written measures skipped by the digital score’s repeat order and lets you save their positions. [PDF guide](COMPANION_PDF.md#optional-audiveris-highlights)

## December 11, 2026 — Follow reviewed Audiveris positions on the printed staff

During practice a translucent cursor crosses the printed staff at the current saved note or chord position. Single-staff Audiveris exports can also propose measure boxes for the six-page Arirang PDF. [PDF highlights](COMPANION_PDF.md#optional-audiveris-highlights)

## December 10, 2026 — Open oversized printed pages with Audiveris

Desktop PDF conversion checks the printed dimensions before scanning. Oversized pages use a lower resolution so Audiveris can read them within its image-size limit. The reader uses the original PDF. [PDF-only workflow](../README.md#if-you-only-have-a-piano-pdf)

## December 10, 2026 — Show Audiveris progress and follow notation above TAB

Desktop analysis shows elapsed time, page and recognition step. If a highlight import fails, the player can read the reason and keep the MXL. The highlight editor can use the upper notation on supported notation-plus-TAB pages. [Setup and limitations](../README.md#optional-desktop-pdf-analysis) · [Arirang check](DEVELOPMENT.md#audiveris-pdf-highlight-import)

## December 9, 2026 — Create a practice score directly from a PDF

The desktop launcher can recognize a PDF, open the selected movement as a digital score and attach the original page. The marker shows the Audiveris analysis action even when the launcher needs setup or a restart. [PDF-first walkthrough](../README.md#if-you-only-have-a-piano-pdf)

## December 9, 2026 — Suggest missing highlight positions and analyze PDFs on desktop

The PDF editor can preview a candidate on the printed note before the player accepts it. The desktop launcher can pass an attached PDF to a locally installed Audiveris and open the chosen movement in the same editor. [Desktop setup](../README.md#optional-desktop-pdf-analysis) · [Träumerei results](DEVELOPMENT.md#audiveris-pdf-highlight-import)

## December 9, 2026 — Import optional Audiveris positions for PDF highlights

Mark measures can read a separate Audiveris piano MXL, preview the spots on the attached PDF and save corrections for future visits. The original score supplies playback and grading. Chrome verified all 215 sounding visits in the photographed Träumerei after library reopen. [Practice guide](COMPANION_PDF.md#optional-audiveris-highlights) · [Acceptance check](DEVELOPMENT.md#audiveris-pdf-highlight-import)

## December 9, 2026 — Measure Audiveris review effort on a second piano photograph

On Schumann's *Träumerei*, the experimental preview matched 151 of 162 sounding positions automatically. Nine selections and two placements filled the gaps in five bars. Realtime playback followed all 215 visits after review. [Photograph, method and results](diagnostics/TRAUMEREI_PHOTO_STUDY.md)

## December 9, 2026 — Follow the first sounding piano note on a scanned PDF

The PDF guide can follow a bass-first entrance and leave a leading rest clear on both repeat visits. Four image-only system openings passed in Chrome. A separate standalone Audiveris trial compared all 269 note columns on a photographed Bach page using the trainer's MIDI timing. [Results, review effort and limits](diagnostics/PDF_BEAT_POSITION_STUDY.md)

## December 9, 2026 - Open the LED guide from the README

GitHub follows the Markdown link to [the LED setup guide](LED-Setup.md). The website README viewer switches that link to the HTML viewer, which renders the same Markdown file.

Validation: checked inline JavaScript syntax and ran the viewer scripts in Node with Marked and a simulated DOM. The link resolved from the site root and a project subpath. Local browser verification was blocked by the execution environment.

## December 5, 2026 — Open a score by dropping it onto empty notation

Drop one digital score from the desktop to open it for practice. Use **Scores → Open File** to replace an open score, or **Scores → PDF → Attach PDF** to add its printed companion.

## December 1, 2026 — Notation scrolling in all three practice modes

Auto Scroll in Realtime, Wait for Me and Follow Me brings a clipped grand staff into view and holds a fully visible row steady, including during side-by-side PDF practice.

## v1.61 — Two-measure feedback and mistake review

In all three modes, red staff marks stay visible through the current and previous measure in playback order. Green marks clear on the next chord. Pause or finish to review every recorded wrong or missed note from the run.

PDF and Side by side now show green and red beat strips above those two measures. Pausing or finishing shows only mistakes, including ones from an earlier repeat pass.

## v1.6.0 — Steadier practice timing and faster staff feedback

- Follow Me keeps tempo during steady playing and gives you a full interval after a late chord.
- Realtime and Wait for Me stay more responsive in long, dense passages. Green and red staff marks clear as the cursor advances. Pause or finish the song to review wrong and missed notes in red.
- Realtime uses MIDI timestamps to credit an on-time note from the previous chord when a brief browser stall delays its delivery.

## v1.5.0 — Side-by-side practice and notation layouts

- Open notation and its companion PDF side by side. Resize the panes with the divider and set their zoom levels independently.
- Keep **Auto-fit** for responsive lines, use **Book mode** to keep authored measures together, or choose **Single line** to scroll at barlines when the next measure needs room. All three support Compact, Standard and Spacious note spacing.
- Notation opens at your saved zoom. In Single line, resizing the pane reuses the existing engraving and feedback anchors. On long scores, Auto-fit can still pause while it lays out new lines after divider release.
- Scan selected piano PDF excerpts, adjust how much space appears above the active measure, and use the score’s printed measure labels when mapping a PDF.
- Guitar Pro 6 pickup measures preserve their duration and numbering. Realtime playback gives the opening note its full interval after count-in.

## 2026-11-30 — Grade briefly delayed Realtime MIDI input by its receipt time

Realtime can recover an on-time note from the immediately preceding group when the browser delivers its MIDI event late. The score, staff review and companion PDF reflect the recovered grade. [CPU-stall regression](DEVELOPMENT.md#timestamped-midi-during-a-cpu-stall)

## 2026-11-30 — Keep Follow Me on tempo and review staff errors on pause

Follow Me carries the beat deadline forward during steady playing and allows a full interval after a late chord. In all practice modes, staff marks last for the current chord. Pause or finish to see the red marks from the run. [Grading benchmark](DEVELOPMENT.md#feedback-on-retest) · [Staff feedback behavior](RENDERING_AND_TRANSPOSE.md#layers-and-feedback-lifetime)

## 2026-11-30 — Reuse single-line engraving when resizing panes

Changing the split divider or window width keeps the existing Single line notation and feedback anchors. Explicit zoom and spacing changes still render normally. The long-score Auto-fit pause remains under investigation. [Measured results](DEVELOPMENT.md#split-view-practice-checks)

## 2026-11-30 — Restore notation zoom on load

Scores now open at the saved Display zoom. The authored-line option is labeled **Book mode (use score line breaks)**. [Display controls](RENDERING_AND_TRANSPOSE.md#notation-layout)

## 2026-11-30 — Preserve authored notation rows

Use score line breaks keeps each authored group together, centers shorter lines and scrolls wider lines at barlines. [Notation layout](RENDERING_AND_TRANSPOSE.md#notation-layout)

## 2026-11-29 — Single-line notation and note spacing

Display offers a single grand staff that scrolls at barlines when the next measure needs room. Compact, Standard and Spacious spacing are available in every notation layout. Auto-fit and Standard are the defaults. [Display controls](RENDERING_AND_TRANSPOSE.md#notation-layout) · [Browser checks](DEVELOPMENT.md#notation-layout-checks)

## 2026-11-29 — Notation line breaks

Display can now honor the line breaks stored in a MusicXML score. Auto-fit remains the default. [Notation layout](RENDERING_AND_TRANSPOSE.md#notation-layout) · [Browser checks](DEVELOPMENT.md#notation-layout-checks)

## 2026-11-29 — Side-by-side piano practice

The View dropdown opens notation, the companion PDF, or both together during practice. The panes share grading, follow the score independently, and resize on divider release. PDF zoom now has its own saved setting. [Practice guide](COMPANION_PDF.md) · [Browser measurements](DEVELOPMENT.md#split-view-practice-checks)

## 2026-11-29 — Preserve pickup timing after count-in

Realtime gives the opening note its full interval when showing the cursor or preparing the first score event takes extra time. [Browser timing check](DEVELOPMENT.md#real-gpx-pickup-check-november-29-2026)

## 2026-11-29 — Preserve Guitar Pro 6 pickups

New GPX imports preserve the duration and measure numbering of a marked opening pickup. In Brouwer’s *Estudio Sencillo No. 16*, the first full downbeat follows the opening sixteenth at 0.25 seconds at 60 BPM. The PDF marker displays **0**, **1** and saves the two boxes at positions **1**, **2**. [Browser verification](DEVELOPMENT.md#real-gpx-pickup-check-november-29-2026)

## 2026-11-29 — Source measure labels in the PDF marker

PDF markings, scan previews and repeat controls show the score’s pickup and printed measure labels. Existing boxes, repeat assignments and library backups keep their one-based positions. [Companion PDF guide](COMPANION_PDF.md)

## 2026-11-29 — Companion PDF excerpts and scroll spacing

Scan a single piano excerpt or assemble several passages across pages. Review and correct their numbering before saving them to the score/PDF map. A per-PDF spacing choice controls how much of the page is visible above the active measure during playback and Reset. [Companion PDF guide](COMPANION_PDF.md)

## 2026-11-28 — Companion PDF view switch

With a companion PDF attached, **Show notation** and **Show PDF** share one button beside **Scores**. Switch views during practice with a click, tap, Enter or Space. [Companion PDF guide](COMPANION_PDF.md)

## 2026-11-27 — Piano Trainer Studio v1.4.1

- **Follow the beat on companion PDFs.** A 14-pixel translucent blue strip shows your position within the current measure. On compatible PDFs, it starts at the first printed note after the clef and key signature. Other measures use the full measure box.
- **Review PDF practice feedback.** Enable **Practice → Visual Feedback → Highlight correct / incorrect notes (on staff)** to see green for correct notes and red for wrong notes. Any wrong or missed note makes the completed beat red, even if you played the rest of the chord correctly. Marks remain available for review after playback, and a loop restart refreshes the loop range.
- **See more above the staff.** PDF auto-scroll leaves up to 80 pixels above the active measure to help keep high notes and fingerings in view.

[Companion PDF guide](COMPANION_PDF.md)

## 2026-11-25 — Piano Trainer Studio v1.4.0

### What’s new since v1.3.1

- **Realtime loop Speed Trainer.** Pick a measure range and build up to performance tempo. Set the starting speed, target, increment and number of complete passes per increase. The defaults give you two passes at 60%, then two at 65%, continuing to 100%. The count-in follows the new tempo, and practice continues at the target.
- **Practice with a companion PDF.** Attach printed music to a digital score and follow the highlighted measure as you play. Scan all pages for measure boxes, preview and correct them before saving, or mark measures by hand. Map repeats and endings to their printed locations. Save the PDF and markings with the library score, carry them in backups, or clear the markings for one score/PDF pair.
- **Expressive playback.** Turn on staccato, accents, written dynamics, crescendos and diminuendos for score playback. Try the eight-measure Expressive Playback Demo to hear the difference.
- **Custom WLED colors.** Choose colors for each hand, black-key guidance, correct and wrong notes, and calibration. Edit colors with the picker, RGB or hex, and include the palette in settings backups.
- **Score library and backups.** Search within a folder, open permanent Demo Scores, save a separate copy, download a saved score, or export one folder. Bulk import reports progress and skips exact duplicates. Backup restore previews matches, preserves intentional copies, and recovers more reliably from storage failures.
- **Notation and practice fixes.** Feedback follows notes through zoom, resize and clef changes. Same-pitch unisons retain their separate notehead markers while receiving one score credit. Multi-segment ties sustain for their full written duration, and changing keyboard size refreshes the notes required at the cursor. Debug can compare feedback anchors with rendered noteheads.
- **Appearance and local setup.** Choose Light, Soft Light or Dark. The desktop and Wi-Fi launchers use port 5500 by default. Settings shows the running version and links to the latest GitHub release.

## 2026-11-24 — Editable WLED colors

Added a collapsed WLED palette editor for hand guidance, optional black keys, active/correct, wrong and calibration lights. The picker, RGB and hex fields share one saved value per color. Reset restores the original strip colors. Settings backups include the palette. The two existing brightness controls apply to custom colors. [Usage](MIDI_AUDIO_LED.md#optional-black-key-colors) · [Validation](DEVELOPMENT.md#black-key-led-color-checks)

## 2026-11-24 — Realtime loop Speed Trainer

Added Guitar Trainer's collapsible Speed Trainer to the Loop menu. It increases speed after complete passes, applies the next tempo before loop count-in, and keeps the current speed when ended. [Practice instructions and upstream credit](PRACTICE_ENGINE.md#speed-trainer) · [Regression procedure](DEVELOPMENT.md#speed-trainer-checks)

## 2026-11-24 — Save companion PDFs with library scores

Saving a score can now store its companion PDF, filename, boxes and repeat assignments. Later corrections save to that score, and opening the library entry restores its PDF. Full and folder backups carry each shared file once. Import fills missing attachments on matching scores and preserves existing markings. [User guide and credits](COMPANION_PDF.md#save-and-reopen-a-marked-pdf) · [Browser checks](DEVELOPMENT.md#companion-pdf-checks)

## 2026-11-24 — Start new companion PDFs in Mark measures

New score/PDF pairs open on page one with an empty map. Draw the first measure or choose **Find boxes in score**. Reattaching a pair with saved boxes opens reading view, including partially marked scores. [Companion PDF guide](COMPANION_PDF.md)

## 2026-11-24 — Whole-score PDF box review

Ported Guitar Trainer Studio's sequential scan from `85803aa`. A review can accept all pages at once or carry a corrected page's numbering forward. Saving keeps hand marks and checks ownership and numbering against OSMD's written score. The Scores drawer now groups attachment and library commands under PDF and Library tools. [Practice guide and source credit](COMPANION_PDF.md) · [Browser regression](DEVELOPMENT.md#companion-pdf-checks)

## 2026-11-24 — Scores menu layout

The desktop Scores drawer is 100 px wider. The action buttons share one row when space permits, and the score and library groups wrap independently on smaller screens. Unavailable score actions appear dimmed. Checked the empty and attached-PDF layouts in isolated Chrome at 320, 390, 768, 900 and 1280 px, including action visibility, height and overlap. The library workflow, library appearance and companion PDF regressions passed.

## 2026-11-24 — Companion PDF practice

Added local PDF attachment, editable grand-staff boxes, page following and visit-to-print mapping. A written-out repeat can reuse a printed range, an ending can be corrected individually and an unmatched passage can be left blank. MuseScore PDF/MIDI and MusicXML acceptance ran in isolated Chrome. The existing library merge test still expects the prior starter-score count. [Workflow and credits](COMPANION_PDF.md) · [Validation](DEVELOPMENT.md#companion-pdf-checks)

## 2026-11-15 — Optional black-key WLED colors (no application release)

- Added a default-off Colors toggle between LED Setup Brightness and Calibration, visible only for WLED. Expected/future physical black keys use fixed LH violet `(96, 0, 255)` and RH teal `(0, 255, 128)` through the existing shared framebuffer and brightness pipeline. Wrong/correct/calibration colors, virtual keys, MIDI LEDs, matching, scheduling and engraving retain their existing behavior. [Palette and limitations](MIDI_AUDIO_LED.md#optional-black-key-colors).
- Saved `pt_ledBlackKeyColors` uses the existing preference adapter and settings backup/import/reset; older backups default off. Color pickers remain a possible follow-up after strip acceptance. No version/vendor/dependency or backup-format change.
- Validation: 6,369 isolated LED assertions, 212 browser assertions using real Moonlight Sonata OSMD targets in stationary comparisons across all three modes, settings-backup (46), storage-unavailable, keyboard-range and numeric-controls passed. Actual checkbox/storage and desktop/phone wrapping inspected; native storage and hardware output were isolated. [Evidence](DEVELOPMENT.md#black-key-led-color-checks). Physical strip shade/brightness, HTTP/DDP hardware and continuous practice acceptance remain unverified.

## 2026-11-15 — Observational feedback comparison and expression grading checks (no application release)

- Extended the existing Debug toggle with orange current-anchor rings, cyan indexed-notehead diamonds and magenta difference connectors. Bounded source-specific comparison snapshots and console traces report unavailable mappings explicitly. All new paint stays in the debug layer; normal red/green feedback, production anchors/cache, scoring, rendering and playback remain controlled by the existing code. No vendor, dependency, version or storage-schema change.
- Added an original CC0 dotted/shifted-chord MusicXML fixture, an isolated real-renderer comparison harness and 42 Node checks for identity/index/transform guards, cache-only enabling, lifecycle cleanup and observer failure containment. Browser: 175 checks passed on the fixture and three bundled scores, including Debug off/on feedback/grade equality, zoom and resize. Desktop/phone layouts and the actual Debug checkbox were inspected. Waltz in A Minor measure 13 supplies a reproducible 29.91-SVG-unit disagreement for later investigation; it has not been used to change production placement. [Evidence and remaining acceptance](DEVELOPMENT.md#feedback-comparison-checks).
- Confirmed expression only changes generated output gate/velocity: staccato does not shorten the existing grading window, and played duration/velocity remain ungraded. Added 88 actual-function regressions covering input after the staccato gate, short/long holds, soft/loud attacks and all three modes. Existing 427 parsed-score expression browser checks and the expressive-playback, score-expression, hairpin-expression, resize, unison, clef, tie, lifecycle and loop-gate Node suites passed. Changed JavaScript/inline syntax and diff checks passed. [Scope and limits](DEVELOPMENT.md#expression-grading-checks).
- Native settings/library were isolated and hardware output blocked. The owner's exact dot case, historical Mozart/Chopin score acceptance, continuous timing/listening and physical MIDI/LED checks remain pending. The direct lookup is diagnostic only; production promotion requires separate work.

## 2026-11-15 — Expressive playback comparison demo (no application release)

- Appended an original CC0 eight-measure **Expressive Playback Demo** to permanent Demo Scores. At quarter = 96 it lasts about 20 seconds: ordinary/staccato motif, even/accented repeated notes, pp→f crescendo and f→pp diminuendo. Repeated pitches and explicit targets make the gradual changes easier to compare. Existing 16 demos retain their content and index identities. [Listening guide](MIDI_AUDIO_LED.md#expression-comparison-demo).
- Added coverage for successive targetless ramps reaching their bounds, fixed-mark resets and repeated/backward queries without drift. Separate crescendos can accumulate the existing +16 steps to the ceiling; replaying or looping does not add more. No engine strengths, samples, timing, feedback, grace-note handling, engraving rules, storage schema or version changed.
- Validation: library-appearance/library-workflow suites and 554 hairpin assertions passed; 897 isolated browser assertions confirmed actual demo parsing, off/on output in all three practice-mode branches, loops/seeks, grading, anchors and unchanged engraving. Desktop search/open and desktop/phone notation inspected. Syntax, JSON preservation and diff checks passed. [Scope and limits](DEVELOPMENT.md#expressive-comparison-demo-checks).
- The owner tentatively found the stronger accent more noticeable, while crescendos remained unclear. Demo listening, physical MIDI/VST/LED response and measured continuous timing remain unverified. Native browser scores/settings were untouched.

## 2026-11-15 — Recover source hairpin boundaries and strengthen accents (no application release)

- Added read-only source-expression metadata from current XML or directly extracted MXL XML. MusicXML stream timing recovers short/shortened wedge boundaries; original MXL still goes directly to OSMD. Source mapping uses actual OSMD measure starts and part/staff identities, with grace/chord notes excluded from cursor advancement. Invalid/ambiguous parts retain parsed-expression fallback. No scheduler, feedback, grace-note matching, engraving, sample, storage or version change.
- Recovered all four reported collapsed Chopin hairpins. The app-measure-19 crescendo now reaches the written forte at measure 20 through 72→83→93→104. The default ramp change remains ±16. After the owner reported subtle expression and requested a modest accent increase, raised ordinary accents from +15 to +24 velocity; G5 is now 80 versus nearby 56 (approximately 3.10 dB with the sampler). These strengths are documented app choices, not notation standards.
- Validation: 82 source-parser and 77 loader checks, existing 197/520/81 expression checks, and hand-assignment-identity/playback-lifecycle/loop-gate/multi-segment-ties/settings-backup/midi-output-init/resize-geometry/unison-feedback/clef-feedback regressions passed. Browser: 812 hairpin/source checks plus 427 basic checks, and 20 real-Tone/Salamander offline checks. Actual supplied MXL capture confirms 17 source spans, all four recoveries, unchanged note/grace/cue data and engraving, and valid output for 1,253 pitched source notes. Changed-script/inline syntax and diff checks passed. [Detailed evidence](DEVELOPMENT.md#source-hairpin-boundary-checks).
- New listening, physical MIDI/VST/LED, measured continuous timing and broader ambiguous-source acceptance remain pending. The supplied score was inspected in memory and is not included in the repository. Native browser storage was not accessed or cleared.

## 2026-11-15 — Crescendos and diminuendos (no application release)

- Extended the existing default-off expressive-playback checkbox with per-note gradual dynamics for App Audio and MIDI Out. A compatible fixed mark within the span supplies the target; otherwise the change is a modest ±16 velocity units, bounded to 28–124. Levels follow source position through seeks/repeats and retain the endpoint until another expression. [Exact rules and parsed-boundary limits](MIDI_AUDIO_LED.md#optional-expressive-score-playback).
- Runtime changes are limited to the expression resolver and checkbox description. No scheduler, timing, feedback, engraving, sample, vendor, dependency, version or persistence change. Accents retain +15; the owner's reported subtle G5 was confirmed in captured Chopin playback at velocity 71 versus nearby 56 and in the real-sample gain check.
- Validation: 520 new hairpin assertions plus the 197 basic resolver and 81 integration checks passed, as did playback-lifecycle, loop-gate, multi-segment-ties, settings-backup, midi-output-init, resize-geometry, unison-feedback and clef-feedback. Browser: 541 new hairpin checks and 427 existing expression checks passed; 20 real-Tone/Salamander offline audio checks passed. Updated option inspected at 1100/390-pixel widths. Changed JavaScript/inline syntax and diff checks passed. [Detailed evidence and limitations](DEVELOPMENT.md#hairpin-expression-checks).
- The supplied original Chopin MXL remained the render source; its first ramp produced 56→61→67→72 and all 1,253 pitched source notes returned valid parameters. The file was inspected in memory and is not committed. Four short wedges collapse to zero-length OSMD spans and are skipped; this interpretation limitation is tracked in TODO. New-ramp listening, physical devices, measured continuous timing and broader score scope remain pending; captured/offline checks do not establish those results.

## 2026-11-15 — Optional basic expressive playback (no application release)

- Added **More → Audio / Routing → Expressive score playback**, off by default and included in existing settings backup/import/reset. Toggling during playback/count-in uses the existing pause/cleanup path; mode changes retain the preference.
- A read-only score-expression module supplies fixed dynamics (`ppp`–`fff`), ordinary accents and untied staccato to the existing local/MIDI output path, including deferred accompaniment. Staff-specific marks have priority; before a staff's first marking, it inherits the latest unambiguous dynamic from its instrument. Bundled Moonlight/Fur Elise confirmed why this fallback is needed. See [exact semantics and limitations](MIDI_AUDIO_LED.md#optional-expressive-score-playback).
- Sampled staccato uses an 80 ms per-attack release with the existing samples; ordinary/live envelopes retain their default. Cursor scheduling, measure/repeat timing, ties, expected notes, feedback anchors/geometry, engraving, visual/LED sustain rules and live input interpretation were not changed. Crescendos, pedal and advanced expression remain deferred/out of scope. No vendor, dependency, version or storage-schema change.
- Validation: 197 resolver/output assertions, 81 integration checks, and existing playback-lifecycle, loop-gate, multi-segment-ties, settings-backup, midi-output-init, resize-geometry, unison-feedback and clef-feedback suites passed. Browser: 427 assertions on two new MusicXML fixtures and three bundled XML/MXL scores; 14 offline waveform checks using the real Salamander sample and bundled Tone.js. Desktop/phone checkbox layout and Realtime startup/end/startup cancellation were exercised. Changed-script/inline syntax and diff checks passed. [Detailed scope](DEVELOPMENT.md#basic-expression-checks).
- Owner listening acceptance on November 15: staccato, `pp` and return to forte were audibly noticeable in the supplied Chopin Nocturne Op. 9 No. 2 MXL. Practice mode and output device were not specified. This follow-up records the report only; it changes no application code and does not include the supplied score.
- Pending acceptance: ordinary-accent listening, broader release/velocity balance, actual MIDI/VST/LED behavior, broader ambiguous staff/voice scope, other complex-score cases and measured timing/latency. Captured output and offline rendering do not establish physical hardware or acoustic quality. Native browser data was never opened or cleared.

## 2026-10-30 — Keyboard size target refresh (no application release)

- Confirmed that changing keyboard size only filtered existing lists: expansion omitted newly playable current notes, while shrink did not populate the current out-of-range list. Reproduced with actual target functions and bundled Moonlight Sonata in the browser.
- Size changes now use existing pause/cleanup and rebuild current targets from the cursor's voice entries. Clear stale preview/reservations, retain accuracy, and preserve same-size attempts and startup restoration. All eight size choices and centered ranges, the 88-key A0–C8 default, saved preference format, calibration, rendering and playback scheduling remain unchanged. No custom-key controls were added.
- Validation: 157 isolated browser assertions passed on the existing 127.0.0.1:5500 server: generated MusicXML boundary chords for every size, endpoint hits/adjacent exclusions in all three modes, virtual-key styling, forward/reverse LED mapping, memory-only persistence, and Moonlight current-event shrink/expand/pause/accuracy/engraving in every mode. Native scores/settings were never opened. Output and advance helpers were stubbed; no continuous audible playback or physical device claim.
- Node keyboard-range, unison-feedback, resize-geometry, multi-segment-ties, playback-lifecycle, loop-gate, settings-backup, storage-unavailable and midi-output-init passed; changed-script/inline syntax and diff checks passed. Physical smaller-keyboard endpoints, actual MIDI/audio/WLED and broader timing acceptance remain pending. Custom endpoint learning is optional if a real device mismatch is demonstrated.

## 2026-10-30 — Clef-change feedback (no application release)

- Confirmed a 60-SVG-unit wrong/unanchored feedback error after lower-staff treble changes in Fur Elise and upper-staff bass changes within Prelude measure 32. The old fallback inferred treble/bass from staff number. Explicit rendered-note anchors remained aligned.
- Resolve fallback pitch height from the active OSMD source clef at the relevant score event: measure-start instructions, timed changes within a measure, and inherited measure-end instructions. Queries are independent of playback traversal order. Respect G/F/C reference lines and octave offsets; retain cursor X, existing hand/staff routing, sharp-based chromatic spelling and legacy unknown/unpitched-clef fallback. Explicit anchors/exact Y, engraving, scoring and playback scheduling remain unchanged. Missing graphical measures return no marker rather than throwing.
- Validation: 716 isolated browser assertions passed on the existing 127.0.0.1:5500 server with Fur Elise XML, Bach Prelude MXL, Mozart K.545 MXL and two-part Entertainer MXL. The run compared 493 natural-note fallback heights with actual rendered anchors around clef changes (maximum discrepancy about 0.0141 SVG units), verified explicit anchors including accidentals, forward/reverse clef queries, actual wrong/correct virtual-key input and miss grading in Realtime/Wait/Follow at 75/100/125%, resize placement and unchanged engraving paths. Visually inspected Fur Elise's mid-measure lower-staff treble change with correct/wrong markers. Native scores/settings were never opened; live outputs, advance and early-reservation helpers were stubbed for placement isolation.
- Node clef-feedback, resize-geometry, unison-feedback, multi-segment-ties, playback-lifecycle and loop-gate suites passed, plus changed-JavaScript/diagnostic syntax and diff checks. Unit cases additionally cover independent global staffs, C clefs, alternative clef lines, octave shifts, expected-context precedence, legacy fallback and explicit-anchor bypasses.
- Pending: physical MIDI/audio/WLED, continuous playback/early-grace acceptance, real C/octave/transposing-instrument clefs and broader cross-staff/ornament geometry. Entertainer supplies a real two-part staff-mapping control, not a multi-instrument clef-change fixture. MIDI-only wrong notes retain the existing sharp-based diatonic map; this update does not infer every enharmonic spelling. No version/schema or vendor change.

## 2026-10-30 — Resize geometry and pending feedback anchors (no application release)

- Investigated real Moonlight Sonata XML, Prelude I in C major BWV 846 MXL and The Entertainer MXL at 75/100/125%. Baseline repeated renders settled after one extra redraw rather than accumulating beam drift. A visual before/after comparison confirmed Prelude rest glyphs moved 20 SVG units on an unnecessary unchanged-width redraw. Moonlight measure 23 also confirmed active targets retained pre-zoom coordinates, about 1,532 SVG units from the new rendered anchor.
- Gate debounced resize engraving on the actual score container width. Same-width/height-only events preserve the SVG; existing transient-feedback clearing and calibration-panel positioning remain. Explicit zoom/load and genuine width reflow still use the original OSMD render lifecycle, with no vendor changes or added beam-layout pass.
- Retain source-note identities on active targets and refresh only their anchor fields after render/cache invalidation. Preserve target identity, hit state, score, current context, early reservations and visual sustains; do not rebuild expectations or change playback scheduling/input policies.
- Validation: 173 isolated full-app browser checks passed on the existing 127.0.0.1:5500 server, covering the three real scores, 75/100/125% zoom, 1100/740/1100 frame widths, repeated same-width and height-only resize, unchanged engraving paths, preserved practice state and virtual-key feedback in Realtime/Wait/Follow. Visually inspected the Prelude rest displacement before the fix and aligned Moonlight measure 23 unison markers afterward. The existing 853-check unison browser regression also passed. Node resize-geometry, unison-feedback, numeric-controls, multi-segment-ties, playback-lifecycle and loop-gate regressions passed, as did changed-JavaScript/diagnostic syntax and diff checks. Browser harnesses block native storage and MIDI; live output and Wait/Follow advancement are stubbed.
- Remaining limits: no physical MIDI/audio/WLED or continuous-playback acceptance; historical complex clef/ornament/cross-staff cases remain pending. Genuine width/zoom reflow and OSMD spacing/slur/rest settling on explicit renders remain renderer-owned, not a claim of identical geometry across different widths. No application version/schema change.

## 2026-10-30 — Unison feedback and Practice button (no application release)

- Confirmed missing feedback at separate same-pitch noteheads in bundled Moonlight Sonata (for example measure 23, left-hand F-sharp). Keep the existing staff/role/pitch target and primary matching anchor, retain every available cached source-note anchor, and paint distinct positions for correct, missed and early-carried input. Overlapping positions paint once. Credit/penalties, merged visual sustains, playback scheduling and OSMD geometry selection remain unchanged.
- Move the mode/hand/loop summary into the top of the Practice popup so the toolbar button returns to a single line. Preserve its existing read-only status update handler.
- Validation: unison-feedback, multi-segment-ties, playback-lifecycle, loop-gate and numeric-controls Node regressions passed. 853 real OSMD browser assertions on the existing 127.0.0.1:5500 server cover 44 eligible group occurrences including repeats (23 Moonlight, 21 Waltz in A Minor; 21 separated-position and 23 shared-position groups); Minuet adds a load/engraving control but no eligible group. Actual virtual-key matching, misses and carried input are checked in each mode; audio/MIDI outputs and Wait/Follow advance are stubbed. Memory-only preferences, blocked IndexedDB and blocked MIDI protect native scores/settings. Zoom checks cover 75/100/125%, clearing transient feedback on resize, and placing fresh feedback at refreshed anchors without altering the rendered paths.
- A render-only comparison using original `d72a991` feedback/core and updated modules both showed path-data differences after repeated OSMD renders at each tested zoom. This does not establish visible beam drift; record it under existing geometry acceptance rather than changing rendering in this focused fix. Continuous audible playback, physical MIDI/WLED and broader cross-staff/clef/ornament geometry remain pending. Desktop and 390x844 Practice popup/button inspection passed, including mode/hand summary updates. JavaScript syntax and diff checks passed. No release/schema change.

## 2026-10-30 — Multi-segment tie duration (no application release)

- Confirmed the old helper truncates real OSMD shared-array ties after two segments. Moonlight Sonata 1st Movement measures 35–37: two chains returned 2 rather than 3 whole notes. Prelude I in C major BWV 846 measures 32/33: two chains returned 0.4375 rather than 0.9375. The Entertainer: six chains returned 0.3125 rather than 0.375. These observations used the bundled scores and real OSMD, not only the historical synthetic probe.
- Follow the ordered next segment instead of any different note; retain same-pitch checks, explicit-link fallback and cycle guarding. Preserve the 90% playback and 85% visual factors, tempo scaling, continuation exclusion, cursor/timing rules, routing and engraving. Update practice/development guidance and close INV-001's investigation with evidence; device acceptance remains separate.
- Validation: multi-segment-ties, playback-lifecycle and loop-gate Node suites passed, along with changed-script/inline syntax and documentation/diff checks. The isolated browser harness on the existing 127.0.0.1:5500 server passed 227 assertions across all three scores: ten long ties, existing two-segment ties, actual playback-loop duration requests in all modes at 75% speed, continuation matching/visual exclusion, and unchanged SVG paths. Native settings/scores were never accessed. Output and future callbacks were intercepted; no physical or audible output acceptance is claimed.
- Pending: listening/physical MIDI/WLED sustain and cleanup, tempo changes within ties, repeats/endings/loop boundaries and broader complex engraving acceptance. Those policies were not rewritten. No vendor, library schema, launcher or version change.


## 2026-10-30 — Hand-assignment identity without XML (no application release)

- Preserve normal canonical-XML assignment keys. When XML extraction yields no usable MusicXML, fingerprint the original source text/bytes with separate type prefixes instead of the shared empty string. Blob/File, ArrayBuffer and byte views retain exact content identity; filenames do not influence it. Without usable/readable source data, assignments are temporary for that load. Leave the historical empty-XML entry untouched and unused; do not guess its owner or migrate it.
- Pass original source data from the existing load pipeline to assignment initialization. Keep OSMD's original MXL payload, rendering, staff/voice role rules and playback behavior unchanged. Explain missing voice metadata in the existing assignment notice. Fallback identities retain the version-1 settings-key format and travel through existing backup validation/export/import. Canonical and fallback identities remain separate when extraction later recovers; repacked MXL bytes may produce a new fallback identity.
- Validation: hand-assignment-identity, settings-backup, storage-unavailable, library-workflow, midi-output-init, transpose-octaves, playback-lifecycle and loop-gate Node suites passed. Fourteen isolated full-app browser checks on the existing 127.0.0.1:5500 server used real bundled MXL scores with controlled extraction failure: same-name separation, rename/reopen restoration, settings backup round trip, no-identity isolation, normal identity recovery, staff-only notice, original MXL byte delivery and identical Hot Cross Buns SVG path data. Inspected the fallback notice and disabled voice option at desktop and narrow widths. Native settings/scores were never accessed. JavaScript/inline syntax, documentation links and diff checks passed.
- Pending: physical MIDI/audio/WLED, complex cross-staff/clef-change/ornament/hidden-note geometry and timing acceptance, and naturally failing ZIP/converter cases beyond the controlled failure. Source-content fingerprinting follows the existing deterministic identity convention, not a cryptographic uniqueness guarantee. No version or library schema change.


## 2026-10-30 — Settings backup validation (no application release)

- Validate complete settings backups before storage mutation: numeric version 1, older unversioned wrappers and flat maps remain supported. Check supported choices, numeric ranges, booleans/text, LED calibration and fingerprinted hand-assignment structures. Preserve typed legacy primitives and null-as-absent behavior; ignore unknown legacy keys. Unsupported versions/malformed known values reject the entire import with an explanatory error.
- Keep existing successful-import replacement semantics, unrelated keys/absent assignments and score storage intact. Retain commit rollback protections; handle file read/abort errors without success/reload. Export format/version is unchanged. Update user/storage/development guidance and close the confirmed validation-gap backlog entry.
- Validation: settings-backup (46 cases), storage-unavailable, library-workflow, midi-output-init and library-appearance Node suites passed. The browser harness passed 49 checks through the existing 127.0.0.1:5500 server, including actual FileReader malformed-JSON/unsupported-version/legacy-file handling and a counted reload only after success. Tests used in-memory preferences, never native user stores or scores. Changed JavaScript/inline scripts and diff checks passed.
- Pending: real cross-profile migration/device restoration, physical quota exhaustion and permission revocation during rollback. No hardware, playback or engraving acceptance was claimed; their production paths are unchanged.


## 2026-10-30 — Backlog reconciliation (documentation only)

- Separate confirmed limitations, unverified investigations/acceptance and optional improvements. Identify settings-backup validation as a source-confirmed gap without claiming a reproduced data-loss incident.
- Consolidate repeated hardware, geometry, browser and hosting checks; retire obsolete updater acceptance and acknowledge established regression suites. Move implemented work to a compact history summary while preserving outstanding checks and historical IDs/evidence.
- Validation: reviewed current importer, test inventory and recorded change/acceptance evidence; checked local Markdown targets/anchors and diff whitespace. No runtime files, versions or browser data changed. Browser/hardware tests were not run because this update only reorganizes documentation; no pending acceptance was marked passed.


## 2026-10-30 — Unavailable storage recovery (no application release)

- Route all application preference reads/writes through a guarded adapter loaded before state initialization. Denied storage getters/operations no longer interrupt startup or control handlers. Warn with a dismissible banner, retain session values, preserve readable saved values and stop persistent writes after failure until reload. First-run defaults no longer overwrite existing keys when the marker is absent.
- Settings export refuses incomplete/session-only backups. Import/reset snapshot affected keys, attempt rollback on storage failure and report incomplete restoration explicitly; no success/reload after failure. Web Storage cannot guarantee atomicity when access is revoked during rollback. Library scores remain separate and are never cleared or replaced by a temporary store.
- Unavailable libraries show recovery guidance, Retry library and bundled demos. Direct file opening continues; unavailable saved status is identified and save disabled until it can be checked. A failed recent-open timestamp cannot turn a rendered score into a load failure. Update README, in-app help, subsystem/architecture/development docs and outstanding investigations.
- Validation: 11 Node suites passed (storage-unavailable, library-storage, library-scale, library-merge, library-workflow, library-appearance, midi-output-init, numeric-controls, hosting-paths, playback-lifecycle, loop-gate); changed JavaScript and inline scripts parsed and diff checks passed. The full-app denial harness passed 11 checks through the existing 127.0.0.1:5500 server, including zero uncaught errors, settings-operation rejection, demo/direct-file OSMD rendering and session appearance. Inspected desktop/narrow layout and warning dismissal. The existing isolated library browser harness passed 19 checks. Tests used blocked getters or disposable stores; existing application scores/settings were never accessed.
- Pending: physical quota exhaustion, real device permission revocation during settings rollback, platform/browser acceptance and MIDI/WLED hardware operation. Protected engraving/timing scenarios beyond demo rendering and the named mocked regressions were not manually retested; their production algorithms are unchanged.


## 2026-10-30 — Large-library and storage-failure checks (no application release)

- Index backup identity, folder-name and score-metadata lookups before exact content comparison. Preserve matching order, intentional copies and uncertain-match defaults. A 2,000-entry legacy fixture dropped from 12 million content comparisons to 2,000 (about 1,595 ms to 10 ms in Node on the test machine); a 10,000-entry fixture took about 42 ms. These are fixture measurements, not universal performance guarantees.
- Allow retry after a failed IndexedDB open. Preserve the original request error (including QuotaExceededError), wait for transaction abort/rollback before rejecting, and observe early read-promise failures while rollback completes.
- Browser validation through the existing 127.0.0.1:5500 server used only a uniquely named disposable database: 3,200 scores, 100 folders, mixed XML/binary content; initial import 290 ms, repeated import 685 ms, 3,000-entry legacy preparation 284 ms and planning 7 ms. Eight checks passed, including bounded quota-error injection after real writes, actual transaction rollback, unchanged prior records, successful retry, export integrity and actual opaque-origin storage denial. A 3,000-choice preview opened in 250 ms and was cancelled. The existing isolated workflow harness passed all 19 automatic checks.
- Added reproducible scale/storage Node tests and an isolated browser stress page. Application scores/settings were not opened or altered. Physical disk/browser quota exhaustion was deliberately not induced; app-wide unavailable-storage handling and extreme duplicate-heavy/memory-pressure cases remain follow-up work. Rendering, playback and hardware paths were not changed or retested.


## 2026-10-30 — Safe library backup merging (no application release)

- Replace unconditional backup duplication with a preview and identity-aware merge. Preserve existing score content, titles, placement and intentional copies; skip known identities only when exact content also matches. Changed versions remain separate and are recognized on repeat import. Unknown older entries default to separate copies; explicit Use existing entry choices record import identity. Matching is one-to-one, never many incoming copies to one local score.
- Match folders by identity, otherwise suggest a unique case-insensitive trimmed name with a Keep separate alternative. Preserve ambiguous same-name folders and empty folders. Optional `mergeIds` metadata travels in version-1 exports; old backups remain supported without a database migration. Settings, renderer, ordinary-file duplicate detection and Save a copy behavior are unchanged.
- Validate library backup structure/version/IDs/references/text/binary payloads before writing. Apply the reviewed plan in one IndexedDB transaction, rejecting stale previews and rolling back all writes/associations on failure. Cancel/Escape writes nothing and returns focus to Import Library. User guide, in-app help, storage/development docs and backlog updated.
- Validation: library-merge, library-workflow, library-appearance, hosting-paths and numeric-controls Node checks passed; changed JavaScript/HTML script syntax and diff checks passed. The isolated browser harness passed 21 checks, including two actual preview confirmations, XML/MXL storage, copied entries, repeat imports, legacy associations, changed versions, stale snapshots and real transaction rollback after a simulated second-score write failure. Only its uniquely named test database was removed.
- Actual app preview checks used the existing 127.0.0.1:5500 server at 1280x800 and 390x844: a previously downloaded version-1 Starter folder backup recognized all six saved scores; a derived legacy-ID fixture defaulted to Keep separate. Choosing an existing score or separate folder updated totals correctly; cancellation/Escape, focus return, Light/Dark readability and unchanged 16-score/three-folder library were checked. Real-library previews were cancelled; successful writes were exercised only in the isolated database. Restored Light and normal viewport; the server was not restarted or replaced.
- Pending: very large-library performance, real quota exhaustion/unavailable storage and physical browser/device acceptance. Simulated storage failure is not an actual quota-exhaustion test. Existing complex rendering/timing and MIDI/WLED acceptance items remain open; their production paths were not changed by this update.


## 2026-10-30 — Library feedback and menu workflow (no application release)

- Imports show progress and added/already-saved/failed totals, continue after individual failures, and guard against overlapping library actions. Add File(s) uses the selected user folder or Unfiled. Exact XML text/binary content matching skips ordinary-file duplicates without rewriting sources or removing existing copies.
- Current score displays saved/demo/temporary status independent of folder/search. Save to Library saves new/changed content; saved content offers Save a copy. Neither overwrites existing records. Status compares data rather than trusting a retained library ID after transposition. Save-title and shared folder dialogs are modal, cancellable and restore keyboard focus. Backup imports only gain feedback/busy handling; duplicate/additive merging is unchanged and deferred.
- Practice gets a mode/hand/loop summary and expandable hand assignment. Experimental synth moves to Audio / Routing; performance-role labels replace staff labels. Settings prioritizes devices, renames About, and puts Debug inside Advanced. Desktop More omits duplicate Tempo/Loop shortcuts; narrow menus follow wrapped toolbar bounds so their first controls stay accessible.
- Validation: seven Node scripts passed (library-workflow, library-appearance, numeric-controls, playback-lifecycle, loop-gate, midi-output-init, hosting-paths). Changed JavaScript and HTML script blocks parsed; diff whitespace check passed. Ten browser checks in `docs/diagnostics/library-workflow.html` used actual IndexedDB with a unique temporary database: partial failures, folder targeting, text/binary deduplication, explicit copies, changed-content saves, current status and unchanged additive backup restore. Only that test database was removed.
- Actual app inspection on the existing `http://127.0.0.1:5500/index.html` server at 1280x800 and 390x844 covered saved/unsaved score status, Fur Elise Easy Piano and the enharmonic fixture loading, duplicate file import (0 added / 1 already saved), save/copy dialog cancellation and keyboard focus, folder dialog cancellation, Light/Dark dialog styling, Settings/Advanced, hand-assignment disclosure, Audio labels/synth placement, responsive More controls, and Realtime/Wait/Follow plus loop summary updates. Restored Light and Wait; loop disabled. Existing 16 library scores and three starter folders remained; opening songs updates their recent timestamp. The server was not restarted/replaced, and its serving implementation was not independently certified as VS Code Live Server.
- Pending: full converted-file import acceptance, physical MIDI/audio/WLED, and complex engraving/timing regression cases. Automated conversion/storage failure adapters and isolated IndexedDB checks do not establish actual converter behavior or hardware correctness. Renderer, scheduler, routing handlers, launchers, helper endpoint, library schema and backup format are unchanged.


## 2026-10-30 — Library, appearance and local launch workflow (no application release)

- Replaced update checks/forced reloads with the running version and a GitHub Releases link. Kept deployment-relative version-based asset cache busting; obsolete override keys/URL parameters are ignored without clearing storage.
- Bundled demos now live in a permanent system folder at the bottom, separate from All Scores and backups. Existing starter copies remain unchanged. Save to Library makes an ordinary copy.
- Added saved MusicXML/MXL downloads and per-folder version-1 JSON exports. Converted records download saved MusicXML; no extra original-upload storage. Existing additive restore remains compatible.
- Added case-insensitive active-folder search for saved title, filename and embedded work/movement titles. Fixed an observed startup race where MXL metadata lookup preceded the core extractor; a focused regression verifies that early misses are retried.
- Added Light (default), Soft Light and Dark under Display, persisted in localStorage and settings backups. Paint-only CSS preserves score geometry and authored colors. Browser inspection caught and fixed dark score-surround and label contrast gaps.
- Standardized Node/Windows/Mac app defaults on 127.0.0.1:5500 to match the user's Live Server origin. Wi-Fi launchers open the app locally and retain console LAN addresses. Added occupied-port guidance without stopping existing servers. WLED helper endpoint 127.0.0.1:4818, helper code and helper launchers remain unchanged. Old 8080 storage is not migrated; use library/settings backups as documented.
- Automated validation: numeric-controls, playback-lifecycle, loop-gate, transpose-octaves (2,352 pitch cases), midi-output-init, hosting-paths, library-appearance and launcher-addresses passed. local-web-server passed with real loopback HTTP and physical junction rejection after sandbox network restrictions required an elevated run. Changed JS and inline-script syntax and diff checks are recorded at handoff.
- Browser validation: user started the updated Windows batch launcher after port 5500 initially refused connections. Tested the Node-served app in the in-app browser at 1280x800 and 390x844; this is not a completed VS Code Live Server run. Verified existing 16-score library/three folders preserved; separate 16-score demos without edit actions; title search, metadata-only MXL search (Ecossaise in G Major), empty results, responsive search bounds, original MXL load, all three appearance selections and reload persistence. SVG path data for Fur Elise Easy Piano remained identical across theme changes. Inspected Mary, Fur Elise Easy Piano and Ecossaise notation; zoom 100/105 and resize exercised. Downloaded saved Fur Elise MusicXML matched source text exactly; exported Starter JSON contained one folder and its six linked scores. Settings version/release link, basic Realtime start/pause/reset and Wait/Follow virtual-note input were exercised.
- Pending: full protected geometry cases (side-shifted chords, clef changes, ornaments/hidden notes), complex repeats/loops/count-in timing, physical MIDI/audio/WLED, Mac launcher execution, remote LAN/iPad, deployed/installed hosting, and real browser backup import/restore and converted-file import. Backup round trips are covered by isolated mocks, not live library mutation. User storage was never cleared; opening existing songs updated recent-open timestamps. Test downloads remain in Downloads.

## How to use this file

Record meaningful behavior, workflow, or architectural changes with their purpose, actual validation, and pending acceptance. Small related edits can share an entry. This is not a replacement for Git history or a requirement to release/tag every commit.

For future work:

1. Check Git status and inspect current code/docs.
2. Make the requested focused change; update the relevant subsystem document.
3. Run appropriate checks and record remaining browser/hardware acceptance honestly.
4. Follow the [project instructions](../AGENTS.md) for commits, pushes and release authorization.

Versions identify chosen releases; commits preserve implementation history. Detailed messages are useful, but old broad version-only messages do not erase their diffs. Do not rewrite old commits/tags to invent a finer history. `git log -- path`, `git show <commit> -- path`, and `git blame` can still investigate the recorded snapshots. Uncommitted/intermediate edits never saved in Git cannot be reconstructed reliably from version labels.

## 2026-10-20: v1.3.1 version preparation

- Updated `version.json` and the index bootstrap fallback together to 1.3.1 for the saved MIDI output volume initialization fix described below. Historical version references remain unchanged.
- Validated matching version values, JSON and inline-script parsing, and diff whitespace. Live Server version display and new playback/hardware acceptance were not checked for this version-only update; the device check below remains pending.
- Commit, tag, push and GitHub Release publication remain owner actions; no Git mutation or publication performed by the agent.

## 2026-10-20: saved MIDI output volume initialization (no application release)

- FIX-007 / GitHub #17: restoring a saved MIDI Out destination now sends its current CC11 expression level. Preferences initialize before asynchronous MIDI access, and the prior restoration selected the output without sending its saved volume. This explains why reapplying the same slider value could reduce startup loudness. Reconnection/repopulation also reapplies the level; manual output/channel changes retain their existing behavior. No note velocity, scheduler, engraving, routing preference, WLED or MIDI-input path changes.
- Added `node tests/midi-output-init.cjs`. It failed on the baseline missing startup message and passes with the focused restoration change. Actual setup/restoration/expression/listener functions with isolated devices/storage cover Realtime/Wait/Follow, 0/65/100%, channel 1/16 initialization, disconnect/reconnect/removal/reappearance, manual output and channel switching, None/missing devices, separate LED destination and unchanged routing flags. A restored 65% output receives CC11=83 without moving the slider. Syntax and diff whitespace checked; existing playback-lifecycle and numeric-control regressions passed.
- Browser: separate Codex in-app tab on existing Live Server, app boot and Settings/MIDI selectors remained usable. WebMIDI permission was unavailable in that profile, so the restored-device path was verified by captured mock MIDI messages, not actual hardware. No storage clearing, server replacement or physical-device interaction. Physical startup/reconnect loudness is pending and can be checked on the owner's piano; the original reporter is not required. No GitHub issue/comment changes.
- Updated MIDI/development/backlog documentation. Application version remains 1.3.0; no new release, commit or push.

## 2026-10-20: deployment-relative update and install paths (no application release)

- FIX-006: default update manifest is now `version.json` relative to the app, matching bootstrap. Web manifest start URL/scope and icons resolve within the deployment directory at root or nested hosting. No new remote endpoint, storage migration, service worker, application version or deployment.
- Default localhost checks are scoped explicitly to local files: Check Local Files / Local Files Current, with a note that remote releases were not checked. Newer locally served files offer Reload to Update rather than a download; existing confirmation/cache-busting is retained. Local startup still does not auto-reload. Saved different-manifest overrides retain their existing local Download Latest action; hosted automatic update/reload behavior remains. Changes in `led.js` are restricted to existing update helpers, not LED transport/rendering.
- Added `node tests/hosting-paths.cjs`: actual update helpers with isolated storage/fetch/navigation verify root/nested localhost, custom-domain and GitHub Pages URL semantics; manifest start/scope/icons; local status/reload; saved remote overrides/downloads; failures/missing versions; and hosted auto-reload retaining the subpath. Syntax checks and review probes passed; UPDATE-SUBPATH now resolves `/piano-trainer-studio/version.json`. Diff whitespace checked. These mocked/URL tests do not establish deployed-site behavior.
- Browser: separate Codex in-app tabs on existing Live Server `http://127.0.0.1:5500/index.html` and a temporary loopback preview at `http://127.0.0.1:5518/piano-trainer-studio/index.html`. Preview mounted the unchanged optional-server handler at a subpath without editing its production routing. App boot, Local Files Current status and manual recheck passed. Inspected affected controls/text at 1280x720 and 390x844; local status text/buttons fit their rows, then restored viewport. Nested console had no warnings/errors; root had the existing unavailable-MIDI state. Real HTTP reads returned 200 for version/web manifests and both icons at root and subpath. Closed temporary tabs/stopped preview; no storage clearing or user server changes. New preview origin seeded first-run defaults/library independently.
- Pending: actual custom-domain/GitHub Pages deployment, install/relaunch/existing shortcuts, live remote-manifest CORS/newer-release/download acceptance and hardware/timing checks. Local previews do not validate an already installed app. Updated development guidance/backlog; no commit, push or release.

## 2026-10-20: optional server request and path protection (no application release)

- FIX-001/FIX-002: malformed URL parsing/decoding and decoded NUL paths now return controlled HTTP 400. Path resolution uses separator-aware site containment and rechecks the normalized root allowlist; sibling names sharing the site prefix and traversal into disallowed roots are rejected. Canonical file containment also rejects external junction/symlink targets, including directory indexes. Valid root/asset URLs, query strings, MIME types, HEAD, cache/CORS headers and connection-info retain their existing behavior. Only the optional app server changed; no frontend, launcher, WLED helper, port/default binding or Live Server changes.
- Baseline: evaluated committed server source with an isolated handler/resolver; `/%` threw URIError and an assets traversal resolved to a sibling named PianoApp-other. No real sibling data was accessed during that reproduction.
- Added `node tests/local-web-server.cjs`: Windows/POSIX path fixtures plus real HTTP requests against an ephemeral loopback listener and generated OS-temp files. Verified controlled 400 plus subsequent 200, raw/encoded/mixed-separator traversal rejection, normalized allowlist, real Windows junction escape rejection, ordinary assets/MIME/query strings, directory index, HEAD and connection-info. Test cleans up its own listener/temp directory. Sandbox initially blocked junction creation and loopback requests; rerunning the same isolated test outside the sandbox passed, including the physical junction. The restricted-host fallback reports mocked canonical-target coverage explicitly.
- Updated the read-only review probe with a response stub so controlled errors are observed correctly; it now reports both server findings absent. Syntax for changed JavaScript, review probes and diff whitespace checked. The remaining update-subpath finding and conditional tie topology risk remain separate.
- Browser: temporary loopback-only server on port 5517 using the actual checkout, separate Codex in-app tab at 1280x720. App booted, initialized the starter library in that separate origin, and rendered Mary Had a Little Lamb. Connection-info displayed host/LAN addresses. Console showed only the existing misleading successful-load error during score load. Closed the test tab and stopped only the temporary server; no storage clearing. Windows desktop/LAN launcher sources were inspected, not executed. No iPad/LAN-device or WLED/MIDI/hardware acceptance claimed.
- Updated development guidance and backlog. Pending actual launcher and remote-device acceptance. No version bump, commit or push.

## 2026-10-20: enharmonic transpose octaves (no application release)

- FIX-005: calculate absolute pitch using the unwrapped natural step plus alter, then derive output pitch class and octave. B-sharp 4 plus one semitone now becomes C-sharp 5 rather than C-sharp 4; C-flat and double-accidental crossings retain their octave too. Existing integer parsing/malformed-alter fallback, key selection, spelling bias, harmony wrapping, zero-shift handling and output-range policy remain unchanged. No OSMD/VexFlow, geometry, timing, MXL load-source or routing changes.
- Added `tests/transpose-octaves.cjs` plus an original CC0 MusicXML fixture and [browser instructions](../tests/fixtures/README.md). The pre-fix review probe reproduced the B-sharp error; the new regression also failed before the correction. After the correction, 2,352 absolute-pitch cases, explicit boundary spellings, malformed-alter fallback, harmony and zero-shift checks passed. Changed JavaScript syntax, existing loop/lifecycle/numeric-controls regressions, review probes and diff whitespace checked. The transpose probe now observes C-sharp 5; unrelated findings remain.
- Browser: separate Codex in-app tab on existing `http://127.0.0.1:5500/index.html`, 1280x720, fixture opened through normal Scores → Open File. Applied semitones +1 then -1, each from the original source. Inspected OSMD notation and key signatures; in Wait mode all first-measure notes matched the expected virtual keys with 100% accuracy: +1 = MIDI 73/60/74/59, -1 = 71/58/72/57. D-flat key mode rendered its five-flat signature, D-flat 5 first note and D-flat/C harmony. Transpose Reset restored original key/notes and B-sharp/C-flat harmony. Console showed existing denied-WebMIDI and misleading successful-load messages; no new errors observed. No fixture save into the library, storage clearing or server restart.
- Pending: physical MIDI/audio playback/listening; transformed save/reopen, hand assignments and loops; full protected-score/original-MXL geometry and complex-key/explicit-accidental/microtonal/timewise cases. Virtual matching is not audible playback acceptance. Fixture endpoint notes were rendered, not exhaustively played. No version bump, commit or push.

## 2026-10-20: final loop note gate (no application release)

- FIX-003: Wait for Me and Follow Me retain the final required group until all its notes are satisfied, then release deferred accompaniment/sustain visuals and schedule loop completion. Wait keeps the full final-event duration; Follow retains its existing adaptive delay. Early-satisfied groups progress without another attack. Realtime and boundaries without required notes keep timed looping. Optional count-in and per-loop score/feedback reset remain in the existing restart path. Stop/reset clears pending completion and run ownership cancels queued callbacks. No engraving, matching geometry, timing-math, preview, routing-preference or Live Server changes.
- Baseline evidence: committed `ee9bd60` core, temporarily served through the existing Live Server, built-in Mary Had a Little Lamb, measure 1 loop, count-in between loops off, Wait mode. Virtual E4/D4/C4 input followed by no final D4 caused a return to E4 without that attack. Source history traces the branch to the initial release; no documented rationale for a timed Wait/Follow exception was found. This supports a defect classification, not certainty about original intent. Owner then authorized retaining the fix. Temporary comparison HTML/core files were removed.
- Automated: `node tests/loop-gate.cjs --baseline=ee9bd60` reproduced both Wait/Follow failures with an isolated chord fixture. `node tests/loop-gate.cjs` passed unsatisfied/partial and early-satisfied groups, range/score-end boundaries, late/on-time Follow timing, deferred accompaniment, sustain startup, count-in, cancellation, score reset, rests/inactive hands, Realtime and interior Wait timing. Existing lifecycle and numeric-controls/zoom-source regressions passed; changed JavaScript syntax and diff whitespace checked. Adapted review probe now reports no Wait-loop gate observation; unrelated findings remain.
- Browser: separate Codex in-app tab, `http://127.0.0.1:5500/index.html`, 1280x720, built-in Mary Had a Little Lamb, loop 1–1, loop count-in off, virtual input. In Wait and right-hand Follow, played E4/D4/C4, withheld final D4 beyond its ordinary interval, and observed it remain required; D4 then restarted at E4. Wait retained 100%; wrong C4 at Follow's final D4 lowered accuracy without releasing the gate, and correct D4 then restarted/reset the score. Realtime advanced without input during the loop. Console showed existing denied-WebMIDI and misleading successful-load messages, with no new errors. Restored test profile to Wait, loop disabled, range 1–8 and count-in off, then reset. No storage clearing or server restart.
- Pending: physical MIDI/audio/LED cleanup, measured metronome/final-note sustain, browser loop count-in, early-input chords, rests/hidden notes, long ties, original MXL and complex repeats/endings. These are not established by mocked tests or the simple-score browser checks. Version unchanged; no commit/push.

## 2026-10-20: playback callback ownership (no application release)

- FIX-004: stop/reset now invalidate playback-run ownership and cancel count-in/advance timers, empty-event frames, scheduled score MIDI note-offs and sampled-score releases. Deferred score sampler loading and asynchronous toolbar audio/fullscreen startup cannot revive a superseded run. Duplicate pending toolbar starts are ignored. Delayed MIDI metronome attacks are guarded; short metronome releases still complete on their captured output. Existing immediate output cleanup remains in place. No timing math, loop gate, engraving, feedback geometry or Live Server workflow changes.
- Added standalone `node tests/playback-lifecycle.cjs` and adapted the read-only review probe to the new scheduling boundary. The probe now observes only the new count-in start; other documented findings remain observed. Updated practice, MIDI/audio, development and backlog documentation.
- Owner reported UI-001 usual-display layout and physical audio/MIDI/WLED acceptance complete, and UI-002 visual/device plus remaining protected geometry/timing acceptance complete. Recorded that separately from agent testing; historical pending statements in earlier entries describe their original handoffs.
- Automated validation: changed JavaScript syntax, playback lifecycle regressions (including actual Wait/Follow advance functions, deferred sampler completion and async startup cancellation/rejection), existing numeric-controls/zoom-source regressions and read-only review probes passed. Diff whitespace checked. The review probe still reports unrelated known issues; its overall execution is not an application acceptance pass.
- Browser: separate Codex in-app tab on existing Live Server at `http://127.0.0.1:5500/index.html`, 825x728, built-in Mary Had a Little Lamb. Exercised rapid pause/restart and reset in Realtime, rapid count-in pause/restart in Wait and Follow, and Follow-to-Realtime mode change after starting count-in. Observed reset stopped at the score start, restarted Wait at the first required note, and mode change stopped playback. Console showed the existing WebMIDI permission warning and misleading successful-load error; no new lifecycle errors observed. Restored Realtime and reset; no storage clearing or server restart.
- Pending for this patch: physical MIDI/audio/LED output cleanup and repeated-pitch acceptance, measured count-in/metronome synchronization, real-score loop count-in/repeats/endings/ties, load-during-count-in browser acceptance and full Wait/Follow early-input progression. Loop count-in cancellation and stale note-off behavior were tested with mocks, not devices. FIX-003 final-loop gating remains outstanding. Version unchanged; no commit or push.

## 2026-10-20: Future brightness one-unit buttons (no application release)

- Added the same horizontal minus/plus layout as Master brightness to Future note brightness. Its buttons change by **1**, preserving the 0–100 range, slider, typed entry, and existing brightness setter/persistence. Other controls retain their coarse five-step behavior. No LED transport, calibration, rendering, or timing changes.
- Extended the presentation adapter with a per-control step and accessible one-unit labels. Reused existing brightness-row styling; no CSS or markup changes were needed. Updated UI-001 and [control ownership](UI_CONTROLS.md).
- Validation: changed JavaScript syntax, `node tests/numeric-controls.cjs` (including new Future 1 → 2 → 1 → 0 and 99 → 100 bound/no-op cases, existing coarse controls and zoom-source regressions), and `git diff --check` passed.
- Browser: separate Codex in-app tab on existing Live Server origin, 1440x900 and 390x844. Verified both buttons, 0/100 bounds, native 37 entry with slider synchronization, keyboard button activation 37 → 38, slider keyboard increment 1 → 2, saved 38 after reload, and matching desktop/narrow layouts. Master remained 25. Restored Future to 1 and LED mode to None after testing; no storage clearing.
- Pending: physical WLED brightness acceptance and owner visual acceptance in the usual browser. No LED device was connected in the test profile; calibration/transport were not exercised. No application version bump, commit or push.

## 2026-10-20: coarse numeric menu buttons (no application release)

- Added horizontal 40px minus/plus buttons to BPM, Speed, metronome volume/level, App Audio volume, MIDI Out volume, MIDI In Boost, Zoom and Master LED brightness. Buttons move to the next/previous multiple of five; sliders retain one-unit steps and typed integers retain the existing validation/ranges. Master brightness still stops at 1. Looper, hold-to-repeat, Future brightness and transpose were not edited.
- The isolated `js/numeric-controls.js` presentation adapter loads after core and sends numeric change events to the original handlers. No scheduling, engraving, routing, storage format or zoom handler changes. Existing slider thumbs and numeric widths are retained; tracks shorten to fit. Scoped narrow-view fieldset/row rules prevent the new controls clipping in Tempo, Audio and Display.
- Added [menu-control ownership/behavior guidance](UI_CONTROLS.md), developer index/architecture links, and a standalone adapter/zoom-source regression. Updated UI-001 to the approved one-step slider/horizontal-button scope. Version remains 1.2.9; no release was requested.
- Automated validation: `node tests/numeric-controls.cjs` passed off-grid stepping, bounds, disabled state, blank entry, one numeric commit, untouched range handlers, and actual core zoom binding source with mocked rendering/storage (preview input: zero renders/saves; committed change: one render). Changed JavaScript and inline index scripts parsed; diff whitespace checked.
- Browser: separate Codex in-app browser on existing `http://127.0.0.1:5500/index.html`, at 1440x900 and 390x844. Inspected Tempo, Audio/Routing (including visible MIDI In Boost), Display and WLED brightness. Verified native 73 entry stays 73 and syncs its slider, coarse 75/70 steps, Speed 200 and metronome 100 upper bounds, MIDI boost 51 → 50, Master minimum 1 and 1 → 5 keyboard button activation. Slider keyboard input still moved by one. Disabled metronome/MIDI Out buttons and hidden Boost behavior were checked. Saved volume/zoom/brightness values survived reload; test changes were restored via controls without clearing storage.
- Built-in Fur Elise Easy Piano: released Zoom drag changed the rendered SVG, native 103% entry remained 103%, and plus applied 105% with attached beams and aligned two-staff cursor. Mid-drag render counts were verified through the zoom-source regression, not instrumented in the live browser. Full protected-score engraving/anchor acceptance was not performed.
- Built-in Mary Had a Little Lamb: Play, tempo buttons during Realtime/Wait/Follow, mode changes, pause/reset and a virtual-input attempt exercised as smoke checks. No measured timing, grading, audible metronome sync or full navigation/loop acceptance claim. Existing known loop/callback findings remain outstanding.
- Console review showed unavailable WebMIDI warnings and the documented misleading successful-load error message; no new control-related errors observed. MIDI Out live operation and physical audio/MIDI/WLED acceptance remain pending because no device was available. WLED brightness UI was tested with an empty device IP, then LED mode restored to None. Owner visual acceptance, especially shortened tracks, remains pending.

## 2026-10-20: thinner blue score cursor (no application release)

- Matched Guitar Trainer Studio's blue `#4DAEEA` and soft narrow appearance, using 0.4 cursor alpha and a painted band approximately 16px wide at 100% score zoom. Width scales with OSMD zoom. The user authorized this focused appearance change; no version bump was requested.
- Retained OSMD's standard cursor type, native image bounds/center, height, and follow behavior. A CSS mask narrows paint only because feedback fallbacks and auto-scroll read the cursor's bounding rectangle. Engraving, timing, matching, routing, source loading, and other colors were not edited.
- Updated [rendering documentation](RENDERING_AND_TRANSPOSE.md#score-cursor-appearance) and [completed UI-002](TODO.md#completed-or-superseded-work), replacing its earlier Piano Marvel reference with the user's supplied Guitar Trainer Studio reference.
- Validation: `node --check js/trainer-core.js` and `git diff --check` passed. No application automated test suite exists; the unrelated review probes were not rerun.
- Browser: separate Codex in-app browser tab at the existing `http://127.0.0.1:5500/index.html`; no server restart or storage clearing. Tested at 825x728 and 1440x900. Built-in Mary Had a Little Lamb rendered with blue cursor in Realtime, Wait for Me, and Follow Me; virtual E4/D4/C4 input exercised progression and feedback as a smoke check, not comprehensive matching/timing acceptance. Pause/reset worked. Native cursor widths measured 15/30/45px at 50/100/150% score zoom; the mask remained applied.
- Built-in Fur Elise Easy Piano showed the full two-staff cursor and attached beams after narrowing/widening the viewport and letting the existing resize lifecycle settle. Realtime loop measures 1-2, loop count-in off: observed the cursor return from late measure 2 to earlier in the loop, retaining its blue appearance. Loop enable/count-in choices were restored afterward.
- Built-in Minuet in G Major: clicked measure 16, started Realtime, and observed the backward repeat return to the first system with aligned cursor/feedback. No measured timing or audio-sync claim is made.
- Console review found the documented misleading `File loaded successfully.` error messages and unavailable WebMIDI warnings; no new cursor-related errors were observed.
- Pending: owner shade/width acceptance on the usual browser/display; physical MIDI, LED, and audible sync acceptance (MIDI permission unavailable in the test browser); full protected-score cases for side-shifted chords, clef changes, hidden notes, ornaments/lead-ins, and original-MXL comparisons. Wait/Follow final-loop gating and prior-run callback issues remain outstanding review items, not fixes or passing regressions from this appearance work.

## 2026-10-20: requested UI backlog (no application release)

- Added [TODO.md](TODO.md) and linked it from the developer index.
- Recorded five-step sliders/stacked numeric arrows with unrestricted valid numeric typing, and a thinner blue score cursor using Piano Marvel as a visual reference.
- Recorded scope/visual details to settle during implementation and the relevant regression checks. Neither enhancement has been implemented.
- Expanded the backlog with all six reproduced review findings, eight investigations, and six testing/maintenance recommendations. They remain outstanding; no application fixes were made.
- Made ongoing developer-documentation and backlog maintenance explicit in AGENTS.md, including evidence levels, completion validation, and scope limits.
- Validation: relative documentation links and diff whitespace checked. Application files/version unchanged; browser tests are not required for this backlog-only update.

## 2026-10-20: documentation deep dive (no application release)

- Added a developer index and focused practice/timing, score/storage, rendering/transpose, and MIDI/audio/LED documents based on revision `b40e412`.
- Added a dated review separating isolated defect reproductions, source findings, conditional hypotheses, and recommendations.
- Added read-only diagnostic probes for the documented findings. These are not an app test suite or fixes.
- Extended current architecture/development/context docs and linked historical behavior notes to the current implementation guide.
- Validation: source/command/link consistency, application/helper/diagnostic and inline-script syntax checks, and diff whitespace. Limited Live Server smoke: startup, starter library, and Mary Had a Little Lamb rendering in a separate browser. Live MIDI/LED/audio and full regression acceptance remain pending.
- Application version remains 1.2.9. No application behavior, commits, tags, pushes, or releases were changed.

## Verified historical anchors

The following are selected local Git subjects, not reconstructed per-edit narratives. Dates are Git author dates as printed by the review, not release-service publication dates. Consult each diff for exact scope. Earlier notes remain in [DEV_NOTES.md](DEV_NOTES.md).

| Recorded date | Commit | Subject |
| --- | --- | --- |
| 2026-03-22 | `6012ec5` | Initial release of Piano Trainer Studio |
| 2026-03-23 | `f18827a` | v1.0.5 - Additional File Formats |
| 2026-03-24 | `1144700` | v1.0.6 - Added Tranposer |
| 2026-03-29 | `7c6f0d6` | v1.1.2 - Followme-LED-fix |
| 2026-04-02 | `5a0fc26` | v1.1.6 - CustomDomain |
| 2026-04-03 | `d5fc800` | v1.1.7 - Follow-MIDI-Fixes |
| 2026-04-15 | `9b21d7e` | v1.2.4 |
| 2026-10-06 | `bcf6eaf` | Release v1.2.5: voice-based hand assignment and cross-staff support |
| 2026-10-07 | `798da27` | Release v1.2.6 |
| 2026-10-07 | `1f157e4` | Release v1.2.8: improve search metadata |
| 2026-10-08 | `3994735` | Release v1.2.9: add Google Analytics |
| 2026-10-11 | `b40e412` | Add project guidance and regression documentation |

At the review baseline there were 31 reachable commits and local version tags through v1.2.9. A missing v1.2.7 entry/tag is not evidence of an identifiable lost change. No historical tags were added or moved.

## Entry template

```text
YYYY-MM-DD: concise description (release version only if applicable)

Problem/purpose:
Resulting behavior or documentation:
Affected subsystem/docs:
Validation actually completed:
Pending browser/MIDI/hardware checks:
Commit: add the real hash after the user commits, if useful.
```
