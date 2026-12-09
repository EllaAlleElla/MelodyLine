import { useState } from 'react';
import {
  CHORD_STYLES, DRUM_LANES, DRUM_PATTERNS, PROGRESSIONS, RHYTHMS, type Draft,
  chordBar, chordOn, drumBar, fromPreset, patternBarTicks, rhythmNotes, middleDo,
} from '../../core/library';
import type { Group } from '../../core/types';
import { barTicks, jianpuLabel } from '../../core/theory';
import { player } from '../../audio/player';
import { L, activeGroup, getState, updateSettings, useStore } from '../../state/store';
import { applyRhythmToSelection, groupOfKind, insertDrafts } from '../../state/actions';
import { savePreset } from '../menus';

function hear(drafts: Draft[], group: Group) {
  const { project } = getState();
  if (!project) return;
  const msPerTick = 60000 / project.bpm / 480;
  const first = Math.min(...drafts.map((d) => d.start));
  for (const d of drafts) {
    window.setTimeout(
      () => player.preview({ ...d, id: '', groupId: group.id }, group, (d.duration * msPerTick) / 1000),
      (d.start - first) * msPerTick,
    );
  }
}

const chordGroup = () => groupOfKind('chord', L('和弦', 'Chords'));
const drumGroup = () => groupOfKind('drum', L('鼓', 'Drums'));
const melodicGroup = () => {
  const a = activeGroup()!;
  return a.kind === 'drum' ? groupOfKind('melody', L('主旋律', 'Melody')) : a;
};
/** An existing group to audition with, without creating anything. */
const probe = (drum: boolean) => {
  const groups = getState().project!.groups;
  return groups.find((g) => (g.kind === 'drum') === drum) ?? { ...groups[0], instrument: drum ? ('drums' as const) : groups[0].instrument, kind: drum ? ('drum' as const) : groups[0].kind };
};

function Row({ title, sub, onInsert, onHear }: { title: string; sub?: string; onInsert: () => void; onHear: () => void }) {
  return (
    <div className="preset">
      <button className="main" onClick={onInsert} title={L('插入到光标处', 'Insert at cursor')}>
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
      </button>
      <button onClick={onHear} title={L('试听', 'Preview')}>▶</button>
    </div>
  );
}

type Section = 'chords' | 'progressions' | 'drums' | 'rhythm' | 'mine';

export function LibraryTab() {
  const project = useStore((s) => s.project!);
  const presets = useStore((s) => s.settings.userPresets);
  const hasSelection = useStore((s) => s.selection.size > 0);
  const [section, setSection] = useState<Section>('chords');
  const [style, setStyle] = useState('block');
  const [seventh, setSeventh] = useState(false);
  const [bars, setBars] = useState(2);
  const bar = barTicks(project.timeSig);

  const chordNames = (degree: number) => chordOn(degree, project, seventh).pitches.map((p) => jianpuLabel(p, project.tonic, project.scaleId)).join(' ');
  const progressionDrafts = (degrees: number[]) => degrees.flatMap((d, i) => chordBar(chordOn(d, project, seventh), style, project, i * bar));

  const sections: [Section, string][] = [
    ['chords', L('和弦', 'Chords')],
    ['progressions', L('进行', 'Progressions')],
    ['drums', L('鼓点', 'Drums')],
    ['rhythm', L('节奏型', 'Rhythm')],
    ['mine', L('我的', 'Mine')],
  ];

  return (
    <>
      <div className="segmented">
        {sections.map(([id, label]) => <button key={id} className={section === id ? 'on' : ''} onClick={() => setSection(id)}>{label}</button>)}
      </div>
      <p className="hint">{L('点名字插入到光标处（时间尺上点一下可移动光标），▶ 试听。', 'Click a name to insert at the cursor (click the ruler to move it); ▶ previews.')}</p>

      {(section === 'chords' || section === 'progressions') && (
        <>
          <label className="inline">
            {L('弹法', 'Style')}
            <select value={style} onChange={(e) => setStyle(e.target.value)}>
              {CHORD_STYLES.map((s) => <option key={s.id} value={s.id}>{L(s.zh, s.en)}</option>)}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={seventh} onChange={(e) => setSeventh(e.target.checked)} />
            {L('七和弦（更丰富）', 'Seventh chords (richer)')}
          </label>
        </>
      )}

      {section === 'chords' &&
        [1, 2, 3, 4, 5, 6, 7].map((degree) => {
          const chord = chordOn(degree, project, seventh);
          const drafts = () => chordBar(chord, style, project);
          return (
            <Row
              key={degree}
              title={`${chord.symbol}　${chord.roman}`}
              sub={L(`${degree} 级和弦：${chordNames(degree)}`, `Degree ${degree}: ${chordNames(degree)}`)}
              onInsert={() => insertDrafts(drafts(), chordGroup(), bar)}
              onHear={() => hear(drafts(), probe(false))}
            />
          );
        })}

      {section === 'progressions' &&
        PROGRESSIONS.map((p) => (
          <Row
            key={p.id}
            title={L(p.zh, p.en)}
            sub={`${p.degrees.map((d) => chordOn(d, project, seventh).symbol).join(' – ')}　${L(p.descZh, p.descEn)}`}
            onInsert={() => insertDrafts(progressionDrafts(p.degrees), chordGroup(), bar * p.degrees.length)}
            onHear={() => hear(progressionDrafts(p.degrees), probe(false))}
          />
        ))}

      {section === 'drums' && (
        <>
          <label className="inline">
            {L('一次插入小节数', 'Bars to insert')}
            <input className="num" type="number" min={1} max={64} value={bars} onChange={(e) => setBars(Math.max(1, Math.min(64, +e.target.value || 1)))} />
          </label>
          {[...DRUM_PATTERNS]
            .sort((a) => (a.sig[0] === project.timeSig.numerator && a.sig[1] === project.timeSig.denominator ? -1 : 1))
            .map((p) => {
              const fits = p.sig[0] === project.timeSig.numerator && p.sig[1] === project.timeSig.denominator;
              const length = patternBarTicks(p);
              return (
                <Row
                  key={p.id}
                  title={L(p.zh, p.en)}
                  sub={`${p.sig[0]}/${p.sig[1]}${fits ? '' : L('（和当前节拍不一致）', ' (different metre)')}  ${Object.keys(p.lanes).map((k) => { const lane = DRUM_LANES.find((l) => l.key === +k)!; return L(lane.zh, lane.en); }).join(' ')}`}
                  onInsert={() => insertDrafts(Array.from({ length: bars }, (_, i) => drumBar(p, i * length)).flat(), drumGroup(), bars * length)}
                  onHear={() => hear(drumBar(p), probe(true))}
                />
              );
            })}
        </>
      )}

      {section === 'rhythm' && (
        <>
          <p className="hint">
            {hasSelection
              ? L('点一个节奏型，会把选中的旋律按它重新排节奏（音高不变，可撤销）。', 'Click a figure to re-time the selected notes (pitches stay; undoable).')
              : L('没有选中音符时，点一下会在光标处放一组 do，再上下拖动改成你要的音。', 'With nothing selected, a figure of “do” is inserted; drag the notes to the pitches you want.')}
          </p>
          {RHYTHMS.map((r) => {
            const length = r.steps.reduce((s, v) => s + Math.abs(v), 0);
            const drafts = () => rhythmNotes(r.steps, middleDo(project), 0);
            return (
              <Row
                key={r.id}
                title={L(r.zh, r.en)}
                sub={`${r.jianpu}　${L(r.descZh, r.descEn)}`}
                onInsert={() => (hasSelection ? applyRhythmToSelection(r.steps) : insertDrafts(drafts(), melodicGroup(), length))}
                onHear={() => hear([0, 1, 2].flatMap((i) => rhythmNotes(r.steps, middleDo(project), i * length)), probe(false))}
              />
            );
          })}
        </>
      )}

      {section === 'mine' && (
        <>
          <button className="block" disabled={!hasSelection} onClick={() => void savePreset()}>＋ {L('把选中的音符存成预设', 'Save selection as preset')}</button>
          {!presets.length && <p className="hint">{L('这里还空着。预设对所有工程通用，并会跟随当前调式。', 'Nothing yet. Presets are shared by all projects and follow the current key.')}</p>}
          {presets.map((p) => {
            const end = Math.max(...p.notes.map((n) => n.start + n.duration));
            const length = Math.ceil(end / bar) * bar;
            return (
              <div key={p.id} className="row">
                <div className="grow">
                  <Row
                    title={p.name}
                    sub={L(`${p.notes.length} 个音符${p.drum ? '（鼓）' : ''}`, `${p.notes.length} notes${p.drum ? ' (drums)' : ''}`)}
                    onInsert={() => insertDrafts(fromPreset(p, project, 0), p.drum ? drumGroup() : melodicGroup(), length)}
                    onHear={() => hear(fromPreset(p, project, 0), probe(p.drum))}
                  />
                </div>
                <button title={L('删除预设', 'Delete preset')} onClick={() => void updateSettings({ userPresets: presets.filter((x) => x.id !== p.id) })}>✕</button>
              </div>
            );
          })}
        </>
      )}
    </>
  );
}
