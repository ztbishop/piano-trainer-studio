# OSMD 3 evaluation and adoption

On December 16, 2026, `main` incorporated `codex/osmd3` through `aad0ea4` for v1.63. The [regression plan](FEEDBACK_AND_OSMD_PLAN.md) lists the protected cases and commands.

## Decisions and next checks

- **Renderer** — The trainer uses the [unmodified OSMD 3.0.0 bundle](VENDOR_INVENTORY.md#engraving-notices). Dense rendering improved in the [paired tests](#rendering-and-heap). The [shared-pitch study](#same-pitch-grading) explains how corrected head positions can change staff priority.
- **Tempo** — The trainer reads [iterator tempo](#iterator-tempo-trial), checks numeric markings against [the played route](#tempo-on-the-played-route) and retains control of beat calculations, input gates and the step cursor. [Wait's metronome](#wait-metronome) keeps the player's setting.
- **Feedback** — The existing engine places markers on [indexed SVG heads](#indexed-marker-trial) and retains the original positions for matching and fallback. There is no player-facing switch.
- **Rest durations** — The [XML reading hook](#hidden-rest-timing-in-practice) corrects early entries after verified oversized hidden rests. Four individual rest lengths in Mozart still differ in the strict audit. All onsets matched. [Check for a native fix](DEVELOPMENT.md#oversized-rest-investigation) before each OSMD update.
- **Input** — Each [early reservation](#single-credit-for-early-input) credits one target. A shared piano target keeps every distinct marker. [Wait and Follow](#queued-input-in-wait-and-follow) can complete a due transition before grading a queued MIDI attack. The [frame investigation](#animation-gaps-during-practice) found no persistent cursor freeze in uninterrupted runs.
- **Next** — Check pass-specific tempos, nested repeats, the original trill example and the historical Chopin edition. Verify audible timing, physical piano and LED response and visible feedback on desktop and tablet. See [open work](TODO.md#after-the-next-release).

**Reading the comparisons.** The study began December 15, 2026. The entries below retain the build names used in each run. Historical `main` refers to `fef11d4` with OSMD 1.9.7. The original release control was [v1.62-rc.1](#builds-and-method). Results below the indexed marker trial describe the initial renderer evaluation through `aa0a965` unless marked otherwise.

## Animation gaps during practice

December 16, 2026. Compared `main` at `fef11d4` with `codex/osmd3` at `f37cb3e`. **No evidence of an OSMD 3 regression that warrants changing practice timing.** A real half-second drawing pause in the foreground would be visible. At 180 BPM six sixteenth-note positions can pass in that time. The [earlier gaps](#queued-input-in-wait-and-follow) came from frame timestamps alone. The old logs cannot establish whether the score was being drawn, or what caused each gap.

**Uninterrupted trials.** One disposable Chrome 159 instance at a time on Windows, 1280 × 820, muted audio, simulated MIDI, notation and feedback on. In each of four configurations ran fixed Wait at 180 BPM, cued Follow at 120 BPM, heavy-error Realtime at 180 BPM and one 64-bar Enhanced monitoring pass with an error every 100 ms. The Enhanced run used a local single-pass copy of [the session test](../tests/osmd-session-browser.cjs) with the same callback probe. The [latency driver](DEVELOPMENT.md#animation-frame-diagnostics) used 64 bars for Wait and Realtime and 12 bars for Follow. Follow and Realtime also recorded renderer and compositor timing. The probe excludes the last partial interval and end review.

| Build and Chrome mode | Measured targets | Targets without a callback | Without green at a callback | Longest callback interval | Highest per-run input-to-callback p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| main headless | 3,260 | 0 | 0 | 79.3 ms | 9.2 ms |
| main windowed | 3,260 | 0 | 0 | 48.1 ms | 12.1 ms |
| OSMD 3 headless | 3,260 | 0 | 0 | 42.4 ms | 10.6 ms |
| OSMD 3 windowed | 3,260 | 0 | 1 | 52.3 ms | 11.4 ms |

All sixteen runs finished with the intended grades. Across 1,189 seconds of measured practice, only two callback intervals exceeded 50 ms and neither contained a simulated attack. The 79.3 ms gap stayed on target 801. The 52.3 ms gap spanned the first target change. Chrome reported no main-thread long tasks in those active windows. In the eight traced runs the largest renderer draw interval was 66 ms. A draw is only necessary when something changes.

One windowed OSMD 3 Wait target had no callback with a green marker attached. Wait normally clears green feedback at the next target after a 10 ms delay. A very short flash can disappear between frames even during successful practice. The callback samples cannot prove which pixels a player saw. Physical display latency, lower-refresh screens, tablets, audio and LEDs were not measured.

**Controls.** In both Chrome modes a simple moving block on a local page without the trainer showed a 317–342 ms callback gap when another test tab was brought forward for 600 ms. Timers continued. A deliberate 180 ms main-thread stall stopped both the drawing and the timer and registered as a long task.

Repeated the [800 ms test tab switch](DEVELOPMENT.md#animation-frame-diagnostics) during a 10-bar Realtime run at 180 BPM on both builds and in both Chrome modes. The callback gaps were 717–749 ms, with matching renderer draw gaps of 718–749 ms. No draws were recorded in the middle of those gaps. Each run missed eight intermediate target positions at frame callbacks while 8–9 MIDI groups arrived with at most 0.5 ms delivery delay. Grades stayed correct. Playwright still reported the practice page as focused and visible. A focus flag alone cannot rule out this effect.

This reproduces the pattern of a long visual pause with responsive MIDI. The original tests did not deliberately switch tabs and their exact cause remains unconfirmed. If this recurs on a visible device, capture the screen alongside independently timed MIDI and compare target, draw, input and long-task timings before changing the scheduler.

## Queued input in Wait and Follow

December 16, 2026. Reproduced the delivery problems on `1151821` and tested the change on `codex/osmd3` against `main` at `fef11d4`. The [mode rules](PRACTICE_ENGINE.md#queued-midi-in-wait-and-follow) keep the original grading targets, early reservation limit, 10 ms Wait handoff, Follow threshold and loop holds. The trainer can now finish a due transition once before matching a fresh timestamped press. The change is in the trainer. No OSMD, Realtime scheduling or engraving change.

**Controlled reproductions.** [Run the tests](DEVELOPMENT.md#queued-midi-in-wait-and-follow). Times below are simulated MIDI receipt times and browser measurements.

| Scenario | Before | After |
| --- | --- | --- |
| Wait, two chords stamped 83.3 ms apart, delivered together | 3 correct, 3 wrong | 6 correct, 0 wrong, advanced exactly twice |
| Follow, 125 ms step, attack at +25 ms processed around +90 ms | Deadline moved by 88 ms | No shift |
| Follow, early reservation already complete at opening, callback held 260 ms | 500 ms deadline moved to 760 ms | Kept 500 ms, including at a loop boundary |
| Follow, three chords across a 210 ms stall | 4 correct, 1 wrong, waiting on third chord | 6 correct, 0 wrong, ready for fourth chord |

The first Follow revision still lost one note in the three-chord test. A visual sustain had expired but its cleanup timer could not run during the stall. The attack timestamp now distinguishes that case from a still-active sustain. The tests also cover two chords delivered after the first deadline, genuinely late Follow playing, simultaneous and 5 ms Wait inputs, partial chords, invalid or absent timestamps, a wrong pitch and cancelled transitions. In two repetitions of the original one-bar Wait probe, main required a replay of the sixth chord and finished with 48 correct and 3 wrong. The branch handled the same 83.3 ms timestamps delivered 0.3–0.4 ms apart without a replay, scoring 48/0 both times. Normally spaced controls also scored 48/0.

**Repeated [MIDI matrix](#independent-midi-clock).** Same settings and trial counts as below. Ran one Chrome instance at a time. Main ran the first four Wait and Follow cases before the updated branch. The remaining pairs alternated order. All 28 trials finished.

| Runs per build | main | Updated branch |
| --- | --- | --- |
| Wait, two fixed and one cued | 3,072 correct and 1 deliberate error each | Same |
| Follow, four fixed and one cued | 384 correct and 1 deliberate error each | Same |
| Realtime, six fixed including two heavy | 18,432 correct and 2,052 deliberate errors | 18,429 correct, 2,052 deliberate errors and 3 misses |

There were no uncredited on-time Realtime attacks. In one heavy run the worker sent group 675 in measure 43 on the branch 65.7 ms behind schedule, 7.2 ms past the deadline. Delivery took 5.8 ms. One fixed Follow control adjusted its deadline by 51.3 ms and retained every credit. None of the five branch Follow runs adjusted the clock. Both builds passed all Wait and Follow benchmark trials this time. The original incomplete runs lacked enough trace detail to attribute them solely to the reproduced defects.

**Repeated [sustained sessions](#reusing-the-same-page).** Main ran first. Each build retained one page and one loaded score with Enhanced monitoring over six passes. All 18,432 required notes and 6,144 deliberate errors per build were counted. Live feedback peaked at 35, all 1,024 mistakes per pass appeared in review and every reset cleared the checked state.

| Metric | main | Updated branch |
| --- | ---: | ---: |
| Active practice | 624.3 s | 628.6 s |
| Chord handling p95, first quarter of pass 1 → last quarter of pass 6 | 2.4 → 1.9 ms | 3.0 → 2.7 ms |
| JS heap after resets 2 and 6 | 27.46 → 27.19 MiB | 29.91 → 29.39 MiB |
| DOM nodes after every reset | 26,649 | 18,408 |
| Largest interval between input groups, 100 ms target | 152.6 ms | 113.5 ms |
| Frame gaps over 50 ms / largest gap | 8 / 1,019.8 ms | 7 / 503.0 ms |

There was no progressive slowdown or accumulating feedback in these sessions. Frame gaps remain a risk. In the main pass with the longest gap, input groups were at most 114.2 ms apart. On the branch the initial fixed Wait and cued Follow trials also recorded 503.4 and 492 ms frame gaps with maximum MIDI delivery times of 3.4 and 0.4 ms. Check visible response on actual hardware. Chrome frame callbacks do not establish display latency or physical key timing. Retained JS heap excludes total process and GPU memory.

**Mozart and regressions.** Replayed the pre-change K.397 Wait trace. Its output matched byte for byte across 1,610 correct inputs, 1,099 steps, 126 visits, three jumps and pause/resume. Realtime measure 34 took 6.340 s. Printed 44 scored 46/46 in Wait and Realtime and 30/30 right hand in Follow. Independent XML checks for 44, X2 and 87 scored 139/139 in Realtime with a 3.000 s final window in 87. The four previously documented rest lengths were left alone. Both passage checks reported zero flagged placements and restored all 447 beam paths.

All 25 Node suites passed. Browser checks included shared and independent pitches, the Wait metronome, tempo routes and seeks, navigation, interrupted loop chords, count-in, transport recovery, split PDF practice, tracking history, live monitoring, hand assignments, ornaments, TAB, hidden notes, markers, beams, scrolling, speed training and simulated WLED. Both builds passed the timestamped Realtime stall checks and ordinary repeat study. The branch also passed the slow first ending in all modes. Realtime reached the repeat in 627.8 ms and the ending skip in 509.0 ms against 625 and 500 ms. Main again failed to restore 120 BPM after 96.

Three render trials per build retained all 243 Musette and 4,800 dense-study heads across six zooms each. Dense median initial and zoom render times were 1,350 and 1,371.5 ms on main, 456 and 271 ms on the branch. Musette medians were 198 and 136 ms on main, 148 and 52 ms on the branch. Physical MIDI, audio output, LEDs, tablets and multi-hour sessions remain unverified.

## Sustained practice comparison

December 16, 2026. Tested `main` at `fef11d4` (OSMD 1.9.7) against `codex/osmd3` at `887c247` (3.0.0 including the early credit correction). The same test driver used two separate local origins, one at a time, in disposable Chrome 159.0.8154.59 profiles on Windows at 1280 × 820. Notation view, Debug off, muted output and simulated MIDI through the registered input handler. Both builds include the trainer, feedback, audio and cursor code. These comparisons cannot isolate the renderer or measure physical latency.

### Reusing the same page

Ran [six passes](DEVELOPMENT.md#sustained-practice-on-one-page) on each build, candidate first. One load of 64 measures, 1,024 three-note chords per pass, an extra wrong note on every chord, live input monitoring and all four Enhanced Salamander layers. The player targeted 100 ms between chords and waited for each new Wait for Me group. This catches accumulation and incorrect grading on open targets. A late page can hold the player back.

| Per build | main | OSMD 3 |
| --- | ---: | ---: |
| Active time across six passes | 10 min 22 s | 10 min 20 s |
| Required notes credited / deliberate errors counted | 18,432 / 6,144 | 18,432 / 6,144 |
| Peak live markers / red review markers per pass | 35 / 1,024 | 35 / 1,024 |
| Chord handling p95, first quarter of pass 1 → last quarter of pass 6 | 5.5 → 3.1 ms | 4.3 → 4.6 ms |
| Slowest single chord handler | 29.1 ms | 47.3 ms |
| Actual chord spacing p95 across passes | 106.2–108.3 ms | 105.3–106.9 ms |
| Frame gap p95 across passes | 8.5–25 ms | 8.6–8.7 ms |
| Gaps over 50 ms / longest gap | 4 / 133.2 ms | 6 / 141.6 ms |
| JS heap after loading, before play | 24.68 MiB | 26.24 MiB |
| JS heap after each reset, MiB | 27.33, 27.44, 26.96, 27.02, 27.13, 27.16 | 30.02, 29.32, 29.43, 29.49, 29.59, 29.57 |
| DOM nodes after every reset | 26,649 | 18,408 |
| JS listeners after reset, range | 813–829 | 817–841 |

All 12 resets cleared grades, live marks, review history, held and monitored notes, piano voices, reservations, tracked timeouts and visual sustains. Both builds kept their post-reset node counts flat. The candidate retained 2.41 MiB more JS heap on the final reset with about 31% fewer nodes. Chrome's backing storage estimate stayed near 192 MiB on each. Samples followed a 1.2 s idle period and forced collection at load, review and reset. The counters cover different resources and cannot establish total process, sample or GPU memory.

There was no progressive slowdown across these passes. OSMD 3 had a slower final quarter than main and some isolated long frames. The longest candidate frame gap was on pass four and the slowest chord on pass one. Frame gaps cover active practice up to the last attack, excluding the switch to full review. The measurement stops at the browser and does not time the physical display or speakers.

### Independent MIDI clock

Used [the latency test](DEVELOPMENT.md#midi-grading-latency-benchmark) on fresh pages with Standard piano. Alternated build order, including the normal Realtime and fixed Wait and Follow reruns. Realtime and Wait used `64 180` (1,024 groups at 83.3 ms). Follow used `12 120` with two required notes per group and bass accompaniment. All trials added one deliberate wrong key except the heavy runs with one per group. Results include incomplete runs.

| Trial | main correct / wrong | OSMD 3 correct / wrong |
| --- | --- | --- |
| Realtime, feedback on, two trials | 3,072 / 1 both | 3,066 / 7 then 3,072 / 1 |
| Realtime, feedback off, two trials | 3,063 / 10 then 3,072 / 1 | 3,072 / 1 both |
| Realtime, heavy feedback, two trials | 3,069 / 1,027 both | 3,066 / 1,030 then 3,072 / 1,024 |
| Wait fixed, two trials | 3,048 / 23 incomplete then 3,072 / 1 | 3,048 / 23 incomplete then 3,072 / 1 |
| Wait cued | 3,072 / 1 | 3,072 / 1 |
| Follow fixed, four trials | 384 / 1 all four | 376 / 7 incomplete then 384 / 1 three times |
| Follow cued | 384 / 1 | 384 / 1 |

**Realtime.** All twelve runs opened every group and finished. Main missed five of 6,144 chords, OSMD 3 four of 6,144. Every uncredited pitch belonged to a complete chord sent after its deadline, by 6.8–61.5 ms on main and 9.1–94.3 ms on OSMD 3. There were no uncredited on-time pitches in these traces. Late sends occurred with feedback both enabled and disabled across the comparison. This does not identify the cause of worker delays or exclude contention from page work. Last target opening relative to the initial grid ranged from −2.8 to +10.3 ms on main and −7.6 to +14.9 ms on OSMD 3. The slowest heavy-run frame gaps reached 83.4 and 125.1 ms respectively. Three extra red markers per missed chord could temporarily raise the live red count above 32.

**Wait.** Both initial fixed trials were still waiting for target 1,017 when the player ran out of input. The first unexpected grade was for zero-based group 134 on main and 200 on the candidate, both delivered while the preceding group was current. Both fixed reruns and both cued runs completed. A separate local probe reproduced the queued-input problem on both builds. Use one bar from `makeScore(1,180)`, both hands, feedback on. Play four groups normally. Send the fifth and sixth chords (including key-ups) in the same task with attack timestamps 83.3 ms apart and release timestamps 20 ms after each attack. The second chord arrived 0.3–0.4 ms after the first while the old target was still current, before the 10 ms Wait advance in `checkWaitModeAdvance`. Twice per build the second chord received three wrong grades. Replaying it on the new target allowed completion with 48 correct and three wrong. Two normally spaced controls per build scored 48/0. This identifies a shared timing risk. The original long trials lack the preceding event spacing needed to prove the same cause.

**Follow.** One candidate run shifted the Follow clock three times by a combined 538.7 ms. The first input ahead of the target was group 33 and the first unexpected wrong grade was at 80. The fixed player ended four chords short. All three alternating reruns passed. In one, a 51.3 ms adjustment left 101 groups arriving ahead of the target and all received credit. Main finished all four fixed runs without an adjustment. Cued Follow completed on both builds with one 79.3 ms adjustment on OSMD 3. The trainer deliberately adjusts its schedule for late hits. Keep the incomplete case open until independently timestamped input can separate host delays from changes in the trainer or renderer.

The [benchmark](../tests/practice-latency-browser.cjs) now reports the spacing before the first input outside its target and the first unexpected wrong grade. This is post-processing of the captured trace. The original incomplete trials predate those fields.

### Rendering and structural timing

On both builds the [stall test](../tests/realtime-midi-stall-browser.cjs) recovered two on-time presses delivered after a 150 ms main-thread stall and retained the misses for late, unstamped and expired input. The [repeat test](../tests/osmd-repeat-timing-browser.cjs) passed in Realtime, Wait and Follow on both builds. The candidate's Realtime target intervals were 503.4 and 496.3 ms for the two 500 ms jumps. With `--slow-ending` main failed the return tempo check at 96 instead of 120 BPM. The candidate passed all three modes, taking 624.0 and 502.7 ms for the 625 and 500 ms Realtime jumps. These are browser timings. Audible output and physical MIDI still need direct checks.

Three [render trials](../tests/osmd-render-browser.cjs) per build and score, each with six zooms. Medians use three initial renders, all 18 zoom renders and three post-zoom JS heap deltas from the ready page. The initial render measures the renderer call within loading. Results vary with machine load.

| Score | Build | Initial render | Zoom render | SVG descendants at load | JS heap change |
| --- | --- | ---: | ---: | ---: | ---: |
| Musette, 243 heads | main | 188 ms | 122.5 ms | 2,849 | +6.88 MiB |
| Musette | OSMD 3 | 110 ms | 50 ms | 2,219 | +8.93 MiB |
| 100 measures, 4,800 heads | main | 1,270 ms | 1,163 ms | 35,076 | +29.63 MiB |
| 100 measures | OSMD 3 | 311 ms | 228.5 ms | 20,876 | +29.40 MiB |

All head counts survived every zoom. Dense initial renders ranged from 1,228–1,427 ms on main and 295–602 ms on OSMD 3. The speed improvement was clear on these scores. Retained JS heap was similar on the dense study and higher on Musette.

## Single credit for early input

December 16, 2026. Compared with `75bb201` on this branch and `fef11d4` on main. The [expected-note builder](../js/feedback-engine.js) now consumes a valid pitch reservation immediately after selecting one target. The preview's staff takes priority if still present, including a staff represented by a shared target. The existing grouping, direct matching, eligibility windows and playback clock are unchanged. The trainer continues to hold one pending reservation per pitch.

**Simulated MIDI.** Replayed 38 generated cases on each build. Main reproduced all six duplicate credits. The candidate changed those six and matched the other 32. The cases covered plain and shifted chords, held and released input, one or both hands, separate parts and two staves assigned to one hand. On the candidate early input arrived 260–473 ms before the target.

| Scenario | Verified result on the candidate |
| --- | --- |
| Realtime, independent targets | One held early A4 credits one target. A fresh press earns the other credit. Leaving the second unplayed adds one miss and a red marker on that staff. |
| Follow, both staves assigned to the practiced hand | A released early tap credits one target. Follow waits and accepts a fresh A4 for the other. |
| Shared piano pitch, opposing hands | One credit lights both distinct heads. An omitted pitch costs one miss. Either hand alone still gets its own target. |

The [browser comparison](DEVELOPMENT.md#same-pitch-comparison) now enforces single credit by default on the candidate. The 216 cases per layout at 75%, 100% and 125% retained the [previous staff-priority results](#same-pitch-grading). The [Node regression](../tests/unison-feedback.cjs) also checks one history entry per credit, distinct pitches in a chord, future inputs and a three-staff case with the reserved staff represented by a merged piano target.

**Mozart.** The full Wait trace matched the previous one byte for byte. All 1,610 inputs scored correctly across 1,099 steps and 126 visits, including the 15 shared-note visits, all three jumps and pause/resume. Independent XML pitches scored 139/139 in Realtime across 44, X2 and 87. Printed 44 also scored 46/46 in Wait and 30/30 right hand in Follow. Realtime 34 took 6.348 s and the last window in 87 remained 3.000 s. The [four individual rest lengths](#hidden-rest-timing-in-practice) remain as documented. Physical input, listening, LEDs, tablet and multi-hour sessions remain unverified.

**Other checks.** The 24-score scan retained all onsets and valid rates across 1,874 steps. The Mozart passage checks found no flagged markers and restored all 447 beam paths after reflow. All 20 Node suites passed. Browser checks covered hidden notes, TAB, ornaments, indexed markers, beams, live input, hand selection, navigation, interrupted partial chords and timestamped MIDI during a stall. Cached upgrades from v1.61 and v1.62-rc.1 preserved the score, PDF markings, hands, routing and calibration. The long stress matrix was not repeated.

## Same-pitch grading

December 16, 2026. Compared `main` at `fef11d4` (1.9.7) and `codex/osmd3` at `100a876` (3.0.0). [Repeat the browser study](DEVELOPMENT.md#same-pitch-comparison). No app or vendor changes.

**What one A4 press does.** In the generated example the upper staff has a double-dotted A4/B4 chord and the lower staff an A4. Both hands are active. The screenshots show one simulated MIDI press in Wait for Me, before playing B4.

![Wait for Me after one A4. Separate parts give one green marker on different staves in each build. A shared piano part marks both A4 heads with one credit.](diagnostics/osmd3/A4-comparison.png)

| Score assignment | Result on both builds |
| --- | --- |
| One piano, opposing hands | A4 gives one credit and marks both staves. Omitting it gives one miss and two review marks. Either hand alone requires only its own notes. |
| Two voices on one staff with one hand | A4 has two sources and gives one credit. |
| Two separate parts, or two ordinary staves assigned to the same hand | Two independent A4 targets. Wait still expects a second press after A4 and B4. Realtime counts two correct and one missed if only one A4 and B4 are played. |

**Which staff gets the first credit.** The trainer ranks unhit targets of that pitch by the horizontal distance of their original matching anchors from the cursor. On 1.9.7 the upper A4 anchor in this example lands on the shifted B4, about 11.27 SVG units right and 5 above the A head. The lower A4 wins. On 3.0.0 both A4 anchors line up, so entry order gives the upper A4 first credit. Paused review marks the other staff. The score totals agree. The indexed feedback display does not decide priority. Restoring the old result would reproduce a misplaced anchor.

**Extent.** Chrome at 1,100 × 900. At each zoom the sweep checked 216 written combinations as separate parts and the same 216 as a two-staff piano. It varied pitch, plain or dotted rhythm, stem direction, chord staff and which member of a second was doubled. The ordinary unison controls contained no chord. Replacing only the renderer in a disposable branch page with the archived 1.9.7 bundle reproduced the control's choices.

| Zoom | First staff changed across builds, separate parts | First staff changed, piano |
| --- | ---: | ---: |
| 75% | 10 / 216 | 0 / 216 |
| 100% | 12 / 216 | 0 / 216 |
| 125% | 12 / 216 | 0 / 216 |

All changes were from staff 2 to 1 on D4, F4, A4 or C5 in dotted seconds on the upper staff. Each involved a 1.9.7 matching anchor more than one SVG unit from its indexed head. No primary anchor tested on 3.0.0 exceeded that tolerance. Neither grouping nor the number of required presses changed. These are generated cases, not estimates of frequency in published music.

**Real files.** An independent XML scan of the 24 scores found 23 playable same-pitch pairs at written onsets, all on the same staff within one part. Mozart contributed 14, Voice layers eight and Expressive unison one. The full Wait traces on both builds credited each of Mozart's 15 visits once, including A4 in printed 27 and both visits to 62. The generated studies supply the cross-staff and separate-part coverage absent from this corpus.

**Reproduced on both builds.** A single early Realtime key held into an event can earn two credits when independent targets share the pitch. A released Follow tap also does this when both are assigned to the practiced hand. The same problem occurs without the shifted chord. A separate 76-run input study confirmed normal single-hand filtering, held versus released input and the same-hand case across both builds. Physical MIDI timing was not tested.

At the time of this study the expected-note builder checked the same pitch reservation for each target and removed it only after that pass. The [subsequent fix](#single-credit-for-early-input) leaves separate parts independent and keeps the renderer unchanged.

## Hidden rest timing in practice

December 16, 2026. Compared the app at `9b84f50`, its optional test hook and the enabled [renderer hook](RENDERING_AND_TRANSPOSE.md#hidden-rests-in-extended-measures) in isolated Chrome profiles. The app now supplies the hook for ordinary practice. It requires a named voice and independent pitched music to confirm the length of an extended measure. OSMD, stored scores, grading, timing and cursor code are unchanged.

**Mozart K.397.** All 13 bass sixteenths in printed 44 now follow the preceding run. The first B♭3 starts 8½ quarter beats into the measure. At 160 BPM the written delay is 3.1875 s, up from the former 1.6875 s. An independent simulated MIDI run using the XML pitches measured 3.190 s in Realtime and 3.186 s in Follow. Realtime and Wait each scored 46/46. Follow scored 30/30 with the right hand selected. The whole bar took 4.415 s against 4.406 s written.

**Full replay.** Wait credited 1,610 inputs with zero wrong across 1,036 groups, 1,099 steps, 126 visits and three jumps. Pause and resume preserved credit. The trace was byte-identical to the guarded trial. The [tempo audit](../tests/osmd-tempo-audit-browser.cjs) found no invalid rates in 1,874 steps across 24 scores. Mozart 34 took 6.343 s against 6.341 s written. Internal measures 46, 79 and 80 kept their tempo changes. Both repeat and alternate-ending studies, including the slower ending, passed in all three modes.

**Other scores.** The active hook matched the trial on all 24 scores. At 1,100 px and 100% zoom the five demos and 18 other fixtures also matched the previous default in timing, pitch, staff, voice, visibility, hand identity, notehead placement and engraving paths. These 23 scores cover 131 measures, 775 visited steps, 935 heads and 119 beam paths. Mozart supplied every hidden rest in the sample. More independent editions are needed.

**Onsets and lengths.** The [onset audit](../tests/osmd-onset-audit-browser.cjs) found no early, late, missing or extra entries across 242 measures, 2,463 nongrace pitches and 297 rests. All 18 early entries from the [original investigation](#mozart-44-and-oversized-rests) were resolved. All 23 other scores passed the strict audit. Mozart still fails the individual length comparison on four rests.

| Mozart rest | Written → read in quarter beats | Explanation |
| --- | --- | --- |
| 44 hidden | 8 → 4 | A forward carries the other four beats |
| X2 terminal hidden | 9.625 → 4 | Native cap remains, no later entry in that stream |
| 87 hidden | 4 → 2 | A forward carries the other two beats |
| 87 visible fermata | 4 → 2 | Native cap remains, now starts at the written time |

**Engraving.** Mozart retained all 111 bar starts and durations, 1,831 noteheads and 447 beams. Spacing changed in 44 and 87, including 31 beam shapes. At 1,100 px some later systems moved up 22–26 SVG units. No material note or beam movement relative to their systems appeared elsewhere. In the two affected bars all 93 targets per color passed across six layouts. All 447 beam paths returned exactly after zoom and resize.

**Compatibility.** Both pinned builds passed 21 [paired duration studies](../tests/osmd-duration-cases-browser.cjs) each. Nine qualifying cases recovered their written entrances, 12 controls stayed unchanged and eight additional ambiguous inputs passed through intact. The [round-trip check](../tests/osmd-rest-roundtrip-browser.cjs) preserved source data, hands, saved PDF boxes and the 13 corrected onsets after backup import, transposition up two semitones, reset and reopen. The PDF was a mapping fixture. Real printed alignment, other exporters, listening, physical MIDI, LEDs and tablet acceptance remain open.

**Additional regressions.** The 19 Node suites, seven browser diagnostics, hidden-note, marker, beam, transposition, credit, ornament, file-drop, cross-staff, PDF, tempo, Wait click and cache upgrade checks passed. Cached upgrades started from v1.61 and v1.62-rc.1. A dense render sample kept all 4,800 heads with a 367 ms render and 29.33 MiB JS heap increase. This sample cannot establish a speed change. The long-session stress matrix was not repeated.

**On upgrades.** Follow the [native reader comparison](DEVELOPMENT.md#oversized-rest-investigation) even when the app appears correct. A separate test using an equivalent forward as a changed input verified that the comparison warns when native and corrected entrances both become 408 divisions. The original investigation and test-only trial below predate activation.

## Mozart 44 and oversized rests

December 16, 2026, baseline `ac9dd68`. **Keep OSMD unmodified.** Printed measure 44 is internal measure 45. The first B♭3 in voice 5 arrives four quarter notes early, causing 13 sixteenths to overlap the preceding run. The first three notes moving onto the lower staff are still in voice 1. Staff alone cannot identify this entrance.

### Cause and extent

The [OSMD 3 reader](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/3.0.0/src/MusicalScore/ScoreIO/InstrumentReader.ts#L338-L354) shortens a rest exceeding the active meter. The comment describes an exporter that gives full-bar rests in 2/4 a whole-note duration. The condition also catches valid long rests within irregular bars. The error exists in the source columns **before engraving**. The trainer follows those columns correctly.

Both written voices span 564 divisions at 48 divisions per quarter, despite the prevailing 4/4. After the backup, voice 5 starts with a hidden breve and a hidden eighth. The opening rest alone spans eight beats.

| Reading | Leading durations | B♭3 start | Time at 160 BPM | Attack groups in bar |
| --- | --- | ---: | ---: | ---: |
| Original XML | 384 + 24 | 408 | 3.1875 s | 46 |
| OSMD 1.9.7 and 3.0.0 | 192 + 24 | 216 | 1.6875 s | 33 |
| Spacing trial | 192 + 192 forward + 24 | 408 | 3.1875 s | 46 |

The [raw comparison](../tests/osmd-duration-cases-browser.cjs) exercised 21 cases per build before and after rendering. The same 13 were shortened on each. Visible rests, hidden rests, dots, missing types and rests without a preceding backup reproduced it. In 2/4 even a whole rest can lose two beats. Hidden and visible **pitched** breves kept their written duration. Two whole rests in 4/4, an equivalent forward and a breve within 8/4 also kept time.

The [independent onset scan](../tests/osmd-onset-audit-browser.cjs) read XML durations, backups, forwards and chords, then matched nongrace source entries by part, staff, voice, pitch and occurrence. Five demos, 18 fixtures and Mozart covered 242 written measures, 2,463 pitched notes and 297 rests. All 13 hidden pitches matched. Mozart supplied all 30 hidden rests in this corpus. It was the only file with differences, so this sample cannot estimate prevalence across editions.

| Mozart measure | Shortened rests in quarter beats | Downstream effect |
| --- | --- | --- |
| 44 (internal 45) | Hidden 8 → 4 | One hidden eighth and 13 bass attacks four beats early |
| X2 (internal 46) | Untyped hidden 9.625 → 4 | No displaced attacks after the backup |
| 87 (internal 89) | Hidden 4 → 2 and visible 4 → 2 | Three hidden rests and the visible fermata rest two beats early. No displaced pitches |

A disposable local control bypassed just the cap in memory. All 18 early entries and four duration discrepancies disappeared. No modified OSMD file was saved, shipped or committed. Removing the cap globally could reintroduce the exporter problem.

### Test-only spacing trial

The [prototype at 9b84f50](https://github.com/ztbishop/piano-trainer-studio/blob/9b84f50/tests/osmd-rest-trial.js) used the public [onXMLRead option](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/3.0.0/src/OpenSheetMusicDisplay/OSMDOptions.ts#L240-L241). OSMD received the original MXL and unpacked it. In the test browser only, a plain hidden spacer became a shorter hidden rest plus a [MusicXML forward](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/forward/) on its staff and voice. This preserved the silent onset without adding a second rest step.

The trial requires a simple meter, a complete rewind and streams ending together, including one without oversized rests. It requires a later note or rest in the same voice. Visible, marked full-measure, terminal, annotated and ambiguous cases pass through unchanged. Nine synthetic cases qualified on each unmodified renderer. The trial corrected all nine and left the other 12 untouched.

- **Onsets.** The 24-score trial had zero early, late, missing or extra entries. The strict length comparison still flagged four rests. In 44 and 87 part of the original silence now belongs to the forward. X2's terminal spacer and 87's visible rest still have the native cap. The latter now starts at the right time, though OSMD still centers its whole-rest glyph.
- **Mozart in Chrome.** At 100% speed the bar took 4.411 s before and 4.419 s in the trial against 4.406 s written. A separate simulated MIDI run used the XML pitches directly. Realtime reached B♭3 at 3.191 s and Follow at 3.193 s. Realtime and Wait scored 46/46. Follow scored 30/30 with the right hand selected. Wait advanced on input.
- **Whole file.** The trial scored 1,610 correct and zero wrong in 1,036 attack groups across 1,099 iterator steps. The full trace matched the uncapped control, including tempo, hands, 126 visits, repeats, pause and resume. Grading SHA-256 was `c2df97ee4be588fa072015f0fa2fec4bb471143851bee6801d37dc311b237330`. Reusing the original 1,089-step input script would play the old overlaps.
- **Engraving.** Measures 44 and 87 showed 93 markers per color with no missing or displaced heads across six layouts. All 447 beam paths returned exactly after resize and zoom. This checks stability within each version. Correcting the timing necessarily changes the printed spacing. The existing hidden-note, tie, repeat, tempo and indexed-marker checks also passed. Audio was muted. Physical MIDI, listening, LED and tablet acceptance remain open.

The [practice checks](#hidden-rest-timing-in-practice) above supersede this trial. There is no player setting.

## Tempo on the played route

December 16, 2026. Compared with `51ee916`. The earlier change fixed the one-tempo-per-measure problem throughout the trainer. Two other problems remained in the [iterator's lookup](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/3.0.0/src/MusicalScore/MusicParts/MusicPartManagerIterator.ts#L597-L630). A lookup by source timestamp can find a marking in an ending the player skipped. A tempo word can produce an estimated BPM even when the file gives no number for it.

[ScoreTempo](../js/score-tempo.js) checks numeric instructions while the existing measure cache walks OSMD's actual route. Playback looks up exceptions at the current visit. There is no extra cursor traversal, playback-time XML parse or change to grading, beam layout or jump duration. [Tempo rules](PRACTICE_ENGINE.md#repeats-meter-ties-and-metronome)

The [six Chrome studies](../tests/osmd-tempo-route-browser.cjs) used independently specified pitches, measure orders and rates. The raw iterator disagreed on 19 of 52 steps. All 52 played rates and reverse seeks now matched. Every Realtime grading window matched the expected duration within 0.01 ms. The simulated MIDI player scored 52 correct and zero wrong in each of Realtime, Wait and Follow. Inputs were cued 32 ms after each step opened, so this checks grading and traversal without measuring independent player drift.

| Study | Raw discrepancy | Verified behavior |
| --- | --- | --- |
| Unmarked second ending | Two steps inherited 82 from the first ending | The second ending and next bar hold 132 until 148 |
| D.S. al Coda | Two steps inherited 164 from skipped music | Restore 132 at the segno and carry 108 into the coda |
| Words and marks | Five steps took word estimates | Start at 120, retain 140 through Adagio, honor an explicit 156 and convert eighth = 161 to 80.5 |
| Coincident marks and offsets | Four steps lost a number to a word | Keep the number in either order, convert a dotted quarter, prefer explicit sound, honor playback offsets |
| Note equation | Four steps used 130 or 260 after Allegro | Double 63 to 126, honor a negative sound offset and read 93.5 without a sound |
| Pass-specific sound | Both 165 and 153 played on both visits | Play 142, 165, 165, 142, 153, 153 |

The [whole-score audit](../tests/osmd-tempo-audit-browser.cjs) covered five demos, 18 fixtures and the owner's Mozart. All 1,864 steps across 302 measure visits kept the rates from `51ee916`. No invalid BPM occurred. The older measure policy differed on 78 steps, three in the tempo study and 75 in Mozart. All 38 numeric positions had a cursor step. Four in Mozart had no fresh playable attack, including both changes in measure 34. Scanning only new key presses would miss these.

The original Mozart MXL took **6.357 s** in measure 34 against 6.341 s written. Internal measures 46, 79 and 80 retained the previous changes. The full simulated Wait replay scored 1,610 correct, zero wrong across 1,089 steps with the [same grading hash](#owners-mozart-k397). Both repeat studies scored 15/15 in Realtime and Wait and 6/6 in Follow. The slow backward jump took 628 ms against 625 ms expected. The forward ending skip took 498.3 ms against 500 ms.

**Regression checks.** All 18 Node suites, seven browser diagnostics, indexed marker and beam checks, metronome, count-in, Speed Trainer, navigation, transport recovery, MIDI stall, practice UI and history tests passed. Both cached upgrades reopened the saved score, companion PDF, markings, hands, routing and calibration. During concurrent testing the practice transfer test twice saw the history loop button disabled immediately after switching scores. The button was enabled on inspection of both builds and the unchanged test passed twice serially. The cause remains unconfirmed. No history or backup logic changed.

**Rendering sample.** In a serial Chrome run Musette rendered in 101 ms with a 36.5 ms median zoom render and 8.93 MiB JS heap increase. The dense score kept all 4,800 heads with a 316 ms render, 205.5 ms median zoom render and 30.90 MiB increase. Individual zooms reached 569 ms. These samples cannot establish a speed change. The earlier long MIDI stress matrix was not repeated for this adjustment. Physical MIDI, listening, LEDs and tablet use remain open.

**Limits.** The [MusicXML pass list](https://www.w3.org/2021/06/musicxml40/musicxml-reference/data-types/time-only/) is applied only when the original partwise XML maps a sound uniquely by measure and BPM. Duplicate values, unavailable source XML and inconsistent measure counts leave the OSMD sound unrestricted. Nested repeat counters still need representative scores. A synthetic playback offset halfway between two steps was flagged and the next step took the new tempo. Existing sustained notes and ties keep their attack duration. No scheduling event was inserted between steps.

### Wait metronome

In the [simulated MIDI study](../tests/osmd-wait-metronome-browser.cjs), the previous code stretched a 500 ms beat to 996 ms after an automatic change. At 120 BPM, channel 10 gaps now measured 481–503 ms during fast playing, a wrong key, silence and score changes to 80.5 and 180. After manually entering 97 BPM, gaps measured 601–623 ms across a repeat, toggling and Resume. Pause and disabling stopped the click. Input credited seven intended notes and one deliberate mistake. The BPM field and practice summary stayed on the selected tempo. Switching back to Realtime restored the score rate at the selected speed.

A loop test exposed coincident Wait and count-in clicks. Tone rejected the second start and stalled the count-in. The count-in now owns that beat while the loop still waits the full final duration. [Deterministic clock tests](../tests/osmd-tempo.cjs) cover a near collision and a longer hold. [Chrome checks](../tests/osmd-tempo-steps-browser.cjs) exercise the handoff with the real synth muted.

## Iterator tempo trial

December 16, 2026. Compared with `3841539` on the same OSMD 3.0.0 build. The [practice engine](PRACTICE_ENGINE.md#repeats-meter-ties-and-metronome) reads the iterator's quarter BPM before advancing. The trainer controls speed, count-in, step timing, repeat waits, grading windows and cursor movement. The indexed marker code and traversal math are unchanged.

### Mozart and transport checks

The original MXL at 100% in Realtime took **31.647 s** in measure 34 immediately before this change. At the written rates, 14 quarters at 160 plus half a quarter at 27.5 take **6.341 s**. The first 55 steps now use 160 and the last uses 27.5. The landing in 35 uses 36.5. This checks time between playback calls, with count-in off and no audio listening.

Replaying the original simulated Wait for Me inputs produced 1,610 correct and zero wrong, with the [same grading hash](#owners-mozart-k397), all 126 visits and all three jumps. Only the BPM field changed in the 1,089-step trace. The differences covered 55 steps in measure 34, 11 in internal 46, seven in internal 79 and two in internal 80. Additional Realtime checks followed the inherited 160 → 100 in internal 46 and the gradual slowdown through 115 → 85.9998 in internal 79–80. This run predates the [correction in printed 44](#hidden-rest-timing-in-practice).

The [tempo study](../tests/fixtures/osmd-tempo-steps.musicxml) failed on the previous build at load, with the base tempo set to 80.5 for an opening 160. At 75% speed, the new Realtime input windows were 500, 250, 496.89, 993.79, 444.44 and 888.89 ms. Play and loop count-ins used 160, seek used the inherited 80.5 and Resume used 180, each scaled once. The study checked the score clicks and the Wait pulse over a loop count-in. A delayed first mark and an entirely unmarked variant kept the trainer's 120 BPM default.

The first implementation restarted the Wait metronome on each automatic change. A pending click could also expire during a loop count-in and leave the next pass silent. [Deterministic tests](../tests/osmd-tempo.cjs) reproduced both cases. The corrected code keeps the pending click through automatic tempo changes and cancels the previous pass's pulse before count-in. Manual changes still restart the Wait clock.

The three post-change runs of Mozart 34 took **6.3496, 6.3457 and 6.3485 s**. The final run was within 8 ms of the written duration.

### Repeat and ending checks

The [repeat test](../tests/osmd-repeat-timing-browser.cjs) used the same pickup, tied notes and unequal voices. Both variants scored 15/15 in Realtime and Wait and 6/6 in Follow. Wait opened targets on input. The table shows the final Realtime intervals in milliseconds. Sampler requests were captured with muted audio.

| Study | Jump | Expected | Target | Cursor | Sampler | MIDI | Click |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 3 → 2 | 500 | 504.5 | 505.7 | 498.7 | 503.8 | 501.3 |
| Original | 2 → 4 | 500 | 508.0 | 501.9 | 509.3 | 507.3 | 509.3 |
| Slow last beat of ending 1 | 3 → 2 | 625 | 617.7 | 618.8 | 610.7 | 617.0 | 621.3 |
| Slow last beat of ending 1 | 2 → 4 | 500 | 490.8 | 486.0 | 490.7 | 490.1 | 490.7 |

At 96 BPM, the backward repeat kept the entire remaining quarter. On the next pass the rate returned to 120, then changed to 150 on the marked second ending. The navigation test also matched the written order for D.S. al Coda and D.C. al Fine.

### Regression and performance results

The 17 previous Node suites, the new tempo suite and seven browser diagnostics passed. During this trial we repeated the [earlier browser coverage](#compatibility-and-coverage), including both backup upgrades. Speed Trainer reached 60, 60, 65, 65, 68 and 68 percent on successive passes with and without count-in. The paired audits preserved 2,023 matching points and displayed positions. The six Mozart layouts still had 99 markers per color and restored all 447 tagged beam paths.

[Render and heap method](#rendering-and-heap). Musette rendered in 114 ms, with a 46 ms median zoom render and 9.11 MiB heap increase. The 4,800-head score rendered in 375 ms with a 217.5 ms median zoom render and 29.33 MiB increase. These are single Chrome samples.

The [same serial MIDI runs](#simulated-midi) used OSMD 3.0.0, Standard piano and fresh profiles. The chord, delivery and frame columns show first → last quarter p95 milliseconds.

| Mode and feedback | Correct / wrong | Chord | Delivery | Frame | Largest frame gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Realtime on | 3072 / 1 | 0.5 → 0.5 | 0.2 → 0.2 | 11.6 → 11.4 | 33.4 |
| Realtime off | 3072 / 1 | 0.3 → 0.3 | 0.3 → 0.3 | 8.3 → 8.2 | 16.8 |
| Realtime on, each | 3072 / 1024 | 0.8 → 1.0 | 0.3 → 0.5 | 12.5 → 20.6 | 25.1 |
| Wait on | 3072 / 1 | 0.8 → 0.5 | 0.4 → 0.2 | 18.2 → 10.6 | 41.6 |
| Follow fixed | 384 / 1 | 2.0 → 0.4 | 0.2 → 0.2 | 5.8 → 5.5 | 25.0 |
| Follow cued | 384 / 1 | 1.9 → 1.6 | 0.2 → 0.1 | 11.0 → 9.6 | 25.0 |
| Realtime on, each, repeat | 3072 / 1024 | 0.9 → 0.9 | 0.4 → 0.4 | 12.2 → 12.0 | 41.7 |

All seven runs finished with the intended grades. Both stress runs peaked at 32 live reds with 1,024 in review. The previous late worker sends did not recur in this sample. Fixed Follow adjusted its clock once by 50 ms. The first early input was group 87 while 86 was still active. In total, 105 groups arrived outside the current target and all received credit. Cued Follow had zero such groups and no clock adjustments. These constant-tempo runs exercise responsiveness and grading. They cannot establish that a new tempo source resolved the previous latency outliers. Physical MIDI, LED and listening tests, real tablet behavior and multi-hour practice remain open.

### Interpretation limits at 51ee916

The [subsequent route checks](#tempo-on-the-played-route) address the first two findings.

- A separate variation put a 140 BPM mark in the first ending of the 120 BPM repeat study and removed the second ending's mark. On pass two the iterator restored 120 at the repeat, then supplied 140 in the second ending even though the first ending was skipped. The measure field also showed 140. The marked second ending correctly supplied its own 150. The experiment preserves OSMD's interpretation. It does not infer an alternative from the performed route.
- An unmarked score gave iterator 100 and a words-only Adagio gave 70. With no numeric BPM information the trainer kept 120 in both. With a numeric 140 followed by a bare Adagio in the same bar, OSMD reported 70 at the word and the trainer followed it. Check this behavior against real editions before adoption.
- Changes are sampled at iterator steps. No intermediate events are added inside sustained notes. The existing policy for ties across a tempo change remains in effect.

## Indexed marker trial

Compared the complete OSMD 3.0.0 build at `aa0a965` with the same renderer after enabling [indexed marker placement](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions). This trial keeps `expected.anchor`, `expected.anchors`, the matcher, input routing and the scheduler as before. It updates the asset cache revision only. The original OSMD 3 versus 1.9.7 study follows separately.

### Placement and grading

| Test | Result on this branch |
| --- | --- |
| Whole-score audit | All 507 eligible fixture and demo attacks and all 1,516 eligible Mozart attacks had indexed heads. No unavailable mappings or fallbacks. All 2,023 original matching points and 359 exclusions were unchanged. |
| Confirmed correction | [Accidentals and dots](diagnostics/fixtures/accidentals-and-dots.musicxml) measure 2, C double sharp, MIDI 74. The marker moved +14.03 SVG units horizontally from accidental to head. The original matching coordinate stayed put. This was the only shift over one unit. |
| Independent observation | [Simulated MIDI](../tests/osmd-marker-placement-browser.cjs) confirmed green on the head and red in paused review. Red tracked the head within 0.01 px after width and zoom changes. A forced empty head list produced one green at the original position and one credit. |
| Competing pitch | Moved the chosen A4 head 30 units in a disposable test after target construction. The other part's A4 became visually closer to the cursor. The original target retained the credit, and its marker followed its shifted ink. The older staff priority difference between renderers still stands. |
| Mozart MIDI replay | Replayed the recorded OSMD 3 inputs through Wait for Me. Same grading hash, 1,610 correct, zero wrong over 1,089 steps, 126 visits and all three jumps, including pause and resume on pass two. |
| Mozart geometry | Printed 30, 53–56, 60 and 69. Six layouts, 99 markers per color in each, no center flags or missing heads. Both round trips restored every position and all 447 tagged beam paths. The beam study also passed. |
| Known timing issues | Realtime measure 34 took 31.646 s at 27.5 BPM for all 56 events. The pre-existing grouping in printed 44 is unchanged. Neither issue is resolved by this placement change. |

The scan compares the display resolver to an independent diagnostic calculation using the same OSMD index. It cannot detect a bad index shared by both. The targeted tests also examine actual painted circles against screen-space ink, and the images below were visually checked.

### Responsiveness and regressions

The first prototype measured each head as the player hit it. In the Realtime trial with feedback, first and last quarter p95 chord times were 7.2 and 7.0 ms. The previous OSMD 3 trial measured 0.4 and 0.4 ms. Reading SVG bounds between successive circle draws can force a layout. We now measure each head alongside the original matching point when preparing a target. The live MIDI regression fails if drawing a prepared hit looks up an indexed head again.

The following serial runs used that cache, the [same synthetic input](#simulated-midi) and verified OSMD 3.0.0 in each result. We excluded a duplicate run that pointed to the control server. Values are first → last quarter p95 milliseconds, except the final column.

| Mode and feedback | Correct / wrong | Chord | Delivery | Frame | Largest frame gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Realtime on | 3072 / 1 | 0.7 → 0.4 | 0.1 → 0 | 18.5 → 10.2 | 66.4 |
| Realtime off | 3072 / 1 | 0.3 → 0.3 | 0.2 → 0.5 | 10.2 → 11.1 | 33.4 |
| Realtime on, each | 3060 / 1036 | 1.0 → 0.5 | 0.9 → 0.3 | 27.0 → 9.1 | 58.4 |
| Wait on | 3072 / 1 | 0.7 → 0.5 | 0.3 → 0.2 | 24.1 → 9.4 | 108.6 |
| Follow fixed | 384 / 1 | 1.7 → 1.3 | 0.4 → 0.3 | 7.9 → 6.5 | 74.9 |
| Follow cued | 384 / 1 | 2.0 → 1.3 | 2.2 → 0.3 | 21.2 → 21.3 | 66.6 |
| Realtime on, each, repeat | 3066 / 1030 | 0.9 → 0.6 | 1.0 → 0.2 | 17.9 → 7.8 | 140.8 |

The first stress run injected an extra wrong pitch at every chord. The worker sent four chords in measures 3, 3, 7 and 12 between 14.9 and 70.8 ms past their deadlines. Those 12 pitches account for all missed credits. Red markers peaked at 38 live and 1,036 appeared in review. On repeat the two missed chords in measure 42 went out 16.9 and 20.0 ms late. That run peaked at 35 reds with 1,027 in review. The first late wrong pitch arrived during the second missed chord. The existing Realtime rule suppresses extra miss markers on a beat with a wrong press, while still counting the three misses.

Fixed Follow shifted its clock once and 37 groups arrived outside their target. Cued Follow stayed on target but shifted its clock 39 times by a total of 2,245 ms. Both graded as intended. The long frame gaps, late worker sends and Follow shifts need a controlled hardware comparison. Neither stress run showed rising p95 chord time towards the end. These short runs cannot establish multi-hour responsiveness.

The repeat fixture graded 15/15 in Realtime and Wait and 6/6 in Follow. The 500 ms backward repeat and ending skip opened Realtime targets after 495.3 and 497.0 ms. Cursor intervals were 496.2 and 491.8 ms. Audio requests measured 498.7 and 488.0 ms and MIDI sends measured 494.4 and 496.6 ms.

The [render and heap test](#rendering-and-heap) measured 128 ms for Musette and 436 ms for the dense score. Six zooms had median render times of 53.5 and 244 ms, respectively. Heap grew by 8.62 and 29.41 MiB. The original OSMD 3 run rendered the dense score in 345 ms and grew by 29.36 MiB. These are individual samples and the load test does not populate every live feedback anchor.

The 17 Node suites and the browser checks in the original evaluation were exercised during the trial, including both cache upgrades, simulated WLED, audio routing, Salamander and PDFs. After moving lookups to target preparation we repeated the placement, beam, staff review, notation layout, diagnostics, paired scans, Mozart passages and MIDI replay checks. All seven diagnostic pages passed. We changed checks that assumed the marker and matching point were the same object to verify source identity and both positions. The comparison page now waits for completed reflow because the previous 450 ms delay sometimes expired early. Hardware, listening, additional editions, tablet and multi-hour sessions remain open.

### Tempo investigation

The initial Git revision `6012ec5` already contains the trainer's own playback loop, a discrete OSMD cursor and the measure-based tempo read. It does not document why that approach was chosen. The cursor's movement and the choice of tempo source are independent. A step-based cursor can stay on each target while the app uses the BPM for that step.

The [measure timing test](../tests/osmd-measure-time-browser.cjs) now samples the live iterator **before** each playback step and compares it with the measure field and the BPM used by the trainer. In Mozart 34, OSMD 3's [CurrentBpm](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/3.0.0/src/MusicalScore/MusicParts/MusicPartManagerIterator.ts#L311-L329) followed the XML. The change occurred at the final eighth, 14 quarters after the downbeat.

| Build | Measure field and trainer | Iterator at start | Iterator at last eighth | Iterator entering 35 |
| --- | ---: | ---: | ---: | ---: |
| 1.9.7 | 55 | unavailable | 55 | 55 |
| 3.0.0 | 27.5 | 160 | 27.5 | 36.5 |

For this passage 3.0.0 exposes both tempos. See the subsequent [iterator tempo trial](#iterator-tempo-trial). The late simulated MIDI sends in the stress runs are a separate question.

### Repeating this comparison

Serve `aa0a965` and the trial separately. Use the original source bytes, same Chrome profile settings and separate output directories. Run `osmd-noteheads-browser.cjs` against the former first. Set `PT_REFERENCE_AUDIT` to that JSON when running the latter. In the new report `matchAnchor` is the original grading point, `currentAnchor` the displayed point and `directAnchor` the diagnostic observation. `displayShift` measures display minus matching. `counts.shifted` and `counts.different` use a one-unit review threshold. `counts.fallback` includes rejected indexed lookups, with reasons in `fallbackReasons`. The paired runner also flags changes in matching coordinates on the same renderer. Run `node tests/osmd-marker-placement-browser.cjs` and the [full matrix](#reproduce). Keep private score files, crops and traces local.

## Builds and method

- **Control** — [v1.62-rc.1](https://github.com/ztbishop/piano-trainer-studio/tree/211c74ffd1f2e6f1bb1db7e04fa35e928e0da06d) from `codex/production`. Only three documentation files differ on the starting main. Served an archive of that commit on 127.0.0.1 port 5686 with the exact LF release bundle from the checkout. Windows archive conversion had added two CR bytes. Verified SHA-256 `8106ef86933153c333e3e8f223b8356a9a26b24579ca6e806f0b9fc951678907`. The original comparison page was kept separately when adding the diagnostic files.
- **Candidate** — [3.0.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/3.0.0), November 21. GitHub latest release and npm latest agreed. Verified npm SHA-512 and the GitHub asset digest. The npm JS is identical through the final executable byte. GitHub appends a 54-byte source-map comment. Check the [upgrade guide](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/wiki/Upgrading) and [SVG changes](https://opensheetmusicdisplay.org/blog/opensheetmusicdisplay-2-3-0-released-13-faster-rendering-with-dramatically-less-memory/). Recheck merged path selectors, subtitle parsing, cached layout width, hidden staves, cursor restoration and split-chord source order.
- Windows, Node 24.14.0, Playwright, Chrome 159.0.8154.59. Fresh profiles, no physical devices, muted audio, external requests blocked in the browser tests. No script substitution across builds. Set `PT_TEST_ORIGIN` to each server root without a trailing slash. Use the same test files for both. Run the benchmarks serially.
- **Revisions** — `1e32ab4` keeps the old renderer with the initial test harness. `148474b` changes only the [pinned distribution and metadata](VENDOR_INVENTORY.md). `9ae0500` adds the compatibility changes. The performance runs used the working candidate as those changes landed. The stress study has neither split chords nor cross-staff slurs. To recover a control, serve a separate archive of the first revision with the latest comparison HTML, audit module and diagnostic fixtures. Keep original line endings identical for score hashes. Do not swap a vendor script into a running page.

## Release review from 1.9.7

Checked all 12 intervening releases including the candidate against GitHub's release records. The risks span several releases.

| Upstream notes | Relevant changes and checks |
| --- | --- |
| [1.9.8](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/1.9.8), [1.9.9](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/1.9.9) | Repeats in later movements, grace octave shifts, trill lines, metronome marks and pickup lyrics. Keep ornaments and lyrics out of the marker candidates. |
| [2.0.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.0.0) | Geometric collision calculations, rerender consistency, unisons, tuplets, cross-staff slurs and optional incremental rendering. Keep full rendering so every head exists for scanning. |
| [2.1.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.1.0), [2.1.1](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.1.1) | Dotted voices, enharmonic ties, fingering order, repeat text and malformed slurs. |
| [2.1.2](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.1.2), [2.1.3](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.1.3) | Glyph caching, tuplet duration, measure-local positioning and cursor stability. Leave optional extreme ledger beam adjustments at default. |
| [2.2.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.2.0), [2.2.1](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.2.1) | Repeat navigation, metric modulation, directions, staggered voices, articulation placement and reflow. Compare actual visits and offsets, including after a resize. |
| [2.3.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.3.0) | A single path may carry the notehead class directly. Indexed getters support both forms. Hidden notes, repeat counts, ending passes, quarter-note tempo conversion and fractional tempo preservation also changed. The tempo change matters in Mozart. |
| [2.3.1](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/2.3.1) | Cross-staff beams enabled by default. Check stem attachment and center placement against the current engraving. Raw path counts alone cannot establish a defect. |
| [3.0.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/3.0.0) | Changed load failures, retained zoom, instance state, array helpers, iterator cloning, hidden staves, second endings and optional automatic beaming. Keep explicit zoom, the existing resize owner and the trainer scheduler. No extra render callback. |

## Reproduce

Use the [full matrix](FEEDBACK_AND_OSMD_PLAN.md#repeatable-checks-and-handoff) with `$env:PT_TEST_PIANO = 'standard'`. Include `multi-segment-ties`, `playback-lifecycle`, `loop-gate`, `expression-grading`, `expressive-playback`, `score-expression` and `hairpin-expression` from `tests/*.cjs`. The additional tests run from the repository root.

```powershell
node tests/osmd-diagnostics-browser.cjs
node tests/osmd-beams-browser.cjs
node tests/osmd-noteheads-browser.cjs
node tests/osmd-repeat-timing-browser.cjs
# On the iterator tempo branch, add the original study and slower first ending.
node tests/osmd-tempo.cjs
node tests/osmd-tempo-steps-browser.cjs
node tests/osmd-tempo-route-browser.cjs
node tests/osmd-tempo-route-browser.cjs wait
node tests/osmd-tempo-route-browser.cjs follow
node tests/osmd-wait-metronome-browser.cjs
node tests/osmd-tempo-audit-browser.cjs
node tests/osmd-repeat-timing-browser.cjs --slow-ending
node tests/osmd-render-browser.cjs
# Optional PT_CONTROL_ORIGIN reads the 1.9.7 fixture record from a separate disposable page.
node tests/osmd-cross-staff-browser.cjs
```

Set `PT_TEST_SCREENSHOTS` to a separate output folder per build for screenshots and the notehead JSON. For additional scores, pass local .musicxml, .xml or .mxl paths to `osmd-noteheads-browser.cjs`. Keep private score data and crops local. Open [Feedback comparison](diagnostics/feedback-comparison.html) through the server to inspect individual differences.

For the second scan, set `PT_REFERENCE_AUDIT` to the first `noteheads.json` and pass the same inputs. This rechecks the previously flagged heads even if the two methods now agree. It compares source hashes, measure labels, visits, staff, part, voice, onset, pitch and exclusion counts. Changed sources fail the paired run. Indistinguishable duplicates are counted separately. A flag prompts visual review against the plain crop. Agreement alone cannot prove that both methods picked the right head.

```powershell
# On both origins. Supply a path to the original score.
node tests/osmd-noteheads-browser.cjs $mozart
node tests/osmd-passage-browser.cjs $mozart 30,53,54,55,56,60,69
# Use PT_TEST_MIDI_TRACE for a fresh private trace. Compare PT_TEST_MIDI_REFERENCE
# only across equivalent routes. The old 1,089-step trace overlaps the bass in 44.
node tests/osmd-midi-score-browser.cjs $mozart
# Time the bar at zero-based iterator step 342, internal measure 34.
node tests/osmd-measure-time-browser.cjs $mozart 342 34
# Current branch. Before the hidden rest correction the last three steps were 554, 880 and 888.
node tests/osmd-measure-time-browser.cjs $mozart 517 45
node tests/osmd-measure-time-browser.cjs $mozart 564 46
node tests/osmd-measure-time-browser.cjs $mozart 890 79
node tests/osmd-measure-time-browser.cjs $mozart 898 80
# Check cached scripts, library and settings on two separate starting versions.
node tests/release-upgrade-browser.cjs $v161Directory
$env:PT_OSMD_UPGRADE = '1'
node tests/release-upgrade-browser.cjs $rcDirectory
Remove-Item Env:PT_OSMD_UPGRADE
```

## Baseline log

The eleven isolated suites passed. Chrome passed staff review, layout, score navigation, count-in and metronome. Realtime matched the standalone iterator for backward repeats, both endings, D.S. al Coda and D.C. al Fine. In the [unequal-voice study](../tests/fixtures/osmd-repeat-timing.musicxml), a bass eighth ends before the sustained upper voice. The remaining quarter at 120 BPM lasts 500 ms across both jumps. The score includes a pickup, rests, a tie and a landing tempo of 150 BPM.

| Build and jump | Target | Cursor | Sampler request | MIDI send | Click |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.9.7, 3 → 2 | 504.2 | 504.5 | 501.3 | 503.2 | 498.7 |
| 1.9.7, 2 → 4 | 507.0 | 503.9 | 509.3 | 506.9 | 509.3 |
| 3.0.0, 3 → 2 | 509.6 | 510.3 | 509.3 | 509.0 | 498.7 |
| 3.0.0, 2 → 4 | 507.0 | 503.3 | 509.3 | 506.3 | 498.7 |

Intervals in milliseconds, Realtime. On both builds Realtime and Wait credited 15/15 and Follow 6/6. The cued player attacks after 35 ms. Wait advanced after 46.9 and 54.9 ms on the control, 47.6 and 50.1 ms on the candidate. Follow opened the next targets after 494.9 and 505.9 ms versus 501.9 and 503.7 ms. Accompaniment in Follow waits for the right hand. Audio times measure sampler requests. Listening and hardware synchronization remain open.

## Simulated MIDI

Chrome at 1280 × 820, Debug off. Realtime and Wait use 64 measures at 180 BPM, both hands. Follow uses 12 measures at 120 BPM with right-hand input. **Each** adds one wrong pitch per chord. Other runs add one per score. Times are first → last quarter p95 milliseconds. Delivery runs from worker send to the main thread. Frame runs from intended input to the next animation callback.

| OSMD | Mode and feedback | Correct / wrong | Chord | Delivery | Frame | Largest frame gap |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1.9.7 | Realtime on | 3072 / 1 | 0.6 → 0.5 | 1.2 → 2.9 | 13.8 → 12.7 | 66.7 |
| 1.9.7 | Realtime off | 3072 / 1 | 0.3 → 0.3 | 0.3 → 0.3 | 7.9 → 8.1 | 50 |
| 1.9.7 | Realtime on, each | 3072 / 1024 | 0.9 → 1.0 | 0.3 → 0.4 | 11.7 → 21.2 | 1058.9 |
| 1.9.7 | Wait on | 3072 / 1 | 0.6 → 0.3 | 0.3 → 0.2 | 18.4 → 10.3 | 58.3 |
| 1.9.7 | Follow fixed | 384 / 1 | 1.7 → 1.2 | 0.1 → 0 | 10.9 → 10.1 | 58.3 |
| 1.9.7 | Follow cued | 384 / 1 | 1.4 → 1.2 | 0.3 → 0.3 | 9.0 → 11.1 | 33.4 |
| 1.9.7 | Realtime on, each, repeat | 3064 / 1032 | 0.8 → 1.1 | 0.5 → 6.3 | 13.4 → 29.3 | 58.2 |
| 3.0.0 | Realtime on | 3069 / 4 | 0.4 → 0.4 | 0.1 → 0.1 | 12.2 → 8.5 | 58.4 |
| 3.0.0 | Realtime off | 3066 / 7 | 0.3 → 0.2 | 0.1 → 0.1 | 13.9 → 6.1 | 41.8 |
| 3.0.0 | Realtime on, each | 3064 / 1032 | 0.9 → 0.5 | 0.3 → 0.2 | 11.2 → 9.9 | 58.3 |
| 3.0.0 | Wait on, incomplete | 3060 / 12 | 0.5 → 0.4 | 0.2 → 0.2 | 12.5 → 12.2 | 58.3 |
| 3.0.0 | Follow fixed | 384 / 1 | 1.3 → 0.3 | 0.3 → 0.3 | 13.1 → 4.9 | 41.7 |
| 3.0.0 | Follow cued | 384 / 1 | 1.5 → 1.2 | 0.3 → 0.2 | 10.5 → 8.6 | 41.8 |
| 3.0.0 | Realtime on, repeat | 3064 / 9 | 1.0 → 0.5 | 0.5 → 0.3 | 13.9 → 13.0 | 83.3 |
| 3.0.0 | Realtime off, repeat | 3069 / 4 | 0.7 → 0.4 | 0.6 → 0.4 | 11.8 → 10.2 | 74.9 |
| 3.0.0 | Realtime on, each, repeat | 3059 / 1037 | 1.3 → 1.0 | 0.4 → 1.1 | 33.5 → 26.3 | 66.6 |
| 3.0.0 | Wait on, repeat | 3072 / 1 | 0.6 → 0.5 | 0.2 → 0.2 | 23.7 → 8.8 | 83.4 |
| 3.0.0 | Follow fixed, repeat | 384 / 1 | 2.8 → 0.6 | 0.4 → 0.4 | 13.3 → 11.1 | 75 |
| 3.0.0 | Realtime on, third run | 3060 / 13 | 1.0 → 0.6 | 2.0 → 1.8 | 23.9 → 34.2 | 83.3 |

The first six control runs completed with the intended grades and no attacks outside the target group. In the first stress run the live maximum was 32 reds. All 1,024 appeared at completion. A large frame gap occurred despite 7.7 ms maximum MIDI delivery delay, 4.7 ms maximum chord handling and no missing credits. Its cause is unknown. On repeat the frame gap shrank but the player sent three groups late in measure 63, missing eight pitches. Peak live reds were 38 with 1,030 review markers.

On 3.0.0 the first three Realtime runs missed groups in measures 63, 15 and 49 respectively. Worker timestamps put the missed attacks beyond their deadlines even with feedback disabled. The stress run reached 35 live reds and 1,027 review markers. The first Wait run fell out of step at group 121 (target 120), opening only 1,021 of 1,024 groups. Fixed Follow rebased by 106 ms and still credited all required notes, including early input. Cued Follow stayed on the correct target. The benchmark reports a successful process exit even if grading or completion differs. Read the JSON.

The last four runs followed the functional tests. Wait finished with all expected credits. Follow again had early groups with correct final grades. Across the seven candidate Realtime runs, all 53 uncredited pitches in 19 groups had worker send timestamps outside their windows. The second stress run peaked at 38 live reds and 1,033 in review. Chord processing showed no consistent end-of-run growth. Late sends also occurred on the old renderer, but were more frequent across the candidate runs. The runs were sequential and machine load varied. The cause of the worker delays and the incomplete Wait run remains open. Repeat on a quiet machine with alternating builds and independently timestamped hardware before claiming equivalent latency.

## Rendering and heap

Each score starts on a fresh page at 1280 × 820. The first render is timed inside the ordinary score load. Zoom runs 75 → 125 → 100 twice. The heap column gives the change from the ready page to the loaded page after six zooms and a one-second settle, collecting garbage before each reading. It includes trainer state and JS objects. Native DOM, decoded samples, GPU and full-process memory are outside this metric.

| OSMD | Score | Load total / render only (ms) | Six zoom renders, median (ms) | Slowest zoom to next frame (ms) | SVG descendants at 100% | Heap change (MiB) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1.9.7 | Musette MXL, 243 heads | 403 / 186 | 132.5 | 255 | 2849 | 6.89 |
| 1.9.7 | Dense, 4800 heads | 2098 / 1514 | 1436 | 1667 | 35076 | 29.59 |
| 3.0.0 | Musette MXL, 243 heads | 328 / 111 | 52 | 186 | 2219 | 8.61 |
| 3.0.0 | Dense, 4800 heads | 826 / 345 | 198 | 440 | 20876 | 29.36 |

The dense score rendered much faster and used about 40% fewer SVG descendants. Retained JS heap was similar on that score and higher on Musette. This is one run per score and build. It does not establish a general memory saving.

## Whole-score comparison

Auto-fit, standard spacing, 1100 px frame, 100% zoom. Every attack is counted once by source identity with visits attached. The seven fixtures contributed 15, 21, 39, 48, 12, 2 and 13, respectively, in the order shown in [the scan](diagnostics/notehead-audit.mjs). Musette, Five White Keys, C Major Scale, C Major Chords and Expressive Playback Demo contributed 241, 24, 30, 30 and 32. The supplied Mozart file was scanned separately.

| Per build | Compared / eligible | Excluded | Unavailable | Differences above 1 unit on 1.9.7 | On 3.0.0 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Seven fixtures and five demos | 507 / 507 | 44 | 0 | 3 | 1 |
| Mozart K.397 | 1516 / 1516 | 315 | 0 | 1 | 0 |

The paired reports had no changes in source groups or exclusion counts. One duplicated identity in the first fixture was left unpaired. Neither scan needed the current geometry fallback. The harness also deliberately removed a mapping and verified the unavailable count. The paired crops draw the same red marker in the isolated debug layer. They are distinct from the passage test using normal red and green feedback.

The first two discrepancies are wrong sibling heads in [Feedback noteheads](diagnostics/fixtures/feedback-noteheads.musicxml), part P1, staff 1, voice 1, first attack, pass 1. Both aligned on 3.0.0. The last two rows show the same error on [Accidentals and dots](diagnostics/fixtures/accidentals-and-dots.musicxml), P1 staff 1 voice 1 at onset 1/2 on pass 1. Orange is current, cyan indexed. Coordinates use root SVG units and zero-based chord indices.

| OSMD | Measure / visit | Note, index | Current | Indexed | ΔX, ΔY | Observation |
| --- | --- | --- | --- | --- | --- | --- |
| 1.9.7 | 2 / 2 | A4, 0 | 431.26, 287.61 | 419.99, 292.61 | −11.27, +5.00 | [A4 lands on B4](diagnostics/osmd3/1.9.7-A4.png) |
| 1.9.7 | 3 / 3 | D5, 1 | 667.63, 272.61 | 656.36, 277.61 | −11.27, +5.00 | [D5 lands on E5](diagnostics/osmd3/1.9.7-D5.png) |
| 1.9.7 | 2 / 2 | C𝄪5, 0 | 644.19, 181.51 | 658.22, 181.51 | +14.03, +0.00 | [Double sharp selected](diagnostics/osmd3/1.9.7-double-sharp.png) |
| 3.0.0 | 2 / 2 | C𝄪5, 0 | 644.20, 181.51 | 658.23, 181.51 | +14.03, +0.00 | [Double sharp selected](diagnostics/osmd3/3.0.0-double-sharp.png) |

| Existing selector on 3.0.0 | Indexed drawing trial on 3.0.0 |
| --- | --- |
| ![Marker on double sharp](diagnostics/osmd3/3.0.0-current.png) | ![Marker on the printed head](diagnostics/osmd3/3.0.0-indexed.png) |

The separate [beam study](diagnostics/fixtures/beam-contours.musicxml) yielded 21 green and 21 red centers per layout on each build. All 16 beamed pitches stayed on their heads, including repeated pitches, and the score paths and transforms survived painting and clearing. No confirmed landing on an augmentation dot or accent in this corpus. The owner's original measure 60 remains unidentified.

The competing A4 test found a grading risk. At cursor X 199.67 on 1.9.7, the shifted chord's A4 at 210.95 loses to another part's A4 at 199.68. Indexed centers tie at 199.68 and would select the first part. On 3.0.0 the existing resolver itself produces that tie and the unchanged matcher selects staff 1 instead of staff 2. The diagnostic never changes the chosen target within either build. A display-only change must leave the primary matching anchor intact.

### Owner's Mozart K.397

Original MXL, SHA-256 `4a5703d8cefd6e81498465f984049e17e72c20347de8727d9a6d810a3f074e8a`, 111 measures. Keep the MXL and image crops local. The 1.9.7 scan compared 1,516 attacks, with 277 rests, 26 tie continuations, 11 hidden notes and one grace note excluded. No unavailable mappings or fallbacks.

**Reproduced a staccato error.** Measure and visit 30, first pass, P1 staff 1 voice 1, A4 sixteenth at 7/16, chord index 0. The current center (375.20, 3160.45) is on the staccato dot below the head. The indexed center (375.20, 3150.47) moves by (0.00, −9.99). Verified against the unmarked rendering and XML. This was the sole difference over one unit. No discrepancy in 53–56, 60 or 69 at this layout. This file's measure 60 lacks a trill.

**Beams and reflow.** Used the file picker and ordinary feedback drawing for printed 30, 53–56, 60 and 69. At 1100 → 740 → 1100 px and then 75 → 125 → 100% zoom, each layout yielded 99 green and 99 red markers per build, including repeat visits. Excluded 30 rests, three tie continuations, four hidden/cue and two grace occurrences. The staccato error appeared at initial load and 75% on the control. No differences above one unit in any candidate layout. Painting and clearing preserved all score paths and transforms. On the control the two round trips changed 429 and 448 of 457 beam path strings with maximum marker displacement 17.50 and 15.89 SVG units from the first layout. The five sampled points per beam retained their relative shape within 0.01. On the candidate all 447 tagged beam paths and all marker positions returned unchanged. The transition from bass to treble in measure 53 kept its stems attached in the inspected images.

**MIDI replay.** Wait for Me through the simulated MIDI port, both hands, Standard, 1100 × 900. Recorded the control inputs and replayed those pitches on 3.0.0. Both scored 1,610 correct and zero wrong in 1,023 attack groups across 1,089 iterator steps. The 126 visits included internal jumps 64 → 57, 72 → 65 and 71 → 73. Pause and resume held the 1,053rd credit at internal 57 (printed 55) on pass two. Two additional measures in the file affect printed numbering. All step timestamps, pitches, lengths, roles, staves, voices and credited targets matched. Grading trace SHA-256 excluding tempo was `6e744960c209b6ac777a66afe4b3bf6dce9e2633a8ce3ef74f2845fab3c878e4`.

**Original timing blocker.** The same grades concealed different tempos. The control → candidate BPM pairs were 37 → 36.5 (444 steps), 55 → 27.5 (56), 107 → 107.9 (8), 86 → 85.9998 (3) and 80 → 79.9998 (68). OSMD's fractional values and quarter-note normalization account for changes in the input to the trainer. These builds read one `TempoInBPM` per measure. The [iterator trial](#iterator-tempo-trial) followed this comparison.

In printed measure 34, XML sets 160 at the start and eighth = 55 (27.5 quarter notes per minute) after 672 divisions at 48 divisions per quarter. That leaves just the final eighth at the slower rate. Applying the written events gives about 6.34 seconds. A separate Realtime check at 100% with count-in disabled sought to visit step 342 and measured elapsed time between `playbackLoop` entries for measures 34 and 35. Both builds applied their final value to all 56 steps. Actual durations were **15.828 s at 55** on 1.9.7 and **31.645 s at 27.5** on 3.0.0. This is independent of the backward-repeat and ending tests. No scheduler change was made.

The [repeatable Realtime test](../tests/osmd-measure-time-browser.cjs) confirmed **15.824 s** versus **31.646 s** in separate runs, with the same 56 steps. The next bar changed to 37 versus 36.5 BPM.

**Existing grouping issue.** An independent read of the XML over the same repeats found 1,625 pitched attacks and 1,610 distinct onset/pitch inputs. It placed them in 1,036 groups. Outside printed 44, all 990 attack groups agreed with the recorded sequence. The [subsequent investigation](#mozart-44-and-oversized-rests) isolated the shortened rest.

## Compatibility and coverage

| Observation on the unadapted renderer | Experimental branch and checks |
| --- | --- |
| A cross-staff slur crossed rising heads in Mozart 53 | Disable only OSMD's cross-staff slur rule, matching 1.9.7. Both builds drew 127 ordinary slur segments and zero cross-staff segments at the initial width. |
| The Book mode SVG could clip an authored row on phones | Update the cached width in the existing single render. Verified the last bar fits the SVG, scrolling, spacing and layout choices. |
| Musette's footer moved into a separate property | Match that exact combined credit. Six layouts and the original MXL checked. The reference comparison tolerates one pixel of whole-system rounding, with head and beam offsets required within 0.1 px of their staff. |
| Hand preview lost color on single SVG paths | Style grouped and standalone heads. Verified clicks, draft roles, undo, cancellation, zoom and reopening. |
| Staff traversal reordered a saved split-chord choice | Restore [written attack indices](SCORES_AND_STORAGE.md#handvoice-roles) on a temporary list with strict XML checks. Verified a control record on the candidate, 4/4 inputs, identical keys and the lower–upper–lower case. Ambiguous mappings still need real-score testing. |
| Identical release numbers can reuse old scripts | Changed the asset query revision only. In disposable profiles both v1.61 and v1.62-rc.1 reopened cached scores and imported settings and library backups into fresh profiles. The same-version trial checked the renderer switch, matching scripts, stylesheet, hands, PDF markings, routing and LED calibration. |

The 17 Node suites passed on the candidate, comprising the 11 baseline suites and settings backup, LED colors, expression source loading, hand identity, MIDI output initialization and transport guidance. All seven browser diagnostics passed, covering comparison, resize, unisons, clefs, ties and both expression studies. Candidate Chrome checks also passed staff review, hand overrides, original MXL file drop, hidden notes, instrument visibility, voice fill, transpose reset, ornaments, TAB grading, navigation, count-in, metronome, transport recovery, timestamped MIDI stalls, live input, MIDI output switching, simulated WLED, companion PDFs, divider reflow, split practice, practice transfer and the Salamander and Studio/Concert suites. The latter included simulated tablet handling. Device response, acoustic timing, actual tablet memory pressure, extended multi-hour sessions and other editions remain unverified.
