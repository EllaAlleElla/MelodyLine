import { PPQ, type TimeSignature } from './types';

export interface ScaleDef {
  id: string;
  zh: string;
  en: string;
  /** Semitones above the tonic, ascending. */
  steps: number[];
  /** Numbered-notation spelling of each step, relative to the major scale on the tonic. */
  degrees: string[];
  descZh: string;
  descEn: string;
}

export const SCALES: ScaleDef[] = [
  {
    id: 'major', zh: '大调', en: 'Major (Ionian)',
    steps: [0, 2, 4, 5, 7, 9, 11], degrees: ['1', '2', '3', '4', '5', '6', '7'],
    descZh: '明亮、稳定，流行歌最常用。新手首选。', descEn: 'Bright and stable. The usual first choice.',
  },
  {
    id: 'minor', zh: '自然小调', en: 'Natural Minor (Aeolian)',
    steps: [0, 2, 3, 5, 7, 8, 10], degrees: ['1', '2', '♭3', '4', '5', '♭6', '♭7'],
    descZh: '忧伤、抒情。', descEn: 'Sad and lyrical.',
  },
  {
    id: 'harmonicMinor', zh: '和声小调', en: 'Harmonic Minor',
    steps: [0, 2, 3, 5, 7, 8, 11], degrees: ['1', '2', '♭3', '4', '5', '♭6', '7'],
    descZh: '小调里升高第七音，带异域感。', descEn: 'Minor with a raised 7th; exotic tension.',
  },
  {
    id: 'melodicMinor', zh: '旋律小调（上行）', en: 'Melodic Minor (ascending)',
    steps: [0, 2, 3, 5, 7, 9, 11], degrees: ['1', '2', '♭3', '4', '5', '6', '7'],
    descZh: '升高第六、七音，旋律更顺滑。', descEn: 'Raised 6th and 7th for smoother lines.',
  },
  {
    id: 'pentMajor', zh: '五声大调（宫调式）', en: 'Major Pentatonic',
    steps: [0, 2, 4, 7, 9], degrees: ['1', '2', '3', '5', '6'],
    descZh: '中国风，怎么按都好听。', descEn: 'Folk/Chinese flavour; hard to sound wrong.',
  },
  {
    id: 'pentMinor', zh: '五声小调（羽调式）', en: 'Minor Pentatonic',
    steps: [0, 3, 5, 7, 10], degrees: ['1', '♭3', '4', '5', '♭7'],
    descZh: '古风、摇滚即兴常用。', descEn: 'Common in rock solos and folk tunes.',
  },
  {
    id: 'shang', zh: '商调式', en: 'Shang (Chinese)',
    steps: [0, 2, 5, 7, 10], degrees: ['1', '2', '4', '5', '♭7'],
    descZh: '以“商”为主音的民族调式。', descEn: 'Chinese pentatonic mode on the 2nd degree.',
  },
  {
    id: 'jue', zh: '角调式', en: 'Jue (Chinese)',
    steps: [0, 3, 5, 8, 10], degrees: ['1', '♭3', '4', '♭6', '♭7'],
    descZh: '以“角”为主音的民族调式。', descEn: 'Chinese pentatonic mode on the 3rd degree.',
  },
  {
    id: 'zhi', zh: '徵调式', en: 'Zhi (Chinese)',
    steps: [0, 2, 5, 7, 9], degrees: ['1', '2', '4', '5', '6'],
    descZh: '以“徵”为主音，民歌常见。', descEn: 'Chinese pentatonic mode on the 5th degree.',
  },
  {
    id: 'dorian', zh: '多利亚调式', en: 'Dorian',
    steps: [0, 2, 3, 5, 7, 9, 10], degrees: ['1', '2', '♭3', '4', '5', '6', '♭7'],
    descZh: '偏亮的小调色彩。', descEn: 'A brighter minor.',
  },
  {
    id: 'phrygian', zh: '弗里几亚调式', en: 'Phrygian',
    steps: [0, 1, 3, 5, 7, 8, 10], degrees: ['1', '♭2', '♭3', '4', '5', '♭6', '♭7'],
    descZh: '暗沉、西班牙风味。', descEn: 'Dark, Spanish flavour.',
  },
  {
    id: 'lydian', zh: '利底亚调式', en: 'Lydian',
    steps: [0, 2, 4, 6, 7, 9, 11], degrees: ['1', '2', '3', '♯4', '5', '6', '7'],
    descZh: '梦幻、漂浮感。', descEn: 'Dreamy and floating.',
  },
  {
    id: 'mixolydian', zh: '混合利底亚调式', en: 'Mixolydian',
    steps: [0, 2, 4, 5, 7, 9, 10], degrees: ['1', '2', '3', '4', '5', '6', '♭7'],
    descZh: '大调加一点布鲁斯味。', descEn: 'Major with a bluesy 7th.',
  },
  {
    id: 'locrian', zh: '洛克里亚调式', en: 'Locrian',
    steps: [0, 1, 3, 5, 6, 8, 10], degrees: ['1', '♭2', '♭3', '4', '♭5', '♭6', '♭7'],
    descZh: '很不稳定，少用。', descEn: 'Very unstable; rarely used.',
  },
  {
    id: 'blues', zh: '布鲁斯音阶', en: 'Blues',
    steps: [0, 3, 5, 6, 7, 10], degrees: ['1', '♭3', '4', '♭5', '5', '♭7'],
    descZh: '蓝调味道十足。', descEn: 'Instant blues.',
  },
];

export function getScale(id: string): ScaleDef {
  return SCALES.find((s) => s.id === id) ?? SCALES[0];
}

export const TONIC_NAMES = ['C', '♯C/♭D', 'D', '♭E', 'E', 'F', '♯F/♭G', 'G', '♭A', 'A', '♭B', 'B'];
export const TONIC_SHORT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export function noteName(midi: number, flat = false): string {
  return `${(flat ? FLAT_NAMES : SHARP_NAMES)[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** Letter name that agrees with the numbered spelling: ♭7 in C is B♭, not A♯. */
export function spellPitch(pitch: number, tonic: number, scaleId: string): string {
  const { accidental } = toJianpu(pitch, tonic, scaleId);
  const { steps } = getScale(scaleId);
  const relativeMajor = (tonic + (steps.includes(3) && !steps.includes(4) ? 3 : 0)) % 12;
  const flatKey = [1, 3, 5, 8, 10].includes(relativeMajor);
  return noteName(pitch, accidental < 0 || (accidental === 0 && flatKey));
}

/** MIDI number of the middle-register "1" (do) for a tonic. Keeps do between F#3 and F4. */
export function doPitch(tonic: number): number {
  return tonic <= 5 ? 60 + tonic : 48 + tonic;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const SOLFEGE = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];

export interface Jianpu {
  /** 1..7 */
  digit: number;
  /** -1 flat, 0 natural, 1 sharp */
  accidental: number;
  /** Octave dots: positive above, negative below. */
  octave: number;
}

/** Spell a pitch in numbered notation, preferring the spelling the current scale uses. */
export function toJianpu(pitch: number, tonic: number, scaleId = 'major'): Jianpu {
  const rel = pitch - doPitch(tonic);
  const octave = Math.floor(rel / 12);
  const semi = rel - octave * 12;
  const natural = MAJOR.indexOf(semi);
  if (natural >= 0) return { digit: natural + 1, accidental: 0, octave };
  const scale = getScale(scaleId);
  const idx = scale.steps.indexOf(semi);
  if (idx >= 0) {
    const text = scale.degrees[idx];
    const digit = Number(text.replace(/\D/g, ''));
    return { digit, accidental: text.startsWith('♭') ? -1 : 1, octave };
  }
  // Outside the scale: ♯1 ♭3 ♯4 ♭6 ♭7 are the customary spellings.
  const map: Record<number, [number, number]> = { 1: [1, 1], 3: [3, -1], 6: [4, 1], 8: [6, -1], 10: [7, -1] };
  const [digit, accidental] = map[semi];
  return { digit, accidental, octave };
}

export function fromJianpu(j: Jianpu, tonic: number): number {
  return doPitch(tonic) + j.octave * 12 + MAJOR[j.digit - 1] + j.accidental;
}

export function accidentalSign(a: number): string {
  return a > 0 ? '♯' : a < 0 ? '♭' : '';
}

export function jianpuLabel(pitch: number, tonic: number, scaleId: string): string {
  const j = toJianpu(pitch, tonic, scaleId);
  const dots = j.octave > 0 ? '˙'.repeat(Math.min(j.octave, 3)) : j.octave < 0 ? '.'.repeat(Math.min(-j.octave, 3)) : '';
  return `${accidentalSign(j.accidental)}${j.digit}${dots}`;
}

export function solfege(pitch: number, tonic: number, scaleId: string, signed = true): string {
  const j = toJianpu(pitch, tonic, scaleId);
  return (signed ? accidentalSign(j.accidental) : '') + SOLFEGE[j.digit - 1];
}

export function inScale(pitch: number, tonic: number, scaleId: string): boolean {
  const semi = (((pitch - tonic) % 12) + 12) % 12;
  return getScale(scaleId).steps.includes(semi);
}

/** The n-th scale tone counted from middle do (index 0 = do, may be negative). */
export function scalePitch(index: number, tonic: number, scaleId: string): number {
  const { steps } = getScale(scaleId);
  const octave = Math.floor(index / steps.length);
  return doPitch(tonic) + octave * 12 + steps[index - octave * steps.length];
}

/** Inverse of scalePitch; notes outside the scale snap to the nearest step below. */
export function scaleIndex(pitch: number, tonic: number, scaleId: string): { index: number; offset: number } {
  const { steps } = getScale(scaleId);
  const rel = pitch - doPitch(tonic);
  const octave = Math.floor(rel / 12);
  const semi = rel - octave * 12;
  let i = steps.length - 1;
  while (i > 0 && steps[i] > semi) i--;
  return { index: octave * steps.length + i, offset: semi - steps[i] };
}

/** Move a pitch from one key to another keeping its scale degree. */
export function remapPitch(
  pitch: number,
  from: { tonic: number; scaleId: string },
  to: { tonic: number; scaleId: string },
): number {
  const a = getScale(from.scaleId);
  const b = getScale(to.scaleId);
  if (a.steps.length === b.steps.length) {
    const { index, offset } = scaleIndex(pitch, from.tonic, from.scaleId);
    return scalePitch(index, to.tonic, to.scaleId) + offset;
  }
  // Different step counts (e.g. major -> pentatonic): keep the interval, then snap into the new scale.
  let result = pitch - doPitch(from.tonic) + doPitch(to.tonic);
  while (!inScale(result, to.tonic, to.scaleId)) result--;
  return result;
}

export const TIME_SIGNATURES: { n: number; d: number; zh: string; en: string; descZh: string; descEn: string }[] = [
  { n: 4, d: 4, zh: '四四拍', en: 'Common time', descZh: '强 弱 次强 弱。绝大多数流行歌。', descEn: 'Strong-weak-medium-weak. Most pop songs.' },
  { n: 2, d: 4, zh: '四二拍', en: 'Two-four', descZh: '强 弱。进行曲、儿歌。', descEn: 'Strong-weak. Marches, children’s songs.' },
  { n: 3, d: 4, zh: '四三拍', en: 'Waltz time', descZh: '强 弱 弱。圆舞曲。', descEn: 'Strong-weak-weak. Waltzes.' },
  { n: 6, d: 8, zh: '八六拍', en: 'Six-eight', descZh: '两大拍、每拍三个八分音符，摇摆抒情。', descEn: 'Two swaying beats of three eighths.' },
  { n: 3, d: 8, zh: '八三拍', en: 'Three-eight', descZh: '轻快的小三拍。', descEn: 'A light, quick triple time.' },
  { n: 2, d: 2, zh: '二二拍', en: 'Cut time', descZh: '以二分音符为一拍。', descEn: 'The half note gets the beat.' },
  { n: 9, d: 8, zh: '八九拍', en: 'Nine-eight', descZh: '三大拍、每拍三份。', descEn: 'Three beats of three.' },
  { n: 12, d: 8, zh: '八十二拍', en: 'Twelve-eight', descZh: '慢摇、蓝调常用。', descEn: 'Slow rock and blues.' },
  { n: 5, d: 4, zh: '四五拍', en: 'Five-four', descZh: '不对称节拍。', descEn: 'An asymmetric metre.' },
  { n: 7, d: 8, zh: '八七拍', en: 'Seven-eight', descZh: '不对称节拍。', descEn: 'An asymmetric metre.' },
];

/** Length of one beat (the denominator note) in ticks. */
export function beatTicks(ts: TimeSignature): number {
  return (PPQ * 4) / ts.denominator;
}

export function barTicks(ts: TimeSignature): number {
  return beatTicks(ts) * ts.numerator;
}

/** Whether a beat position is accented: 2 = downbeat, 1 = secondary, 0 = weak. */
export function accent(beatInBar: number, ts: TimeSignature): number {
  if (beatInBar === 0) return 2;
  if (ts.numerator === 4 && beatInBar === 2) return 1;
  if (ts.denominator === 8 && ts.numerator % 3 === 0 && beatInBar % 3 === 0) return 1;
  return 0;
}

export type SnapMode = 'auto' | 'beat' | 'half' | 'quarter' | 'eighth' | 'triplet';

/** Grid step in ticks. In auto mode, zooming in horizontally yields finer subdivisions. */
export function snapTicks(mode: SnapMode, pxPerBeat: number, ts: TimeSignature): number {
  const beat = beatTicks(ts);
  switch (mode) {
    case 'beat':
      return beat;
    case 'half':
      return beat / 2;
    case 'quarter':
      return beat / 4;
    case 'eighth':
      return beat / 8;
    case 'triplet':
      return beat / 3;
    default:
      if (pxPerBeat >= 260) return beat / 8;
      if (pxPerBeat >= 150) return beat / 4;
      if (pxPerBeat >= 90) return beat / 2;
      return beat;
  }
}

/** Lengths offered for newly placed notes (ticks). 0 stands for "one beat of the time signature". */
export const PLACE_LENGTHS = [1920, 1440, 960, 720, 480, 360, 320, 240, 180, 160, 120, 60];

export function durationName(ticks: number, lang: 'zh' | 'en'): string {
  const table: [number, string, string][] = [
    [PPQ * 4, '全音符', 'whole'],
    [PPQ * 3, '附点二分音符', 'dotted half'],
    [PPQ * 2, '二分音符', 'half'],
    [PPQ * 1.5, '附点四分音符', 'dotted quarter'],
    [PPQ, '四分音符', 'quarter'],
    [PPQ * 0.75, '附点八分音符', 'dotted eighth'],
    [PPQ / 2, '八分音符', 'eighth'],
    [PPQ * 2 / 3, '三连音四分', 'quarter triplet'],
    [PPQ * 3 / 8, '附点十六分音符', 'dotted 16th'],
    [PPQ / 3, '三连音八分', 'eighth triplet'],
    [PPQ / 4, '十六分音符', '16th'],
    [PPQ / 8, '三十二分音符', '32nd'],
  ];
  const hit = table.find((t) => t[0] === ticks);
  if (hit) return lang === 'zh' ? hit[1] : hit[2];
  const beats = +(ticks / PPQ).toFixed(3);
  return lang === 'zh' ? `${beats} 个四分音符` : `${beats} quarters`;
}
