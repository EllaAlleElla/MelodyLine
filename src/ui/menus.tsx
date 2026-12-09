/** Right-click menus and the editing dialogs they open. */
import { useState } from 'react';
import { GROUP_COLORS, PPQ, type Note } from '../core/types';
import { barTicks, beatTicks, durationName } from '../core/theory';
import { toPreset } from '../core/library';
import type { AlignMode } from '../core/edit';
import { player } from '../audio/player';
import { L, closeModal, getState, openModal, selectedNotes, setState, toast, updateSettings, type MenuItem } from '../state/store';
import {
  alignSelectionToBar, closeGaps, copySelection, cutSelection, deleteNotes, dotSelection, duplicateSelection, editSelection, moveSelection, paste, select, setCursor,
} from '../state/actions';
import { Modal, askText } from './dialogs';
import { INSTRUMENTS, instrumentName } from './common';

export async function editLyric(note: Note) {
  const { project } = getState();
  if (!project) return;
  const targets = selectedNotes().length > 1 ? selectedNotes().sort((a, b) => a.start - b.start) : [note];
  const text = await askText(
    L('填写歌词', 'Lyrics'),
    targets.map((n) => n.lyric ?? '').join(' ').trim(),
    targets.length > 1
      ? L('按时间顺序分给每个选中的音符：汉字一字一音，拼音/假名用空格分开', 'Assigned to the selected notes in order; separate syllables with spaces')
      : L('UTAU 声库一般用假名或拼音', 'UTAU voicebanks usually expect kana or pinyin'),
  );
  if (text === null) return;
  const words = targets.length > 1 ? text.match(/[㐀-鿿]|[^\s㐀-鿿]+/g) ?? [] : [text];
  const byId = new Map(targets.map((n, i) => [n.id, words[i] || undefined]));
  select(targets.map((n) => n.id));
  editSelection((n) => ({ lyric: byId.get(n.id) }));
}

function PasteMany({ mode }: { mode: 'clipboard' | 'selection' }) {
  const [times, setTimes] = useState(4);
  const [align, setAlign] = useState<AlignMode>(getState().settings.pasteAlign === 'none' ? 'none' : 'bar');
  return (
    <Modal title={L('重复粘贴', 'Repeat')} onClose={closeModal}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          closeModal();
          if (mode === 'clipboard') {
            // The clip keeps its original anchor, so only the spacing follows the new choice.
            paste(times, align);
          } else duplicateSelection(times, align);
        }}
      >
        <label>
          {L('份数', 'Copies')}
          <input type="number" min={1} max={256} autoFocus value={times} onChange={(e) => setTimes(Math.max(1, Math.min(256, +e.target.value || 1)))} />
        </label>
        <label>
          {L('每份的起点对齐到', 'Each copy starts on')}
          <select value={align} onChange={(e) => setAlign(e.target.value as AlignMode)}>
            <option value="none">{L('紧接着上一份', 'right after the previous one')}</option>
            <option value="beat">{L('下一拍', 'the next beat')}</option>
            <option value="bar">{L('下一小节', 'the next bar')}</option>
          </select>
        </label>
        <footer>
          <button type="button" onClick={closeModal}>{L('取消', 'Cancel')}</button>
          <button type="submit" className="primary">{L('粘贴', 'Paste')}</button>
        </footer>
      </form>
    </Modal>
  );
}

export function pasteManyDialog(mode: 'clipboard' | 'selection') {
  if (mode === 'clipboard' && !getState().clip) return toast(L('剪贴板是空的，先复制一些音符', 'Copy some notes first'));
  if (mode === 'selection' && !getState().selection.size) return toast(L('先选中要重复的音符', 'Select the notes to repeat'));
  openModal(() => <PasteMany mode={mode} />);
}

export async function savePreset() {
  const notes = selectedNotes();
  const { project, settings } = getState();
  if (!project || !notes.length) return toast(L('先选中要保存的音符', 'Select some notes first'));
  const name = await askText(L('给这个预设起个名字', 'Name this preset'), L('我的片段', 'My phrase'));
  if (!name) return;
  const drumIds = new Set(project.groups.filter((g) => g.kind === 'drum').map((g) => g.id));
  const drum = notes.every((n) => drumIds.has(n.groupId));
  void updateSettings({ userPresets: [...settings.userPresets, toPreset(name, notes, project, drum)] });
  setState({ tab: 'library' });
  toast(L('已保存到“和弦鼓点 → 我的”', 'Saved under Library → Mine'));
}

export function noteMenu(x: number, y: number, note: Note) {
  const { project, selection } = getState();
  if (!project) return;
  const many = selection.size > 1;
  const group = project.groups.find((g) => g.id === note.groupId)!;
  const beat = beatTicks(project.timeSig);
  const lang = getState().settings.language;
  const lengths = [...new Set([PPQ / 4, PPQ / 2, PPQ * 0.75, PPQ, PPQ * 1.5, PPQ * 2, PPQ * 3, PPQ * 4, beat, barTicks(project.timeSig)])].sort((a, b) => a - b);

  const items: MenuItem[] = [
    { label: many ? L(`已选 ${selection.size} 个音符`, `${selection.size} notes selected`) : durationName(note.duration, lang) },
    { separator: true },
    { label: L('复制', 'Copy'), action: () => void copySelection() },
    { label: L('剪切', 'Cut'), action: cutSelection },
    { label: L('向后复制一份', 'Duplicate after'), action: () => duplicateSelection() },
    { label: L('重复多份…', 'Repeat…'), action: () => pasteManyDialog('selection') },
    { label: L('删除', 'Delete'), action: () => deleteNotes(getState().selection) },
    { separator: true },
    {
      label: L('编入分组', 'Move to group'),
      children: project.groups
        .filter((g) => (g.kind === 'drum') === (group.kind === 'drum'))
        .map((g) => ({ label: g.name, checked: g.id === note.groupId, action: () => editSelection(() => ({ groupId: g.id })) })),
    },
    { label: L('颜色', 'Colour'), children: [{ swatches: { colors: GROUP_COLORS, pick: (color) => editSelection(() => ({ color })) } }] },
    { separator: true },
    { label: L('增加附点（时值 ×1.5）', 'Add a dot (×1.5 length)'), action: () => dotSelection(true) },
    { label: L('去掉附点', 'Remove the dot'), action: () => dotSelection(false) },
    {
      label: L('对齐', 'Align'),
      children: [
        { label: L('对齐到小节开头', 'To the start of the bar'), action: () => alignSelectionToBar('start') },
        { label: L('对齐到小节结尾', 'To the end of the bar'), action: () => alignSelectionToBar('end') },
      ],
    },
  ];
  if (many) items.splice(2, 0, { label: L('一键对齐（去掉音符间的空隙）', 'Close gaps between notes'), action: closeGaps });
  if (group.kind !== 'drum') {
    items.push(
      {
        label: L('音色', 'Sound'),
        children: [
          { label: L('跟随分组', 'Same as group'), checked: !note.instrument, action: () => editSelection(() => ({ instrument: undefined })) },
          ...INSTRUMENTS.map((i) => ({ label: instrumentName(i), checked: note.instrument === i, action: () => editSelection(() => ({ instrument: i })) })),
        ],
      },
      { label: L('时值', 'Length'), children: lengths.map((t) => ({ label: durationName(t, lang), checked: note.duration === t, action: () => editSelection(() => ({ duration: t })) })) },
      {
        label: L('音高', 'Pitch'),
        children: [
          { label: L('升半音 ♯', 'Semitone up ♯'), action: () => moveSelection(0, 0, 1) },
          { label: L('降半音 ♭', 'Semitone down ♭'), action: () => moveSelection(0, 0, -1) },
          { label: L('升八度', 'Octave up'), action: () => moveSelection(0, 0, 12) },
          { label: L('降八度', 'Octave down'), action: () => moveSelection(0, 0, -12) },
        ],
      },
      { label: L('歌词…', 'Lyrics…'), action: () => void editLyric(note) },
    );
  }
  items.push(
    {
      label: L('力度', 'Loudness'),
      children: ([[48, '很弱 pp', 'Very soft'], [68, '弱 p', 'Soft'], [96, '中 mf', 'Medium'], [112, '强 f', 'Loud'], [127, '很强 ff', 'Very loud']] as const).map(
        ([v, zh, en]) => ({ label: L(zh, en), checked: note.velocity === v, action: () => editSelection(() => ({ velocity: v })) }),
      ),
    },
    { separator: true },
    { label: L('保存为我的预设…', 'Save as preset…'), action: () => void savePreset() },
  );
  setState({ menu: { x, y, items } });
}

export function emptyMenu(x: number, y: number, tick: number) {
  const { clip, project } = getState();
  if (!project) return;
  setState({
    menu: {
      x,
      y,
      items: [
        { label: L('粘贴到这里', 'Paste here'), action: () => (clip ? paste(1, getState().settings.pasteAlign, tick) : toast(L('剪贴板是空的', 'Nothing to paste'))) },
        { label: L('重复粘贴…', 'Paste several…'), action: () => { setCursor(tick); pasteManyDialog('clipboard'); } },
        { separator: true },
        { label: L('把光标放到这里', 'Set cursor here'), action: () => setCursor(tick) },
        {
          label: L('从这里播放', 'Play from here'),
          action: () => void player.play(() => getState().project!, { from: tick, metronome: getState().metronome, loop: getState().loop }),
        },
        { label: L('全选当前分组', 'Select all in group'), action: () => select(getState().project!.notes.filter((n) => n.groupId === getState().activeGroupId).map((n) => n.id)) },
      ],
    },
  });
}
