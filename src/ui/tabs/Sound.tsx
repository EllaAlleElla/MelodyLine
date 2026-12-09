import { useState } from 'react';
import type { InstrumentId } from '../../core/types';
import { getUtauBank, player } from '../../audio/player';
import { L, commit, getState, toast, updateSettings, useStore } from '../../state/store';
import { DEFAULT_INSTRUMENTS, type SoundKind } from '../../state/settings';
import { updateGroup } from '../../state/actions';
import { INSTRUMENTS, instrumentName, kindName } from '../common';
import { pickVoicebank } from '../voicebank';

const KINDS = Object.keys(DEFAULT_INSTRUMENTS) as SoundKind[];

/** A short do-mi-sol so the sound can be judged before choosing it. */
function hear(instrument: InstrumentId) {
  const { project } = getState();
  const group = project?.groups.find((g) => g.kind !== 'drum') ?? project?.groups[0];
  if (!group) return;
  const sample = { ...group, kind: 'melody' as const };
  const low = instrument === 'bass' ? -24 : 0;
  [60, 64, 67].forEach((pitch, i) => {
    window.setTimeout(
      () => player.preview({ id: '', pitch: pitch + low, start: 0, duration: 240, groupId: group.id, velocity: 96, instrument }, sample, 0.3),
      i * 220,
    );
  });
}

function Picker({ value, onChange }: { value: InstrumentId; onChange: (v: InstrumentId) => void }) {
  return (
    <>
      <select
        className="grow"
        value={value}
        onChange={(e) => {
          const next = e.target.value as InstrumentId;
          onChange(next);
          hear(next);
        }}
      >
        {INSTRUMENTS.map((i) => <option key={i} value={i}>{instrumentName(i)}</option>)}
      </select>
      <button title={L('试听', 'Preview')} onClick={() => hear(value)}>▶</button>
    </>
  );
}

/** Give groups new sounds in one undo step; per-note overrides would hide the change, so clear them. */
function applySounds(pick: (kind: SoundKind) => InstrumentId) {
  commit((p) => {
    const melodic = new Set(p.groups.filter((g) => g.kind !== 'drum').map((g) => g.id));
    return {
      ...p,
      groups: p.groups.map((g) => (g.kind === 'drum' ? g : { ...g, instrument: pick(g.kind) })),
      notes: p.notes.map((n) => (melodic.has(n.groupId) && n.instrument ? { ...n, instrument: undefined } : n)),
    };
  });
  toast(L('已更换本工程的音色（可撤销）', 'Sounds changed (undoable)'));
}

export function SoundTab() {
  const groups = useStore((s) => s.project!.groups);
  const defaults = useStore((s) => s.settings.defaultInstruments);
  const [all, setAll] = useState<InstrumentId>('piano');
  const [, refresh] = useState(0);
  const melodic = groups.filter((g) => g.kind !== 'drum');
  const wantsBank = melodic.some((g) => g.instrument === 'utau') || Object.values(defaults).includes('utau') || all === 'utau';

  return (
    <>
      <h3>{L('全部换成同一种', 'One sound for everything')}</h3>
      <div className="row">
        <Picker value={all} onChange={setAll} />
      </div>
      <button className="block primary" onClick={() => applySounds(() => all)}>{L('应用到本工程所有分组', 'Apply to every group')}</button>
      <p className="hint">{L('鼓组不受影响；单个音符上改过的音色也会一起统一。', 'Drum groups are left alone; per-note sounds are reset too.')}</p>

      <h3>{L('本工程各分组', 'Groups in this project')}</h3>
      {melodic.map((g) => (
        <div key={g.id} className="sound">
          <span className="chip"><i style={{ background: g.color }} />{g.name}</span>
          <div className="row">
            <Picker value={g.instrument} onChange={(instrument) => updateGroup(g.id, { instrument })} />
          </div>
        </div>
      ))}

      <h3>{L('默认音色（新建工程和分组时用）', 'Defaults for new projects and groups')}</h3>
      {KINDS.map((kind) => (
        <div key={kind} className="row">
          <span className="kindlabel">{kindName(kind)}</span>
          <Picker value={defaults[kind]} onChange={(v) => void updateSettings({ defaultInstruments: { ...defaults, [kind]: v } })} />
        </div>
      ))}
      <button className="block" onClick={() => applySounds((kind) => defaults[kind])}>{L('把默认音色应用到本工程', 'Apply defaults to this project')}</button>
      <button className="block" onClick={() => void updateSettings({ defaultInstruments: DEFAULT_INSTRUMENTS })}>{L('恢复出厂默认', 'Restore factory defaults')}</button>

      {wantsBank && (
        <button className="block" onClick={() => void pickVoicebank().then(() => refresh((n) => n + 1))}>
          {getUtauBank() ? `${L('声库', 'Voicebank')}: ${getUtauBank()!.name}` : L('选择 UTAU 声库文件夹…', 'Choose an UTAU voicebank folder…')}
        </button>
      )}
    </>
  );
}
