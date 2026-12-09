import { PPQ, type Group, type Note, type Project } from '../core/types';
import { accent, barTicks, beatTicks } from '../core/theory';
import { click, playNote, type Voice } from './synth';
import type { UtauBank } from './utau';

export function audible(group: Group, groups: Group[]): boolean {
  if (group.muted) return false;
  return !groups.some((g) => g.solo) || group.solo;
}

let utauBank: UtauBank | null = null;
export const setUtauBank = (bank: UtauBank | null) => { utauBank = bank; };
export const getUtauBank = () => utauBank;

function sound(ctx: BaseAudioContext, dest: AudioNode, note: Note, group: Group, when: number, seconds: number): Voice {
  const instrument = group.kind === 'drum' ? 'drums' : note.instrument ?? group.instrument;
  if (instrument === 'utau' && utauBank) {
    const voice = utauBank.play(ctx, dest, note.lyric, note.pitch, when, seconds, note.velocity);
    if (voice) return voice;
  }
  return playNote(ctx, dest, instrument, note.pitch, when, seconds, note.velocity);
}

function master(ctx: BaseAudioContext): GainNode {
  const input = ctx.createGain();
  input.gain.value = 0.9;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  input.connect(limiter).connect(ctx.destination);
  return input;
}

export interface PlayOptions {
  from: number;
  metronome: boolean;
  loop: boolean;
}

class Player {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private previewBus: GainNode | null = null;
  private timer = 0;
  private voices: Voice[] = [];
  private startTime = 0;
  private startTick = 0;
  private scheduled = 0;
  private endTick = 0;
  private secondsPerTick = 0;
  private listeners = new Set<() => void>();
  private run = 0;
  playing = false;

  private context() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.previewBus = master(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  /** Current playhead in ticks. */
  position(): number {
    if (!this.playing || !this.ctx) return this.startTick;
    return this.startTick + Math.max(0, this.ctx.currentTime - this.startTime) / this.secondsPerTick;
  }

  /** Sound a single note right away (editing feedback). */
  preview(note: Note, group: Group, seconds = 0.35) {
    const ctx = this.context();
    if (utauBank && (note.instrument ?? group.instrument) === 'utau') {
      void utauBank.prepare(ctx, [note.lyric]).then(() => sound(ctx, this.previewBus!, note, group, ctx.currentTime + 0.01, seconds));
    } else sound(ctx, this.previewBus!, note, group, ctx.currentTime + 0.01, seconds);
  }

  async play(getProject: () => Project, options: PlayOptions) {
    this.stop();
    const run = ++this.run;
    const ctx = this.context();
    const project = getProject();
    if (utauBank) await utauBank.prepare(ctx, project.notes.map((n) => n.lyric));
    if (run !== this.run) return;
    this.bus = master(ctx);
    const groupGains = new Map<string, GainNode>();
    const gainFor = (g: Group) => {
      let node = groupGains.get(g.id);
      if (!node) {
        node = ctx.createGain();
        node.connect(this.bus!);
        groupGains.set(g.id, node);
      }
      node.gain.value = g.volume;
      return node;
    };

    this.secondsPerTick = 60 / project.bpm / PPQ;
    this.startTick = options.from;
    this.scheduled = options.from;
    this.startTime = ctx.currentTime + 0.08;
    this.playing = true;

    const tick = () => {
      const p = getProject();
      const end = p.notes.reduce((m, n) => Math.max(m, n.start + n.duration), 0);
      const bar = barTicks(p.timeSig);
      this.endTick = Math.max(Math.ceil(end / bar) * bar, options.metronome ? options.from + bar * 2 : 0);
      const horizon = this.startTick + (ctx.currentTime + 0.25 - this.startTime) / this.secondsPerTick;
      const until = Math.min(horizon, this.endTick);
      if (until > this.scheduled) {
        const at = (t: number) => this.startTime + (t - this.startTick) * this.secondsPerTick;
        const groups = new Map(p.groups.map((g) => [g.id, g]));
        for (const n of p.notes) {
          if (n.start < this.scheduled || n.start >= until) continue;
          const g = groups.get(n.groupId);
          if (!g || !audible(g, p.groups)) continue;
          this.voices.push(sound(ctx, gainFor(g), n, g, at(n.start), n.duration * this.secondsPerTick));
        }
        if (options.metronome) {
          const beat = beatTicks(p.timeSig);
          for (let t = Math.ceil(this.scheduled / beat) * beat; t < until; t += beat) {
            click(ctx, this.bus!, at(t), accent(Math.round((t % bar) / beat), p.timeSig));
          }
        }
        this.scheduled = until;
        if (this.voices.length > 600) this.voices.splice(0, 300);
      }
      if (this.position() >= this.endTick) {
        if (options.loop && this.endTick > options.from) {
          this.startTime = ctx.currentTime + 0.05;
          this.startTick = options.from;
          this.scheduled = options.from;
        } else {
          this.stop();
          this.startTick = options.from;
        }
      }
    };
    this.timer = window.setInterval(tick, 40);
    tick();
    this.emit();
  }

  stop() {
    this.run++;
    window.clearInterval(this.timer);
    if (this.ctx && this.bus) {
      const now = this.ctx.currentTime;
      this.bus.gain.setTargetAtTime(0, now, 0.01);
      this.voices.forEach((v) => v.stop(now + 0.05));
      const bus = this.bus;
      window.setTimeout(() => bus.disconnect(), 200);
      this.bus = null;
    }
    this.voices = [];
    if (this.playing) {
      this.startTick = this.position();
      this.playing = false;
      this.emit();
    }
  }
}

export const player = new Player();

/** Render the whole project to a 16-bit stereo WAV file. */
export async function renderWav(project: Project): Promise<Uint8Array> {
  const spt = 60 / project.bpm / PPQ;
  const end = project.notes.reduce((m, n) => Math.max(m, n.start + n.duration), 0);
  const rate = 44100;
  const seconds = Math.min(900, end * spt + 1.5);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  if (utauBank) await utauBank.prepare(ctx, project.notes.map((n) => n.lyric));
  const out = master(ctx);
  const groups = new Map(project.groups.map((g) => [g.id, g]));
  const gains = new Map<string, GainNode>();
  for (const n of project.notes) {
    const g = groups.get(n.groupId);
    if (!g || !audible(g, project.groups)) continue;
    let gain = gains.get(g.id);
    if (!gain) {
      gain = ctx.createGain();
      gain.gain.value = g.volume;
      gain.connect(out);
      gains.set(g.id, gain);
    }
    sound(ctx, gain, n, g, 0.05 + n.start * spt, n.duration * spt);
  }
  return encodeWav(await ctx.startRendering());
}

export function encodeWav(buffer: AudioBuffer): Uint8Array {
  const channels = buffer.numberOfChannels;
  const length = buffer.length;
  const out = new Uint8Array(44 + length * channels * 2);
  const view = new DataView(out.buffer);
  const text = (pos: number, s: string) => [...s].forEach((c, i) => view.setUint8(pos + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, out.length - 8, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, length * channels * 2, true);
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  let pos = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      pos += 2;
    }
  }
  return out;
}
