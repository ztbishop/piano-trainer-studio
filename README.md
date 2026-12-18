# Piano Trainer Studio

[Open Piano Trainer Studio](https://www.pianotrainerstudio.com/) to practice a melody, work on one hand at a time or play along at tempo. Get instant feedback on the notes you play with the on-screen keys or a MIDI piano. It’s free and runs in your browser.

[Connect your tablet](#connect-your-tablet) · [Connect piano lights](docs/LED-Setup.md) · [Download a local copy](#run-a-local-copy)

## Quick start

1. Choose **Try a demo** and open **Five White Keys**. If a score is already open, use **Scores → Demo Scores**.
2. Open **Practice**, select **Wait for Me** and close the menu.
3. Press **Play**. After the count-in, start on middle C and play **C D E G**. Follow the highlighted keys. Skip F to reach G.
4. If you miss a note, try it again. The cursor waits for the right key. For a chord, play all the notes together.
5. Have a MIDI piano? Connect it by USB, allow MIDI access and select it under **Settings → MIDI Setup → MIDI In**. Press a key to check the MIDI indicator.

For your own music, choose **Scores → Open File**. MusicXML and MXL work best. On small screens, look under **⋯ More** for extra controls.

## Practice modes

Choose a mode under **Practice** and select the hand or hands under **You play**.

| Mode | When to use it | What happens |
| --- | --- | --- |
| **Wait for Me** | Learn the notes | The score waits for every required note. Score playback stays silent. |
| **Follow Me** | Learn one hand with accompaniment | Play one hand. The app plays the other and adjusts to your pace. |
| **Realtime** | Practice steady rhythm | The cursor keeps moving at the set tempo. Choose what you hear under **App plays**. |

![Five White Keys in Wait for Me, with the next key highlighted after the first four notes](docs/screenshots/Screenshot.png)

### Practice a scale and chords

Open **Scores → Demo Scores**. In **Practice → You play**, try one hand at a time, then both together.

- **C Major Scale** starts with your right thumb on middle C and your left little finger one octave lower. Play up one octave and back down. Finger numbers run from 1 (thumb) to 5 (little finger).
- **C Major Chords** uses **I–IV–V–IV–I**. Play **C–E–G**, **F–A–C**, **G–B–D**, **F–A–C**, then **C–E–G**. Play the same shape in both hands an octave apart. In Realtime, hold each chord for four beats.

### Read the feedback

Green marks show correct notes in the current group. Red marks show mistakes in the current and previous measures, in the order you played them. In PDF view, **Beat markers & feedback** shows a strip above each beat. **Pause** or finish to see all the mistakes from your attempt. Change staff and keyboard hints under **Practice → Visual feedback**.

- When both hands share a piano key at the same instant, press it once.
- Hold through a tie. Play only the new notes in the next chord.
- You can play or skip hidden playback notes and written grace notes at their place in the music. A printed target at the same pitch still counts. For a marked trill, play the main note once. You can alternate with the indicated neighbor. An imported MIDI run may contain separate required notes.

### Work on a difficult passage

1. Click a measure to start there. In **Tempo**, lower **Speed (%)** and turn on the metronome if it helps.
2. Open **Loop**, check **Enable Loop** and choose the beginning and ending measures.
3. To build speed in Realtime, open **Loop → Speed Trainer** and choose **Enable speed training**. The defaults give you two passes at 60%, then two at 65%, continuing to 100%.
4. Press **Play**. Pause or finish, then select the mode and accuracy beside **Settings** to open **Practice results**.
5. If you see **Loop to review**, choose a measure and press **Play**. In **Loop**, choose **Save this loop** or **Return to previous loop**.

**Reset** clears the current attempt and cues the start of the score or loop. **Practice → Practice history** keeps the last 50 completed MIDI attempts, including individual loop passes. Playing only the on-screen keys gives live feedback without adding a history entry.

In **Tempo → Count-in**, choose **Play** for a fresh start and **Resume** after a pause. **Loop Count-in** in the Loop menu controls each repeat separately.

### Choose hands and tracks

Use **Practice → Hand assignment → Preview/Edit**. Left-hand notes appear blue and right-hand notes green. Tap a note to see its assignment. If a melody crosses staves, try **Use suggested voices** when offered, or switch from **Staff** to **Voice**.

Choose **Entire voice**, **This measure** or **This note** before changing a hand in Voice mode. **Overrides** lists individual changes. **Reset hands** restores the original staff assignments. Choose **Done** to apply the edits or **Cancel** to discard them.

Use **Display → Visible tracks** to show other instruments alongside the parts you practice. [Hand preview walkthrough](docs/UI_CONTROLS.md#hand-preview)

## Open your own music

Drop a score into the empty music area or choose **Scores → Open File**. To keep it, choose **Save to Library**. Use **Save a copy** for another edition.

- **MusicXML** (`.musicxml`, `.xml`, `.mxl`) preserves the most notation detail.
- **MIDI, MuseScore and Guitar Pro** files convert in your browser. Check pitches, rhythms, hand assignments and repeats. Some versions may fail to open. If that happens, export MusicXML from the original program.
- **PDFs and images** let you read a printed edition alongside a playable score. For best results, start with a clean MusicXML or MXL file that matches your edition. [Creating a practice score from a PDF alone](#if-you-only-have-a-piano-pdf) is **highly experimental**.

Find music at [MuseTrainer](https://musetrainer.github.io/library/), [PianoML](https://www.pianoml.org/library), [OpenScore](https://fourscoreandmore.org/openscore/lieder/) or [MuseScore](https://musescore.com/). Look for a piano arrangement with a MusicXML or MXL download. [More MusicXML sources](https://www.musicxml.com/music-in-musicxml/)

### Read from a PDF or photos

1. Open a matching digital score. Choose **Scores → PDF → Attach PDF or images…** and select a PDF or one or more PNG, JPEG or WebP pages. You can also paste a screenshot.
2. Under **Mark measures**, draw a box around both piano staves for each measure or try **Find boxes in score**. Check the numbers, then choose **Done marking**.
3. Choose **View → PDF** or **Side by side**. Use **Scores → PDF → Practice markers** to show the measure, beat feedback or precise note cursor.
4. To refine the cursor, choose **Add note positions…** or **Edit note positions…**, then **Find notes automatically** or **Place manually…**. Review the draft and choose **Save positions**.
5. Choose **Scores → Save to Library** to keep the PDF with your score. Replacing a saved PDF replaces its markings and repeat assignments. Choose **Save a copy** to keep both editions.

To remove the pages, choose **Scores → PDF → Detach PDF or images**. If the attachment is saved, confirm to remove it from this library entry.

**The digital score determines the notes and timing.** Moving a PDF marker changes where the guide appears. For scan cleanup, missing measures and repeat endings, see the [companion PDF guide](docs/COMPANION_PDF.md).

### If you only have a piano PDF

**Creating a practice score from a PDF alone is highly experimental.** Even a clear page can produce wrong notes, missing measures or incorrect rhythms. For the most reliable feedback, open a clean digital score (MusicXML or MXL) and attach the matching PDF.

If the PDF is all you have, [set up desktop PDF analysis](#optional-desktop-pdf-analysis). Open the PDF and choose **Create practice score (experimental)**. Select a movement if prompted. Review the warnings, then choose **Open practice score** or **Open movement as score**.

Choose **View → Notation** to see the digital score the trainer will grade. Use **View → Side by side** to compare both hands, rhythms, ties and repeats with the PDF. If the two versions differ, follow the digital score and keep the PDF beside it for reference. **Save Audiveris MXL** lets you correct the transcription in a notation editor.

The PDF dialog also links to [Pianomi](https://pianomi.app/tools/pdf-to-musicxml/), [MuseScore Studio](https://musescore.org/) and [TabOtter](https://tabotter.com/pdf-to-guitar-pro/). Some services upload your PDF. Check their terms before sending a file.

## Library and backups

Your music and settings live in **this browser on this device**. They can disappear if the browser clears site data. Another browser, address or port can show a different library. Save both backups outside the app folder before switching devices or updating a local installation.

| What to keep | Where to back it up | How to restore |
| --- | --- | --- |
| Saved scores, folders, attached PDFs, markings, loops, hand edits and practice history | **Scores → Library backup & restore → Backup Library** | **Import Library (Merge)** |
| Preferences, device connections, hand assignments and LED calibration | **Settings → Settings backup & restore → Backup All Settings** | **Import Settings** |

**Import Library (Merge)** previews possible duplicates. By default it keeps local loops and hand assignments and merges recent history. **Import Settings** replaces global preferences. Back up the current settings first. Reopen the score to check the restored hands. [Backup and restore details](docs/SCORES_AND_STORAGE.md#backups-and-restore-semantics)

- **Active** marks the open score. Closing and reopening Scores returns to browsing and restores the ⋯ menu beside saved songs. **Manage folders** selects folders you created. If you only have the built-in views, start with **New Folder**.
- **Import to library…** adds several files to the selected folder and skips exact duplicates. **Demo Scores** stays separate until you save your own copy.
- Search by title or filename. **Select All** includes matches on every page.
- Choose **⋯ → Make a copy** beside a saved song. The new entry appears in the same folder with a name such as *Study (Copy 1)*. Open it before editing. It starts with the saved PDF, markings and loop. You can rename, move, edit or delete either entry independently. Piano also copies hand assignments. **Save a copy** switches the open score to the new edition immediately. When you open older entries with identical music files, the oldest keeps the original settings and the others start with copies of those settings. Backups containing independent copies require a trainer with copy support. Earlier backups still import. Use **Download Trainer File** to transfer one edition.
- Open a Piano Trainer JSON file with **Scores → Open File** or drop it into the empty notation area. For one song, choose **Import and open** to save it and start practicing, or **Import** to leave the current score open. If you choose **Add as a copy**, the new copy opens. Collections and multiple JSON files use the library preview. Choose JSON files separately from music, PDFs and images.
- With **Import Library (Merge)**, select one or more Trainer Files or library backups. Use **Add files** or remove a file before importing. The preview checks each file and shows overlaps. Remove invalid files to continue. To restore a subset, choose **Choose songs and folders**, then **Deselect all** and search. A folder checkbox selects its entire folder. **Select matches** affects just the search results.
- **Destination** applies to new songs. Keep the original folders, choose Unfiled or an existing folder, or create a folder. A one-song file without history defaults to the open folder. **Advanced options** lets you map individual folders and exclude attached PDFs and markings, saved loops, or hand assignments. History can include unrelated songs and defaults on only for one complete backup with Everything selected.
- **Matching songs** sets a choice for all matches in the library and across selected files. Open **Review overlaps** to compare entries, preview names and change individual choices. Changing the batch choice resets individual choices. A title alone never identifies a match.
  - **Merge missing information** is the default. Keep the saved song or first selected version and fill missing details.
  - **Add as a copy** keeps both versions. The incoming song gets the first available name such as *Study (Copy 1)* or *Study (Copy 2)* in the import destination.
  - **Replace existing** asks for confirmation. It keeps the song in its folder and updates its title and included details where supplied. This can replace PDF markings, loops and hand assignments. Reopen the song after importing.
  - **Skip** ignores the matched song. Library history is a separate option. **Cancel** leaves the library unchanged.
- Choose **Download Trainer File** in a saved song’s ⋯ menu for one JSON file. For a collection, use **Manage scores** or **Manage folders** and choose **Export**. Each download keeps the selected music, folder names, saved PDFs and markings, loops and hand assignments. Only **Backup Library** includes personal practice history. Restore with **Import Library (Merge)** in Piano Trainer.
- Use **⋯** beside a song to download its saved MusicXML or MXL. Keep the original file if you imported a different format. **Export folder** saves a portable library backup without practice history.
- If storage is unavailable, restore browser storage access and choose **Retry library** or reload. **Do not clear site data.** That can erase your scores. You can still open files and demos during the session.

## Sound and display

- **Audio / Routing** controls browser sound and MIDI output separately. To hear your keyboard through the browser, enable **App Audio → Routing → MIDI In**. Turn it off if you hear each key twice. For sound through an external instrument, select **Settings → MIDI Setup → MIDI Out** and check its routing.
- **Audio / Routing → Playback sound → Expressive score playback** follows staccato, accents and changes in loudness. It starts on for new players. Turn it off for a more even practice track. Your keyboard still responds to how hard you play. Try the **Expressive Playback Demo** in Realtime. [Listening guide](docs/MIDI_AUDIO_LED.md#expression-comparison-demo)
- Under **Audio / Routing → Playback sound → Piano quality**, choose the piano for score playback and live keys. **Standard** varies the volume. **Enhanced** (the default) uses four recordings per pitch so firmer strikes also sound brighter. On desktop, **Studio** and **Concert** offer eight and sixteen levels with longer sustain. Check the RAM estimate, then click **Apply**. Your browser remembers the piano once it loads successfully.
- If the tab slows down or crashes, reopen the app and go straight to **Audio / Routing → Playback sound → Reset to Standard** before opening a score or playing a key. This changes only the piano sound. Your library and other settings stay intact.
- To compare pianos, turn on **Expressive score playback** and replay measures 5–8 of the demo at the same volume. Listen to how the repeated note changes as it gets louder and softer. [Piano settings](docs/MIDI_AUDIO_LED.md#piano-quality)
- **Display → Layout & spacing** offers Auto-fit, Book mode and Single line. Use **Highlight current measure** to follow the cursor, or **Hide toolbar during playback** for more space. Tap the blue **Pause** beside fullscreen to restore the toolbar.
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

1. Open the [latest stable release](https://github.com/ztbishop/piano-trainer-studio/releases/latest). Under **Assets**, choose **Source code (zip)** and extract the entire folder. See the [v1.63 release notes](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.63) for changes to practice, score rendering and sound, and the [webmscore source guide](assets/vendor/webmscore/SOURCE.md) for converter downloads and notices.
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

**Updating a local copy?** Check the version in **Settings → About**. Back up your scores and settings from the old address first, especially if you used port 8080. Extract the new release, restart the launcher and restore both backups if the address changed. The hosted app updates when you reload.

## Optional desktop PDF analysis

1. [Set up the desktop launcher](#run-a-local-copy) and install the [Audiveris desktop app](https://github.com/Audiveris/audiveris/releases). On Windows, use the default installation folder. On Mac, move Audiveris to **Applications** and open it once. [Installation guide](https://audiveris.github.io/audiveris/_pages/tutorials/install/binaries/)
2. Start **Piano Trainer - Desktop** on that computer. Use the address it opens. For a custom installation, set `PIANO_TRAINER_AUDIVERIS` to the full path of the Audiveris executable and restart the launcher.
3. [Create a score from a PDF](#if-you-only-have-a-piano-pdf). If you already have a matching digital score, open it, attach your PDF and choose **Scores → PDF → Add note positions… → Audiveris options → Analyze PDF with Audiveris**.
4. Check the proposed positions. Use **Next missing** to find gaps, click the corresponding note in the PDF and choose **Save positions** when ready.

On the public site, Wi-Fi launcher or Live Server, you can [transcribe](https://audiveris.github.io/audiveris/_pages/tutorials/quick/transcribe/) and [export an MXL](https://audiveris.github.io/audiveris/_pages/tutorials/quick/export/) in standalone Audiveris. Open it as a score, or choose **Import Audiveris MXL…** under **Audiveris options** for a matching score.

## LED guidance

Choose **Settings → LED Setup → LED Lights**. For WLED, enter the controller IP address and LED count. Start with **HTTP JSON**, choose **Test LED Strip** and run **Start LED Calibration**. For a MIDI lighting device, choose **MIDI Device** and select the LED output.

The experimental DDP helper runs on the computer where you open the trainer. The Wi-Fi launcher shares the app with your tablet and keeps the helper on the computer. [LED setup guide](docs/LED-Setup.md)

## Troubleshooting

Open **Settings → Connection check** and press a piano key. Check the input, note and velocity, output, audio monitoring, lights and storage. The last note is kept in memory and resets when you switch inputs or channels.

| Problem | What to try |
| --- | --- |
| MIDI indicator stays offline | Use desktop Chrome or MIDIWeb on iPad. Check MIDI permissions, reconnect the device and select **MIDI In** again. Then check the input channel. |
| Notes near the ends are missing | Check **Settings → MIDI Setup → Keys**. Smaller keyboards use a [centered pitch range](docs/MIDI_AUDIO_LED.md#virtual-input-and-playable-range) that may differ from your actual keys. |
| No piano sound | Check **Audio / Routing → App Audio** volume and expand **Routing**. Enable **Virtual Keyboard** for on-screen keys. For score playback, choose Realtime and check **App plays**. |
| Metronome plays a piano note | Turn off **Tempo → Metronome options → MIDI Out click (Ch 10)** if your keyboard treats channel 10 as a piano. |
| Missing controls | Hover over an icon for its name or open **⋯ More**. Use **Tab** to reach a menu, **Enter** to open it and **Escape** to close it. |
| PDF analysis unavailable | Restart the updated **Desktop** launcher and refresh the tab. Verify Audiveris opens on that computer. |

## Project and credits

[GitHub repository](https://github.com/ztbishop/piano-trainer-studio) · [GitHub Pages](https://ztbishop.github.io/piano-trainer-studio/) · [Release notes](https://github.com/ztbishop/piano-trainer-studio/releases) · [Developer documentation](https://github.com/ztbishop/piano-trainer-studio/tree/dev/docs)

For guitar, tablature and synchronized media, try [Guitar Trainer Studio](https://ztbishop.github.io/guitar-trainer-studio/).

OpenSheetMusicDisplay and VexFlow draw the score. Tone.js plays the piano, webmscore converts imported scores, PDF.js displays pages and Marked renders the guides. See [bundled software and notices](docs/VENDOR_INVENTORY.md) and [webmscore 1.2.1 source, build files and licenses](assets/vendor/webmscore/SOURCE.md).

**Five White Keys**, **C Major Scale**, **C Major Chords** and the **Expressive Playback Demo** are original Piano Trainer Studio exercises shared under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The **Musette in D** (BWV Anh. 126) credits PianoXML for its public-domain edition.

The [Standard Salamander piano](https://github.com/Tonejs/audio/tree/efd8296360f9526e379bfbe5c1698ff54d6a1d34/salamander) and [Enhanced, Studio and Concert recordings](assets/audio/salamander-studio/SOURCE.md) by Alexander Holm are licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Piano Trainer Studio is licensed under the [GNU AGPL v3.0](https://github.com/ztbishop/piano-trainer-studio/blob/main/LICENSE).

Thanks to WLED, MIDIWeb, MuseTrainer, Node.js and Audiveris.

### Support

Share the trainer with another player, contribute on GitHub or [report a problem](https://github.com/ztbishop/piano-trainer-studio/issues). Include your browser, device, app version, practice mode and the steps that led to the problem.
