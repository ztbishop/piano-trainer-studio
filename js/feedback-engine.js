// feedback-engine.js
// Owns feedback-note anchor resolution, expected-note matching, and overlay placement.
// This file must remain tied to the current stabilized rendered-note geometry behavior.
//
// WARNING:
// - Do not recalculate beam layout here.
// - Do not change OSMD/VexFlow coordinate assumptions casually.
// - Do not “clean up” notehead selection heuristics without targeted regression tests.
// - Keep feedback fixes isolated from playback scheduling and general UI changes.
//
// Fragile cases intentionally preserved here:
// - ornaments / lead-ins / non-note glyph clutter near noteheads
// - side-shifted same-stem chord clusters
// - augmentation dots and dot-like SVG shapes
// - fingering / technical / lyric / annotation rejection
// - cue or hidden notes that should not generate feedback expectations

// ==========================================
// VISUAL LOOPER ENGINE
// ==========================================
let lastRenderedScoreWidth = null;
let cachedImageCursor = null;

// The bundled OSMD cursor re-encodes a one-pixel-high PNG on every update.
// Keep its original bitmap while its paint inputs match. OSMD still positions
// and sizes the live cursor element on every step, including layout changes.
function reuseCursorImage(cursor) {
    if (!cursor?.updateStyle || cursor === cachedImageCursor) return;
    cachedImageCursor = cursor;
    const updateStyle = cursor.updateStyle;
    let previous;
    cursor.updateStyle = function(width, options = this.CursorOptions) {
        const image = this.cursorElement;
        if (previous && options === this.CursorOptions && previous.image === image &&
            previous.width === width && previous.pixels === image.width && previous.src === image.src &&
            previous.type === options.type && previous.color === options.color && previous.alpha === options.alpha) return;
        updateStyle.call(this, width, options);
        previous = { image, width, pixels:image.width, src:image.src, type:options.type, color:options.color, alpha:options.alpha };
    };
}

function scoreRenderWidthChanged() {
    return document.getElementById('osmd-container')?.offsetWidth !== lastRenderedScoreWidth;
}

function refreshExpectedNoteAnchors() {
    function refresh(expected) {
        if (!expected.sourceNotes) return;
        expected.anchors = [...new Set(expected.sourceNotes.map(note => {
            const staffId = expected.sourceStaffIds?.get(note) ?? expected.staffId;
            return GeometryEngine.getNoteAnchor(note, expected.mIdx, staffId - 1);
        }).filter(Boolean))];
        expected.anchor = expected.anchors[0] || null;
    }
    for (const expected of AppState.expectedNotes) {
        refresh(expected);
        if (expected.tabCopy) refresh(expected.tabCopy);
    }
}

function renderScoreAndRefreshGeometry(afterLayout) {
    if (!osmd || !osmd.IsReadyToRender || !osmd.IsReadyToRender()) return;
    refreshRenderedGeometry(engraveScore(), afterLayout);
    // A zoom or resize can turn a visible note into an offscreen one.
    // Practice reflow supplies its own cursor positioning via afterLayout.
    if (!afterLayout && osmd.layoutContainerWidth > lastRenderedScoreWidth && !osmd.cursor?.Hidden) {
        scrollNotationToCursor();
    }
}

// In the PianoXML Musette, OSMD splits an italic phrase and its closing
// parenthesis across lines. Version 3 separates the footer. Change only the display
// label so the original MXL and the identity of saved copies stay intact.
function formatMusetteCredits(width) {
    const sheet = osmd.Sheet;
    if (sheet?.TitleString !== 'Musette in D') return;
    const original = 'BWV Anh 126 (\nAnna Magdelena Bach Notebook\n)\nPublic Domain (PianoXML typeset)';
    const subtitle = 'BWV Anh. 126\nAnna Magdalena Bach Notebook\nPublic Domain (PianoXML typeset)';
    if (sheet.SubtitleString === original || sheet.SubtitleString + '\n' + sheet.CopyrightString === original) {
        sheet.SubtitleString = subtitle;
    } else if (sheet.SubtitleString !== subtitle) return;

    // Fit the longest line and the right-aligned composer in a narrow pane.
    // Use absolute sizes so repeated zoom changes never accumulate spacing.
    const rules = osmd.EngravingRules;
    const scale = Math.min(1, width / (24 * GeometryEngine.unitsToPx * osmd.zoom));
    rules.SheetTitleHeight = 4 * scale;
    rules.SheetSubtitleHeight = 1.5 * scale;
    rules.SheetComposerHeight = 1.8 * scale;
    rules.TitleBottomDistance = 1 + 2 * rules.SheetSubtitleHeight;
}

// OSMD centers long titles even when their ends fall outside the SVG.
// Fit only the rendered title group, keeping its vertical center and the
// original engraving. The viewBox already accounts for zoom and wide rows.
function fitScoreTitle(width) {
    const title = osmd.GraphicSheet?.Title?.SVGNode;
    const page = title?.ownerSVGElement?.viewBox.baseVal;
    if (!page?.width) return;
    // An oversized Auto-fit bar can extend beyond the original page.
    const available = AppState.authoredSystemsActive || osmd.EngravingRules.RenderSingleHorizontalStaffline
        ? page.width : Math.min(page.width, width / osmd.zoom);
    const box = title.getBBox();
    if (!box.width || (box.x >= page.x && box.x + box.width <= page.x + available)) return;

    const scale = Math.min(1, .95 * available / box.width);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    title.setAttribute('transform',
        `translate(${page.x + available / 2} ${y}) scale(${scale}) translate(${-x} ${-y})`);
}

function engraveScore() {
    const restoreCursor = syncAutoBeam();
    const width = document.getElementById('osmd-container')?.offsetWidth;
    formatMusetteCredits(width);
    // Keep playback-only jumps out of OSMD's barline and spacing calculations.
    const jumps = osmd.Sheet?.Repetitions?.length ? getPlaybackEndingJumps(osmd.Sheet) : [];
    // A redraw asks OSMD to update the cursor too. Keep the live Fine stop
    // intact while OSMD walks backwards to find a barline for the display.
    const live = osmd.cursor?.Iterator;
    const stop = live?.EndReached && fineStops.get(live);
    if (stop) {
        const visual = osmd.Sheet.MusicPartManager.getIterator();
        visual.SkipInvisibleNotes = live.SkipInvisibleNotes;
        while (!visual.EndReached && visual.CurrentEnrolledTimestamp.RealValue < stop.enrolledTime) visual.moveToNext();
        osmd.cursor.iterator = visual;
    }
    for (const {back, marker} of jumps) if (back[0] === marker) back.shift();
    try {
        if (osmd.EngravingRules.RenderSingleHorizontalStaffline) osmd.render();
        else renderWrappedScore(width);
        fitScoreTitle(width);
        if (restoreCursor) osmd.cursor.show();
    } finally {
        for (const {back, marker} of jumps) if (!back.includes(marker)) back.unshift(marker);
        if (stop) osmd.cursor.iterator = live;
    }
    return width;
}

function refreshRenderedGeometry(width, afterLayout) {
    reuseCursorImage(osmd.cursor);
    window.InstrumentVisibility?.prepareCursor(osmd);
    lastRenderedScoreWidth = width;
    GeometryEngine.invalidate();
    // Refresh geometry only: rebuilding targets would reset hits and consume reservations.
    refreshExpectedNoteAnchors();
    window.HandPreview?.refresh();
    afterLayout?.();
    renderFeedbackOverlay();
    const live = osmd.cursor?.Iterator;
    const stop = live?.EndReached && fineStops.get(live);
    GeometryEngine.renderMeasureHighlight(AppState.currentExpectedContext?.measureIndex ?? stop?.measureIndex ?? live?.CurrentMeasureIndex);
    GeometryEngine.renderLooper();
    window.CompanionPDF?.refreshRepeatPreview?.();
    if (window.FeedbackDebug?.renderStickyDebug) {
        window.FeedbackDebug.renderStickyDebug();
    }
}

// OSMD's live iterator already points to the next event while a chord is held.
// Use a separate iterator for drawing historical fallback pitches and the sounding
// cursor after a pane reflow. The trainer retains its live iterator and targets.
function resizePracticeNotation(displayTime, { widthOnly = false } = {}) {
    // A horizontal strip's engraving depends on zoom and spacing, not pane width.
    // Keep its SVG and source-note anchors intact when only the viewport changes.
    if (widthOnly && osmd.EngravingRules.RenderSingleHorizontalStaffline) {
        lastRenderedScoreWidth = document.getElementById('osmd-container')?.offsetWidth;
        return;
    }
    const markers = [...AppState.correctFeedbackHistory, ...AppState.releasedIncorrectFeedback,
        ...AppState.activeHeldIncorrectFeedback.values()];
    const staffY = marker => osmd.GraphicSheet.MeasureList[marker.measureIndex]?.[marker.staffIndex]
        ?.PositionAndShape.AbsolutePosition.y * GeometryEngine.unitsToPx;
    const fallbacks = markers.filter(marker => !marker.sourceNote && marker.anchor).map(marker => ({
        marker, time: marker.enrolledTime, offsetY: marker.anchor.y - staffY(marker)
    })).sort((a,b) => a.time - b.time);

    renderScoreAndRefreshGeometry(() => {
        for (const marker of markers) {
            if (marker.sourceNote) marker.anchor = GeometryEngine.getFeedbackAnchor(marker.sourceNote, marker.measureIndex, marker.staffIndex);
        }
        if (!Number.isFinite(displayTime)) return;
        const cursor = osmd.cursor, live = cursor.Iterator;
        if (!fallbacks.length && live.CurrentEnrolledTimestamp.RealValue === displayTime) return;
        let visual = osmd.Sheet.MusicPartManager.getIterator();
        function drawAt(time) {
            if (visual.CurrentEnrolledTimestamp.RealValue > time) visual = osmd.Sheet.MusicPartManager.getIterator();
            visual.SkipInvisibleNotes = live.SkipInvisibleNotes;
            while (!visual.EndReached && visual.CurrentEnrolledTimestamp.RealValue < time) visual.moveToNext();
            cursor.iterator = visual;
            cursor.update();
        }
        try {
            for (const {marker, time, offsetY} of fallbacks) {
                drawAt(time);
                const x = getCursorSvgX(), y = staffY(marker) + offsetY;
                marker.anchor = x != null && Number.isFinite(y) ? {x, y} : null;
            }
            const stop = live.EndReached && fineStops.get(live);
            drawAt(stop?.enrolledTime ?? displayTime);
        } finally {
            cursor.iterator = live;
        }
    });
}

const GeometryEngine = {
    unitsToPx: 10,
    noteAnchorCache: new WeakMap(),
    feedbackAnchorCache: new WeakMap(),
    anchorSources: new WeakMap(),
    measureBoxCache: new Map(),
    displayedMeasure: null,
    measureHighlight: null,
    highlightedTabGroups: [],
    liveFeedbackNodes: new Map(),

    invalidate() {
        this.noteAnchorCache = new WeakMap();
        this.feedbackAnchorCache = new WeakMap();
        this.measureBoxCache.clear();
        this.clearTabHighlight();
        this.measureHighlight?.remove();
        this.measureHighlight = null;
        this.clearSvgFeedback();
        this.clearSvgLooper();
        try { window.FeedbackDebug?.clearNoteheadComparisons?.(); } catch (e) {}
        if (window.FeedbackDebug?.clearSvgDebug) {
            window.FeedbackDebug.clearSvgDebug();
        }
    },

    getSvg() {
        return document.querySelector('#osmd-container svg');
    },

    getSvgViewBox() {
        const svg = this.getSvg();
        return svg?.viewBox?.baseVal || null;
    },

    getSvgClientRect() {
        const svg = this.getSvg();
        return svg ? svg.getBoundingClientRect() : null;
    },

    clientPointToSvg(clientX, clientY) {
        const rect = this.getSvgClientRect();
        const viewBox = this.getSvgViewBox();
        if (!rect || !viewBox || rect.width === 0 || rect.height === 0) return null;

        return {
            x: ((clientX - rect.left) / rect.width) * viewBox.width + viewBox.x,
            y: ((clientY - rect.top) / rect.height) * viewBox.height + viewBox.y
        };
    },

    ensureGroup(id) {
        const svg = this.getSvg();
        if (!svg) return null;

        let group = svg.querySelector(`#${id}`);
        if (!group) {
            group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            group.setAttribute('id', id);
            group.setAttribute('pointer-events', 'none');
            svg.appendChild(group);
        }
        return group;
    },

    getFeedbackGroup() {
        return this.ensureGroup('pt-feedback-group');
    },

    getLooperGroup() {
        return this.ensureGroup('pt-looper-group');
    },

    clearSvgFeedback() {
        this.liveFeedbackNodes.clear();
        const group = this.getSvg()?.querySelector('#pt-feedback-group');
        if (group) group.replaceChildren();
    },

    clearSvgLooper() {
        const group = this.getSvg()?.querySelector('#pt-looper-group');
        if (group) group.replaceChildren();
    },

    makeNoteKey(sourceNote, measureIndex, staffIndex) {
        const voice = sourceNote?.ParentVoiceEntry;
        const timestamp = voice?.Timestamp?.RealValue ?? 'na';
        const halfTone = sourceNote?.halfTone ?? 'na';
        const length = sourceNote?.Length?.RealValue ?? 'na';
        const staffId = sourceNote?.ParentStaff?.id ?? 'na';
        return `${measureIndex}|${staffIndex}|${staffId}|${timestamp}|${halfTone}|${length}`;
    },

    getNoteheadShape(graphicalNote) {
        if (!graphicalNote) return null;

        const directCandidates = [
            graphicalNote.Notehead,
            graphicalNote.notehead,
            graphicalNote.NoteHead,
            graphicalNote.noteHead,
            graphicalNote.GraphicalNotehead,
            graphicalNote.graphicalNotehead,
            graphicalNote.graphicalNoteHead,
            graphicalNote.NoteHeads?.[0],
            graphicalNote.noteHeads?.[0],
            graphicalNote.noteheadShape,
            graphicalNote.NoteheadShape
        ].filter(Boolean);

        for (const candidate of directCandidates) {
            if (candidate?.PositionAndShape?.AbsolutePosition) {
                return candidate.PositionAndShape;
            }
        }

        const mainShape = graphicalNote?.PositionAndShape;
        const mainCenterX = ((mainShape?.AbsolutePosition?.x ?? 0) + ((mainShape?.Size?.width ?? 0) / 2)) * this.unitsToPx;
        const mainCenterY = ((mainShape?.AbsolutePosition?.y ?? 0) + ((mainShape?.Size?.height ?? 0) / 2)) * this.unitsToPx;
        const seen = new WeakSet();
        const compactShapes = [];
        const bannedPathPattern = /(fing|finger|technical|techniq|lyric|text|label|annotation|ornament|artic|dynam|tempo|express|rehears|string|pedal)/i;

        const visit = (node, depth = 0, path = '') => {
            if (!node || typeof node !== 'object' || depth > 4) return;
            if (seen.has(node)) return;
            seen.add(node);

            if (path && bannedPathPattern.test(path)) return;

            const ps = node.PositionAndShape;
            if (ps?.AbsolutePosition && ps?.Size) {
                const wPx = (ps.Size.width ?? 0) * this.unitsToPx;
                const hPx = (ps.Size.height ?? 0) * this.unitsToPx;

                if (wPx >= 3 && wPx <= 22 && hPx >= 3 && hPx <= 18) {
                    compactShapes.push(ps);
                }
            }

            if (Array.isArray(node)) {
                for (let idx = 0; idx < node.length; idx++) {
                    visit(node[idx], depth + 1, `${path}[${idx}]`);
                }
                return;
            }

            for (const key of Object.keys(node)) {
                if (key === 'parent' || key === 'Parent' || key === 'sourceNote') continue;
                const nextPath = path ? `${path}.${key}` : key;
                if (bannedPathPattern.test(nextPath)) continue;
                try {
                    visit(node[key], depth + 1, nextPath);
                } catch (e) {}
            }
        };

        visit(graphicalNote, 0, 'graphicalNote');

        if (compactShapes.length === 0) return null;

        compactShapes.sort((a, b) => {
            const aw = (a.Size?.width ?? 0) * this.unitsToPx;
            const ah = (a.Size?.height ?? 0) * this.unitsToPx;
            const bw = (b.Size?.width ?? 0) * this.unitsToPx;
            const bh = (b.Size?.height ?? 0) * this.unitsToPx;

            const aArea = aw * ah;
            const bArea = bw * bh;

            const aCenterX = (a.AbsolutePosition.x + ((a.Size?.width ?? 0) / 2)) * this.unitsToPx;
            const aCenterY = (a.AbsolutePosition.y + ((a.Size?.height ?? 0) / 2)) * this.unitsToPx;
            const bCenterX = (b.AbsolutePosition.x + ((b.Size?.width ?? 0) / 2)) * this.unitsToPx;
            const bCenterY = (b.AbsolutePosition.y + ((b.Size?.height ?? 0) / 2)) * this.unitsToPx;

            const aAspect = aw / Math.max(ah, 0.001);
            const bAspect = bw / Math.max(bh, 0.001);

            const score = (area, aspect, cx, cy) => {
                const areaPenalty = Math.abs(area - 70);
                const aspectPenalty = Math.abs(aspect - 1.6) * 18;
                const distPenalty = Math.abs(cx - mainCenterX) * 0.65 + Math.abs(cy - mainCenterY) * 0.45;
                return areaPenalty + aspectPenalty + distPenalty;
            };

            return score(aArea, aAspect, aCenterX, aCenterY) - score(bArea, bAspect, bCenterX, bCenterY);
        });

        return compactShapes[0];
    },

    getSvgNoteheadAnchor(graphicalNote, preferredAnchor = null, debugContext = null) {
        if (!graphicalNote?.getSVGGElement) return null;

        let root = null;
        try {
            root = graphicalNote.getSVGGElement();
        } catch (e) {
            root = null;
        }
        if (!root || !root.querySelectorAll) return null;

        const rootBox = (() => {
            try {
                return root.getBBox();
            } catch (e) {
                return null;
            }
        })();

        const rootCenterX = rootBox ? (rootBox.x + rootBox.width / 2) : null;
        const rootCenterY = rootBox ? (rootBox.y + rootBox.height / 2) : null;
        const preferredX = preferredAnchor?.x ?? null;
        const preferredY = preferredAnchor?.y ?? null;

        const nodes = Array.from(root.querySelectorAll('*'));
        const candidates = [];

        for (const node of nodes) {
            if (!node || typeof node.getBBox !== 'function') continue;

            const tag = (node.tagName || '').toLowerCase();
            if (!['path', 'ellipse', 'circle', 'polygon'].includes(tag)) continue;

            let box;
            try {
                box = node.getBBox();
            } catch (e) {
                continue;
            }

            const w = box?.width ?? 0;
            const h = box?.height ?? 0;
            if (w < 3 || w > 24 || h < 3 || h > 18) continue;

            const aspect = w / Math.max(h, 0.001);
            if (aspect < 0.45 || aspect > 3.2) continue;

            const cx = box.x + w / 2;
            const cy = box.y + h / 2;

            const fill = (node.getAttribute('fill') || window.getComputedStyle(node).fill || '').toLowerCase();
            const stroke = (node.getAttribute('stroke') || window.getComputedStyle(node).stroke || '').toLowerCase();

            const filled = fill && fill !== 'none' && fill !== 'transparent' && !fill.includes('rgba(0, 0, 0, 0)');
            const stroked = stroke && stroke !== 'none' && stroke !== 'transparent' && !stroke.includes('rgba(0, 0, 0, 0)');

            // Geometry-only junk rejection:
            // keep fixed17 scoring/fallback intact, but ignore tiny dot-like shapes
            // that sit slightly to the right of the preferred notehead center.
            const dx = preferredX == null ? 0 : Math.abs(cx - preferredX);
            const dy = preferredY == null ? 0 : Math.abs(cy - preferredY);
            const area = w * h;
            const relDx = preferredX == null ? null : (cx - preferredX);
            const relDy = preferredY == null ? null : (cy - preferredY);
            const isTinyDotLike = (w <= 9.5 && h <= 9.5) || area <= 52;
            const isRoundDotLike = aspect >= 0.65 && aspect <= 1.55;
            const isRightSideDotLike = preferredX != null && preferredY != null &&
                relDx >= 2 && relDx <= 18 && Math.abs(relDy) <= 5.6 &&
                isTinyDotLike && isRoundDotLike;
            const isVerticalDotLike = preferredX != null && preferredY != null &&
                Math.abs(relDx) <= 4.6 && Math.abs(relDy) >= 2 && Math.abs(relDy) <= 14 &&
                isTinyDotLike && isRoundDotLike;
            const isDiagonalRightDotLike = preferredX != null && preferredY != null &&
                relDx >= 2 && relDx <= 14 && Math.abs(relDy) >= 2 && Math.abs(relDy) <= 8 &&
                isTinyDotLike && isRoundDotLike;

            if (isRightSideDotLike || isVerticalDotLike || isDiagonalRightDotLike) {
                debugLogAnchorResolution('SVG_NOTEHEAD_REJECT_DOTLIKE', {
                    context: debugContext,
                    preferredAnchor,
                    rejected: {
                        x: cx,
                        y: cy,
                        w,
                        h,
                        area,
                        aspect,
                        dx: relDx,
                        dy: relDy,
                        reason: isRightSideDotLike ? 'right-side-dot' : (isVerticalDotLike ? 'vertical-dot' : 'diagonal-right-dot')
                    }
                });
                continue;
            }

            const areaPenalty = Math.abs(area - 70);
            const aspectPenalty = Math.abs(aspect - 1.6) * 18;
            const centerXPenalty = rootCenterX == null ? 0 : Math.abs(cx - rootCenterX) * 0.25;
            const centerYPenalty = rootCenterY == null ? 0 : Math.abs(cy - rootCenterY) * 0.1;
            const preferredXPenalty = preferredX == null ? 0 : Math.abs(cx - preferredX) * 0.5;
            const preferredYPenalty = preferredY == null ? 0 : Math.abs(cy - preferredY) * 2.8;
            const fillBonus = filled ? -18 : 0;
            const strokePenalty = filled ? 0 : (stroked ? 6 : 10);

            const score = areaPenalty + aspectPenalty + centerXPenalty + centerYPenalty + preferredXPenalty + preferredYPenalty + fillBonus + strokePenalty;
            candidates.push({ node, box, score });
        }

        if (candidates.length === 0) {
            debugLogAnchorResolution('SVG_NOTEHEAD_CANDIDATES_NONE', {
                context: debugContext,
                preferredAnchor
            });
            return null;
        }

        candidates.sort((a, b) => a.score - b.score);

        const selectCandidate = (() => {
            if (preferredX == null && preferredY == null) return candidates[0];

            const annotate = (items) => items.map(c => {
                const cx = c.box.x + (c.box.width / 2);
                const cy = c.box.y + (c.box.height / 2);
                return {
                    entry: c,
                    cx,
                    cy,
                    xDistance: preferredX == null ? 0 : Math.abs(cx - preferredX),
                    yDistance: preferredY == null ? 0 : Math.abs(cy - preferredY)
                };
            });

            const topScore = candidates[0].score;
            const closeScoreCandidates = candidates.filter(c => (c.score - topScore) <= 18);
            const closeScoreAnnotated = annotate(closeScoreCandidates);
            const closeScoreMinCx = closeScoreAnnotated.length ? Math.min(...closeScoreAnnotated.map(item => item.cx)) : null;
            const closeScoreMaxCx = closeScoreAnnotated.length ? Math.max(...closeScoreAnnotated.map(item => item.cx)) : null;
            const closeScoreXSpan = (closeScoreMinCx == null || closeScoreMaxCx == null) ? Infinity : (closeScoreMaxCx - closeScoreMinCx);
            const useChordClusterTieBreak = preferredY != null && closeScoreAnnotated.length > 1 && closeScoreXSpan <= 18;

            const anchorNeighborhood = useChordClusterTieBreak
                ? []
                : annotate(candidates).filter(item => item.xDistance <= 14 && item.yDistance <= 10);

            const geometricPool = useChordClusterTieBreak
                ? closeScoreAnnotated
                : (anchorNeighborhood.length > 0 ? anchorNeighborhood : closeScoreAnnotated);

            if (geometricPool.length <= 1) return geometricPool[0]?.entry || closeScoreCandidates[0] || candidates[0];

            const ranked = geometricPool.sort((a, b) => {
                if (useChordClusterTieBreak) {
                    if (a.yDistance !== b.yDistance) return a.yDistance - b.yDistance;
                    if (a.xDistance !== b.xDistance) return a.xDistance - b.xDistance;
                    return a.entry.score - b.entry.score;
                }
                if (a.xDistance !== b.xDistance) return a.xDistance - b.xDistance;
                if (a.yDistance !== b.yDistance) return a.yDistance - b.yDistance;
                return a.entry.score - b.entry.score;
            });

            const winner = ranked[0]?.entry || candidates[0];
            const logType = useChordClusterTieBreak
                ? 'SVG_NOTEHEAD_CHORD_CLUSTER_TIEBREAK'
                : (anchorNeighborhood.length > 0 ? 'SVG_NOTEHEAD_ANCHOR_NEIGHBORHOOD_TIEBREAK' : 'SVG_NOTEHEAD_X_PROXIMITY_TIEBREAK');

            debugLogAnchorResolution(logType, {
                context: debugContext,
                preferredAnchor,
                topScore,
                sameClusterXSpan: closeScoreXSpan,
                usedAnchorNeighborhood: anchorNeighborhood.length > 0,
                shortlisted: ranked.map(item => ({
                    x: item.cx,
                    y: item.cy,
                    w: item.entry.box.width,
                    h: item.entry.box.height,
                    score: item.entry.score,
                    xDistance: item.xDistance,
                    yDistance: item.yDistance
                })),
                chosen: {
                    x: winner.box.x + (winner.box.width / 2),
                    y: winner.box.y + (winner.box.height / 2),
                    w: winner.box.width,
                    h: winner.box.height,
                    score: winner.score
                }
            });

            return winner;
        })();

        const best = selectCandidate.box;
        const selected = {
            x: best.x + (best.width / 2),
            y: best.y + (best.height / 2)
        };

        debugLogAnchorResolution('SVG_NOTEHEAD_CANDIDATES', {
            context: debugContext,
            preferredAnchor,
            selected,
            candidates: candidates.slice(0, 6).map(c => ({
                x: c.box.x + (c.box.width / 2),
                y: c.box.y + (c.box.height / 2),
                w: c.box.width,
                h: c.box.height,
                score: c.score
            }))
        });

        return selected;
    },

    getSafeFallbackAnchor(graphicalNote, measureIndex, staffIndex) {
        const noteheadShape = this.getNoteheadShape(graphicalNote);
        const shape = noteheadShape || graphicalNote?.PositionAndShape;
        if (!shape?.AbsolutePosition) return null;

        return {
            x: (shape.AbsolutePosition.x + ((shape.Size?.width || 0) / 2)) * this.unitsToPx,
            y: (shape.AbsolutePosition.y + ((shape.Size?.height || 0) / 2)) * this.unitsToPx,
            measureIndex,
            staffIndex
        };
    },

    // VexFlow sorts chord members before engraving. The XML order and the
    // cursor position cannot identify an individual displaced head.
    getIndexedNoteheadAnchor(sourceNote, graphicalNote) {
        try {
            if (!sourceNote || graphicalNote?.sourceNote !== sourceNote || sourceNote.isRest() ||
                isPlaybackOnlyNote(sourceNote)) return null;
            const index = graphicalNote.vfnoteIndex;
            const chord = graphicalNote.vfnote?.[0]?.note_heads;
            if (!Number.isInteger(index) || index < 0 || index !== graphicalNote.vfnote?.[1] ||
                !chord?.[index]) return null;
            const heads = graphicalNote.getNoteheadSVGs?.();
            if (heads?.length !== chord.length) return null;
            const head = heads[index], svg = this.getSvg();
            if (!svg || !head?.isConnected || head.ownerSVGElement !== svg || !svg.contains(head) ||
                !head.classList.contains('vf-notehead')) return null;

            // OSMD can expose a group or a single path, including on a hidden staff.
            for (let node = head; node; node = node.parentElement) {
                const style = window.getComputedStyle(node);
                if (style.display === 'none' || style.visibility === 'hidden' ||
                    style.visibility === 'collapse' || style.opacity === '0') return null;
                if (node === svg) break;
            }
            const box = head.getBBox();
            if (!(box.width > 0 && box.height > 0)) return null;
            const rootMatrix = svg.getScreenCTM(), headMatrix = head.getScreenCTM();
            if (!rootMatrix || !headMatrix) return null;
            const matrix = rootMatrix.inverse().multiply(headMatrix);
            const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
            if (!Number.isFinite(determinant) || determinant === 0) return null;
            const center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2).matrixTransform(matrix);
            return Number.isFinite(center.x) && Number.isFinite(center.y) ? {x:center.x, y:center.y} : null;
        } catch (_) {
            // A missing renderer API or detached SVG must not interrupt input.
            return null;
        }
    },

    // Paint only. The original getNoteAnchor result still governs same-pitch
    // matching and is the fallback when a head cannot be identified safely.
    cacheFeedbackAnchor(sourceNote, graphical, measureIndex, staffIndex, fallback) {
        const center = this.getIndexedNoteheadAnchor(sourceNote, graphical);
        const anchor = center ? {...center, measureIndex, staffIndex} : fallback;
        if (!anchor) return null;
        this.feedbackAnchorCache.set(sourceNote, anchor);
        this.anchorSources.set(anchor, sourceNote);
        return anchor;
    },

    getFeedbackAnchor(sourceNote, measureIndex, staffIndex) {
        const cached = this.feedbackAnchorCache.get(sourceNote);
        if (cached) return cached;
        // Rebuild a historical marker after reflow or enabling feedback mid-chord.
        const graphical = getGraphicalNote(sourceNote, measureIndex, staffIndex);
        return this.cacheFeedbackAnchor(sourceNote, graphical, measureIndex, staffIndex, this.noteAnchorCache.get(sourceNote))
            ?? this.getNoteAnchor(sourceNote, measureIndex, staffIndex);
    },

    getNoteAnchor(sourceNote, measureIndex, staffIndex) {
        if (this.noteAnchorCache.has(sourceNote)) {
            const cached = this.noteAnchorCache.get(sourceNote);
            try {
                if (window.FeedbackDebug?.isDebugEnabled?.()) {
                    window.FeedbackDebug.compareNotehead(sourceNote, getGraphicalNote(sourceNote, measureIndex, staffIndex), measureIndex, staffIndex, cached);
                }
            } catch (e) { /* Observational comparison never controls feedback. */ }
            debugLogAnchorResolution('ANCHOR_CACHE_HIT', {
                note: describeLogicalNoteForDebug(sourceNote, measureIndex, staffIndex),
                anchor: cached ? { x: cached.x, y: cached.y, measureIndex: cached.measureIndex, staffIndex: cached.staffIndex } : null
            });
            return cached;
        }

        const debugContext = {
            note: describeLogicalNoteForDebug(sourceNote, measureIndex, staffIndex),
            noteKey: this.makeNoteKey(sourceNote, measureIndex, staffIndex)
        };

        const graphicalNote = getGraphicalNote(sourceNote, measureIndex, staffIndex);
        if (!graphicalNote) {
            debugLogAnchorResolution('ANCHOR_GRAPHICAL_NOTE_MISSING', debugContext);
            return null;
        }

        let anchor = null;
        let preferredAnchor = null;

        const noteheadShape = this.getNoteheadShape(graphicalNote);
        if (noteheadShape?.AbsolutePosition) {
            preferredAnchor = {
                x: (noteheadShape.AbsolutePosition.x + ((noteheadShape.Size?.width || 0) / 2)) * this.unitsToPx,
                y: (noteheadShape.AbsolutePosition.y + ((noteheadShape.Size?.height || 0) / 2)) * this.unitsToPx,
                measureIndex,
                staffIndex
            };
        } else {
            preferredAnchor = this.getSafeFallbackAnchor(graphicalNote, measureIndex, staffIndex);
        }

        debugLogAnchorResolution('ANCHOR_PREFERRED', {
            ...debugContext,
            graphical: describeGraphicalNoteForDebug(graphicalNote),
            preferredAnchor
        });

        const svgAnchor = this.getSvgNoteheadAnchor(graphicalNote, preferredAnchor, debugContext);
        if (svgAnchor) {
            anchor = {
                x: svgAnchor.x,
                y: svgAnchor.y,
                measureIndex,
                staffIndex
            };
        } else {
            anchor = preferredAnchor;
        }

        debugLogAnchorResolution('ANCHOR_FINAL', {
            ...debugContext,
            preferredAnchor,
            svgAnchor,
            finalAnchor: anchor
        });

        if (anchor) {
            this.noteAnchorCache.set(sourceNote, anchor);
            this.anchorSources.set(anchor, sourceNote);
            // Read the head alongside the existing geometry, before any MIDI
            // input paints circles. Reading after each key forces SVG layout.
            if (AppState.feedbackEnabled) {
                this.cacheFeedbackAnchor(sourceNote, graphicalNote, measureIndex, staffIndex, anchor);
            }
        }
        try {
            if (window.FeedbackDebug?.isDebugEnabled?.()) {
                window.FeedbackDebug.compareNotehead(sourceNote, graphicalNote, measureIndex, staffIndex, anchor);
            }
        } catch (e) { /* Observational comparison never controls feedback. */ }
        return anchor;
    },

    getMeasureBox(measureIndex, staffIndex = 0) {

        const key = `${measureIndex}|${staffIndex}`;
        if (this.measureBoxCache.has(key)) return this.measureBoxCache.get(key);

        const measure = visibleSystemMeasure(measureIndex, staffIndex);
        if (!measure?.ParentStaffLine) return null;

        const sys = measure.ParentStaffLine.ParentMusicSystem;
        let topYUnits = sys.PositionAndShape.AbsolutePosition.y;
        let bottomYUnits = topYUnits + sys.PositionAndShape.Size.height;

        if (sys.StaffLines && sys.StaffLines.length > 0) {
            topYUnits = sys.StaffLines[0].PositionAndShape.AbsolutePosition.y;
            bottomYUnits = sys.StaffLines[sys.StaffLines.length - 1].PositionAndShape.AbsolutePosition.y + 4;
        }

        const paddingUnits = 4;
        const box = {
            x: measure.PositionAndShape.AbsolutePosition.x * this.unitsToPx,
            y: (topYUnits - paddingUnits) * this.unitsToPx,
            width: measure.PositionAndShape.Size.width * this.unitsToPx,
            height: ((bottomYUnits + paddingUnits) - (topYUnits - paddingUnits)) * this.unitsToPx
        };

        this.measureBoxCache.set(key, box);
        return box;
    },

    clearTabHighlight() {
        for (const group of this.highlightedTabGroups) group.classList.remove('pt-highlighted-tab');
        this.highlightedTabGroups.length = 0;
    },

    // Remember the visible bar even when the tint is off. During Wait the
    // playback iterator can already point at the following bar.
    renderMeasureHighlight(index = this.displayedMeasure) {
        if (index === this.displayedMeasure && this.measureHighlight && AppState.measureHighlightEnabled) return;
        this.clearTabHighlight();
        this.displayedMeasure = index;
        const box = AppState.measureHighlightEnabled && Number.isInteger(index) && this.getMeasureBox(index);
        if (!box) {
            this.measureHighlight?.remove();
            this.measureHighlight = null;
            return;
        }
        if (!this.measureHighlight) {
            const svg = this.getSvg();
            if (!svg) return;
            const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            rect.id = 'pt-measure-highlight';
            rect.setAttribute('pointer-events', 'none');
            rect.setAttribute('aria-hidden', 'true');
            rect.setAttribute('fill', 'rgb(61 164 226 / 13%)');
            svg.prepend(rect);
            this.measureHighlight = rect;
        }
        for (const key of ['x', 'y', 'width', 'height']) this.measureHighlight.setAttribute(key, box[key]);
        // Opaque fret backgrounds must match the tint behind the strings.
        for (const measure of osmd.GraphicSheet.MeasureList[index]) {
            if (!measure?.isTabMeasure) continue;
            const group = measure.getSVGGElement?.();
            if (!group) continue;
            group.classList.add('pt-highlighted-tab');
            this.highlightedTabGroups.push(group);
        }
    },

    drawFeedbackMarker(anchor, isCorrect, group = this.getFeedbackGroup()) {
        if (!AppState.feedbackEnabled || !anchor) return;
        if (!group) return;

        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', anchor.x);
        circle.setAttribute('cy', anchor.y);
        circle.setAttribute('r', 4.5);
        circle.setAttribute('fill', isCorrect ? 'rgba(46, 204, 113, 0.55)' : 'rgba(231, 76, 60, 0.55)');
        circle.setAttribute('stroke', isCorrect ? 'rgba(39, 174, 96, 0.9)' : 'rgba(192, 57, 43, 0.9)');
        circle.setAttribute('stroke-width', '1.5');
        group.appendChild(circle);
        return circle;
    },


    drawStoredFeedbackMarker(marker, group) {
        if (!marker?.anchor) return;
        if (osmd.Sheet?.Staves?.[marker.staffIndex]?.ParentInstrument?.Visible === false) return;
        const node = this.drawFeedbackMarker(marker.anchor, !!marker.isCorrect, group);
        if (AppState.isPlaying && node) this.liveFeedbackNodes.set(marker, node);
    },

    removeLiveFeedbackMarker(marker) {
        this.liveFeedbackNodes.get(marker)?.remove();
        this.liveFeedbackNodes.delete(marker);
    },

    renderLooper() {
        this.clearSvgLooper();
        if (!document.getElementById('check-looper').checked || !osmd?.GraphicSheet) return;

        const group = this.getLooperGroup();
        if (!group) return;

        const minIdx = AppState.looper.min - 1;
        const maxIdx = AppState.looper.max - 1;

        for (let i = 0; i < osmd.GraphicSheet.MeasureList.length; i++) {
            const box = this.getMeasureBox(i, 0);
            if (!box) continue;

            if (i < minIdx || i > maxIdx) {
                const shade = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                shade.setAttribute('x', box.x);
                shade.setAttribute('y', box.y);
                shade.setAttribute('width', box.width);
                shade.setAttribute('height', box.height);
                shade.setAttribute('fill', 'rgba(128, 128, 128, 0.35)');
                group.appendChild(shade);
            }

            if (i === minIdx || i === maxIdx) {
                const bracket = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                bracket.setAttribute('x', i === minIdx ? box.x : box.x + box.width - 6);
                bracket.setAttribute('y', box.y);
                bracket.setAttribute('width', 6);
                bracket.setAttribute('height', box.height);
                bracket.setAttribute('fill', '#3498db');
                group.appendChild(bracket);
            }
        }
    }
};

// OSMD keeps the previous staff line on a hidden measure. Using that
// detached line would offset measure shading, loop brackets and click targets.
function visibleSystemMeasure(measureIndex, staffIndex = 0) {
    const row = osmd?.GraphicSheet?.MeasureList?.[measureIndex];
    const visible = measure => measure?.ParentStaffLine && measure.ParentStaff?.isVisible?.() !== false;
    return visible(row?.[staffIndex]) ? row[staffIndex] : row?.find(visible);
}

function renderLooper() {
    GeometryEngine.renderLooper();
    window.CompanionPDF?.loopChanged();
}

function enforceLooperBounds(followStart = false) {
    if (!document.getElementById('check-looper').checked || !osmd.cursor) return;
    
    const minLoop = AppState.looper.min;
    const maxLoop = AppState.looper.max;
    const current = osmd.cursor.Iterator.CurrentMeasureIndex + 1;
    
    if (followStart || current < minLoop || current > maxLoop) {
        AppState.resumePending = false;
        osmd.cursor.reset();
        while (!osmd.cursor.Iterator.EndReached && osmd.cursor.Iterator.CurrentMeasureIndex < minLoop - 1) {
            osmd.cursor.Iterator.moveToNext();
        }
        if (!AppState.isPlaying) syncStepTempo();
        osmd.cursor.update();
        handleAutoScroll(true);
    }
}


// ==========================================
// VISUAL FEEDBACK & AUTO-SCROLL
// ==========================================
function handleAutoScroll(revealPdf = false, revealMeasure = revealPdf, clickedPane = null) {
    const iterator = osmd.cursor?.Iterator;
    // Seeks, resets and loop count-ins can move the cursor outside playback.
    if (!AppState.isPlaying || !AppState.currentExpectedContext || AppState.currentExpectedContext.loopBoundary) {
        GeometryEngine.renderMeasureHighlight(iterator?.CurrentMeasureIndex);
    }
    const splitClick = clickedPane && window.CompanionPDF?.splitReading;
    if (window.CompanionPDF?.position(iterator, revealPdf, splitClick && clickedPane === 'notation')) return;
    scrollNotationToCursor(iterator?.CurrentMeasureIndex, revealMeasure || iterator?.JumpOccurred, splitClick && clickedPane === 'pdf');
}

let lastFullscreenSystem;

function fullscreenSystemTop(area, paneRect, measureIndex, top, bottom, force) {
    if (!document.body.classList.contains('app-fullscreen-active')) {
        lastFullscreenSystem = null;
        return top;
    }

    const system = visibleSystemMeasure(measureIndex)?.ParentStaffLine?.ParentMusicSystem;
    const changedSystem = system !== lastFullscreenSystem;
    lastFullscreenSystem = system;
    // Let the player pan within the current system while both staves remain visible.
    if (!system || (!changedSystem && !force && top >= 0 && bottom <= area.clientHeight)) return top;

    const frame = GeometryEngine.getSvg()?.getScreenCTM();
    if (!frame) return top;
    // The engraved system bounds include section text above the cursor's staves.
    const box = system.PositionAndShape;
    const systemY = (box.AbsolutePosition.y + box.BorderMarginTop) * GeometryEngine.unitsToPx;
    const engravedTop = Math.min(top, frame.f + systemY * frame.d - paneRect.top - area.clientTop);
    return bottom - engravedTop <= area.clientHeight ? engravedTop : top;
}

// OSMD's displayed cursor spans the staves of the current row.
function revealNotationRow(area, paneRect, cursorRect, measureIndex, force) {
    const height = area.clientHeight;
    const staffTop = cursorRect.top - paneRect.top - area.clientTop;
    const bottom = staffTop + cursorRect.height;
    const top = fullscreenSystemTop(area, paneRect, measureIndex, staffTop, bottom, force);
    if (top >= 0 && bottom <= height) return;
    // Keep the player's chosen staff in view when the whole row cannot fit.
    if (cursorRect.height > height && top < height && bottom > 0) return;
    const margin = staffTop >= 0 && bottom <= height ? 12 : height * 0.1;
    const headroom = Math.min(margin, Math.max(0, height - (bottom - top)));
    area.scrollTop += top - headroom;
}

// The cached box changes on a barline or re-engraving. Book mode and
// Single line let the player pan within a measure once it is positioned.
let lastScrollBox;
function scrollNotationToCursor(measureIndex = AppState.currentExpectedContext?.measureIndex ?? osmd.cursor?.Iterator?.CurrentMeasureIndex, force = false, explicitSeek = false) {
    const autoScrollCheckbox = document.getElementById('check-autoscroll');
    if (!explicitSeek && autoScrollCheckbox && !autoScrollCheckbox.checked) return;
    if (!osmd.cursor || !osmd.cursor.cursorElement) return;

    const musicArea = document.getElementById('music-area');
    if (musicArea.inert) return;
    if (osmd.EngravingRules.RenderSingleHorizontalStaffline || AppState.authoredSystemsActive) {
        const box = GeometryEngine.getMeasureBox(measureIndex);
        if (!box || (!force && box === lastScrollBox)) return;
        if (AppState.authoredSystemsActive && lastScrollBox && box.y !== lastScrollBox.y && !musicArea.inert) {
            musicArea.scrollLeft = 0;
        }
        const frame = GeometryEngine.getSvg()?.getScreenCTM();
        if (!frame || !musicArea.clientWidth || musicArea.inert) return;
        lastScrollBox = box;
        const pane = musicArea.getBoundingClientRect();
        const left = frame.e + box.x * frame.a - pane.left - musicArea.clientLeft;
        const width = box.width * frame.a;
        if (left < -1 || left + width > musicArea.clientWidth + 1) {
            // Give the new barline breathing room without clipping a bar that fits.
            const margin = width > musicArea.clientWidth ? 16 : Math.min(16, musicArea.clientWidth - width);
            musicArea.scrollLeft += left - margin;
        }
        if (AppState.authoredSystemsActive) {
            revealNotationRow(musicArea, pane, osmd.cursor.cursorElement.getBoundingClientRect(), measureIndex, force);
            return;
        }
        // Score credits can put the whole staff below a short landscape pane.
        // Leave a manually chosen staff visible when the system is taller than the pane.
        const staffTop = frame.f + box.y * frame.d - pane.top - musicArea.clientTop;
        const bottom = staffTop + box.height * frame.d;
        const top = fullscreenSystemTop(musicArea, pane, measureIndex, staffTop, bottom, force);
        const height = bottom - top;
        if ((top > 1 && bottom > musicArea.clientHeight + 1) || bottom <= 0 ||
            (height <= musicArea.clientHeight && top < -1)) {
            musicArea.scrollTop += top;
        }
        return;
    }
    // Auto-fit follows each note in a wide bar. Bring the clefs back into
    // view at the next system even if its first note is already visible.
    if (osmd.layoutContainerWidth > lastRenderedScoreWidth) {
        const box = GeometryEngine.getMeasureBox(measureIndex);
        if (box && (force || box.y !== lastScrollBox?.y)) musicArea.scrollLeft = 0;
        lastScrollBox = box;
    }
    const cursorEl = osmd.cursor.cursorElement;

    const musicAreaRect = musicArea.getBoundingClientRect();
    const cursorRect = cursorEl.getBoundingClientRect();

    const left = cursorRect.left - musicAreaRect.left;
    if (left < 0 || left + cursorRect.width > musicArea.clientWidth) {
        musicArea.scrollLeft += left - Math.min(20, musicArea.clientWidth / 10);
    }

    revealNotationRow(musicArea, musicAreaRect, cursorRect, measureIndex, force);
}

function getGraphicalNote(logicalNote, mIdx, staffIdx) {
    try {
        if (!osmd.GraphicSheet || !osmd.GraphicSheet.MeasureList) return null;
        const measure = osmd.GraphicSheet.MeasureList[mIdx][staffIdx];
        if (!measure || !measure.staffEntries) return null;

        const debugCandidates = [];

        for (let i = 0; i < measure.staffEntries.length; i++) {
            const se = measure.staffEntries[i];
            if (!se.graphicalVoiceEntries) continue;
            for (let j = 0; j < se.graphicalVoiceEntries.length; j++) {
                const gve = se.graphicalVoiceEntries[j];
                if (!gve.notes) continue;
                for (let k = 0; k < gve.notes.length; k++) {
                    const gn = gve.notes[k];
                    const src = gn?.sourceNote;
                    if (src) {
                        debugCandidates.push({
                            isExact: src === logicalNote,
                            sameHalfTone: src?.halfTone === logicalNote?.halfTone,
                            sameTimestamp: (src?.ParentVoiceEntry?.Timestamp?.RealValue ?? null) === (logicalNote?.ParentVoiceEntry?.Timestamp?.RealValue ?? null),
                            sameLength: (src?.Length?.RealValue ?? null) === (logicalNote?.Length?.RealValue ?? null),
                            ...describeGraphicalNoteForDebug(gn)
                        });
                    }
                    if (gn.sourceNote === logicalNote) {
                        debugLogAnchorResolution('GRAPHICAL_NOTE_MATCH', {
                            target: describeLogicalNoteForDebug(logicalNote, mIdx, staffIdx),
                            chosen: describeGraphicalNoteForDebug(gn),
                            nearby: debugCandidates
                                .filter(c => c.sameHalfTone || c.sameTimestamp || c.isExact)
                                .slice(0, 12)
                        });
                        return gn;
                    }
                }
            }
        }

        debugLogAnchorResolution('GRAPHICAL_NOTE_MISS', {
            target: describeLogicalNoteForDebug(logicalNote, mIdx, staffIdx),
            nearby: debugCandidates
                .filter(c => c.sameHalfTone || c.sameTimestamp)
                .slice(0, 12)
        });
    } catch(e) { console.error("Error finding graphical note:", e); }
    return null;
}

function getFeedbackContextKey(measureIndex = null, timestamp = null) {
    return `${Number.isFinite(measureIndex) ? measureIndex : 'na'}|${Number.isFinite(timestamp) ? timestamp : 'na'}`;
}

function getCurrentFeedbackContext() {
    const measureIndex = AppState.currentExpectedContext?.measureIndex ?? osmd?.cursor?.Iterator?.CurrentMeasureIndex ?? null;
    const timestamp = AppState.currentExpectedContext?.timestamp ?? osmd?.cursor?.Iterator?.currentTimeStamp?.RealValue ?? null;
    return {
        measureIndex,
        timestamp,
        key: getFeedbackContextKey(measureIndex, timestamp)
    };
}

// Read score-position instructions, not playback traversal history: seeking/repeats
// must resolve the same clef, including changes within a measure and at its end.
function getFeedbackClef(measureIndex, staffIndex, absoluteTimestamp) {
    const measures = osmd?.Sheet?.SourceMeasures;
    if (!measures?.[measureIndex]) return null;
    const lastClef = entry => (entry?.Instructions || []).slice().reverse().find(instruction =>
        Number.isFinite(instruction.ClefType) && Number.isFinite(instruction.Line));
    for (let index = measureIndex; index >= 0; index--) {
        const measure = measures[index];
        if (index < measureIndex) {
            const endClef = lastClef(measure.LastInstructionsStaffEntries?.[staffIndex]);
            if (endClef) return endClef;
        }
        const entries = measure.VerticalSourceStaffEntryContainers || [];
        const relativeTime = Number.isFinite(absoluteTimestamp)
            ? absoluteTimestamp - measure.AbsoluteTimestamp.RealValue : 0;
        for (let entryIndex = entries.length - 1; entryIndex >= 0; entryIndex--) {
            const container = entries[entryIndex];
            if (index === measureIndex && container.Timestamp.RealValue > relativeTime + 1e-9) continue;
            const clef = lastClef(container.StaffEntries?.[staffIndex]);
            if (clef) return clef;
        }
        const startClef = lastClef(measure.FirstInstructionsStaffEntries?.[staffIndex]);
        if (startClef) return startClef;
    }
    return null;
}

function getFeedbackClefTopStep(clef) {
    if (!clef || clef.Line < 1 || clef.Line > 5) return null;
    const types = opensheetmusicdisplay.ClefEnum;
    // Diatonic MIDI-octave steps at the clef's reference line: G4, F3, C4.
    const reference = { [types.G]: 32, [types.F]: 24, [types.C]: 28 }[clef.ClefType];
    if (reference == null) return null; // Preserve legacy fallback for unpitched/unknown clefs.
    return reference + (5 - clef.Line) * 2 + (clef.OctaveOffset || 0) * 7;
}

function feedbackStaffIndex(midi, targetStaffId, measureIndex) {
    const hand = midi >= 60 ? AppState.hands.right : AppState.hands.left;
    const index = Math.max(0, (Number(targetStaffId ?? hand ?? AppState.hands.right) || 1) - 1);
    return osmd?.GraphicSheet?.MeasureList?.[measureIndex]?.[index] ? index : 0;
}

function resolveFeedbackAnchor(midi, targetStaffId, forceMIdx = null, anchorOrExactY = null) {
    if (anchorOrExactY && typeof anchorOrExactY === 'object' && anchorOrExactY.x != null && anchorOrExactY.y != null) {
        return { x: anchorOrExactY.x, y: anchorOrExactY.y };
    }

    let anchor = null;

    if (osmd?.cursor?.cursorElement) {
        const cursorRect = osmd.cursor.cursorElement.getBoundingClientRect();
        const cursorCenter = GeometryEngine.clientPointToSvg(
            cursorRect.left + (cursorRect.width / 2),
            cursorRect.top + (cursorRect.height / 2)
        );

        if (cursorCenter) {
            let yPos = null;

            if (typeof anchorOrExactY === 'number') {
                yPos = anchorOrExactY;
            } else {
                const mIdx = forceMIdx !== null ? forceMIdx : osmd.cursor.Iterator.CurrentMeasureIndex;
                const staffIdx = feedbackStaffIndex(midi, targetStaffId, mIdx);
                const staffMeasures = osmd?.GraphicSheet?.MeasureList?.[mIdx];
                const staffMeasure = staffMeasures?.[staffIdx];
                if (!staffMeasure?.PositionAndShape?.AbsolutePosition) return null;
                const staffTopY = staffMeasure.PositionAndShape.AbsolutePosition.y * 10;
                const context = getCurrentFeedbackContext();
                const timestamp = context.measureIndex === mIdx ? context.timestamp
                    : osmd.cursor.Iterator.CurrentMeasureIndex === mIdx ? osmd.cursor.Iterator.currentTimeStamp?.RealValue
                    : osmd.Sheet?.SourceMeasures?.[mIdx]?.AbsoluteTimestamp?.RealValue;
                const clefTopStep = getFeedbackClefTopStep(getFeedbackClef(mIdx, staffIdx, timestamp));

                const pitchMap = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
                const step = (Math.floor(midi / 12) - 1) * 7 + pitchMap[midi % 12];
                const fallbackAnchor = clefTopStep ?? ((staffIdx === 0) ? 38 : 26);
                yPos = staffTopY + (fallbackAnchor - step) * 5;
            }

            anchor = { x: cursorCenter.x, y: yPos };
        }
    }

    return anchor;
}

function finishFeedbackBeat() {
    for (const marker of AppState.activeHeldIncorrectFeedback.values()) {
        AppState.releasedIncorrectFeedback.push(marker);
    }
    AppState.activeHeldIncorrectFeedback.clear();
    AppState.correctFeedbackHistory.forEach(marker => GeometryEngine.removeLiveFeedbackMarker(marker));
    AppState.correctFeedbackHistory.length = 0;
}

function renderFeedbackOverlay({ newBeat = false, iterator } = {}) {
    if (newBeat) finishFeedbackBeat();
    const wrong = AppState.releasedIncorrectFeedback;
    const measureWindow = AppState.feedbackMeasureWindow;
    if (iterator) {
        const measure = iterator.CurrentMeasureIndex;
        GeometryEngine.renderMeasureHighlight(measure);
        const time = iterator.CurrentEnrolledTimestamp?.RealValue;
        // A one-bar repeat starts another visit at the same printed measure.
        if (!measureWindow || measureWindow.measure !== measure || (iterator.JumpOccurred && measureWindow.visitStart !== time)) {
            if (measureWindow) {
                for (let i = measureWindow.previousStart; i < measureWindow.currentStart; i++) {
                    GeometryEngine.removeLiveFeedbackMarker(wrong[i]);
                }
            }
            AppState.feedbackMeasureWindow = {
                measure, visitStart:time,
                previousStart:measureWindow?.currentStart ?? 0, currentStart:wrong.length
            };
        }
        return;
    }

    GeometryEngine.clearSvgFeedback();
    if (!AppState.feedbackEnabled) return;

    if (AppState.isPlaying) {
        AppState.correctFeedbackHistory.forEach(marker => GeometryEngine.drawStoredFeedbackMarker(marker));
    }
    const start = AppState.isPlaying ? measureWindow?.previousStart ?? 0 : 0;
    const batch = start < wrong.length ? document.createDocumentFragment() : undefined;
    for (let i = start; i < wrong.length; i++) {
        GeometryEngine.drawStoredFeedbackMarker(wrong[i], batch);
    }
    if (batch) GeometryEngine.getFeedbackGroup()?.appendChild(batch);
    AppState.activeHeldIncorrectFeedback.forEach(marker => GeometryEngine.drawStoredFeedbackMarker(marker));
}

function registerHeldIncorrectFeedback(midi, targetStaffId, forceMIdx = null, anchorOrExactY = null) {
    if (!AppState.feedbackEnabled) return;

    const context = getCurrentFeedbackContext();
    const anchor = resolveFeedbackAnchor(midi, targetStaffId, forceMIdx ?? context.measureIndex, anchorOrExactY);
    if (!anchor) return;

    releaseHeldIncorrectFeedback(midi);
    const marker = {
        midi,
        staffId: targetStaffId,
        anchor,
        isCorrect: false,
        measureIndex: context.measureIndex,
        staffIndex: feedbackStaffIndex(midi, targetStaffId, context.measureIndex),
        enrolledTime: AppState.currentExpectedContext?.enrolledTime ?? osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue,
        timestamp: context.timestamp,
        contextKey: context.key
    };
    AppState.activeHeldIncorrectFeedback.set(midi, marker);
    GeometryEngine.drawStoredFeedbackMarker(marker);
    window.FeedbackDebug?.pushStickyDebugFrame?.({
        kind: 'feedback',
        measureIndex: forceMIdx,
        notes: [{
            midi,
            staffId: targetStaffId,
            anchor,
            hit: false,
            kind: 'feedback'
        }]
    });
}

function releaseHeldIncorrectFeedback(midi) {
    const marker = AppState.activeHeldIncorrectFeedback.get(midi);
    if (!marker) return;

    AppState.activeHeldIncorrectFeedback.delete(midi);
    AppState.releasedIncorrectFeedback.push(marker);
}

function drawFeedbackNote(midi, isCorrect, targetStaffId, forceMIdx = null, anchorOrExactY = null) {
    if (!AppState.feedbackEnabled) return;

    const anchor = resolveFeedbackAnchor(midi, targetStaffId, forceMIdx, anchorOrExactY);
    if (!anchor) return;

    const context = getCurrentFeedbackContext();
    const marker = {
        midi,
        staffId: targetStaffId,
        anchor,
        isCorrect: !!isCorrect,
        measureIndex: forceMIdx,
        staffIndex: feedbackStaffIndex(midi, targetStaffId, forceMIdx),
        sourceNote: GeometryEngine.anchorSources.get(anchorOrExactY),
        enrolledTime: AppState.currentExpectedContext?.enrolledTime ?? osmd.cursor.Iterator.CurrentEnrolledTimestamp.RealValue,
        timestamp: context.timestamp,
        contextKey: getFeedbackContextKey(forceMIdx, context.timestamp)
    };

    if (isCorrect) {
        AppState.correctFeedbackHistory.push(marker);
    } else {
        AppState.releasedIncorrectFeedback.push(marker);
    }

    GeometryEngine.drawStoredFeedbackMarker(marker);
    window.FeedbackDebug?.pushStickyDebugFrame?.({
        kind: 'feedback',
        measureIndex: forceMIdx,
        notes: [{
            midi,
            staffId: targetStaffId,
            anchor,
            hit: isCorrect,
            kind: 'feedback'
        }]
    });
}

// A single hit can paint several distinct noteheads, even on different staves.
function drawExpectedNoteFeedback(expected, isCorrect, measureIndex = expected.mIdx) {
    if (!AppState.feedbackEnabled) return;
    const printed = expected.sourceNotes?.map(note => {
        const staff = expected.sourceStaffIds?.get(note) ?? expected.staffId;
        return GeometryEngine.getFeedbackAnchor(note, measureIndex, staff - 1);
    }).filter(Boolean);
    // A missing member must not add a cursor marker beside a valid head.
    const anchors = printed?.length ? printed : expected.anchors?.length ? expected.anchors : [expected.anchor];
    const painted = new Set();
    for (const anchor of anchors) {
        const key = anchor ? `${anchor.x}|${anchor.y}` : 'fallback';
        if (painted.has(key)) continue; // Shared glyph: avoid stacking marker opacity.
        painted.add(key);
        const staffId = anchor?.staffIndex != null ? anchor.staffIndex + 1 : expected.staffId;
        drawFeedbackNote(expected.midi, isCorrect, staffId, measureIndex, anchor);
    }
    if (expected.tabCopy) drawExpectedNoteFeedback(expected.tabCopy, isCorrect, measureIndex);
}

function getCursorSvgX() {
    if (!osmd?.cursor?.cursorElement) return null;
    const rect = osmd.cursor.cursorElement.getBoundingClientRect();
    const p = GeometryEngine.clientPointToSvg(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
    return p ? p.x : null;
}

function findExpectedMatchForMidi(midi) {
    const candidates = AppState.expectedNotes.filter(n => n.midi === midi && !n.hit);
    if (AppState.debugMatchLogs) {
        debugLogEvent('MATCH_CANDIDATES', {
            midi,
            count: candidates.length,
            candidates: candidates.map(n => ({
                midi: n.midi,
                staffId: n.staffId,
                mIdx: n.mIdx,
                hit: n.hit,
                anchor: n.anchor ? { x: n.anchor.x, y: n.anchor.y } : null
            }))
        });
    }
    if (candidates.length === 0) return null;
    if (candidates.length === 1) {
        if (AppState.debugMatchLogs) {
            debugLogEvent('MATCH_CHOSEN', {
                midi,
                reason: 'single-candidate',
                chosen: {
                    staffId: candidates[0].staffId,
                    mIdx: candidates[0].mIdx,
                    anchor: candidates[0].anchor ? { x: candidates[0].anchor.x, y: candidates[0].anchor.y } : null
                }
            });
        }
        return candidates[0];
    }

    const cursorX = getCursorSvgX();
    if (cursorX == null) {
        if (AppState.debugMatchLogs) {
            debugLogEvent('MATCH_CHOSEN', {
                midi,
                reason: 'no-cursor-x',
                chosen: {
                    staffId: candidates[0].staffId,
                    mIdx: candidates[0].mIdx,
                    anchor: candidates[0].anchor ? { x: candidates[0].anchor.x, y: candidates[0].anchor.y } : null
                }
            });
        }
        return candidates[0];
    }

    const chosen = candidates
        .slice()
        .sort((a, b) => {
            const ax = a.anchor?.x ?? cursorX;
            const bx = b.anchor?.x ?? cursorX;
            return Math.abs(ax - cursorX) - Math.abs(bx - cursorX);
        })[0];

    if (AppState.debugMatchLogs) {
        debugLogEvent('MATCH_CHOSEN', {
            midi,
            reason: 'closest-to-cursor-x',
            cursorX,
            chosen: {
                staffId: chosen.staffId,
                mIdx: chosen.mIdx,
                anchor: chosen.anchor ? { x: chosen.anchor.x, y: chosen.anchor.y } : null
            }
        });
    }

    return chosen;
}

//editing function buildexpectednotefromentries to let playback ring through tied notes//
function getCombinedTieLength(note) {
    if (!note) return 0;

    let total = 0;
    let current = note;
    const seen = new Set();

    while (current && !seen.has(current)) {
        seen.add(current);

        if (current.Length && typeof current.Length.RealValue === 'number') {
            total += current.Length.RealValue;
        }

        const tie = ScoreTies.get(current);
        if (!tie) break;

        // OSMD shares one ordered Notes array across the entire chain. Picking
        // any different note jumps back to the start after the second segment.
        const index = tie.Notes?.indexOf(current) ?? -1;
        const next =
            (index >= 0 ? tie.Notes[index + 1] : null) ||
            tie.NextNote ||
            tie.nextNote ||
            null;

        if (!next) break;

        // Only combine true same-pitch ties
        if (next.halfTone !== current.halfTone) break;

        current = next;
    }

    return total || (note.Length?.RealValue ?? 0);
}

// OSMD stores <notehead>none</notehead> as a Notehead object. A missing
// shape is a normal default head, not an explicit request to hide it.
function hasHiddenNotehead(note) {
    const head = note.Notehead;
    return note.PrintObject === false || head === 'none' ||
        (head?.Shape != null && head.Shape === globalThis.opensheetmusicdisplay?.NoteHeadShape?.NONE);
}

function isHiddenOrCueNote(note) {
    return hasHiddenNotehead(note) || note.IsCueNote === true || note.isCueNote === true;
}

function isPlaybackOnlyNote(note) {
    return note.IsGraceNote === true || isHiddenOrCueNote(note);
}

function buildExpectedNotesFromEntries(entries, currentMeasureIdx, currentTimestamp = null) {
    AppState.expectedNotes = [];
    AppState.visualNotesToStart = [];
    AppState.outOfRangeCurrentNotes = [];

    const mergedExpected = new Map();
    const mergedVisuals = new Map();
    const mergedOutOfRange = new Map();

    entries.forEach(e => e.Notes.forEach(n => {
        const sid = getResolvedStaffAssignmentIdFromNote(n);
        const handRole = HandAssignment.roleForNote(n);
        const isRH = handRole === 'right';
        const isLH = handRole === 'left';
        const isPracticingThisHand = (isRH && AppState.practice.right) || (isLH && AppState.practice.left);

        if (isPracticingThisHand && !isPlaybackOnlyNote(n)) {
                if (!n.isRest()) {
                    const tie = ScoreTies.get(n);
                    const isTieContinuation = tie && tie.StartNote !== n;

                    if (!isTieContinuation) {
                        const midi = n.halfTone + 12;
                        const key = `${sid}|${handRole}|${midi}`;

                        if (!isMidiInPlayerRange(midi)) {
                            if (!mergedOutOfRange.has(key)) {
                                mergedOutOfRange.set(key, { midi, staffId: sid, handRole, mIdx: currentMeasureIdx });
                            }
                            return;
                        }

                        const combinedLength = (tie && tie.StartNote === n)
                            ? getCombinedTieLength(n)
                            : n.Length.RealValue;

                        const noteDurationSeconds = (combinedLength * 4) * (60 / (AppState.baseBpm * AppState.speedPercent));
                        const durationMs = noteDurationSeconds * 1000;

                        let visualDurationMs = durationMs * 0.85;
                        let visualEndTimestamp = null;
                        if (AppState.mode === 'wait' && Number.isFinite(currentTimestamp)) {
                            visualEndTimestamp = currentTimestamp + (combinedLength * 0.85);
                        }

                        const staffIdx = sid - 1;
                        const anchor = GeometryEngine.getNoteAnchor(n, currentMeasureIdx, staffIdx);

                        const existingExpected = mergedExpected.get(key);
                        if (!existingExpected) {
                            mergedExpected.set(key, { midi, staffId: sid, handRole, hit: false, mIdx: currentMeasureIdx, anchor, anchors: anchor ? [anchor] : [], sourceNotes: [n] });
                        } else {
                            debugLogAnchorResolution('EXPECTED_NOTE_DEDUPE_COLLISION', {
                                key,
                                currentMeasureIdx,
                                incoming: {
                                    midi,
                                    staffId: sid, handRole,
                                    anchor: anchor ? { x: anchor.x, y: anchor.y } : null,
                                    note: describeLogicalNoteForDebug(n, currentMeasureIdx, staffIdx)
                                },
                                existing: {
                                    midi: existingExpected.midi,
                                    staffId: existingExpected.staffId,
                                    anchor: existingExpected.anchor ? { x: existingExpected.anchor.x, y: existingExpected.anchor.y } : null
                                }
                            });
                            if (!existingExpected.sourceNotes.includes(n)) existingExpected.sourceNotes.push(n);
                            if (anchor && !existingExpected.anchors.includes(anchor)) existingExpected.anchors.push(anchor);
                            if (!existingExpected.anchor && anchor) {
                                existingExpected.anchor = anchor;
                            }
                        }

                        const existingVisual = mergedVisuals.get(key);
                        if (!existingVisual) {
                            mergedVisuals.set(key, {
                                midi,
                                staffId: sid, handRole,
                                durationMs: visualDurationMs,
                                endTimestamp: visualEndTimestamp,
                                mIdx: currentMeasureIdx
                            });
                        } else {
                            existingVisual.durationMs = Math.max(existingVisual.durationMs, visualDurationMs);
                            if (Number.isFinite(visualEndTimestamp)) {
                                existingVisual.endTimestamp = Number.isFinite(existingVisual.endTimestamp)
                                    ? Math.max(existingVisual.endTimestamp, visualEndTimestamp)
                                    : visualEndTimestamp;
                            }
                        }
                    }
                }
        }
    }));

    // Merge only after hand filtering. Either hand can still practice a shared
    // pitch alone. Retain every original note for resume, ornaments and feedback.
    HandAssignment.mergePracticeUnisons?.(mergedExpected, (target, other) => {
        if (target.staffId !== other.staffId) {
            target.sourceStaffIds ??= new Map();
            for (const note of other.sourceNotes) target.sourceStaffIds.set(note, other.staffId);
        }
        target.sourceNotes.push(...other.sourceNotes);
        target.anchors.push(...other.anchors);
        target.anchor ??= other.anchor;
    }, (note, tab) => { note.tabCopy = tab; });
    HandAssignment.mergePracticeUnisons?.(mergedVisuals, (note, other) => {
        note.durationMs = Math.max(note.durationMs, other.durationMs);
        if (Number.isFinite(other.endTimestamp)) note.endTimestamp = Math.max(note.endTimestamp, other.endTimestamp);
    });
    HandAssignment.mergePracticeUnisons?.(mergedOutOfRange);
    AppState.expectedNotes = Array.from(mergedExpected.values());
    AppState.visualNotesToStart = Array.from(mergedVisuals.values());
    AppState.outOfRangeCurrentNotes = Array.from(mergedOutOfRange.values());
    AppState.realtimeWrongPressInCurrentContext = false;

    let creditedEarlyInput = false;
    AppState.expectedNotes.forEach(expected => {
        const reservation = AppState.earlyGraceReservations.get(expected.midi);
        if (!reservation) return;
        if (reservation.measureIndex !== currentMeasureIdx || reservation.timestamp !== currentTimestamp) return;

        const isStillHeld = AppState.pressedKeys.has(expected.midi);
        const canCarryTap = !!reservation.allowTapCarry;
        if (!isStillHeld && !canCarryTap) return;

        // The preview's staff may now be part of a shared piano or TAB target.
        const staff = reservation.staffId;
        if (staff != null && expected.staffId !== staff) {
            const preferred = AppState.expectedNotes.find(n => n.midi === expected.midi &&
                (n.staffId === staff || n.tabCopy?.staffId === staff ||
                 n.sourceNotes.some(note => n.sourceStaffIds?.get(note) === staff)));
            if (preferred && preferred !== expected) return;
        }

        // Consume this press before another independent target can claim it.
        AppState.earlyGraceReservations.delete(expected.midi);
        creditedEarlyInput = true;
        expected.hit = true;
        if (Number.isFinite(reservation.followAttackMs)) expected.followAttackMs = reservation.followAttackMs;
        if (isStillHeld) {
            AppState.heldCorrectNotes.set(expected.midi, expected.staffId);
            AppState.preExpectedHeldNotes.add(expected.midi);
        }
        drawExpectedNoteFeedback(expected, true, currentMeasureIdx);
        AppState.score.correct++;
        globalThis.PracticeHistory?.input(reservation.inputSource);
    });

    if (AppState.earlyGraceReservations.size > 0) {
        for (const [midi, reservation] of AppState.earlyGraceReservations.entries()) {
            const isPastTarget = reservation.measureIndex < currentMeasureIdx || (
                reservation.measureIndex === currentMeasureIdx && reservation.timestamp < currentTimestamp
            );
            const isCurrentTargetWithoutExpected = reservation.measureIndex === currentMeasureIdx
                && reservation.timestamp === currentTimestamp
                && !AppState.expectedNotes.some(expected => expected.midi === midi);

            if (isPastTarget || isCurrentTargetWithoutExpected) {
                AppState.earlyGraceReservations.delete(midi);
            }
        }
    }

    if (creditedEarlyInput) {
        updateScoreDisplay();
    }

    window.FeedbackDebug?.pushStickyDebugFrame?.({
        kind: 'expected',
        measureIndex: currentMeasureIdx,
        timestamp: osmd?.cursor?.Iterator?.currentTimeStamp?.RealValue ?? null,
        notes: AppState.expectedNotes.map(n => ({
            midi: n.midi,
            staffId: n.staffId,
            anchor: n.anchor,
            hit: n.hit,
            kind: 'expected'
        }))
    });

    debugLogEvent('EXPECTED_NOTES_BUILT', {
        measureIndex: currentMeasureIdx,
        count: AppState.expectedNotes.length,
        outOfRangeCount: AppState.outOfRangeCurrentNotes.length,
        expected: AppState.expectedNotes.map(n => ({
            midi: n.midi,
            staffId: n.staffId,
            mIdx: n.mIdx,
            hit: n.hit,
            anchor: n.anchor ? { x: n.anchor.x, y: n.anchor.y } : null
        })),
        outOfRange: AppState.outOfRangeCurrentNotes.map(n => ({
            midi: n.midi,
            staffId: n.staffId,
            mIdx: n.mIdx
        })),
        visuals: AppState.visualNotesToStart.map(n => ({
            midi: n.midi,
            staffId: n.staffId,
            durationMs: n.durationMs,
            mIdx: n.mIdx
        }))
    });
}

const MAX_QUEUED_MIDI_AGE_MS = 200;
function creditQueuedRealtimeAttack(midi, eventTime) {
    const group = AppState.previousRealtimeGroup;
    if (!group || eventTime <= 0 || eventTime < group.start || eventTime >= group.end) return false;
    const age = performance.now() - eventTime;
    if (age < 0 || age > MAX_QUEUED_MIDI_AGE_MS) return false;
    const matches = group.notes.filter(n => n.midi === midi);
    // Keep normal matching when separate staff/hand targets share a pitch.
    if (matches.length !== 1) return false;
    const target = matches[0];
    if (target.hit && target.recoveredAt !== eventTime) return false;
    AppState.heldCorrectNotes.set(midi, target.staffId);
    if (target.hit) return true;

    target.hit = true;
    target.recoveredAt = eventTime;
    AppState.score.wrong--;
    AppState.score.correct++;
    globalThis.PracticeHistory?.misses(group.measureIndex, -1);
    globalThis.PracticeHistory?.input('midi');
    for (const marker of target.missedMarkers || []) {
        const index = AppState.releasedIncorrectFeedback.lastIndexOf(marker);
        if (index >= 0) {
            AppState.releasedIncorrectFeedback.splice(index, 1);
            GeometryEngine.removeLiveFeedbackMarker(marker);
            const measureWindow = AppState.feedbackMeasureWindow;
            if (measureWindow && index < measureWindow.currentStart) measureWindow.currentStart--;
            if (measureWindow && index < measureWindow.previousStart) measureWindow.previousStart--;
        }
    }
    group.refreshPdf?.();
    updateScoreDisplay();
    return true;
}

function processMissedNotes() {
    const refreshPdf = globalThis.CompanionPDF?.finishBeat(AppState.expectedNotes);
    const context = AppState.currentExpectedContext;
    const realtime = AppState.mode === 'realtime' && Number.isFinite(context?.inputEnd);
    const closedAt = realtime ? Math.min(context.inputEnd, performance.now()) : null;
    let missedCount = 0;
    const suppressMissedVisuals = AppState.mode === 'realtime' && AppState.realtimeWrongPressInCurrentContext;

    AppState.expectedNotes.forEach(n => {
        if (!n.hit) {
            if (!suppressMissedVisuals) {
                const first = realtime ? AppState.releasedIncorrectFeedback.length : 0;
                drawExpectedNoteFeedback(n, false);
                if (realtime && AppState.releasedIncorrectFeedback.length > first) {
                    n.missedMarkers = AppState.releasedIncorrectFeedback.slice(first);
                }
            }
            AppState.score.wrong++;
            missedCount++;
        }
    });

    if (realtime) {
        AppState.previousRealtimeGroup = missedCount ? {
            start: context.inputStart, end: closedAt, notes: AppState.expectedNotes, refreshPdf,
            measureIndex: context.measureIndex
        } : null;
    }
    if (missedCount > 0) {
        globalThis.PracticeHistory?.misses(context?.measureIndex, missedCount);
        updateScoreDisplay();
    }
}



