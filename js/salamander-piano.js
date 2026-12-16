// Keep the playing piano active until the requested set is complete. The
// actual output bus, score clock and MIDI routing stay in trainer-core.
class SalamanderPiano {
    static banks = {
        standard: { takes: [], boundaries: [] },
        enhanced: { takes: [3, 7, 11, 15], boundaries: [45, 69, 101], rate: 24000 },
        studio: { takes: [1, 3, 5, 7, 9, 11, 13, 15], boundaries: [31, 41, 49, 61, 77, 93, 109], rate: 48000 },
        concert: {
            takes: Array.from({ length: 16 }, (_, i) => i + 1),
            // Native Salamander V3 velocity ranges (Data/notes.txt).
            boundaries: [27, 35, 37, 44, 47, 51, 57, 65, 73, 81, 89, 97, 105, 113, 121],
            rate: 48000
        }
    };

    static isDesktop() {
        return !navigator.userAgentData?.mobile && !/Android|iPhone|iPad|iPod|MIDIWeb/i.test(navigator.userAgent) &&
            !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    static isDesktopQuality(quality) {
        return quality === 'studio' || quality === 'concert';
    }

    constructor(output, roots, onStatus) {
        this.output = output;
        this.roots = roots;
        this.onStatus = onStatus;
        this.release = 1;
        this.standard = new Tone.Sampler({ release: this.release }).connect(output);
        this.active = 'standard';
        this.layers = null;
        this.request = null;
        this.pending = null;
        this.voices = new Map();
        this.retired = new Set();
        this.report('off', 'standard');
    }

    // Standard samples still load individually on first virtual key use.
    add(note, buffer) { this.standard.add(note, buffer); }
    get loaded() { return this.standard.loaded; }
    get layeredReady() { return this.layers !== null; }

    report(state, quality, loaded = 0) {
        const total = this.roots.length * SalamanderPiano.banks[quality].takes.length;
        this.status = { state, quality, active: this.active, loaded, total };
        this.onStatus(this.status);
    }

    activate(quality, layers) {
        this.layers?.forEach(sampler => {
            if (!layers?.includes(sampler)) this.retired.add(sampler);
        });
        this.layers = layers;
        this.active = quality;
        this.disposeIdleLayers();
    }

    cancel() {
        this.request?.abort();
        this.request = null;
    }

    setQuality(quality) {
        this.cancel();
        if (quality === 'standard') {
            this.activate('standard', null);
            this.report('off', quality);
        } else if (quality === this.active) {
            this.report('ready', quality, this.roots.length * this.layers.length);
        } else {
            this.request = new AbortController();
            this.pending = this.loadLayers(quality, this.request);
        }
    }

    // All layered pianos share MP3s. Only the Enhanced playback copy has
    // shorter, faded tails and a lower sample rate to limit memory on tablets.
    compactSample(decoder, audio, midi) {
        const seconds = midi < 48 ? 12 : midi < 81 ? 9 : 6;
        const frames = Math.min(audio.length, seconds * audio.sampleRate);
        const fade = Math.min(2 * audio.sampleRate, Math.floor(frames / 2));
        const copy = decoder.createBuffer(2, frames, audio.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
            const samples = copy.getChannelData(channel);
            samples.set(audio.getChannelData(channel).subarray(0, frames));
            for (let i = 0; i < fade; i++) {
                samples[frames - fade + i] *= Math.cos(i / (fade - 1) * Math.PI / 2) ** 2;
            }
        }
        return copy;
    }

    async loadLayers(quality, request) {
        const { signal } = request;
        const { takes, rate } = SalamanderPiano.banks[quality];
        const previous = SalamanderPiano.banks[this.active];
        const layers = [];
        const created = [];
        this.report('loading', quality);
        try {
            const decoder = new OfflineAudioContext(2, 1, rate);
            const queue = [];
            let loaded = 0;
            for (const take of takes) {
                // Studio and Concert share full-length 48 kHz samples. Reuse
                // them in place, including any notes still held on these layers.
                const index = previous.rate === rate ? previous.takes.indexOf(take) : -1;
                if (index >= 0) {
                    layers.push(this.layers[index]);
                    loaded += this.roots.length;
                    continue;
                }
                const sampler = new Tone.Sampler({ release: this.release }).connect(this.output);
                created.push(sampler);
                layers.push(sampler);
                for (const note of this.roots) queue.push({ sampler, note, take });
            }
            if (loaded) this.report('loading', quality, loaded);
            const worker = async () => {
                while (!signal.aborted && queue.length) {
                    const { sampler, note, take } = queue.shift();
                    const file = note.replace('#', 's') + 'v' + take + '.mp3';
                    const response = await fetch('assets/audio/salamander-studio/' + file, { signal });
                    if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
                    const audio = await decoder.decodeAudioData(await response.arrayBuffer());
                    if (signal.aborted) return;
                    if (audio.numberOfChannels !== 2 || audio.sampleRate !== rate) throw new Error('Invalid sample ' + file);
                    const buffer = quality === 'enhanced'
                        ? this.compactSample(decoder, audio, Tone.Frequency(note).toMidi()) : audio;
                    sampler.add(note, buffer);
                    this.report('loading', quality, ++loaded);
                }
            };
            await Promise.all(Array.from({ length: 4 }, worker));
            if (signal.aborted) return;
            if (loaded !== this.status.total || layers.some(layer => !layer.loaded)) throw new Error('Incomplete Salamander piano');
            this.activate(quality, layers);
            this.report('ready', quality, loaded);
        } catch (error) {
            if (signal.aborted) return;
            request.abort();
            this.report('error', quality);
            console.warn('Piano quality change failed.', error);
        } finally {
            if (this.request === request) this.request = null;
            // A failed upgrade must leave all borrowed samplers available.
            if (this.layers !== layers) created.forEach(layer => layer.dispose());
        }
    }

    triggerAttack(note, time, gain, velocity, live) {
        // Use touch before monitoring boost. Each strike plays a single take.
        const { boundaries } = SalamanderPiano.banks[this.active];
        let index = 0;
        while (index < boundaries.length && velocity >= boundaries[index]) index++;
        const sampler = this.layers ? this.layers[index] : this.standard;
        sampler.release = this.release;
        sampler.triggerAttack(note, time, gain);
        const voice = { sampler, live };
        this.voices.set(note, voice);
        return voice;
    }

    releaseLive(note, time) {
        // A newer score attack may now own this pitch.
        if (this.voices.get(note)?.live) this.triggerRelease(note, time);
    }

    triggerRelease(note, time, expectedVoice) {
        // A score timeout can outlive a same-pitch retrigger on another layer.
        const voice = this.voices.get(note);
        if (!voice || (expectedVoice && voice !== expectedVoice)) return;
        voice.sampler.triggerRelease(note, time);
        this.voices.delete(note);
        this.disposeIdleLayers();
    }

    releaseAll() {
        this.standard.releaseAll();
        this.layers?.forEach(sampler => sampler.releaseAll());
        this.retired.forEach(sampler => sampler.releaseAll());
        this.voices.clear();
        this.disposeIdleLayers();
    }

    disposeIdleLayers() {
        // Changing the setting while holding a key must still route its
        // eventual note-off to its original sampler. Allow its tail to finish.
        if (!this.retired.size) return;
        const held = new Set(Array.from(this.voices.values(), voice => voice.sampler));
        for (const sampler of this.retired) {
            if (held.has(sampler)) continue;
            this.retired.delete(sampler);
            setTimeout(() => sampler.dispose(), 1100);
        }
    }
}
