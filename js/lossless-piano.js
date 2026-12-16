// Only a click on Download or Resume permits a request to the recording host.
// Keep compressed originals in a separate cache, independent of score storage.
class LosslessPiano {
    static revision = '3382bf9496bba2486f5ab0de55a264d1dfc38404';
    static cacheName = 'pt-salamander-' + LosslessPiano.revision;
    static takes = [1, 3, 5, 7, 9, 11, 13, 15];

    static isDesktop() {
        return !navigator.userAgentData?.mobile && !/Android|iPhone|iPad|iPod|MIDIWeb/i.test(navigator.userAgent) &&
            !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    static async open(signal) {
        if (!this.isDesktop() || !window.isSecureContext || !window.caches || !window.crypto?.subtle) {
            throw new DOMException('Lossless piano needs secure browser storage.', 'NotSupportedError');
        }
        const response = await fetch('assets/audio/salamander-lossless.json', { signal });
        if (!response.ok) throw new Error('Could not read the piano file list.');
        const { revision, samples } = await response.json();
        if (revision !== this.revision || Object.keys(samples).length !== 240) {
            throw new Error('Unexpected piano file list.');
        }
        const cache = await caches.open(this.cacheName);
        const saved = new Set((await cache.keys()).map(key => key.url));
        const files = new Map();
        for (const [name, sample] of Object.entries(samples)) {
            const url = 'https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/' +
                revision + '/Samples/' + encodeURIComponent(name);
            files.set(name, { ...sample, url, saved: saved.has(url) });
        }
        return new LosslessPiano(cache, files);
    }

    static remove() {
        return caches.delete(this.cacheName);
    }

    constructor(cache, files) {
        this.cache = cache;
        this.files = files;
    }

    get missing() {
        return [...this.files.values()].filter(file => !file.saved);
    }

    async checkSpace(missing) {
        // The browser can still decline individual writes. Preserve completed
        // downloads and never evict scores or preferences to make room.
        const storage = await navigator.storage?.estimate?.().catch(() => null);
        const needed = missing.reduce((sum, file) => sum + file.bytes, 0);
        if (storage && storage.quota - storage.usage < needed) {
            throw new DOMException('Insufficient browser storage.', 'QuotaExceededError');
        }
    }

    async download(file, signal) {
        // Verify before storing. No cookies, referrer, redirects or duplicate HTTP cache.
        const response = await fetch(file.url, {
            signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
            cache: 'no-store', integrity: 'sha256-' + file.sha256
        });
        if (!response.ok) throw new Error('Sample download failed (' + response.status + ')');
        const bytes = await response.arrayBuffer();
        if (signal.aborted) return;
        if (bytes.byteLength !== file.bytes) throw new Error('Incomplete piano recording.');
        await this.cache.put(file.url, new Response(bytes, { headers: { 'Content-Type': 'audio/flac' } }));
        file.saved = true;
    }

    async decode(note, take, decoder, signal) {
        const file = this.files.get(note + 'v' + take + '.flac');
        const response = await this.cache.match(file.url);
        const bytes = await response?.arrayBuffer();
        if (signal.aborted) return;
        const digest = bytes && await crypto.subtle.digest('SHA-256', bytes);
        if (!digest || btoa(String.fromCharCode(...new Uint8Array(digest))) !== file.sha256) {
            file.saved = false;
            if (response) await this.cache.delete(file.url);
            throw new Error('Missing or damaged piano recording.');
        }
        const audio = await decoder.decodeAudioData(bytes);
        if (signal.aborted) return;
        if (audio.numberOfChannels !== 2 || audio.sampleRate !== 48000 || audio.length !== file.frames) {
            throw new Error('The browser did not decode the original 48 kHz stereo recording.');
        }
        // Adjust only the playback copy. Align the hammer attack and match the
        // Standard root's attack level, leaving the full natural decay intact.
        const { start, gain } = file;
        for (let channel = 0; channel < 2; channel++) {
            const samples = audio.getChannelData(channel);
            const end = samples.length - start;
            for (let i = 0; i < end; i++) samples[i] = samples[i + start] * gain;
            for (let i = 0; i < 48; i++) samples[i] *= i / 47;
            samples.fill(0, end);
        }
        return audio;
    }
}
