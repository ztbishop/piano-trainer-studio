"""Rebuild the optional Salamander MP3 bank from a local upstream checkout.

See assets/audio/salamander-enhanced/SOURCE.md for attribution and inputs.
Only needed when rebuilding the recordings, never for running the trainer.
"""
from pathlib import Path
import argparse

import numpy as np
import soundfile as sf


AUDIO = Path(__file__).resolve().parents[1] / "assets" / "audio"
LAYERS = (3, 7, 11, 15)


def rms(data):
    return np.sqrt(np.mean(data ** 2))


def prepare(data, midi, target):
    # Keep the hammer transient. Leave a short, consistent lead-in before
    # the first 5% of peak, with a 1 ms ramp to avoid a click at the cut.
    attack = np.abs(data[:14400]).max(axis=1)
    onset = np.argmax(attack >= 0.05 * attack.max())
    start = max(0, onset - 192)
    seconds = 12 if midi < 48 else 9 if midi < 81 else 6
    data = data[start:start + seconds * 48000].copy()
    data[:48] *= np.linspace(0, 1, 48)[:, None]
    fade = min(96000, len(data) // 2)
    data[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2

    # Low-pass at 11 kHz before decimating 48 kHz stereo to 24 kHz.
    kernel = np.sinc(np.arange(-63, 64) * 11000 / 24000) * np.kaiser(127, 8)
    kernel /= kernel.sum()
    stereo = np.column_stack([np.convolve(channel, kernel, "same")[::2] for channel in data.T])
    # Velocity still controls gain. Match each take's first 300 ms to the
    # same root of the Standard piano to avoid double-applying dynamics.
    stereo *= target / rms(stereo[:7200])
    return stereo


def build(source, out):
    out.mkdir(parents=True, exist_ok=True)
    size = frames = 0
    levels = []
    for midi in range(21, 109, 3):
        note = ("C", "D#", "F#", "A")[midi % 12 // 3] + str(midi // 12 - 1)
        stem = note.replace("#", "s")
        reference, rate = sf.read(AUDIO / "salamander" / f"{stem}.ogg")
        target = rms(reference[:round(rate * 0.3)])
        for layer in LAYERS:
            raw, rate = sf.read(source / "Samples" / f"{note}v{layer}.flac")
            if rate != 48000 or raw.shape[1] != 2:
                raise ValueError(f"Expected 48 kHz stereo for {note} v{layer}")
            stereo = prepare(raw, midi, target)
            output = out / f"{stem}v{layer}.mp3"
            sf.write(output, stereo, 24000, compression_level=0.15)
            actual, rate = sf.read(output)
            delta = 20 * np.log10(rms(actual[:7200]) / target)
            if (rate != 24000 or actual.shape != stereo.shape or np.max(np.abs(actual)) >= 1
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
    parser.add_argument("--out", type=Path, default=AUDIO / "salamander-enhanced")
    args = parser.parse_args()
    build(args.source, args.out)
