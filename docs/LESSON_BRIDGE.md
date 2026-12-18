# Lesson Bridge PDF positions

## Handshake and offer

Send messages with `window.postMessage(message, location.origin)` in the destination tab after startup. Check the same window, origin, reply type and matching ID. Use a fresh ID of 1–80 ASCII letters, digits or hyphens for each request. The receiver runs on the top-level page with a non-opaque origin.

The extension asks for capabilities.

```json
{"type":"pts-lesson-capabilities-request","id":"probe-1"}
```

Piano Trainer advertises **`pdf-positions-v1`** when Web Crypto SHA-256 is available, including on HTTPS and localhost.

```json
{"type":"pts-lesson-capabilities","id":"probe-1","version":1,"capabilities":["pdf-positions-v1"]}
```

If the array is absent, empty or lacks the identifier, omit `pdfPositions` entirely. Older receivers reject extra payload keys. The outer lesson version remains 1.

This example shows a one-measure score with three attacks, two printed positions and one page. Replace the file and digest placeholders and use the actual score geometry.

```json
{
  "type": "pts-lesson-offer",
  "id": "send-1",
  "payload": {
    "format": "pts-lesson",
    "version": 1,
    "score": {"fileName": "study.musicxml", "base64": "<score bytes in Base64>"},
    "pdf": {"fileName": "study.pdf", "base64": "<PDF bytes in Base64>"},
    "pdfPositions": {
      "version": 1,
      "scoreSha256": "<64 lowercase hex characters>",
      "pdfSha256": "<64 lowercase hex characters>",
      "measureCount": 1,
      "pageCount": 1,
      "boxes": {
        "1": {
          "page": 1, "x": 0.1, "y": 0.2, "w": 0.8, "h": 0.15,
          "highlights": {
            "source": 1,
            "enabled": true,
            "points": [
              {"t": 0, "x": 0.2},
              {"t": 12500000, "x": null},
              {"t": 50000000, "x": 0.64}
            ]
          }
        }
      }
    }
  }
}
```

The immediate reply is `{"type":"pts-lesson-reply","id":"send-1","ok":true}` on acceptance. A rejection has `"ok":false` and a human-readable `message`. Acceptance means opening started. File loading, PDF decoding and position validation finish later. There is no second acknowledgement. Check the trainer for loading errors.

## Validation and fallback

- Keep the [existing file rules](SCORES_AND_STORAGE.md#lesson-bridge). Send standard padded Base64 without a data URL prefix, at most 12 MiB decoded per file. Each object contains only `fileName` and `base64`. Names are at most 240 characters with a supported extension and no paths, control characters or directional overrides. PDF bytes must start with `%PDF-` and contain `%%EOF` within the final 1024 bytes. A score alone and a PDF for an open score still work. Positions require both files in one offer.
- Use exactly the fields shown. The one additional optional map field is `mapping`. Hash the exact decoded file bytes sent in this offer, including any BOM or line endings, using SHA-256 in lowercase hex. The library PDF fingerprint uses a different algorithm. File names, titles and library IDs do not establish a match.
- `measureCount` must equal the loaded score's written measure count. `pageCount` must equal the PDF.js page count. Include exactly one box per written measure keyed by its one-based decimal ordinal, without leading zeros, up to 99999. Count pickups and alternate endings in source order. A printed measure label can differ from the ordinal.
- Omit `mapping` to let the trainer expand repeats. If present, it must match every one-based written measure in playback visit order, for example `[1,2,1,2,3,4]`. Version 1 supports written order only.
- `page` is an integer from 1 through `pageCount`. Use finite fractions of the displayed page measured from the top left. Both origins are nonnegative, width and height are positive, and `x+w` and `y+h` must each be at most 1.
- Omit `highlights` for a box without a guide, including a rest-only measure. Otherwise `source` equals the written ordinal, `enabled` is omitted or true, and `points` contains exactly one entry per distinct renderable attack in increasing order. The receiver uses [attackReferenceNotes](../js/pdf-audiveris.js) across staves, excluding rests, playback-only notes and tie continuations.
- Compute `t = Math.round(100000000 * offsetWithinMeasure / actualMeasureDuration)` in consistent score units. Keys are integers from 0 through 99999999. Include every key exactly once. Simultaneous notes use one key. A finite point `x` runs from 0 to 1 **within the box**, increasing strictly across non-null points. For rolled notes sharing one printed column, keep the later attacks with `x: null`. They remain playable and graded. Avoid duplicate coordinates and invented positions.
- The receiver checks the entire map before using any box. A missing, malformed, unsupported or mismatched map leaves ordinary PDF attachment, existing markings and manual or automatic setup available. Invalid files or unrelated payload keys still reject the offer.
- Reviewed local guides retain their gaps and separate note anchors. Manual boxes keep their bounds. Compatible new points are translated into those bounds. A custom local repeat mapping takes precedence. Without a matching cache, the receiver can read matching markings from a unique original library entry. Copies retain separate identities. Receipt never saves or overwrites a library entry.

## Sender handoff

Copy this prompt into the Lesson Bridge project.

```text
Work only in Lesson Bridge. Extend the existing Piano Trainer destination to send optional printed positions directly. Keep current user selection, the manual positioned JSON export, other destinations and all legacy sends working.

1. Keep the existing same-window and origin checks, request IDs, pts-lesson-capabilities-request and version 1 pts-lesson-capabilities reply. Forward the optional capabilities array through any extension messaging or schema filters. Only send positions when Array.isArray(reply.capabilities) && reply.capabilities.includes("pdf-positions-v1"), both score and PDF are selected and an exact matching map is available. Otherwise omit pdfPositions completely.
2. Reuse the positioned Trainer JSON builder in memory. Send exactly the same digital score bytes and PDF bytes used for the positions. Hash each final decoded byte array with SHA-256, lowercase hex. Do not use the library fingerprint or hash Base64 strings. Do not download or import JSON during Send.
3. Keep the existing {type:"pts-lesson-offer",id,payload:{format:"pts-lesson",version:1,score:{fileName,base64},pdf:{fileName,base64}}}. Add only payload.pdfPositions = {version:1,scoreSha256,pdfSha256,measureCount,pageCount,boxes}. Omit mapping so Piano Trainer derives repeats. Never send a backup wrapper, PDF asset list, settings, library IDs or provider metadata.
4. Emit one box per written measure keyed "1" through String(measureCount). Each box is {page,x,y,w,h,highlights:{source,enabled:true,points:[{t,x}]}}. Page is one-based. Rectangles are normalized within the displayed page from top left with positive size and no overflow. Omit highlights where unavailable. Source equals the written one-based ordinal. Reuse exact attack keys, Math.round(1e8 * localOffset / actualMeasureDuration), sorted once per distinct attack, excluding rests, playback-only notes and tie continuations. Use strictly increasing non-null x values in [0,1] relative to the box. Retain nulls for extra rolled attacks. Strip all other fields. If generation or hashing fails, send the ordinary files.
5. Keep pts-lesson-reply semantics. ok means opening started. Do not claim positions were applied, request playback, save the library or retry an accepted offer. Test new and legacy handshakes, missing positions, disabled PDF selection, changed files and a non-Piano destination. Confirm the positioned Clair de Lune send opens stopped without a dialog, download or import. Expect two pages, 26 measures in 9/8, 175 attack keys, 150 printed positions, 25 nulls and 545 playable notes. Report changes and test results.
```

See [receiver regression checks](DEVELOPMENT.md#lesson-bridge-pdf-positions).
