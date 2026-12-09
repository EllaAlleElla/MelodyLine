import { describe, expect, it } from 'vitest';
import { PPQ, newProject, normalizeProject, uid, type Note, type Project } from '../src/core/types';
import { fromJianpu, remapPitch, snapTicks, toJianpu } from '../src/core/theory';
import { makeClip, pasteClip, shiftByScale } from '../src/core/edit';
import { exportMidi, importMidi } from '../src/core/midi';
import { exportJianpuText, parseJianpu } from '../src/core/jianpuText';
import { renderJianpu } from '../src/core/jianpuSvg';
import { exportMusicXml } from '../src/core/musicxml';
import { encodeShiftJis, exportUst, importUst } from '../src/core/ust';
import { applyRhythm, chordBar, chordOn, DRUM_PATTERNS, drumBar, patternBarTicks } from '../src/core/library';
import { buildVoices } from '../src/core/score';
import { fromScaleDigit } from '../src/state/helpers';
import { detectPitch, parseOto } from '../src/audio/utau';
import { CHAPTERS } from '../src/tutorial/content';

const note = (pitch: number, start: number, duration: number, groupId: string, extra: Partial<Note> = {}): Note => ({
  id: uid(), pitch, start, duration, groupId, velocity: 96, ...extra,
});

function song(): Project {
  const p = newProject('测试曲');
  const [melody, chords, vocal, drums] = p.groups;
  p.timeSig = { numerator: 4, denominator: 4 };
  p.notes = [
    note(60, 0, 480, melody.id),
    note(62, 480, 240, melody.id),
    note(64, 720, 240, melody.id),
    note(65, 960, 1920, melody.id), // crosses the barline
    note(48, 0, 1920, chords.id),
    note(52, 0, 1920, chords.id),
    note(67, 0, 480, vocal.id, { lyric: '啦' }),
    note(36, 0, 240, drums.id),
    note(38, 480, 240, drums.id),
  ];
  return p;
}

const shape = (notes: Note[]) => notes.map((n) => `${n.pitch}@${n.start}+${n.duration}`).sort();

describe('theory', () => {
  it('matches the spec example: C major, y=4 is fa', () => {
    expect(fromScaleDigit(4, 0, { tonic: 0, scaleId: 'major' })).toBe(65);
  });
  it('round-trips numbered notation for every key and pitch', () => {
    for (let tonic = 0; tonic < 12; tonic++) {
      for (let pitch = 36; pitch < 96; pitch++) {
        for (const scale of ['major', 'minor', 'lydian', 'blues']) {
          expect(fromJianpu(toJianpu(pitch, tonic, scale), tonic)).toBe(pitch);
        }
      }
    }
  });
  it('moves with the key by degree', () => {
    expect(remapPitch(64, { tonic: 0, scaleId: 'major' }, { tonic: 0, scaleId: 'minor' })).toBe(63);
    expect(shiftByScale(64, 1, 0, 'major')).toBe(65);
    expect(shiftByScale(61, 1, 0, 'major')).toBe(62);
    expect(shiftByScale(61, -1, 0, 'major')).toBe(60);
  });
  it('subdivides the beat when zoomed in', () => {
    const ts = { numerator: 2, denominator: 4 };
    expect(snapTicks('auto', 64, ts)).toBe(PPQ);
    expect(snapTicks('auto', 100, ts)).toBe(PPQ / 2);
  });
});

describe('editing', () => {
  it('pastes repeats on bar boundaries', () => {
    const p = newProject('x');
    const clip = makeClip([note(60, 0, 480, p.groups[0].id), note(64, 480, 480, p.groups[0].id)], 'bar', p);
    const { notes, end } = pasteClip(clip, 1000, 3, 'bar', p);
    expect(notes.map((n) => n.start)).toEqual([1920, 2400, 3840, 4320, 5760, 6240]);
    expect(end).toBe(7680);
  });
  it('keeps chords together when applying a rhythm', () => {
    const out = applyRhythm([note(60, 0, 480, 'g'), note(64, 0, 480, 'g'), note(62, 480, 480, 'g')], [360, 120]);
    expect(out.map((n) => [n.start, n.duration])).toEqual([[0, 360], [0, 360], [360, 120]]);
  });
});

describe('library', () => {
  it('names diatonic chords', () => {
    const key = { tonic: 0, scaleId: 'major' };
    expect([1, 2, 5, 7].map((d) => chordOn(d, key).symbol)).toEqual(['C', 'Dm', 'G', 'Bdim']);
    expect(chordOn(5, key, true).symbol).toBe('G7');
  });
  it('keeps every preset inside its bar', () => {
    const p = newProject('x');
    for (const style of ['block', 'beat', 'arp', 'alberti', 'oompah']) {
      for (const n of chordBar(chordOn(1, p), style, p)) expect(n.start + n.duration).toBeLessThanOrEqual(1920);
    }
    for (const d of DRUM_PATTERNS) {
      for (const n of drumBar(d)) expect(n.start + n.duration).toBeLessThanOrEqual(patternBarTicks(d));
      for (const lane of Object.values(d.lanes)) expect(lane.length * d.step).toBe(patternBarTicks(d));
    }
  });
});

describe('MIDI', () => {
  it('round-trips notes, tempo, metre, names and lyrics', () => {
    const p = song();
    p.bpm = 132;
    p.tonic = 7;
    const { project, warnings } = importMidi(exportMidi(p), 'back');
    expect(warnings).toEqual([]);
    expect(project.bpm).toBe(132);
    expect(project.tonic).toBe(7);
    expect(project.timeSig).toEqual(p.timeSig);
    expect(project.groups.map((g) => g.name)).toEqual(p.groups.map((g) => g.name));
    expect(project.groups[3].kind).toBe('drum');
    expect(shape(project.notes)).toEqual(shape(p.notes));
    expect(project.notes.find((n) => n.lyric)?.lyric).toBe('啦');
  });
});

describe('notation', () => {
  it('fills every bar exactly', () => {
    const p = song();
    for (const g of p.groups) {
      for (const voice of buildVoices(p, p.notes.filter((n) => n.groupId === g.id), 2)) {
        for (const bar of voice.measures) expect(bar.reduce((s, x) => s + x.duration, 0)).toBe(1920);
      }
    }
  });
  it('parses typed notation', () => {
    const { project, warnings } = parseJianpu("1=G 2/4\n1 2_ 3_ | [135] - | {1 2 3} 5' 6, 0 7__ 1__.\n词: 一二三");
    expect(warnings).toEqual([]);
    expect(project.tonic).toBe(7);
    const first = project.notes.slice(0, 3);
    expect(first.map((n) => [n.pitch, n.start, n.duration])).toEqual([[55, 0, 480], [57, 480, 240], [59, 720, 240]]);
    expect(first.map((n) => n.lyric)).toEqual(['一', '二', '三']);
    expect(project.notes.filter((n) => n.start === 960).map((n) => n.duration)).toEqual([960, 960, 960]);
  });
  it('round-trips through text', () => {
    const p = song();
    p.groups = p.groups.slice(0, 3);
    p.notes = p.notes.filter((n) => p.groups.some((g) => g.id === n.groupId));
    p.notes.push(note(72, 3840, 320, p.groups[0].id), note(74, 4160, 320, p.groups[0].id), note(76, 4480, 320, p.groups[0].id));
    const back = parseJianpu(exportJianpuText(p));
    expect(back.warnings).toEqual([]);
    expect(shape(back.project.notes)).toEqual(shape(p.notes));
  });
  it('renders sheet pages and MusicXML', () => {
    const p = song();
    const pages = renderJianpu(p);
    expect(pages.length).toBe(1);
    expect(pages[0]).toContain('测试曲');
    expect(pages[0]).not.toContain('NaN');
    expect(pages[0]).not.toContain('undefined');
    const xml = exportMusicXml(p);
    expect(xml).toContain('<step>F</step>');
    expect(xml).not.toContain('undefined');
  });
});

describe('UTAU', () => {
  it('round-trips UST with kana lyrics in Shift-JIS', () => {
    const p = newProject('うた');
    const g = p.groups[2].id;
    p.notes = [note(60, 0, 480, g, { lyric: 'あ' }), note(62, 960, 480, g, { lyric: 'い' })];
    const bytes = exportUst(p, g);
    expect(encodeShiftJis('あ')).toEqual(new Uint8Array([0x82, 0xa0]));
    expect(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes)).toThrow();
    const back = importUst(bytes, 'x');
    expect(back.notes.map((n) => [n.lyric, n.start, n.pitch])).toEqual([['あ', 0, 60], ['い', 960, 62]]);
  });
  it('reads oto.ini and finds a sample pitch', () => {
    expect(parseOto('a.wav=あ,10,20,-30,5,2', 'sub')[0]).toMatchObject({ alias: 'あ', file: 'sub/a.wav', cutoff: -30 });
    const rate = 44100;
    const wave = Float32Array.from({ length: 8192 }, (_, i) => Math.sin((2 * Math.PI * 220 * i) / rate));
    expect(detectPitch(wave, rate, 0)).toBeCloseTo(220, -1);
  });
});

describe('content', () => {
  it('every lesson example parses cleanly in both languages', () => {
    for (const chapter of CHAPTERS) {
      for (const lang of ['zh', 'en'] as const) {
        for (const line of chapter[lang].body.split('\n').filter((l) => l.startsWith('!! '))) {
          const { project, warnings } = parseJianpu(line.slice(3));
          expect(warnings, `${chapter.id}: ${line}`).toEqual([]);
          expect(project.notes.length).toBeGreaterThan(0);
        }
      }
    }
  });
  it('repairs incomplete project files', () => {
    const p = normalizeProject({ format: 'melodyline', name: 'a', notes: [{ pitch: 60, start: 0, duration: 10, groupId: 'gone' }, { bad: 1 }] });
    expect(p.notes).toHaveLength(1);
    expect(p.notes[0].groupId).toBe(p.groups[0].id);
  });
});
