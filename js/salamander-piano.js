// Keep the playing piano active until the requested set is complete. The
// actual output bus, score clock and MIDI routing stay in trainer-core.
class SalamanderPiano {
    constructor(output, roots, onStatus) {
        this.output = output;
        this.roots = roots;
        this.onStatus = onStatus;
        this.release = 1;
        this.standard = new Tone.Sampler({ release: this.release }).connect(output);
        this.active = 'standard';
        this.layers = null;
        this.request = null;
        this.voices = new Map();
        this.retired = new Set();
        this.report('off', 'standard');
    }

    // Standard samples still load individually on first virtual key use.
    add(note, buffer) { this.standard.add(note, buffer); }
    get loaded() { return this.standard.loaded; }
    get layeredReady() { return this.layers !== null; }

    report(state, quality, loaded = 0, saved = 0, message = '') {
        const total = this.roots.length * (quality === 'lossless' ? 8 : 4);
        this.status = { state, quality, active: this.active, loaded, total, saved, message };
        this.onStatus(this.status);
    }

    activate(quality, layers) {
        this.layers?.forEach(sampler => this.retired.add(sampler));
        this.layers = layers;
        this.active = quality;
        this.disposeIdleLayers();
    }

    cancel() {
        this.request?.abort();
        this.request = null;
    }

    async setQuality(quality, download = false) {
        this.cancel();
        if (quality === 'standard') {
            this.activate('standard', null);
            this.report('off', quality);
            return;
        }
        const lossless = quality === 'lossless';
        const takes = lossless ? LosslessPiano.takes : [3, 7, 11, 15];
        const total = takes.length * this.roots.length;
        if (quality === this.active) {
            this.report('ready', quality, total, lossless ? total : 0);
            return;
        }
        const request = this.request = new AbortController();
        const { signal } = request;
        const layers = [];
        // Bound simultaneous downloads and decodes, including on slow tablets.
        const run = async (queue, task) => {
            const worker = async () => {
                while (!signal.aborted && queue.length) await task(queue.shift());
            };
            await Promise.all(Array.from({ length: 4 }, worker));
        };
        let bank, saved = 0;
        try {
            if (lossless) {
                this.report('checking', quality);
                bank = await LosslessPiano.open(signal);
                if (signal.aborted) return;
                const missing = bank.missing;
                saved = total - missing.length;
                if (missing.length && !download) {
                    this.report('available', quality, 0, saved);
                    return;
                }
                if (missing.length) {
                    this.report('downloading', quality, 0, saved);
                    await bank.checkSpace(missing);
                    await run(missing, async file => {
                        await bank.download(file, signal);
                        if (!signal.aborted) this.report('downloading', quality, 0, ++saved);
                    });
                    if (signal.aborted) return;
                }
            }

            this.report('loading', quality, 0, saved);
            // Avoid upsampling the entire 24 kHz Enhanced piano to the output rate.
            const decoder = new OfflineAudioContext(2, 1, lossless ? 48000 : 24000);
            const queue = [];
            for (const take of takes) {
                const sampler = new Tone.Sampler({ release: this.release }).connect(this.output);
                layers.push(sampler);
                for (const note of this.roots) queue.push({ sampler, note, take });
            }
            let loaded = 0;
            await run(queue, async ({ sampler, note, take }) => {
                let buffer;
                if (lossless) {
                    buffer = await bank.decode(note, take, decoder, signal);
                } else {
                    const file = note.replace('#', 's') + 'v' + take + '.mp3';
                    const response = await fetch('assets/audio/salamander-enhanced/' + file, { signal });
                    if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
                    buffer = await decoder.decodeAudioData(await response.arrayBuffer());
                }
                if (signal.aborted) return;
                sampler.add(note, buffer);
                this.report('loading', quality, ++loaded, saved);
            });
            if (signal.aborted) return;
            if (loaded !== total || layers.some(layer => !layer.loaded)) throw new Error('Incomplete Salamander piano');
            this.activate(quality, layers);
            this.report('ready', quality, loaded, saved);
        } catch (error) {
            if (signal.aborted) return;
            request.abort();
            if (bank) saved = total - bank.missing.length;
            const message = {
                QuotaExceededError: 'There is not enough browser storage for this piano.',
                SecurityError: 'Allow local storage in this browser and retry.',
                NotSupportedError: 'Use a desktop browser with HTTPS or the desktop launcher.',
                EncodingError: 'This browser could not decode the recordings.'
            }[error.name] || '';
            this.report('error', quality, 0, saved, message);
            console.warn('Piano quality change failed.', error);
        } finally {
            if (this.request === request) this.request = null;
            if (this.layers !== layers) layers.forEach(layer => layer.dispose());
        }
    }

    triggerAttack(note, time, gain, velocity, live) {
        // Use touch before monitoring boost. Each strike plays a single take.
        const boundaries = this.active === 'lossless' ? [31, 41, 49, 61, 77, 93, 109] : [45, 69, 101];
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
