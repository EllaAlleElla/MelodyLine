import { useSyncExternalStore, type ReactNode } from 'react';
import type { Note, Project } from '../core/types';
import type { Clip } from '../core/edit';
import { beatTicks, snapTicks, type SnapMode } from '../core/theory';
import { bridge } from './bridge';
import { withDefaults, type Settings } from './settings';

export type Page = 'home' | 'work' | 'settings' | 'tutorial';
export type Tab = 'scale' | 'meter' | 'groups' | 'library' | 'record' | 'sound';

export interface View {
  /** Pixels per beat (time signature denominator note). */
  pxPerBeat: number;
  rowHeight: number;
  /** Tick at the left edge. */
  scrollX: number;
  /** Pitch at the vertical centre (fractional while scrolling). */
  centerPitch: number;
}

export interface MenuItem {
  label?: string;
  action?: () => void;
  children?: MenuItem[];
  separator?: boolean;
  swatches?: { colors: string[]; pick: (color: string | undefined) => void };
  checked?: boolean;
}

export interface AppState {
  ready: boolean;
  version: string;
  defaultSaveDir: string;
  settings: Settings;
  page: Page;
  /** Where "back" goes from settings and lessons. */
  backPage: 'home' | 'work';
  tab: Tab;
  projectId: string | null;
  project: Project | null;
  past: Project[];
  future: Project[];
  selection: ReadonlySet<string>;
  activeGroupId: string;
  /** Insertion point for typing, pasting and presets, in ticks. */
  cursor: number;
  view: View;
  snapMode: SnapMode;
  chromatic: boolean;
  metronome: boolean;
  loop: boolean;
  inputOctave: number;
  inputAccidental: number;
  clip: Clip | null;
  /** Where the next paste goes when the cursor has not been moved. */
  pasteAt: number | null;
  highlight: ReadonlySet<string>;
  menu: { x: number; y: number; items: MenuItem[] } | null;
  modal: ((close: () => void) => ReactNode) | null;
  toast: string;
  saveError: string;
}

const initial: AppState = {
  ready: false,
  version: '',
  defaultSaveDir: '',
  settings: withDefaults(undefined, 'zh'),
  page: 'home',
  backPage: 'home',
  tab: 'scale',
  projectId: null,
  project: null,
  past: [],
  future: [],
  selection: new Set(),
  activeGroupId: '',
  cursor: 0,
  view: { pxPerBeat: 64, rowHeight: 28, scrollX: 0, centerPitch: 67 },
  snapMode: 'auto',
  chromatic: false,
  metronome: false,
  loop: false,
  inputOctave: 0,
  inputAccidental: 0,
  clip: null,
  pasteAt: null,
  highlight: new Set(),
  menu: null,
  modal: null,
  toast: '',
  saveError: '',
};

let state = initial;
const listeners = new Set<() => void>();

export const getState = () => state;

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const next = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** Selectors must return a stored reference or a primitive, not a freshly built object. */
export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

export const L = (zh: string, en: string) => (state.settings.language === 'zh' ? zh : en);

// ---- project editing with undo ----

const HISTORY = 200;

/** Apply an edit as one undo step. */
export function commit(edit: (p: Project) => Project) {
  const { project, past } = state;
  if (!project) return;
  const next = edit(project);
  if (next === project) return;
  setState({ project: next, past: [...past.slice(-HISTORY), project], future: [] });
}

/** Live edit during a drag; pair with endGesture. */
export function preview(next: Project) {
  setState({ project: next });
}

export function endGesture(before: Project) {
  if (state.project && state.project !== before) {
    setState({ past: [...state.past.slice(-HISTORY), before], future: [] });
  }
}

export function undo() {
  const { past, project, future } = state;
  if (!past.length || !project) return;
  setState({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], pasteAt: null });
}

export function redo() {
  const { past, project, future } = state;
  if (!future.length || !project) return;
  setState({ project: future[0], past: [...past, project], future: future.slice(1), pasteAt: null });
}

/**
 * Recordings are files on disk, so they stay outside undo: the change is applied to the
 * present and to every history snapshot alike.
 */
export function setRecordings(edit: (list: Project['recordings']) => Project['recordings']) {
  const { project, past, future } = state;
  if (!project) return;
  const recordings = edit(project.recordings);
  const apply = (p: Project) => ({ ...p, recordings });
  setState({ project: apply(project), past: past.map(apply), future: future.map(apply) });
}

export const selectedNotes = (): Note[] => state.project?.notes.filter((n) => state.selection.has(n.id)) ?? [];

export const activeGroup = () =>
  state.project?.groups.find((g) => g.id === state.activeGroupId) ?? state.project?.groups[0];

/** Length given to a note when it is placed or typed. The time signature only sets the default. */
export function placeTicks(): number {
  const { project, settings } = getState();
  return settings.placeLength || (project ? beatTicks(project.timeSig) : 480);
}

/** How finely a click may position a new note: the grid, refined so the chosen length fits on it. */
export function placeStartSnap(): number {
  const length = placeTicks();
  if (length % 160 === 0 && length % 120 !== 0) return 160; // triplets
  let snap = currentSnap();
  while (snap > length && snap > 60) snap /= 2;
  return snap;
}

export function currentSnap(): number {
  const { project, snapMode, view } = state;
  return project ? snapTicks(snapMode, view.pxPerBeat, project.timeSig) : 480;
}

// ---- messages and dialogs ----

let toastTimer = 0;
export function toast(message: string) {
  window.clearTimeout(toastTimer);
  setState({ toast: message });
  toastTimer = window.setTimeout(() => setState({ toast: '' }), 3500);
}

export const openModal = (modal: NonNullable<AppState['modal']>) => setState({ modal, menu: null });
export const closeModal = () => setState({ modal: null });

// ---- persistence ----

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  setState({ settings });
  return bridge.saveSettings(settings);
}

let saveTimer = 0;
let savedProject: Project | null = null;
let saving: Promise<void> = Promise.resolve();

export function markSaved(project: Project | null) {
  savedProject = project;
}

export function flushSave(): Promise<void> {
  window.clearTimeout(saveTimer);
  const { project, projectId } = state;
  if (project && projectId && project !== savedProject) {
    savedProject = project;
    saving = saving
      .then(() => bridge.saveProject(projectId, JSON.stringify(project)))
      .then(() => {
        if (state.saveError) setState({ saveError: '' });
      })
      .catch((e) => {
        savedProject = null;
        setState({ saveError: String(e?.message ?? e) });
      });
  }
  return saving;
}

export function startAutosave() {
  subscribe(() => {
    if (state.project && state.project !== savedProject) {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(flushSave, 700);
    }
  });
}
