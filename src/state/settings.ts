import type { AlignMode } from '../core/edit';
import { defaultInstrument, type GroupKind, type InstrumentId, type Project } from '../core/types';
import type { UserPreset } from '../core/library';

export type Lang = 'zh' | 'en';
export type ExportFormat = 'midi' | 'pdf' | 'png' | 'svg' | 'txt' | 'musicxml' | 'wav' | 'ust' | 'project';
export type ThemeId = 'dark' | 'light' | 'sakura' | 'forest' | 'custom';

export interface ThemeColors {
  scheme: 'light' | 'dark';
  bg: string;
  panel: string;
  text: string;
  accent: string;
  grid: string;
  row: string;
}

export const THEMES: Record<Exclude<ThemeId, 'custom'>, ThemeColors> = {
  dark: { scheme: 'dark', bg: '#1c1e26', panel: '#262933', text: '#e6e8ef', accent: '#6c9cff', grid: '#3a3e4c', row: '#22252e' },
  light: { scheme: 'light', bg: '#f7f8fb', panel: '#ffffff', text: '#23262f', accent: '#3d6fe0', grid: '#d6d9e2', row: '#eceef4' },
  sakura: { scheme: 'light', bg: '#fff6f8', panel: '#ffffff', text: '#4a2c36', accent: '#e0628a', grid: '#f1d3dc', row: '#fcebef' },
  forest: { scheme: 'dark', bg: '#18211d', panel: '#212d27', text: '#dfeae3', accent: '#58c08a', grid: '#33453b', row: '#1d2823' },
};

export const ACTIONS = [
  ['playView', 'Space', '从当前视图开始播放 / 停止', 'Play from view / stop'],
  ['playStart', 'Shift+Space', '从头播放', 'Play from start'],
  ['playCursor', 'Ctrl+Space', '从光标处播放', 'Play from cursor'],
  ['tabScale', 'Alt+1', '切到“调式”页签', 'Scale tab'],
  ['tabMeter', 'Alt+2', '切到“节拍”页签', 'Meter tab'],
  ['tabGroups', 'Alt+3', '切到“分组”页签', 'Groups tab'],
  ['tabLibrary', 'Alt+4', '切到“和弦鼓点”页签', 'Library tab'],
  ['tabRecord', 'Alt+5', '切到“录音”页签', 'Recording tab'],
  ['tabSound', 'Alt+6', '切到“音色”页签', 'Sounds tab'],
  ['openSettings', 'Ctrl+,', '打开设置', 'Open settings'],
  ['openTutorial', 'F1', '打开乐理教学', 'Open lessons'],
  ['zoomInX', 'Ctrl+=', '时间轴放大', 'Zoom time in'],
  ['zoomOutX', 'Ctrl+-', '时间轴缩小', 'Zoom time out'],
  ['zoomInY', 'Ctrl+Shift+=', '音高轴放大', 'Zoom pitch in'],
  ['zoomOutY', 'Ctrl+Shift+-', '音高轴缩小', 'Zoom pitch out'],
  ['scrollLeft', 'ArrowLeft', '向左滑动（无选中时）', 'Scroll left (nothing selected)'],
  ['scrollRight', 'ArrowRight', '向右滑动（无选中时）', 'Scroll right (nothing selected)'],
  ['scrollUp', 'ArrowUp', '向上滑动（无选中时）', 'Scroll up (nothing selected)'],
  ['scrollDown', 'ArrowDown', '向下滑动（无选中时）', 'Scroll down (nothing selected)'],
  ['goStart', 'Home', '回到开头', 'Go to start'],
  ['moveLeft', 'ArrowLeft', '选中音符左移', 'Move selection left'],
  ['moveRight', 'ArrowRight', '选中音符右移', 'Move selection right'],
  ['moveUp', 'ArrowUp', '选中音符升高', 'Move selection up'],
  ['moveDown', 'ArrowDown', '选中音符降低', 'Move selection down'],
  ['octaveUpSel', 'Shift+ArrowUp', '选中音符升八度', 'Selection up an octave'],
  ['octaveDownSel', 'Shift+ArrowDown', '选中音符降八度', 'Selection down an octave'],
  ['longer', 'Shift+ArrowRight', '选中音符加长', 'Lengthen selection'],
  ['shorter', 'Shift+ArrowLeft', '选中音符缩短', 'Shorten selection'],
  ['undo', 'Ctrl+Z', '撤销', 'Undo'],
  ['redo', 'Ctrl+Y', '重做', 'Redo'],
  ['copy', 'Ctrl+C', '复制', 'Copy'],
  ['cut', 'Ctrl+X', '剪切', 'Cut'],
  ['paste', 'Ctrl+V', '粘贴', 'Paste'],
  ['pasteMany', 'Ctrl+Shift+V', '重复粘贴多份', 'Paste several copies'],
  ['duplicate', 'Ctrl+D', '向后复制一份', 'Duplicate after'],
  ['selectAll', 'Ctrl+A', '全选当前组', 'Select all in group'],
  ['delete', 'Delete', '删除选中', 'Delete selection'],
  ['deselect', 'Escape', '取消选择', 'Deselect'],
  ['inputOctaveUp', '.', '键盘输入：升八度', 'Typing: octave up'],
  ['inputOctaveDown', ',', '键盘输入：降八度', 'Typing: octave down'],
  ['inputSharp', "'", '键盘输入：下一个音升半音', 'Typing: sharpen next note'],
  ['inputFlat', ';', '键盘输入：下一个音降半音', 'Typing: flatten next note'],
  ['inputRest', '0', '键盘输入：休止（空一格）', 'Typing: rest'],
  ['inputExtend', '-', '键盘输入：延长上一个音', 'Typing: extend last note'],
  ['inputErase', 'Backspace', '键盘输入：删掉上一个音', 'Typing: erase last note'],
] as const;

export type ActionId = (typeof ACTIONS)[number][0];

export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map((a) => [a[0], a[1]])) as Record<ActionId, string>;

export const NOTE_KEY_PRESETS: { id: string; keys: string[] }[] = [
  { id: 'ASDFGHJ', keys: ['A', 'S', 'D', 'F', 'G', 'H', 'J'] },
  { id: '1234567', keys: ['1', '2', '3', '4', '5', '6', '7'] },
  { id: 'QWERTYU', keys: ['Q', 'W', 'E', 'R', 'T', 'Y', 'U'] },
  { id: 'ZXCVBNM', keys: ['Z', 'X', 'C', 'V', 'B', 'N', 'M'] },
];

export type SoundKind = Exclude<GroupKind, 'drum'>;

export const DEFAULT_INSTRUMENTS = Object.fromEntries(
  (['melody', 'chord', 'vocal', 'bass', 'other'] as const).map((k) => [k, defaultInstrument(k)]),
) as Record<SoundKind, InstrumentId>;

/** Give a freshly made project the user's preferred sound for each kind of group. */
export function withPreferredSounds(project: Project, preferred: Record<SoundKind, InstrumentId>): Project {
  return { ...project, groups: project.groups.map((g) => (g.kind === 'drum' ? g : { ...g, instrument: preferred[g.kind] })) };
}

export interface LessonProgress {
  chapter: string;
  scroll: number;
}

export interface Settings {
  /** Length of a newly placed or typed note in ticks; 0 follows the time signature's beat. */
  placeLength: number;
  lessonProgress: LessonProgress;
  defaultInstruments: Record<SoundKind, InstrumentId>;
  language: Lang;
  saveDir: string;
  defaultExport: ExportFormat;
  theme: ThemeId;
  customTheme: ThemeColors;
  noteStyle: 'block' | 'line';
  horizontalDrag: 'length' | 'move';
  /** Left-clicking an existing note removes it. */
  clickDelete: boolean;
  /** The click that brings the window to the front does not add or delete notes. */
  ignoreFocusClick: boolean;
  pasteAlign: AlignMode;
  keys: Record<ActionId, string>;
  noteKeys: string[];
  userPresets: UserPreset[];
  utauDir: string;
}

export function withDefaults(raw: Partial<Settings> | undefined, locale: string): Settings {
  const base: Settings = {
    language: locale.toLowerCase().startsWith('zh') ? 'zh' : 'en',
    saveDir: '',
    defaultExport: 'midi',
    theme: 'dark',
    customTheme: { ...THEMES.dark },
    noteStyle: 'block',
    horizontalDrag: 'length',
    clickDelete: false,
    ignoreFocusClick: true,
    pasteAlign: 'beat',
    placeLength: 0,
    lessonProgress: { chapter: '', scroll: 0 },
    keys: DEFAULT_KEYS,
    defaultInstruments: DEFAULT_INSTRUMENTS,
    noteKeys: NOTE_KEY_PRESETS[0].keys,
    userPresets: [],
    utauDir: '',
  };
  return {
    ...base,
    ...raw,
    keys: { ...DEFAULT_KEYS, ...raw?.keys },
    defaultInstruments: { ...DEFAULT_INSTRUMENTS, ...raw?.defaultInstruments },
    customTheme: { ...base.customTheme, ...raw?.customTheme },
  };
}

const CODE_NAMES: Record<string, string> = {
  Space: 'Space', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`', NumpadAdd: '=', NumpadSubtract: '-',
};

/** Layout-independent description of a key press, e.g. "Ctrl+Shift+=". */
export function comboOf(e: { code: string; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): string | null {
  const { code } = e;
  if (/^(Control|Shift|Alt|Meta)/.test(code)) return null;
  let name = CODE_NAMES[code];
  if (!name) {
    if (code.startsWith('Key')) name = code.slice(3);
    else if (/^(Digit|Numpad)\d$/.test(code)) name = code.slice(-1);
    else name = code || e.key;
  }
  return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${name}`;
}
