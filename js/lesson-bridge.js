// Lesson Bridge opens files on Send. Keep this protocol separate from
// Guitar Trainer's media, timing and playback-specific lesson versions.
(() => {
    if (window !== window.top || location.origin === 'null') return;
    function onlyKeys(object, allowed) {
        return object && typeof object === 'object' && !Array.isArray(object) &&
            Object.keys(object).every(key => allowed.includes(key));
    }

    function decodeFile(input, pdf) {
        if (!onlyKeys(input, ['fileName', 'base64'])) throw Error();
        const { fileName, base64 } = input;
        if (typeof fileName !== 'string' || fileName.length > 240 || /[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(fileName)) throw Error();
        if (pdf ? !/\.pdf$/i.test(fileName) :
            !/\.(musicxml|xml|mxl)$/i.test(fileName) && !MidiImport.isConverterImportFileName(fileName)) throw Error();
        if (typeof base64 !== 'string' || !base64.length || base64.length > 16 * 1024 * 1024 ||
            base64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw Error();
        const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(base64) : Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        if (pdf) {
            const decoder = new TextDecoder();
            if (decoder.decode(bytes.subarray(0, 5)) !== '%PDF-' ||
                !decoder.decode(bytes.subarray(-1024)).includes('%%EOF')) throw Error();
        }
        return new File([bytes], fileName, pdf ? {type:'application/pdf'} : {});
    }

    function offer(payload) {
        if (activeScoreLoads || document.querySelector('dialog[open]')) {
            return 'Finish the current action in Piano Trainer and send again.';
        }
        if (!onlyKeys(payload, ['format', 'version', 'score', 'pdf']) ||
            payload.format !== 'pts-lesson' || payload.version !== 1 || !(payload.score || payload.pdf)) throw Error();
        const score = 'score' in payload ? decodeFile(payload.score, false) : null;
        const pdf = 'pdf' in payload ? decodeFile(payload.pdf, true) : null;
        if (!score && !AppState.currentScoreData) {
            return 'Open a score in Piano Trainer or send one with the PDF.';
        }

        // Both paths acquire the existing score-open guard synchronously.
        // Acknowledge receipt without waiting for conversion or engraving.
        const attach = async () => {
            if (!await CompanionPDF.attachFile(pdf)) {
                showScoreFileHint('The score is open, but the PDF could not be attached. Check the file and try again.');
            }
        };
        const opening = score
            ? handleDirectScoreFileSelection(score, null, pdf ? attach : null)
            : runScoreOpen(attach);
        opening.catch(() => showScoreFileHint('Could not open the selected files. Check them and try again.'));
    }

    window.addEventListener('message', event => {
        if (event.source !== window || event.origin !== location.origin ||
            document.documentElement.hasAttribute('data-starting')) return;
        const {type, id, payload} = event.data || {};
        if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) return;
        if (type === 'pts-lesson-capabilities-request') {
            window.postMessage({type:'pts-lesson-capabilities', id, version:1}, location.origin);
        } else if (type === 'pts-lesson-offer') {
            let message;
            try { message = offer(payload); }
            catch { message = 'Piano Trainer accepts a digital score and optional PDF only, up to 12 MB each.'; }
            window.postMessage({type:'pts-lesson-reply', id, ok:!message, message}, location.origin);
        }
    });
})();
