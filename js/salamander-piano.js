// One release path for the standard sampler and the four optional Salamander
// takes. The actual output bus, score clock and MIDI routing stay in trainer-core.
class SalamanderPiano {
    constructor(output, roots, onStatus) {
        this.output = output;
        this.roots = roots;
        this.onStatus = onStatus;
        this.release = 1;
        this.standard = new Tone.Sampler({ release: this.release }).connect(output);
        this.takes = [3, 7, 11, 15];
        this.layers = null;
        this.request = null;
        this.voices = new Map();
        this.retired = new Set();
        this.report('off');
    }

    // Standard samples still load individually on first virtual key use.
    add(note, buffer) { this.standard.add(note, buffer); }
    get loaded() { return this.standard.loaded; }
    get enhancedReady() { return this.layers !== null; }

    report(state, loaded = 0) {
        this.status = { state, loaded, total: this.roots.length * this.takes.length };
        this.onStatus(this.status);
    }

    async setEnabled(enabled) {
        if (!enabled) {
            this.request?.abort();
            this.request = null;
            if (this.layers) {
                for (const sampler of this.layers) this.retired.add(sampler);
                this.layers = null;
                this.disposeIdleLayers();
            }
            this.report('off');
            return;
        }
        if (this.layers || this.request) return;
        const request = this.request = new AbortController();
        const { signal } = request;
        const layers = [];
        this.report('loading');
        try {
            // Decode at the files' native rate. Letting a 48 kHz output context
            // upsample all 120 stereo files here would double resident memory.
            const decoder = new OfflineAudioContext(2, 1, 24000);
            const queue = [];
            for (const take of this.takes) {
                const sampler = new Tone.Sampler({ release: this.release }).connect(this.output);
                layers.push(sampler);
                for (const note of this.roots) {
                    const file = note.replace('#', 's') + 'v' + take + '.mp3';
                    queue.push({ sampler, note, url: 'assets/audio/salamander-enhanced/' + file });
                }
            }
            let loaded = 0;
            const worker = async () => {
                while (!signal.aborted && queue.length) {
                    const { sampler, note, url } = queue.shift();
                    const response = await fetch(url, { signal });
                    if (!response.ok) throw new Error(url + ' HTTP ' + response.status);
                    const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
                    if (signal.aborted) return;
                    sampler.add(note, buffer);
                    this.report('loading', ++loaded);
                }
            };
            await Promise.all(Array.from({ length: 4 }, worker));
            if (signal.aborted) return;
            if (loaded !== this.status.total || layers.some(layer => !layer.loaded)) {
                throw new Error('Incomplete Salamander piano');
            }
            this.layers = layers;
            this.report('ready', loaded);
        } catch (error) {
            if (signal.aborted) return;
            request.abort();
            this.report('error');
            console.warn('Enhanced piano unavailable. Using standard samples.', error);
        } finally {
            if (this.request === request) this.request = null;
            if (this.layers !== layers) layers.forEach(layer => layer.dispose());
        }
    }

    triggerAttack(note, time, gain, velocity, live) {
        // Separate touch from monitoring gain. These splits put pp, p, mf
        // and f on distinct recordings. Unmarked notes (100) use the third.
        const index = velocity < 45 ? 0 : velocity < 69 ? 1 : velocity < 101 ? 2 : 3;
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
