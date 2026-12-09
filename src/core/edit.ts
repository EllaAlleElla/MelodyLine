import { type Note, type Project, uid } from './types';
import { barTicks, beatTicks, inScale, scaleIndex, scalePitch } from './theory';

export type AlignMode = 'none' | 'beat' | 'bar';

export function alignUnit(mode: AlignMode, p: Pick<Project, 'timeSig'>): number {
  if (mode === 'bar') return barTicks(p.timeSig);
  if (mode === 'beat') return beatTicks(p.timeSig);
  return 1;
}

export function ceilTo(value: number, unit: number): number {
  return Math.ceil(value / unit - 1e-9) * unit;
}

export function floorTo(value: number, unit: number): number {
  return Math.floor(value / unit + 1e-9) * unit;
}

export function bounds(notes: Note[]): { start: number; end: number; low: number; high: number } {
  let start = Infinity;
  let end = 0;
  let low = Infinity;
  let high = -Infinity;
  for (const n of notes) {
    start = Math.min(start, n.start);
    end = Math.max(end, n.start + n.duration);
    low = Math.min(low, n.pitch);
    high = Math.max(high, n.pitch);
  }
  return { start: notes.length ? start : 0, end, low, high };
}

export interface Clip {
  /** Notes with start relative to the clip's anchor. */
  notes: Note[];
  /** Length from the anchor to the end of the last note. */
  length: number;
}

/**
 * Build a clip. The anchor is the start of the alignment cell holding the first note,
 * so an off-beat phrase keeps its off-beat feel when pasted.
 */
export function makeClip(notes: Note[], align: AlignMode, p: Pick<Project, 'timeSig'>): Clip {
  const b = bounds(notes);
  const anchor = align === 'none' ? b.start : floorTo(b.start, alignUnit(align, p));
  return {
    notes: notes.map((n) => ({ ...n, start: n.start - anchor })),
    length: b.end - anchor,
  };
}

/** Paste `times` copies one after another, each starting on an alignment boundary. */
export function pasteClip(
  clip: Clip,
  at: number,
  times: number,
  align: AlignMode,
  p: Pick<Project, 'timeSig'>,
): { notes: Note[]; end: number } {
  const unit = alignUnit(align, p);
  const first = ceilTo(at, unit);
  const stride = ceilTo(clip.length, unit);
  const out: Note[] = [];
  for (let i = 0; i < times; i++) {
    for (const n of clip.notes) out.push({ ...n, id: uid(), start: first + i * stride + n.start });
  }
  return { notes: out, end: first + times * stride };
}

/** Shift pitches by whole scale steps (what a vertical drag does in the scale view). */
export function shiftByScale(pitch: number, steps: number, tonic: number, scaleId: string): number {
  if (steps === 0) return pitch;
  let { index, offset } = scaleIndex(pitch, tonic, scaleId);
  if (!inScale(pitch, tonic, scaleId)) {
    // A chromatic note first lands on the neighbouring scale tone in the drag direction.
    offset = 0;
    if (steps < 0) index += 1;
  }
  return clampPitch(scalePitch(index + steps, tonic, scaleId) + offset);
}

export function clampPitch(p: number): number {
  return Math.max(12, Math.min(120, p));
}
