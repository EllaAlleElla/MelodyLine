/** Global shortcuts, driven by the user-editable bindings. */
import { barTicks, beatTicks } from '../core/theory';
import { player } from '../audio/player';
import { comboOf, type ActionId } from '../state/settings';
import { currentSnap, flushSave, getState, redo, setState, undo } from '../state/store';
import {
  copySelection, cutSelection, deleteNotes, duplicateSelection, moveSelection, paste, resizeSelection, select, setCursor,
  typeDegree, typeErase, typeExtend, typeRest, zoom,
} from '../state/actions';
import { pasteManyDialog } from './menus';
import { rowsFor, pitchToRow, rowToPitch } from './PianoRoll';

export function playFrom(where: 'start' | 'view' | 'cursor') {
  const { project, view, cursor, metronome, loop } = getState();
  if (!project) return;
  const beat = beatTicks(project.timeSig);
  const from = where === 'start' ? 0 : where === 'cursor' ? cursor : Math.floor(view.scrollX / beat + 0.5) * beat;
  void player.play(() => getState().project!, { from, metronome, loop });
}

function scrollX(bars: number) {
  const { view, project } = getState();
  setState({ view: { ...view, scrollX: Math.max(0, view.scrollX + bars * barTicks(project!.timeSig)) } });
}

function scrollY(steps: number) {
  const state = getState();
  const { rows, drum } = rowsFor(state);
  const centerPitch = drum
    ? Math.max(39, Math.min(38 + rows.length, state.view.centerPitch + steps))
    : rowToPitch(rows, pitchToRow(rows, state.view.centerPitch) + steps);
  setState({ view: { ...state.view, centerPitch } });
}

type Handler = () => void;

const HANDLERS: Record<ActionId, Handler> = {
  playView: () => (player.playing ? player.stop() : playFrom('view')),
  playStart: () => playFrom('start'),
  playCursor: () => playFrom('cursor'),
  tabScale: () => setState({ tab: 'scale' }),
  tabMeter: () => setState({ tab: 'meter' }),
  tabGroups: () => setState({ tab: 'groups' }),
  tabLibrary: () => setState({ tab: 'library' }),
  tabRecord: () => setState({ tab: 'record' }),
  tabSound: () => setState({ tab: 'sound' }),
  openSettings: () => setState({ page: 'settings', backPage: 'work' }),
  openTutorial: () => setState({ page: 'tutorial', backPage: 'work' }),
  zoomInX: () => zoom('x', 1.5),
  zoomOutX: () => zoom('x', 1 / 1.5),
  zoomInY: () => zoom('y', 1.2),
  zoomOutY: () => zoom('y', 1 / 1.2),
  scrollLeft: () => scrollX(-1),
  scrollRight: () => scrollX(1),
  scrollUp: () => scrollY(2),
  scrollDown: () => scrollY(-2),
  goStart: () => {
    setState({ view: { ...getState().view, scrollX: 0 } });
    setCursor(0);
  },
  moveLeft: () => moveSelection(-currentSnap(), 0),
  moveRight: () => moveSelection(currentSnap(), 0),
  moveUp: () => moveSelection(0, 1),
  moveDown: () => moveSelection(0, -1),
  octaveUpSel: () => moveSelection(0, 0, 12),
  octaveDownSel: () => moveSelection(0, 0, -12),
  longer: () => resizeSelection(currentSnap()),
  shorter: () => resizeSelection(-currentSnap()),
  undo,
  redo,
  copy: () => void copySelection(),
  cut: cutSelection,
  paste: () => paste(),
  pasteMany: () => pasteManyDialog('clipboard'),
  duplicate: () => duplicateSelection(),
  selectAll: () => {
    const { project, activeGroupId } = getState();
    select(project!.notes.filter((n) => n.groupId === activeGroupId).map((n) => n.id));
  },
  delete: () => deleteNotes(getState().selection),
  deselect: () => select([]),
  inputOctaveUp: () => setState({ inputOctave: Math.min(2, getState().inputOctave + 1) }),
  inputOctaveDown: () => setState({ inputOctave: Math.max(-2, getState().inputOctave - 1) }),
  inputSharp: () => setState({ inputAccidental: getState().inputAccidental === 1 ? 0 : 1 }),
  inputFlat: () => setState({ inputAccidental: getState().inputAccidental === -1 ? 0 : -1 }),
  inputRest: typeRest,
  inputExtend: typeExtend,
  inputErase: typeErase,
};

/** Actions that only apply with a selection take priority over the ones sharing their keys. */
const NEEDS_SELECTION = new Set<ActionId>([
  'moveLeft', 'moveRight', 'moveUp', 'moveDown', 'octaveUpSel', 'octaveDownSel', 'longer', 'shorter', 'delete', 'copy', 'cut', 'duplicate', 'deselect',
]);

export function handleKey(e: KeyboardEvent) {
  const state = getState();
  if (state.modal) return; // dialogs handle their own keys
  if (state.menu && e.key === 'Escape') return setState({ menu: null });
  const target = e.target as HTMLElement;
  if (target.closest('input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select')) return;
  if (state.page !== 'work') {
    if (e.key === 'Escape' && state.page !== 'home') setState({ page: state.backPage });
    return;
  }
  const combo = comboOf(e);
  if (!combo) return;
  // A focused button would otherwise also fire when Space is a shortcut.
  if (target.tagName === 'BUTTON' && combo.endsWith('Space')) target.blur();

  if (combo === 'Ctrl+S') {
    e.preventDefault();
    void flushSave();
    return;
  }

  // Note keys (Shift = one octave up for that note).
  const bare = combo.replace(/^Shift\+/, '');
  const degree = state.settings.noteKeys.indexOf(bare);
  if (degree >= 0) {
    e.preventDefault();
    if (!e.repeat) typeDegree(degree + 1, combo === bare ? 0 : 1);
    return;
  }

  const { keys } = state.settings;
  const matches = (Object.keys(keys) as ActionId[]).filter((id) => keys[id] === combo);
  // Backspace deletes a selection as people expect, whatever Delete is bound to.
  if (combo === 'Backspace' && state.selection.size) {
    e.preventDefault();
    deleteNotes(state.selection);
    return;
  }
  const hasSelection = state.selection.size > 0;
  const action =
    (hasSelection ? matches.find((id) => NEEDS_SELECTION.has(id)) : undefined) ?? matches.find((id) => !NEEDS_SELECTION.has(id));
  if (!action) return;
  e.preventDefault();
  HANDLERS[action]();
}
