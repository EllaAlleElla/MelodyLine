import { useEffect, useRef, useState } from 'react';
import { uid, type Recording } from '../../core/types';
import { bridge } from '../../state/bridge';
import { L, getState, setRecordings, setState, toast, useStore } from '../../state/store';
import { revealTick, select, setActiveGroup, setCursor } from '../../state/actions';
import { confirmAction } from '../dialogs';

const MIME: Record<string, string> = { webm: 'audio/webm', wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac' };

const update = (id: string, patch: Partial<Recording>) =>
  setRecordings((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));

async function store(bytes: Uint8Array, ext: string, name: string, duration: number) {
  const { projectId, project } = getState();
  if (!projectId || !project) return;
  const id = uid('r');
  const file = `${id}.${ext}`;
  await bridge.writeRecording(projectId, file, bytes);
  // The user may have switched projects while the file was written.
  if (getState().projectId !== projectId) return;
  setRecordings((list) => [...list, { id, file, name, duration, createdAt: new Date().toISOString(), noteIds: [], memo: '' }]);
}

function Take({ take }: { take: Recording }) {
  const [url, setUrl] = useState('');
  const notes = useStore((s) => s.project!.notes);
  const selection = useStore((s) => s.selection);
  const marked = notes.filter((n) => take.noteIds.includes(n.id));

  useEffect(() => {
    let made = '';
    let gone = false;
    void bridge
      .readRecording(getState().projectId!, take.file)
      .then((bytes) => {
        if (gone) return;
        made = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: MIME[take.file.split('.').pop()!] ?? 'audio/webm' }));
        setUrl(made);
      })
      .catch(() => setUrl(''));
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [take.file]);

  const show = () => {
    if (!marked.length) return;
    const first = marked.reduce((a, b) => (b.start < a.start ? b : a));
    const group = getState().project!.groups.find((g) => g.id === first.groupId);
    if (group) setActiveGroup(group);
    select(marked.map((n) => n.id));
    setCursor(first.start);
    revealTick(first.start);
  };

  return (
    <div
      className="take"
      onPointerEnter={() => setState({ highlight: new Set(take.noteIds) })}
      onPointerLeave={() => setState({ highlight: new Set() })}
    >
      <div className="row">
        <input
          key={take.name}
          className="grow"
          defaultValue={take.name}
          onBlur={(e) => e.target.value.trim() && e.target.value !== take.name && update(take.id, { name: e.target.value.trim() })}
        />
        <button
          title={L('删除录音', 'Delete take')}
          onClick={async () => {
            if (!(await confirmAction(L('删除录音', 'Delete take'), L(`把“${take.name}”移到回收站？`, `Move “${take.name}” to the recycle bin?`), L('删除', 'Delete')))) return;
            const projectId = getState().projectId!;
            setRecordings((list) => list.filter((r) => r.id !== take.id));
            await bridge.removeRecording(projectId, take.file);
          }}
        >
          ✕
        </button>
      </div>
      {url ? <audio controls src={url} /> : <small>{L('找不到音频文件', 'Audio file missing')}</small>}
      <textarea
        rows={2}
        placeholder={L('备注…', 'Notes…')}
        value={take.memo}
        onChange={(e) => update(take.id, { memo: e.target.value })}
      />
      <div className="row wrap">
        <button disabled={!selection.size} onClick={() => update(take.id, { noteIds: [...selection] })}>{L('标注为选中的音符', 'Link selected notes')}</button>
        <button disabled={!marked.length} onClick={show}>{L(`定位（${marked.length}）`, `Show (${marked.length})`)}</button>
        {take.noteIds.length > 0 && <button onClick={() => update(take.id, { noteIds: [] })}>{L('清除标注', 'Unlink')}</button>}
      </div>
    </div>
  );
}

export function RecordTab() {
  const takes = useStore((s) => s.project!.recordings);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);

  // Leaving the tab must not leave the microphone open.
  useEffect(() => () => recorder.current?.stop(), []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const began = Date.now();
      const projectId = getState().projectId;
      const timer = window.setInterval(() => setSeconds((Date.now() - began) / 1000), 200);
      media.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      media.onstop = async () => {
        window.clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        recorder.current = null;
        if (getState().projectId !== projectId) return;
        const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
        const count = getState().project!.recordings.length + 1;
        await store(bytes, 'webm', `${L('录音', 'Take')} ${count}`, (Date.now() - began) / 1000);
      };
      media.start();
      recorder.current = media;
      setSeconds(0);
      setRecording(true);
    } catch {
      toast(L('无法使用麦克风，请检查 Windows 的麦克风权限', 'Cannot access the microphone; check Windows privacy settings'));
    }
  };

  const importAudio = async () => {
    const file = await bridge.openFile([{ name: L('音频', 'Audio'), extensions: Object.keys(MIME) }]);
    if (!file) return;
    const ext = file.name.split('.').pop()!.toLowerCase();
    await store(file.bytes, MIME[ext] ? ext : 'webm', file.name.replace(/\.[^.]+$/, ''), 0);
  };

  return (
    <>
      <p className="hint">{L('哼一段灵感录下来。录音只做参考，不会混进播放和导出。标注能帮你记住它对应哪些音符。', 'Hum your idea. Takes are reference only and are never mixed into playback or export.')}</p>
      <button className={recording ? 'block recording' : 'block primary'} onClick={() => (recording ? recorder.current?.stop() : void start())}>
        {recording ? `■ ${L('停止', 'Stop')}  ${seconds.toFixed(0)}s` : `● ${L('开始录音', 'Record')}`}
      </button>
      <button className="block" onClick={() => void importAudio()}>{L('导入音频文件…', 'Import audio…')}</button>
      {takes.map((t) => <Take key={t.id} take={t} />)}
    </>
  );
}
