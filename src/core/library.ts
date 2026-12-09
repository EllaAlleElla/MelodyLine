/** Ready-made chords, progressions, drum grooves and rhythm figures. */
import { PPQ, type Note, type Project, uid } from './types';
import { barTicks, beatTicks, doPitch, getScale, scaleIndex, scalePitch, TONIC_SHORT } from './theory';

export type Draft = Omit<Note, 'groupId' | 'id'>;

/** Chords need a seven-note scale; pentatonic and blues keys borrow the parent major or minor. */
export function chordScale(scaleId: string): string {
  const s = getScale(scaleId);
  if (s.steps.length === 7) return scaleId;
  return s.steps.includes(3) ? 'minor' : 'major';
}

export interface ChordInfo {
  degree: number;
  pitches: number[];
  /** e.g. "Am", "G7" */
  symbol: string;
  roman: string;
}

export function chordOn(degree: number, project: Pick<Project, 'tonic' | 'scaleId'>, seventh = false): ChordInfo {
  const scale = chordScale(project.scaleId);
  const index = degree - 1;
  const pitches = (seventh ? [0, 2, 4, 6] : [0, 2, 4]).map((k) => scalePitch(index + k, project.tonic, scale));
  const third = pitches[1] - pitches[0];
  const fifth = pitches[2] - pitches[0];
  const sev = seventh ? pitches[3] - pitches[0] : 0;
  const root = TONIC_SHORT[((pitches[0] % 12) + 12) % 12];
  let quality = '';
  if (third === 3 && fifth === 6) quality = 'dim';
  else if (third === 4 && fifth === 8) quality = 'aug';
  else if (third === 3) quality = 'm';
  let symbol = root + quality;
  if (seventh) {
    if (quality === 'dim') symbol = root + (sev === 9 ? 'dim7' : 'm7♭5');
    else symbol = root + quality + (sev === 11 ? 'maj7' : '7');
  }
  const numeral = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][((degree - 1) % 7 + 7) % 7];
  const roman = (third === 3 ? numeral.toLowerCase() : numeral) + (fifth === 6 ? '°' : fifth === 8 ? '+' : '') + (seventh ? '7' : '');
  return { degree, pitches, symbol, roman };
}

export interface ChordStyle {
  id: string;
  zh: string;
  en: string;
}

export const CHORD_STYLES: ChordStyle[] = [
  { id: 'block', zh: '柱式（一小节一次）', en: 'Block (one per bar)' },
  { id: 'beat', zh: '每拍敲击', en: 'On every beat' },
  { id: 'arp', zh: '分解上行', en: 'Rising arpeggio' },
  { id: 'alberti', zh: '阿尔贝蒂低音', en: 'Alberti bass' },
  { id: 'oompah', zh: '根音＋和弦', en: 'Root then chord' },
];

/** One bar of a chord in the chosen accompaniment style. */
export function chordBar(chord: ChordInfo, style: string, project: Pick<Project, 'timeSig'>, at = 0): Draft[] {
  const bar = barTicks(project.timeSig);
  const beat = beatTicks(project.timeSig);
  const out: Draft[] = [];
  const add = (pitch: number, start: number, duration: number, velocity = 80) =>
    out.push({ pitch, start: at + start, duration: Math.min(duration, bar - start), velocity });
  // Drop the chord an octave if it sits high, so it stays under the melody.
  const shift = chord.pitches[0] >= 65 ? -12 : 0;
  const tones = chord.pitches.map((p) => p + shift);
  if (style === 'beat') {
    for (let t = 0; t < bar; t += beat) tones.forEach((p) => add(p, t, beat, t === 0 ? 86 : 72));
  } else if (style === 'arp' || style === 'alberti') {
    const order = style === 'alberti' ? [0, 2, 1, 2] : [...tones.keys(), 1];
    const step = Math.min(beat, PPQ / 2);
    for (let t = 0, i = 0; t < bar; t += step, i++) add(tones[order[i % order.length]], t, step, i === 0 ? 88 : 72);
  } else if (style === 'oompah') {
    for (let t = 0, i = 0; t < bar; t += beat, i++) {
      if (i === 0 || (project.timeSig.numerator === 4 && i === 2)) add(tones[0] - 12, t, beat, 90);
      else tones.forEach((p) => add(p, t, beat, 68));
    }
  } else {
    tones.forEach((p) => add(p, 0, bar));
  }
  return out;
}

export const PROGRESSIONS: { id: string; zh: string; en: string; degrees: number[]; descZh: string; descEn: string }[] = [
  { id: '1564', zh: '流行万能 1-5-6-4', en: 'Pop I-V-vi-IV', degrees: [1, 5, 6, 4], descZh: '最常见的流行进行', descEn: 'The most common pop loop' },
  { id: '1645', zh: '50 年代 1-6-4-5', en: '50s I-vi-IV-V', degrees: [1, 6, 4, 5], descZh: '怀旧、温暖', descEn: 'Nostalgic and warm' },
  { id: '6415', zh: '抒情 6-4-1-5', en: 'Ballad vi-IV-I-V', degrees: [6, 4, 1, 5], descZh: '带一点伤感', descEn: 'A little wistful' },
  { id: '4536', zh: '王道进行 4-5-3-6', en: 'Royal road IV-V-iii-vi', degrees: [4, 5, 3, 6], descZh: '日系动画歌常用', descEn: 'A J-pop staple' },
  { id: '4536251', zh: '4-5-3-6-2-5-1', en: 'IV-V-iii-vi-ii-V-I', degrees: [4, 5, 3, 6, 2, 5, 1], descZh: '华语流行副歌常见', descEn: 'Common in Mandopop choruses' },
  { id: 'canon', zh: '卡农进行', en: 'Canon', degrees: [1, 5, 6, 3, 4, 1, 4, 5], descZh: '1-5-6-3-4-1-4-5', descEn: 'I-V-vi-iii-IV-I-IV-V' },
  { id: '251', zh: '爵士 2-5-1', en: 'Jazz ii-V-I', degrees: [2, 5, 1], descZh: '爵士基本功', descEn: 'The jazz building block' },
  { id: '145', zh: '三和弦 1-4-5-1', en: 'I-IV-V-I', degrees: [1, 4, 5, 1], descZh: '儿歌、民谣', descEn: 'Folk and nursery songs' },
  { id: 'blues12', zh: '12 小节布鲁斯', en: '12-bar blues', degrees: [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5], descZh: '蓝调、摇滚的骨架', descEn: 'The skeleton of blues and rock' },
];

export const DRUM_LANES: { key: number; zh: string; en: string }[] = [
  { key: 36, zh: '底鼓', en: 'Kick' },
  { key: 38, zh: '军鼓', en: 'Snare' },
  { key: 37, zh: '鼓边', en: 'Rim' },
  { key: 39, zh: '拍手', en: 'Clap' },
  { key: 42, zh: '闭镲', en: 'Closed hat' },
  { key: 46, zh: '开镲', en: 'Open hat' },
  { key: 45, zh: '低嗵', en: 'Low tom' },
  { key: 48, zh: '中嗵', en: 'Mid tom' },
  { key: 50, zh: '高嗵', en: 'High tom' },
  { key: 51, zh: '叮叮镲', en: 'Ride' },
  { key: 49, zh: '吊镲', en: 'Crash' },
];

export interface DrumPattern {
  id: string;
  zh: string;
  en: string;
  sig: [number, number];
  /** One character per step: x = hit, . = silent. */
  step: number;
  lanes: Record<number, string>;
}

export const DRUM_PATTERNS: DrumPattern[] = [
  { id: 'rock', zh: '基础摇滚', en: 'Basic rock', sig: [4, 4], step: 240, lanes: { 36: 'x...x...', 38: '..x...x.', 42: 'xxxxxxxx' } },
  { id: 'pop', zh: '流行八拍', en: 'Pop 8-beat', sig: [4, 4], step: 240, lanes: { 36: 'x...xx..', 38: '..x...x.', 42: 'xxxxxxxx' } },
  { id: 'disco', zh: '四踩地板（舞曲）', en: 'Four on the floor', sig: [4, 4], step: 240, lanes: { 36: 'x.x.x.x.', 39: '..x...x.', 46: '.x.x.x.x' } },
  { id: 'ballad', zh: '抒情慢板', en: 'Ballad', sig: [4, 4], step: 240, lanes: { 36: 'x.......', 37: '....x...', 42: 'x.x.x.x.' } },
  { id: 'funk', zh: '放克十六分', en: '16th funk', sig: [4, 4], step: 120, lanes: { 36: 'x.....x...x.....', 38: '....x..x....x...', 42: 'xxxxxxxxxxxxxxxx' } },
  { id: 'trap', zh: '嘻哈 Trap', en: 'Trap', sig: [4, 4], step: 120, lanes: { 36: 'x......x..x.....', 39: '........x.......', 42: 'x.x.x.x.x.x.xxxx' } },
  { id: 'fill', zh: '过门（段落结尾）', en: 'Tom fill', sig: [4, 4], step: 120, lanes: { 36: 'x...x...........', 38: '....x...xx......', 50: '..........xx....', 48: '............xx..', 45: '..............xx' } },
  { id: 'waltz', zh: '圆舞曲', en: 'Waltz', sig: [3, 4], step: 480, lanes: { 36: 'x..', 38: '.xx', 42: 'xxx' } },
  { id: 'march', zh: '进行曲', en: 'March', sig: [2, 4], step: 240, lanes: { 36: 'x.x.', 38: '..xx' } },
  { id: 'sixeight', zh: '八六摇摆', en: '6/8 sway', sig: [6, 8], step: 240, lanes: { 36: 'x.....', 38: '...x..', 42: 'xxxxxx' } },
];

export function drumBar(pattern: DrumPattern, at = 0): Draft[] {
  const out: Draft[] = [];
  for (const [key, line] of Object.entries(pattern.lanes)) {
    [...line].forEach((c, i) => {
      if (c === 'x') out.push({ pitch: Number(key), start: at + i * pattern.step, duration: pattern.step, velocity: i === 0 ? 112 : 92 });
    });
  }
  return out;
}

export const patternBarTicks = (p: DrumPattern) => barTicks({ numerator: p.sig[0], denominator: p.sig[1] });

export const RHYTHMS: { id: string; zh: string; en: string; jianpu: string; steps: number[]; descZh: string; descEn: string }[] = [
  { id: 'quarter', zh: '四分音符', en: 'Quarters', jianpu: 'X X', steps: [480], descZh: '平稳，一拍一个音', descEn: 'One note per beat' },
  { id: 'eighth', zh: '二八', en: 'Eighth pairs', jianpu: 'XX', steps: [240, 240], descZh: '一拍两个音，轻快', descEn: 'Two per beat; lively' },
  { id: 'sixteenth', zh: '四个十六分', en: 'Four 16ths', jianpu: 'XXXX', steps: [120, 120, 120, 120], descZh: '密集、紧张', descEn: 'Busy and driving' },
  { id: '8-16-16', zh: '前八后十六', en: '8th + two 16ths', jianpu: 'X XX', steps: [240, 120, 120], descZh: '像马蹄声', descEn: 'A galloping feel' },
  { id: '16-16-8', zh: '前十六后八', en: 'Two 16ths + 8th', jianpu: 'XX X', steps: [120, 120, 240], descZh: '向前推进', descEn: 'Pushes forward' },
  { id: 'dotted', zh: '附点节奏', en: 'Dotted', jianpu: 'X· X', steps: [360, 120], descZh: '长短结合，有跳跃感', descEn: 'Long-short bounce' },
  { id: 'scotch', zh: '反附点', en: 'Scotch snap', jianpu: 'X X·', steps: [120, 360], descZh: '短长，俏皮', descEn: 'Short-long snap' },
  { id: 'syncSmall', zh: '小切分', en: 'Syncopation (1 beat)', jianpu: 'X X X', steps: [120, 240, 120], descZh: '重音落在弱处', descEn: 'Accent off the beat' },
  { id: 'syncBig', zh: '大切分', en: 'Syncopation (2 beats)', jianpu: 'X X X', steps: [240, 480, 240], descZh: '流行歌的律动感', descEn: 'The pop groove' },
  { id: 'triplet', zh: '三连音', en: 'Triplets', jianpu: '³XXX', steps: [160, 160, 160], descZh: '一拍均分三份', descEn: 'Three even notes per beat' },
  { id: 'offbeat', zh: '后半拍', en: 'Off-beat', jianpu: '0 X', steps: [-240, 240], descZh: '先停半拍再进', descEn: 'Rest, then play' },
  { id: 'longshort', zh: '附点四分', en: 'Dotted quarter + 8th', jianpu: 'X· X', steps: [720, 240], descZh: '抒情歌常用', descEn: 'Very common in ballads' },
];

/** Re-time a phrase (chords stay together) so it follows a rhythm figure. */
export function applyRhythm(notes: Note[], steps: number[]): Note[] {
  if (!notes.length) return [];
  const onsets = [...new Set(notes.map((n) => n.start))].sort((a, b) => a - b);
  let cursor = onsets[0];
  let i = 0;
  const placed = new Map<number, { start: number; duration: number }>();
  for (const onset of onsets) {
    while (steps[i % steps.length] < 0) cursor -= steps[i++ % steps.length];
    const duration = steps[i++ % steps.length];
    placed.set(onset, { start: cursor, duration });
    cursor += duration;
  }
  return notes.map((n) => ({ ...n, ...placed.get(n.start)! }));
}

export function rhythmNotes(steps: number[], pitch: number, at: number): Draft[] {
  const out: Draft[] = [];
  let cursor = at;
  for (const s of steps) {
    if (s > 0) out.push({ pitch, start: cursor, duration: s, velocity: 96 });
    cursor += Math.abs(s);
  }
  return out;
}

/** A user-saved fragment, stored relative to the key so it follows the current project. */
export interface UserPreset {
  id: string;
  name: string;
  drum: boolean;
  notes: { degree: number; offset: number; start: number; duration: number; velocity: number }[];
}

export function toPreset(name: string, notes: Note[], project: Project, drum: boolean): UserPreset {
  const first = Math.min(...notes.map((n) => n.start));
  return {
    id: uid('u'),
    name,
    drum,
    notes: notes.map((n) => {
      const { index, offset } = drum ? { index: n.pitch, offset: 0 } : scaleIndex(n.pitch, project.tonic, chordScale(project.scaleId));
      return { degree: index, offset, start: n.start - first, duration: n.duration, velocity: n.velocity };
    }),
  };
}

export function fromPreset(preset: UserPreset, project: Project, at: number): Draft[] {
  return preset.notes.map((n) => ({
    pitch: preset.drum ? n.degree : scalePitch(n.degree, project.tonic, chordScale(project.scaleId)) + n.offset,
    start: at + n.start,
    duration: n.duration,
    velocity: n.velocity,
  }));
}

export const middleDo = (project: Pick<Project, 'tonic'>) => doPitch(project.tonic);
