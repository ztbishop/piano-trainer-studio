# Practice and menu controls

## Ownership

- `index.html` owns the original menu rows, numeric/range IDs, labels and bounds.
- `style.css` owns their layout and existing range tracks/thumbs. Its final **Coarse numeric controls** block owns the added button groups and scoped responsive adjustments; earlier menu overrides remain in place.
- `js/numeric-controls.js`, loaded after `trainer-core.js`, wraps nine existing numeric inputs with horizontal minus/plus buttons. It is presentation-only and dispatches a single bubbling numeric `change` event per effective button action. It does not install slider handlers, write preferences, or call the renderer/scheduler.
- `js/trainer-core.js` retains the existing tempo, audio, MIDI boost and zoom validation/application handlers. `js/led.js` retains brightness validation, persistence and output behavior. `js/toolbar-ui.js` owns opening/closing menus.
- `js/practice-ui.js` displays recently opened scores, practice status and results, and virtual key sizing. It delegates score opening to `ScoresUI.openScore()` and retries to the existing Reset and Play actions.

## Numeric controls

Sliders and native numeric keyboard arrows retain one-unit steps. Direct numeric entry retains existing integer validation and ranges. Coarse buttons move to the next/previous multiple of five: 73 increases to 75 and decreases to 70. Values clamp to the existing bounds, including Master brightness's minimum 1. Blank entries are left to existing validation; disabled numeric fields disable their buttons too.

Enabled coarse controls: BPM, Speed, metronome volume/level, App Audio volume, MIDI Out volume, MIDI In Boost, score Zoom, and Master LED brightness. Future note brightness uses the same button layout but changes by **1**, within its existing 0–100 range. Its slider and typed entry retain one-unit precision. Looper retains its existing plus/minus, one-measure steps and hold-to-repeat. LED count and transpose remain unchanged. New buttons have ordinary click/keyboard activation, without hold-to-repeat.

Zoom's range `input` updates its preview values only; range `change` applies zoom and rerenders through `applyZoom()`. The adapter preserves these listeners. A Zoom button commits through the numeric field's existing `change` handler once. Do not dispatch both `input` and `change` for a button or introduce rendering on range `input`.

Button targets are 40px square. Existing numeric box widths and range thumbs are retained. Flexible tracks shorten to fit. At widths up to 760px, affected Audio, Display and brightness rows put the label above the slider/buttons; Tempo uses two columns where needed. These rules are scoped to adapted rows, not a global menu redesign.

## Checks

Run `node tests/numeric-controls.cjs` for isolated adapter cases (off-grid steps, bounds, disabled state, blank entry and one numeric commit without changing range handlers). It also executes the actual zoom binding source with mocked rendering/storage: preview input must neither render nor save, and committed changes must render once. These mocked checks do not establish browser layout, actual engraving or hardware correctness.

Follow [Development](https://github.com/ztbishop/piano-trainer-studio/blob/dev/docs/DEVELOPMENT.md) for browser/hardware checks. Verify native typing and blur, both buttons, keyboard activation, slider one-unit movement, bounds, disabled controls, persistence and responsive fit. For Zoom, compare the SVG during a drag and after release; score rendering must wait until release. Exercise navigation/feedback after zoom on a built-in score. Actual validation and pending acceptance belong in [Change history](CHANGELOG.md).

## Menu organization and status

On a wide screen, the metronome, repeat arrows, speaker, monitor, sharps and flats, and question mark open Tempo, Loop, Audio / Routing, Display, Transpose and Help. Hover for names or use the keyboard. The Scores folder drops its label first. **⋯ More** appears when Help and Transpose move there together. As space decreases, Display, Audio / Routing, Tempo and finally Loop join them. The list contains only the hidden commands. At phone widths, a second row keeps Play, Reset and Practice accessible.

The empty notation pane offers **Open File**, **Try a demo**, **Set up a MIDI keyboard** and **Quick start**. A **Guitar Trainer Studio** link opens in a new tab. **Quick start** and **Help & Guide** open the same [first practice steps](../README.md#quick-start). Both Help and **Settings → About** link to the [player guide](../README.md) and [LED setup](LED-Setup.md). Play and Reset stay disabled until a playable score is ready.

Use the circled **?** beside **PDF** in Scores for the [built-in PDF exercise](../README.md#built-in-pdf-tools) or beside **LED Setup** in Settings for the [LED walkthrough](LED-Setup.md). Each opens a new tab and leaves the menu and music in place. Both work before loading a score or connecting a device.

**Settings → Connection check** shows the active MIDI input and output, last note and velocity, App Audio volume and input monitoring, lighting transport, and storage status. The panel reads existing state while open. Closing Settings stops updates. [Input and LED behavior](MIDI_AUDIO_LED.md#midi-input-and-device-lifecycle)

**Recently opened** shows the latest one to three library entries with folder names. The welcome screen adjusts to the space left by the keyboard and toolbar. Short landscape views place the shortcuts alongside the opening controls. The list refreshes when Scores closes with no score loaded. The complete library remains in Scores.

**Settings** shows **MIDI offline** without a selected connected input, **MIDI ready** with one, and **MIDI active** for 300 ms after an accepted note-on. Compact layouts can show just the gear and MIDI dot. The status remains the button's accessible description. The score and PDF use 12 px corners and the keyboard uses 7 px corners. Their 1 px outlines ignore pointer events and preserve pane and key dimensions.

Dragging a loop handle previews the measure numbers. Releasing it applies the new range, updates loop shading and saves the range once. Playback uses the committed range throughout the drag.

The Scores drawer groups Open File, save actions, PDF and Library tools. **Manage scores** and **Manage folders** operate on their respective lists. An attached PDF can be saved with a library score or as a copy. When the destination is ambiguous, the player chooses a saved entry. Replacing a saved PDF requires confirmation. See [score opening and replacement](SCORES_AND_STORAGE.md#import-paths-and-source-identity).

The status button beside Settings shows mode and accuracy above hands and effective BPM, including while looping or paused. **Loop** shows the committed measure range while enabled. When Loop moves into **More**, a small ↻ beside BPM indicates an active loop and **More → Loop** shows the range.

Open **Practice results** from the status button to see speed, loop range and note counts for the current attempt. Use **Reset score** or **Reset loop** to clear the current results and cue the start without playing. The toolbar Reset does the same thing. Both keep saved history. See [loop range and resume](PRACTICE_ENGINE.md#loop-range-and-resume).

After a graded key press, results suggest up to three measures with the most wrong or missed notes. Repeated visits count toward the same measure. Ties favor earlier measures. The numbers match the Loop controls. A timestamped MIDI attack that recovers a miss also removes it from the suggestions. Separating wrong and missed notes leaves accuracy unchanged.

Pause or finish, then choose a number under **Loop to review** to practice that single measure. With several suggestions, the range button includes every measure from the first suggestion through the last. For example, **4–8** includes measures 5, 6 and 7 as well.

Choosing a suggestion from results or history clears the current attempt, cues the first measure and focuses **Play**. The loop is temporary. Mode, hands and current speed stay in place. An active Speed Trainer run ends to keep that speed. Press **Play** when ready.

You can adjust the range or try several suggestions. In **Loop** (or **More → Loop**), **Return to previous loop** restores the range and on/off state from before your first suggestion. **Save this loop** makes the current selection permanent and resumes normal automatic saving. Loading another score discards a temporary selection.

### Practice history

Choose **History** in results or expand **Practice → Practice history**. The scrollable list shows the newest attempt first, with local date and time, score, mode, hands, speed at completion, loop range if active, accuracy and note counts.

For saved suggestions, open the same score and choose the hands shown in the entry. Identical titles alone cannot enable a review. The buttons stay disabled during playback and when a measure falls outside the loaded score. Older entries without recorded suggestions remain summaries.

Start at the score or loop entrance and finish with at least one graded MIDI attack. Realtime, Wait for Me and Follow Me all count, including 0% attempts and consecutive identical loop passes. Pausing and resuming create no extra entries. Listening, automatic misses alone, virtual keys alone, interrupted runs and partial starts are excluded. After jumping or changing mode, practice hands or loop range during an attempt, use Reset for a fresh attempt or finish the next full loop.

**Clear history** asks for confirmation and leaves the current results, library, recent scores and saved loops intact. See [history storage](SCORES_AND_STORAGE.md#practice-history).

### Display and practice controls

**Display** groups the checkboxes for scrolling, measure highlighting, the keyboard and fullscreen playback. Expand **Layout & spacing** to change the notation layout, note spacing or [Auto Beam](RENDERING_AND_TRANSPOSE.md#auto-beam). The collapsed layout section summarizes the layout and spacing.

Expand **Display → Visible tracks** for scores with multiple instruments. A two-staff piano stays together.

- **Practice tracks only** is the default for new scores. It follows the active hands. If neither hand is active, all tracks appear.
- **All tracks** shows every instrument in score order.
- **Custom** opens the checkbox list. Each instrument marked **(practice)** stays checked and locked. Show or hide the other tracks without changing playback or grading. At least one track must remain visible.

Change roles in **Practice → Hand assignment**. Assigning a hidden instrument to an active hand brings it back immediately. When it leaves practice, the saved view applies again. Switching modes preserves the Custom list for that score.

An amber dot on **Practice** means the score has a [cross-staff suggestion](SCORES_AND_STORAGE.md#handvoice-roles). The notice above the mode selector explains why the hand color may change. **Use suggested voices** switches to Voice, includes **Fill from staff** and opens Hand assignment for review. Choose **Undo fill** to keep only the stronger suggestions and prior choices, or adjust a voice individually.

**Display → Key size** remembers **Fit all keys** or **Large keys**. Large keys initially center the keyboard and expose buttons to show lower or higher notes. This preference is separate from the [playable pitch range](MIDI_AUDIO_LED.md#virtual-input-and-playable-range) in Settings.

**×** in the keyboard’s upper-right corner and **Show keyboard** near the bottom of the score share the saved **Display → Virtual Keyboard** setting. **Fit all keys** spans the full width. In **Large keys**, the close button sits above the right navigation arrow. The restore shortcut stays out of the PDF marking area during editing. You can still use Display to show the keyboard.

**Display → Highlight current measure** adds shading behind the digital cursor. It starts off. The browser saves this choice across scores in local storage under `pt_measureHighlightEnabled`. Feedback under Practice and the [companion PDF markers](COMPANION_PDF.md) have separate controls.

#### Hand preview

Choose **Practice → Hand assignment → Preview/Edit** near **Assign by** to pause and inspect the score. You can do this before or after **Use suggested voices**. The suggestion opens the voice list and leaves preview optional.

- **Blue** shows the left hand and **green** shows the right. Accompaniment and ignored notes keep their usual ink. Preview temporarily shows all tracks and replaces the keyboard with a horizontal editor. Scroll the strip to reach more parts.
- Click or tap a notehead to highlight its staff or voice and bring its assignment into view. Switch from **Staff** to **Voice** to follow the same note to its voice when available. Selecting a note leaves its hand and the playback position unchanged. Tap the same note again to clear the highlight. If voices overlap on a notehead, additional taps step through them before clearing.
- Hover over a label to isolate a staff or voice. Click or tap the label to keep it highlighted while you scroll or zoom. Selecting another label moves the highlight. The **?** button explains the controls.
- When a note has a matched voice, **Apply to** starts at **Entire voice** in Voice mode or **Entire staff** in Staff mode. Choose **This measure** for just that voice in the selected bar, or **This note** for one pitch of a chord. Change the highlighted dropdown to **Left hand** or **Right hand**. Each new note selection starts at the whole voice or staff again.
- Amber marks identify overrides. **Overrides** shows their count. Open it to jump to a change, clear one entry or **Clear all**. You can also select a marked note and use **Clear note** or **Clear measure**. Removing a note override reveals any underlying measure assignment. These edits stay in the preview until **Done**.
- Tied notes share the first attack's hand. Repeats use the same written assignments on each pass. Overrides follow the score across Staff and Voice modes and take priority over whole assignments. [How the trainer stores overrides](SCORES_AND_STORAGE.md#handvoice-roles)
- Switch between **Staff** and **Voice**, try **Fill from staff** or **Undo fill**, or change individual roles. The colors update immediately. You can assign several staves to either hand. Imported MIDI files use the parts and voices produced by conversion, which can differ from the original channels.
- **Reset hands** previews the original staff assignments and clears all voice choices and overrides. **Undo reset** brings back the draft you had before resetting. To keep the staff and voice choices and remove just the exceptions, use **Overrides → Clear all**.
- **Done** applies changes and briefly confirms when the browser saves them for this score. If the changes are temporary, the message says so. **Cancel** or **Escape** discards edits made inside the preview. Both paths restore the keyboard and track preferences and leave playback paused. Zoom uses the normal saved notation zoom.
- Save the score to your library to include these choices in a [library backup or folder export](SCORES_AND_STORAGE.md#practice-data-in-library-transfers). The music file stays unchanged.
- In PDF-only view the trainer temporarily shows notation and returns to the PDF on exit. Side-by-side view keeps the PDF visible for comparison. You can scroll the page and adjust the divider. Editing and seeking on the PDF are suspended during preview.

#### Tempo and practice controls

**Tempo** opens BPM, speed, metronome and the separate **Play** and **Resume** count-in choices. The repeat count stays under **Loop → Loop Count-in**. Slider previews leave the status tempo unchanged until committed.

**Transpose** enables its own Reset after Apply. It sets aside the original companion PDF until Reset restores the original source, attachment and view. The toolbar Reset controls the practice attempt. See [rendering and transpose](RENDERING_AND_TRANSPOSE.md).

Practice retains modes, hand selection/playback and visual feedback, with Hand assignment in an expandable disclosure. A status line at the top of the Practice popup summarizes mode, practiced hands and an enabled loop range by reading the existing controls. The toolbar button remains a single line matching neighboring buttons and does not write settings or orchestrate playback.

Under Audio / Routing, [Piano quality](MIDI_AUDIO_LED.md#piano-quality) lists pianos in order of increasing layer count. The adjacent description shows the estimated RAM for the selected piano. Studio and Concert show **Apply** below the menu before loading. **Reset to Standard** is available there even on the welcome screen with a saved desktop piano. Routing labels are Assigned hands and Accompaniment (performance roles).

Settings lists MIDI and LED setup before About. Debug is in Advanced. Toolbar panels follow the actual toolbar height, including after rotation.

LED Setup places WLED colors between Brightness and Calibration. Expand **Customize colors** to edit or reset the strip palette. The black-key checkbox enables the two additional hand colors. [Palette and persistence](MIDI_AUDIO_LED.md#optional-black-key-colors)

## Keyboard navigation

Opening a toolbar panel by keyboard moves focus to its first visible enabled control. Escape dismisses the panel and restores focus to the launcher, or to **More** for a panel opened from that menu. An open dialog, popover or nested Scores menu handles Escape first. Loop boundary fields commit on Enter or blur and cancel on Escape.

Validate desktop and phone menus, disclosures, summary updates after mode, hand and loop changes, and keyboard dismissal of dialogs. The [library drawer browser checks](../tests/library-drawer-browser.cjs) cover recent-score opening, scoped search, selection focus, responsive layout and PDF replacement.

## Fullscreen practice

**Display → Hide toolbar during playback** gives the score the height of the toolbar from the start of count-in through playback. The blue Pause button beside fullscreen pauses and restores the toolbar in Realtime, Wait and Follow. Natural completion and Reset also restore it. Playing with the toolbar hidden leaves score taps and PDF navigation available. The preference starts off and is saved independently of fullscreen in settings backups under `pt_hideToolbarDuringPlayback`.

The score's fullscreen button and **Full Screen on Play** use the app's fullscreen layout on iPad, iPhone and in MIDIWeb. In MIDIWeb the toolbar sits below the browser's top controls. Desktop browsers use native fullscreen when available.

With Auto Scroll on, fullscreen practice reveals the current system's heading on Play and when following to a new system if the heading and staves fit together. When space is tight, the staves take priority.
