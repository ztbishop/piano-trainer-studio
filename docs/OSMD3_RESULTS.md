# OSMD 3 experiment

Started December 15, 2026 on `codex/osmd3` from verified `main` at `fef11d4`. Keep the [protected cases and commands](FEEDBACK_AND_OSMD_PLAN.md) with this record. No site, release, application version or production feedback change is authorized by this study.

## Builds and method

- **Control** — [v1.62-rc.1](https://github.com/ztbishop/piano-trainer-studio/tree/211c74ffd1f2e6f1bb1db7e04fa35e928e0da06d) from `codex/production`. Only three documentation files differ on the starting main. Served an archive of that commit on 127.0.0.1 port 5686 with the exact LF release bundle from the checkout. Windows archive conversion had added two CR bytes. Verified SHA-256 `8106ef86933153c333e3e8f223b8356a9a26b24579ca6e806f0b9fc951678907`. The original comparison page was kept separately when adding the diagnostic files.
- **Candidate** — [3.0.0](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases/tag/3.0.0), November 21. GitHub latest release and npm latest agreed. Verified npm SHA-512 and the GitHub asset digest. The npm JS is identical through the final executable byte. GitHub appends a 54-byte source-map comment. Check the [upgrade guide](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/wiki/Upgrading) and [SVG changes](https://opensheetmusicdisplay.org/blog/opensheetmusicdisplay-2-3-0-released-13-faster-rendering-with-dramatically-less-memory/). Recheck merged path selectors, subtitle parsing, cached layout width, hidden staves, cursor restoration and split-chord source order.
- Windows, Node 24.14.0, Playwright, Chrome 159.0.8154.59. Fresh profiles, no physical devices, muted audio, external requests blocked in the browser tests. No script substitution across builds. Set `PT_TEST_ORIGIN` to each server root without a trailing slash. Use the same test files for both. Run the benchmarks serially.

## Reproduce

Use the [full matrix](FEEDBACK_AND_OSMD_PLAN.md#repeatable-checks-and-handoff) with `$env:PT_TEST_PIANO = 'standard'`. Include `multi-segment-ties`, `playback-lifecycle`, `loop-gate`, `expression-grading`, `expressive-playback`, `score-expression` and `hairpin-expression` from `tests/*.cjs`. The additional tests run from the repository root.

```powershell
node tests/osmd-diagnostics-browser.cjs
node tests/osmd-beams-browser.cjs
node tests/osmd-noteheads-browser.cjs
node tests/osmd-repeat-timing-browser.cjs
node tests/osmd-render-browser.cjs
# Optional PT_CONTROL_ORIGIN reads the 1.9.7 fixture record from a separate disposable page.
node tests/osmd-cross-staff-browser.cjs
```

Set `PT_TEST_SCREENSHOTS` to a separate output folder per build for screenshots and the notehead JSON. For additional scores, pass local .musicxml, .xml or .mxl paths to `osmd-noteheads-browser.cjs`. Keep private score data and crops local. Open [Feedback comparison](diagnostics/feedback-comparison.html) through the server to inspect individual differences.

## Baseline log

The eleven isolated suites passed. Chrome passed staff review, layout, score navigation, count-in and metronome. Realtime matched the standalone iterator for backward repeats, both endings, D.S. al Coda and D.C. al Fine. In the [unequal-voice study](../tests/fixtures/osmd-repeat-timing.musicxml), a bass eighth ends before the sustained upper voice. The remaining quarter at 120 BPM lasts 500 ms across both jumps. The score includes a pickup, rests, a tie and a landing tempo of 150 BPM.

| Build and jump | Target | Cursor | Sampler request | MIDI send | Click |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.9.7, 3 → 2 | 504.2 | 504.5 | 501.3 | 503.2 | 498.7 |
| 1.9.7, 2 → 4 | 507.0 | 503.9 | 509.3 | 506.9 | 509.3 |

Intervals in milliseconds, Realtime. Wait credited 15/15 and Follow 6/6. The cued player attacks after 35 ms. Wait advanced after 46.9 and 54.9 ms. Follow opened the next targets after 494.9 and 505.9 ms. Accompaniment in Follow waits for the right hand.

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

All six control runs completed with the intended grades and no attacks outside the target group. In the first stress run the live maximum was 32 reds. All 1,024 appeared at completion. A large frame gap occurred despite 7.7 ms maximum MIDI delivery delay, 4.7 ms maximum chord handling and no missing credits. Its cause is unknown.

## Rendering and heap

Each score starts on a fresh page at 1280 × 820. The first render is timed inside the ordinary score load. Zoom runs 75 → 125 → 100 twice. The heap column gives the change from the ready page to the loaded page after six zooms and a one-second settle, collecting garbage before each reading. It includes trainer state and JS objects. Native DOM, decoded samples, GPU and full-process memory are outside this metric.

| OSMD | Score | Load total / render only (ms) | Six zoom renders, median (ms) | Slowest zoom to next frame (ms) | SVG descendants at 100% | Heap change (MiB) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1.9.7 | Musette MXL, 243 heads | 403 / 186 | 132.5 | 255 | 2849 | 6.89 |
| 1.9.7 | Dense, 4800 heads | 2098 / 1514 | 1436 | 1667 | 35076 | 29.59 |

## Whole-score comparison

Auto-fit, standard spacing, 1100 px frame, 100% zoom. Every attack is counted once by source identity with visits attached. All 494 eligible attacks compared on 1.9.7. The six fixtures contributed 15, 21, 39, 48, 12 and 2, respectively, in the order shown in [the scan](diagnostics/notehead-audit.mjs). Musette, Five White Keys, C Major Scale, C Major Chords and Expressive Playback Demo contributed 241, 24, 30, 30 and 32. There were 43 exclusions, no unavailable mappings and no candidate fallback. One deliberately missing mapping was counted separately in the test.

Two discrepancies were confirmed against unmarked ink. Both are wrong sibling heads in [Feedback noteheads](diagnostics/fixtures/feedback-noteheads.musicxml), part P1, staff 1, voice 1, first attack, pass 1. Orange is current, cyan indexed. Coordinates use root SVG units and zero-based chord indices.

| OSMD | Measure / visit | Note, index | Current | Indexed | ΔX, ΔY | Observation |
| --- | --- | --- | --- | --- | --- | --- |
| 1.9.7 | 2 / 2 | A4, 0 | 431.26, 287.61 | 419.99, 292.61 | −11.27, +5.00 | [A4 lands on B4](diagnostics/osmd3/1.9.7-A4.png) |
| 1.9.7 | 3 / 3 | D5, 1 | 667.63, 272.61 | 656.36, 277.61 | −11.27, +5.00 | [D5 lands on E5](diagnostics/osmd3/1.9.7-D5.png) |

The separate [beam study](diagnostics/fixtures/beam-contours.musicxml) yielded 21 green and 21 red centers per layout. All 16 beamed pitches stayed on their heads, including repeated pitches, and the 1.9.7 score paths and transforms survived painting and clearing. The dotted trill, accent, fingering, lyric and grace passage showed no disagreement. The owner's measure 60 remains unidentified.

The competing A4 test found a grading risk. At cursor X 199.67, the shifted chord's A4 at 210.95 loses to another part's A4 at 199.68. Indexed centers tie at 199.68 and would select the first part instead. Keep matching on its existing primary anchor during any future marker experiment.

### Owner's Mozart K.397

Original MXL, SHA-256 `4a5703d8cefd6e81498465f984049e17e72c20347de8727d9a6d810a3f074e8a`, 111 measures. Keep the MXL and image crops local. The 1.9.7 scan compared 1,516 attacks, with 277 rests, 26 tie continuations, 11 hidden notes and one grace note excluded. No unavailable mappings or fallbacks.

**Reproduced a staccato error.** Measure and visit 30, first pass, P1 staff 1 voice 1, A4 sixteenth at 7/16, chord index 0. The current center (375.20, 3160.45) is on the staccato dot below the head. The indexed center (375.20, 3150.47) moves by (0.00, −9.99). Verified against the unmarked rendering and XML. This was the sole difference over one unit. No discrepancy in 53–56, 60 or 69 at this layout. This file's measure 60 lacks a trill.
