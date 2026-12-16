// OSMD 3.0.0 caps individual rests at the active meter, even in a longer cadenza.
// On upgrades compare the native reader first. Retire this workaround if fixed.
// See docs/DEVELOPMENT.md and tests/osmd-duration-cases-browser.cjs.
// Only alter the renderer's input after OSMD has unpacked the original MXL.
function preserveHiddenRestTiming(xml) {
    if (typeof xml !== 'string' || !xml.includes('<backup') ||
        !/<note\b[^>]*\bprint-object\s*=\s*["']no["']/.test(xml)) return xml;
    try {
        return adjustOversizedHiddenRests(xml);
    } catch (error) {
        // Leave malformed or unsupported input to the normal score reader.
        console.warn('Could not check hidden rest timing. Using the original score.',error);
        return xml;
    }
}

function adjustOversizedHiddenRests(xml) {
    const doc = new DOMParser().parseFromString(xml,'application/xml');
    const root = doc.documentElement;
    if (root.nodeName !== 'score-partwise' || root.namespaceURI || doc.querySelector('parsererror')) return xml;
    let changed = false;
    const number = (el,tag) => Number(el.querySelector(tag)?.textContent);
    const positive = value => Number.isSafeInteger(value) && value > 0;

    // Require two independent streams ending at the same extended barline.
    // One must establish the length with music and no overlong rests.
    function candidates(bar, limit) {
        const stream = () => ({length:0,hasPitch:false,oversize:[]});
        const streams = [stream()];
        for (const item of bar.children) {
            const current = streams.at(-1);
            if (!['note','backup','forward'].includes(item.nodeName)) continue;
            if (item.querySelector('chord,grace')) continue;
            const length = number(item,'duration');
            if (!positive(length)) return [];
            if (item.nodeName === 'backup') {
                if (length !== current.length) return []; // partial rewind
                streams.push(stream());
                continue;
            }
            current.length += length;
            if (item.querySelector('pitch')) current.hasPitch = true;
            if (length > limit && item.querySelector('rest')) current.oversize.push(item);
        }
        const span = streams[0].length;
        if (streams.length < 2 || streams.some(s => s.length !== span) ||
            !streams.some(s => s.hasPitch && !s.oversize.length)) return [];
        return streams.flatMap(s => s.oversize).filter(n => {
            if (n.getAttribute('print-object') !== 'no' ||
                n.querySelector('rest[measure="yes"],notations,time-modification,cue,lyric,beam,tie')) return false;
            // Leave terminal spacers alone. Only later entries in this voice
            // can be pulled forward by the cap.
            const voice = n.querySelector('voice')?.textContent.trim();
            if (!voice) return false;
            for (let item = n.nextElementSibling; item && item.nodeName !== 'backup'; item = item.nextElementSibling) {
                if (item.nodeName === 'note' && !item.querySelector('chord,grace') &&
                    item.querySelector('voice')?.textContent.trim() === voice) return true;
            }
            return false;
        });
    }

    for (const part of root.querySelectorAll(':scope > part')) {
        let divisions, beats, unit;
        for (const bar of part.querySelectorAll(':scope > measure')) {
            const attrs = bar.querySelectorAll(':scope > attributes');
            let ambiguous = false;
            for (const attr of attrs) {
                if (attr.querySelector('divisions')) divisions = number(attr,'divisions');
                const time = attr.querySelector('time');
                if (time) {
                    beats = time.hasAttribute('number') || attr.querySelectorAll('time').length !== 1 ||
                        time.querySelectorAll('beats').length !== 1 ? NaN : number(time,'beats');
                    unit = number(time,'beat-type');
                }
                if (attr.matches('note ~ attributes, forward ~ attributes, backup ~ attributes')) ambiguous = true;
            }
            if (ambiguous || ![divisions,beats,unit].every(positive) ||
                !bar.querySelector('backup') || !bar.querySelector('note[print-object="no"] > rest')) continue;
            const limit = 4 * divisions * beats / unit;
            if (!positive(limit)) continue;
            // Retain the original silent onset and use a MusicXML forward
            // for the balance. Do not insert an extra cursor stop.
            const types = ['whole','half','quarter','eighth','16th','32nd','64th'];
            const index = types.findIndex((_,i) => 4 * divisions / 2 ** i <= limit);
            if (index < 0) continue;
            const kept = 4 * divisions / 2 ** index;
            if (!positive(kept)) continue;
            for (const n of candidates(bar,limit)) {
                const duration = n.querySelector('duration');
                const forward = doc.createElement('forward');
                const excess = duration.cloneNode(true);
                excess.textContent = Number(duration.textContent) - kept;
                forward.append(excess);
                for (const field of n.querySelectorAll('voice,staff')) forward.append(field.cloneNode(true));
                duration.textContent = kept;
                const type = n.querySelector('type');
                if (type) type.textContent = types[index];
                for (const dot of n.querySelectorAll('dot')) dot.remove();
                n.after(forward);
                changed = true;
            }
        }
    }
    return changed ? new XMLSerializer().serializeToString(doc) : xml;
}
