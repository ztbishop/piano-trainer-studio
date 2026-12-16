"""Rebuild the shared Enhanced, Studio and Concert MP3s from a pinned local checkout.

See assets/audio/salamander-studio/SOURCE.md for attribution and inputs.
Only needed to rebuild the recordings, never for running the trainer.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
import soundfile as sf


AUDIO = Path(__file__).resolve().parents[1] / "assets" / "audio"
LAYERS = range(1, 17)
REVISION = "3382bf9496bba2486f5ab0de55a264d1dfc38404"
# SHA-256 of the sorted filenames, each followed by NUL and its binary SHA-256.
SOURCE_SHA256 = "710816a32b58c4fa21481dcb0b2c99a35de29e979bb748c3edd2d55b70137276"


def rms(data):
    return np.sqrt(np.mean(data ** 2))


def prepare(data, target):
    # Keep four milliseconds before the first 5% of peak. Ramp in over
    # one millisecond, preserve the full decay and pad the end with silence.
    attack = np.abs(data[:14400]).max(axis=1)
    onset = np.argmax(attack >= 0.05 * attack.max())
    start = max(0, onset - 192)
    stereo = np.zeros_like(data)
    stereo[:len(data) - start] = data[start:]
    stereo[:48] *= np.linspace(0, 1, 48)[:, None]
    # Match 300 ms of each Standard root. The player applies velocity gain.
    stereo *= target / rms(stereo[:14400])
    return stereo


def build(source, out):
    roots = [("C", "D#", "F#", "A")[midi % 12 // 3] + str(midi // 12 - 1)
             for midi in range(21, 109, 3)]
    digest = hashlib.sha256()
    for name in sorted(f"{note}v{layer}.flac" for note in roots for layer in LAYERS):
        raw = (source / "Samples" / name).read_bytes()
        digest.update(name.encode("ascii") + b"\0" + hashlib.sha256(raw).digest())
    if digest.hexdigest() != SOURCE_SHA256:
        raise ValueError(f"Recordings do not match SalamanderGrandPiano at {REVISION}")

    out.mkdir(parents=True, exist_ok=True)
    size = frames = 0
    levels = []
    for note in roots:
        stem = note.replace("#", "s")
        reference, rate = sf.read(AUDIO / "salamander" / f"{stem}.ogg")
        target = rms(reference[:round(rate * 0.3)])
        for layer in LAYERS:
            raw, rate = sf.read(source / "Samples" / f"{note}v{layer}.flac")
            if rate != 48000 or raw.shape[1:] != (2,):
                raise ValueError(f"Expected 48 kHz stereo for {note} v{layer}")
            stereo = prepare(raw, target)
            output = out / f"{stem}v{layer}.mp3"
            sf.write(output, stereo, rate, compression_level=0.15)
            actual, rate = sf.read(output)
            delta = 20 * np.log10(rms(actual[:14400]) / target)
            if (rate != 48000 or actual.shape != stereo.shape or np.max(np.abs(actual)) >= 1
                    or not abs(delta) <= 0.5):
                raise ValueError(f"Check {output.name}, attack difference {delta:.3f} dB")
            levels.append(delta)
            frames += len(actual)
            size += output.stat().st_size
    print(f"{len(levels)} recordings, {size} bytes, {frames * 8 / 2**20:.2f} MiB of stereo float audio")
    print(f"Attack RMS vs Standard ranges from {min(levels):.3f} to {max(levels):.3f} dB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Root of the pinned SalamanderGrandPiano checkout")
    parser.add_argument("--out", type=Path, default=AUDIO / "salamander-studio")
    args = parser.parse_args()
    build(args.source, args.out)
