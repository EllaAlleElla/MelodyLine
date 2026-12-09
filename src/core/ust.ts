/** UTAU sequence text (.ust), also readable by OpenUtau. UTAU tracks are monophonic. */
import { PPQ, GROUP_COLORS, type Note, type Project, makeGroup, newProject, uid } from './types';

let sjisTable: Map<string, number> | null = null;

/** Browsers only ship a Shift-JIS decoder, so invert it once to get an encoder. */
export function encodeShiftJis(text: string): Uint8Array | null {
  if (!sjisTable) {
    sjisTable = new Map();
    const dec = new TextDecoder('shift_jis', { fatal: true });
    for (let lead = 0x81; lead <= 0xfc; lead++) {
      if (lead >= 0xa0 && lead <= 0xdf) continue;
      for (let trail = 0x40; trail <= 0xfc; trail++) {
        if (trail === 0x7f) continue;
        try {
          const ch = dec.decode(new Uint8Array([lead, trail]));
          if (ch.length === 1 && !sjisTable.has(ch)) sjisTable.set(ch, (lead << 8) | trail);
        } catch {
          /* unassigned code */
        }
      }
    }
  }
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code < 0x80) out.push(code);
    else if (code >= 0xff61 && code <= 0xff9f) out.push(code - 0xff61 + 0xa1);
    else {
      const v = sjisTable.get(ch);
      if (v === undefined) return null;
      out.push(v >> 8, v & 255);
    }
  }
  return new Uint8Array(out);
}

export function monophonic(notes: Note[]): Note[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch);
  const out: Note[] = [];
  for (const n of sorted) {
    const prev = out[out.length - 1];
    if (prev && prev.start === n.start) continue;
    if (prev && prev.start + prev.duration > n.start) out[out.length - 1] = { ...prev, duration: n.start - prev.start };
    out.push(n);
  }
  return out;
}

export function exportUst(project: Project, groupId: string, voiceDir = ''): Uint8Array {
  const notes = monophonic(project.notes.filter((n) => n.groupId === groupId));
  const entries: { length: number; lyric: string; pitch: number; velocity: number }[] = [];
  let cursor = 0;
  for (const n of notes) {
    if (n.start > cursor) entries.push({ length: n.start - cursor, lyric: 'R', pitch: 60, velocity: 100 });
    entries.push({ length: n.duration, lyric: n.lyric?.trim() || 'a', pitch: n.pitch, velocity: Math.round((n.velocity / 96) * 100) });
    cursor = n.start + n.duration;
  }
  const body = [
    '[#SETTING]',
    `Tempo=${project.bpm.toFixed(2)}`,
    'Tracks=1',
    `ProjectName=${project.name}`,
    `VoiceDir=${voiceDir}`,
    'Mode2=True',
    ...entries.flatMap((e, i) => [
      `[#${String(i).padStart(4, '0')}]`,
      `Length=${Math.round(e.length)}`,
      `Lyric=${e.lyric}`,
      `NoteNum=${Math.max(24, Math.min(107, e.pitch))}`,
      `Intensity=${Math.max(0, Math.min(200, e.velocity))}`,
    ]),
    '[#TRACKEND]',
    '',
  ].join('\r\n');
  const sjis = encodeShiftJis(`[#VERSION]\r\nUST Version1.2\r\n${body}`);
  return sjis ?? new TextEncoder().encode(`[#VERSION]\r\nUST Version1.2\r\nCharset=UTF-8\r\n${body}`);
}

export function importUst(data: Uint8Array, name: string, lang: 'zh' | 'en' = 'zh'): Project {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    text = new TextDecoder('shift_jis').decode(data);
  }
  const project = newProject(name, lang);
  const group = makeGroup(lang === 'zh' ? '人声' : 'Vocal', 'vocal', GROUP_COLORS[3]);
  const notes: Note[] = [];
  let cursor = 0;
  let section: Record<string, string> = {};
  let tag = '';
  const flush = () => {
    if (/^#\d+$/.test(tag)) {
      const length = Number(section.Length) || PPQ;
      const lyric = section.Lyric ?? '';
      if (lyric !== 'R' && lyric !== 'r' && lyric !== '') {
        notes.push({ id: uid(), pitch: Number(section.NoteNum) || 60, start: cursor, duration: length, groupId: group.id, velocity: 96, lyric });
      }
      cursor += length;
    } else if (tag === '#SETTING' && section.Tempo) {
      project.bpm = Math.round(Number(section.Tempo.replace(',', '.'))) || project.bpm;
    }
    section = {};
  };
  for (const line of text.split(/\r?\n/)) {
    const head = /^\[(#.+)\]$/.exec(line.trim());
    if (head) {
      flush();
      tag = head[1];
    } else {
      const eq = line.indexOf('=');
      if (eq > 0) section[line.slice(0, eq)] = line.slice(eq + 1).trim();
    }
  }
  flush();
  if (!notes.length) throw new Error(lang === 'zh' ? 'UST 里没有找到音符' : 'No notes found in UST');
  project.groups = [group];
  project.notes = notes;
  return project;
}
