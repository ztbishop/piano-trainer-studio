# Piano Trainer Studio v1.66

Follow repeated passages on the printed page, undo misplaced note markers and hear dynamics carry across both hands.

[Open Piano Trainer Studio](https://www.pianotrainerstudio.com/) · [Download v1.66 for Windows or Mac](https://github.com/ztbishop/piano-trainer-studio/archive/refs/tags/v1.66.zip) · [Player guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.66/README.md) · [Changes since v1.65](https://github.com/ztbishop/piano-trainer-studio/compare/v1.65...v1.66)

## Hear the phrasing across both hands

With **Expressive score playback** enabled, both hands follow a shared dynamic even when the next marking moves to the other staff. If each hand has a different dynamic at the same beat, you’ll still hear the difference.

A sudden accent such as *sfz* emphasizes one attack before the previous dynamic or gradual change continues. *fp* and *sfp* start strongly and leave the following notes soft. Marcato adds emphasis, and staccatissimo shortens notes in the marked voice.

[Playback guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.66/docs/MIDI_AUDIO_LED.md#optional-expressive-score-playback) · [Companion PDF guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.66/docs/COMPANION_PDF.md) · [Five White Keys sample PDF](https://github.com/ztbishop/piano-trainer-studio/raw/refs/tags/v1.66/docs/examples/five-white-keys.pdf)

## Keep the PDF in step with the music

If the music plays correctly but the highlight goes to the wrong measure, open **Scores → PDF → Correct repeats and endings…**. Compare the digital score and PDF side by side. Choose the digital measures, click the first matching box on the PDF and check the preview. Choose **Apply correction** to save it. Later highlights shift automatically until the next correction. **Done** restores your previous view. Corrections only affect the highlight.

For example, if the fifth measure you hear returns to the first measure on the page, match digital measure 5 to PDF measure 1. The next highlight moves to PDF measure 2.

- After marking a measure, you can open repeat corrections or note positions directly from **Mark measures**.
- In **Edit note positions**, use **Clear spot** to remove a single mark. **Undo** or **Ctrl+Z** (**⌘Z** on Mac) reverses individual changes across measures until you save or close the editor. The total and current measure counts stay above the buttons while you scroll.
- Beat markers follow corrections. If you already placed precise note positions, check both passes after changing the highlighted measures.

## Updating and checks

Back up your library and settings in your usual browser. Extract the ZIP to a new folder and keep your previous copy. Use the same browser profile and address to reopen your library. **Settings → About** shows **1.66** locally. The website shows **Web edition** with **Build details** for troubleshooting.

Automated checks covered expression, PDF corrections and version loading. Chrome checks covered marker editing, mobile layouts and the guides. Listening on a physical piano, MIDI and LED hardware, and tablet use remain unverified.

## Previous releases

- [v1.65](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.65) — PDF practice sheets, favorite books and on-device recognition
- [v1.64](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.64) — Song sharing, printed music and reading controls
- [v1.63](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.63) — OSMD 3, layered piano sounds and practice tools
- [v1.62-rc.1](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.62-rc.1) — Release candidate with new piano sounds and PDF practice
