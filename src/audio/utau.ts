/**
 * A deliberately simple previewer for UTAU voicebanks: it reads oto.ini, pitch-shifts the
 * recorded syllable and loops its vowel. Use UTAU / OpenUtau for real rendering.
 */
import { midiToFreq, type Voice } from './synth';

export interface OtoEntry {
  alias: string;
  /** Path relative to the voicebank folder. */
  file: string;
  offset: number;
  consonant: number;
  cutoff: number;
  preutter: number;
}

export function parseOto(text: string, folder: string): OtoEntry[] {
  const out: OtoEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const file = line.slice(0, eq).trim();
    const [alias, offset, consonant, cutoff, preutter] = line.slice(eq + 1).split(',');
    out.push({
      alias: alias?.trim() || file.replace(/\.wav$/i, ''),
      file: folder ? `${folder}/${file}` : file,
      offset: Number(offset) || 0,
      consonant: Number(consonant) || 0,
      cutoff: Number(cutoff) || 0,
      preutter: Number(preutter) || 0,
    });
  }
  return out;
}

export function decodeOto(bytes: Uint8Array): string {
  for (const enc of ['utf-8', 'shift_jis', 'gbk']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(bytes);
    } catch {
      /* next encoding */
    }
  }
  return new TextDecoder().decode(bytes);
}

const ROMAJI: Record<string, string> = Object.fromEntries(
  ('a あ i い u う e え o お ka か ki き ku く ke け ko こ sa さ shi し su す se せ so そ ta た chi ち tsu つ te て to と ' +
    'na な ni に nu ぬ ne ね no の ha は hi ひ fu ふ he へ ho ほ ma ま mi み mu む me め mo も ya や yu ゆ yo よ ' +
    'ra ら ri り ru る re れ ro ろ wa わ wo を n ん ga が gi ぎ gu ぐ ge げ go ご za ざ ji じ zu ず ze ぜ zo ぞ ' +
    'da だ de で do ど ba ば bi び bu ぶ be べ bo ぼ pa ぱ pi ぴ pu ぷ pe ぺ po ぽ')
    .split(' ')
    .reduce<[string, string][]>((acc, v, i, arr) => (i % 2 === 0 ? [...acc, [v, arr[i + 1]]] : acc), []),
);

/** Estimate the fundamental of a recorded syllable by autocorrelation. */
export function detectPitch(data: Float32Array, rate: number, from: number): number {
  const size = Math.min(4096, data.length - from);
  const minLag = Math.floor(rate / 900);
  const maxLag = Math.min(Math.floor(rate / 60), size - 1);
  if (size < 512) return 0;
  const corr: number[] = [];
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    let e1 = 0;
    let e2 = 0;
    for (let i = 0; i + lag < size; i++) {
      const a = data[from + i];
      const b = data[from + i + lag];
      s += a * b;
      e1 += a * a;
      e2 += b * b;
    }
    const v = e1 && e2 ? s / Math.sqrt(e1 * e2) : 0;
    corr[lag] = v;
    best = Math.max(best, v);
  }
  // First strong peak, which avoids picking an octave below.
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (corr[lag] > best * 0.9 && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) return rate / lag;
  }
  return 0;
}

interface Sample {
  entry: OtoEntry;
  buffer: AudioBuffer;
  freq: number;
}

export class UtauBank {
  private entries = new Map<string, OtoEntry>();
  private samples = new Map<string, Sample>();
  private loading = new Map<string, Promise<void>>();

  constructor(
    public name: string,
    entries: OtoEntry[],
    private read: (file: string) => Promise<Uint8Array>,
  ) {
    for (const e of entries) {
      if (!this.entries.has(e.alias)) this.entries.set(e.alias, e);
      const base = e.file.split('/').pop()!.replace(/\.wav$/i, '');
      if (!this.entries.has(base)) this.entries.set(base, e);
    }
  }

  get size() {
    return this.entries.size;
  }

  find(lyric: string | undefined): OtoEntry | undefined {
    const l = (lyric ?? '').trim() || 'a';
    const kana = ROMAJI[l.toLowerCase()];
    for (const key of [l, `- ${l}`, kana, kana && `- ${kana}`, 'a', 'あ', '- あ', 'ah']) {
      const hit = key ? this.entries.get(key) : undefined;
      if (hit) return hit;
    }
    return this.entries.values().next().value;
  }

  async prepare(ctx: BaseAudioContext, lyrics: (string | undefined)[]): Promise<void> {
    const wanted = new Set(lyrics.map((l) => this.find(l)).filter(Boolean) as OtoEntry[]);
    await Promise.all(
      [...wanted].map((entry) => {
        const key = `${entry.file}|${entry.alias}`;
        if (this.samples.has(key)) return Promise.resolve();
        let job = this.loading.get(key);
        if (!job) {
          job = this.read(entry.file)
            .then((bytes) => ctx.decodeAudioData(bytes.slice().buffer))
            .then((buffer) => {
              const data = buffer.getChannelData(0);
              const from = Math.floor(((entry.offset + entry.consonant) / 1000) * buffer.sampleRate);
              const freq = detectPitch(data, buffer.sampleRate, Math.min(from, Math.max(0, data.length - 4096))) || 261.6;
              this.samples.set(key, { entry, buffer, freq });
            })
            .catch(() => undefined)
            .finally(() => this.loading.delete(key));
          this.loading.set(key, job);
        }
        return job;
      }),
    );
  }

  /** Returns null when the sample is not loaded yet, so the caller can fall back. */
  play(ctx: BaseAudioContext, dest: AudioNode, lyric: string | undefined, midi: number, when: number, dur: number, velocity: number): Voice | null {
    const entry = this.find(lyric);
    const sample = entry && this.samples.get(`${entry.file}|${entry.alias}`);
    if (!sample) return null;
    const { buffer } = sample;
    const rate = midiToFreq(midi) / sample.freq;
    const total = buffer.duration;
    const start = Math.max(0, entry.offset / 1000);
    const end = entry.cutoff < 0 ? Math.min(total, start - entry.cutoff / 1000) : Math.max(start + 0.05, total - entry.cutoff / 1000);
    const fixed = Math.min(end - 0.02, start + entry.consonant / 1000);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = true;
    const span = end - fixed;
    src.loopStart = fixed + span * 0.2;
    src.loopEnd = end - span * 0.1;
    const begin = Math.max(ctx.currentTime, when - entry.preutter / 1000 / rate);
    const stop = when + dur;
    const level = (velocity / 127) * 0.9;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, begin);
    amp.gain.linearRampToValueAtTime(level, begin + 0.015);
    amp.gain.setValueAtTime(level, Math.max(begin + 0.016, stop - 0.02));
    amp.gain.linearRampToValueAtTime(0, stop + 0.04);
    src.connect(amp).connect(dest);
    src.start(begin, start);
    src.stop(stop + 0.05);
    return { stop: (at) => { try { src.stop(at); } catch { /* already stopped */ } } };
  }
}
