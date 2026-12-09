import { useCallback, useEffect, useState } from 'react';
import { bridge, type ProjectMeta } from '../state/bridge';
import { L, setState, toast, useStore } from '../state/store';
import { blankProject, createProject, importFile, openProject } from '../state/files';
import { askText, confirmAction } from './dialogs';

export function Home() {
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const saveDir = useStore((s) => s.settings.saveDir || s.defaultSaveDir);
  const language = useStore((s) => s.settings.language);
  const version = useStore((s) => s.version);

  const refresh = useCallback(() => {
    bridge.listProjects().then(setProjects).catch((e) => {
      setProjects([]);
      toast(L('读取工程目录失败：', 'Cannot read the project folder: ') + e.message);
    });
  }, []);
  useEffect(refresh, [refresh, saveDir]);

  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (e) {
      toast(L('操作失败：', 'Failed: ') + (e as Error).message);
    }
    refresh();
  };

  const create = async () => {
    const name = await askText(L('新工程叫什么？', 'Name your project'), L('我的第一首歌', 'My first song'));
    if (name) await attempt(() => createProject(blankProject(name)));
  };

  return (
    <div className="home">
      <header>
        <div>
          <h1>{L('旋律线', 'MelodyLine')}</h1>
          <p className="muted">{L('不识谱也能写歌', 'Write songs without reading music')}　v{version}</p>
        </div>
        <span className="spacer" />
        <button onClick={() => setState({ page: 'tutorial', backPage: 'home' })}>{L('乐理教学', 'Lessons')}</button>
        <button onClick={() => setState({ page: 'settings', backPage: 'home' })}>{L('设置', 'Settings')}</button>
      </header>
      <div className="row">
        <button className="primary big" onClick={() => void create()}>＋ {L('新建工程', 'New project')}</button>
        <button className="big" onClick={() => void importFile()}>{L('导入 MIDI / 简谱 / UST', 'Import MIDI / notation / UST')}</button>
        <span className="spacer" />
        <button onClick={() => void bridge.revealProject(null)}>{L('打开存档文件夹', 'Open project folder')}</button>
      </div>
      <p className="hint">{saveDir}</p>
      <div className="projects">
        {projects?.length === 0 && <p className="muted">{L('还没有工程。点“新建工程”开始吧。', 'No projects yet. Create one to start.')}</p>}
        {projects?.map((p) => (
          <div key={p.id} className="project" onClick={() => void openProject(p.id)}>
            <strong>{p.name}</strong>
            <small>
              {new Date(p.modified).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')} · {p.notes} {L('个音符', 'notes')}
            </small>
            <div className="row" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={async () => {
                  const name = await askText(L('重命名', 'Rename'), p.name);
                  if (name) await attempt(() => bridge.renameProject(p.id, name));
                }}
              >
                {L('重命名', 'Rename')}
              </button>
              <button onClick={() => void attempt(() => bridge.duplicateProject(p.id, `${p.name} ${L('副本', 'copy')}`))}>{L('复制', 'Duplicate')}</button>
              <button onClick={() => void bridge.revealProject(p.id)}>{L('文件夹', 'Folder')}</button>
              <button
                onClick={async () => {
                  if (await confirmAction(L('删除工程', 'Delete project'), L(`把“${p.name}”移到回收站？`, `Move “${p.name}” to the recycle bin?`), L('删除', 'Delete'))) {
                    await attempt(() => bridge.removeProject(p.id));
                  }
                }}
              >
                {L('删除', 'Delete')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
