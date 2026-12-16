// Loaded only by the isolated comparison iframe. No audit code runs in practice.
import {fixture} from './fixtures/notation.mjs';
import {scoreVisits, sourceMeasureLabels} from '../../js/pdf-visits.js';

const fixtures = [
    'feedback-noteheads.musicxml', 'beam-contours.musicxml', 'voice-layers.mxl',
    'clef-crossings.musicxml', 'tied-phrases.musicxml', 'expressive-unison.musicxml',
    'accidentals-and-dots.musicxml'
];
let scores = [];

// Use the shared printed-attack filter regardless of current hand or keyboard range.
// Walk written sources, including columns the playback iterator can skip entirely.
function* writtenNotes() {
    const seen = new Set();
    for (const [bar, measure] of osmd.Sheet.SourceMeasures.entries()) {
        for (const column of measure.VerticalSourceStaffEntryContainers) {
            for (const staff of column.StaffEntries) {
                for (const voice of staff?.VoiceEntries || []) {
                    for (const [index, note] of voice.Notes.entries()) {
                        if (seen.has(note)) continue;
                        seen.add(note);
                        yield {bar, note, index};
                    }
                }
            }
        }
    }
}

function exclusion(note) {
    if (note.isRest()) return 'rest';
    if (note.IsGraceNote) return 'grace';
    if (hasHiddenNotehead(note)) return 'hidden';
    if (isHiddenOrCueNote(note)) return 'cue';
    return 'tie-continuation';
}

function inspectors() {
    // Reuse both resolvers with independent caches. Never replace methods on
    // the actual engine, write its anchor cache or overflow the live Debug trace.
    const engine = Object.create(GeometryEngine);
    engine.noteAnchorCache = new WeakMap();
    engine.feedbackAnchorCache = new WeakMap();
    engine.anchorSources = new WeakMap();
    engine.getSvgNoteheadAnchor = function (...args) {
        const result = GeometryEngine.getSvgNoteheadAnchor.apply(this, args);
        if (!result) this.matchFallback = 'no-svg-candidate';
        return result;
    };
    // Observe the result on the private receiver. Equal centers alone cannot
    // tell an indexed hit from a fallback to a correct matching anchor.
    const indexed = typeof engine.getFeedbackAnchor === 'function';
    if (indexed) engine.getIndexedNoteheadAnchor = function (...args) {
        const result = GeometryEngine.getIndexedNoteheadAnchor.apply(this, args);
        this.indexedHit = !!result;
        return result;
    };
    const debug = Object.create(FeedbackDebug);
    debug.clearNoteheadComparisons();
    debug.isDebugEnabled = () => true;
    debug.debugLogAnchorResolution = () => {};
    return (note, bar, staff) => {
        engine.matchFallback = null;
        engine.indexedHit = false;
        const graphical = getGraphicalNote(note, bar, staff - 1);
        const match = engine.getNoteAnchor(note, bar, staff - 1);
        const anchor = indexed ? engine.getFeedbackAnchor(note, bar, staff - 1) : match;
        const comparison = debug.compareNotehead(note, graphical, bar, staff - 1, anchor);
        const {headIndex, headCount, currentAnchor, directAnchor, delta, status} = comparison;
        const reason = !graphical ? 'graphical-note-missing' :
            comparison.reason || (status === 'current-unavailable' ? status : null);
        const matchAnchor = match ? {x: match.x, y: match.y} : null;
        let displayShift = null;
        if (matchAnchor && currentAnchor) {
            const x = currentAnchor.x - matchAnchor.x, y = currentAnchor.y - matchAnchor.y;
            displayShift = {x, y, distance: Math.hypot(x, y)};
        }
        return {
            headIndex, headCount, currentAnchor, matchAnchor, displayShift, directAnchor, delta, status, reason,
            matchFallback: engine.matchFallback,
            fallback: indexed ? (engine.indexedHit ? null : reason || 'indexed-head-rejected') : engine.matchFallback
        };
    };
}

// A repeat contributes another visit to a written source, never another head.
function inspect() {
    if (FeedbackDebug.isDebugEnabled() || AppState.isPlaying) throw Error('Pause and turn off Debug before scanning.');
    const bars = osmd.Sheet.SourceMeasures;
    const labels = sourceMeasureLabels(AppState.currentScoreOriginalData, bars);
    const visits = bars.map(() => []);
    scoreVisits(osmd.Sheet, osmd.cursor.Iterator.SkipInvisibleNotes).forEach(({measure, pass}, i) => {
        visits[measure - 1].push({visit: i + 1, pass});
    });
    const counts = {eligible: 0, compared: 0, different: 0, unavailable: 0, excluded: 0, shifted: 0, fallback: 0};
    const reasons = {}, fallbackReasons = {}, rows = [];
    const compare = inspectors();
    for (const {bar, note, index} of writtenNotes()) {
        const staff = getResolvedStaffAssignmentIdFromNote(note);
        const entry = note.ParentVoiceEntry;
        const row = {
            source: rows.length, measure: bar + 1, printed: labels[bar], visits: visits[bar],
            staff, part: osmd.Sheet.Staves[staff - 1]?.ParentInstrument?.IdString ?? null,
            voice: entry?.ParentVoice?.VoiceId ?? null, onset: entry?.Timestamp?.RealValue ?? null,
            chordIndex: index, midi: note.isRest() ? null : note.halfTone + 12
        };
        if (!isRenderableAttackNote(note)) {
            counts.excluded++;
            row.status = 'excluded';
            row.reason = exclusion(note);
        } else {
            counts.eligible++;
            Object.assign(row, compare(note, bar, staff));
            if (row.displayShift?.distance > 1) counts.shifted++;
            if (row.fallback) {
                counts.fallback++;
                fallbackReasons[row.fallback] = (fallbackReasons[row.fallback] || 0) + 1;
            }
            if (row.delta) {
                counts.compared++;
                if (row.status === 'different') counts.different++;
            } else counts.unavailable++;
        }
        if (row.reason) reasons[row.reason] = (reasons[row.reason] || 0) + 1;
        rows.push(row);
    }
    return {
        renderer: osmd.Version, width: innerWidth, paneWidth: lastRenderedScoreWidth, zoom: osmd.zoom * 100,
        placement: typeof GeometryEngine.getFeedbackAnchor === 'function' ? 'indexed' : 'legacy',
        layout: notationLayout.value, spacing: noteSpacing.value, counts, reasons, fallbackReasons, rows
    };
}

async function open(score) {
    document.getElementById('btn-help-close').click();
    FeedbackDebug.setDebugEnabled(false, {logChange: false});
    await loadScoreIntoApp(score.rawData, {...score, notifyOnError: false});
    if (AppState.currentScoreData !== score.rawData) throw Error('Score source changed during load');
}

async function sourceHash(rawData) {
    if (!crypto.subtle) return null;
    const bytes = typeof rawData === 'string' ? new TextEncoder().encode(rawData) : rawData;
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

async function scan(files = []) {
    scores = files.length
        ? await Promise.all(Array.from(files, readScoreFile))
        : [...await Promise.all(fixtures.map(fixture)), ...await ScoreLibrary.getDemoScores()];
    const results = [];
    for (const score of scores) {
        const {title, fileName} = score;
        try {
            await open(score);
            results.push({title, fileName, sha256: await sourceHash(score.rawData), ...inspect()});
        } catch (error) {
            results.push({title, fileName, error: error.message, rows: []});
        }
    }
    return results;
}

// A preview has no pending practice target. Restore its one observation when
// re-enabling Debug, but never carry coordinates into a different engraving.
const selections = new WeakMap();
function restorePreview() {
    const item = selections.get(GeometryEngine.getSvg());
    if (!item || !FeedbackDebug.isDebugEnabled() || AppState.isPlaying) return;
    const {note, bar, staff, row, green} = item;
    FeedbackDebug.compareNotehead(note, getGraphicalNote(note, bar, staff - 1), bar, staff - 1, row.currentAnchor);
    FeedbackDebug.renderStickyDebug();
    if (green) GeometryEngine.drawFeedbackMarker(row.currentAnchor, true, FeedbackDebug.getDebugGroup());
}
document.getElementById('check-debug').addEventListener('change', restorePreview);

async function preview(scoreIndex, rowIndex, green = false) {
    // Reload and measure from the current engraving, even after a layout change.
    await open(scores[scoreIndex]);
    const {note, bar} = Array.from(writtenNotes())[rowIndex];
    if (!isRenderableAttackNote(note)) throw Error('This source has no feedback target.');
    const staff = getResolvedStaffAssignmentIdFromNote(note);
    const row = inspectors()(note, bar, staff);
    FeedbackDebug.setDebugEnabled(true, {logChange: false});
    FeedbackDebug.clearNoteheadComparisons();
    selections.set(GeometryEngine.getSvg(), {note, bar, staff, row, green});
    restorePreview();
    const anchor = row.directAnchor || row.currentAnchor;
    if (!anchor) return {row, center: null};
    const svg = GeometryEngine.getSvg(), area = document.getElementById('music-area');
    const center = () => new DOMPoint(anchor.x, anchor.y).matrixTransform(svg.getScreenCTM());
    const rect = area.getBoundingClientRect(), client = center();
    area.scrollBy({left: client.x - rect.left - rect.width / 2, top: client.y - rect.top - rect.height / 2, behavior: 'instant'});
    const {x, y} = center();
    return {row, center: {x, y}};
}

window.NoteheadAudit = {scan, inspect, preview};
