/** The coordinate-plane editor: x is time, y is pitch. */
import { useEffect, useRef } from 'react';
import { uid, type Note, type Project } from '../core/types';
import { accent, accidentalSign, barTicks, beatTicks, durationName, inScale, jianpuLabel, noteName, solfege, spellPitch, toJianpu } from '../core/theory';
import { bounds, ceilTo, floorTo } from '../core/edit';
import { DRUM_LANES } from '../core/library';
import { player } from '../audio/player';
import { L, activeGroup, commit, currentSnap, endGesture, getState, placeStartSnap, placeTicks, preview, setState, subscribe, type AppState } from '../state/store';
import { addNotes, auditionNote, deleteNotes, rollSize, select, setCursor, zoom } from '../state/actions';
import { noteMenu, emptyMenu, editLyric } from './menus';
import { menuDismissals } from './dialogs';

/** Numbered-notation digit with real octave dots above or below it. Returns its width. */
function drawDegree(c: CanvasRenderingContext2D, pitch: number, tonic: number, scaleId: string, x: number, y: number, size: number): number {
  const j = toJianpu(pitch, tonic, scaleId);
  const text = accidentalSign(j.accidental) + j.digit;
  c.textAlign = 'left';
  c.fillText(text, x, y + 0.5);
  const width = c.measureText(text).width;
  const mid = x + width - c.measureText(String(j.digit)).width / 2;
  for (let d = 0; d < Math.min(Math.abs(j.octave), 3); d++) {
    c.beginPath();
    c.arc(mid, y + Math.sign(-j.octave) * (size * 0.55 + 1.5 + d * 3.5), 1.4, 0, Math.PI * 2);
    c.fill();
  }
  return width;
}

const GUTTER = 88;
const RULER = 28;
const BAR = 11;

export function rowsFor(s: Pick<AppState, 'project' | 'chromatic' | 'activeGroupId'>): { rows: number[]; drum: boolean } {
  const project = s.project!;
  const active = project.groups.find((g) => g.id === s.activeGroupId);
  const drum = active?.kind === 'drum';
  const drumGroups = new Set(project.groups.filter((g) => g.kind === 'drum').map((g) => g.id));
  const used = new Set(project.notes.filter((n) => drumGroups.has(n.groupId) === drum).map((n) => n.pitch));
  if (drum) {
    const rows = DRUM_LANES.map((l) => l.key);
    for (const p of used) if (!rows.includes(p)) rows.push(p);
    return { rows, drum };
  }
  const rows: number[] = [];
  for (let p = 24; p <= 108; p++) {
    if (s.chromatic || inScale(p, project.tonic, project.scaleId) || used.has(p)) rows.push(p);
  }
  for (const p of used) if (p < 24 || p > 108) rows.push(p);
  rows.sort((a, b) => a - b);
  return { rows, drum };
}

/** Fractional row index of a fractional pitch (and the inverse). */
export function pitchToRow(rows: number[], pitch: number): number {
  if (pitch <= rows[0]) return 0;
  for (let i = 1; i < rows.length; i++) {
    if (pitch <= rows[i]) return i - 1 + (pitch - rows[i - 1]) / (rows[i] - rows[i - 1]);
  }
  return rows.length - 1;
}

export function rowToPitch(rows: number[], row: number): number {
  const r = Math.max(0, Math.min(rows.length - 1, row));
  const i = Math.floor(r);
  const next = rows[Math.min(rows.length - 1, i + 1)];
  // Drum keys are not sorted by number, so snap to a lane.
  if (next < rows[i]) return rows[Math.round(r)];
  return rows[i] + (next - rows[i]) * (r - i);
}

function geometry(width: number, height: number) {
  const s = getState();
  const project = s.project!;
  const { rows, drum } = rowsFor(s);
  const { view } = s;
  const perTick = view.pxPerBeat / beatTicks(project.timeSig);
  const plotW = width - GUTTER - BAR;
  const plotH = height - RULER - BAR;
  const centerRow = drum ? (rows.length * view.rowHeight <= plotH ? (rows.length - 1) / 2 : drumRow(rows, view.centerPitch)) : pitchToRow(rows, view.centerPitch);
  const rowTop = (row: number) => RULER + plotH / 2 - (row - centerRow + 0.5) * view.rowHeight;
  return {
    project, rows, drum, view, perTick, plotW, plotH, centerRow, rowTop,
    x: (tick: number) => GUTTER + (tick - view.scrollX) * perTick,
    tickAt: (px: number) => view.scrollX + (px - GUTTER) / perTick,
    rowAt: (py: number) => Math.round(centerRow + (RULER + plotH / 2 - py) / view.rowHeight),
    yOfPitch: (pitch: number) => rowTop(rows.indexOf(pitch)),
    endTick: Math.max(
      project.notes.reduce((m, n) => Math.max(m, n.start + n.duration), 0) + barTicks(project.timeSig) * 8,
      view.scrollX + plotW / perTick,
    ),
  };
}

function drumRow(rows: number[], center: number) {
  // centerPitch doubles as a lane position in the drum grid (36..50 spans the lanes).
  return Math.max(0, Math.min(rows.length - 1, center - 39));
}

type Geo = ReturnType<typeof geometry>;

function visibleNotes(g: Geo): Note[] {
  const groups = new Map(g.project.groups.map((gr) => [gr.id, gr]));
  return g.project.notes.filter((n) => {
    const group = groups.get(n.groupId);
    return group && !group.hidden && (group.kind === 'drum') === g.drum;
  });
}

function noteAt(g: Geo, px: number, py: number): Note | null {
  const active = getState().activeGroupId;
  let found: Note | null = null;
  for (const n of visibleNotes(g)) {
    const x1 = g.x(n.start);
    const x2 = Math.max(x1 + 8, g.x(n.start + n.duration));
    const y = g.yOfPitch(n.pitch);
    if (px >= x1 && px < x2 && py >= y && py < y + g.view.rowHeight) {
      if (!found || n.groupId === active) found = n;
    }
  }
  return found;
}

type Drag =
  | {
      kind: 'note'; x: number; y: number; note: Note; before: Project; wasSelected: boolean; lastPitch: number;
      /** Each direction wakes up on its own, so a drag can change pitch and then length. */
      movedX: boolean; movedY: boolean;
      /** Alt was held at any point of this drag: move instead of resize. */
      alt: boolean;
      edge: boolean;
      /** This click only woke the window or closed a menu. */
      inert: boolean;
    }
  | { kind: 'empty'; x: number; y: number; moved: boolean; base: Set<string>; tick: number; originRow: number; inert: boolean }
  | { kind: 'pan'; x: number; y: number; scrollX: number; centerRow: number }
  | { kind: 'hbar'; x: number; y: number; scrollX: number; centerRow: number }
  | { kind: 'vbar'; x: number; y: number; scrollX: number; centerRow: number }
  | { kind: 'ruler' };

export function PianoRoll() {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const box = wrap.current!;
    const g2d = canvas.getContext('2d')!;
    let width = 0;
    let height = 0;
    let frame = 0;
    let drag: Drag | null = null;
    let band: { x1: number; y1: number; x2: number; y2: number } | null = null;
    let hover: { x: number; y: number } | null = null;
    let focusedAt = -Infinity;
    const focused = () => {
      focusedAt = performance.now();
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const resize = () => {
      width = box.clientWidth;
      height = box.clientHeight;
      canvas.width = width * devicePixelRatio;
      canvas.height = height * devicePixelRatio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      rollSize.width = width - GUTTER - BAR;
      rollSize.height = height - RULER - BAR;
      schedule();
    };

    function draw() {
      frame = 0;
      const state = getState();
      if (!state.project || width === 0) return;
      let g = geometry(width, height);

      // Follow the playhead by turning the page.
      if (player.playing && !drag) {
        const px = g.x(player.position());
        if (px > width - BAR - 24 || px < GUTTER) {
          setState({ view: { ...state.view, scrollX: Math.max(0, player.position() - 24 / g.perTick) } });
          g = geometry(width, height);
        }
      }

      const css = getComputedStyle(box);
      const color = (name: string) => css.getPropertyValue(name).trim();
      const bg = color('--bg');
      const panel = color('--panel');
      const text = color('--text');
      const accentColor = color('--accent');
      const grid = color('--grid');
      const row = color('--row');
      const { view, rows, project, drum } = g;
      const h = view.rowHeight;
      const c = g2d;
      c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      c.fillStyle = bg;
      c.fillRect(0, 0, width, height);

      const plotRight = width - BAR;
      const plotBottom = height - BAR;

      c.save();
      c.beginPath();
      c.rect(GUTTER, RULER, plotRight - GUTTER, plotBottom - RULER);
      c.clip();

      // Rows
      rows.forEach((pitch, i) => {
        const y = g.rowTop(i);
        if (y > plotBottom || y + h < RULER) return;
        const outside = !drum && !inScale(pitch, project.tonic, project.scaleId);
        const tonicRow = !drum && (pitch - project.tonic) % 12 === 0;
        if (outside || (drum && i % 2)) {
          c.fillStyle = row;
          c.fillRect(GUTTER, y, plotRight - GUTTER, h);
        }
        if (tonicRow) {
          c.globalAlpha = 0.08;
          c.fillStyle = accentColor;
          c.fillRect(GUTTER, y, plotRight - GUTTER, h);
          c.globalAlpha = 1;
        }
        c.fillStyle = grid;
        c.fillRect(GUTTER, Math.round(y + h) - 1, plotRight - GUTTER, 1);
      });

      // Time grid
      const beat = beatTicks(project.timeSig);
      const bar = barTicks(project.timeSig);
      const snap = currentSnap();
      const step = snap * g.perTick >= 8 ? snap : beat * g.perTick >= 8 ? beat : bar;
      for (let k = Math.floor(view.scrollX / step); ; k++) {
        const t = k * step;
        const x = Math.round(g.x(t));
        if (x > plotRight) break;
        const isBar = Math.abs(t % bar) < 0.5;
        const isBeat = Math.abs(t % beat) < 0.5;
        c.fillStyle = isBar ? text : grid;
        c.globalAlpha = isBar ? 0.45 : isBeat ? 1 : 0.45;
        c.fillRect(x, RULER, 1, plotBottom - RULER);
      }
      c.globalAlpha = 1;

      // Notes
      const notes = visibleNotes(g);
      const groups = new Map(project.groups.map((gr) => [gr.id, gr]));
      const lineMode = state.settings.noteStyle === 'line';

      if (lineMode && !drum) {
        for (const group of project.groups) {
          if (group.kind === 'chord' || group.hidden) continue;
          const own = notes.filter((n) => n.groupId === group.id).sort((a, b) => a.start - b.start || b.pitch - a.pitch);
          c.strokeStyle = group.color;
          c.lineWidth = 2;
          c.globalAlpha = 0.65;
          c.beginPath();
          let last = -1;
          for (const n of own) {
            if (n.start === last) continue; // top note of a chord carries the line
            const x = g.x(n.start) + 6;
            const y = g.yOfPitch(n.pitch) + h / 2;
            if (last < 0) c.moveTo(x, y);
            else c.lineTo(x, y);
            last = n.start;
          }
          c.stroke();
          c.globalAlpha = 1;
        }
      }

      for (const n of notes) {
        const group = groups.get(n.groupId)!;
        const x = g.x(n.start);
        const w = Math.max(4, n.duration * g.perTick - 1);
        const y = g.yOfPitch(n.pitch);
        if (x > plotRight || x + w < GUTTER || y > plotBottom || y + h < RULER) continue;
        const fill = n.color ?? group.color;
        const selected = state.selection.has(n.id);
        const marked = state.highlight.has(n.id);
        c.globalAlpha = group.muted ? 0.35 : 1;
        c.fillStyle = fill;
        if (lineMode) {
          const r = Math.min(7, h / 2 - 2);
          c.globalAlpha *= 0.45;
          c.fillRect(x + 6, y + h / 2 - 2.5, Math.max(0, w - 6), 5);
          c.globalAlpha = group.muted ? 0.35 : 1;
          c.beginPath();
          c.arc(x + 6, y + h / 2, r, 0, Math.PI * 2);
          c.fill();
          if (selected || marked) {
            c.strokeStyle = selected ? text : accentColor;
            c.lineWidth = 2;
            c.beginPath();
            c.arc(x + 6, y + h / 2, r + 2.5, 0, Math.PI * 2);
            c.stroke();
            c.strokeRect(x + 1, y + 2, w - 1, h - 4);
          }
        } else {
          c.beginPath();
          c.roundRect(x + 0.5, y + 1.5, w, h - 3, Math.min(5, h / 4));
          c.fill();
          if (selected || marked) {
            c.strokeStyle = selected ? text : accentColor;
            c.lineWidth = marked ? 3 : 2;
            c.setLineDash(marked && !selected ? [4, 3] : []);
            c.stroke();
            c.setLineDash([]);
          }
          if (w > 18 && h >= 16 && !drum) {
            c.fillStyle = '#fff';
            const size = Math.min(13, h - 8);
            c.font = `${size}px system-ui, "Microsoft YaHei"`;
            c.textBaseline = 'middle';
            c.save();
            c.beginPath();
            c.rect(x, y, w, h);
            c.clip();
            const used = drawDegree(c, n.pitch, project.tonic, project.scaleId, x + 5, y + h / 2, size);
            if (n.lyric) c.fillText(n.lyric, x + used + 11, y + h / 2 + 0.5);
            c.restore();
          }
        }
        c.globalAlpha = 1;
      }

      // Placement ghost
      if (hover && !drag && !player.playing && hover.x > GUTTER && hover.x < plotRight && hover.y > RULER && hover.y < plotBottom) {
        const i = g.rowAt(hover.y);
        const group = activeGroup();
        if (rows[i] !== undefined && group && !noteAt(g, hover.x, hover.y)) {
          const t = floorTo(g.tickAt(hover.x), placeStartSnap());
          c.globalAlpha = 0.28;
          c.fillStyle = group.color;
          c.fillRect(g.x(t), g.rowTop(i) + 1.5, placeTicks() * g.perTick - 1, h - 3);
          c.globalAlpha = 1;
        }
      }

      if (band) {
        c.fillStyle = accentColor;
        c.globalAlpha = 0.15;
        c.fillRect(band.x1, band.y1, band.x2 - band.x1, band.y2 - band.y1);
        c.globalAlpha = 1;
        c.strokeStyle = accentColor;
        c.lineWidth = 1;
        c.strokeRect(band.x1 + 0.5, band.y1 + 0.5, band.x2 - band.x1, band.y2 - band.y1);
      }

      c.fillStyle = accentColor;
      c.fillRect(Math.round(g.x(state.cursor)), RULER, 2, plotBottom - RULER);
      if (player.playing) {
        c.fillStyle = '#ff5964';
        c.fillRect(Math.round(g.x(player.position())), RULER, 2, plotBottom - RULER);
      }
      c.restore();

      // Ruler
      c.fillStyle = panel;
      c.fillRect(0, 0, width, RULER);
      c.save();
      c.beginPath();
      c.rect(GUTTER, 0, plotRight - GUTTER, RULER);
      c.clip();
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      const showBeats = beat * g.perTick >= 26;
      for (let k = Math.floor(view.scrollX / beat); ; k++) {
        const t = k * beat;
        const x = Math.round(g.x(t));
        if (x > plotRight) break;
        const inBar = Math.round((t % bar) / beat);
        if (inBar === 0) {
          const nth = Math.round(t / bar);
          c.fillStyle = text;
          c.fillRect(x, 8, 1, RULER - 8);
          if (bar * g.perTick > 26 || nth % 4 === 0) {
            c.font = 'bold 12px system-ui';
            c.fillText(String(nth + 1), x + 4, 11);
          }
        } else if (showBeats) {
          c.fillStyle = text;
          c.globalAlpha = accent(inBar, project.timeSig) ? 0.8 : 0.45;
          c.font = '10px system-ui';
          c.fillText(String(inBar + 1), x + 3, 20);
          c.fillRect(x, RULER - 5, 1, 5);
          c.globalAlpha = 1;
        }
      }
      const cx = g.x(state.cursor);
      c.fillStyle = accentColor;
      c.beginPath();
      c.moveTo(cx - 6, RULER - 9);
      c.lineTo(cx + 8, RULER - 9);
      c.lineTo(cx + 1, RULER);
      c.fill();
      c.restore();

      // Pitch labels
      c.fillStyle = panel;
      c.fillRect(0, RULER, GUTTER, plotBottom - RULER);
      c.save();
      c.beginPath();
      c.rect(0, RULER, GUTTER, plotBottom - RULER);
      c.clip();
      c.textBaseline = 'middle';
      const hoverRow = hover && hover.y > RULER ? g.rowAt(hover.y) : -1;
      rows.forEach((pitch, i) => {
        const y = g.rowTop(i);
        if (y > plotBottom || y + h < RULER) return;
        if (i === hoverRow) {
          c.globalAlpha = 0.2;
          c.fillStyle = accentColor;
          c.fillRect(0, y, GUTTER, h);
          c.globalAlpha = 1;
        }
        c.fillStyle = text;
        const size = Math.max(9, Math.min(14, h - 6));
        if (drum) {
          const lane = DRUM_LANES.find((l) => l.key === pitch);
          c.font = `${size}px system-ui, "Microsoft YaHei"`;
          c.textAlign = 'left';
          c.fillText(lane ? L(lane.zh, lane.en) : noteName(pitch), 8, y + h / 2);
        } else {
          const tonicRow = (pitch - project.tonic) % 12 === 0;
          c.globalAlpha = inScale(pitch, project.tonic, project.scaleId) ? 1 : 0.5;
          c.font = `${tonicRow ? 'bold ' : ''}${size}px system-ui`;
          const used = drawDegree(c, pitch, project.tonic, project.scaleId, 8, y + h / 2, size);
          c.globalAlpha *= 0.55;
          c.font = `${Math.max(8, size - 3)}px system-ui`;
          c.textAlign = 'right';
          // The accidental is already on the digit; drop the solfège if the two sides would touch.
          const letter = spellPitch(pitch, project.tonic, project.scaleId);
          const both = `${solfege(pitch, project.tonic, project.scaleId, false)} ${letter}`;
          const fits = h >= 22 && 8 + used + 6 + c.measureText(both).width <= GUTTER - 6;
          c.fillText(fits ? both : letter, GUTTER - 6, y + h / 2);
          c.globalAlpha = 1;
        }
        c.fillStyle = grid;
        c.fillRect(0, Math.round(y + h) - 1, GUTTER, 1);
      });
      c.restore();
      c.fillStyle = grid;
      c.fillRect(GUTTER - 1, 0, 1, plotBottom);
      c.fillRect(0, RULER - 1, width, 1);

      // Scrollbars
      c.fillStyle = panel;
      c.fillRect(GUTTER, plotBottom, plotRight - GUTTER, BAR);
      c.fillRect(plotRight, RULER, BAR, plotBottom - RULER);
      c.fillRect(0, plotBottom, GUTTER, BAR);
      c.fillStyle = grid;
      const thumbW = Math.max(30, (g.plotW * (g.plotW / g.perTick)) / g.endTick);
      c.beginPath();
      c.roundRect(GUTTER + (view.scrollX / g.endTick) * g.plotW, plotBottom + 2, Math.min(g.plotW, thumbW), BAR - 4, 4);
      const shown = g.plotH / h;
      if (shown < rows.length) {
        const thumbH = Math.max(30, (shown / rows.length) * g.plotH);
        const pos = 1 - g.centerRow / Math.max(1, rows.length - 1);
        c.roundRect(plotRight + 2, RULER + pos * (g.plotH - thumbH), BAR - 4, thumbH, 4);
      }
      c.fill();

      if (player.playing) schedule();
    }

    const local = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const setCenterRow = (g: Geo, rowIndex: number) => {
      const r = Math.max(0, Math.min(g.rows.length - 1, rowIndex));
      const centerPitch = g.drum ? r + 39 : rowToPitch(g.rows, r);
      setState({ view: { ...getState().view, centerPitch } });
    };
    const setScrollX = (tick: number) => setState({ view: { ...getState().view, scrollX: Math.max(0, tick) } });

    const down = (e: PointerEvent) => {
      if (!getState().project) return;
      // Windows delivers the focus event just before the click that caused it.
      const waking = !document.hasFocus() || performance.now() - focusedAt < 250;
      const inert = menuDismissals.has(e) || (getState().settings.ignoreFocusClick && waking);
      focusedAt = -Infinity;
      (document.activeElement as HTMLElement | null)?.blur();
      const { x, y } = local(e);
      const g = geometry(width, height);
      const state = getState();
      if (state.menu) setState({ menu: null });
      canvas.setPointerCapture(e.pointerId);
      const pan = { x, y, scrollX: g.view.scrollX, centerRow: g.centerRow };
      if (e.button === 1) {
        e.preventDefault();
        drag = { kind: 'pan', ...pan };
        return;
      }
      if (y > height - BAR && x > GUTTER) {
        drag = { kind: 'hbar', ...pan };
        setScrollX(((x - GUTTER) / g.plotW) * g.endTick - g.plotW / g.perTick / 2);
        return;
      }
      if (x > width - BAR && y > RULER) {
        drag = { kind: 'vbar', ...pan };
        setCenterRow(g, (1 - (y - RULER) / g.plotH) * (g.rows.length - 1));
        return;
      }
      if (y < RULER) {
        if (x > GUTTER && e.button === 0) {
          drag = { kind: 'ruler' };
          setCursor(floorTo(g.tickAt(x), currentSnap()));
        }
        return;
      }
      const rowIndex = g.rowAt(y);
      if (x < GUTTER) {
        const group = activeGroup();
        const pitch = g.rows[rowIndex];
        if (group && pitch !== undefined) player.preview({ id: '', pitch, start: 0, duration: 480, groupId: group.id, velocity: 96 }, group);
        return;
      }
      const hit = noteAt(g, x, y);
      if (e.button === 2) {
        if (hit) {
          if (!state.selection.has(hit.id)) select([hit.id]);
          noteMenu(e.clientX, e.clientY, hit);
        } else {
          emptyMenu(e.clientX, e.clientY, floorTo(Math.max(0, g.tickAt(x)), currentSnap()));
        }
        return;
      }
      if (e.button !== 0) return;
      if (hit) {
        const wasSelected = state.selection.has(hit.id);
        if (e.ctrlKey || e.metaKey) {
          const next = new Set(state.selection);
          if (wasSelected) next.delete(hit.id);
          else next.add(hit.id);
          select(next);
          return;
        }
        if (!wasSelected) select(e.shiftKey ? [...state.selection, hit.id] : [hit.id]);
        if (!g.drum && !state.settings.clickDelete) auditionNote(hit);
        const edge = x > g.x(hit.start + hit.duration) - 7 && g.x(hit.start + hit.duration) - g.x(hit.start) > 16;
        drag = {
          kind: 'note', x, y, note: hit, before: state.project!, wasSelected, lastPitch: hit.pitch,
          movedX: false, movedY: false, alt: e.altKey, edge, inert,
        };
      } else {
        drag = {
          kind: 'empty', x, y, moved: false, inert,
          base: e.ctrlKey || e.metaKey || e.shiftKey ? new Set(state.selection) : new Set(),
          tick: g.tickAt(x), originRow: rowIndex,
        };
      }
    };

    const move = (e: PointerEvent) => {
      if (!getState().project) return;
      const { x, y } = local(e);
      hover = { x, y };
      const g = geometry(width, height);
      if (!drag) {
        const hit = x > GUTTER && y > RULER ? noteAt(g, x, y) : null;
        let cursor = 'default';
        if (hit) {
          const edge = x > g.x(hit.start + hit.duration) - 7;
          cursor = getState().settings.horizontalDrag === 'move' ? (edge ? 'ew-resize' : 'move') : 'grab';
          canvas.title = `${jianpuLabel(hit.pitch, g.project.tonic, g.project.scaleId)} ${noteName(hit.pitch)} · ${durationName(hit.duration, getState().settings.language)}`;
        } else {
          canvas.title = '';
          if (x > GUTTER && y > RULER && x < width - BAR && y < height - BAR) cursor = 'crosshair';
        }
        canvas.style.cursor = cursor;
        schedule();
        return;
      }
      if (drag.kind === 'pan') {
        setScrollX(drag.scrollX - (x - drag.x) / g.perTick);
        setCenterRow(g, drag.centerRow + (y - drag.y) / g.view.rowHeight);
      } else if (drag.kind === 'hbar') {
        setScrollX(((x - GUTTER) / g.plotW) * g.endTick - g.plotW / g.perTick / 2);
      } else if (drag.kind === 'vbar') {
        setCenterRow(g, (1 - (y - RULER) / g.plotH) * (g.rows.length - 1));
      } else if (drag.kind === 'ruler') {
        setCursor(floorTo(Math.max(0, g.tickAt(x)), currentSnap()));
      } else if (drag.kind === 'empty') {
        if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 5) return;
        drag.moved = true;
        const x0 = g.x(drag.tick);
        band = { x1: Math.min(x0, x), x2: Math.max(x0, x), y1: Math.min(drag.y, y), y2: Math.max(drag.y, y) };
        const next = new Set(drag.base);
        for (const n of visibleNotes(g)) {
          const nx = g.x(n.start);
          const ny = g.yOfPitch(n.pitch);
          if (nx < band.x2 && g.x(n.start + n.duration) > band.x1 && ny < band.y2 && ny + g.view.rowHeight > band.y1) next.add(n.id);
        }
        select(next);
      } else {
        const dx = x - drag.x;
        const dy = y - drag.y;
        drag.movedX ||= Math.abs(dx) > 8;
        drag.movedY ||= Math.abs(dy) > 8;
        drag.alt ||= e.altKey;
        if (!drag.movedX && !drag.movedY) return;
        const resize = !drag.alt && (getState().settings.horizontalDrag === 'length' || drag.edge);
        const snap = currentSnap();
        const selection = getState().selection;
        const original = drag.before.notes.filter((n) => selection.has(n.id));
        const rowDelta = drag.movedY ? Math.round(-dy / g.view.rowHeight) : 0;
        // Less than half a cell sideways changes nothing, even for notes that sit off the grid.
        const rawDelta = drag.movedX && Math.abs(dx / g.perTick) >= snap / 2 ? dx / g.perTick : 0;
        const anchor = drag.note;
        let lengthDelta = 0;
        let startDelta = 0;
        if (resize) {
          const end = anchor.start + anchor.duration + rawDelta;
          const snapped = rawDelta === 0 ? anchor.start + anchor.duration : Math.max(anchor.start + snap, Math.round(end / snap) * snap);
          lengthDelta = snapped - (anchor.start + anchor.duration);
        } else if (rawDelta !== 0) {
          startDelta = Math.round((anchor.start + rawDelta) / snap) * snap - anchor.start;
          startDelta = Math.max(startDelta, -bounds(original).start);
        }
        const moved = new Map(
          original.map((n) => {
            let pitch = n.pitch;
            if (rowDelta) {
              const i = Math.max(0, Math.min(g.rows.length - 1, g.rows.indexOf(n.pitch) + rowDelta));
              pitch = g.rows[i] ?? n.pitch;
            }
            return [n.id, { ...n, pitch, start: n.start + startDelta, duration: Math.max(Math.min(snap, n.duration), n.duration + lengthDelta) }];
          }),
        );
        const unchanged = !rowDelta && !lengthDelta && !startDelta;
        preview(unchanged ? drag.before : { ...drag.before, notes: drag.before.notes.map((n) => moved.get(n.id) ?? n) });
        const now = moved.get(anchor.id);
        if (now && now.pitch !== drag.lastPitch) {
          drag.lastPitch = now.pitch;
          auditionNote(now);
        }
        canvas.style.cursor = !drag.movedX ? 'ns-resize' : resize ? (drag.movedY ? 'grabbing' : 'ew-resize') : 'move';
      }
      schedule();
    };

    const up = (e: PointerEvent) => {
      const d = drag;
      drag = null;
      band = null;
      if (!d || !getState().project) return;
      if (d.kind === 'note') {
        if (d.movedX || d.movedY) endGesture(d.before);
        else if (getState().settings.clickDelete && !e.shiftKey && !d.alt && !d.inert && e.type === 'pointerup') {
          deleteNotes(new Set([d.note.id]));
        } else if (d.wasSelected && !e.shiftKey) select([d.note.id]);
      } else if (d.kind === 'empty' && !d.moved && !d.inert) {
        const state = getState();
        const g = geometry(width, height);
        const pitch = g.rows[d.originRow];
        const group = activeGroup();
        // With several notes selected, the first click only clears the selection.
        if (state.selection.size > 1) select([]);
        else if (pitch !== undefined && group && d.tick >= 0 && d.x < width - BAR && d.y < height - BAR) {
          if (group.hidden) commit((p) => ({ ...p, groups: p.groups.map((gr) => (gr.id === group.id ? { ...gr, hidden: false } : gr)) }));
          const note: Note = { id: uid(), pitch, start: floorTo(d.tick, placeStartSnap()), duration: placeTicks(), groupId: group.id, velocity: 96 };
          addNotes([note]);
          select([]);
          setCursor(note.start + note.duration);
          auditionNote(note);
        }
      }
      schedule();
    };

    const wheel = (e: WheelEvent) => {
      if (!getState().project) return;
      e.preventDefault();
      const g = geometry(width, height);
      const delta = e.deltaY || e.deltaX;
      if (e.ctrlKey || e.metaKey) {
        const { x } = local(e);
        const tick = g.tickAt(Math.max(GUTTER, x));
        zoom('x', Math.exp(-delta / 500));
        const after = geometry(width, height);
        setScrollX(tick - (Math.max(GUTTER, x) - GUTTER) / after.perTick);
      } else if (e.altKey) zoom('y', Math.exp(-delta / 500));
      else if (e.shiftKey) setScrollX(g.view.scrollX + delta / g.perTick);
      else {
        if (e.deltaX) setScrollX(g.view.scrollX + e.deltaX / g.perTick);
        if (e.deltaY) setCenterRow(g, g.centerRow - e.deltaY / g.view.rowHeight);
      }
    };

    const leave = () => {
      hover = null;
      schedule();
    };
    const dblclick = (e: MouseEvent) => {
      const { x, y } = local(e);
      const g = geometry(width, height);
      if (y < RULER && x > GUTTER) {
        const from = floorTo(Math.max(0, g.tickAt(x)), currentSnap());
        void player.play(() => getState().project!, { from, metronome: getState().metronome, loop: getState().loop });
        return;
      }
      const hit = noteAt(g, x, y);
      if (hit && g.project.groups.find((gr) => gr.id === hit.groupId)?.kind === 'vocal') editLyric(hit);
    };
    const noContext = (e: Event) => e.preventDefault();

    const observer = new ResizeObserver(resize);
    observer.observe(box);
    const offStore = subscribe(schedule);
    const offPlayer = player.subscribe(schedule);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('dblclick', dblclick);
    canvas.addEventListener('contextmenu', noContext);
    window.addEventListener('focus', focused);
    resize();
    return () => {
      observer.disconnect();
      offStore();
      offPlayer();
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('dblclick', dblclick);
      canvas.removeEventListener('contextmenu', noContext);
      window.removeEventListener('focus', focused);
    };
  }, []);

  return (
    <div className="roll" ref={wrap}>
      <canvas ref={ref} />
    </div>
  );
}

