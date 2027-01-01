# Practice engine and timing

Sources: [trainer-core.js](../js/trainer-core.js), [trainer-timing.js](../js/trainer-timing.js), [feedback-engine.js](../js/feedback-engine.js), and [trainer-state.js](../js/trainer-state.js). Strict protections remain in [AGENTS.md](../AGENTS.md). This describes the reviewed implementation, including limitations, rather than an idealized scheduler.

## State, units, and cursor ownership

| Value | Meaning |
| --- | --- |
| `note.halfTone + 12` | MIDI pitch used for matching/playback |
| `Length.RealValue`, iterator timestamps | Whole-note units; multiply by four to obtain quarter-note beats |
| `baseBpm * speedPercent` | Effective BPM; `speedPercent` is a ratio such as 0.5, while the UI uses 50 |
| `anchorTime`, `Tone.now()` | Audio-clock seconds |
| `durationMs`, timeout delays | Milliseconds |
| `CurrentMeasureIndex` | Zero-based measure index; loop/display controls are one-based |

`AppState.currentExpectedContext` identifies the event being graded. The OSMD iterator can already point at the following event because `playbackLoop()` advances it before waiting. Do not match a key solely against the iterator's current position.

The timing cache temporarily traverses the cursor and then restores its position. LED preview and early-input matching use a separate iterator on the current practice route. The traversals have 100,000-step safety limits.

## One playback event

`startPlaybackFromToolbar()` resumes audio, optionally enters fullscreen, builds preview while preserving scroll, applies the mode latency profile and selects the Play or Resume count-in. Both settings default on. A manual pause makes the next start a resume. Cancelling an unfinished count preserves the original choice. Reset, score replacement, completion and seeking to a new position select Play. Either path starts Tone transport and `playbackLoop()` once, immediately if the selected count is disabled. Input during the count cannot affect grading. The independent Loop Count-in setting controls repeat passes.

For a nonempty event, `playbackLoop()`:

1. Clears the previous group’s green marks and expires red marks older than the preceding measure visit. Reads the current measure and timestamp and applies any score tempo change.
2. Saves the matching context before building expected notes and rendering the keyboard. This gives an early note carried into the group the correct score position for feedback.
3. Resolves hand roles and routes selected score notes to audio/MIDI. Non-practiced-hand output can be deferred until the practiced notes are satisfied.
4. Moves the iterator forward and asks `PTTiming` for the interval to wait.
5. Handles loop boundaries, metronome scheduling, and mode-specific waiting.
6. On advancement, processes missed notes, updates the visible cursor, scrolls if enabled, and enters the next event.

Empty-entry traversal uses animation-frame continuation. **Play** and **Reset** become available after a playable score loads. Finishing the score without Loop pauses playback and leaves the attempt available for review. Pressing **Play** again starts a fresh attempt at the beginning using the Play count-in preference.

## Loop range and resume

With Loop enabled, playback traverses the selected measures in written order, including both alternate endings when they are inside the range. Loop bypasses repeat barlines, D.C., D.S., To Coda and Fine during playback. Disabling Loop restores the score route. The repeat markings stay visible on the score.

Type a beginning or ending measure and press **Enter** or leave the field to apply it. **Escape** cancels the edit. An empty or fractional entry restores the previous measure. Sliders and step buttons apply immediately. While typing, playback keeps using the committed range so an unfinished ending measure cannot move the start.

Pause during a loop's final group and press **Play** to reopen that group, including at the end of the score. The trainer restores the original OSMD visit and rebuilds targets from the score. Already credited notes in a partial chord retain their credit by source-note identity. In Wait for Me and Follow Me, play the remaining notes to complete the group. Clearing the attempt, seeking, loading another score or changing the range discards that pending credit. Disabling Loop before a pending wrap continues through the score or finishes normally at its end.

Loop restarts clear feedback and reset correct/wrong totals. The optional loop count-in precedes the next pass.

At a loop boundary with required notes, Wait/Follow retain a `pendingLoopRestart` continuation and enter the ordinary satisfaction gate. The last required group remains the matching/grading target until every note is hit. Then pending accompaniment and sustain visuals start; Wait preserves the full final-event duration before restart, while Follow uses its existing adaptive remaining/full interval. Already-satisfied early-input groups enter this gate automatically. Realtime and boundaries without required notes retain their timed restart. Stop/reset/load/mode changes clear the pending continuation through transient-state cleanup, and scheduled completion uses run-owned cancellation. This fixes the review's `WAIT-LOOP-GATE` finding; future-note preview and production geometry are unchanged. See the [change record](CHANGELOG.md#2026-10-20-final-loop-note-gate-no-application-release) for actual validation and pending checks.

## Speed Trainer

To edit the four settings, type a number or use the up and down arrows beside it. Choose **End speed training** to unlock them during a run. The Loop menu shows which prerequisite is missing when the controls are disabled.

With a playable score in Realtime, enable **Loop**, select the measures and expand **Speed Trainer**. Start defaults to 60%, Target to 100%, Speed increase to 5 percentage points and Every to 2 completed loops. Enabling training sets the tempo and positions the cursor at the loop start. Press the usual **Play** button. The collapsed summary shows the current percentage. At the target, playback keeps looping at that speed.

Pause and resume preserve the completed-pass count. Pausing during the final sounding group resumes on that group so the transport can finish the pass once. Seeking into the middle of a pass gives that pass no credit. Reset or a change to either end of the range returns to the loop start and starting speed. Turning Loop off, leaving Realtime, opening another score or manually changing tempo ends the run. **End speed training** keeps the current speed.

The transport counts a pass after grading the outgoing loop's final group. The next count-in uses the tempo at the loop entrance and the new percentage. Page turns and simultaneous notes stay within the transport's pass. The notation and PDF readers use their existing loop shading. The controls and progression were adapted from Guitar Trainer Studio under the project AGPL. [Reference implementation](https://github.com/ztbishop/guitar-trainer-studio/tree/2bf5d3b)

## Modes and routing

| Mode | Progression | Hand controls |
| --- | --- | --- |
| Realtime | Advances continuously against an accumulated audio-clock anchor; no wait for correctness | Practice and score-playback hands independently selectable |
| Wait for Me | Blocks on unsatisfied required notes; satisfied groups and groups with no required notes continue through a short callback | Practice hands selectable; score hands and accompaniment muted |
| Follow Me | Waits for correct input while adapting progression delays to player timing | Practice one or both hands. The app can play the other hand and enabled accompaniment. With Both selected, the app plays accompaniment alone. |

`getCurrentModeSettings()` and `syncActiveHandStateFromMode()` separate per-mode hand choices from output-routing flags. Choices in `modeSettings` live in memory; they are not restored from the legacy `pt_practiceLeft/Right` and `pt_audioLeft/Right` keys. The mode itself and audio/MIDI routing flags are persisted. Do not promise that all hand toggles survive reload.

Follow Me starts with Right selected. Switching practice modes retains the last Follow Me choice for the open score. Opening a score returns Both to Right and keeps an existing one-hand selection. Changing the hand selection or toggling adaptive tempo pauses active playback so any queued accompaniment can be cleared.

Wait's UI says score playback is unavailable and disables accompaniment routing controls, but saved routing flags remain intact. The engine's routing branch should be checked separately if changing accompaniment behavior; disabled controls alone are not a playback policy.

## Matching and scoring

`buildExpectedNotesFromEntries()` uses hand roles and enabled practice hands. It excludes rests, tie continuations, hidden notes, cues, written grace notes, and notes outside the configured player range. Out-of-range targets are tracked separately rather than blocking a smaller keyboard.

At the current step, a pitch hidden by `print-object="no"` or an explicit `none` notehead in a practiced hand can sound without affecting accuracy, feedback or future credit. The ordinary matcher gets first choice if a visible attack needs the same key. Written graces also retain their grace allowance when hidden. This concerns the source notes, independently of which instruments the player displays.

Wait crosses each hidden-only step in 10 ms. It accepts the pitches of consecutive hidden steps until the player begins the next required group. A hidden member of the preceding chord can also arrive within 120 ms of advancing, before the next group starts. A jump, loop restart, pause or seek clears this carryover. Follow and Realtime keep their existing score clock.

Playable notes first group by `staffId|handRole|midi`. At each iterator stop, `HandAssignment.mergePracticeUnisons` combines a pitch assigned to both active hands within the same part. This gives one credit or one missed-note penalty. Either hand can practice the pitch independently. Successive attacks, separate parts and same-hand unisons across ordinary staves stay independent. The first group supplies the single key and preview color, with the longer visual duration.

Each shared target keeps all original `sourceNotes` and cached `anchors`. For sources on another staff, `sourceStaffIds` preserves their staff for geometry refresh, diagnostics and trills. The primary `anchor` controls matching proximity. Correct, early-carried and missed feedback use the [indexed notehead center](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions) for each source where available, falling back to its matching position. Each distinct position is painted once, including side-shifted unisons. [Both Clair de Lune editions](DEVELOPMENT.md#clair-de-lune-voice-comparison)

Explicit notation and TAB pairs use their own rule. After role, visibility, cue and tie filtering, only an unambiguous pair at the same pitch and iterator stop combines. Both copies retain their own feedback anchors through resize. A pitch playable on only one staff remains required. The preview follows the same rule. [Checks](DEVELOPMENT.md#notation-and-tab-checks)

`findExpectedMatchForMidi()` chooses an unhit matching pitch; if multiple candidates exist, rendered anchor proximity to cursor X breaks ties. A key attack can:

- Hit a required note: add correct credit, draw its anchored feedback, and mark it hit.
- Play an optional grace or alternate on a marked trill. A required pitch always takes precedence. Optional attacks still reach live monitoring but add no credit, error, held-note evidence or PDF result. Wait and Follow accept the written grace pitches with their principal. Realtime also allows the lead-in from 120 ms before to 180 ms after the group opens, subject to the active group. For a trill the main note is required once. The helper honors an explicit half or whole step, otherwise using the upper accidental or key signature. The neighbor permits a return to the main pitch. Wait allows a finish on the next group for up to the shorter of the note duration and one second, ending when the next target is hit. Ordinary MIDI runs and plain text instructions supply no ornament metadata.
- Match an already satisfied/sustained note: suppress a false wrong result without adding fresh credit.
- Reserve a future note: defer credit until its target event is built.
- Match none of those: count a wrong attack and show wrong feedback.

Unhit required notes add wrong counts during `processMissedNotes()`. In Realtime, a wrong attack in the current context suppresses redundant red missed-target visuals, but it does not suppress missed-note penalties. Accuracy is `correct / (correct + wrong)`, not a duration-weighted score or a timing-error statistic.

Realtime keeps the most recently closed group during continuous play. A MIDI note-on delivered within 200 ms of its system receipt can replace a miss when its timestamp falls inside that group’s scheduled interval and its pitch identifies one target. This removes the false red markers, updates the score and refreshes that beat in an attached PDF. A genuine wrong attack still marks the PDF beat as incorrect. The cutoff bounds delivery delay. It does not extend the musical interval. Pause, reset, seeks and practice-loop restarts clear the saved group. [Stall test](DEVELOPMENT.md#timestamped-midi-during-a-cpu-stall)

`pressedKeys` and early reservations are keyed by MIDI pitch. Live monitoring tracks input channels and virtual contacts separately. A pitch remains held until its last source releases it. [Input ownership](MIDI_AUDIO_LED.md#virtual-input-and-playable-range)

## Early input and Follow Me waits

- In Realtime, `tryReserveRealtimeEarlyAttack()` accepts a fresh key press for the immediately following played column up to 50 ms early, capped at 40% of the scheduled interval leading to that column. At 100 ms between steps the allowance is 40 ms. This works after long notes and rests, and includes taps released before the target opens. The current required pitch and optional ornaments still take priority. Holding a key through a repeat earns no second hit. The reservation uses the iterator's next performed step and stops at a practice-loop boundary or the end of playback. [Timing checks](DEVELOPMENT.md#realtime-early-attacks)
- The allowance supplements the existing held-note and one-hand rules below. It does not change late scoring or the playback clock.
- `tryReserveRealtimeUpcomingHeldNote()` searches future timeline events within 1.1 quarter-note beats and requires the note to remain held for carry.
- `tryReserveSingleHandEarlyGrace()` applies with one practice hand, or with both hands in Follow Me (`getEarlyNotePracticeRoles()`), and no unsatisfied current group. Realtime and Wait for Me with both hands are unchanged. Follow Me permits tap carry: the note may be released before its target. In Realtime this path allows tap carry within 1.05 beats.
- Building the target group consumes eligible reservations and adds credit. If all required notes are already satisfied, a callback enters `checkWaitModeAdvance()` to avoid waiting for a redundant keydown.
- Each reservation is removed as soon as it credits one target. Prefer the preview's staff, including a staff represented by a merged piano or TAB target. If that staff is unavailable, use the first surviving target of the pitch. Both hands sharing a piano note keep one credit and all distinct feedback markers. A second independent target still requires another press. The map holds one pending input per pitch. [Regression results](OSMD3_RESULTS.md#single-credit-for-early-input)
- Repeated satisfied notes, sustain matches, and reservations are checked before classifying wrong input. Preserve that order when fixing false errors.

Follow Me carries an audio-clock deadline from group to group. Preparing the next target, drawing feedback and releasing accompaniment consume time within that interval. When the final required attack comes late enough that less than 60% of the interval remains from the opening of the playable target, the next deadline moves to one full interval after that attack. Early reservations use the same gate. Empty-practice groups follow tempo in Follow Me. Wait skips them with a short delay. [Steady-input and latency checks](DEVELOPMENT.md#midi-grading-latency-benchmark)

**Adaptive tempo (experimental)** in the Practice menu starts off and resets on score open or reload. While enabled, Follow Me compares the time between completed note groups with the nominal score interval. It uses the MIDI event timestamp when available and valid. The interval scale usually moves 10% toward each sample within 0.8–1.5. A chord that was entirely credited early uses its last attack timestamp. Two consecutive, similar intervals ending in early groups can speed up the estimate more quickly after a hesitation. An isolated early interval leaves the tempo alone. This does not change which early taps receive credit or when a completed group releases accompaniment. Pause and Reset clear the estimate while retaining the checkbox choice. Loop restarts retain the scale and start a new sampling interval. Tempo controls continue to show the selected tempo. The constants live in `FOLLOW_DYNAMIC`.

### Queued MIDI in Wait and Follow

The trainer checks MIDI receipt times before grading an attack on a completed group. A positive timestamp no more than 200 ms old can run that group's pending transition once, through the same cursor, PDF and scroll callback as the timer. Wait requires at least 10 ms between the completing attack and the new one. Follow requires the attack to be at or past the scheduled deadline and the audio clock to have reached it. A partial group, a loop hold or the end of the score cannot be advanced this way. The trainer neither searches ahead for a matching pitch nor grants credit for the transition. The new attack goes through ordinary matching.

Follow compares the attack timestamp with the target's opening on the same browser clock. A fully reserved chord counts as satisfied when it opens, even if its callback runs late. A late visual cleanup cannot suppress an attack received after that Follow sustain expired. Tone still schedules the accompaniment, clicks and any full interval for a late player. Missing, stale and future timestamps keep the delivery-time behavior. [Regression checks](DEVELOPMENT.md#queued-midi-in-wait-and-follow)

## Repeats, meter, ties, and metronome

The OSMD reader hook preserves a completely blank middle measure as an invisible full-bar rest between two full measures in a simple, steady single-staff part. For a complete D.S. al Coda with matched IDs, a Segno after a full bar belongs to the next bar and To Coda before beat one ends the preceding bar. The hook only aligns the paired boundary case. It leaves offset, complex and partial measures alone. MXL still goes directly to OSMD. Saved bytes and hand assignment use the original source.

For an explicit three-pass repeat with adjacent single-bar endings 1 and 2,3 and a single closing repeat, the trainer uses the first ending's own marker to return immediately on pass one. `engraveScore()` removes the extra jump during layout to avoid printing a new repeat sign. The live iterator must remain stopped if Fine precedes the physical end of the score. OSMD's end-barline drawing can otherwise step backward and resume in a skipped ending. [Regression evidence](DEVELOPMENT.md#playback-order-review)

The trainer reads the OSMD 3 iterator's `CurrentBpm` in quarter notes per minute **before** advancing. During the measure scan, `ScoreTempo` checks it against [numeric instructions in the order played](OSMD3_RESULTS.md#tempo-on-the-played-route). Backward jumps restore the tempo at the original entrance. Forward jumps bypass markings in the skipped passage. The cache uses enrolled time so a seek to a later pass gets the appropriate correction regardless of the previous cursor position.

A positive MusicXML sound tempo wins over a printed metronome mark at the same playback timestamp. Note equations scale the previous numeric rate. A word without a numeric instruction keeps the current rate, initially 120. Where a sound's measure and BPM identify it uniquely, the original MusicXML `time-only` list restricts it to the indicated repeat passes. No source data is rewritten. When no correction is available, `currentStepBpm()` uses the live iterator. Without usable BPM information it falls back to a valid current or preceding measure tempo, then 120.

`syncStepTempo()` applies that rate at load, seek, reset, Play, Resume, count-in, Speed Trainer pass start and each playable step. The trainer multiplies the exact rate by the selected speed. Only the displayed BPM is rounded. Cursor lookahead, LED scans and engraving do not own tempo. A change between iterator steps takes effect at the next step. An already sounding note keeps its attack duration.

OSMD's iterator selects the next written measure and tracks repeat passes. The trainer decides when to expose that destination, using the current tempo, mode, played keys and practice-loop boundaries. Staff feedback consumes the already-selected note group. For example, on a second pass OSMD can correctly skip a first ending, but subtracting the two written timestamps would make the player wait through the skipped music. A six-measure MusicXML probe with a segno at 2, To Coda at 3, D.S. al Coda at 5 and coda at 6 produced visits 1, 2, 3, 4, 5, 2, 3, 6 in the bundled OSMD iterator. Wait for Me graded all eight visits in that order through its normal input path. The [staff feedback browser test](../tests/staff-feedback-review-browser.cjs) includes the fixture. The original bug and examples are recorded in the [repeat timing notes](Repeat%20marker%20delays%20-%20fixes.txt).

The [navigation comparison](../tests/score-navigation-browser.cjs) loads identical MusicXML into a page containing only OSMD and into the trainer in Realtime. Both produced the written order for a backward repeat, alternate endings, D.S. al Coda and D.C. al Fine. The original 1.9.7 baseline matched the official npm build apart from a source-map comment and line endings. The [first Git release](https://github.com/ztbishop/piano-trainer-studio/blob/6012ec5/js/trainer-core.js#L2602-L2623) already called OSMD for the destination and supplied a custom wait on backward jumps. [Commit 5a0fc26](https://github.com/ztbishop/piano-trainer-studio/commit/5a0fc26) added the current-measure remainder rule for both backward jumps and forward ending skips.

`PTTiming.getTraversalBeatsToWait()` uses playable current-measure remainder for backward timestamp movement and jumps over more than one measure. Ordinary progression uses the timestamp difference. `getRemainingMeasureWaitWhole()` prefers actual cached measure length, then nominal meter, then a fallback if data is unavailable. Keep those units distinct.

At the end of the score, the iterator has no next event for computing the wait. `playbackLoop()` uses the written end of the final measure, including the rest of a sustain in another voice. It captures the outgoing note duration as a fallback before OSMD clears the entries. The [final-measure checks](DEVELOPMENT.md#simulated-devices-and-final-measures) cover both a shorter last note and a rest.

`rebuildMeasureTimingCache()` derives event starts and observed next starts while traversing the score, with meter fallback. Pickup measures, long rests, repeat topology, and empty measures require real-score tests; nominal meter alone is insufficient.

`getCombinedTieLength()` follows the current note's successor in OSMD's ordered shared `NoteTie.Notes` array, with explicit next-note links as a fallback. It sums each visited same-pitch segment once, stops at a pitch mismatch and guards against cycles. Real bundled scores confirmed the former helper returned to the start after two segments, truncating longer ties. The fix changes only traversal, not cursor advancement or scheduling policy.

By default, score playback retains 90% of the calculated duration at the attack's effective tempo, and visual sustain retains 85% (including Wait's musical end timestamp). Optional [expressive playback](MIDI_AUDIO_LED.md#optional-expressive-score-playback) shortens untied staccato output. The [written sustain pedal](MIDI_AUDIO_LED.md#written-sustain-pedal) can delay release after the normal or combined tie duration has been calculated. Visual sustains and traversal timing keep their existing factors. Continuation notes still require no new attack and create no fresh sustain marker. Ties crossing tempo changes, structural jumps and loop boundaries retain existing behavior; the tie fix does not introduce tempo integration across segments or change pause/reset cleanup. See [real-score regression checks](DEVELOPMENT.md#multi-segment-tie-checks) and the [fix evidence](CHANGELOG.md#2026-10-30--multi-segment-tie-duration-no-application-release).

Realtime and Follow schedule local clicks, MIDI channel 10 clicks and the Tempo pulse from beat positions in the current playback interval. The beat offset and interval length are both measured in whole notes. Their ratio determines when a beat falls within the available seconds, including during a sustained note or rest. The next interval owns any beat exactly at its start.

The count-in uses the upcoming step's tempo and one click per written beat in Realtime and Follow. At 120 quarter notes per minute, 6/8 means six clicks spaced 250 ms apart. All three modes use the meter numerator for the count and share the same immediate local audio time. [Metronome timing](DEVELOPMENT.md#metronome-timing)

Wait uses an independent quarter-note pulse for the count-in and ongoing click. Opening a score or entering Wait captures the starting tempo and selected speed. Editing BPM sets the exact click rate. Editing speed uses that starting tempo as its reference. Input, rests, changes of written tempo, repeats and seeks leave the setting alone. The tempo field and session summary show the click rate while `baseBpm` still tracks the score for musical durations. Pause silences the click and Resume keeps the setting. A loop count-in takes over any pulse due within 50 ms of its first beat, preventing two simultaneous clicks. Leaving Wait restores the score tempo at the selected speed. The Wait setting is session-only.

## Stop/reset boundaries and verification

Pause stops transport/metronome work, releases audio voices, sends output sustain-off/all-notes-off/all-sound-off, clears transient matching state, and clears hardware guidance. Reset additionally clears scores/feedback and moves to score/loop start.

The keyboard paints a chord together when the target opens. Moving those notes to the sustain list preserves that frame. A repeated pitch from an earlier measure retains the 35 ms retrigger gap. Visual timers remove themselves from `activeTimeouts` when they fire. Pause clears this list, outstanding sustains and the WLED frame so later animation frames cannot reissue the paused chord.

Playback/count-in timeouts, empty-event animation frames, score-note releases and delayed MIDI metronome attacks use a separate run-owned cancellation pipeline in core. Pause, reset, score load and active/pending-start mode changes invalidate the run and clear queued continuations. Guards also reject callbacks already dispatched from a previous run. Loop count-in stays within the current run. Async toolbar startup ignores superseded audio/fullscreen completion and prevents duplicate pending starts. Deferred sampled score audio carries its run identity. Short MIDI metronome note-offs retain their captured output and complete so channel-10 clicks are released. Live monitoring and device-switch identity remain separate. See `tests/playback-lifecycle.cjs` and the [change record](CHANGELOG.md#2026-10-20-playback-callback-ownership-no-application-release) for actual coverage and pending acceptance.

Run [transport recovery](../tests/transport-recovery-browser.cjs) in isolated Chrome against the local app to check replay, loop edits and final-chord pause/resume in all three modes. [Guidance checks](../tests/transport-guidance.cjs) capture MIDI lighting messages and WLED frames with simulated timers. Physical strip output and audible timing need separate checks.

Use the [development matrix](DEVELOPMENT.md) for mode, repeat, loop, tie, early-input, and pause/restart tests. The [dated review](CODE_REVIEW_2026-10-20.md) distinguishes isolated reproductions from pending browser/hardware checks.
