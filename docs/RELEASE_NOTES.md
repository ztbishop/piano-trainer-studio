# Piano Trainer Studio v1.63

**Piano Trainer Studio v1.63** brings more precise note feedback, better handling of written tempo changes and a more expressive piano sound. You can also practice beside a printed edition, correct hand assignments and hide the toolbar while you play.

[Open the trainer](https://pianotrainerstudio.com/) · [Download the v1.63 ZIP](https://github.com/ztbishop/piano-trainer-studio/archive/refs/tags/v1.63.zip) · [Converter sources, build instructions and notices](https://github.com/ztbishop/piano-trainer-studio/blob/v1.63/assets/vendor/webmscore/SOURCE.md) · [Piano recordings and credits](https://github.com/ztbishop/piano-trainer-studio/blob/v1.63/assets/audio/salamander-studio/SOURCE.md)

## What changed since v1.62-rc.1

- The new OpenSheetMusicDisplay 3.0.0 renderer lets the trainer place feedback directly on individual noteheads. This reduces the chance of coloring a dot or accidental. When a notehead is unavailable, the trainer falls back to the previous placement method.
- Realtime follows tempo markings through repeats and alternate endings while keeping your speed controls and the note-by-note cursor. A correction for long hidden rests keeps the bass aligned in passages such as measure 44 of Mozart’s Fantasy in D minor, K. 397.
- In **Wait for Me**, the metronome keeps a steady beat at the selected tempo even if you stop playing. Wait for Me and Follow Me handle closely spaced MIDI notes more reliably when the browser is busy.
- An early press can no longer earn credit twice for separate attacks. When both hands share one piano key at the same instant, one press still covers both notes.

## Before updating

Open the trainer where your songs are saved. Download **Scores → Library backup & restore → Backup Library** and **Settings → Settings backup & restore → Backup All Settings**. In v1.61, look for **Library tools** under Scores and **Advanced** in Settings. Keep both files outside the app folder.

For local practice, install [Node.js LTS](https://nodejs.org/en), extract the ZIP into its own folder and run **Piano Trainer - Desktop** from the Windows or Mac Launchers folder. Check **Settings → About** for **1.63**.

To keep using your library, use the same browser profile and address. The desktop address is still `http://127.0.0.1:5500/`. If the library looks empty, check the address and port first. **Do not clear site data.** To move your data, use **Import Library (Merge)** and **Import Settings**. Importing settings replaces preferences and reloads the app.

## Hear the layered Salamander piano

Open **Audio / Routing → Playback sound → Piano quality**. Play the same key softly and firmly, or listen to measures 5–8 of the **Expressive Playback Demo**.

| Piano | Velocity layers | Approximate sample memory |
| --- | ---: | ---: |
| Standard | 1 | 155 MiB at 48 kHz |
| Enhanced (default) | 4 | 189 MiB |
| Studio (desktop) | 8 | 1.2 GiB |
| Concert (desktop) | 16 | 2.4 GiB |

Studio and Concert need additional free memory for the browser and score. Check the estimate and click **Apply**. The browser remembers the piano after it loads successfully. If the tab slows down or crashes, reopen the app and choose **Reset to Standard** in Playback sound before opening a score or playing a key.

**Expressive score playback** follows dynamics, accents, staccato and gradual changes in volume. It starts on for new players. Existing profiles keep their expression setting. You can switch expression off and still hear changes in tone when you play a layered piano. The selected piano replaces the experimental Simple synth.

## New ways to practice

- Try **Five White Keys** in Wait for Me, then play **C Major Scale** and **C Major Chords** with both hands. The demos also include the Musette in D and the Expressive Playback Demo. Previously saved library copies stay in place.
- File import now uses webmscore 1.2.1. New MIDI file imports account for written and sounding pitches on transposing instruments.
- Start a demo from the welcome screen or drop in a score. On a small screen, **⋯ More** holds the tools that do not fit. Try hiding the toolbar during playback and tap the floating **Pause** to bring it back.
- Use **Practice → Hand assignment → Preview/Edit** to see which hand plays each note. Follow a voice across staves, make exceptions for a measure or a single note, or use **Reset hands** to start over.
- Save a loop with each score. Finish a MIDI attempt to see your results and review difficult measures. Your library backup now carries saved loops, hand edits and recent practice history. Folder exports leave out history.
- The metronome keeps ticking through long notes and rests. Looping the final measure now restarts on time after a short last note or rest. You can set separate count-ins for Play, Resume and loops.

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

Practice data stays in this browser on this device. File conversion and scanned note detection can miss details. MusicXML or MXL remains the best starting point. Zooming a dense score can briefly interrupt practice. Unusual ornaments and complex repeats may still need review. If a marker lands off a note or the tempo sounds wrong, please include the edition, measure, practice mode and steps to reproduce.

Feedback on long sessions, MIDI response, Mac launchers, tablet playback and LED strips is especially useful. Please include your device, browser, piano quality and any steps that reproduce the issue.

[Player guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.63/README.md) · [LED setup](https://github.com/ztbishop/piano-trainer-studio/blob/v1.63/docs/LED-Setup.md) · [Report a problem](https://github.com/ztbishop/piano-trainer-studio/issues)
