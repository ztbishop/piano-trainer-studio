# LED setup for Piano Trainer Studio

A WLED strip above the keyboard shows which keys to play. If the strip already works in WLED, [connect it to Piano Trainer](#connect-piano-trainer). For a keyboard or light bar that accepts MIDI notes, [use MIDI lights](#use-midi-lights).

![A piano with a light strip mounted above the keys](screenshots/PianoSetup.jpg)

## Set up the strip

Use a WLED controller, an individually addressable LED strip and a compatible power supply. An ESP32 controller and a WS2812B strip are one example. Position the strip so its ends line up with the lowest and highest keys. Leave the keys free to move. See the [strip close-up](screenshots/LightStrip.jpg) and [example controller](screenshots/WLED-Controller.jpg).

**Before connecting power**, check the voltage, wiring and data direction against the instructions for your equipment. Size the supply, wiring and fuses for the installed strip. If you're unsure, use a matched kit or get help from a qualified installer. [WLED wiring guide](https://kno.wled.ge/advanced/wiring/)

1. Follow the [WLED quick start](https://kno.wled.ge/basics/getting-started/) to join your home Wi-Fi. The setup address `4.3.2.1` works only while connected to the controller’s setup network.
2. Reconnect your computer or tablet to your home network. Find the controller’s local IP address in the WLED app or your router’s device list. Open that address in a browser on the device you’ll use for practice.
3. In WLED, check the strip type, color order, pixel count and current limit. Start with one segment covering the whole strip. Verify that a solid color reaches both ends. [WLED setup checks](https://kno.wled.ge/basics/top5_mistakes/)

**Check the current limit before starting Piano Trainer.** On connection, the trainer requests solid mode and [maximum controller brightness](https://kno.wled.ge/interfaces/http-api/). The trainer’s **Master** slider scales practice colors. It provides no electrical protection.

## Connect Piano Trainer

1. If you use a MIDI piano, select it under **Settings → MIDI Setup → MIDI In**. Set **Keys** to the number of piano keys. On smaller keyboards, check both ends of the range. The trainer assumes a centered range.
2. Open **Settings → LED Setup**. Set **LED Lights** to **WLED**.
3. Enter the controller’s IP address alone in **WLED IP Address**, for example `192.168.1.50`. Leave **Transport** on **HTTP JSON (recommended)**. This sends directly from the browser without a helper. Allow local network access for the trainer if prompted.
4. Set **LED Count** to the number of individually controllable pixels in the installed strip. Match the count in WLED. The trainer accepts 1 to 500.

The screenshots use a simulated controller with **240 pixels** over **88 keys**. For example, 1.2 meters of strip with 200 individually controlled pixels per meter gives 240. Use the count and address for your own setup.

![WLED connection, transport and LED count in Piano Trainer settings](screenshots/LED-Setup.png)

## Test key positions

Choose **Test LED Strip**. One light should move from the lowest key to the highest and back toward the low end. Select **Stop Test** to finish early. The test uses a fixed gray light and steps through the mapped keys. Gaps between lit pixels are normal when there are more pixels than keys.

- **The light starts at the high end.** Toggle **Reverse LEDs** and test again.
- **The light falls short or runs off the end.** Check the installed pixel count against both WLED and Piano Trainer. For HTTP JSON, make sure [segment 0](https://kno.wled.ge/interfaces/json-api/#per-segment-individual-led-control) spans the strip without grouping or gaps.
- **The ends match but a few keys are off.** Adjust those keys in calibration.

## Calibrate and back up

1. Choose **Start LED Calibration**. The settings panel closes so you can see the keyboard.
2. Press a piano key or click an on-screen key. A white light marks the selected position with the default colors.
3. Use **Move Left** or **Move Right** to line up the light. Each tap changes the selected key’s offset by one pixel. With a reversed strip, watch the light to check which direction it moves.
4. Check a low key, middle C and a high key before adjusting the rest. **Reset Selected Key** removes one adjustment. Close the bar with **×** when done. Changes save as you go in this browser.

![LED calibration bar with controls for moving a light and saving adjustments](screenshots/LED-Calibration.png)

Use **Export Calibration** in the calibration bar to save your adjustments. **Import Calibration** replaces the current offsets. Check the key count, LED count and direction separately when moving to another setup.

For a full copy of your trainer preferences, including LED connections, colors and calibration, choose **Settings → Settings backup & restore → Backup All Settings**. Use **Import Settings** to restore that file.

## Choose practice colors

Open a demo, choose **Practice → Wait for Me** and press **Play**. With the default colors, blue shows the left hand, green the right hand and dimmer lights show upcoming notes. Gold highlights correct presses and red marks wrong keys.

- In **Practice → Visual feedback**, **Next notes on the keyboard** and **Correct notes on the keyboard** also control those highlights on the strip.
- In **Settings → LED Setup → Brightness**, **Master** sets overall practice brightness. **Future** is a percentage of that brightness. Raise it gradually if the preview is hard to see.
- Under **Colors**, enable **Use distinct colors for black keys** for violet and teal cues. **Customize colors** lets you edit the palette. **Reset colors to defaults** keeps your calibration.

## Try DDP on a computer

If the lights lag with HTTP JSON, try **DDP**, an experimental option for Windows and Mac. It uses a helper on the computer running your browser.

1. Install [Node.js](https://nodejs.org/) and extract the [Piano Trainer release](https://github.com/ztbishop/piano-trainer-studio/releases/latest).
2. Open the helper for your computer and leave its window open.
   - Windows — `Windows Launchers/WLED Helper - Low Latency (DDP).bat`
   - Mac — `Mac Launchers/WLED Helper - Low Latency (DDP).command`
3. In **Settings → LED Setup**, switch **Transport** to **DDP (lower latency, experimental)**, confirm the prompt and run **Test LED Strip**.
4. Look for **Active: DDP** and check the strip itself. If the helper stops, wait for HTTP JSON fallback and choose **Re-send LEDs**. Restart the helper and verify DDP returns. You can also check the current transport under **Settings → Connection check**.

**On iPad or iPhone**, use HTTP JSON and test it on your network. The Wi-Fi launcher shares the app with your tablet. The DDP helper is available only on its own computer.

## Use MIDI lights

For a device that lights keys in response to MIDI note messages, open **Settings → LED Setup** and choose **MIDI Device** under **LED Lights**.

Select the **LED MIDI Device** and **Channel** specified by the manufacturer. Choose **Test LED Strip**. If you hear piano notes, check that you selected the lighting output and channel. **Low Velocity Mode** sends velocity 1 instead of 100.

The device controls its own colors. The strip count, palette and calibration controls are specific to WLED.

## Troubleshooting

- **WLED works in its own app but the trainer stays dark.** Open the controller’s current IP address from the practice device. Check the trainer’s local network permission, refresh the page and try **Test LED Strip** over HTTP JSON.
- **Lights stopped updating after reconnecting.** With a note showing, choose **Re-send LEDs**. Watch the strip to confirm the change.
- **Colors look swapped.** Test red, green and blue in WLED first. If those are wrong, check the strip’s color order in WLED before editing the trainer palette.
- **DDP falls back to HTTP JSON.** Check that the helper is running on the same computer as your browser. Leave **Transport** on HTTP JSON if it works better on your network.

To switch off guidance, set **LED Lights** to **None**. [Return to the Piano Trainer Studio guide](../README.md)
