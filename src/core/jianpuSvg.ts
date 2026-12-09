/** Lays a project out as numbered-notation sheet pages (SVG, A4 proportions). */
import { PPQ, type Project } from './types';
import { TONIC_SHORT, accidentalSign, barTicks, beatTicks, getScale, toJianpu } from './theory';
import { buildVoices, measureCount, type Piece, type Voice } from './score';

export const PAGE_W = 794;
export const PAGE_H = 1123;
const MARGIN = 48;
const LABEL_W = 56;
const FONT = `'Microsoft YaHei','PingFang SC','Noto Sans CJK SC',Arial,sans-serif`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Line {
  label: string;
  voice: Voice;
}

interface Column {
  tick: number;
  width: number;
  x: number;
}

function measureColumns(lines: Line[], m: number, { tonic, scaleId }: Project): Column[] {
  const widths = new Map<number, number>();
  const need = (tick: number, w: number) => widths.set(tick, Math.max(widths.get(tick) ?? 0, w));
  for (const line of lines) {
    for (const p of line.voice.measures[m]) {
      const accidental = p.notes.some((n) => toJianpu(n.pitch, tonic, scaleId).accidental) ? 8 : 0;
      const lyric = p.notes.find((n) => n.lyric)?.lyric;
      const base = p.underlines >= 2 ? 15 : p.underlines === 1 ? 19 : 24;
      need(p.start, Math.max(base + accidental + (p.dot ? 6 : 0), lyric ? lyric.length * 12 + 6 : 0));
      for (let d = 1; d <= p.dashes; d++) need(p.start + d * PPQ, 22);
    }
  }
  return [...widths].sort((a, b) => a[0] - b[0]).map(([tick, width]) => ({ tick, width, x: 0 }));
}

function digitSvg(x: number, y: number, piece: Piece, project: Project): { svg: string; top: number; bottom: number } {
  const parts: string[] = [];
  const text = (tx: number, ty: number, s: string, size = 17) =>
    parts.push(`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" font-size="${size}" text-anchor="middle">${s}</text>`);
  const underlineSpace = piece.underlines * 4;
  let baseline = y;
  let top = y - 14;
  let bottom = y + 2 + underlineSpace;
  if (!piece.notes.length) {
    text(x, y, '0');
  } else {
    // Chords stack upwards, lowest note on the baseline.
    const ordered = [...piece.notes].sort((a, b) => a.pitch - b.pitch);
    ordered.forEach((note, i) => {
      const j = toJianpu(note.pitch, project.tonic, project.scaleId);
      const below = j.octave < 0 ? -j.octave : 0;
      const dy0 = i === 0 ? underlineSpace + 6 : 4; // stacked notes keep dots close to their own digit
      if (i > 0) baseline = top - 3 - below * 8;
      text(x, baseline, String(j.digit));
      if (j.accidental) text(x - 9, baseline - 6, accidentalSign(j.accidental), 11);
      for (let d = 0; d < below; d++) {
        const dy = baseline + dy0 + d * 5;
        parts.push(`<circle cx="${x}" cy="${dy}" r="1.7"/>`);
        bottom = Math.max(bottom, dy + 2);
      }
      top = baseline - 13;
      for (let d = 0; d < j.octave; d++) {
        parts.push(`<circle cx="${x}" cy="${top - 2 - d * 5}" r="1.7"/>`);
      }
      if (j.octave > 0) top -= j.octave * 5 + 1;
    });
  }
  if (piece.dot) parts.push(`<circle cx="${x + 9}" cy="${y - 5}" r="1.7"/>`);
  return { svg: parts.join(''), top, bottom };
}

export interface JianpuOptions {
  groupIds?: string[];
  lang?: 'zh' | 'en';
}

export function renderJianpu(project: Project, options: JianpuOptions = {}): string[] {
  const included = project.groups.filter((g) => g.kind !== 'drum' && (!options.groupIds || options.groupIds.includes(g.id)));
  const notes = project.notes.filter((n) => included.some((g) => g.id === n.groupId));
  const total = measureCount(project, notes);
  const lines: Line[] = [];
  for (const group of included) {
    const own = notes.filter((n) => n.groupId === group.id);
    if (!own.length) continue;
    buildVoices(project, own, total).forEach((voice, i) => lines.push({ label: i ? '' : group.name, voice }));
  }
  if (!lines.length) lines.push({ label: '', voice: buildVoices(project, [], total)[0] });

  const labelW = lines.length > 1 ? LABEL_W : 0;
  const usable = PAGE_W - MARGIN * 2 - labelW;
  const columns = Array.from({ length: total }, (_, m) => measureColumns(lines, m, project));
  const natural = columns.map((cols) => cols.reduce((s, c) => s + c.width, 0) + 20);

  const systems: number[][] = [];
  let row: number[] = [];
  let width = 0;
  for (let m = 0; m < total; m++) {
    if (row.length && (width + natural[m] > usable || row.length >= 6)) {
      systems.push(row);
      row = [];
      width = 0;
    }
    row.push(m);
    width += natural[m];
  }
  if (row.length) systems.push(row);

  const bar = barTicks(project.timeSig);
  const group = project.timeSig.denominator === 8 && project.timeSig.numerator % 3 === 0 ? beatTicks(project.timeSig) * 3 : PPQ;

  const pages: string[][] = [[]];
  const scale = getScale(project.scaleId);
  const scaleName = options.lang === 'en' ? scale.en : scale.zh;
  pages[0].push(
    `<text x="${PAGE_W / 2}" y="${MARGIN + 20}" font-size="24" text-anchor="middle" font-weight="bold">${esc(project.name)}</text>`,
    `<text x="${MARGIN}" y="${MARGIN + 52}" font-size="15">1=${TONIC_SHORT[project.tonic]}  ${project.timeSig.numerator}/${project.timeSig.denominator}  ♩=${project.bpm}  ${esc(scaleName)}</text>`,
  );
  let y = MARGIN + 80;

  for (const system of systems) {
    // Row heights depend on how tall the chords are in this system.
    const heights = lines.map((line) => {
      let up = 24;
      let down = 16;
      let lyric = false;
      for (const m of system) {
        for (const p of line.voice.measures[m]) {
          const d = digitSvg(0, 0, p, project);
          up = Math.max(up, -d.top + (p.triplet || p.tie ? 14 : 6));
          down = Math.max(down, d.bottom + 6);
          if (p.notes.some((n) => n.lyric)) lyric = true;
        }
      }
      return { up, down: down + (lyric ? 18 : 0), lyric };
    });
    const systemH = heights.reduce((s, h) => s + h.up + h.down, 0);
    if (y + systemH > PAGE_H - MARGIN && y > MARGIN + 80) {
      pages.push([]);
      y = MARGIN;
    }
    const out = pages[pages.length - 1];

    const sum = system.reduce((s, m) => s + natural[m], 0);
    const stretch = system === systems[systems.length - 1] && sum < usable * 0.7 ? 1.15 : usable / sum;
    let x = MARGIN + labelW;
    const barXs = [x];
    for (const m of system) {
      let cx = x + 10 * stretch;
      for (const col of columns[m]) {
        col.x = cx + (col.width * stretch) / 2;
        cx += col.width * stretch;
      }
      x += natural[m] * stretch;
      barXs.push(x);
    }

    out.push(`<text x="${MARGIN}" y="${y + 6}" font-size="10" fill="#666">${system[0] + 1}</text>`);
    let top = y;
    let firstBaseline = 0;
    let lastBaseline = 0;
    lines.forEach((line, li) => {
      const base = top + heights[li].up;
      if (li === 0) firstBaseline = base;
      lastBaseline = base;
      if (labelW && line.label) out.push(`<text x="${MARGIN}" y="${base - 2}" font-size="12">${esc(line.label.slice(0, 5))}</text>`);
      for (const m of system) {
        const pieces = line.voice.measures[m];
        const xOf = (tick: number) => columns[m].find((c) => c.tick === tick)!.x;
        for (const p of pieces) {
          const px = xOf(p.start);
          const d = digitSvg(px, base, p, project);
          out.push(d.svg);
          for (let k = 1; k <= p.dashes; k++) {
            out.push(`<rect x="${(xOf(p.start + k * PPQ) - 6).toFixed(1)}" y="${base - 7}" width="12" height="1.8"/>`);
          }
          const lyric = p.notes.find((n) => n.lyric)?.lyric;
          if (lyric && !p.tied) {
            out.push(`<text x="${px.toFixed(1)}" y="${base + heights[li].down - 4}" font-size="13" text-anchor="middle">${esc(lyric)}</text>`);
          }
          if (p.tie) {
            // The partner may sit in the next bar; at a line break the arc runs to the margin.
            const next = p.start + p.duration;
            const partner = system.flatMap((i) => columns[i]).find((c) => c.tick === next);
            const x2 = partner ? partner.x : barXs[system.indexOf(m) + 1] + 8;
            const ay = d.top - 2;
            out.push(`<path d="M ${px} ${ay} Q ${(px + x2) / 2} ${ay - 9} ${x2} ${ay}" fill="none" stroke="#000" stroke-width="1"/>`);
          }
        }
        // Underlines join notes that share a beat.
        for (let level = 1; level <= 3; level++) {
          let run: Piece[] = [];
          const flush = () => {
            if (run.length) {
              const x1 = xOf(run[0].start) - 7;
              const x2 = xOf(run[run.length - 1].start) + 7;
              out.push(`<rect x="${x1.toFixed(1)}" y="${base + 3 + (level - 1) * 4}" width="${(x2 - x1).toFixed(1)}" height="1.3"/>`);
            }
            run = [];
          };
          for (const p of pieces) {
            const beat = Math.floor((p.start - m * bar) / group);
            if (run.length && Math.floor((run[0].start - m * bar) / group) !== beat) flush();
            if (p.underlines >= level) run.push(p);
            else flush();
          }
          flush();
        }
        // Triplet brackets.
        const triplets = pieces.filter((p) => p.triplet);
        const seen = new Set<number>();
        for (const p of triplets) {
          const beat = Math.floor((p.start - m * bar) / PPQ);
          if (seen.has(beat)) continue;
          seen.add(beat);
          const same = triplets.filter((q) => Math.floor((q.start - m * bar) / PPQ) === beat);
          const x1 = xOf(same[0].start);
          const x2 = xOf(same[same.length - 1].start);
          out.push(`<text x="${(x1 + x2) / 2}" y="${base - heights[li].up + 11}" font-size="11" text-anchor="middle" font-style="italic">⌒3⌒</text>`);
        }
      }
      top += heights[li].up + heights[li].down;
    });
    const barTop = firstBaseline - 16;
    const barBottom = lastBaseline + 6;
    barXs.forEach((bx, i) => {
      if (i === 0 && lines.length === 1) return;
      const final = i === barXs.length - 1 && system === systems[systems.length - 1];
      out.push(`<rect x="${(bx - 0.6).toFixed(1)}" y="${barTop}" width="1.2" height="${barBottom - barTop}"/>`);
      if (final) out.push(`<rect x="${(bx + 3).toFixed(1)}" y="${barTop}" width="3.5" height="${barBottom - barTop}"/>`);
    });
    y += systemH + 22;
  }

  return pages.map(
    (body, i) =>
      `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${PAGE_H}" viewBox="0 0 ${PAGE_W} ${PAGE_H}" font-family="${FONT}" fill="#000">` +
      `<rect width="${PAGE_W}" height="${PAGE_H}" fill="#fff"/>${body.join('')}` +
      (pages.length > 1 ? `<text x="${PAGE_W / 2}" y="${PAGE_H - 20}" font-size="11" text-anchor="middle">${i + 1} / ${pages.length}</text>` : '') +
      `</svg>`,
  );
}

/** All pages stacked into one tall SVG (for single-image export). */
export function stackPages(pages: string[]): { svg: string; width: number; height: number } {
  const height = PAGE_H * pages.length;
  const inner = pages.map((p, i) => p.replace('<svg ', `<svg x="0" y="${i * PAGE_H}" `)).join('');
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${height}" viewBox="0 0 ${PAGE_W} ${height}">${inner}</svg>`,
    width: PAGE_W,
    height,
  };
}
