# Piano Trainer Studio

[Open Piano Trainer Studio](https://www.pianotrainerstudio.com/) and play your first melody with the on-screen keys or a MIDI piano. Practice one hand at a time, slow down a passage and see which notes you got right. It’s free and runs in your browser.

[Built-in PDF tools](#built-in-pdf-tools) · [Connect your tablet](#connect-your-tablet) · [Connect piano lights](docs/LED-Setup.md) · [Download a local copy](#run-a-local-copy)

Open **?** on the toolbar for **Quick start**. Choose **Full Guide** there to return to this page.

## Quick start

1. Choose **Try a demo → Five White Keys**. If a song is open, use **Scores → Demo Scores**.
2. In **Practice → Wait for Me**, select **Right** under **You play**. Press **Play**. After the count-in, play the highlighted notes on screen or on your MIDI piano. The cursor waits for each note.
3. Try **Follow Me** with **C Major Scale**. Play the right hand while the trainer plays the left at the selected tempo and waits if you get stuck.
4. Choose **Realtime** to keep a steady beat. Slow down with **Tempo** or repeat a passage with **Loop**.

**Scores → Open File** accepts MusicXML (including MXL), MIDI, MuseScore and Guitar Pro files. Pair a PDF or photos with a matching score.

Connect a MIDI piano by USB, allow MIDI access and select it under **Settings → MIDI Setup → MIDI In**. On small screens, check **⋯ More**.

## Practice modes

Open **Practice → You play** and select the hands you want the trainer to check.

| Mode | Try it | What happens |
| --- | --- | --- |
| **Wait for Me** | Learn the opening of **Five White Keys**. | Score playback is off. The cursor waits for every required note, including all the notes of a chord. |
| **Follow Me** | Play just the right hand of **C Major Scale**. | Choose **Left**, **Right** or **Both**. The app waits for the correct notes and keeps the written timing between them. |
| **Realtime** | Keep a steady pulse through **C Major Chords**. | The cursor keeps moving at tempo. Choose the hands you want to hear under **App plays**. |

With one hand selected in Follow Me, **App plays** shows the other hand and any enabled accompaniment. Choose **Both** to play the piano part yourself with the accompaniment. Wait for Me mutes score playback and keeps your saved routes for when you switch back. If your score has no accompaniment, try **Wait for Me** to work through the notes at your own pace, or stay in **Follow Me** to practice the rhythmic spacing. **Adaptive tempo (experimental)** in the Practice menu lets the app gradually adjust playback toward the pace you keep. It starts off and resets when you open a score or reload the app.

### Practice a scale and chords

Open **Scores → Demo Scores**. Try each hand separately, then play both together in Wait for Me or Realtime.

- **C Major Scale** starts with your right thumb on middle C and your left little finger one octave lower. Play up one octave and back down. Finger numbers run from 1 (thumb) to 5 (little finger).
- **C Major Chords** uses **I–IV–V–IV–I**. Play **C–E–G**, **F–A–C**, **G–B–D**, **F–A–C**, then **C–E–G**. Play the same shape in both hands an octave apart. In Realtime, hold each chord for four beats.

### Read the feedback

Try **Five White Keys** in **Wait for Me** with your right hand. After the count-in, find middle C just left of two black keys. Play **C, D, E**, then skip F to play **G**.

![Five White Keys in Wait for Me, with the next key highlighted after the first four notes](docs/screenshots/Screenshot.png)

In the picture, the blue cursor has reached measure 2. The highlighted **F** is your next key. Green marks show correct notes in the current group. Red marks show mistakes in the current and previous measures. **Pause** or finish to review earlier mistakes. Change hints under **Practice → Visual feedback**.

- When both hands share a piano key at the same instant, press it once.
- Hold through a tie. Play only the new notes in the next chord.
- You can play or skip hidden playback notes and written grace notes at their place in the music. A printed target at the same pitch still counts. For a marked trill, play the main note once. You can alternate with the indicated neighbor. An imported MIDI run may contain separate required notes.

### Work on a difficult passage

1. Click a measure to start there. Try **Tempo → Speed (%)** at 75% in Realtime. Turn on **Metronome** to hear the pulse.
2. Open **Loop**, check **Enable Loop** and set **Beginning Measure** and **Ending Measure**. Try measures 1–2. Loop plays the selected bars in written order through repeat signs, alternate endings, D.C., D.S., To Coda, and Fine. Turn Loop off to follow the score’s navigation.
3. To build speed in Realtime, choose **Loop → Speed Trainer → Enable speed training**. The defaults give you two passes at 60%, then two at 65%, continuing to 100%. Press **Play** when ready.
4. Pause and select the status beside **Settings** for **Practice results**. If you see **Loop to review**, select a measure and press **Play**. In **Loop**, choose **Save this loop** or **Return to previous loop**.

**Reset** clears the current attempt and returns to the score or loop start. [Practice history](docs/UI_CONTROLS.md#practice-history) keeps up to 50 completed MIDI attempts, including loop passes. On-screen keys give live feedback without adding history.

In **Tempo → Count-in**, set **Play** and **Resume** separately. **Loop Count-in** controls each repeat. [Tempo and practice controls](docs/UI_CONTROLS.md#tempo-and-practice-controls)

### Choose hands and tracks

Open **Practice → Hand assignment → Preview/Edit**. Blue notes belong to the left hand and green notes to the right. If a melody crosses staves, try **Use suggested voices** when offered. Tap a note to check its assignment. Choose **Done** to apply edits or **Cancel** to discard them.

Use **Display → Visible tracks** to show other instruments alongside the parts you practice. [Hand preview walkthrough](docs/UI_CONTROLS.md#hand-preview)

## Open your own music

Drop a score into the music area or choose **Scores → Open File**. If a score is already open, save your work first, then drop the new score anywhere in Piano Trainer to replace it. To attach a PDF to the current score, **drop the PDF by itself** onto Piano Trainer. You can also drop **one score and one PDF together** in either order or select both in **Open File**.

The **PDF** menu is beside **Open File**. Choose **Save to Library** to keep the score or **Save a copy** for a separate edition. **Library backup & restore** follows the save controls.

- **MusicXML** (`.musicxml`, `.xml`, `.mxl`) preserves the most notation detail.
- **MIDI, MuseScore and Guitar Pro** files convert in your browser. Check pitches, rhythms, hand assignments and repeats. Some versions may fail to open. If that happens, export MusicXML from the original program.
- **PDFs and images** let you follow a printed edition while playing. [Try the built-in PDF tools](#built-in-pdf-tools) with a matching score.

If you use the [Lesson Bridge extension](docs/SCORES_AND_STORAGE.md#lesson-bridge), save any changes before sending a new score. **Send selected lesson** replaces the open score immediately and attaches the PDF if you included one.

Find music at [MuseTrainer](https://musetrainer.github.io/library/), [PianoML](https://www.pianoml.org/library), [OpenScore](https://fourscoreandmore.org/openscore/lieder/) or [MuseScore](https://musescore.com/). Look for a piano arrangement with a MusicXML or MXL download. [More MusicXML sources](https://www.musicxml.com/music-in-musicxml/)

## Built-in PDF tools

Mark measures and follow the beat on your printed music right in the browser. The **digital score** supplies the notes and timing. Moving a marker on the **PDF** changes where the cursor appears. You can complete this exercise without Audiveris. In **Scores**, use **?** beside **PDF** to return here.

### Follow the first measure

1. Open **Scores → Demo Scores → Five White Keys**. Download the [matching one-page PDF](docs/examples/five-white-keys.pdf). On GitHub, choose **Download raw file** if a preview opens.
2. Choose **Scores → PDF → Attach PDF or images…** and select the download. In **Mark measures**, choose **Find boxes in score**. Check for boxes **1–4** on the first line and **5–8** on the second. Choose **Use score boxes** to accept them.
   - To mark by hand, draw each measure or draw several whole rows. Choose **Tool → Split at click** and click the barlines. Check the saved count and choose **Done marking**. This demo has one staff. For a grand staff, include **both staves in one box** even if one hand rests.
   - In **View → Mark measures**, drag **↔** at either end of a line to leave out signatures or extra markings. To [leave a gap between measures](docs/COMPANION_PDF.md#after-saving-boxes), tap their shared **↔** and drag the arrows apart. Choose **Done marking**.
3. Choose **View → PDF** to read the page alone or **Side by side** to compare it with the score. Under **Scores → PDF → Practice markers**, turn on **Measure box**, **Beat markers & feedback** and **Precise note cursor**.
4. Choose **Practice → Wait for Me**. Click the first printed measure, press **Play** and wait for the count-in. Play **middle C, D, E** on the screen.

![Three green marks above C, D and E with the blue cursor on G, beat four of the first printed measure](docs/screenshots/five-white-keys-pdf.png)

Look for three green marks above the notes you played. The blue line should be on **G**. Play G and check that the box moves to measure 2 and the line lands on **F**. A dashed marker shows an estimate.

### Fix a missed note position

Pause and open **Scores → PDF → Add note positions…**. Try **Find notes automatically**. To place everything yourself, choose **Place manually…** instead.

Choose **Next missing**. If the scan skipped the whole note **D** in measure 4 or **C** in measure 8, click the middle of its hollow notehead. Repeat for the next gap. For a misplaced mark, select its **Measure** and **Attack** and click the right spot. Choose **Save positions**. To revisit them, use **Edit note positions… → Review saved positions**.

Choose **Scores → Save to Library**, give the score a title, select **Save** and choose a folder. Reopen the saved song to use the page and its markings again. **Save a copy** keeps another edition separate.

[Full PDF walkthrough](docs/COMPANION_PDF.md) · [Photos and scans](docs/COMPANION_PDF.md#photos-and-scans) · [Excerpts](docs/COMPANION_PDF.md#find-measures-in-excerpts) · [Repeats](docs/COMPANION_PDF.md#repeats-and-endings) · [Correct boxes](docs/COMPANION_PDF.md#correct-the-printed-boxes) · [Recovery](docs/COMPANION_PDF.md#recover-or-start-over)

### If you only have a piano PDF

Choose **Scores → PDF → Open PDF or images…**. Choose files, reopen a favorite or recent book, or paste a screenshot directly with **Ctrl+V** or **⌘V**. For part of a book, choose **Select and arrange excerpts…**. Draw around the music or try **Suggest passages**, check the preview and choose **Use PDF**. [Make a practice sheet](docs/COMPANION_PDF.md#make-a-practice-sheet)

In **Use this PDF**, look under **Have a matching score?** first. Choose **Attach to current score** when the right music is open. Otherwise choose **Open digital score…** to open the matching file with these pages. Both options skip recognition.

If you have only the print, choose a converter under **Create a score from the PDF**. When **Practice score ready** appears, choose **Open practice score**. Recognition is experimental and can miss notes or measures. The trainer grades the transcription. Check it against **View → Side by side**. Use **Download MusicXML** or **Download MXL** to keep a file for editing. [Retry a scan or use another converter](docs/COMPANION_PDF.md#if-you-only-have-a-piano-pdf)

On HTTPS or localhost, choose **homr in this browser → Create practice score (experimental)**. No installation or PDF upload is needed. Start with one exercise. The first scan fetches about 190 MB from the trainer site. The browser can keep 160 MB of models for later scans. To remove those copies, open a PDF, choose the browser converter and select **Remove cached models**. See [browser homr licenses and source](assets/vendor/web-homr/credits.html).

### Optional desktop PDF analysis

Use a matching digital score when you have one. For a printed piano exercise, **try official homr first**. Try Audiveris if the result misses octave signs, changes the rhythm or skips measures. Start with Audiveris if you want suggestions for precise note positions from the same scan. Test a short passage before converting a whole book.

[Set up the local launcher](#run-a-local-copy) and install either or both converters on that computer. Scanning runs locally. The setup downloads require internet access.

- **Official homr** requires [Python 3.12 or 3.11](https://www.python.org/downloads/) for our setup tool. In your downloaded trainer folder, open **Windows Launchers → Set up homr.bat** or **Mac Launchers → Set up homr.command**. Choose **1** for the tested 1.0.0 release or **2** for the latest compatible stable version. Setup installs the CPU package and downloads models in a separate environment under your home folder (`.piano-trainer/homr`). Run setup again to update or return to 1.0.0. [Official releases](https://pypi.org/project/homr/#history)
- **Audiveris** has a separate [installer](https://github.com/Audiveris/audiveris/releases). On Windows, use the default installation folder. On Mac, move Audiveris to **Applications** and open it once. [Installation guide](https://audiveris.github.io/audiveris/_pages/tutorials/install/binaries/)

Start **Piano Trainer - Desktop** and use the address it opens. For custom installations, set `PIANO_TRAINER_HOMR` or `PIANO_TRAINER_AUDIVERIS` to the full path of the corresponding executable and restart the launcher. An existing homr command on PATH can also be detected. Its first scan may download models.

Choose **Scores → Open File**, open the PDF and select the installed tool under **Converter**. Choose **Create practice score (experimental)**. Review any warnings and select a movement if prompted. Choose **Open practice score** or **Open movement as score**. To compare results, download the first export before expanding **Try another converter**.

Already have the music? To try Audiveris for positioning, attach the PDF and open **Add note positions… → Audiveris options → Analyze PDF with Audiveris**. On the public site, Wi-Fi launcher or Live Server, you can [transcribe](https://audiveris.github.io/audiveris/_pages/tutorials/quick/transcribe/) and [export an MXL](https://audiveris.github.io/audiveris/_pages/tutorials/quick/export/) separately. Open it as a score or use **Import Audiveris MXL…** for [position review](docs/COMPANION_PDF.md#optional-audiveris-highlights).

## Library and backups

Your music and settings live in **this browser on this device**. They can disappear if the browser clears site data. Another browser, address or port can show a different library. Save both backups outside the app folder before switching devices or updating a local installation.

| What to keep | Where to back it up | How to restore |
| --- | --- | --- |
| Saved scores, folders, attached PDFs, markings, loops, hand edits and practice history | **Scores → Library backup & restore → Backup Library** | **Import Library (Merge)** |
| Preferences, device connections, hand assignments and LED calibration | **Settings → Settings backup & restore → Backup All Settings** | **Import Settings** |

**Import Library (Merge)** previews possible duplicates. By default it keeps local loops and hand assignments and merges recent history. **Import Settings** replaces global preferences. Back up the current settings first. Reopen the score to check the restored hands. [Backup and restore details](docs/SCORES_AND_STORAGE.md#backups-and-restore-semantics)

- **Import to library…** adds several files to a folder and skips exact duplicates. Search by title or filename. Demo scores stay separate until saved.
- Use **⋯ → Make a copy** beside a saved song to try different loops, hand assignments or markings. Open the copy before editing.
- Choose **Download Trainer File** for one song or **Export** in **Manage scores** or **Manage folders** for a collection. Open Trainer JSON with **Scores → Open File**. Only a full library backup includes history.
- If storage is unavailable, restore access and choose **Retry library**. **Do not clear site data.** You can still open files and demos.

[Copy songs, choose what to import and resolve duplicates](docs/SCORES_AND_STORAGE.md#save-copy-and-transfer-music)

## Sound and display

- **MIDI piano.** Connect it, allow MIDI access in desktop Chrome and select **Settings → MIDI Setup → MIDI In**. Press a key and look for **MIDI active**. Under **Settings → Connection check**, verify the note and velocity. [Troubleshooting](#troubleshooting)
- **Audio / Routing** controls browser sound and MIDI output separately. To hear your keyboard through the browser, enable **App Audio → Routing → MIDI In**. Turn it off if you hear each key twice. For an external instrument, select **Settings → MIDI Setup → MIDI Out** and check [audio and MIDI routing](docs/MIDI_AUDIO_LED.md#audio-and-midi-routing).
- Under **Audio / Routing → Playback sound**, try **Expressive score playback** with the [Expressive Playback Demo](docs/MIDI_AUDIO_LED.md#expression-comparison-demo) in Realtime. Compare [Piano quality](docs/MIDI_AUDIO_LED.md#piano-quality) settings using measures 5–8. Use **Reset to Standard** if a larger piano slows down the tab.
- In Realtime and Follow Me, **Expressive score playback** also follows [written sustain pedal](docs/MIDI_AUDIO_LED.md#written-sustain-pedal) for either hand the app plays. The score needs a timed release. A lone *Ped.* without a release has no effect.
- If a piano piece uses separate dynamics for each staff, try **Respect staff-specific dynamics** under **Expressive score playback**. Marks above the top staff or below the bottom staff affect that staff alone. Marks between the staves still apply to both. The option starts off and is saved for each score. [How placement works](docs/MIDI_AUDIO_LED.md#optional-expressive-score-playback)

- **Display → Layout & spacing** offers Auto-fit, Book mode and Single line. If a measure is wider than the Auto-fit pane, **Auto Scroll** follows the notes across it. Widen the notation pane or reduce zoom to see more of the measure at once.
- **Auto Beam** groups short notes by beat if the score has no beams. It starts on. Turn it off to see the individual flags. Your choice is saved in this browser.
- Use **Highlight current measure** to follow the cursor, or **Hide toolbar during playback** for more space. Tap the blue **Pause** beside fullscreen to restore the toolbar.
- **Display → Key size** switches between **Fit all keys** and **Large keys**. Use the arrows to reach other octaves. Hide the keyboard with **×** and restore it with **Show keyboard**.
- **Transpose** changes key or shifts by semitones. The original PDF is set aside until you choose **Reset transposition**. Save the shifted score separately.

## Connect your tablet

Open [Piano Trainer Studio](https://www.pianotrainerstudio.com/) directly on your tablet to play the on-screen keys. Turn the tablet sideways for more room to read the music.

- **iPad with a MIDI piano** — Open the trainer in [MIDIWeb](https://apps.apple.com/app/midiweb-browser/id6757226617), connect your piano and select it in **Settings → MIDI Setup → MIDI In**. For Bluetooth MIDI, use the Bluetooth button in MIDIWeb first.
- **Android tablet with a MIDI piano** — Open the [HTTPS site](https://www.pianotrainerstudio.com/) in Chrome and allow MIDI access. The local Wi-Fi address uses HTTP, so Chrome may only offer the on-screen keys there.

### Connect your iPad over Wi-Fi

Use this option to run a [local copy](#run-a-local-copy) from your computer on your own Wi-Fi. Connect both devices to the same trusted network. The iPad keeps its own library and settings. Use [backups](#library-and-backups) to move them between devices.

1. Run **Piano Trainer - iPad (Wi-Fi)** on the computer. Leave the launcher window open. The connection page generates your QR codes locally.
2. Scan the QR code with your iPad camera and tap the link. If the page won’t load, try **Other addresses** or type the address below the code, including `http://` and the port.
3. For a MIDI piano, copy the address into **MIDIWeb** and select your keyboard there. The address looks like `http://192.168.1.20:5500/`. On your iPad, `localhost` and `127.0.0.1` point back to the iPad.

Choose **Open trainer on this computer** to practice on the host. You can return to the codes from **Help & Guide → Show Wi-Fi QR codes** on that computer. Refresh the connection page if the computer changes networks.

## Run a local copy

1. Open the [latest stable release](https://github.com/ztbishop/piano-trainer-studio/releases/latest). Under **Assets**, choose **Source code (zip)** and extract the entire folder. See the [PDF tools guide](#built-in-pdf-tools) for practice sheets and music recognition and the [webmscore source guide](assets/vendor/webmscore/SOURCE.md) for converter downloads and notices.
2. Install [Node.js LTS](https://nodejs.org/en) for the launchers. The [hosted app](https://www.pianotrainerstudio.com/) works without this step.
3. Open the appropriate launcher below. Leave its window open while practicing.

| Use | Windows Launchers | Mac Launchers |
| --- | --- | --- |
| This computer | `Piano Trainer - Desktop.bat` | `Piano Trainer - Desktop.command` |
| Tablet on the same network | `Piano Trainer - iPad (Wi-Fi).bat` | `Piano Trainer - iPad (Wi-Fi).command` |

On the computer, keep using the launcher’s [http://127.0.0.1:5500/](http://127.0.0.1:5500/) address. It stays on this computer. Switching to `localhost` opens a separate browser library even on the same port. If your scores seem to be missing, go back to the exact address you used before.

If you close the browser, restore the launcher window from the Windows taskbar or Mac Dock and press **Enter**. The desktop launcher reopens the trainer, and the Wi-Fi launcher reopens the tablet connection page. Windows starts the launcher minimized. On Mac, Terminal can minimize the launcher after the browser opens. Press **Ctrl+C** in the launcher to stop the server.

Run one app server at a time. If the page fails to open, check the launcher window for errors and stop any other server using that port.

If a Mac launcher lacks execute permission, open Terminal, type `bash` followed by a space, drag the downloaded `.command` file into Terminal and press Return. Keep the file in its original folder.

**Settings → About** shows **Web edition** on the website. Open **Build details** for the identifier to include in a bug report. **Download desktop version** opens the latest stable release on GitHub. Reload the website to get web updates.

**Updating a local copy?** Check the installed version in **Settings → About** and choose **Download latest release**. Back up your scores and settings from the old address first, especially if you used port 8080. Extract the new release, restart the launcher and restore both backups if the address changed.

## LED guidance

Open **Settings → LED Setup → LED Lights**. Choose **WLED** for a Wi-Fi strip mounted above the keys. Choose **MIDI Device** for a keyboard or light bar that responds to MIDI note messages.

Use the **?** beside **LED Setup** to open the [LED setup guide](docs/LED-Setup.md) before connecting. It covers [strip setup](docs/LED-Setup.md#set-up-the-strip), [testing](docs/LED-Setup.md#test-key-positions), [calibration](docs/LED-Setup.md#calibrate-and-back-up), [MIDI lights](docs/LED-Setup.md#use-midi-lights) and [troubleshooting](docs/LED-Setup.md#troubleshooting).

## Troubleshooting

Open **Settings → Connection check** and press a piano key. Check the input, note and velocity, output, audio monitoring, lights and storage. The last note is kept in memory and resets when you switch inputs or channels.

| Problem | What to try |
| --- | --- |
| MIDI indicator stays offline | Use desktop Chrome or MIDIWeb on iPad. Check MIDI permissions, reconnect the device and select **MIDI In** again. Then check the input channel. |
| Notes near the ends are missing | Check **Settings → MIDI Setup → Keys**. Smaller keyboards use a [centered pitch range](docs/MIDI_AUDIO_LED.md#virtual-input-and-playable-range) that may differ from your actual keys. |
| No piano sound | Check **Audio / Routing → App Audio** volume and expand **Routing**. Enable **Virtual Keyboard** for on-screen keys. For score playback, choose Realtime and check **App plays**. |
| Metronome plays a piano note | Turn off **Tempo → Metronome options → MIDI Out click (Ch 10)** if your keyboard treats channel 10 as a piano. |
| Missing controls | Hover over an icon for its name or open **⋯ More**. Use **Tab** to reach a menu, **Enter** to open it and **Escape** to close it. |
| No PDF analysis | With a matching score, use [built-in tools](#built-in-pdf-tools). To transcribe a PDF, check [desktop setup](#optional-desktop-pdf-analysis) and restart the launcher. |

## Project and credits

[GitHub repository](https://github.com/ztbishop/piano-trainer-studio) · [GitHub Pages](https://ztbishop.github.io/piano-trainer-studio/) · [Release notes](https://github.com/ztbishop/piano-trainer-studio/releases) · [Developer documentation](https://github.com/ztbishop/piano-trainer-studio/tree/dev/docs)

For guitar, tablature and synchronized media, try [Guitar Trainer Studio](https://ztbishop.github.io/guitar-trainer-studio/).

OpenSheetMusicDisplay and VexFlow draw the score. Tone.js plays the piano, webmscore converts imported scores, PDF.js displays pages and Marked renders the guides. See [bundled software and notices](docs/VENDOR_INVENTORY.md) and [webmscore 1.2.1 source, build files and licenses](assets/vendor/webmscore/SOURCE.md).

**Five White Keys**, **C Major Scale**, **C Major Chords** and the **Expressive Playback Demo** are original Piano Trainer Studio exercises shared under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The **Musette in D** (BWV Anh. 126) credits PianoXML for its public-domain edition.

The [Standard Salamander piano](https://github.com/Tonejs/audio/tree/efd8296360f9526e379bfbe5c1698ff54d6a1d34/salamander) and [Enhanced, Studio and Concert recordings](assets/audio/salamander-studio/SOURCE.md) by Alexander Holm are licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Piano Trainer Studio is licensed under the [GNU AGPL v3.0](https://github.com/ztbishop/piano-trainer-studio/blob/main/LICENSE).

Thanks to WLED, MIDIWeb, MuseTrainer, Node.js and Audiveris.

Browser and optional desktop recognition use homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. Models by Christian Liebhardt and the homr contributors are offered under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See the [upstream licensing notes](https://github.com/liebharc/homr/blob/main/LICENSE_FAQ.md).

### Support

Share the trainer with another player, contribute on GitHub or [report a problem](https://github.com/ztbishop/piano-trainer-studio/issues). Include your browser, device, app version, practice mode and the steps that led to the problem.
