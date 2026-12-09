/** Editing commands shared by the keyboard, menus, buttons and the piano roll. */
import { GROUP_COLORS, type Group, type GroupKind, type Note, type Project, makeGroup, uid } from '../core/types';
import { barTicks, beatTicks, drumForDigit, fromScaleDigit } from './helpers';
import { alignUnit, bounds, ceilTo, clampPitch, makeClip, pasteClip, shiftByScale, type AlignMode } from '../core/edit';
import { applyRhythm, type Draft } from '../core/library';
import { player } from '../audio/player';
import { L, activeGroup, commit, currentSnap, getState, placeTicks, selectedNotes, setState, toast } from './store';

export function select(ids: Iterable<string>) {
  setState({ selection: new Set(ids) });
}

export function setCursor(tick: number) {
  setState({ cursor: Math.max(0, tick), pasteAt: null });
}

function replaceNotes(changed: Note[]) {
  const map = new Map(changed.map((n) => [n.id, n]));
  commit((p) => ({ ...p, notes: p.notes.map((n) => map.get(n.id) ?? n) }));
}

export function addNotes(notes: Note[]) {
  commit((p) => ({ ...p, notes: [...p.notes, ...notes] }));
}

export function deleteNotes(ids: ReadonlySet<string>) {
  if (!ids.size) return;
  commit((p) => ({ ...p, notes: p.notes.filter((n) => !ids.has(n.id)) }));
  select([]);
}

export function auditionNote(note: Note) {
  const group = getState().project?.groups.find((g) => g.id === note.groupId);
  if (group) player.preview(note, group);
}

export function editSelection(edit: (n: Note) => Partial<Note>) {
  const notes = selectedNotes();
  if (notes.length) replaceNotes(notes.map((n) => ({ ...n, ...edit(n) })));
}

export function moveSelection(deltaTicks: number, steps: number, semitones = 0) {
  const notes = selectedNotes();
  const { project, chromatic } = getState();
  if (!notes.length || !project) return;
  const dt = Math.max(deltaTicks, -bounds(notes).start);
  const group = (id: string) => project.groups.find((g) => g.id === id);
  const moved = notes.map((n) => {
    let pitch = n.pitch;
    if (group(n.groupId)?.kind !== 'drum') {
      if (semitones) pitch = clampPitch(pitch + semitones);
      else if (steps) pitch = chromatic ? clampPitch(pitch + steps) : shiftByScale(pitch, steps, project.tonic, project.scaleId);
    }
    return { ...n, start: n.start + dt, pitch };
  });
  replaceNotes(moved);
  if (moved.length === 1 && (steps || semitones)) auditionNote(moved[0]);
}

export function resizeSelection(delta: number) {
  const min = Math.min(currentSnap(), 60);
  editSelection((n) => ({ duration: Math.max(min, n.duration + delta) }));
}

/** Lengthen by half (a dot) or take the dot away again. */
export function dotSelection(add: boolean) {
  editSelection((n) => {
    if (add) return { duration: Math.round((n.duration * 3) / 2) };
    return n.duration % 3 === 0 ? { duration: (n.duration * 2) / 3 } : {};
  });
}

/** Slide each selected note so it starts, or ends, on the barline of the bar it begins in. */
export function alignSelectionToBar(where: 'start' | 'end') {
  const { project } = getState();
  if (!project) return;
  const bar = barTicks(project.timeSig);
  editSelection((n) => {
    const barStart = Math.floor((n.start + 1e-6) / bar) * bar;
    return { start: where === 'start' ? barStart : Math.max(barStart, barStart + bar - n.duration) };
  });
}

/**
 * Remove the silences between the selected notes of each group by pulling later ones left.
 * Notes that overlap on purpose keep overlapping, and the first note stays where it is.
 */
export function closeGaps() {
  const notes = selectedNotes();
  if (notes.length < 2) return;
  const changed: Note[] = [];
  for (const groupId of new Set(notes.map((n) => n.groupId))) {
    const own = notes.filter((n) => n.groupId === groupId).sort((a, b) => a.start - b.start);
    let shift = 0;
    let reach = own[0].start;
    for (const n of own) {
      let start = n.start - shift;
      if (start > reach) {
        shift += start - reach;
        start = reach;
      }
      reach = Math.max(reach, start + n.duration);
      if (start !== n.start) changed.push({ ...n, start });
    }
  }
  if (changed.length) replaceNotes(changed);
  else toast(L('这些音符之间本来就没有空隙', 'There are no gaps to close'));
}

export function copySelection(): boolean {
  const notes = selectedNotes();
  const { project, settings } = getState();
  if (!notes.length || !project) return false;
  const clip = makeClip(notes, settings.pasteAlign, project);
  const end = bounds(notes).end;
  setState({ clip, pasteAt: ceilTo(end, alignUnit(settings.pasteAlign, project)) });
  toast(L(`已复制 ${notes.length} 个音符`, `Copied ${notes.length} notes`));
  return true;
}

export function cutSelection() {
  const notes = selectedNotes();
  if (!copySelection()) return;
  // After a cut the natural paste target is where the notes came from.
  setState({ pasteAt: bounds(notes).start });
  deleteNotes(new Set(notes.map((n) => n.id)));
}

export function paste(times = 1, align: AlignMode = getState().settings.pasteAlign, at?: number) {
  const { clip, project, cursor, pasteAt } = getState();
  if (!clip || !project) return;
  const groupIds = new Set(project.groups.map((g) => g.id));
  const fallback = activeGroup()!.id;
  const result = pasteClip(clip, at ?? pasteAt ?? cursor, times, align, project);
  const notes = result.notes.map((n) => (groupIds.has(n.groupId) ? n : { ...n, groupId: fallback }));
  addNotes(notes);
  setState({ selection: new Set(notes.map((n) => n.id)), pasteAt: result.end, cursor: result.end });
  revealTick(notes[notes.length - 1]?.start ?? 0);
}

export function duplicateSelection(times = 1, align: AlignMode = getState().settings.pasteAlign) {
  const notes = selectedNotes();
  const { project } = getState();
  if (!notes.length || !project) return;
  const clip = makeClip(notes, align, project);
  const at = ceilTo(bounds(notes).end, alignUnit(align, project));
  const result = pasteClip(clip, at, times, align, project);
  addNotes(result.notes);
  setState({ selection: new Set(result.notes.map((n) => n.id)), cursor: result.end, pasteAt: result.end });
  revealTick(result.notes[0].start);
}

/** Scroll horizontally so a tick is visible. The roll reports its width here. */
export const rollSize = { width: 800, height: 500 };

export function revealTick(tick: number) {
  const { project, view } = getState();
  if (!project) return;
  const perTick = view.pxPerBeat / beatTicks(project.timeSig);
  const visible = rollSize.width / perTick;
  if (tick < view.scrollX || tick > view.scrollX + visible * 0.85) {
    setState({ view: { ...view, scrollX: Math.max(0, tick - visible * 0.25) } });
  }
}

export function selectGroup(groupId: string) {
  const { project } = getState();
  select(project?.notes.filter((n) => n.groupId === groupId).map((n) => n.id) ?? []);
}

/** Vertical position of each view, so switching to drums and back does not lose your place. */
const lastCenter = { drum: 44, melodic: 67 };

export function setActiveGroup(group: Group) {
  const { view, activeGroupId, project } = getState();
  const was = project?.groups.find((g) => g.id === activeGroupId);
  setState({ activeGroupId: group.id });
  // Switching in or out of the drum grid changes what the vertical axis means.
  if ((was?.kind === 'drum') !== (group.kind === 'drum')) {
    lastCenter[was?.kind === 'drum' ? 'drum' : 'melodic'] = view.centerPitch;
    setState({ selection: new Set(), view: { ...view, centerPitch: lastCenter[group.kind === 'drum' ? 'drum' : 'melodic'] } });
  }
}

export function addGroup(kind: GroupKind, name: string): Group {
  const count = getState().project!.groups.length;
  const group = makeGroup(name, kind, GROUP_COLORS[count % GROUP_COLORS.length]);
  if (kind !== 'drum') group.instrument = getState().settings.defaultInstruments[kind];
  commit((p) => ({ ...p, groups: [...p.groups, group] }));
  return group;
}

export function updateGroup(id: string, patch: Partial<Group>) {
  commit((p) => ({ ...p, groups: p.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
}

export function removeGroup(id: string) {
  const { project, activeGroupId } = getState();
  if (!project || project.groups.length < 2) return;
  const rest = project.groups.filter((g) => g.id !== id);
  commit((p) => ({ ...p, groups: rest, notes: p.notes.filter((n) => n.groupId !== id) }));
  if (activeGroupId === id) setActiveGroup(rest[0]);
}

/** First group of a kind, creating it when the project has none. */
export function groupOfKind(kind: GroupKind, name: string): Group {
  const active = activeGroup()!;
  if (active.kind === kind) return active;
  return getState().project!.groups.find((g) => g.kind === kind) ?? addGroup(kind, name);
}

/** Put preset material at the cursor and move the cursor past it. */
export function insertDrafts(drafts: Draft[], group: Group, length: number) {
  const { cursor, project } = getState();
  if (!project) return;
  const start = ceilTo(cursor, beatTicks(project.timeSig));
  const notes: Note[] = drafts.map((d) => ({ ...d, id: uid(), groupId: group.id, start: start + d.start }));
  addNotes(notes);
  setActiveGroup(group);
  setState({ selection: new Set(notes.map((n) => n.id)), cursor: start + length, pasteAt: null });
  revealTick(start);
}

export function applyRhythmToSelection(steps: number[]) {
  const notes = selectedNotes();
  if (notes.length) replaceNotes(applyRhythm(notes, steps));
}

// ---- step input from the computer keyboard ----

let lastTyped: string[] = [];

export function typeDegree(digit: number, octaveBoost = 0) {
  const { project, cursor, inputOctave, inputAccidental } = getState();
  const group = activeGroup();
  if (!project || !group) return;
  const step = placeTicks();
  const pitch =
    group.kind === 'drum'
      ? drumForDigit(digit)
      : clampPitch(fromScaleDigit(digit, inputOctave + octaveBoost, project) + inputAccidental);
  const note: Note = { id: uid(), pitch, start: cursor, duration: step, groupId: group.id, velocity: 96 };
  addNotes([note]);
  lastTyped = [note.id];
  setState({ cursor: cursor + step, inputAccidental: 0, selection: new Set(), pasteAt: null });
  auditionNote(note);
  revealTick(cursor + step);
}

export function typeRest() {
  const { cursor } = getState();
  setCursor(cursor + placeTicks());
  revealTick(getState().cursor);
}

export function typeExtend() {
  const { project, cursor } = getState();
  const step = placeTicks();
  const targets = project?.notes.filter((n) => lastTyped.includes(n.id) && n.start + n.duration === cursor) ?? [];
  if (!targets.length) return;
  replaceNotes(targets.map((n) => ({ ...n, duration: n.duration + step })));
  setCursor(cursor + step);
  revealTick(getState().cursor);
}

export function typeErase() {
  const { project, cursor } = getState();
  const group = activeGroup();
  if (!project || !group) return;
  const before = project.notes.filter((n) => n.groupId === group.id && n.start < cursor);
  if (!before.length) return setCursor(Math.max(0, cursor - currentSnap()));
  const lastStart = Math.max(...before.map((n) => n.start));
  const doomed = new Set(before.filter((n) => n.start === lastStart).map((n) => n.id));
  commit((p) => ({ ...p, notes: p.notes.filter((n) => !doomed.has(n.id)) }));
  setCursor(lastStart);
}

export function zoom(axis: 'x' | 'y', factor: number) {
  const { view } = getState();
  if (axis === 'x') setState({ view: { ...view, pxPerBeat: Math.max(12, Math.min(1440, view.pxPerBeat * factor)) } });
  else setState({ view: { ...view, rowHeight: Math.max(12, Math.min(64, view.rowHeight * factor)) } });
}

export function setProjectKey(tonic: number, scaleId: string, remap: ((p: number) => number) | null) {
  commit((p: Project) => {
    const drums = new Set(p.groups.filter((g) => g.kind === 'drum').map((g) => g.id));
    return {
      ...p,
      tonic,
      scaleId,
      notes: remap ? p.notes.map((n) => (drums.has(n.groupId) ? n : { ...n, pitch: remap(n.pitch) })) : p.notes,
    };
  });
}

export { barTicks, beatTicks };
