# 🎹 Piano Trainer Studio

Practice piano with real-time MIDI feedback, scoring, and optional LED guidance.

---

## 🌐 Try It

- App (GitHub Pages): [https://ztbishop.github.io/piano-trainer-studio/](https://ztbishop.github.io/piano-trainer-studio/)
- App (Custom Domain): [https://www.pianotrainerstudio.com/](https://www.pianotrainerstudio.com/)
- GitHub Repository: [https://github.com/ztbishop/piano-trainer-studio](https://github.com/ztbishop/piano-trainer-studio)

💻 Want to run locally? Download from the Releases page (no Git required)

👉 New here?
- Start with **Quick Start**
- Using iPad? See **iPad / iPhone**
- Want LED setup? Jump to **WLED / LED Setup**
- Want songs? See **Where can I find MusicXML songs?**

---

## What's new in v1.61

Wrong notes stay visible on the staff through the current and previous measure. In PDF and Split, a strip above each beat shows how you played those two measures. Pause or finish to see just the mistakes from your attempt, including earlier repeat passes. [Full release notes](https://github.com/ztbishop/piano-trainer-studio/releases/tag/v1.61)

## 📦 Download (No Git Required)

You can download and run Piano Trainer Studio locally without cloning the repository:

👉 [Download the latest release](https://github.com/ztbishop/piano-trainer-studio/releases/latest)

- Select **Source code (zip)** under **Assets**
- Extract it to a folder on your computer

---

## Local address and updates

Live Server and the desktop/Wi-Fi launchers use `http://127.0.0.1:5500/` by default. Run only one app server at a time. The Wi-Fi launcher opens this local address and prints LAN addresses for your iPad/tablet in its console. The WLED helper remains at `http://127.0.0.1:4818/`; its transport and setup are unchanged.

Older launcher copies used port 8080. Browser storage is separate for each hostname/port: export your library and settings from the old address before importing them at 5500 if needed. Existing storage is never migrated or cleared automatically. `PIANO_TRAINER_APP_PORT` can override the launcher port.

Settings shows the running version and **Download latest release**. There is no automatic update check or reload; download a release for a local copy, or reload the hosted site. Normal version-based asset cache busting remains.

## 📸 Preview

### Main Interface
![Main Interface](docs/screenshots/Screenshot.png)

### Piano Setup with LED Feedback
![Piano Setup](docs/screenshots/PianoSetup.jpg)

---

## 🚀 What It Does

- 🎼 Play along with sheet music
- 🎹 Get real-time note accuracy feedback
- 🧠 Train using multiple practice modes
- 💡 Optional LED lighting synced to keys (WLED)

---

## ✨ Features

- 🎼 Load and play **MusicXML / MXL** piano scores
- Read a local **companion PDF** with grand-staff highlighting, clickable measures and editable repeat mappings. [Companion PDF guide](docs/COMPANION_PDF.md)
- 🔄 Import **MIDI, MuseScore 3.x, and Guitar Pro files 5.x** (auto-converted to MusicXML)
- 🎹 Real-time **MIDI keyboard feedback**
- 💡 Optional **LED visualization (WLED or MIDI LED devices)**
- 🌐 Runs in your browser — no install required
- 📱 iPad/iPhone support via MIDIWeb
- ⏱️ Various trainer modes

## 🎹 Practice Modes

- **Realtime** — play continuously at the set tempo
- **Wait for Me** — waits for correct notes before continuing
- **Follow Me** — play one hand while the app follows with the other

You may play or skip written grace notes. For a trill, play the main note once. You can alternate with its indicated neighbor without penalty during the trill. Wait for Me allows a brief finish after advancing. If the next chord needs that same pitch, it counts toward the chord. Ordinary notes, including fast passages in MIDI files, still count when the file has no ornament marking.

To shade the current measure behind the beat cursor, enable **Display → Highlight current measure**. This setting starts off and applies to all scores in this browser. The PDF guides have separate switches under **Scores → PDF**.

Some scores use hidden notes to play a rolled chord. You only need to play the printed notes. When a tie continues into another voice on the same staff, play just the new notes in that chord. The trainer can follow the tie when the score clearly identifies both ends.

When both hands share a piano key at the same instant, press it once. It counts once in both-hands practice and remains available when you practice either hand separately.

*Tip: Start with Wait for Me to learn notes, then try Follow Me to practice with timing.*

---

## ⚡ Quick Start (Desktop)

To try the [web app](https://www.pianotrainerstudio.com/), choose **Try a demo** on the start screen, pick a song, then select **Practice → Wait for Me** and press **Play**. You can play chords on the on-screen keyboard. **Set up a MIDI keyboard** opens Settings. **Quick start** opens the guide, also available under **Help & Guide**.

Choose **Open File** for your own music. **Recently opened** shows up to three saved songs and their folders. Smaller screens may show fewer shortcuts. Select one to reopen it with its saved PDF, or use **Scores** for the full library.

The MIDI indicator inside **Settings** shows whether an input is ready and briefly lights up when you play. You can still use the on-screen keys when MIDI is offline.

### Run a local copy

For development in VS Code, open `index.html` with **Live Server**. There is no frontend build or dependency-install step. Node.js is required only for the optional launchers/server and WLED helper below. See [Development and regression checks](docs/DEVELOPMENT.md).

### 1. Install Node.js (Required for launchers)

Download and install Node.js (LTS recommended):  
https://nodejs.org/en

### 2. Run the app
Open:
`Windows Launchers/Piano Trainer - Desktop.bat`

(or Mac equivalent)

### 3. Connect your MIDI keyboard
- USB recommended
- Bluetooth may vary by browser
- Optional: CME WIDI Bud Pro for wireless
- Choose your key count in Settings. Changing it pauses practice and refreshes the current notes. The 88-key setting covers A0–C8; smaller sizes use centered ranges (see [keyboard range details](docs/MIDI_AUDIO_LED.md#virtual-input-and-playable-range)).

### 4. Load a song
- Best: **MusicXML / MXL**
- Also supported: MIDI, MuseScore 3, Guitar Pro 5

#### Photos and scans

Use **Scores → Open File** for one or more PNG, JPEG or WebP pages. You can also paste a screenshot or drop images on the score. Choose **Scores → PDF → Clean up scanned PDF…** to straighten a PDF. Review the crop and page order before marking measures. [Prepare sheet music](docs/COMPANION_PDF.md#photos-and-scans)

#### If you only have a piano PDF

With Audiveris installed, **Piano Trainer - Desktop** can turn a printed PDF into a playable score on your computer. [Desktop setup](#optional-desktop-pdf-analysis)

The launcher adjusts the scan resolution for unusually large printed pages and attaches the original PDF. If the trainer asks for an updated launcher, close the running **Piano Trainer - Desktop**, start it again from the updated project, and refresh the browser tab.

1. Start the desktop launcher. Choose **Scores → Open File** and pick your PDF, or drop it into the empty notation pane. Choose **Create practice score (experimental)**. You can also start from **Scores → PDF → Create practice score (experimental)…**. If you already have a matching digital score open, **Attach to current score** uses the PDF as your printed page.
2. Choose a movement if prompted. Review warnings about missing measures, timing or unfinished octave markings. **Save Audiveris MXL** keeps the original export for corrections. Choose **Open practice score** (or **Open movement as score**). Piano Trainer attaches the original PDF and uses the same scan to propose measure boxes and positions for its moving note guide. Choose **Save positions** to use them or **Cancel** to practice without them. To return to the review, choose **Scores → PDF → Adjust note positions… → Use existing scan**.
3. Follow the **digital score** for Wait for Me and grading. Use **View → Side by side** to compare it with the PDF at a slow tempo. Check both hands, rhythms, ties and repeat endings. A warning that playback skips measures means those bars have no visit in the digital score. Correct its repeats or open a trusted score for grading. Choose **Scores → Save to Library** to keep the score, PDF and saved highlights together. [Companion PDF guide](docs/COMPANION_PDF.md)

Recognition mistakes matter because the generated score supplies the expected notes and timing. A missed note can change what the trainer asks you to play. A misread ending can skip printed bars. Correcting a PDF highlight only moves the visual guide. If you have a matching digital score you trust, open that score first and attach the PDF through **Scores → PDF → Attach PDF or images…**.

**Other PDF converters** in the Open PDF dialog links to [Pianomi](https://pianomi.app/tools/pdf-to-musicxml/) for piano sheet music, [MuseScore Studio](https://musescore.org/) for conversion and editing, and [TabOtter](https://tabotter.com/pdf-to-guitar-pro/) for guitar TAB. Some services upload your PDF. Check their terms and the converted music, then open the MusicXML or Guitar Pro 5 file through **Scores → Open File**.

On the public website or with Live Server, open the PDF in standalone Audiveris, choose **Book → Transcribe book**, then **Book → Export book**. Open the resulting MXL through **Scores → Open File** and attach the original through **Scores → PDF → Attach PDF or images…**. Use this route as well if you want to correct recognition errors in Audiveris before exporting. If you already have a trusted matching MusicXML or MXL, open it directly. [Audiveris transcription](https://audiveris.github.io/audiveris/_pages/tutorials/quick/transcribe/) · [Export guide](https://audiveris.github.io/audiveris/_pages/tutorials/quick/export/)

### 5. Start practicing
- Choose a mode in **Practice**, then select your part under **You play**. In Realtime, choose the parts to hear under **App plays**. Wait for Me keeps score playback silent. Follow Me plays the opposite hand. Click a measure to set the starting point, then press **Play**.
- Select the mode and accuracy beside **Settings** to see **Practice results**, including note counts and up to three measures to review. Pause or finish, then choose a measure or range under **Loop to review**. This cues a temporary loop. Press **Play** when ready. In **Loop**, choose **Save this loop** or **Return to previous loop**.
- Choose **Reset score** or **Reset loop** to clear this attempt, return to the start and wait for **Play**. Saved history stays intact. To continue the current attempt, press **Play** after pausing.
- Choose **History** in results or expand **Practice → Practice history** to compare your last 50 completed MIDI attempts across scores. Each completed loop pass counts separately. Open the matching score and select the same hands to try a saved review suggestion. [What gets saved](docs/UI_CONTROLS.md#practice-history)

<a id="optional-desktop-pdf-analysis"></a>

### Optional desktop PDF analysis

For a vertical cursor, [mark measures](docs/COMPANION_PDF.md#place-notes-without-audiveris) and check **Scores → PDF → Precise note cursor**. The line stays on held notes and follows printed rests when identifiable. A dashed line estimates the position during uncertain rests and moves across fully silent measures. Rests need no keystrokes and add no grades. To add or correct markers, choose **Add note positions…** or **Edit note positions…**. Choose **Find notes automatically** to review suggested positions or **Place manually…** to click each printed note or chord. Review the draft and use **Save positions** to keep it. You can leave gaps. **Cancel** discards the draft.

All supported digital score formats can try automatic placement. A clear staff and a matching arrangement help. The PDF supplies the display positions. The playable score supplies the timing, notes and grading.

Once you mark measures, **Beat markers & feedback** automatically shows the current beat in blue and correct or missed notes in green or red above the music. A dashed outline means the position is approximate. Pause or finish to review mistakes from the whole attempt. Hiding the markers leaves your grades intact.

1. Install Node.js as described above so you can run Piano Trainer’s desktop launcher.
2. Install the **Audiveris desktop app**. On Windows, run the official Windows installer and keep its default location. On Mac, choose the disk image for Apple silicon or Intel, drag Audiveris to **Applications**, and open it once to complete first-run setup. The desktop package includes the batch command and Java runtime. [Official installers](https://github.com/Audiveris/audiveris/releases) · [Audiveris installation guide](https://audiveris.github.io/audiveris/_pages/tutorials/install/binaries/)
3. Start **Piano Trainer - Desktop** from the Windows or Mac Launchers folder. Use the local address it opens on that computer. If Live Server already occupies that port, stop Live Server before starting the desktop launcher.
4. Open your digital score, attach the matching PDF, then choose **Scores → PDF → Add note positions… → Audiveris options → Analyze PDF with Audiveris**. For a shorter excerpt, select its starting printed measure and page first. Keep the launcher open during analysis. If Audiveris finds multiple movements, choose the one matching your score.
5. Choose **Next missing** to jump to a gap. Compare the note or chord on the **Digital score** grand staff with the PDF, then click its printed position. With **Auto-advance after filling a gap** checked, clicking the PDF or choosing **Use suggestion** to fill a gap selects the next missing position. Turn on **Show suggestions automatically** to preview a dashed line at each gap with a candidate. After **Save positions**, return through **Scores → PDF → Edit note positions… → Review saved positions** to correct a spot without scanning again. Under **Scores → PDF → Practice markers**, you can show, hide or clear each marker set. **Save to Library** keeps both sets and your display choices.

For a custom installation, set the environment variable `PIANO_TRAINER_AUDIVERIS` to the full path of the Audiveris executable, then restart the launcher. The usual Windows path is `C:\Program Files\Audiveris\Audiveris.exe`. The website, Live Server and Wi-Fi launcher support **Import Audiveris MXL…** with an MXL you export separately. [Companion PDF guide](docs/COMPANION_PDF.md)

**If the desktop analysis command is unavailable**, save your work, close the running launcher, start **Piano Trainer - Desktop** again from the updated project, and refresh the trainer tab. Older running servers need a restart to pick up the conversion command. **Reset all PDF markings** clears your saved boxes, note positions and repeat mappings for this pair. You can run analysis with your existing markings in place.

**While Audiveris runs**, the desktop dialog shows elapsed time. As the converter reports progress, it adds the current page, the recognition step and the percentage of pages finished. A long page can stay at the same percentage while the step changes. If the export cannot be matched to your score, the dialog explains why. **Save Audiveris MXL** keeps the export so you can retry after adjusting your markings.

**Notation with guitar TAB underneath:** For PDF highlights, Piano Trainer can follow the upper notation and ignore the lower six-line TAB when the two can be identified. This worked on the eight-page *Arirang Fantasy* PDF. Review the proposed boxes and note positions before saving. For TAB alone or an export with competing parts, use a matching digital score and **Find boxes**, or choose a standard-notation edition. If the PDF is your only source for a playable score, prefer a notation edition and check Audiveris’s transcription before practicing.

### ℹ️ Notes
- The standard practice features include their browser dependencies, including Tone.js.
- If nothing opens, check the terminal/command window for errors
- On Mac, you may need to allow the `.command` file in System Settings → Security

---

## 🌐 Web Version (No Install)

Run directly from GitHub in your browser (Chrome recommended)

- Works great on desktop
- No helper required

⚠️ Notes:
- MIDI works on desktop browsers
- iOS Safari/Chrome do NOT support MIDI

---

## 📱 iPad / iPhone (MIDI Support)

iOS browsers do not support MIDI.

### ✅ Solution: MIDIWeb

1. Install **MIDIWeb**  
   [MIDIWeb on the App Store](https://apps.apple.com/app/midiweb-browser/id6757226617)
2. Open MIDIWeb
3. Load Piano Trainer 
4. Connect your MIDI device
- Note: Piano Trainer Studio should be visible on the main midiweb page as well.

🔵 Bluetooth MIDI (Optional)
- Tap the Bluetooth icon in MIDIWeb
- Connect your device
- It will appear in Piano Trainer

For local LAN hosting, open the following on a Mac/PC on your local network:
- `Windows Launchers/Piano Trainer - iPad (Wi-Fi).bat`
- (or Mac equivalent)
- Using the MIDIWeb app, connect to the resulting URL/IP displayed on your Mac/PC browser
- Be sure to use **http** (NOT https) when putting this URL into MIDIWeb

This launcher hosts the app only. WLED HTTP JSON sends directly from the browser to the controller; verify connectivity in MIDIWeb on your network. The DDP helper binds to localhost on its computer and is not exposed to the iPad by this launcher.

---

## 🎼 Supported Score Formats

### ✅ Best Compatibility
- `.xml`, `.musicxml`, `.mxl`

### 🔄 Supported via Conversion
- MIDI (`.mid`, `.midi`)
- MuseScore (`.mscx`, `.mscz`)
- Guitar Pro (`.gp`, `.gpx`, etc.)

⚠️ Notes:
- MusicXML is most reliable
- Converted formats may vary (MIDI does not contain key signatures, etc)
- Musescore 4+ import is experimental (<4 should work)
- Guitar Pro 6+ is experimental (<6 should be okay)
- If Musescore conversion issues occur → export to MusicXML using Musescore software
- If newer GuitarPro conversion issues occur → export to gp5 using TuxGuitar  or GuitarPro software

---

# 💡 WLED / LED Setup (Optional)

![Piano Setup](docs/screenshots/PianoSetup.jpg)

LEDs are optional but provide powerful real-time visual guidance while practicing.

---

## 🔹 Quick Overview

- Set **LED Lights → WLED** in Settings  
- Enter your **WLED IP address**  
- Set **LED Count (LEDs/m × strip length)**  
- Run **Test LED Strip**  
- Run **LED Calibration**  

---

## 🔹 Connection Modes

**HTTP JSON (default)**
- Sends directly to WLED; verify device/browser/network access on desktop or iPad
- Recommended for most users  

**DDP (low latency)**
- Run:
  `Windows Launchers/WLED Helper - Low Latency (DDP).bat`
- Faster response  
- Not supported on iPad  

---

👉 **Full LED Lights setup guide:**  
[Open LED Setup Guide](docs/LED-Setup.md)

---

## 🎹 Supported Input

- MIDI keyboard (USB or Bluetooth adapter)
- Optimized for piano
- CME WIDI Bud Pro is useful for picking up Bluetooth MIDI as a USB device

---

## 💾 Library & Backup (IMPORTANT)

Songs are stored in your browser (IndexedDB).

If browser storage is unavailable, the app warns you and keeps preference changes only for the current page session. Open File and bundled demos still work. The library offers **Retry library**; unavailable storage is not treated as an empty library or a successful save. Restore browser storage access and reload; **do not clear site data**, which could delete your saved scores. Settings backup/import/reset report failures rather than claiming success.

⚠️ Browsers may clear this data.

### Always:
- Use **Scores → Library backup & restore → Backup Library**
- Use **Settings → Settings backup & restore → Backup All Settings**

### Where can I find MusicXML songs?

- **[MuseTrainer](https://musetrainer.github.io/library)** — Public domain MusicXML library with popular songs formatted for piano

- **[PianoML](https://www.pianoml.org/library)** — Another useful library for piano MusicXML content

- **[OpenScore](https://fourscoreandmore.org/openscore/lieder/)** — 19th-century classical art songs for voice and piano

- **[MuseScore](https://musescore.com/)** — Large collection of music. **Use a FREE account.**
  - Decline any promotional pop-ups or screens asking you to upgrade to MuseScore PRO or start a 7-day free trial
  - When searching, filter for public domain & original to bypass paywalls
  - Filter for Piano / Solo
  - Under DOWNLOAD, choose MXL / MusicXML
  - If prompted to pay, ensure you are logged in and search for anything that is **not** an official score. Some scores can be downloaded while logged into a free account

- **[GitHub](https://github.com/)** — Can be used to find MusicXML, though results may vary
  - Search within GitHub with your song name plus: `extension:mxl OR extension:musicxml piano`
  - Search within Google with your song name plus: `filetype:mxl OR filetype:musicxml "piano"`

- **[MusicXML](https://www.musicxml.com/music-in-musicxml/)** — List of websites to find MusicXML files

---

## 📂 Library & Scores

- On desktop, drop one digital score from File Explorer or Finder into the empty notation pane. It opens ready to play. Choose **Save to Library** to keep it. **Scores → Open File** also works with a keyboard or touch and lets you replace an open score.
- **Current score** identifies the loaded song and whether it is saved, a demo, or temporary.
- With a companion PDF attached, choose **View → Notation**, **PDF**, or **Side by side** beside **Scores**. Both panes follow the same practice session. Adjust notation zoom in **Display** and PDF zoom below the printed page. [Companion PDF guide](docs/COMPANION_PDF.md)
- In **Scores → PDF → Practice markers**, keep **Measure box** on and turn off **Beat markers & feedback** and **Precise note cursor** to follow just the measure. This can help if the PDF includes different parts. The PDF remembers these choices. Turn beat feedback back on to review mistakes. Hiding it keeps your grading and saved positions intact.
- In **Scores → PDF**, use **Clear measure boxes…** or **Clear note positions…** to remove just one kind of marking. **Reset all PDF markings…** clears both and resets custom repeat assignments for this score and PDF. Each action asks for confirmation and keeps the menu open. Choose **Mark measures** when you want to start again.
- To **add or replace a PDF**, choose **Scores → PDF → Attach PDF or images…**, then **Scores → Save to Library**. If a directly opened score matches several library copies, choose the destination by folder and title. Check both filenames before choosing **Replace PDF**. This also replaces that entry’s markings and repeat assignments. **Save a copy** keeps the existing edition.
- **Measure alignment edits save automatically** once the PDF is saved with the library score. You can draw or remove a box, move a barline, or change a repeat assignment and return to practice. **Find boxes in score** previews numbered boxes on every page. Scroll through the PDF, optionally choose **Correct this page**, then save the entire scan with **Use score boxes**.
- **Import to library…** uses the selected folder (Unfiled from All Scores or Demo Scores), shows progress, skips exact saved duplicates, and reports individual failures while continuing the batch.
- **Import Library (Merge)** previews what will be added or recognized. Repeat imports skip known identical entries; intentional copies and changed versions are preserved. Possible duplicates from older backups stay separate by default, unless you choose **Use existing entry**. Cancel makes no changes.
- Library backups and folder exports include each saved score’s attached PDF, markings, saved loop, hand assignments and note or measure overrides. Only full library backups include your last 50 personal practice summaries across all scores.
- Import keeps local assignments and their overrides together, preserves existing loops (including disabled ranges) and merges the newest 50 distinct attempts. Reopen the score to use restored assignments. Check the import message if browser storage is full. [Transfer details](docs/SCORES_AND_STORAGE.md#practice-data-in-library-transfers)
- **Manage scores** lets you move or delete selected songs. **Manage folders** deletes selected folders and their contents after confirmation. Use **⋯** beside a single item to rename it.
- **Demo Scores** stays at the bottom of the folder list and is separate from All Scores and backups. Save a demo to your library to make an editable copy. Existing starter copies are kept.
- **Search title or filename** filters the selected folder, including embedded MusicXML work/movement titles when readable.
- Above 50 matches, use **Previous**, **Next** or the range menu to change pages. **Select All** includes every match across pages.
- Song **⋯** menus download saved MusicXML or MXL. Converted imports download their saved MusicXML, not the original MIDI/MuseScore/Guitar Pro file. Saved transpositions download the transformed score.
- Folder **⋯ → Export folder** downloads compatible JSON; use **Import Library (Merge)** to restore it through the same merge preview.

---

## Settings backups

Use **Settings → Settings backup & restore → Backup All Settings / Import Settings** for preferences, connections, LED calibration and score-specific hand assignments. Current version-1 and older unversioned backups are supported. Invalid versions or supported values are rejected before settings change, with an error identifying the problem. Unknown legacy keys are ignored.

A successful import replaces global preferences; omitted globals return to defaults. Unrelated browser data and scores are preserved. Back up your current settings first if you want to keep both configurations. Library backups remain separate. If XML metadata cannot be extracted, staff assignments are tied to the exact original file contents; voice mapping is unavailable. Without usable source data, assignments are temporary.

## ⚙️ Key Controls

Hover over a toolbar icon for its name. The metronome opens **Tempo**, the arrows open **Loop**, the speaker opens **Audio / Routing** and the monitor opens **Display**. Choose **♯♭** to transpose or **?** for help. If an icon is missing, open **⋯ More** to find it by name. The folder always opens **Scores**.

- **Practice → Visual feedback** — choose staff and keyboard feedback. Green marks follow the current chord. Red marks stay through the current and previous measure in playback order. Pause or finish the song to review all red marks from that run.
- **Practice → Hand assignment → Preview/Edit** pauses playback and shows left-hand notes in blue and right-hand notes in green. Select a note, choose **Entire voice**, **This measure** or **This note** in Voice mode, then change the highlighted hand. **Overrides** lists local changes. **Reset hands** restores the original staff assignments and removes overrides. **Done** applies your changes. **Cancel** discards the preview edits. [Hand preview and PDF views](docs/UI_CONTROLS.md#hand-preview) · [Restore hands from a backup](docs/SCORES_AND_STORAGE.md#practice-data-in-library-transfers)
- **Tempo** shows the current BPM at your chosen speed. Open it to adjust speed, count-in and the metronome. Under **Count-in**, select **Play** for fresh starts, including after Reset or a jump, and **Resume** for continuing after Pause. Both start on. Uncheck **Resume** to continue immediately. The metronome and count-in share **Click volume**. Click options stay available when either is active.
- **Loop** — repeat a measure range. **Loop Count-in** controls only the count before each repeat. It starts on. All three count-in choices are remembered across songs. In Realtime, expand **Speed Trainer**, set Start, Target, Speed increase and Every, then choose **Enable speed training** and press **Play**. The defaults give you two complete passes at 60%, then two at 65%, continuing up to 100%. [Speed Trainer controls](docs/PRACTICE_ENGINE.md#speed-trainer)
- **Display** groups appearance, zoom, key size and playback checkboxes. Expand **Layout & spacing** to choose Auto-fit, Book mode (use score line breaks), or Single line and adjust note spacing. [Notation layout](docs/RENDERING_AND_TRANSPOSE.md#notation-layout)
- Enable **Display → Hide toolbar during playback** to give the score more space. Tap the blue **Pause** beside fullscreen to pause the attempt and bring the toolbar back. It also returns at the end. This choice starts off and is saved separately from **Full Screen on Play**.
- **Display → Visible tracks** — Choose **Practice tracks only**, **All tracks**, or **Custom**. Custom opens checkboxes for adding or hiding other instruments. Practice tracks stay visible. The app remembers the mode and Custom list for each score.
- **Display → Key size** — With **Virtual Keyboard** enabled, choose **Fit all keys** or **Large keys**. Use the side arrows to reach lower or higher notes. The key count in Settings stays the same.
- Use **×** in the keyboard’s upper-right corner to hide it. Choose **Show keyboard** near the bottom of the score to bring it back. Both update **Display → Virtual Keyboard**.
- **Transpose** — Choose a key or semitone shift and press **Apply**. Each change starts from the original score. The original PDF is set aside while transposed. **Reset transposition** in the Transpose menu restores the original score and PDF. Saving a transposition keeps the shifted music as a separate score.

### Menu shortcuts

Use **Tab** to reach a menu and **Enter** or **Space** to open it. **Escape** dismisses the current panel and returns focus to its launcher. While editing a loop boundary, **Enter** applies the measure number and **Escape** cancels the edit.

If a melody crosses staves but stays in one hand, choose **Use suggested voices** when the Practice notice appears. It also runs **Fill from staff**. You can run Fill directly under **Practice → Hand assignment → Voice**. Both keep your manual choices. **Undo fill** keeps the stronger suggestions. If a voice moves between hands, set it to **Follow staff**. [How the trainer chooses a hand](docs/SCORES_AND_STORAGE.md#handvoice-roles)

**Audio / Routing** puts the volume controls first. Expand the routing controls to choose sounds for each output, or **Playback sound** for expressive playback and the experimental simple synth. Choose a MIDI output in **Settings** to make its routing options available. Settings also groups **LED Setup**, **Settings backup & restore** and **Advanced**.

---

## ⚠️ Known Limitations

### File Conversion
- MIDI / MuseScore / Guitar Pro may:
  - Load imperfectly
  - Require cleanup
  - Fail on complex scores

👉 Export to MusicXML for best results

### iPad
- No Web MIDI in Safari/Chrome
- Requires MIDIWeb app
- Local LAN app hosting uses a PC/Mac; WLED HTTP JSON connectivity depends on the device/browser/network. The localhost DDP helper is not available from the iPad.

### WLED
- DDP not supported on iPad

---

## 🛠️ Troubleshooting

### MIDI not detected
- Use Chrome (desktop)
- Use MIDIWeb (iPad)

### Import issues
- Convert to MusicXML (MuseScore app)

### Metronome MIDI Out sounds like a piano key
- MIDI Out click (Ch 10) Many devices play Channel 10 as percussion, but some keyboards may play regular instrument notes unless a Multi-timbral, GM, or drum-on-Ch10 receive mode is enabled.

### LEDs not working
- Verify IP
- Start with HTTP JSON

### Failed Musescore / GuitarPro conversion
- Use Musescore software or TuxGuitar to export.  

---

## 📘 Notes

- Web-first app
- Desktop = best experience
- iPad supported via MIDIWeb
- Do **not** block browser access requests
  - These are needed for MIDI and/or WLED
- Virtual Keyboard can be disabled in the Display menu
- Full-screen toggle is available in the top-right corner of the sheet

---

## 🙌 Credits

- OSMD
- WLED
- MIDIWeb
- MuseTrainer Library
- Node.js
- Tone.js
- Webmscore

---

## 📌 Project Status

Actively developed. Feedback and suggestions welcome.

## Development and New Chats

- [AGENTS.md](AGENTS.md) covers project rules, regression checks, and the commit and push workflow.
- [Project context](docs/PROJECT_CONTEXT.md): current capabilities, decisions, limitations, and future ideas.
- [Architecture](docs/ARCHITECTURE.md): module ownership and data flow.
- [Development and regression checks](docs/DEVELOPMENT.md): Live Server, Node launchers, testing, and version guidance.
- [Historical development notes](docs/DEV_NOTES.md): past investigations and fixes.

Start a new Codex chat in this project with the following prompt.

> Follow AGENTS.md, check Git status, and read the relevant project documentation. Help me implement [describe changes].

---

## ❤️ Support

If you find this useful, consider sharing or contributing!

---

## License

AGPL v3.0
