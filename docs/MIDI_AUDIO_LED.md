# MIDI, audio, virtual keyboard, and LED output

Sources: [midi.js](../js/midi.js), audio/input/preview functions in [trainer-core.js](../js/trainer-core.js), [led.js](../js/led.js), and [helper/server.js](../helper/server.js).

## MIDI input and device lifecycle

`setupMIDI()` requests Web MIDI and subscribes to connection changes. Settings → MIDI Setup distinguishes an unavailable browser API, a rejected access request and an empty list of inputs. A saved port ID is retained through disconnection. When that port returns, the app binds the current input object, including a replacement with the same ID.

The connection check reads only the last note-on that passed the selected channel and echo filters, after the normal `triggerVirtualKey()` call. Its note, channel and velocity live in memory and reset on a port or channel change. The panel reads existing state every half second while open. An open library or available preference store does not guarantee space for a future save.

Selected channel 0 means Any, otherwise channels are one-based 1–16. Note-On with velocity above zero calls `triggerVirtualKey()` with the original event timestamp and input channel. Note-Off and velocity-zero Note-On call its release path. Other MIDI commands are not practice input. In particular, incoming sustain CC and pitch bend do not implement a pedal-aware grading model here.

The outgoing echo list records status/pitch/velocity for approximately 120 ms and is bounded. Input with exactly matching recent bytes is suppressed to prevent feedback loops. This is a heuristic, not physical-device attribution: legitimate matching input during the window can also be suppressed. Preserve/measure this distinction before tuning the window.

Input changes detach the old handler and release its live notes through the same path. Changing the channel filter releases only excluded channels. The trainer tracks live input channels and virtual keys separately for each pitch, so `pressedKeys` and held feedback remain active until the last source releases. Releasing a monitored note uses its original output and channel.

## Virtual input and playable range

The virtual keyboard sends through the same `triggerVirtualKey()` grading and routing path using source `ui`. Multiple fingers can hold a chord. Two fingers on one pitch keep it down until both lift. Cancellation, loss of pointer capture, window blur and page hiding release the corresponding contacts. Input is graded immediately, even while piano sounds load. Only notes still held when loading finishes can start a delayed sample.

Run [the live input browser checks](../tests/live-input-browser.cjs) against a local server with Playwright and Chrome using `node tests/live-input-browser.cjs`. The checks use an isolated browser profile, simulated MIDI ports, delayed audio readiness and browser touch events. Physical disconnects, audible routing and iPad multitouch need separate device checks.

Full piano range is MIDI 21–108. Smaller keyboard sizes are implemented by symmetric trimming of the 88-key range, not by a configurable lowest key. For example, 61 keys derive MIDI 34–94; many physical keyboards have a different endpoint layout. Check actual hardware before assuming key count maps its full span. `isMidiInPlayerRange()` filters required score targets, so a range mismatch affects grading as well as LEDs.

`renderVirtualKeyboard()` combines expected, held/correct, wrong, active, out-of-range, and future-preview states. The preview timeline is also used by early-grace matching; invalidating it after role/range changes is behaviorally important even when LED hardware is disabled.

The existing selector and its endpoints remain unchanged:

| Keys | Lowest MIDI | Highest MIDI |
| --- | --- | --- |
| 88 | 21 (A0) | 108 (C8) |
| 76 | 27 | 102 |
| 73 | 28 | 100 |
| 61 | 34 | 94 |
| 49 | 40 | 88 |
| 37 | 46 | 82 |
| 32 | 49 | 80 |
| 25 | 52 | 76 |

Both endpoints are included. Changing size pauses active practice/count-in through the existing stop path, clears transient feedback/reservations and rebuilds current score targets and preview state. This restores newly playable notes on expansion and records excluded notes on shrink; accuracy totals remain intact. Selecting the same size does not restart the current attempt. Startup restoration does not trigger this reset. Score playback scheduling, live-input routing, saved size format and per-MIDI LED calibration are unchanged.

The October 30 checks cover every listed size and real-score size changes; see [keyboard regression instructions](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#keyboard-size-checks). Key count alone does not identify a physical keyboard's pitch endpoints. A future endpoint-learning/custom-range option remains optional pending an actual device mismatch; no new controls or device detection were added.

## Audio and MIDI routing

| Source | Local audio/MIDI bucket |
| --- | --- |
| Selected score hands | `hands`, further gated by mode playback-hand selection |
| Assigned accompaniment | `other`, gated by `HandAssignment.playAccompaniment()` |
| Live MIDI keyboard | `instrument` |
| Virtual keyboard | `virtual` |

Local and MIDI destinations have independent flags. Wait for Me mutes score hands and backing tracks while preserving these choices. Live input monitoring and the metronome have their own controls. In Follow Me, **App plays** lists the other hand and enabled accompaniment when you practice one hand. Choose **Both** for accompaniment alone. Live MIDI monitoring alongside your piano's own sound can double the sound.

The bundled Standard piano prefers OGG where supported and otherwise uses MP3. Each root covers a small group of nearby pitches, in three-semitone steps from A0 to C8. A virtual key can request its nearest Standard recording immediately while the selected layered piano prepares. `ensureLiveAudioReady()` resumes the audio context before waiting for samples. Ordinary gestures and focus recovery can unlock audio without loading a piano.

**Loading piano sounds…** covers preparation for the first sampled score or monitored MIDI input. Switching scores on the same page reuses the active piano. A new tab or reload rebuilds it when needed. Browser caching depends on the host. The bundled local server uses `no-store` and serves the files from the host computer. [Browser measurements](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#practice-notice-and-piano-sample-reuse)

Selecting Follow Me applies a lower Tone look-ahead/update interval/latency profile. Selecting another mode restores the captured default profile. The choice is based on mode, including when paused. Changes to context timing can affect metronome and monitoring together.

### Piano quality

Choose **Audio / Routing → Playback sound → Piano quality**. The same piano plays the score and your live keys. The RAM estimate covers the selected piano samples. The browser, score, decoder and any other piano still in memory use additional RAM.

For lower memory use, choose Standard or Enhanced. All available pianos work with [expressive score playback](#optional-expressive-score-playback) turned off. A velocity-sensitive MIDI keyboard can still play different layers.

| Piano | Recorded levels | Approximate sample RAM |
| --- | ---: | ---: |
| Standard | 1 | 155 MiB at 48 kHz output |
| Enhanced (default) | 4 | 189 MiB |
| Studio (desktop) | 8 | 1.2 GiB |
| Concert (desktop) | 16 | 2.4 GiB |

Standard and Enhanced take effect automatically. Selecting Studio or Concert shows its RAM estimate and leaves the current piano in use. Click **Apply** to start loading. Once the new piano is ready, the browser saves it. If loading fails, the previous saved choice survives a reload.

On reopening, a saved Studio or Concert waits until the app needs piano audio, even with MIDI monitoring already enabled. Opening a score, enabling monitoring or playing a key can start loading without another **Apply**. A first live key can use Standard while the larger piano loads.

**If memory runs low**, the browser may slow down or close the tab. Reopen the app and choose **Audio / Routing → Playback sound → Reset to Standard** before opening a score or playing a key. This also works during a load. It pauses playback, cancels the switch and saves Standard. Your scores, MIDI routing and other preferences stay intact.

For a keyboard, enable **App Audio → Routing → MIDI In**. Play the same key softly and firmly. With Enhanced, Studio or Concert, the piano changes tone as well as volume. **MIDI In Boost** adjusts monitoring gain after the recording is chosen. MIDI Out keeps its own destination and original velocities. Turn on **Expressive score playback** to hear written dynamics.

The app remembers your choice in `pt_pianoQuality` and includes it in settings backups. New profiles and a settings reset use Enhanced. The previous Simple synth switch is ignored. Older settings keep their sampled piano, including choices saved in `pt_enhancedPianoEnabled`. The former desktop `lossless` option maps to Studio. On a tablet, a desktop-only preference uses Enhanced without overwriting the saved value.

#### How the levels work

Each strike plays one recording. Standard varies gain with velocity. Layered pianos use the following ranges before monitoring boost, then apply the normal gain. Virtual keys and ordinary unmarked score notes use 100. The boundaries affect playback only.

| Piano | Lowest MIDI velocity in each range | Original takes in order |
| --- | --- | --- |
| Enhanced | 1, 45, 69, 101 | 3, 7, 11, 15 |
| Studio | 1, 31, 41, 49, 61, 77, 93, 109 | 1, 3, 5, 7, 9, 11, 13, 15 |
| Concert | 1, 27, 35, 37, 44, 47, 51, 57, 65, 73, 81, 89, 97, 105, 113, 121 | 1 through 16 |

All three layered pianos share [one set of MP3 recordings](../assets/audio/salamander-studio/SOURCE.md). Each is level matched to its Standard root over the first 300 ms. Enhanced decodes only its four takes at 24 kHz and fades longer tails in memory. Studio and Concert keep the full decay at 48 kHz. Going from Studio to Concert loads just the eight additional takes per pitch. Going back reuses the original eight.

The player loads four files at a time and switches when the new piano is ready. Held keys release on their original sampler. A stale timer or key-up cannot release a newer score attack. Pause and Reset release the current and retiring samplers. If a layered piano fails to load, the previous sound remains available. Choose **Retry piano sounds** to try again. [Measurements and tests](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#piano-quality-checks)

### Optional expressive score playback

**Audio / Routing → Playback sound → Expressive score playback** starts on for new profiles and after **Reset All Settings**. Turn it off for an even practice track. Changing this option during playback or count-in pauses the score. Mode changes preserve the preference.

**Respect staff-specific dynamics** starts off for each score. It becomes available with expressive playback on and a score containing a two-staff instrument. Turning expressive playback off grays out the choice and keeps it saved. Changing either checkbox pauses active playback or count-in.

| Single MusicXML marking | Default | With staff-specific dynamics |
| --- | --- | --- |
| Between the staves | Both staves | Both staves |
| Above the top staff | Both staves | Top staff only |
| Below the bottom staff | Both staves | Bottom staff only |
| Placement missing or unclear | Both staves | Both staves |

The option uses explicit direction placement and staff in the exported score. This is a hint about the composer’s intent. Leave it off if the editor moved marks outside the staves just to make room. It covers fixed and one-time dynamics, compound markings and hairpins. For hairpins, the placement at the start of the wedge determines which staves are affected. All voices on the affected staff follow the mark, even if you change hand assignments. Articulations keep their own voice rules. See [Clementi examples](DEVELOPMENT.md#clementi-dynamics).

The app saves `pt_expressivePlaybackEnabled` in the browser and in settings backups. Existing profiles and imports keep their saved choice. An older profile or backup with no entry keeps expression off. Turning expression off leaves the selected piano and live MIDI touch response available.

`js/score-expression.js` combines parsed OSMD expressions with read-only MusicXML wedge, placement and pedal metadata from `js/score-expression-source.js`, without changing notes, engraving, cursor timing or expected-note matching. It supplies output parameters to the existing score-routing path, including deferred Follow Me accompaniment. The same velocities and durations reach App Audio and MIDI Out; live keyboard/virtual input and metronome behavior are unchanged.

- Fixed levels use MIDI velocities `ppp=28`, `pp=40`, `p=56`, `mp=72`, `mf=88`, `f=104`, `ff=116`, `fff=124`. Unmarked notes retain 100. Ordinary accents add 24 after any gradual-dynamic calculation, capped at 127. This emphasis is an application playback convention rather than a notation standard; these values are not grading criteria.
- **Single accents** apply to the marked voice entry, including its chord. An ordinary accent adds 24 and marcato (strong accent, either orientation) adds 32. The other hand can play without the accent.
- **One-time dynamics** *fz*, *sfz* and *sf* add 32 to the current velocity. *sffz* adds 40. Only the strongest boost applies at a given attack, capped at 127. For example, *p* → *fz* → the next note plays at 56 → 88 → 56. A crescendo or diminuendo continues through the emphasis.
- **Compound dynamics** *fp* and *sfp* use a fixed attack of 104 and 116 respectively, then *p* (56) for subsequent attacks until the next change. A crescendo leading into the mark aims for its initial attack. These are playback choices for piano. They do not change the volume of a sustained note or add a second attack.
- By default, a single dynamic applies to **all staves and voices of the same instrument**. If a piano score puts *f* on the lower staff and a later *p* on the upper staff, both hands play softer from their next attacks. Other instruments keep their own dynamics.
- Different markings at the same position keep their own staff levels until the next shared change. An unmarked third staff uses 100 if the marked staves disagree. MusicXML exports can omit the editor’s intended scope, so a lone marking intended for just one hand may affect both.
- Crescendos and diminuendos change velocity linearly with score position on each new attack. The first later fixed marking that applies to the staff sets the target if it falls within the span or at its end and agrees with the direction. Simultaneous targets follow the same staff rules. Otherwise the change is 16 velocity units, bounded to 28–124. Each new span starts from the current level. A fixed marking takes effect at its written position even when it conflicts with an earlier ramp. Notes already sounding keep their original attack.
- Untied notes normally use 90% of written duration. Staccato uses 50% and staccatissimo uses 25%. Each applies to the marked voice entry alone, even when another voice starts at the same time. Tied notes retain combined sustain. Rhythmic advancement, feedback/LED sustain timing and tie-continuation exclusions retain their existing rules.
- Grading uses the existing expected-event/pitch rules, independently of the output gate. A staccato sound ending does not close the input window; Realtime retains its normal event boundary, while Wait/Follow retain their required-note progression. Played hold duration and velocity are not expression-grading criteria: a staccato marking does not require an earlier release, and dynamics/accents do not require harder or softer playing. See [grading regression evidence](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#expression-grading-checks).
- For sampled staccato and staccatissimo attacks, Tone captures an 80 ms release envelope and the shared one-second default is immediately restored. No samples are added or replaced. Ordinary/live attacks keep the existing envelope.
- With expression enabled, simultaneous requests for the same MIDI pitch share the longest duration and strongest velocity on each destination. A shared pitch uses the short release only when every contributing request is staccato, so a staccato voice cannot cut an ordinary unison short. Immediate/deferred phases and local/MIDI destinations are kept separate. Source notes, individual feedback anchors and disabled playback are unchanged; this does not redesign overlapping-pitch lifetimes across different score events.
- Dynamics are queried by source position rather than playback history, including seeks and repeats. Cached metadata belongs to each loaded OSMD sheet; rebinding clears its previous source and resolver caches. Valid score-partwise source parts supply wedge start/stop positions from the MusicXML stream, mapped by part ID, staff identity and measure ordinal onto OSMD measure starts. Divisions, note durations, backup and forward determine only this expression clock; grace notes and additional chord tones do not advance it. Wedge numbers pair starts/stops within a part, with the starting staff retaining ownership. Only offsets marked `sound="yes"` affect playback, following the [MusicXML offset rule](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/offset/); graphical placement never moves the playback boundary.
- Source wedge metadata replaces parsed wedges for each valid mapped part, recovering boundaries that OSMD shortened or collapsed. Missing, unsupported, malformed or ambiguous source parts retain the OSMD fallback; other valid parts remain usable. Text `cresc.`/`dim.` stays on OSMD's parsed spans, which may be auto-closed at score end. Fallback spans retain parsed ending offsets, and missing, invalid or nonpositive spans are ignored. The source parser never adds required notes or changes grace/cue-note matching. See [loading and source identity](SCORES_AND_STORAGE.md#import-paths-and-source-identity).
- Rubato, fermatas and other articulations are outside this feature. Standard changes gain with velocity. Enhanced, Studio and Concert also select a different take when a new attack crosses a layer boundary.

Validation and remaining listening/device acceptance are recorded in [Development](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#basic-expression-checks) and the [GitHub checklist](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/TODO.md).

Input boost affects local MIDI monitoring velocity. MIDI output volume is CC11 expression on the selected output channel; note velocities are separately normalized. Metronome output uses channel 10, independent of that selected channel. Devices differ in whether channel 10 produces percussion; verify on the user's instrument.

Saved MIDI output restoration applies the current CC11 expression level after selecting the available destination. Preference initialization runs before asynchronous WebMIDI access, so its earlier volume update alone cannot initialize a device. Restoration now sends the level on startup and device repopulation/reconnection; manual output/channel changes retain their existing sends. Missing/disconnected/None outputs receive no message, and restoring only an LED destination does not send playback expression. See `tests/midi-output-init.cjs` and the [issue #17 change record](CHANGELOG.md#2026-10-20-saved-midi-output-volume-initialization-no-application-release). Physical loudness remains device-dependent and needs acceptance separately from captured MIDI bytes.

Pause/reset attempts local release-all and MIDI CC64=0, CC123=0, and CC120=0. Scheduled score MIDI note-offs and sampled-score releases are now run-owned and cancelled on stop, preventing a previous run from releasing the next run's repeated pitch. Short channel-10 metronome note-offs still complete against their captured output to release clicks. See [playback lifecycle](PRACTICE_ENGINE.md#stopreset-boundaries-and-verification). Scheduled score notes retain the original port and channel until their release. When the route changes, Pause and Reset also release pending notes on earlier destinations. [Simulated output tests](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#simulated-devices-and-final-measures) cover these transitions. Physical devices still need a listening check.

`getSelectedMidiOutOutput()`, `sendMidiOutNoteOn()`, and `sendMidiOutNoteOff()` are declared in both `midi.js` and the later core script. Classic-script load order means the core declarations win at runtime. Consolidating them requires deliberate comparison of velocity/channel/echo behavior, not deleting a seemingly unused duplicate blindly.

### Written sustain pedal

**Expressive score playback** automatically follows timed sustain pedal markings in Realtime and Follow Me. A marking on either staff covers all the notes the app plays for that piano, even with staff-specific dynamics enabled. Other instruments need their own markings. Wait for Me keeps automatic hand playback off. Your live keys, grading, visual highlights and metronome are unchanged.

The score must supply a release. A printed line or *Ped.* symbol works when the export contains paired [MusicXML pedal events](https://www.w3.org/2021/06/musicxml40/musicxml-reference/data-types/pedal-type/). A change lifts and reapplies the pedal. Line breaks, plain text and unpaired starts do not create guessed holds. Paired [damper-pedal sound controls](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/sound/) take precedence where they overlap printed markings. Numeric levels use 50% as the on/off threshold. Continuous half-pedaling and sostenuto are unsupported.

If the pedal is down when a score note would normally end, the app delays its sampler release and MIDI note-off until the lift. It sends no channel-wide pedal-down message. Repeated pitches can sound again. Pausing, resetting, jumping or wrapping a loop clears held notes. Starting inside a hold sustains newly played notes without replaying earlier attacks.

### Expression comparison demo

Open **Scores → Demo Scores → Expressive Playback Demo**. This original CC0 study lasts about 20 seconds at its written quarter-note tempo of 96. Use Realtime with right-hand playback enabled, leave volume and tempo unchanged, and compare from the beginning with **Expressive score playback** off and then on. Toggling the option pauses playback, so restart the passage after switching it. The left hand rests throughout to keep the comparison clear.

| Measures | Listen for with expression enabled |
| --- | --- |
| 1–2 | The same short motif first sounds ordinary, then detached under the staccato dots. |
| 3–4 | Repeated C notes first sound even; the marked beats 2 and 4 in measure 4 gain emphasis. |
| 5–6 | Repeated C notes grow from **pp** to the written **f** on the last note of measure 6. |
| 7–8 | The same pitch becomes softer from **f** to **pp** on the final note. |

Explicit starting and ending levels make the ramps unambiguous and much larger than the modest targetless default. There are no articulations within the ramp sections and no sustained melody covering them. Expression off uses velocity 100 and the ordinary gate throughout.

To compare pianos, leave expression on. Replay measures 5–8 at the same volume, first with Standard and then with Enhanced, Studio or Concert once the selected piano is ready. Listen for the change in attack and brightness as the repeated C grows louder and then softer.

Separate successive crescendos without ending dynamics do accumulate the chosen +16 steps, bounded at 124; diminuendos are bounded at 28. Written fixed dynamics reset the level. Replaying, seeking or looping the same passage does not add another increase/decrease: the result is determined by source position. The engine retains this modest default; the demo uses written targets for a clear comparison.

## LED pipeline and mapping

The core computes desired key states. `LedEngine` maps them to an RGB framebuffer used for WLED. The former simulator display is disabled. The [virtual strip test](../tests/wled-practice-browser.cjs) reads the live frame and compares it to outgoing packets. Mapping uses MIDI position within the derived player range, optional reverse, rounded LED index, and per-key calibration offsets clamped to strip length. Brightness and future brightness are separate multipliers. Preview shows one upcoming event.

| State | RGB intent |
| --- | --- |
| Expected LH / RH | Blue / green |
| Correct/active | Warm gold |
| Wrong | Red |
| Future | Dimmer hand color |
| Calibration | White |

MIDI lights receive the expected keys as note messages on the selected channel. WLED receives the full RGB palette. Low-velocity mode uses velocity 1 instead of 100. Active lights and the strip test retain the output and channel that received their note-ons. Changing devices or channels releases the old lights before showing the current targets on the new destination.

### Optional black-key colors

**Settings → LED Setup → Colors → Use distinct colors for black keys** is WLED-only and off by default. It saves `pt_ledBlackKeyColors` in localStorage and participates in Settings backup/import/reset. Older backups without the preference restore off. Enabling it immediately refreshes the existing shared LED framebuffer; switching output modes preserves the preference.

Expand **Customize colors** to use a color picker, type a six-digit hex value, or enter RGB as three comma-separated integers from 0 to 255. Left and right hands default to blue and green. Enabling distinct black keys reveals the two extra colors, initially violet `#6000FF` and teal `#00FF80`. Disabling the checkbox uses the ordinary hand colors for every key and remembers the extra colors. The strip uses physical key position regardless of score spelling.

Active and correct notes share gold `#B98219` by default. Wrong notes default to red and calibration to white. Master brightness scales the whole strip. Future notes use their hand color with the additional Future brightness setting. At very low brightness RGB rounding can obscure a tint. The virtual keyboard has its own display colors.

Changes save locally in `pt_ledPalette` and travel with settings export/import. Older backups use the original palette. **Reset colors to defaults** restores all seven colors and preserves brightness, the black-key checkbox and calibration offsets. [Checks and limits](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#black-key-led-color-checks)

`WLEDController` deduplicates frame signatures, keeps the newest queued frame, schedules flushes by animation frame, handles HTTP/helper timeouts, clears/reconnects the strip, and maintains status. Local `LedEngine.renderOutputs()` is also called continuously by the core's animation-frame loop. Frame deduplication limits network sends; animation-frame invocation does not mean every frame was sent to hardware.

## Transport contract

Selecting DDP with WLED configured starts the same helper monitor as configuring a controller address. On helper loss check **Active** and **Helper** in LED Setup. HTTP JSON handles subsequent updates. After recovery the helper receives the current frame. Switching to HTTP JSON or disabling WLED stops the periodic helper check. [Simulated loss and recovery](../tests/first-session-browser.cjs)

When switching away from WLED, the browser remembers the old destination, drops queued frames, stops any strip test and waits for outstanding sends before sending black. A failed helper clear falls back to direct HTTP. Re-enabling the same strip during cleanup allows the current keys to repaint. Pause and Reset discard held-key frames. Stop Test restores the current keys after the last test packet finishes. [Browser regression and loopback checks](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md#candidate-checks-on-december-15)

| Path | Implementation |
| --- | --- |
| WLED direct HTTP | Browser to `http://<wledIp>/json/state`; status through `/json/info`; tries JSON payload variants and a no-CORS fallback |
| Helper health | `GET http://127.0.0.1:4818/api/health`, with optional debug query |
| Helper frame | `POST /api/wled/frame` with `transport`, `wledIp`, `ledCount`, `sequence`, `clientSessionId`, `timestamp`, RGB `frame`, optional `debugEnabled` |
| Helper clear | `POST /api/wled/clear` with destination/count/session and bounded repeat request |
| DDP | Helper sends RGB data over UDP port 4048 |

The helper is optional, transport-only, and bound to localhost; there is no MIDI bridge. It supports HTTP JSON and DDP, but the app normally uses it for DDP only. DDP selection falls back to direct HTTP when helper availability is absent. A no-CORS send can return without readable confirmation; UI success is not proof that LEDs physically changed.

The helper keeps last sequence by IP/client session, skips older numbered frames, normalizes RGB values, and exposes last-frame status. JSON bodies are bounded to approximately 5 MiB. It does not currently bound all numeric `ledCount` inputs or expire sequence-map sessions. Preserve localhost binding and transport-only scope; any wider service exposure would require a separate design review.

Helper package metadata says 0.1.0 while `/api/health` reports runtime `HELPER_VERSION` 0.1.2. Document which is being inspected; do not use package version alone to infer protocol capabilities.

LAN app hosting does not expose the computer's helper to an iPad. Direct HTTP connectivity depends on the actual browser/network permissions. [Development](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md) covers launchers; [LED setup](LED-Setup.md) covers hardware/calibration.

## Acceptance evidence

The October 20 browser smoke check reached startup, starter library, and score rendering through Live Server. WebMIDI was denied in that separate test browser. It did not verify physical input, latency, audio listening, metronome synchronization, or LED hardware. Use the [development matrix](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md) for those checks and record actual device/browser details.
