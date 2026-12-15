# Release checklist after v1.61

Use the exact folder you intend to ship. Work through the devices you support and record any unavailable platform as unverified. [Automated checks](DEVELOPMENT.md#release-rehearsal) · [Draft release notes](RELEASE_NOTES.md) · [Release tasks](TODO.md#before-the-next-release)

## Protect your library first

- [ ] In your usual browser profile, record the address, port and version. Export **Backup Library** from Scores and **Backup All Settings** from Settings. Verify both files are nonempty and store them outside the app folder. Keep your current installation.
- [ ] Use a **separate browser profile** for a restore rehearsal. Import the library and settings, reopen a familiar piece and check the PDF, measure boxes, hand assignments, routing and LED offsets. For backups made with this build also check a saved loop, a one-note override and a completed MIDI attempt. The v1.61 release predates those features. Stop if something is missing. Do not clear site data.

## On your piano

- [ ] **Launch and connect.** Extract the ZIP to a folder with spaces on Windows and on Mac if available. Double-click the desktop launcher with Node installed. One tab should open at `http://127.0.0.1:5500/` with the expected version under **Settings → About**. Try a second launcher. It should report the busy port without opening a tab or stopping the first server.
- [ ] **Check MIDI.** Select your real input and output. Open **Settings → Connection check** and play low, middle and high keys softly and loudly. Verify the note, channel and velocity. Unplug and reconnect, confirm the same selection returns and listen for doubled or stuck notes. Check your saved audio and MIDI routing after changing modes.
- [ ] **Listen through a repeat.** Use a familiar score with first and second endings. In Realtime, enable the metronome, loop the passage and try a slower tempo. Check the count-in to first beat, rests, holds, backward repeat, skipped ending, loop restart, pause and resume. The click, sound and cursor should stay together.
- [ ] **Check grading.** In Wait for Me, try a wrong key, a partial chord and the last note of a loop. It should wait for the correct remaining notes. In Follow Me, play one hand slowly and speed up. Check that the other hand follows. Pause and reset while holding keys. Sound and lights should stop. Return from another app and play again.
- [ ] **Try a long piece.** Play for at least 10 minutes. Zoom, resize and move through a dense passage with sloping beams, shifted chords, dots or ornaments. Check for increasing lag, displaced markers or drift after resize. Pause to review earlier mistakes. Save the measure number and a debug capture if a marker lands on a dot or accent.
- [ ] **Try your own files.** Open a familiar MXL and attach a PDF or scan. Recheck a corrected measure and note position in PDF and Side by side after saving and reopening. If you use desktop Audiveris, run a known PDF and review both hands and repeats before relying on the result.

## On your lights and tablet

- [ ] **WLED.** Test a low key, middle C and a high key over HTTP JSON. Check direction, calibration, hand colors and Pause. On desktop, start the helper and switch to DDP. Stop the helper, wait for HTTP JSON fallback and use **Re-send LEDs**. Restart it. Verify the actual lights follow your playing on each transport.
- [ ] **iPad.** Run the Wi-Fi launcher. On the same network enter the printed LAN address, including `http://` and port, in MIDIWeb. Connect the piano and test HTTP JSON if used. Rotate in fullscreen, try the floating Pause, move the split divider, scroll the PDF and save both backups to Files. Verify that opening a guide and returning to practice works.

## Before publishing

- [ ] Check the [five demos, converter notices and source downloads](VENDOR_INVENTORY.md#release-review) in the final ZIP and on the site. Link the matching source instructions beside the download. Open Five White Keys from Quick start and try a MIDI or MuseScore file from your own collection. Check [known limitations](RELEASE_NOTES.md#known-limitations) against your results.
- [ ] When preparing the release, set the [manifest and fallback together](DEVELOPMENT.md#version-and-release-policy). Test the final version on a returning browser and a clean profile. Open Help, LED setup and a saved PDF. Verify that the hosted site and extracted ZIP show the intended version and the same controls. Check both the public address and any installed shortcut.

Record the platform, browser, version, score, measure, expected result and what happened for any failure. Treat missing saved data, a repeat that stalls, stuck output or startup failures as reasons to pause the release and investigate.
