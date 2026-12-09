import type { GroupKind, InstrumentId } from '../core/types';
import { L } from '../state/store';

export const INSTRUMENTS: InstrumentId[] = ['piano', 'epiano', 'musicbox', 'organ', 'guitar', 'strings', 'flute', 'lead', 'bass', 'pad', 'voice', 'utau'];

const INSTRUMENT_NAMES: Record<InstrumentId, [string, string]> = {
  piano: ['钢琴', 'Piano'],
  epiano: ['电钢琴', 'Electric piano'],
  musicbox: ['八音盒', 'Music box'],
  organ: ['风琴', 'Organ'],
  guitar: ['吉他', 'Guitar'],
  strings: ['弦乐', 'Strings'],
  flute: ['长笛', 'Flute'],
  lead: ['合成主音', 'Synth lead'],
  bass: ['贝斯', 'Bass'],
  pad: ['铺底', 'Pad'],
  voice: ['合成人声“啊”', 'Synth voice'],
  utau: ['UTAU 声库', 'UTAU voicebank'],
  drums: ['鼓组', 'Drum kit'],
};

export const instrumentName = (id: InstrumentId) => L(...INSTRUMENT_NAMES[id]);

const KIND_NAMES: Record<GroupKind, [string, string]> = {
  melody: ['旋律', 'Melody'],
  chord: ['和弦', 'Chords'],
  vocal: ['人声', 'Vocal'],
  bass: ['低音', 'Bass'],
  drum: ['鼓', 'Drums'],
  other: ['其他', 'Other'],
};

export const GROUP_KINDS = Object.keys(KIND_NAMES) as GroupKind[];
export const kindName = (k: GroupKind) => L(...KIND_NAMES[k]);
