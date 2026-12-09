import { useState } from 'react';
import { parseJianpu } from '../core/jianpuText';
import { uid, type Note } from '../core/types';
import { ceilTo } from '../core/edit';
import { beatTicks } from '../core/theory';
import { L, activeGroup, closeModal, getState, toast } from '../state/store';
import { addNotes, revealTick, select, setActiveGroup, setCursor, groupOfKind } from '../state/actions';
import { Modal } from './dialogs';

const EXAMPLE = `1 1 5 5 | 6 6 5 - |
4 4 3 3 | 2 2 1 - |`;

export function JianpuInput() {
  const [text, setText] = useState('');
  const parsed = text.trim() ? parseJianpu(text, getState().project!, getState().settings.language) : null;

  const insert = () => {
    if (!parsed?.project.notes.length) return;
    const { cursor, project } = getState();
    const group = activeGroup()!.kind === 'drum' ? groupOfKind('melody', L('主旋律', 'Melody')) : activeGroup()!;
    const start = ceilTo(cursor, beatTicks(project!.timeSig));
    // Typed text goes into the current key; key or metre written in the text only affects reading it.
    const notes: Note[] = parsed.project.notes.map((n) => ({ ...n, id: uid(), groupId: group.id, start: start + n.start }));
    addNotes(notes);
    setActiveGroup(group);
    select(notes.map((n) => n.id));
    setCursor(Math.max(...notes.map((n) => n.start + n.duration)));
    revealTick(start);
    closeModal();
    toast(L(`已插入 ${notes.length} 个音符`, `Inserted ${notes.length} notes`));
  };

  return (
    <Modal title={L('键入简谱', 'Type numbered notation')} onClose={closeModal} wide>
      <p className="hint">
        {L(
          '1–7 音，0 休止；高音加 \'，低音加 ,；# 升 b 降；_ 时值减半（__ 再减半）；. 附点；- 多延长一拍；[135] 和弦；{345} 三连音；~ 连音线；另起一行写“词: …”填歌词。',
          "1–7 notes, 0 rest; ' octave up, , octave down; # sharp b flat; _ halves; . dotted; - one more beat; [135] chord; {345} triplet; ~ tie; a line “lyrics: …” adds words.",
        )}
      </p>
      <textarea autoFocus rows={8} value={text} placeholder={EXAMPLE} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <p className="hint">
        {parsed ? L(`识别到 ${parsed.project.notes.length} 个音符`, `${parsed.project.notes.length} notes recognised`) : L('会插入到光标处、当前分组。', 'Inserted at the cursor into the active group.')}
        {parsed?.warnings.map((w) => <span key={w} className="error"> {w}</span>)}
      </p>
      <footer>
        <button onClick={closeModal}>{L('取消', 'Cancel')}</button>
        <button className="primary" disabled={!parsed?.project.notes.length} onClick={insert}>{L('插入', 'Insert')}</button>
      </footer>
    </Modal>
  );
}
