import {referencePitch} from './pdf-reference-staff.js';
import {locateBeatStrips} from './pdf-beat-placement.js';
import {timeKey} from './pdf-audiveris.js';
import {xmlBeatStrips} from './pdf-xml-beats.js';

// Each box may be visited repeatedly. If different written measures share it,
// stay with the time-based guide rather than borrowing another visit's pitches.
export function printedSources(mapping, visits) {
  const sources = new Map();
  mapping.forEach((number,i) => {
    const source = visits[i]?.measure;
    if (number != null) sources.set(number, !sources.has(number) || sources.get(number) === source ? source : null);
  });
  return sources;
}

// Work in written staff order. Practice hand selection and voice ownership
// must never move an expected pitch onto the other printed staff.
export function writtenAttacks(number) {
  const index = number - 1, measure = osmd.Sheet?.SourceMeasures[index];
  if (!measure?.Duration?.RealValue) return null;
  const attacks = [], top = [];
  let staffCount;
  for (const column of measure.VerticalSourceStaffEntryContainers || []) {
    const entries = column.StaffEntries;
    staffCount ??= entries.length;
    if (entries.length !== staffCount || staffCount > 2) return null;
    const notes = [];
    for (let staff=0; staff<staffCount; staff++) {
      const entry = entries[staff];
      if (!entry) continue;
      if (entry.Instructions?.some(i => Number.isFinite(i.ClefType))) top[staff] = undefined;
      const pitches = new Set();
      for (const voice of entry.VoiceEntries || []) {
        for (const note of voice.Notes) {
          if (!isRenderableAttackNote(note)) continue;
          const pitch = referencePitch(note);
          if (top[staff] == null) {
            const timestamp = measure.AbsoluteTimestamp.RealValue + column.Timestamp.RealValue;
            top[staff] = getFeedbackClefTopStep(getFeedbackClef(index,staff,timestamp));
          }
          if (!pitch || top[staff] == null) return null;
          const step = pitch.step - top[staff] + 8;
          if (!pitches.has(step)) notes.push({staff, step});
          pitches.add(step);
        }
      }
    }
    if (notes.length) attacks.push({start:column.Timestamp.RealValue / measure.Duration.RealValue,notes});
  }
  return {attacks,staffCount};
}

export function printedBeats(page, box, source, glyphs, bar) {
  const written = source && writtenAttacks(source);
  if (!written) return null;
  const {attacks,staffCount} = written;
  const spots = xmlBeatStrips(box,glyphs,attacks,bar,page) ?? locateBeatStrips(page,box,attacks,staffCount);
  return spots && new Map(attacks.map(({start},i) => [timeKey(start),spots[i]]));
}
