import {referencePitch} from './pdf-reference-staff.js';
import {locateBeatStrips} from './pdf-beat-placement.js';
import {attackReferenceNotes, timeKey} from './pdf-audiveris.js';
import {xmlBeatStrips} from './pdf-xml-beats.js';

// The live iterator has already advanced by the time the PDF is updated.
// An accompaniment attack may coincide with a tie in the practiced part.
export function printedColumnKind(measure, timestamp, practiced) {
  return printedColumn(measure,timestamp,practiced).kind;
}

// The iterator can stop for the other hand or an ignored part while
// notes at the most recent printed position are still sounding.
export function printedColumn(measure, timestamp, practiced) {
  const local = timestamp - measure.AbsoluteTimestamp.RealValue;
  const column = measure.VerticalSourceStaffEntryContainers?.find(c=>Math.abs(c.Timestamp.RealValue-local)<1e-7);
  let kind = 'rest', duration = 0;
  for (const staff of column?.StaffEntries || []) {
    for (const voice of staff?.VoiceEntries || []) {
      for (const note of voice.Notes) {
        if (note.isRest()) continue;
        if (practiced && !practiced(note)) {
          if (kind === 'rest') kind = 'hidden';
          continue;
        }
        if (isPlaybackOnlyNote(note)) {
          if (kind === 'rest') kind = 'hidden';
          continue;
        }
        duration = Math.max(duration,note.Length?.RealValue || 0);
        if (kind !== 'attack') kind = isRenderableAttackNote(note) ? 'attack' : 'tie';
      }
    }
  }
  return {kind,duration};
}

// Bound a group of rests by the nearest written notes. Don't turn an
// unplaced attack, a hidden subdivision or another voice's rest into silence.
export function restSpan(measure,start) {
  const key = timeKey(start), duration = measure.Duration.RealValue;
  let before, after, until = 0;
  const rests = [];
  for (const column of measure.VerticalSourceStaffEntryContainers || []) {
    const time = column.Timestamp.RealValue, t = timeKey(time/duration);
    let note = false, rest = false;
    for (const staff of column.StaffEntries || []) {
      for (const voice of staff?.VoiceEntries || []) {
        for (const n of voice.Notes) {
          if (n.isRest()) rest = true;
          else {
            note = true;
            until = Math.max(until,time+(n.Length?.RealValue || 0));
          }
        }
      }
    }
    if (note) {
      if (t > key) { after = t; break; }
      before = t;
      rests.length = 0;
    } else if (rest && time+1e-7 >= until) rests.push(t);
  }
  const index = rests.indexOf(key);
  if (index >= 0) return {before,after,index,count:rests.length};
}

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
  if (source && (bar?.staffCount===3 || bar?.tab)) {
    // Cache the same score-wide anchors as the editor. Select the active
    // onsets at playback so changing hands never requires another PDF scan.
    const measure=osmd.Sheet?.SourceMeasures[source-1];
    const references=attackReferenceNotes(measure);
    const attacks=Array.from(references,([t,notes])=>({
      start:t/1e8,span:measure.Duration.RealValue*4,pitches:new Set(notes.map(n=>n.midi))
    }));
    const spots=xmlBeatStrips(box,glyphs,attacks,bar,page);
    return spots && new Map([...references.keys()].map((key,i)=>[key,spots[i]]));
  }
  const written = source && writtenAttacks(source);
  if (!written) return null;
  const {attacks,staffCount} = written;
  const spots = xmlBeatStrips(box,glyphs,attacks,bar,page) ?? locateBeatStrips(page,box,attacks,staffCount);
  return spots && new Map(attacks.map(({start},i) => [timeKey(start),spots[i]]));
}
