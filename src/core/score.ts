/** Turns free-form piano-roll notes into measure-based voices that notation exporters can use. */
import { PPQ, type Note, type Project } from './types';
import { barTicks } from './theory';

export interface Segment {
  /** Absolute start tick. */
  start: number;
  duration: number;
  /** Empty for a rest. Sorted high to low. */
  notes: Note[];
  /** Continues into the following segment (split at a barline or beat). */
  tie: boolean;
  /** Continues from the previous segment. */
  tied: boolean;
}

export interface Piece extends Segment {
  /** Underline count: 1 = eighth, 2 = sixteenth, 3 = thirty-second. */
  underlines: number;
  dot: boolean;
  /** Extra quarter-note dashes after the digit. */
  dashes: number;
  triplet: boolean;
}

export interface Voice {
  measures: Piece[][];
}

/** Snap loosely played timing to a 32nd or triplet grid. */
export function quantize(tick: number): number {
  const straight = Math.round(tick / 60) * 60;
  const triplet = Math.round(tick / 80) * 80;
  return Math.abs(straight - tick) <= Math.abs(triplet - tick) ? straight : triplet;
}

interface Event {
  start: number;
  end: number;
  notes: Note[];
}

export function splitVoices(notes: Note[]): Event[][] {
  const events = new Map<string, Event>();
  for (const n of notes) {
    const start = quantize(n.start);
    const end = Math.max(start + 60, quantize(n.start + n.duration));
    const key = `${start}:${end}`;
    const ev = events.get(key);
    if (ev) ev.notes.push(n);
    else events.set(key, { start, end, notes: [n] });
  }
  const sorted = [...events.values()].sort(
    (a, b) => a.start - b.start || Math.max(...b.notes.map((n) => n.pitch)) - Math.max(...a.notes.map((n) => n.pitch)),
  );
  const voices: Event[][] = [];
  for (const ev of sorted) {
    ev.notes.sort((a, b) => b.pitch - a.pitch);
    const voice = voices.find((v) => v[v.length - 1].end <= ev.start);
    if (voice) voice.push(ev);
    else voices.push([ev]);
  }
  return voices;
}

const TABLE: { ticks: number; underlines: number; dot: boolean; triplet: boolean }[] = [
  { ticks: 360, underlines: 1, dot: true, triplet: false },
  { ticks: 320, underlines: 0, dot: false, triplet: true },
  { ticks: 240, underlines: 1, dot: false, triplet: false },
  { ticks: 180, underlines: 2, dot: true, triplet: false },
  { ticks: 160, underlines: 1, dot: false, triplet: true },
  { ticks: 120, underlines: 2, dot: false, triplet: false },
  { ticks: 90, underlines: 3, dot: true, triplet: false },
  { ticks: 80, underlines: 2, dot: false, triplet: true },
  { ticks: 60, underlines: 3, dot: false, triplet: false },
];

/** Split one segment (already inside a single bar) into values that can be written down. */
export function notate(seg: Segment, barStart: number): Piece[] {
  const out: Piece[] = [];
  let pos = seg.start - barStart;
  let left = seg.duration;
  const rest = seg.notes.length === 0;
  while (left >= 60) {
    const intoBeat = pos % PPQ;
    let ticks = 0;
    let underlines = 0;
    let dot = false;
    let dashes = 0;
    let triplet = false;
    if (intoBeat === 0 && left >= PPQ) {
      if (rest) ticks = PPQ;
      else if (left === PPQ * 1.5) {
        ticks = left;
        dot = true;
      } else {
        const quarters = Math.floor(left / PPQ);
        ticks = quarters * PPQ;
        dashes = quarters - 1;
      }
    } else {
      const room = intoBeat === 0 ? left : Math.min(left, PPQ - intoBeat);
      const hit = TABLE.find((t) => t.ticks <= room) ?? TABLE[TABLE.length - 1];
      ({ ticks, underlines, dot, triplet } = hit);
    }
    out.push({
      start: barStart + pos, duration: ticks, notes: seg.notes,
      tie: !rest, tied: !rest && (out.length > 0 || seg.tied),
      underlines, dot, dashes, triplet,
    });
    pos += ticks;
    left -= ticks;
  }
  if (out.length) out[out.length - 1].tie = seg.tie;
  return out;
}

export function measureCount(project: Project, notes: Note[] = project.notes): number {
  const end = notes.reduce((m, n) => Math.max(m, quantize(n.start + n.duration)), 0);
  return Math.max(1, Math.ceil(end / barTicks(project.timeSig)));
}

export function buildVoices(project: Project, notes: Note[], measures = measureCount(project)): Voice[] {
  const bar = barTicks(project.timeSig);
  const voices = splitVoices(notes);
  if (!voices.length) voices.push([]);
  return voices.map((events) => {
    const out: Piece[][] = Array.from({ length: measures }, () => []);
    const add = (start: number, end: number, ns: Note[]) => {
      let at = start;
      while (at < end) {
        const m = Math.floor(at / bar);
        if (m >= measures) return;
        const barStart = m * bar;
        const stop = Math.min(end, barStart + bar);
        const seg: Segment = {
          start: at, duration: stop - at, notes: ns,
          tie: ns.length > 0 && stop < end, tied: ns.length > 0 && at > start,
        };
        out[m].push(...notate(seg, barStart));
        at = stop;
      }
    };
    let cursor = 0;
    for (const ev of events) {
      if (ev.start > cursor) add(cursor, ev.start, []);
      add(ev.start, ev.end, ev.notes);
      cursor = ev.end;
    }
    if (cursor < measures * bar) add(cursor, measures * bar, []);
    return { measures: out };
  });
}
