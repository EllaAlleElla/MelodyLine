import { PPQ, GROUP_COLORS, type Group, type InstrumentId, type Note, type Project, makeGroup, newProject, uid } from './types';
import { getScale } from './theory';

const PROGRAMS: Record<InstrumentId, number> = {
  piano: 0, epiano: 4, musicbox: 10, organ: 19, guitar: 24, strings: 48, flute: 73,
  lead: 80, bass: 33, pad: 89, voice: 53, utau: 53, drums: 0,
};

function instrumentFromProgram(program: number): InstrumentId {
  if (program <= 3) return 'piano';
  if (program <= 7) return 'epiano';
  if (program <= 15) return 'musicbox';
  if (program <= 23) return 'organ';
  if (program <= 31) return 'guitar';
  if (program <= 39) return 'bass';
  if (program <= 51) return 'strings';
  if (program <= 54) return 'voice';
  if (program <= 79) return 'flute';
  if (program <= 87) return 'lead';
  return 'pad';
}

function varLen(value: number): number[] {
  const bytes = [value & 0x7f];
  value >>= 7;
  while (value > 0) {
    bytes.unshift((value & 0x7f) | 0x80);
    value >>= 7;
  }
  return bytes;
}

const encoder = new TextEncoder();

function meta(type: number, data: number[]): number[] {
  return [0xff, type, ...varLen(data.length), ...data];
}

interface Ev {
  tick: number;
  /** Lower sorts first at the same tick: setup, note-off, lyric, note-on. */
  order: number;
  bytes: number[];
}

function chunk(id: string, data: number[]): number[] {
  const len = data.length;
  return [...encoder.encode(id), (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...data];
}

function trackChunk(events: Ev[]): number[] {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const data: number[] = [];
  let last = 0;
  for (const e of events) {
    data.push(...varLen(e.tick - last));
    for (const b of e.bytes) data.push(b);
    last = e.tick;
  }
  data.push(0, 0xff, 0x2f, 0);
  return chunk('MTrk', data);
}

/** Position on the circle of fifths for a major tonic pitch class. */
function fifths(pc: number): number {
  const f = (pc * 7) % 12;
  return f > 6 ? f - 12 : f;
}

export function keySignature(tonic: number, scaleId: string): { fifths: number; minor: boolean } {
  const minor = getScale(scaleId).steps.includes(3) && !getScale(scaleId).steps.includes(4);
  return { fifths: fifths(minor ? (tonic + 3) % 12 : tonic), minor };
}

/** Standard MIDI File, format 1: one conductor track plus one track per group. */
export function exportMidi(project: Project): Uint8Array {
  const conductor: Ev[] = [];
  const usPerQuarter = Math.round(60_000_000 / project.bpm);
  const key = keySignature(project.tonic, project.scaleId);
  conductor.push({ tick: 0, order: 0, bytes: meta(0x03, [...encoder.encode(project.name)]) });
  conductor.push({
    tick: 0, order: 0,
    bytes: meta(0x51, [(usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255]),
  });
  conductor.push({
    tick: 0, order: 0,
    bytes: meta(0x58, [project.timeSig.numerator, Math.log2(project.timeSig.denominator), 24, 8]),
  });
  conductor.push({ tick: 0, order: 0, bytes: meta(0x59, [key.fifths & 255, key.minor ? 1 : 0]) });

  const tracks = [trackChunk(conductor)];
  let nextChannel = 0;
  for (const group of project.groups) {
    const notes = project.notes.filter((n) => n.groupId === group.id);
    if (!notes.length) continue;
    // Per-note instrument overrides need their own channel (and therefore their own track).
    const byInstrument = new Map<InstrumentId, Note[]>();
    for (const n of notes) {
      const inst: InstrumentId = group.kind === 'drum' ? 'drums' : n.instrument ?? group.instrument;
      let list = byInstrument.get(inst);
      if (!list) byInstrument.set(inst, (list = []));
      list.push(n);
    }
    for (const [inst, list] of byInstrument) {
      let channel: number;
      if (inst === 'drums') channel = 9;
      else {
        if (nextChannel === 9) nextChannel++;
        channel = nextChannel % 16;
        nextChannel++;
      }
      const name = byInstrument.size > 1 ? `${group.name} (${inst})` : group.name;
      const events: Ev[] = [{ tick: 0, order: 0, bytes: meta(0x03, [...encoder.encode(name)]) }];
      if (channel !== 9) events.push({ tick: 0, order: 0, bytes: [0xc0 | channel, PROGRAMS[inst]] });
      events.push({ tick: 0, order: 0, bytes: [0xb0 | channel, 7, Math.round(group.volume * 127)] });
      // Two same-pitch notes may not overlap on one channel, so trim the earlier one.
      const sorted = [...list].sort((a, b) => a.pitch - b.pitch || a.start - b.start);
      for (let i = 0; i < sorted.length; i++) {
        const n = sorted[i];
        const next = sorted[i + 1];
        let end = n.start + n.duration;
        if (next && next.pitch === n.pitch) {
          if (next.start === n.start) continue;
          end = Math.min(end, next.start);
        }
        const start = Math.round(n.start);
        if (n.lyric) events.push({ tick: start, order: 2, bytes: meta(0x05, [...encoder.encode(n.lyric)]) });
        events.push({ tick: start, order: 3, bytes: [0x90 | channel, n.pitch & 127, Math.max(1, Math.min(127, n.velocity))] });
        events.push({ tick: Math.round(end), order: 1, bytes: [0x80 | channel, n.pitch & 127, 0] });
      }
      tracks.push(trackChunk(events));
    }
  }

  const header = chunk('MThd', [0, 1, (tracks.length >> 8) & 255, tracks.length & 255, (PPQ >> 8) & 255, PPQ & 255]);
  const out = new Uint8Array(header.length + tracks.reduce((s, t) => s + t.length, 0));
  let pos = 0;
  for (const part of [header, ...tracks]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

/** Text in MIDI files has no declared encoding; Chinese DAWs often write GBK, Japanese ones Shift-JIS. */
export function decodeText(bytes: Uint8Array): string {
  for (const enc of ['utf-8', 'gbk', 'shift_jis']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(bytes).replace(/\0/g, '').trim();
    } catch {
      /* try the next one */
    }
  }
  return new TextDecoder().decode(bytes);
}

export interface ImportResult {
  project: Project;
  warnings: string[];
}

export function importMidi(data: Uint8Array, name: string, lang: 'zh' | 'en' = 'zh'): ImportResult {
  const zh = lang === 'zh';
  let pos = 0;
  const u8 = () => data[pos++];
  const u16 = () => (u8() << 8) | u8();
  const u32 = () => u16() * 65536 + u16();
  const tag = () => String.fromCharCode(u8(), u8(), u8(), u8());
  const vlq = () => {
    let v = 0;
    let b: number;
    do {
      b = u8();
      v = v * 128 + (b & 0x7f);
    } while (b & 0x80);
    return v;
  };

  // Some tools wrap the file in a RIFF "RMID" container.
  if (tag() === 'RIFF') pos = 20;
  else pos = 0;
  if (tag() !== 'MThd') throw new Error(zh ? '这不是有效的 MIDI 文件' : 'Not a valid MIDI file');
  const headerLen = u32();
  const headerStart = pos;
  u16();
  const trackCount = u16();
  const division = u16();
  if (division & 0x8000) throw new Error(zh ? '不支持 SMPTE 时间格式的 MIDI' : 'SMPTE-timed MIDI is not supported');
  pos = headerStart + headerLen;
  const scale = PPQ / division;

  let bpm: number | null = null;
  let timeSig: { numerator: number; denominator: number } | null = null;
  let key: { fifths: number; minor: boolean } | null = null;
  const warnings: string[] = [];
  let tempoChanges = 0;
  let sigChanges = 0;

  interface Part { name: string; channel: number; program: number; notes: Omit<Note, 'groupId'>[] }
  const parts: Part[] = [];

  for (let t = 0; t < trackCount && pos + 8 <= data.length; t++) {
    const id = tag();
    const len = u32();
    const end = Math.min(pos + len, data.length);
    if (id !== 'MTrk') {
      pos = end;
      continue;
    }
    let tick = 0;
    let status = 0;
    let trackName = '';
    const channelPart = new Map<number, Part>();
    const programs = new Map<number, number>();
    const open = new Map<string, { tick: number; velocity: number; lyric?: string }[]>();
    let pendingLyric: { tick: number; text: string } | null = null;

    const partFor = (ch: number) => {
      let p = channelPart.get(ch);
      if (!p) {
        p = { name: '', channel: ch, program: programs.get(ch) ?? 0, notes: [] };
        channelPart.set(ch, p);
        parts.push(p);
      }
      return p;
    };
    const closeNote = (ch: number, pitch: number) => {
      const started = open.get(`${ch}:${pitch}`)?.shift();
      if (!started) return;
      const start = Math.round(started.tick * scale);
      const duration = Math.max(1, Math.round(tick * scale) - start);
      partFor(ch).notes.push({ id: uid(), pitch, start, duration, velocity: started.velocity, lyric: started.lyric });
    };

    while (pos < end) {
      tick += vlq();
      let byte = data[pos];
      if (byte & 0x80) {
        pos++;
        if (byte < 0xf0) status = byte;
      } else {
        byte = status;
      }
      if (byte === 0xff) {
        const type = u8();
        const length = vlq();
        const body = data.subarray(pos, pos + length);
        pos += length;
        if (type === 0x03 && !trackName) trackName = decodeText(body);
        else if (type === 0x05) pendingLyric = { tick, text: decodeText(body) };
        else if (type === 0x51 && length === 3) {
          const value = Math.round((60_000_000 / ((body[0] << 16) | (body[1] << 8) | body[2])) * 100) / 100;
          if (bpm === null) bpm = value;
          else if (Math.abs(value - bpm) > 0.01) tempoChanges++;
        } else if (type === 0x58 && length >= 2) {
          const value = { numerator: body[0], denominator: 2 ** body[1] };
          if (!timeSig) timeSig = value;
          else if (value.numerator !== timeSig.numerator || value.denominator !== timeSig.denominator) sigChanges++;
        } else if (type === 0x59 && length >= 2 && !key) {
          key = { fifths: (body[0] << 24) >> 24, minor: body[1] === 1 };
        } else if (type === 0x2f) break;
      } else if (byte === 0xf0 || byte === 0xf7) {
        pos += vlq();
      } else {
        const kind = byte & 0xf0;
        const ch = byte & 0x0f;
        const a = u8();
        const b = kind === 0xc0 || kind === 0xd0 ? 0 : u8();
        if (kind === 0x90 && b > 0) {
          const k = `${ch}:${a}`;
          const lyric = pendingLyric && pendingLyric.tick === tick ? pendingLyric.text : undefined;
          if (lyric) pendingLyric = null;
          const list = open.get(k) ?? [];
          list.push({ tick, velocity: b, lyric });
          open.set(k, list);
          partFor(ch);
        } else if (kind === 0x80 || kind === 0x90) closeNote(ch, a);
        else if (kind === 0xc0) {
          programs.set(ch, a);
          const p = channelPart.get(ch);
          if (p && !p.notes.length) p.program = a;
        }
      }
    }
    for (const [k, list] of open) {
      const [ch, pitch] = k.split(':').map(Number);
      while (list.length) closeNote(ch, pitch);
    }
    for (const p of channelPart.values()) p.name = trackName;
    pos = end;
  }

  const project = newProject(name, lang);
  if (bpm) project.bpm = Math.round(bpm);
  if (timeSig && timeSig.numerator > 0 && timeSig.denominator <= 16) project.timeSig = timeSig;
  if (key) {
    const majorPc = (((key.fifths * 7) % 12) + 12) % 12;
    project.tonic = key.minor ? (majorPc + 9) % 12 : majorPc;
    project.scaleId = key.minor ? 'minor' : 'major';
  }
  const used = parts.filter((p) => p.notes.length);
  if (used.length) {
    const groups: Group[] = [];
    const notes: Note[] = [];
    used.forEach((part, i) => {
      const drum = part.channel === 9;
      const inst = drum ? 'drums' : instrumentFromProgram(part.program);
      const label = part.name || (drum ? (zh ? '鼓' : 'Drums') : `${zh ? '音轨' : 'Track'} ${i + 1}`);
      const group = makeGroup(label, drum ? 'drum' : 'melody', GROUP_COLORS[i % GROUP_COLORS.length]);
      group.instrument = inst;
      groups.push(group);
      for (const n of part.notes) notes.push({ ...n, groupId: group.id });
    });
    project.groups = groups;
    project.notes = notes;
  } else {
    warnings.push(zh ? '文件里没有找到音符' : 'No notes found in the file');
  }
  if (tempoChanges) warnings.push(zh ? '文件中途有变速，本软件只保留第一个速度' : 'Tempo changes were dropped; only the first tempo is kept');
  if (sigChanges) warnings.push(zh ? '文件中途有变拍号，本软件只保留第一个拍号' : 'Time-signature changes were dropped');
  return { project, warnings };
}
