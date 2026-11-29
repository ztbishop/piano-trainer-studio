// GP6 stores its pickup flag and written rhythms in score.gpif. Read those
// before webmscore's MusicXML export loses the flag and fills the opening bar.
window.GpxPickup = (() => {
    const sectorSize = 4096;
    const decoder = new TextDecoder();

    function unpack(bytes) {
        if (decoder.decode(bytes.subarray(0, 4)) !== 'BCFZ') return bytes;
        const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
        if (length > 64 * 1024 * 1024) throw new Error('GPX archive exceeds pickup reader limit');
        const archive = new Uint8Array(length);
        let bit = 64;
        function bits(count, reversed = false) {
            let value = 0;
            for (let i = 0; i < count; i++, bit++) {
                const digit = (bytes[Math.floor(bit / 8)] >> (7 - bit % 8)) & 1;
                value |= digit << (reversed ? i : count - i - 1);
            }
            return value;
        }
        let written = 0;
        // Some GP6 writers omit the very end of the last (padded) sector.
        // Return only complete bytes; the file directory checks every requested range.
        const remaining = () => bytes.length * 8 - bit;
        while (written < length && remaining() >= 5) {
            if (bits(1)) {
                const width = bits(4);
                if (remaining() < 2 * width) break;
                const distance = bits(width, true);
                const count = Math.min(distance, bits(width, true));
                if (distance > written || written + count > length) throw new Error('Invalid GPX copy');
                archive.copyWithin(written, written - distance, written - distance + count);
                written += count;
            } else {
                const count = bits(2, true);
                if (written + count > length) throw new Error('Invalid GPX literal');
                for (let i = 0; i < count && remaining() >= 8; i++) archive[written++] = bits(8);
            }
        }
        return archive.subarray(0, written);
    }

    function scoreGpif(bytes) {
        const archive = unpack(bytes);
        if (decoder.decode(archive.subarray(0, 4)) !== 'BCFS') return '';
        const data = archive.subarray(4);
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        for (let entry = sectorSize; entry + sectorSize <= data.length; entry += sectorSize) {
            if (view.getUint32(entry, true) !== 2 ||
                decoder.decode(data.subarray(entry + 4, entry + 15)) !== 'score.gpif\0') continue;
            const size = view.getUint32(entry + 140, true);
            const sectors = Math.ceil(size / sectorSize);
            if (size > data.length || entry + 148 + sectors * 4 > data.length) throw new Error('Invalid GPIF size');
            const file = new Uint8Array(size);
            for (let i = 0; i < sectors; i++) {
                const start = view.getUint32(entry + 148 + 4 * i, true) * sectorSize;
                const count = Math.min(sectorSize, size - i * sectorSize);
                if (!start || start + count > data.length) throw new Error('Invalid GPIF sector');
                file.set(data.subarray(start, start + count), i * sectorSize);
            }
            return decoder.decode(file);
        }
        return '';
    }

    const quarterLengths = new Map(Object.entries({
        Long: 16, DoubleWhole: 8, Whole: 4, Half: 2, Quarter: 1, Eighth: 1/2,
        '16th': 1/4, '32nd': 1/8, '64th': 1/16, '128th': 1/32, '256th': 1/64
    }));

    function rhythmLength(rhythm) {
        const base = quarterLengths.get(rhythm.querySelector('NoteValue').textContent.trim());
        const dots = Number(rhythm.querySelector('AugmentationDot')?.getAttribute('count') || 0);
        let duration = base * (2 - 2 ** -dots);
        for (const tuplet of rhythm.querySelectorAll('PrimaryTuplet, SecondaryTuplet')) {
            duration *= Number(tuplet.getAttribute('den')) / Number(tuplet.getAttribute('num'));
        }
        if (!Number.isFinite(duration) || duration <= 0) throw new Error('Unsupported pickup rhythm');
        return duration;
    }

    function pickupLength(gpif) {
        if (!gpif.includes('<Anacrusis')) return 0;
        const doc = new DOMParser().parseFromString(gpif, 'application/xml');
        if (!doc.querySelector('GPIF > MasterTrack > Anacrusis')) return 0;
        const first = doc.querySelector('GPIF > MasterBars > MasterBar');
        const index = name => new Map(Array.from(doc.querySelectorAll('GPIF > ' + name + 's > ' + name),
            node => [node.getAttribute('id'), node]));
        const bars = index('Bar'), voices = index('Voice'), beats = index('Beat'), rhythms = index('Rhythm');
        const refs = (node, name) => node.querySelector(name).textContent.trim().split(/\s+/).filter(id => id && id !== '-1');
        let longest = 0;
        for (const barId of refs(first, 'Bars')) {
            for (const voiceId of refs(bars.get(barId), 'Voices')) {
                let length = 0;
                for (const beatId of refs(voices.get(voiceId), 'Beats')) {
                    const beat = beats.get(beatId);
                    const grace = beat.querySelector('GraceNotes')?.textContent.trim();
                    if (grace === 'OnBeat' || grace === 'BeforeBeat') continue;
                    const rhythmId = beat.querySelector('Rhythm').getAttribute('ref');
                    length += rhythmLength(rhythms.get(rhythmId));
                }
                longest = Math.max(longest, length);
            }
        }
        const [beatsPerBar, unit] = first.querySelector('Time').textContent.split('/').map(Number);
        return beatsPerBar > 0 && unit > 0 && longest < 4 * beatsPerBar / unit ? longest : 0;
    }

    function trimPadding(measure, quarters) {
        const divisions = Number(measure.querySelector('attributes > divisions')?.textContent);
        const end = Math.round(quarters * divisions);
        if (!(end > 0) || Math.abs(end - quarters * divisions) > 1e-6) return false;
        // Track the original MusicXML cursor even as we shorten/remove events.
        // Backups between voices must rewind only as far as the trimmed cursor.
        let tick = 0;
        let lastNoteStart = 0;
        let furthest = 0;
        for (const event of Array.from(measure.children)) {
            const duration = event.querySelector(':scope > duration');
            if (!duration) continue;
            const value = Number(duration.textContent);
            if (!Number.isSafeInteger(value) || value <= 0) return false;
            const chord = event.querySelector(':scope > chord');
            const start = chord ? lastNoteStart : tick;
            const next = start + (event.localName === 'backup' ? -value : value);
            if (next < 0) return false;
            const kept = Math.abs(Math.min(end, next) - Math.min(end, start));
            if (event.localName === 'note') lastNoteStart = start;
            if (!chord) tick = next;
            furthest = Math.max(furthest, next);
            if (kept === value) continue;
            if (event.localName === 'note') {
                if (!event.querySelector(':scope > rest')) return false;
                if (kept) {
                    // A part resting through the pickup may have one full-bar rest.
                    // MusicXML permits duration-only rests of irregular lengths.
                    event.querySelector('rest').removeAttribute('measure');
                    event.querySelectorAll('type, dot, time-modification').forEach(node => node.remove());
                }
            } else if (!['backup', 'forward'].includes(event.localName)) return false;
            if (kept) duration.textContent = String(kept);
            else event.remove();
        }
        return furthest >= end;
    }

    function readLength(bytes) {
        try {
            return pickupLength(scoreGpif(bytes));
        } catch (error) {
            console.warn('Could not read the GPX pickup', error);
            return 0;
        }
    }

    function restore(xml, quarters) {
        if (!quarters) return xml;
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const parts = doc.querySelectorAll('score-partwise > part');
        if (!parts.length) return xml;
        for (const part of parts) {
            const measures = part.querySelectorAll(':scope > measure');
            if (!measures.length || !trimPadding(measures[0], quarters)) return xml;
            measures[0].setAttribute('implicit', 'yes');
            // Keep measure order and repeat signs. PDF boxes use these positions.
            measures.forEach((measure, i) => {
                if (measure.getAttribute('number') === String(i + 1)) measure.setAttribute('number', String(i));
            });
        }
        return new XMLSerializer().serializeToString(doc);
    }

    return {readLength, restore};
})();
