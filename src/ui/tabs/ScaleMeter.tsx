import { useRef } from 'react';
import { SCALES, TIME_SIGNATURES, TONIC_NAMES, accent, getScale, remapPitch, solfege, scalePitch } from '../../core/theory';
import { player } from '../../audio/player';
import { L, activeGroup, commit, getState, useStore } from '../../state/store';
import { setProjectKey } from '../../state/actions';
import { choose } from '../dialogs';

async function changeKey(tonic: number, scaleId: string) {
  const project = getState().project!;
  if (project.tonic === tonic && project.scaleId === scaleId) return;
  const drums = new Set(project.groups.filter((g) => g.kind === 'drum').map((g) => g.id));
  if (!project.notes.some((n) => !drums.has(n.groupId))) return setProjectKey(tonic, scaleId, null);
  const answer = await choose(
    L('已经写好的音符怎么办？', 'What about existing notes?'),
    L('“跟着移调”会保持简谱数字不变（1 还是 1）；“音高不动”只改变标记方式。', '“Move with key” keeps the numbers (1 stays 1); “Keep pitches” only relabels.'),
    [
      { id: 'keep', label: L('音高不动', 'Keep pitches') },
      { id: 'move', label: L('跟着移调', 'Move with key'), primary: true },
    ],
  );
  if (!answer) return;
  const from = { tonic: project.tonic, scaleId: project.scaleId };
  setProjectKey(tonic, scaleId, answer === 'move' ? (p) => remapPitch(p, from, { tonic, scaleId }) : null);
}

function playScale() {
  const { project } = getState();
  const group = project?.groups.find((g) => g.kind !== 'drum') ?? activeGroup();
  if (!project || !group) return;
  const count = getScale(project.scaleId).steps.length;
  for (let i = 0; i <= count; i++) {
    const pitch = scalePitch(i, project.tonic, project.scaleId);
    window.setTimeout(() => player.preview({ id: '', pitch, start: 0, duration: 240, groupId: group.id, velocity: 96 }, group, 0.25), i * 260);
  }
}

export function ScaleTab() {
  const tonic = useStore((s) => s.project!.tonic);
  const scaleId = useStore((s) => s.project!.scaleId);
  return (
    <>
      <h3>{L('主音（1 = ?）', 'Tonic (1 = ?)')}</h3>
      <div className="tonics">
        {TONIC_NAMES.map((name, i) => (
          <button key={name} className={i === tonic ? 'on' : ''} onClick={() => void changeKey(i, scaleId)}>{name}</button>
        ))}
      </div>
      <h3>{L('调式', 'Scale')}</h3>
      <button className="block" onClick={playScale}>▶ {L('试听当前音阶', 'Hear this scale')}</button>
      <p className="hint">
        {getScale(scaleId).steps.map((_, i) => solfege(scalePitch(i, tonic, scaleId), tonic, scaleId)).join('  ')}
      </p>
      <div className="cards">
        {SCALES.map((s) => (
          <button key={s.id} className={s.id === scaleId ? 'card on' : 'card'} onClick={() => void changeKey(tonic, s.id)}>
            <strong>{L(s.zh, s.en)}</strong>
            <span className="degrees">{s.degrees.join('  ')}</span>
            <small>{L(s.descZh, s.descEn)}</small>
          </button>
        ))}
      </div>
    </>
  );
}

export function MeterTab() {
  const ts = useStore((s) => s.project!.timeSig);
  const bpm = useStore((s) => s.project!.bpm);
  const taps = useRef<number[]>([]);
  const setSig = (numerator: number, denominator: number) => commit((p) => ({ ...p, timeSig: { numerator, denominator } }));
  const setBpm = (value: number) => {
    const next = Math.max(20, Math.min(300, Math.round(value)));
    commit((p) => (p.bpm === next ? p : { ...p, bpm: next }));
  };
  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now].slice(-6);
    const t = taps.current;
    if (t.length >= 3) setBpm(60000 / ((t[t.length - 1] - t[0]) / (t.length - 1)));
  };
  return (
    <>
      <h3>{L('速度（每分钟四分音符数）', 'Tempo (quarter notes per minute)')}</h3>
      <div className="row">
        <input type="range" min={40} max={220} value={bpm} onChange={(e) => setBpm(+e.target.value)} />
        <input
          className="num"
          type="number"
          key={bpm}
          defaultValue={bpm}
          min={20}
          max={300}
          onBlur={(e) => setBpm(+e.target.value || bpm)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
      <button className="block" onClick={tap}>{L('跟着心里的节奏连续点这里测速', 'Tap here in time to set the tempo')}</button>
      <h3>{L('节拍', 'Time signature')}</h3>
      <p className="beats">
        {Array.from({ length: ts.numerator }, (_, i) => (
          <i key={i} className={['weak', 'medium', 'strong'][accent(i, ts)]} />
        ))}
      </p>
      <div className="cards">
        {TIME_SIGNATURES.map((t) => (
          <button key={`${t.n}/${t.d}`} className={t.n === ts.numerator && t.d === ts.denominator ? 'card on' : 'card'} onClick={() => setSig(t.n, t.d)}>
            <strong>{t.n}/{t.d} {L(t.zh, t.en)}</strong>
            <small>{L(t.descZh, t.descEn)}</small>
          </button>
        ))}
      </div>
      <h3>{L('自定义', 'Custom')}</h3>
      <div className="row">
        <input className="num" type="number" min={1} max={32} value={ts.numerator} onChange={(e) => setSig(Math.max(1, Math.min(32, +e.target.value || 1)), ts.denominator)} />
        <span>/</span>
        <select value={ts.denominator} onChange={(e) => setSig(ts.numerator, +e.target.value)}>
          {[2, 4, 8, 16].map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>
      <p className="hint">
        {L(
          `现在一拍是一个 ${ts.denominator} 分音符，一小节 ${ts.numerator} 拍。右侧默认一格就是一拍；把时间轴放大，格子会自动细分出半拍、四分之一拍。`,
          `One beat is a 1/${ts.denominator} note, ${ts.numerator} per bar. One grid cell is one beat; zoom time in to get half and quarter beats.`,
        )}
      </p>
    </>
  );
}
