# Piano Trainer Studio v1.65

Build a practice sheet from a PDF book or screenshots, then pair it with an existing score or try turning the printed notes into a playable score on your device.

[Open Piano Trainer Studio](https://pianotrainerstudio.com/) · [Download v1.65 for Windows or Mac](https://github.com/ztbishop/piano-trainer-studio/archive/refs/tags/v1.65.zip)

## Make a practice sheet

- Choose **Scores → PDF → Open PDF or images…**. Select passages from several pages or paste screenshots. **Suggest passages** can find rows of music, and **Match staves** helps align the size of music from different images. Download the assembled PDF or attach it to a matching digital score.
- **Recent PDFs** keeps five recent books, and **Favorites** keeps the ones you star. Reopen a book at its saved page and zoom.
- In **Mark measures**, draw several rows at once. Split or join boxes directly on the page while the toolbar keeps track of the saved measure count.

## Try on-device recognition

- **homr in this browser** creates a MusicXML practice score on HTTPS or localhost. Your PDF stays on your device. The first scan may download about 190 MB of reader files and models. Later scans can reuse the cached files.
- The Desktop launcher can run the separately installed official homr command-line tool or Audiveris. Mark charts, text or other non-music areas to omit them from the scan while keeping the original practice sheet intact.
- **Practice score ready** lets you open or download the result, or try another available converter. If recognition fails, use **Back to PDF** to recover your sheet and pair it with a matching score.

## Find your way around

**Help → Full Guide** and **Quick start** cover Realtime, Wait for Me and Follow Me. Try **Five White Keys** with the [matching sample PDF](https://github.com/ztbishop/piano-trainer-studio/raw/refs/tags/v1.65/docs/examples/five-white-keys.pdf) to practice marking measures and reviewing note positions.

## Known limitations

PDF recognition is experimental. Check pitches, rhythms, hands and repeats against the original before practicing. Dense scans can take longer and use more memory, especially on tablets. A shorter, clear excerpt is a good starting point. MusicXML and MXL remain the most reliable sources when available.

For a local update, save a library and settings backup in your usual browser, extract the ZIP into a new folder and run **Piano Trainer - Desktop** with [Node.js LTS](https://nodejs.org/en) installed. **Settings → About** shows **1.65**.

[Player guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.65/README.md) · [Companion PDF guide](https://github.com/ztbishop/piano-trainer-studio/blob/v1.65/docs/COMPANION_PDF.md) · [Browser reader credits and source](https://github.com/ztbishop/piano-trainer-studio/blob/v1.65/assets/vendor/web-homr/credits.html) · [Full changes since v1.64](https://github.com/ztbishop/piano-trainer-studio/compare/v1.64...v1.65)
