/** Ticks per quarter note. All time values in a project are integer ticks. */
export const PPQ = 480;

export type InstrumentId =
  | 'piano'
  | 'epiano'
  | 'musicbox'
  | 'organ'
  | 'guitar'
  | 'strings'
  | 'flute'
  | 'lead'
  | 'bass'
  | 'pad'
  | 'voice'
  | 'utau'
  | 'drums';

export type GroupKind = 'melody' | 'chord' | 'vocal' | 'bass' | 'drum' | 'other';

export interface Note {
  id: string;
  /** MIDI pitch number (60 = middle C). For drum groups: General MIDI drum key. */
  pitch: number;
  start: number;
  duration: number;
  groupId: string;
  /** 1..127 */
  velocity: number;
  /** Overrides the group colour when set. */
  color?: string;
  /** Overrides the group instrument when set. */
  instrument?: InstrumentId;
  lyric?: string;
}

export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  color: string;
  instrument: InstrumentId;
  /** 0..1 */
  volume: number;
  muted: boolean;
  solo: boolean;
  hidden: boolean;
}

export interface TimeSignature {
  numerator: number;
  denominator: number;
}

export interface Recording {
  id: string;
  name: string;
  /** File name inside the project's "recordings" folder. */
  file: string;
  createdAt: string;
  duration: number;
  /** Notes this take refers to. Purely informational. */
  noteIds: string[];
  memo: string;
}

export interface Project {
  format: 'melodyline';
  version: 1;
  name: string;
  /** Pitch class of the tonic, 0 = C. */
  tonic: number;
  scaleId: string;
  timeSig: TimeSignature;
  bpm: number;
  groups: Group[];
  notes: Note[];
  recordings: Recording[];
}

let counter = 0;
export function uid(prefix = 'n'): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export const GROUP_COLORS = [
  '#5b8def',
  '#f2994a',
  '#27ae60',
  '#bb6bd9',
  '#eb5757',
  '#00b8a9',
  '#f2c94c',
  '#8d99ae',
];

export function defaultInstrument(kind: GroupKind): InstrumentId {
  switch (kind) {
    case 'chord':
      return 'epiano';
    case 'vocal':
      return 'voice';
    case 'bass':
      return 'bass';
    case 'drum':
      return 'drums';
    default:
      return 'piano';
  }
}

export function makeGroup(name: string, kind: GroupKind, color: string): Group {
  return {
    id: uid('g'),
    name,
    kind,
    color,
    instrument: defaultInstrument(kind),
    volume: 0.8,
    muted: false,
    solo: false,
    hidden: false,
  };
}

export function newProject(name: string, lang: 'zh' | 'en' = 'zh'): Project {
  const zh = lang === 'zh';
  return {
    format: 'melodyline',
    version: 1,
    name,
    tonic: 0,
    scaleId: 'major',
    timeSig: { numerator: 4, denominator: 4 },
    bpm: 100,
    groups: [
      makeGroup(zh ? '主旋律' : 'Melody', 'melody', GROUP_COLORS[0]),
      makeGroup(zh ? '和弦' : 'Chords', 'chord', GROUP_COLORS[1]),
      makeGroup(zh ? '人声' : 'Vocal', 'vocal', GROUP_COLORS[3]),
      makeGroup(zh ? '鼓' : 'Drums', 'drum', GROUP_COLORS[7]),
    ],
    notes: [],
    recordings: [],
  };
}

/** Fills in anything missing from a loaded file so older or hand-edited files still open. */
export function normalizeProject(raw: any): Project {
  if (!raw || raw.format !== 'melodyline') throw new Error('Not a MelodyLine project');
  const base = newProject(String(raw.name ?? 'Untitled'));
  const groups: Group[] =
    Array.isArray(raw.groups) && raw.groups.length
      ? raw.groups.map((g: any, i: number) => ({
          ...makeGroup(`Group ${i + 1}`, 'melody', GROUP_COLORS[i % GROUP_COLORS.length]),
          ...g,
        }))
      : base.groups;
  const groupIds = new Set(groups.map((g) => g.id));
  const notes: Note[] = (Array.isArray(raw.notes) ? raw.notes : [])
    .filter((n: any) => Number.isFinite(n?.pitch) && Number.isFinite(n?.start) && n?.duration > 0)
    .map((n: any) => ({
      ...n,
      id: n.id ?? uid(),
      velocity: n.velocity ?? 96,
      groupId: groupIds.has(n.groupId) ? n.groupId : groups[0].id,
    }));
  return {
    ...base,
    ...raw,
    timeSig: { ...base.timeSig, ...(raw.timeSig ?? {}) },
    groups,
    notes,
    recordings: Array.isArray(raw.recordings) ? raw.recordings : [],
  };
}
