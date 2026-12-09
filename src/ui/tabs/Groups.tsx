import { useState } from 'react';
import type { GroupKind, InstrumentId } from '../../core/types';
import { getUtauBank } from '../../audio/player';
import { L, commit, getState, useStore } from '../../state/store';
import { addGroup, removeGroup, selectGroup, setActiveGroup, updateGroup } from '../../state/actions';
import { confirmAction } from '../dialogs';
import { GROUP_KINDS, INSTRUMENTS, instrumentName, kindName } from '../common';
import { pickVoicebank } from '../voicebank';

export function GroupsTab() {
  const groups = useStore((s) => s.project!.groups);
  const notes = useStore((s) => s.project!.notes);
  const active = useStore((s) => s.activeGroupId);
  const [kind, setKind] = useState<GroupKind>('melody');
  const [, refresh] = useState(0);

  const unify = (id: string) =>
    commit((p) => ({ ...p, notes: p.notes.map((n) => (n.groupId === id ? { ...n, color: undefined, instrument: undefined } : n)) }));

  return (
    <>
      <p className="hint">{L('新放的音符会进入高亮的分组。选中“鼓”分组时，右侧会变成鼓机格子。', 'New notes go to the highlighted group. Selecting a drum group turns the view into a drum grid.')}</p>
      {groups.map((g) => {
        const count = notes.filter((n) => n.groupId === g.id).length;
        const isActive = g.id === active;
        return (
          <div key={g.id} className={isActive ? 'group on' : 'group'} onClick={() => !isActive && setActiveGroup(g)}>
            <div className="row">
              <input type="color" value={g.color} title={L('分组颜色', 'Group colour')} onChange={(e) => updateGroup(g.id, { color: e.target.value })} />
              <input
                key={g.name}
                className="grow"
                defaultValue={g.name}
                onBlur={(e) => e.target.value.trim() && e.target.value !== g.name && updateGroup(g.id, { name: e.target.value.trim() })}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
              <small>{count}</small>
            </div>
            <div className="row toggles">
              <button className={g.muted ? 'on' : ''} onClick={() => updateGroup(g.id, { muted: !g.muted })}>{L('静音', 'Mute')}</button>
              <button className={g.solo ? 'on' : ''} onClick={() => updateGroup(g.id, { solo: !g.solo })}>{L('独奏', 'Solo')}</button>
              <button className={g.hidden ? 'on' : ''} onClick={() => updateGroup(g.id, { hidden: !g.hidden })}>{L('隐藏', 'Hide')}</button>
              <span className="kind">{kindName(g.kind)}</span>
            </div>
            {isActive && (
              <>
                <label className="inline">
                  {L('类型', 'Type')}
                  <select
                    value={g.kind}
                    onChange={(e) => {
                      const next = e.target.value as GroupKind;
                      updateGroup(g.id, { kind: next, instrument: next === 'drum' ? 'drums' : getState().settings.defaultInstruments[next] });
                    }}
                    disabled={count > 0 && g.kind === 'drum'}
                  >
                    {GROUP_KINDS.filter((k) => count === 0 || (k === 'drum') === (g.kind === 'drum')).map((k) => <option key={k} value={k}>{kindName(k)}</option>)}
                  </select>
                </label>
                {g.kind !== 'drum' && (
                  <label className="inline">
                    {L('音色', 'Sound')}
                    <select value={g.instrument} onChange={(e) => updateGroup(g.id, { instrument: e.target.value as InstrumentId })}>
                      {INSTRUMENTS.map((i) => <option key={i} value={i}>{instrumentName(i)}</option>)}
                    </select>
                  </label>
                )}
                {g.instrument === 'utau' && (
                  <button className="block" onClick={() => void pickVoicebank().then(() => refresh((n) => n + 1))}>
                    {getUtauBank() ? `${L('声库', 'Voicebank')}: ${getUtauBank()!.name}` : L('选择 UTAU 声库文件夹…', 'Choose an UTAU voicebank folder…')}
                  </button>
                )}
                <label className="inline">
                  {L('音量', 'Volume')}
                  <input type="range" min={0} max={1} step={0.05} value={g.volume} onChange={(e) => updateGroup(g.id, { volume: +e.target.value })} />
                </label>
                <div className="row wrap">
                  <button onClick={() => selectGroup(g.id)}>{L('全选本组', 'Select all')}</button>
                  <button title={L('清除单个音符上改过的颜色和音色', 'Clear per-note colour and sound overrides')} onClick={() => unify(g.id)}>
                    {L('统一为组设置', 'Reset to group style')}
                  </button>
                  <button
                    disabled={groups.length < 2}
                    onClick={async () => {
                      if (!count || (await confirmAction(L('删除分组', 'Delete group'), L(`“${g.name}”里的 ${count} 个音符也会删除（可撤销）。`, `${count} notes in “${g.name}” will be deleted (undoable).`), L('删除', 'Delete')))) {
                        removeGroup(g.id);
                      }
                    }}
                  >
                    {L('删除分组', 'Delete')}
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
      <div className="row">
        <select value={kind} onChange={(e) => setKind(e.target.value as GroupKind)}>
          {GROUP_KINDS.map((k) => <option key={k} value={k}>{kindName(k)}</option>)}
        </select>
        <button className="grow" onClick={() => setActiveGroup(addGroup(kind, `${kindName(kind)} ${groups.filter((g) => g.kind === kind).length + 1}`))}>
          ＋ {L('新建分组', 'Add group')}
        </button>
      </div>
    </>
  );
}
