import type { Project } from '../core/types';
import { getScale, scalePitch, fromJianpu } from '../core/theory';

export { barTicks, beatTicks } from '../core/theory';

/**
 * The pitch for a typed degree 1..7. It is the numbered-notation digit, so in a minor key "3"
 * gives the minor third. Digits a pentatonic scale lacks fall back to the major-scale tone.
 */
export function fromScaleDigit(digit: number, octave: number, project: Pick<Project, 'tonic' | 'scaleId'>): number {
  const scale = getScale(project.scaleId);
  const index = scale.degrees.findIndex((d) => Number(d.replace(/\D/g, '')) === digit);
  if (index >= 0) return scalePitch(index + octave * scale.steps.length, project.tonic, project.scaleId);
  return fromJianpu({ digit, accidental: 0, octave }, project.tonic);
}

/** In the drum grid the seven note keys hit the seven most useful drums. */
export function drumForDigit(digit: number): number {
  return [36, 38, 42, 46, 45, 48, 49][digit - 1] ?? 36;
}
