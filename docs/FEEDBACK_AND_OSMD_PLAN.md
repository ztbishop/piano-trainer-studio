# Feedback placement and OSMD investigation

**Adopted on `main` for v1.63.** The [evaluation record](OSMD3_RESULTS.md#decisions-and-next-checks) covers the separate decisions to use OSMD 3.0.0 and [indexed marker placement](RENDERING_AND_TRANSPOSE.md#coordinate-and-identity-conventions) with the original matching and fallback positions. Use the protected cases below for regression checks. Track outstanding work in the [to-do list](TODO.md#after-the-next-release).

The aim is to put feedback for each written note on its printed head and catch mistakes across a whole score without requiring a player to reproduce each one on a MIDI piano. Keep the current engraving, feedback appearance, scoring and playback behavior as the reference.

## What prompted the work

| Evidence | What it tells us |
| --- | --- |
| Owner report, December 15 | Feedback sometimes appears on a nearby dot or accent. In the example screenshot, the red marker under the trill at the start of measure 60 appears to the right of the black head. The score and cause were not established. Treat this as a symptom to cover with a small fixture. |
| [Comparison checks](DEVELOPMENT.md#feedback-comparison-checks) | The November run compared 37 indexed heads and found two differences over one SVG unit. **Preview first difference** also exposed a 29.91-unit discrepancy in the retired demo *Waltz in A Minor*, app measure 13. For a current comparison use [Feedback noteheads, measure 2](DEVELOPMENT.md#demo-and-diagnostic-fixtures). Inspect the printed head before deciding which result is right. |
| [Historical feedback retest](DEVELOPMENT.md#feedback-on-retest) | Across six Mozart and Chopin layouts, 185 marker positions and 738 beam paths matched the previous build. This establishes continuity. Both builds could still share a placement error. |

The owner reports that the beam-slope error, progressive slowdown and resize/zoom displacement described below are **fixed in the current app**. Keep them as regression cases. The original API or calculation behind the slope error is uncertain.

## What must keep working

### Sloping beams and noteheads

Earlier markers could angle upward or downward along a beam, landing progressively too high or low relative to the notes. A beam can look perfectly attached while the feedback is wrong. Test these separately.

1. Include rising and falling beams, both stem directions, uneven pitch contours, repeated pitches within a sloping group, displaced chord seconds and cross-staff writing. Include a dotted note under a trill and nearby accents.
2. Check **every** red and green center against its own visually verified head, including the first, middle and last notes in a group. Record signed horizontal and vertical offsets in root SVG units. Look for vertical error that grows along the beam. Repeated pitches on the same staff line should stay level even when the beam slopes.
3. Compare beam paths and transforms before and after painting, clearing and displaying diagnostics on the same engraving. Verify stem attachment visually. Leave beam layout entirely with OSMD/VexFlow. Never add a second beam pass or derive marker height from the beam, stem or enclosing chord box.

### Long practice sessions

Redrawing every prior mark on every hit once slowed the whole app enough to affect grading. In a [historical 64-measure Realtime run](DEVELOPMENT.md#midi-grading-latency-benchmark), 100 of 1,024 chords arrived outside their target. The [retest](DEVELOPMENT.md#feedback-on-retest) recorded exact grading twice. These figures describe earlier builds. Measure the shipped release again on the test machine.

- Preserve the [live feedback window](RENDERING_AND_TRANSPOSE.md#layers-and-feedback-lifetime). Green clears on the next cursor group. Live red marks cover the current and immediately preceding **measure visits in playback order**, including a one-bar repeat or a jump to a coda. Reuse live SVG nodes and remove expired ones.
- Keep the full red review available on pause and completion. Resume restores the short window. Verify reset, seek, loop restart, score replacement and correction of a delayed MIDI miss. Retiring a live marker must preserve review history and accuracy.
- Stress repeated wrong input as well as correct chords. Count live SVG markers separately from stored review data. At the same note density, live node count and per-chord work should stay bounded as the song grows. Keep whole-score scans and diagnostic logging out of normal input handling.

### Resize, zoom and reflow

Follow the [redraw lifecycle](RENDERING_AND_TRANSPOSE.md#ownership-and-redraw-lifecycle) and [resize checks](DEVELOPMENT.md#resize-geometry-checks). Repeat 1100 → 740 → 1100 px and 100% → 75% → 125% → 100% while waiting on a partly played chord and again during review.

| Action | Expected result |
| --- | --- |
| Same width, height-only resize or width-only change in Single line | Retain the existing SVG and beam geometry. |
| Actual reflow or zoom | Refresh the cache from the original source notes. Check each marker and stem against the new engraving. Spacing and path strings can change between layouts. |
| Resume or play the remaining chord notes | Preserve hits, early reservations, current visit and score. Verify the next markers, retained review and wrong pitches after a clef change. |

Include Auto-fit, Book mode, Single line and the split PDF divider. Check hidden instruments and hand preview after reflow. See [notation layout checks](DEVELOPMENT.md#notation-layout-checks).

### Repeats and audible timing

OSMD chooses the next visit. Piano Trainer schedules it. The [original delay investigation](Repeat%20marker%20delays%20-%20fixes.txt) explains why a backward repeat or skipped first ending must wait only for the playable remainder of the departing measure. A held first voice can overstate the wait, as can subtracting timestamps across skipped bars. Preserve [timing ownership and mode behavior](PRACTICE_ENGINE.md#repeats-meter-ties-and-metronome).

The [navigation test](../tests/score-navigation-browser.cjs) checks visit order for backward repeats, alternate endings, D.S. al Coda and D.C. al Fine. Its one-quarter-note bars cannot establish that the wait sounds right. Add timed examples with unequal voices, pickups, rests, ties, multiple passes and tempo changes. For example, at 120 quarter notes per minute with one quarter note left and an attack on the destination downbeat, the expected Realtime interval is 500 ms in either jump direction.

Record the intended interval, actual target opening, cursor update, scheduled audio/MIDI attacks and metronome clicks around each jump. Check for a stall, compressed beat or burst. Exercise count-in, pause/resume on pass two and practice loops. Verify Wait for Me and Follow Me with scripted input respecting their [different advancement rules](PRACTICE_ENGINE.md#modes-and-routing). Confirm audible sync and physical MIDI separately.

## Work in four stages

These were the original investigation steps on `codex/osmd3` after v1.62-rc.1. For a new comparison, use the [recorded builds](OSMD3_RESULTS.md#builds-and-method) and [reproduction instructions](OSMD3_RESULTS.md#reproduce).

### 1. Establish the baseline and automate inspection

At planning time `6e789bc` loads bundled OSMD 1.9.7. Recheck the release checkout, [project safeguards](../AGENTS.md) and [local setup](DEVELOPMENT.md#run-with-vs-code-live-server). Use disposable browser profiles, original MXL bytes and the same inputs for each run.

Start with [feedback comparison](diagnostics/feedback-comparison.html), [resize geometry](diagnostics/resize-geometry.html), the [notehead fixture](diagnostics/fixtures/feedback-noteheads.musicxml) and the bundled scores. Add small redistributable cases for the failures above. When available, repeat Mozart K.397 measures 53–56 and 69 and Chopin Op. 9 No. 2 measures 8, 14 and 16 with the original editions.

The [whole-score scanner](OSMD3_RESULTS.md#whole-score-comparison) now walks eligible source notes and counts missing heads or indexes explicitly. Retain the [Debug overlay and bounded traces](RENDERING_AND_TRANSPOSE.md#observational-notehead-comparison) for individual cases. Keep diagnostics independent of production matching and cache writes.

For each discrepancy save the score and edition, measure and visit, staff, voice, pitch, chord index, layout, zoom, both centers, signed offsets, fallback reason and a small annotated view. Report totals for eligible, compared, unavailable and excluded notes. Review disagreements and a sample of agreements against independently marked heads. Distinguish a wrong head, a correct center with marker overlap, stale coordinates and an unavailable mapping. A one-unit difference is a review prompt.

### 2. Evaluate OSMD independently

Use an experimental branch and a pinned candidate. Start with [OSMD 3.0.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/3.0.0) as the reference candidate and recheck upstream when resuming. Record package source, version, hash, local changes and notices per ENG-005. Keep the shipped bundle available for rollback.

Run the existing placement method on each complete build first. Check [SVG group and path changes](https://opensheetmusicdisplay.org/blog/opensheetmusicdisplay-2-3-0-released-13-faster-rendering-with-dramatically-less-memory/), [load and zoom behavior](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/wiki/Upgrading), authored rows, cursor restoration, repeat visits and PDF mappings. Evaluate the [onRender callback](https://opensheetmusicdisplay.org/docs/options/) only if needed. Avoid duplicate refreshes alongside the existing render wrapper.

The [historical geometry comparison](../tests/staff-geometry-comparison-browser.cjs) substitutes selected scripts from `fdcbd9d` and shares the served renderer. Use separate complete builds for the version comparison. Record any required compatibility edits independently.

**Keep playback constant during the comparison.** [Standard OSMD 3 has no audio player](https://opensheetmusicdisplay.org/compare/). The [sponsor edition](https://opensheetmusicdisplay.org/docs/faq/) uses SoundFont samples by default and currently omits pedal playback. Verify that parsed dynamics, source hairpins, accents and staccato still produce the same [velocities and durations](MIDI_AUDIO_LED.md#optional-expressive-score-playback) through App Audio and MIDI Out.

For a separate listening study, the Standard Salamander piano varies gain with velocity. Keep [Piano quality](MIDI_AUDIO_LED.md#piano-quality) on Standard during renderer comparisons and audition other pianos separately. Compare the [Expressive Playback Demo](MIDI_AUDIO_LED.md#expression-comparison-demo) through App Audio and a velocity-layered MIDI piano at matched listening levels. Measures 5–8 repeat one pitch from soft to loud and back. This isolates the instrument's response while keeping the trainer's timing and expression decisions fixed.

### 3. Compare direct notehead placement

The [original resolver](../js/feedback-engine.js) matches the exact source note, then ranks SVG shapes using position, size and appearance. Both [Debug](../js/feedback-debug.js) and [hand preview](../js/hand-preview-notes.js) already used indexed heads on 1.9.7. The [indexed marker trial](OSMD3_RESULTS.md#indexed-marker-trial) held the renderer constant to isolate changes in placement.

Compare both methods on the same engraving while the existing method drives practice. Start with `graphicalNote.getNoteheadSVGs()[graphicalNote.vfnoteIndex]`. Validate source identity, VexFlow chord index, head count, visibility, bounds and transform before converting the individual head center into the established SVG coordinates. Support both grouped and single-path heads. Preserve the cache, separate overlay and existing guarded fallback when identification fails.

Keep side-shifted chord members individually addressable. A [shared piano target](PRACTICE_ENGINE.md#matching-and-scoring) gets one credit or penalty while each distinct head gets a marker. Verify that changed X positions cannot silently change same-pitch choices in `findExpectedMatchForMidi()`. Include fingering, lyrics, grace lead-ins, hidden cues, ties, clefs and accidentals. Wrong MIDI pitches without a printed head still need the clef-aware fallback.

### 4. Decide what to ship

Decide on the renderer and placement changes separately. Require visually verified improvement for the affected cases, no unexplained regressions in the protected passages, equivalent grading and timing, and stable long-session performance. Record unresolved cases and unavailable scores or hardware. Keep the shipped behavior for any change that fails review. Retire old selection rules only after their replacement passes and the relevant tests remain in place.

## Repeatable checks and handoff

Run from the repository root. The browser scripts need a local server, Playwright and Chrome. Run benchmarks serially with Debug off, using the same machine and browser. These are proposed runs for each build.

```powershell
node tests/feedback-comparison.cjs
node tests/resize-geometry.cjs
node tests/unison-feedback.cjs
node tests/clef-feedback.cjs
node tests/staff-feedback-review-browser.cjs
node tests/notation-layout-browser.cjs
node tests/score-navigation-browser.cjs
node tests/count-in-browser.cjs
node tests/metronome-browser.cjs
node tests/practice-latency-browser.cjs realtime 64 180 on fixed one
node tests/practice-latency-browser.cjs realtime 64 180 off fixed one
node tests/practice-latency-browser.cjs realtime 64 180 on fixed each
node tests/practice-latency-browser.cjs wait 64 180 on fixed one
node tests/practice-latency-browser.cjs follow 12 120 on fixed one
node tests/practice-latency-browser.cjs follow 12 120 on cued one
```

Inspect the JSON even on a successful exit. Compare `gradingMatched`, uncredited pitches, first- and last-quarter p95 chord handling, delivery and time to the next frame. The `each` run adds a wrong key to every group. Check `maxLiveReds` during play separately from the completed review. Repeat outliers and separate player lateness from processing delays. A frame callback measures an opportunity to paint. Use the [manual checklist](DEVELOPMENT.md#manual-regression-checklist) for physical response and listening.

After each stage, link the results from the [TODO entry](TODO.md#after-the-next-release). Record build IDs, inputs, settings, evidence, remaining risks, the decision and the next action so another session can resume there.
