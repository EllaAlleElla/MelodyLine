import { useEffect, useState } from 'react';
import { PLACE_LENGTHS, TONIC_SHORT, barTicks, beatTicks, getScale, type SnapMode, durationName } from '../core/theory';
import type { ExportFormat } from '../state/settings';
import { player } from '../audio/player';
import { L, closeModal, currentSnap, flushSave, getState, openModal, redo, setState, toast, undo, updateSettings, useStore, type Tab } from '../state/store';
import { closeProject, exportAs, importFile, EXPORT_FORMATS } from '../state/files';
import { zoom } from '../state/actions';
import { playFrom } from './keyboard';
import { PianoRoll } from './PianoRoll';
import { ScaleTab, MeterTab } from './tabs/ScaleMeter';
import { GroupsTab } from './tabs/Groups';
import { LibraryTab } from './tabs/Library';
import { RecordTab } from './tabs/Record';
import { SoundTab } from './tabs/Sound';
import { Modal, askText } from './dialogs';
import { bridge } from '../state/bridge';
import { JianpuInput } from './JianpuInput';

const TABS: { id: Tab; icon: string; zh: string; en: string; view: () => React.ReactNode }[] = [
  { id: 'scale', icon: '♯', zh: '调式', en: 'Scale', view: () => <ScaleTab /> },
  { id: 'meter', icon: '♩', zh: '节拍', en: 'Meter', view: () => <MeterTab /> },
  { id: 'groups', icon: '▤', zh: '分组', en: 'Groups', view: () => <GroupsTab /> },
  { id: 'library', icon: '♬', zh: '和弦鼓点', en: 'Library', view: () => <LibraryTab /> },
  { id: 'record', icon: '●', zh: '录音', en: 'Record', view: () => <RecordTab /> },
  { id: 'sound', icon: '∿', zh: '音色', en: 'Sounds', view: () => <SoundTab /> },
];

function ExportDialog() {
  const project = useStore((s) => s.project!);
  const preferred = useStore((s) => s.settings.defaultExport);
  const [format, setFormat] = useState<ExportFormat>(preferred);
  const [off, setOff] = useState<Set<string>>(new Set());
  const info = EXPORT_FORMATS.find((f) => f.id === format)!;
  const ids = project.groups.filter((g) => !off.has(g.id)).map((g) => g.id);
  return (
    <Modal title={L('导出', 'Export')} onClose={closeModal}>
      <label>
        {L('格式', 'Format')}
        <select value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
          {EXPORT_FORMATS.map((f) => <option key={f.id} value={f.id}>{L(f.zh, f.en)}</option>)}
        </select>
      </label>
      <p className="hint">{L(info.noteZh, info.noteEn)}</p>
      {format !== 'ust' && (
        <fieldset>
          <legend>{L('包含的分组', 'Groups to include')}</legend>
          {project.groups.map((g) => (
            <label key={g.id} className="check">
              <input
                type="checkbox"
                checked={!off.has(g.id)}
                onChange={() => {
                  const next = new Set(off);
                  if (!next.delete(g.id)) next.add(g.id);
                  setOff(next);
                }}
              />
              {g.name}
              {g.kind === 'drum' && ['pdf', 'png', 'svg', 'txt'].includes(format) && <small>{L('（简谱不写鼓）', ' (not notated)')}</small>}
            </label>
          ))}
        </fieldset>
      )}
      <footer>
        <button onClick={closeModal}>{L('取消', 'Cancel')}</button>
        <button
          className="primary"
          disabled={!ids.length}
          onClick={() => {
            closeModal();
            void exportAs(format, ids.length === project.groups.length ? undefined : ids);
          }}
        >
          {L('导出…', 'Export…')}
        </button>
      </footer>
    </Modal>
  );
}

async function renameCurrent() {
  const { project, projectId } = getState();
  if (!project || !projectId) return;
  const name = await askText(L('重命名工程', 'Rename project'), project.name);
  if (!name || name === project.name) return;
  try {
    await flushSave(); // the folder is about to move, so nothing may still be waiting to save under the old name
    const id = await bridge.renameProject(projectId, name);
    const named = <T extends { name: string }>(p: T): T => ({ ...p, name });
    setState((s) => ({ projectId: id, project: named(s.project!), past: s.past.map(named), future: s.future.map(named) }));
  } catch (e) {
    toast(L('重命名失败：', 'Rename failed: ') + (e as Error).message);
  }
}

function TopBar() {
  const project = useStore((s) => s.project!);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const saveError = useStore((s) => s.saveError);
  return (
    <header className="topbar">
      <button onClick={() => void closeProject()}>‹ {L('工程列表', 'Projects')}</button>
      <button className="title" onClick={() => void renameCurrent()} title={L('点击重命名工程', 'Click to rename')}>
        <strong>{project.name}</strong> <span className="pencil">✎</span>
      </button>
      <span className="muted">
        1={TONIC_SHORT[project.tonic]} · {L(getScale(project.scaleId).zh, getScale(project.scaleId).en)} · {project.timeSig.numerator}/{project.timeSig.denominator} · ♩={project.bpm}
      </span>
      {saveError && <span className="error" title={saveError}>{L('⚠ 保存失败', '⚠ Save failed')}</span>}
      <span className="spacer" />
      <button disabled={!canUndo} onClick={undo} title={L('撤销', 'Undo')}>↶</button>
      <button disabled={!canRedo} onClick={redo} title={L('重做', 'Redo')}>↷</button>
      <button onClick={() => openModal(() => <JianpuInput />)}>{L('键入简谱', 'Type notation')}</button>
      <button onClick={() => void importFile()}>{L('导入', 'Import')}</button>
      <button onClick={() => openModal(() => <ExportDialog />)}>{L('导出', 'Export')}</button>
      <button onClick={() => setState({ page: 'tutorial', backPage: 'work' })}>{L('乐理教学', 'Lessons')}</button>
      <button onClick={() => setState({ page: 'settings', backPage: 'work' })}>{L('设置', 'Settings')}</button>
    </header>
  );
}

function Position() {
  const project = useStore((s) => s.project!);
  const cursor = useStore((s) => s.cursor);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => player.playing && tick((n) => n + 1), 100);
    return () => window.clearInterval(timer);
  }, []);
  const at = player.playing ? player.position() : cursor;
  const bar = barTicks(project.timeSig);
  const beat = beatTicks(project.timeSig);
  return (
    <span className="position" title={L('小节 : 拍', 'Bar : beat')}>
      {Math.floor(at / bar) + 1} : {Math.floor((at % bar) / beat) + 1}
    </span>
  );
}

function BottomBar() {
  const [playing, setPlaying] = useState(player.playing);
  useEffect(() => player.subscribe(() => setPlaying(player.playing)), []);
  const loop = useStore((s) => s.loop);
  const metronome = useStore((s) => s.metronome);
  const snapMode = useStore((s) => s.snapMode);
  const chromatic = useStore((s) => s.chromatic);
  const octave = useStore((s) => s.inputOctave);
  const accidental = useStore((s) => s.inputAccidental);
  const lang = useStore((s) => s.settings.language);
  const noteKeys = useStore((s) => s.settings.noteKeys);
  const placeLength = useStore((s) => s.settings.placeLength);
  useStore((s) => s.view.pxPerBeat);
  useStore((s) => s.project!.timeSig);
  const group = useStore((s) => s.project!.groups.find((g) => g.id === s.activeGroupId));
  return (
    <footer className="bottombar">
      <div className="barside">
        <span className="muted" title={L('键盘输入键，从 1 到 7', 'Note keys for 1 to 7')}>
          ⌨ {noteKeys.join('')} {octave ? (octave > 0 ? `+${octave}` : octave) : ''} {accidental > 0 ? '♯' : accidental < 0 ? '♭' : ''}
        </span>
        {group && <span className="chip" onClick={() => setState({ tab: 'groups' })}><i style={{ background: group.color }} />{group.name}</span>}
        <label className="inline" title={L('点一下放下的音符有多长（默认跟随拍号，一拍）', 'Length of a note placed with one click (default: one beat)')}>
          {L('放置时值', 'New note')}
          <select value={placeLength} onChange={(e) => { void updateSettings({ placeLength: +e.target.value }); e.target.blur(); }}>
            <option value={0}>{L('一拍（跟随拍号）', '1 beat (time signature)')}</option>
            {PLACE_LENGTHS.map((t) => <option key={t} value={t}>{durationName(t, lang)}</option>)}
          </select>
        </label>
        <label className="inline" title={L('拖拽调整时的吸附精度；Ctrl+滚轮放大时间轴会自动变细', 'Snapping while dragging; zoom time in to make it finer')}>
          {L('格子', 'Grid')}
          <select value={snapMode} onChange={(e) => { setState({ snapMode: e.target.value as SnapMode }); e.target.blur(); }}>
            <option value="auto">{L('自动', 'Auto')}{snapMode === 'auto' ? ` · ${durationName(currentSnap(), lang)}` : ''}</option>
            <option value="beat">{L('一拍', '1 beat')}</option>
            <option value="half">{L('半拍', '1/2 beat')}</option>
            <option value="quarter">{L('1/4 拍', '1/4 beat')}</option>
            <option value="eighth">{L('1/8 拍', '1/8 beat')}</option>
            <option value="triplet">{L('三连音', 'Triplet')}</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={chromatic} onChange={(e) => { setState({ chromatic: e.target.checked }); e.target.blur(); }} />
          {L('显示半音', 'Chromatic')}
        </label>
        <span className="zoom">
          {L('时间', 'Time')}
          <button onClick={() => zoom('x', 1 / 1.5)}>－</button>
          <button onClick={() => zoom('x', 1.5)}>＋</button>
          {L('音高', 'Pitch')}
          <button onClick={() => zoom('y', 1 / 1.2)}>－</button>
          <button onClick={() => zoom('y', 1.2)}>＋</button>
        </span>
      </div>
      <div className="barside right">
        <button onClick={() => playFrom('start')}>⏮ {L('从头听', 'From start')}</button>
        <button className="primary" onClick={() => (playing ? player.stop() : playFrom('view'))}>
          {playing ? `■ ${L('停止', 'Stop')}` : `▶ ${L('从这里听', 'From view')}`}
        </button>
        <button onClick={() => playFrom('cursor')}>⏵ {L('从光标听', 'From cursor')}</button>
        <button className={loop ? 'on' : ''} onClick={() => setState({ loop: !loop })}>{L('循环', 'Loop')}</button>
        <button className={metronome ? 'on' : ''} onClick={() => setState({ metronome: !metronome })}>{L('节拍器', 'Click')}</button>
        <Position />
      </div>
    </footer>
  );
}

export function Workspace() {
  const tab = useStore((s) => s.tab);
  const [collapsed, setCollapsed] = useState(false);
  const current = TABS.find((t) => t.id === tab)!;
  return (
    <div className="workspace">
      <TopBar />
      <div className="middle">
        <nav className="rail">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={t.id === tab && !collapsed ? 'on' : ''}
              onClick={() => {
                setCollapsed(t.id === getState().tab && !collapsed);
                setState({ tab: t.id });
              }}
            >
              <span>{t.icon}</span>
              <small>{L(t.zh, t.en)}</small>
            </button>
          ))}
        </nav>
        {!collapsed && <aside className="panel">{current.view()}</aside>}
        <PianoRoll />
      </div>
      <BottomBar />
    </div>
  );
}
