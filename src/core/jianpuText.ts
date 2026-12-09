/**
 * Plain-text numbered notation.
 *
 *   1=C 4/4 bpm=100
 *   ## 主旋律
 *   1 1 5 5 | 6 6 5 - |
 *   词: 一 闪 一 闪 亮 晶 晶
 *
 * 0 rest · 1-7 degrees · # / b accidentals · ' octave up · , octave down
 * _ halves the value (__ quarters it) · . dotted · - one more quarter
 * [1 3 5] chord · {3 4 5} triplet · ~ tie to the next note
 */
import { PPQ, GROUP_COLORS, type Group, type Note, type Project, makeGroup, newProject, uid } from './types';
import { TONIC_SHORT, fromJianpu, getScale, toJianpu } from './theory';
import { buildVoices, measureCount, type Piece } from './score';

function parseTonic(text: string): number | null {
  const m = /^([#b♯♭]?)([A-Ga-g])([#b♯♭]?)$/.exec(text);
  if (!m) return null;
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const sign = m[1] || m[3];
  const shift = sign === '#' || sign === '♯' ? 1 : sign ? -1 : 0;
  return (base[m[2].toUpperCase()] + shift + 12) % 12;
}

function normalize(text: string): string {
  return text
    .replace(/[′’‘＇]/g, "'")
    .replace(/，/g, ',')
    .replace(/[－—–]/g, '-')
    .replace(/[｜‖]/g, '|')
    .replace(/[＃♯]/g, '#')
    .replace(/♭/g, 'b')
    .replace(/：/g, ':')
    .replace(/[【［]/g, '[')
    .replace(/[】］]/g, ']')
    .replace(/[（(]/g, '[')
    .replace(/[）)]/g, ']')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

interface PartState {
  name: string;
  cursor: number;
  notes: Omit<Note, 'groupId'>[];
  /** Notes of each onset in order, for assigning lyrics. */
  onsets: Omit<Note, 'groupId'>[][];
  lyricIndex: number;
  tie: Omit<Note, 'groupId'>[];
}

export interface ParsedJianpu {
  project: Project;
  warnings: string[];
}

export function parseJianpu(source: string, base?: Project, lang: 'zh' | 'en' = 'zh'): ParsedJianpu {
  const zh = lang === 'zh';
  const project: Project = base ? { ...base, notes: [], groups: [] } : { ...newProject('简谱', lang), groups: [] };
  const warnings: string[] = [];
  const parts: PartState[] = [];
  let part: PartState | null = null;
  const startPart = (name: string) => {
    part = { name, cursor: 0, notes: [], onsets: [], lyricIndex: 0, tie: [] };
    parts.push(part);
    return part;
  };

  normalize(source)
    .split(/\r?\n/)
    .forEach((raw, lineNo) => {
      let line = raw.trim();
      if (!line || line.startsWith('//')) return;
      if (line.startsWith('##')) {
        startPart(line.replace(/^#+\s*/, '') || `${zh ? '声部' : 'Part'} ${parts.length + 1}`);
        return;
      }
      const lyric = /^(词|歌词|L|lyrics?)\s*:(.*)$/i.exec(line);
      if (lyric) {
        if (!part) return;
        const words = lyric[2].match(/[㐀-鿿぀-ヿ]|[A-Za-z']+|-|_/g) ?? [];
        for (const word of words) {
          const onset = part.onsets[part.lyricIndex++];
          if (onset && word !== '-' && word !== '_') onset[0].lyric = word;
        }
        return;
      }
      // Header settings may share a line.
      line = line.replace(/1\s*=\s*([#b]?[A-Ga-g][#b]?)/, (_, name) => {
        const t = parseTonic(name);
        if (t !== null) project.tonic = t;
        return ' ';
      });
      line = line.replace(/(?:^|\s)(\d{1,2})\/(2|4|8|16)(?=\s|$)/, (_, n, d) => {
        project.timeSig = { numerator: Number(n), denominator: Number(d) };
        return ' ';
      });
      line = line.replace(/(?:bpm|♩|tempo)\s*=?\s*(\d{2,3})/i, (_, v) => {
        project.bpm = Number(v);
        return ' ';
      });
      if (!line.trim()) return;

      const re = /\s+|\|+|:|([{}[\]~-])|([#b]?)([0-7])([',]*)(_*)(\.?)|(.)/g;
      let m: RegExpExecArray | null;
      let chord: { digits: { pitch: number }[]; octaveSuffix: number } | null = null;
      let triplet = false;
      while ((m = re.exec(line))) {
        const [, symbol, acc, digit, oct, under, dot, other] = m;
        const p: PartState = part ?? startPart(zh ? '主旋律' : 'Melody');
        const emit = (pitches: number[], underlines: number, dotted: boolean) => {
          let duration = PPQ / 2 ** underlines;
          if (dotted) duration *= 1.5;
          if (triplet) duration = (duration * 2) / 3;
          duration = Math.max(1, Math.round(duration));
          if (pitches.length) {
            const onset: Omit<Note, 'groupId'>[] = [];
            let allTied = true;
            for (const pitch of pitches) {
              const held = p.tie.find((n) => n.pitch === pitch && n.start + n.duration === p.cursor);
              if (held) {
                held.duration += duration;
                onset.push(held);
              } else {
                allTied = false;
                const note = { id: uid(), pitch, start: p.cursor, duration, velocity: 96 };
                p.notes.push(note);
                onset.push(note);
              }
            }
            if (!allTied) p.onsets.push(onset);
            p.lastOnset = onset;
          } else {
            p.lastOnset = [];
          }
          p.tie = [];
          p.cursor += duration;
        };
        if (digit !== undefined) {
          const octave = [...oct].reduce((s, c) => s + (c === "'" ? 1 : -1), 0);
          const pitch =
            digit === '0'
              ? null
              : fromJianpu({ digit: Number(digit), accidental: acc === '#' ? 1 : acc === 'b' ? -1 : 0, octave }, project.tonic);
          if (chord) {
            if (pitch !== null) chord.digits.push({ pitch });
          } else emit(pitch === null ? [] : [pitch], under.length, dot === '.');
        } else if (symbol === '[') chord = { digits: [], octaveSuffix: 0 };
        else if (symbol === ']') {
          const tail = /^(_*)(\.?)/.exec(line.slice(re.lastIndex))!;
          re.lastIndex += tail[0].length;
          if (chord) emit([...new Set(chord.digits.map((d) => d.pitch))], tail[1].length, tail[2] === '.');
          chord = null;
        } else if (symbol === '{') triplet = true;
        else if (symbol === '}') triplet = false;
        else if (symbol === '~') p.tie = p.lastOnset ?? [];
        else if (symbol === '-') {
          for (const n of p.lastOnset ?? []) n.duration += PPQ;
          p.cursor += PPQ;
        } else if (other !== undefined) {
          warnings.push(zh ? `第 ${lineNo + 1} 行有无法识别的字符 “${other}”` : `Line ${lineNo + 1}: unrecognised “${other}”`);
        }
      }
    });

  const groups: Group[] = [];
  const notes: Note[] = [];
  parts
    .filter((p) => p.notes.length)
    .forEach((p, i) => {
      const hasLyrics = p.notes.some((n) => n.lyric);
      const group = makeGroup(p.name, hasLyrics ? 'vocal' : 'melody', GROUP_COLORS[i % GROUP_COLORS.length]);
      groups.push(group);
      notes.push(...p.notes.map((n) => ({ ...n, groupId: group.id })));
    });
  if (!groups.length) groups.push(makeGroup(zh ? '主旋律' : 'Melody', 'melody', GROUP_COLORS[0]));
  project.groups = groups;
  project.notes = notes;
  return { project, warnings: [...new Set(warnings)].slice(0, 8) };
}

interface PartState {
  lastOnset?: Omit<Note, 'groupId'>[];
}

function token(pitch: number, project: Project): string {
  const j = toJianpu(pitch, project.tonic, project.scaleId);
  const acc = j.accidental > 0 ? '#' : j.accidental < 0 ? 'b' : '';
  return `${acc}${j.digit}${j.octave > 0 ? "'".repeat(j.octave) : ','.repeat(-j.octave)}`;
}

function pieceText(piece: Piece, project: Project): string {
  // Inside a triplet the written value is 1.5x the sounding one.
  let underlines = piece.underlines;
  if (piece.triplet) underlines = piece.duration >= 320 ? 0 : piece.duration >= 160 ? 1 : 2;
  const suffix = '_'.repeat(underlines) + (piece.dot ? '.' : '');
  let head: string;
  if (!piece.notes.length) head = `0${suffix}`;
  else if (piece.notes.length === 1) head = token(piece.notes[0].pitch, project) + suffix;
  else head = `[${[...piece.notes].reverse().map((n) => token(n.pitch, project)).join(' ')}]${suffix}`;
  return head + ' -'.repeat(piece.dashes) + (piece.tie ? ' ~' : '');
}

export function exportJianpuText(project: Project, groupIds?: string[]): string {
  const scale = getScale(project.scaleId);
  const lines = [
    `// ${project.name}`,
    `// ${scale.zh} / ${scale.en}`,
    `1=${TONIC_SHORT[project.tonic]} ${project.timeSig.numerator}/${project.timeSig.denominator} bpm=${project.bpm}`,
  ];
  const included = project.groups.filter((g) => g.kind !== 'drum' && (!groupIds || groupIds.includes(g.id)));
  const total = measureCount(project, project.notes.filter((n) => included.some((g) => g.id === n.groupId)));
  for (const group of included) {
    const notes = project.notes.filter((n) => n.groupId === group.id);
    if (!notes.length) continue;
    buildVoices(project, notes, total).forEach((voice, v) => {
      lines.push('', `## ${group.name}${v ? ` ${v + 1}` : ''}`);
      const bars = voice.measures.map((pieces) => {
        const out: string[] = [];
        let inTriplet = false;
        for (const piece of pieces) {
          if (piece.triplet !== inTriplet) out.push(piece.triplet ? '{' : '}');
          inTriplet = piece.triplet;
          out.push(pieceText(piece, project));
        }
        if (inTriplet) out.push('}');
        return out.join(' ');
      });
      for (let i = 0; i < bars.length; i += 4) {
        lines.push(`${bars.slice(i, i + 4).join(' | ')} |`);
        const words: string[] = [];
        for (const pieces of voice.measures.slice(i, i + 4)) {
          for (const piece of pieces) {
            if (piece.notes.length && !piece.tied) words.push(piece.notes.find((n) => n.lyric)?.lyric ?? '_');
          }
        }
        if (words.some((w) => w !== '_')) lines.push(`词: ${words.join(' ')}`);
      }
    });
  }
  return lines.join('\n') + '\n';
}
