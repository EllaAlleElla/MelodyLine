/** Small Web Audio synthesiser: no sample files, works offline and in OfflineAudioContext. */
import type { InstrumentId } from '../core/types';

export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface Voice {
  stop(at: number): void;
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647) * 2 - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return buf;
}

const pluckCache = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();
/** Karplus-Strong plucked string. */
function pluck(ctx: BaseAudioContext, midi: number): AudioBuffer {
  let map = pluckCache.get(ctx);
  if (!map) pluckCache.set(ctx, (map = new Map()));
  let buf = map.get(midi);
  if (!buf) {
    const period = Math.max(2, Math.round(ctx.sampleRate / midiToFreq(midi)));
    buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.5), ctx.sampleRate);
    const d = buf.getChannelData(0);
    const src = noise(ctx).getChannelData(0);
    for (let i = 0; i < period; i++) d[i] = (src[i] + (src[i - 1] ?? 0)) / 2;
    for (let i = period; i < d.length; i++) d[i] = 0.498 * (d[i - period] + d[i - period + 1]);
    map.set(midi, buf);
  }
  return buf;
}

interface Patch {
  partials: [ratio: number, gain: number, type: OscillatorType][];
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  level: number;
  filter?: number;
  vibrato?: number;
}

const PATCHES: Partial<Record<InstrumentId, Patch>> = {
  piano: { partials: [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3, 0.15, 'sine'], [4, 0.06, 'sine']], attack: 0.004, decay: 1.4, sustain: 0, release: 0.12, level: 0.34 },
  epiano: { partials: [[1, 1, 'sine'], [2, 0.25, 'sine'], [7, 0.04, 'sine']], attack: 0.006, decay: 1.8, sustain: 0.12, release: 0.15, level: 0.32 },
  musicbox: { partials: [[1, 1, 'sine'], [4, 0.4, 'sine'], [10, 0.08, 'sine']], attack: 0.002, decay: 1.1, sustain: 0, release: 0.4, level: 0.3 },
  organ: { partials: [[1, 1, 'sine'], [2, 0.6, 'sine'], [3, 0.35, 'sine'], [4, 0.25, 'sine']], attack: 0.02, decay: 0.1, sustain: 1, release: 0.08, level: 0.14 },
  strings: { partials: [[1, 1, 'sawtooth'], [1.004, 0.8, 'sawtooth']], attack: 0.12, decay: 0.3, sustain: 0.8, release: 0.25, level: 0.12, filter: 3200, vibrato: 4 },
  flute: { partials: [[1, 1, 'sine'], [2, 0.18, 'sine'], [3, 0.05, 'triangle']], attack: 0.06, decay: 0.2, sustain: 0.85, release: 0.12, level: 0.28, vibrato: 5 },
  lead: { partials: [[1, 1, 'square'], [1.006, 0.5, 'sawtooth']], attack: 0.008, decay: 0.2, sustain: 0.6, release: 0.1, level: 0.11, filter: 4200 },
  bass: { partials: [[1, 1, 'triangle'], [1, 0.35, 'sawtooth'], [0.5, 0.3, 'sine']], attack: 0.006, decay: 0.7, sustain: 0.35, release: 0.08, level: 0.42, filter: 900 },
  pad: { partials: [[1, 1, 'triangle'], [1.005, 0.7, 'sawtooth'], [0.995, 0.7, 'sawtooth']], attack: 0.35, decay: 0.5, sustain: 0.8, release: 0.6, level: 0.1, filter: 1800 },
};

function drum(ctx: BaseAudioContext, dest: AudioNode, key: number, when: number, vel: number): Voice {
  const nodes: AudioScheduledSourceNode[] = [];
  const env = (gain: number, decay: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain * vel, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + decay);
    g.connect(dest);
    return g;
  };
  const tone = (from: number, to: number, gain: number, decay: number, type: OscillatorType = 'sine') => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, when);
    o.frequency.exponentialRampToValueAtTime(to, when + decay * 0.7);
    o.connect(env(gain, decay));
    o.start(when);
    o.stop(when + decay + 0.02);
    nodes.push(o);
  };
  const hiss = (type: BiquadFilterType, freq: number, gain: number, decay: number, at = 0) => {
    const s = ctx.createBufferSource();
    s.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain * vel, when + at);
    g.gain.exponentialRampToValueAtTime(0.001, when + at + decay);
    s.connect(f).connect(g).connect(dest);
    s.start(when + at);
    s.stop(when + at + decay + 0.02);
    nodes.push(s);
  };
  switch (key) {
    case 35:
    case 36:
      tone(150, 45, 1, 0.35);
      break;
    case 37:
      tone(1700, 900, 0.35, 0.05, 'square');
      break;
    case 38:
    case 40:
      tone(220, 150, 0.45, 0.13, 'triangle');
      hiss('highpass', 1500, 0.55, 0.18);
      break;
    case 39:
      for (const at of [0, 0.012, 0.024]) hiss('bandpass', 1300, 0.7, 0.1, at);
      break;
    case 42:
    case 44:
      hiss('highpass', 7500, 0.35, 0.05);
      break;
    case 46:
      hiss('highpass', 7000, 0.35, 0.3);
      break;
    case 49:
    case 57:
      hiss('highpass', 5000, 0.4, 1.2);
      break;
    case 51:
    case 59:
      hiss('bandpass', 8500, 0.3, 0.5);
      tone(520, 515, 0.08, 0.4, 'square');
      break;
    case 41:
    case 43:
    case 45:
      tone(150, 80, 0.7, 0.3);
      break;
    case 47:
    case 48:
      tone(220, 130, 0.65, 0.28);
      break;
    case 50:
      tone(300, 190, 0.6, 0.24);
      break;
    default:
      hiss('bandpass', midiToFreq(key + 24), 0.4, 0.1);
  }
  return { stop: (at) => nodes.forEach((n) => { try { n.stop(at); } catch { /* already stopped */ } }) };
}

/** A rough sung "ah": sawtooth through two formant filters. */
function formantVoice(ctx: BaseAudioContext, dest: AudioNode, midi: number, when: number, dur: number, vel: number): Voice {
  const freq = midiToFreq(midi);
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = freq;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.5;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, when);
  depth.gain.linearRampToValueAtTime(freq * 0.008, when + 0.4);
  lfo.connect(depth).connect(osc.frequency);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, when);
  amp.gain.linearRampToValueAtTime(0.5 * vel, when + 0.05);
  amp.gain.setValueAtTime(0.5 * vel, when + Math.max(0.05, dur));
  amp.gain.linearRampToValueAtTime(0, when + Math.max(0.05, dur) + 0.12);
  for (const [f, q, g] of [[800, 8, 1], [1150, 9, 0.6], [2900, 10, 0.2]]) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = f;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = g;
    osc.connect(filter).connect(gain).connect(amp);
  }
  amp.connect(dest);
  const end = when + dur + 0.15;
  osc.start(when);
  lfo.start(when);
  osc.stop(end);
  lfo.stop(end);
  return { stop: (at) => { try { osc.stop(at); lfo.stop(at); } catch { /* already stopped */ } } };
}

export function playNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  instrument: InstrumentId,
  midi: number,
  when: number,
  dur: number,
  velocity: number,
): Voice {
  const vel = Math.max(0.05, velocity / 127);
  if (instrument === 'drums') return drum(ctx, dest, midi, when, vel);
  if (instrument === 'voice' || instrument === 'utau') return formantVoice(ctx, dest, midi, when, dur, vel);
  const amp = ctx.createGain();
  amp.connect(dest);

  if (instrument === 'guitar') {
    const s = ctx.createBufferSource();
    s.buffer = pluck(ctx, midi);
    amp.gain.setValueAtTime(0.55 * vel, when);
    amp.gain.setValueAtTime(0.55 * vel, when + dur);
    amp.gain.linearRampToValueAtTime(0, when + dur + 0.1);
    s.connect(amp);
    s.start(when);
    s.stop(when + dur + 0.12);
    return { stop: (at) => { try { s.stop(at); } catch { /* already stopped */ } } };
  }

  const patch = PATCHES[instrument] ?? PATCHES.piano!;
  const peak = patch.level * vel;
  const held = Math.max(dur, patch.attack + 0.01);
  amp.gain.setValueAtTime(0, when);
  amp.gain.linearRampToValueAtTime(peak, when + patch.attack);
  const sustain = Math.max(0.0001, peak * patch.sustain);
  amp.gain.setTargetAtTime(sustain, when + patch.attack, patch.decay / 3);
  amp.gain.setTargetAtTime(0, when + held, patch.release / 3);

  let input: AudioNode = amp;
  if (patch.filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = patch.filter;
    f.connect(amp);
    input = f;
  }
  const freq = midiToFreq(midi);
  const end = when + held + patch.release + 0.05;
  const oscs: OscillatorNode[] = [];
  for (const [ratio, gain, type] of patch.partials) {
    if (freq * ratio > ctx.sampleRate / 2) continue;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq * ratio;
    const g = ctx.createGain();
    g.gain.value = gain;
    o.connect(g).connect(input);
    o.start(when);
    o.stop(end);
    oscs.push(o);
  }
  if (patch.vibrato && oscs.length) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = patch.vibrato;
    const depth = ctx.createGain();
    depth.gain.value = freq * 0.005;
    lfo.connect(depth);
    for (const o of oscs) depth.connect(o.frequency);
    lfo.start(when);
    lfo.stop(end);
    oscs.push(lfo);
  }
  return { stop: (at) => oscs.forEach((o) => { try { o.stop(at); } catch { /* already stopped */ } }) };
}

export function click(ctx: BaseAudioContext, dest: AudioNode, when: number, strength: number) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = strength === 2 ? 1600 : strength === 1 ? 1200 : 900;
  g.gain.setValueAtTime(strength === 2 ? 0.35 : 0.2, when);
  g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
  o.connect(g).connect(dest);
  o.start(when);
  o.stop(when + 0.06);
}
