import { useEffect, useState } from 'react';
import { bridge } from '../state/bridge';
import { ACTIONS, DEFAULT_KEYS, NOTE_KEY_PRESETS, THEMES, comboOf, type ActionId, type ExportFormat, type Lang, type ThemeColors, type ThemeId } from '../state/settings';
import { L, getState, setState, toast, updateSettings, useStore } from '../state/store';
import { EXPORT_FORMATS, applyVoicebank } from '../state/files';
import { getUtauBank } from '../audio/player';
import { confirmAction } from './dialogs';
import { pickVoicebank } from './voicebank';

async function changeSaveDir(next: string) {
  const { settings, defaultSaveDir } = getState();
  const old = settings.saveDir || defaultSaveDir;
  if ((next || defaultSaveDir) === old) return;
  await updateSettings({ saveDir: next });
  if (await confirmAction(L('搬运旧工程？', 'Bring projects along?'), L(`把原目录里的工程复制到新目录吗？原文件会保留。\n${old}`, `Copy projects from the old folder? Originals are kept.\n${old}`), L('复制过去', 'Copy'))) {
    try {
      const n = await bridge.copyAllProjects(old);
      toast(L(`复制了 ${n} 个工程`, `Copied ${n} projects`));
    } catch (e) {
      toast((e as Error).message);
    }
  }
}

/** Waits for the next key press and reports it. */
function useCapture(active: string | null, done: (combo: string | null) => void) {
  useEffect(() => {
    if (!active) return;
    const listen = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape' && active !== 'deselect') return done(null);
      const combo = comboOf(e);
      if (combo) done(combo);
    };
    window.addEventListener('keydown', listen, true);
    return () => window.removeEventListener('keydown', listen, true);
  }, [active, done]);
}

function NoteKeys() {
  const noteKeys = useStore((s) => s.settings.noteKeys);
  const [editing, setEditing] = useState<number | null>(null);
  useCapture(editing === null ? null : `note${editing}`, (combo) => {
    if (combo !== null && editing !== null) {
      if (combo.includes('+')) return toast(L('音符键请用单个按键', 'Note keys must be single keys'));
      const next = [...noteKeys];
      const other = next.indexOf(combo);
      if (other >= 0) next[other] = next[editing];
      next[editing] = combo;
      void updateSettings({ noteKeys: next });
    }
    setEditing(null);
  });
  const conflicts = (Object.entries(getState().settings.keys) as [ActionId, string][]).filter(([, k]) => noteKeys.includes(k));
  return (
    <>
      <div className="row wrap">
        <span>{L('预设', 'Presets')}</span>
        {NOTE_KEY_PRESETS.map((p) => (
          <button key={p.id} className={p.keys.join() === noteKeys.join() ? 'on' : ''} onClick={() => void updateSettings({ noteKeys: p.keys })}>{p.id}</button>
        ))}
      </div>
      <div className="notekeys">
        {noteKeys.map((key, i) => (
          <label key={i}>
            <span>{i + 1}</span>
            <button className={editing === i ? 'on' : ''} onClick={() => setEditing(i)}>{editing === i ? '…' : key}</button>
          </label>
        ))}
      </div>
      <p className="hint">{L('点按键再按新键即可修改。输入时按住 Shift 可临时高八度。', 'Click a key and press a new one. Hold Shift while typing for one octave up.')}</p>
      {conflicts.length > 0 && (
        <p className="error">{L('这些快捷键和音符键冲突（音符键优先）：', 'These shortcuts are shadowed by note keys: ')}{conflicts.map(([id]) => { const a = ACTIONS.find((x) => x[0] === id)!; return L(a[2], a[3]); }).join('、')}</p>
      )}
    </>
  );
}

function Shortcuts() {
  const keys = useStore((s) => s.settings.keys);
  const [editing, setEditing] = useState<ActionId | null>(null);
  useCapture(editing, (combo) => {
    if (combo !== null && editing) void updateSettings({ keys: { ...keys, [editing]: combo } });
    setEditing(null);
  });
  const pairs = (a: ActionId, b: ActionId) => {
    // "Scroll" and "move selection" intentionally share the arrow keys.
    const paired = (x: string, y: string) => x.startsWith('scroll') && y.startsWith('move');
    return paired(a, b) || paired(b, a) || [a, b].sort().join() === 'delete,inputErase';
  };
  return (
    <>
      <table className="shortcuts">
        <tbody>
          {ACTIONS.map(([id, , zh, en]) => {
            const clash = ACTIONS.some(([other]) => other !== id && keys[other] === keys[id] && keys[id] && !pairs(id, other));
            return (
              <tr key={id}>
                <td>{L(zh, en)}</td>
                <td><button className={editing === id ? 'on' : clash ? 'clash' : ''} onClick={() => setEditing(id)}>{editing === id ? L('按下新按键…', 'Press keys…') : keys[id] || '—'}</button></td>
                <td>
                  <button className="ghost" title={L('清除', 'Unbind')} onClick={() => void updateSettings({ keys: { ...keys, [id]: '' } })}>✕</button>
                  <button className="ghost" title={L('恢复默认', 'Reset')} onClick={() => void updateSettings({ keys: { ...keys, [id]: DEFAULT_KEYS[id] } })}>↺</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button onClick={() => void updateSettings({ keys: DEFAULT_KEYS })}>{L('全部恢复默认', 'Reset all')}</button>
      <p className="hint">{L('鼠标：滚轮上下滑动音高，Shift+滚轮左右滑动时间，Ctrl+滚轮缩放时间，Alt+滚轮缩放音高，按住中键拖动平移。Alt+拖音符可同时移动时间和音高。', 'Mouse: wheel scrolls pitch, Shift+wheel scrolls time, Ctrl+wheel zooms time, Alt+wheel zooms pitch, middle-drag pans. Alt+drag moves a note freely.')}</p>
    </>
  );
}

export function SettingsPage() {
  const settings = useStore((s) => s.settings);
  const defaultDir = useStore((s) => s.defaultSaveDir);
  const backPage = useStore((s) => s.backPage);
  const [, refresh] = useState(0);
  const custom = settings.customTheme;
  const setColor = (patch: Partial<ThemeColors>) => void updateSettings({ theme: 'custom', customTheme: { ...custom, ...patch } });
  const themes: [ThemeId, string][] = [
    ['dark', L('黑夜', 'Dark')], ['light', L('白天', 'Light')], ['sakura', L('樱花', 'Sakura')], ['forest', L('森林', 'Forest')], ['custom', L('自定义', 'Custom')],
  ];
  const colorFields: [keyof ThemeColors, string][] = [
    ['bg', L('背景', 'Background')], ['panel', L('面板', 'Panels')], ['text', L('文字', 'Text')], ['accent', L('主题色', 'Accent')], ['grid', L('网格线', 'Grid lines')], ['row', L('半音行', 'Shaded rows')],
  ];

  return (
    <div className="page">
      <header>
        <button onClick={() => setState({ page: backPage })}>‹ {L('返回', 'Back')}</button>
        <h1>{L('设置', 'Settings')}</h1>
      </header>
      <div className="content">
        <section>
          <h2>{L('通用', 'General')}</h2>
          <label>
            语言 / Language
            <select value={settings.language} onChange={(e) => void updateSettings({ language: e.target.value as Lang })}>
              <option value="zh">中文</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>{L('工程保存位置', 'Project folder')}</label>
          <div className="row">
            <input className="grow" readOnly value={settings.saveDir || defaultDir} />
            <button onClick={async () => { const dir = await bridge.chooseFolder(); if (dir) await changeSaveDir(dir); }}>{L('更改…', 'Change…')}</button>
            <button disabled={!settings.saveDir} onClick={() => void changeSaveDir('')}>{L('默认', 'Default')}</button>
          </div>
          <label>
            {L('默认导出格式', 'Default export format')}
            <select value={settings.defaultExport} onChange={(e) => void updateSettings({ defaultExport: e.target.value as ExportFormat })}>
              {EXPORT_FORMATS.map((f) => <option key={f.id} value={f.id}>{L(f.zh, f.en)}</option>)}
            </select>
          </label>
        </section>

        <section>
          <h2>{L('编辑习惯', 'Editing')}</h2>
          <label>
            {L('音符显示方式', 'Note display')}
            <select value={settings.noteStyle} onChange={(e) => void updateSettings({ noteStyle: e.target.value as 'block' | 'line' })}>
              <option value="block">{L('块状（类 FL Studio）', 'Blocks (like FL Studio)')}</option>
              <option value="line">{L('圆点＋旋律线', 'Dots with a melody line')}</option>
            </select>
          </label>
          <label>
            {L('按住音符左右拖动时', 'Dragging a note sideways')}
            <select value={settings.horizontalDrag} onChange={(e) => void updateSettings({ horizontalDrag: e.target.value as 'length' | 'move' })}>
              <option value="length">{L('改变长度（Alt+拖动为移动）', 'changes its length (Alt+drag moves)')}</option>
              <option value="move">{L('移动位置（拖右边缘改长度）', 'moves it (drag the right edge to resize)')}</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.clickDelete} onChange={(e) => void updateSettings({ clickDelete: e.target.checked })} />
            {L('左键点击已有的音符直接删除（拖动仍然是编辑）', 'Left-click an existing note to delete it (dragging still edits)')}
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.ignoreFocusClick} onChange={(e) => void updateSettings({ ignoreFocusClick: e.target.checked })} />
            {L('从别的窗口点回来的那一下，不放置也不删除音符', 'The click that switches back to this window adds or deletes nothing')}
          </label>
          <label>
            {L('粘贴时自动对齐', 'Paste alignment')}
            <select value={settings.pasteAlign} onChange={(e) => void updateSettings({ pasteAlign: e.target.value as 'none' | 'beat' | 'bar' })}>
              <option value="none">{L('紧挨着放', 'No alignment')}</option>
              <option value="beat">{L('对齐到拍', 'To the beat')}</option>
              <option value="bar">{L('对齐到小节', 'To the bar')}</option>
            </select>
          </label>
        </section>

        <section>
          <h2>{L('外观', 'Appearance')}</h2>
          <div className="row wrap">
            {themes.map(([id, name]) => <button key={id} className={settings.theme === id ? 'on' : ''} onClick={() => void updateSettings({ theme: id })}>{name}</button>)}
          </div>
          {settings.theme === 'custom' && (
            <>
              <div className="row wrap">
                <span>{L('从预设开始', 'Start from')}</span>
                {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((id) => (
                  <button key={id} onClick={() => void updateSettings({ customTheme: { ...THEMES[id] } })}>{themes.find((t) => t[0] === id)![1]}</button>
                ))}
              </div>
              <div className="colors">
                {colorFields.map(([key, name]) => (
                  <label key={key}>
                    <input type="color" value={custom[key]} onChange={(e) => setColor({ [key]: e.target.value })} />
                    {name}
                  </label>
                ))}
              </div>
              <label className="check">
                <input type="checkbox" checked={custom.scheme === 'dark'} onChange={(e) => setColor({ scheme: e.target.checked ? 'dark' : 'light' })} />
                {L('深色控件', 'Dark form controls')}
              </label>
            </>
          )}
          <p className="hint">{L('分组和单个音符的颜色在工作页面里改。', 'Group and note colours are set inside a project.')}</p>
        </section>

        <section>
          <h2>{L('键盘输入音符', 'Typing notes')}</h2>
          <NoteKeys />
        </section>

        <section>
          <h2>{L('快捷键', 'Shortcuts')}</h2>
          <Shortcuts />
        </section>

        <section>
          <h2>UTAU</h2>
          <p className="hint">
            {L(
              '本软件不附带歌姬声库（版权原因）。选择你下载好的声库文件夹后，把分组音色设为“UTAU 声库”即可简易试唱；正式合成请导出 UST 到 UTAU / OpenUtau。',
              'No voicebank is bundled for licensing reasons. Pick a downloaded bank, set a group’s sound to “UTAU voicebank” for a rough preview, and export UST to UTAU or OpenUtau for real rendering.',
            )}
          </p>
          <div className="row">
            <input className="grow" readOnly value={settings.utauDir} placeholder={L('未选择', 'None')} />
            <button onClick={() => void pickVoicebank().then(() => refresh((n) => n + 1))}>{L('选择声库…', 'Choose…')}</button>
            <button disabled={!settings.utauDir} onClick={() => { applyVoicebank(null); void updateSettings({ utauDir: '' }); }}>{L('移除', 'Remove')}</button>
          </div>
          {settings.utauDir && <p className="hint">{getUtauBank() ? `${getUtauBank()!.name} · ${getUtauBank()!.size}` : L('声库没有载入成功', 'Voicebank failed to load')}</p>}
        </section>
      </div>
    </div>
  );
}
