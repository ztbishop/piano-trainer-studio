// midi-import.js
// Conversion wrapper for browser-side score imports using webmscore.
// Keeps conversion isolated so the main trainer remains MusicXML-first.

// CRITICAL:
// .mxl files must NOT go through converter normalization.
// OSMD handles .mxl natively, and that preserves correct engraving.
// Sending .mxl through normalize/convert before render can break
// slurs, grace notes, grouping, and layout fidelity.

(function () {
    const WEBSMCORE_SCRIPT_URL = 'assets/vendor/webmscore/1.2.1/webmscore.js';
    const CONVERTER_IMPORT_FORMATS = Object.freeze({
        '.mid': 'midi',
        '.midi': 'midi',
        '.mscz': 'mscz',
        '.mscx': 'mscx',
        '.gp': 'gp',
        '.gp3': 'gp3',
        '.gp4': 'gp4',
        '.gp5': 'gp5',
        '.gpx': 'gpx',
        '.gtp': 'gtp',
        '.ptb': 'ptb'
    });

    let webMscoreScriptPromise = null;
    let webMscoreReadyPromise = null;

    function getFileExtension(fileName = '') {
        const match = String(fileName || '').trim().toLowerCase().match(/(\.[^.]+)$/);
        return match ? match[1] : '';
    }

    function getBaseTitle(fileName = '') {
        const base = String(fileName || '').trim();
        if (!base) return 'Imported Score';
        return base.replace(/\.[^.]+$/i, '').trim() || 'Imported Score';
    }

    function getWebMscoreFormat(fileName = '') {
        return CONVERTER_IMPORT_FORMATS[getFileExtension(fileName)] || null;
    }

    function isConverterImportFileName(fileName = '') {
        return !!getWebMscoreFormat(fileName);
    }

    function readArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(reader.error || new Error('Could not read that file.'));
            reader.onload = () => resolve(reader.result);
            reader.readAsArrayBuffer(file);
        });
    }

    function uint8ArrayToString(data) {
        if (typeof data === 'string') return data;
        if (data instanceof ArrayBuffer) return new TextDecoder('utf-8').decode(new Uint8Array(data));
        if (ArrayBuffer.isView(data)) return new TextDecoder('utf-8').decode(data);
        if (data && data.buffer instanceof ArrayBuffer) {
            return new TextDecoder('utf-8').decode(new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength || data.buffer.byteLength));
        }
        throw new Error('Converted score was not returned as text.');
    }

    function getMusicXmlExportMethod(score) {
        if (!score) return null;
        if (typeof score.saveXml === 'function') return 'saveXml';
        if (typeof score.saveMusicXml === 'function') return 'saveMusicXml';
        if (typeof score.saveMxml === 'function') return 'saveMxml';
        if (typeof score.saveMusicXML === 'function') return 'saveMusicXML';
        return null;
    }

    async function exportMusicXmlText(score) {
        const methodName = getMusicXmlExportMethod(score);
        if (!methodName) {
            throw new Error('webmscore loaded, but this build does not expose a MusicXML export function.');
        }
        const exported = await score[methodName]();
        return uint8ArrayToString(exported);
    }

    function prepareMidiImport(xml) {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        if (doc.querySelector('parsererror')) throw new Error('Invalid MIDI conversion result.');

        // MIDI has no printed edition. Remember this when the converted XML
        // is saved or reopened, without removing any of OSMD's layout inputs.
        const root = doc.documentElement;
        const id = root.querySelector('identification') || root.insertBefore(doc.createElement('identification'),
            root.querySelector('defaults, credit, part-list'));
        const fields = id.querySelector('miscellaneous') || id.appendChild(doc.createElement('miscellaneous'));
        const source = doc.createElement('miscellaneous-field');
        source.setAttribute('name', 'piano-trainer-import');
        source.textContent = 'midi';
        fields.appendChild(source);

        if (xml.includes('<transpose')) applyMidiConcertPitch(doc);
        return new XMLSerializer().serializeToString(doc);
    }

    // webmscore 1.2.1 keeps MIDI key signatures at concert pitch but writes
    // transposing instruments at written pitch. Store the sounding notes in
    // the XML itself so piano keys, display and reopened library scores agree.
    function applyMidiConcertPitch(doc) {
        const steps = 'CDEFGAB';
        const natural = [0, 2, 4, 5, 7, 9, 11];
        for (const part of doc.querySelectorAll('part')) {
            const shifts = new Map();
            for (const node of part.querySelectorAll('attributes > transpose, note > pitch')) {
                if (node.localName === 'transpose') {
                    const staff = node.getAttribute('number');
                    if (!staff) shifts.clear();
                    const octaves = Number(node.querySelector('octave-change')?.textContent || 0);
                    const chromatic = Number(node.querySelector('chromatic').textContent);
                    const diatonic = Number(node.querySelector('diatonic')?.textContent ?? Math.round(chromatic * 7 / 12));
                    shifts.set(staff, {semitones: chromatic + 12 * octaves, letters: diatonic + 7 * octaves});
                    node.remove();
                    continue;
                }

                const note = node.parentElement;
                const shift = shifts.get(note.querySelector('staff')?.textContent.trim() || '1') ?? shifts.get(null);
                if (!shift?.semitones) continue;
                // Clef octave markings affect notation and are independent of
                // the instrument interval. Never apply them as a second shift.
                const step = node.querySelector('step');
                const octave = node.querySelector('octave');
                const alter = node.querySelector('alter');
                const source = steps.indexOf(step.textContent.trim());
                const target = source + shift.letters;
                const octaveDelta = Math.floor(target / 7);
                const letter = target - 7 * octaveDelta;
                const alteration = natural[source] + Number(alter?.textContent || 0) + shift.semitones
                    - natural[letter] - 12 * octaveDelta;
                octave.textContent = String(Number(octave.textContent) + octaveDelta);
                if (source === letter && shift.semitones === 12 * octaveDelta) continue;
                step.textContent = steps[letter];
                if (alteration) {
                    const value = alter || doc.createElement('alter');
                    value.textContent = String(alteration);
                    if (!alter) node.insertBefore(value, octave);
                } else alter?.remove();
                // Let the reader derive the accidental from the new pitch and key.
                note.querySelector('accidental')?.remove();
            }
        }
    }

    async function ensureWebMscoreLoaded() {
        if (window.WebMscore && window.WebMscore.ready) {
            await window.WebMscore.ready;
            return window.WebMscore;
        }

        if (!webMscoreScriptPromise) {
            webMscoreScriptPromise = new Promise((resolve, reject) => {
                const existing = document.querySelector('script[data-webmscore-loader="true"]');
                if (existing) {
                    resolve();
                    return;
                }

                const script = document.createElement('script');
                script.src = WEBSMCORE_SCRIPT_URL;
                script.async = true;
                script.dataset.webmscoreLoader = 'true';
                script.onload = () => resolve();
                script.onerror = () => {
                    script.remove();
                    webMscoreScriptPromise = null;
                    reject(new Error('Could not load the score converter. Try opening the file again.'));
                };
                document.head.appendChild(script);
            });
        }

        await webMscoreScriptPromise;

        if (!window.WebMscore || !window.WebMscore.ready) {
            throw new Error('webmscore did not initialize correctly.');
        }

        if (!webMscoreReadyPromise) {
            webMscoreReadyPromise = window.WebMscore.ready;
        }

        await webMscoreReadyPromise;
        return window.WebMscore;
    }

    async function convertFileToScore(file) {
        if (!file) throw new Error('No file selected.');

        const format = getWebMscoreFormat(file.name || '');
        if (!format) {
            throw new Error('That file type is not supported for conversion.');
        }

        const WebMscore = await ensureWebMscoreLoaded();
        const bytes = new Uint8Array(await readArrayBuffer(file));
        let score = null;

        try {
            // The converter transfers the underlying buffer to its worker.
            const pickup = format === 'gpx' ? window.GpxPickup.readLength(bytes) : 0;
            score = await WebMscore.load(format, bytes);
            const exported = await exportMusicXmlText(score);
            const xml = format === 'midi' ? prepareMidiImport(exported) : exported;
            const rawData = pickup ? window.GpxPickup.restore(xml, pickup) : xml;
            return {
                rawData,
                fileName: `${getBaseTitle(file.name || '')}.musicxml`,
                fileType: 'musicxml',
                title: getBaseTitle(file.name || '')
            };
        } catch (err) {
            console.error('Converted score import failed', err);
            throw new Error('Conversion failed. Export MusicXML from a compatible editor and open the exported score.');
        } finally {
            if (score && typeof score.destroy === 'function') {
                try { score.destroy(); } catch (_) {}
            }
        }
    }



    async function normalizeScoreToMusicXml(rawData, { fileName = 'Untitled Score', fileType = '' } = {}) {
        const resolvedType = String(fileType || getFileExtension(fileName || '') || '').toLowerCase().replace(/^\./, '');
        if (resolvedType === 'xml' || resolvedType === 'musicxml') {
            return uint8ArrayToString(rawData);
        }

        if (resolvedType !== 'mxl') {
            throw new Error('Only MusicXML text and compressed MXL are supported for transpose normalization.');
        }

        const WebMscore = await ensureWebMscoreLoaded();
        const bytes = rawData instanceof Uint8Array
            ? rawData
            : rawData instanceof ArrayBuffer
                ? new Uint8Array(rawData)
                : rawData instanceof Blob
                    ? new Uint8Array(await rawData.arrayBuffer())
                    : rawData && rawData.buffer instanceof ArrayBuffer
                        ? new Uint8Array(rawData.buffer, rawData.byteOffset || 0, rawData.byteLength || rawData.buffer.byteLength)
                        : null;

        if (!bytes) {
            throw new Error('Could not normalize this score for transpose.');
        }

        let score = null;
        try {
            score = await WebMscore.load('mxl', bytes);
            return await exportMusicXmlText(score);
        } finally {
            if (score && typeof score.destroy === 'function') {
                try { score.destroy(); } catch (_) {}
            }
        }
    }

    async function convertAndLoadScoreFile(file) {
        const converted = await convertFileToScore(file);
        if (typeof window.loadScoreIntoApp !== 'function') {
            throw new Error('loadScoreIntoApp() is not available.');
        }
        await window.loadScoreIntoApp(converted.rawData, converted);
        return converted;
    }

    window.MidiImport = {
        getWebMscoreFormat,
        isConverterImportFileName,
        ensureWebMscoreLoaded,
        convertFileToScore,
        convertAndLoadScoreFile,
        convertAndLoadMidiFile: convertAndLoadScoreFile,
        normalizeScoreToMusicXml,
        supportedExtensions: Object.freeze(Object.keys(CONVERTER_IMPORT_FORMATS))
    };
})();


