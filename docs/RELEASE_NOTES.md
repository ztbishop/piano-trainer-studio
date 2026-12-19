# Piano Trainer Studio v1.64

Take a single song to another computer, practice from a printed page, or try a piece in a new key. This release makes it easier to move your music and fixes grading errors that could get in the way of practice.

[Open Piano Trainer Studio](https://pianotrainerstudio.com/) · [Download v1.64 for Windows or Mac](https://github.com/ztbishop/piano-trainer-studio/archive/refs/tags/v1.64.zip)

## Take a song with you

- Choose **Download Trainer File** for one song or **Export** in **Manage scores** or **Manage folders** for a collection. Open the JSON file with **Scores → Open File** or drop it on the empty score area.
- Preview several backups together, pick the songs and folders to restore, and decide what to do with matches. Keep a numbered copy, merge, replace or skip. Edit a saved copy independently of the original.
- Use **Backup Library** to keep your practice history. Individual song and folder exports leave history out.

## Practice from the printed page

Open **Scores → Demo Scores → Five White Keys** and [download the matching page](https://github.com/ztbishop/piano-trainer-studio/raw/refs/tags/v1.64/docs/examples/five-white-keys.pdf). The [guided exercise](https://github.com/ztbishop/piano-trainer-studio/blob/v1.64/README.md#built-in-pdf-tools) walks you through marking measures and checking the cursor.

In side-by-side view, click a measure in either pane to bring its partner into view. You can now repair a row, resize boxes, trim the ends of a line and leave gaps between measures. Detach a PDF or image set whenever you want to keep just the digital score.

## Read and play more comfortably

- **Auto Beam** groups short notes by beat when a score has no written beams. Turn it off if you prefer individual flags. Auto-fit also gives crowded measures and titles more room on narrow screens.
- Transposing now preserves note spelling more reliably and fixes cases where the trainer rejected the correct key. Hidden notes no longer cause unfair misses.
- Realtime accepts slightly early keystrokes. Playback handles alternate endings, measure boundaries and early Fine stops more reliably.

Coming from an older release? You can also follow feedback directly on noteheads, hear written dynamics with expressive playback and keep a steady metronome while you pause in Wait for Me.

## Before updating

In your usual browser, save **Scores → Library backup & restore → Backup Library** and **Settings → Settings backup & restore → Backup All Settings** outside the app folder. Your data stays in that browser on that device.

For local practice, install [Node.js LTS](https://nodejs.org/en), extract the ZIP into a new folder and run **Piano Trainer - Desktop** from Windows Launchers or Mac Launchers. Check **Settings → About** for **1.64**.

MusicXML and MXL remain the best starting points. Check converted scores and automatically detected PDF positions before practicing, especially around dense chords and unusual repeats.

[Player guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.64/README.md) · [LED setup](https://github.com/ztbishop/piano-trainer-studio/blob/v1.64/docs/LED-Setup.md) · [Converter sources and notices](https://github.com/ztbishop/piano-trainer-studio/blob/v1.64/assets/vendor/webmscore/SOURCE.md) · [Piano credits](https://github.com/ztbishop/piano-trainer-studio/blob/v1.64/assets/audio/salamander-studio/SOURCE.md)
