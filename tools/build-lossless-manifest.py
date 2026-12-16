"""Rebuild the desktop piano manifest from a local SalamanderGrandPiano checkout.

The browser downloads the original FLACs only on request. The manifest contains
their SHA-256 digests and the playback adjustments for each recording.
See assets/audio/salamander-enhanced/SOURCE.md for attribution and dependencies.
"""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path

import numpy as np
import soundfile as sf


AUDIO = Path(__file__).resolve().parents[1] / "assets" / "audio"
REVISION = "3382bf9496bba2486f5ab0de55a264d1dfc38404"
# SHA-256 of the sorted filenames, each followed by NUL and its binary SHA-256.
# Checked against the pinned Git tree so a different checkout cannot be mislabeled.
SOURCE_SHA256 = "19fbb90e5486a18c017e93e5ee40bdfce5055df86a8af8a0edef1e099067d100"


def rms(data):
    return np.sqrt(np.mean(data ** 2))


def measure(path, target):
    raw = path.read_bytes()
    data, rate = sf.read(io.BytesIO(raw))
    if rate != 48000 or data.shape[1:] != (2,) or len(data) < 28800:
        raise ValueError(f"Expected a 48 kHz stereo recording for {path.name}")

    # Match the Enhanced piano's 4 ms lead-in, 1 ms ramp and 300 ms RMS
    # reference. Keep the full sample rate and natural decay for Lossless.
    attack = np.abs(data[:14400]).max(axis=1)
    onset = int(np.argmax(attack >= 0.05 * attack.max()))
    start = max(0, onset - 192)
    data[start:start + 48] *= np.linspace(0, 1, 48)[:, None]
    level = rms(data[start:start + 14400])
    if not level > 0 or not target > 0:
        raise ValueError(f"Silent attack or reference for {path.name}")
    gain = round(float(target / level), 8)
    if np.abs(data[start:]).max() * gain >= 1:
        raise ValueError(f"Level matching would clip {path.name}")
    return {
        "sha256": base64.b64encode(hashlib.sha256(raw).digest()).decode("ascii"),
        "start": start, "gain": gain, "frames": len(data), "bytes": len(raw)
    }


def build(source, out):
    samples = {}
    for midi in range(21, 109, 3):
        note = ("C", "D#", "F#", "A")[midi % 12 // 3] + str(midi // 12 - 1)
        reference, rate = sf.read(AUDIO / "salamander" / (note.replace("#", "s") + ".ogg"))
        target = rms(reference[:round(rate * 0.3)])
        for layer in range(1, 16, 2):
            name = f"{note}v{layer}.flac"
            samples[name] = measure(source / "Samples" / name, target)

    digest = hashlib.sha256()
    for name in sorted(samples):
        digest.update(name.encode("ascii") + b"\0" + base64.b64decode(samples[name]["sha256"]))
    if digest.hexdigest() != SOURCE_SHA256:
        raise ValueError(f"Recordings do not match SalamanderGrandPiano at {REVISION}")

    rows = [f'    "{name}": {json.dumps(entry)}' for name, entry in samples.items()]
    out.write_text('{\n  "revision": "' + REVISION + '",\n  "samples": {\n' +
                   ',\n'.join(rows) + '\n  }\n}\n', encoding="utf-8", newline="\n")
    size = sum(entry["bytes"] for entry in samples.values())
    frames = sum(entry["frames"] for entry in samples.values())
    print(f"{len(samples)} recordings, {size} bytes, {frames * 8 / 2**20:.2f} MiB of stereo float audio")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Root of the pinned SalamanderGrandPiano checkout")
    parser.add_argument("--out", type=Path, default=AUDIO / "salamander-lossless.json")
    args = parser.parse_args()
    build(args.source, args.out)
