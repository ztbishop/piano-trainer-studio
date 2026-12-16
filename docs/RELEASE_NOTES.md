# Piano Trainer Studio • Release notes draft

Changes since [v1.61](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.61)

## Before updating

Open the trainer where your songs are saved. Download **Scores → Library backup & restore → Backup Library** and **Settings → Settings backup & restore → Backup All Settings**. In v1.61, look for **Library tools** under Scores and **Advanced** in Settings. Keep both files outside the app folder.

If you run locally, extract the entire new ZIP into its own folder and start the new launcher. Keep the same browser profile and address. The desktop address is still `http://127.0.0.1:5500/`. If the library looks empty, check the address and port first. **Do not clear site data.** To move your data, use **Import Library (Merge)** and **Import Settings**. Importing settings replaces preferences and reloads the app.

## New ways to practice

- Open **Audio / Routing → Playback sound → Piano quality** to try the new piano sounds. Enhanced is the default. On desktop, check the RAM estimate for Studio or Concert and click **Apply**. The browser saves the piano once it loads. If memory runs low, reopen the app and choose **Reset to Standard** before opening a score. If you previously used Simple synth, playback now uses your selected piano.
- New players hear written dynamics, accents and staccato by default. **Expressive score playback** can be turned off for an even practice track. Existing settings are preserved.
- Try **Five White Keys** in Wait for Me, then play **C Major Scale** and **C Major Chords** with both hands. The demos also include the Musette in D and the Expressive Playback Demo. Previously saved library copies stay in place.
- File import now uses webmscore 1.2.1. New MIDI file imports account for written and sounding pitches on transposing instruments. [Converter source, build instructions and notices](https://github.com/ztbishop/piano-trainer-studio/blob/main/assets/vendor/webmscore/SOURCE.md)
- Start a demo from the welcome screen or drop in a score. On a small screen, **⋯ More** holds the tools that do not fit. Try hiding the toolbar during playback and tap the floating **Pause** to bring it back.
- Use **Practice → Hand assignment → Preview/Edit** to see which hand plays each note. Follow a voice across staves, make exceptions for a measure or a single note, or use **Reset hands** to start over.
- Save a loop with each score. Finish a MIDI attempt to see your results and review difficult measures. Your library backup now carries saved loops, hand edits and recent practice history. Folder exports leave out history.
- The metronome keeps ticking through long notes and rests. Looping the final measure now restarts on time after a short last note or rest. You can set separate count-ins for Play, Resume and loops. A note shared by both hands at the same instant needs one key press.

## Practice with a printed edition

- Attach a PDF, paste a screenshot or import page photos alongside your digital score. Straighten a scan and check suggested measure boxes before saving.
- Choose a measure highlight, beat feedback or a precise note cursor. Try automatic placement, review the suggestions and fill in missing positions by hand. For new MIDI imports, the app uses printed noteheads to suggest positions and ignores the spacing created by the converter. Keep older library copies with any corrections you made.
- Creating a practice score from only a PDF with Audiveris on desktop is **highly experimental**. Start with a clean digital score when you can. Check **View → Notation** for what the app grades and keep the PDF in **Side by side** for reference.

## Setup and recovery

- **Settings → Connection check** shows MIDI input and output, the last received note, audio monitoring, lighting and browser storage. A missing piano or unreadable score now has a more specific recovery message.
- When you change MIDI Out, held score notes finish on the original device and channel. The next notes follow your new selection. Switching MIDI lights clears the previous strip.
- Windows and Mac launchers wait for the server to start before opening the browser. The Wi-Fi launcher now shows locally generated QR codes and MIDIWeb instructions. Reopen the codes from **Help & Guide** on the host computer.
- The Musette title and PianoXML credit now sit above the first staff, including on saved copies of the same edition.
- Desktop WLED guidance checks the DDP helper after switching transports. If it stops, check for HTTP JSON fallback and try **Re-send LEDs**. Reset and switching away from WLED clear held notes. Stop Test also handles late packets. Use HTTP JSON on iPad.
- Open **Help & Guide** for a five-step demo. The two guides now work through a local launcher without downloading a Markdown renderer.

## Known limitations

Practice data stays in this browser on this device. File conversion and scanned note detection can miss details. MusicXML or MXL remains the best starting point. Zooming a dense score can briefly interrupt practice. A small number of feedback markers on ornamented notes can land beside the notehead. Report a score issue with the edition, measure, practice mode and steps to reproduce.

[Player guide](https://pianotrainerstudio.com/README.html) · [LED setup](https://pianotrainerstudio.com/docs/LED-Setup.html) · [Report a problem](https://github.com/ztbishop/piano-trainer-studio/issues)
