import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAPTERS } from '../tutorial/content';
import { parseJianpu } from '../core/jianpuText';
import { player } from '../audio/player';
import { L, getState, setState, updateSettings, useStore } from '../state/store';

function Example({ source }: { source: string }) {
  const play = () => {
    const { project } = parseJianpu(`1=C 4/4 bpm=92\n${source}`);
    void player.play(() => project, { from: 0, metronome: false, loop: false });
  };
  return (
    <div className="example">
      <button onClick={play}>▶</button>
      <code>{source}</code>
    </div>
  );
}

function Body({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => {
        if (line.startsWith('## ')) return <h3 key={i}>{line.slice(3)}</h3>;
        if (line.startsWith('- ')) return <li key={i}>{line.slice(2)}</li>;
        if (line.startsWith('> ')) return <blockquote key={i}>{line.slice(2)}</blockquote>;
        if (line.startsWith('!! ')) return <Example key={i} source={line.slice(3)} />;
        return <p key={i}>{line}</p>;
      })}
    </>
  );
}

export function TutorialPage() {
  const backPage = useStore((s) => s.backPage);
  const language = useStore((s) => s.settings.language);
  const [index, setIndex] = useState(() => Math.max(0, CHAPTERS.findIndex((c) => c.id === getState().settings.lessonProgress.chapter)));
  const chapter = CHAPTERS[index][language];
  const article = useRef<HTMLElement>(null);
  const resume = useRef(true);
  const timer = useRef(0);
  const latest = useRef({ chapter: CHAPTERS[index].id, scroll: 0 });

  const save = () => {
    window.clearTimeout(timer.current);
    const p = getState().settings.lessonProgress;
    if (p.chapter !== latest.current.chapter || p.scroll !== latest.current.scroll) void updateSettings({ lessonProgress: { ...latest.current } });
  };

  // Reopen where the reader stopped, once; later chapter changes start at the top.
  useLayoutEffect(() => {
    latest.current = { chapter: CHAPTERS[index].id, scroll: 0 };
    const saved = getState().settings.lessonProgress;
    if (resume.current && saved.chapter === CHAPTERS[index].id) {
      article.current!.scrollTop = saved.scroll;
      latest.current.scroll = saved.scroll;
    } else {
      article.current!.scrollTop = 0;
      save();
    }
    resume.current = false;
  }, [index]);
  useEffect(() => save, []);
  return (
    <div className="page">
      <header>
        <button onClick={() => { player.stop(); setState({ page: backPage }); }}>‹ {L('返回', 'Back')}</button>
        <h1>{L('乐理教学', 'Lessons')}</h1>
      </header>
      <div className="lessons">
        <nav>
          {CHAPTERS.map((c, i) => (
            <button key={c.id} className={i === index ? 'on' : ''} onClick={() => { player.stop(); setIndex(i); }}>{c[language].title}</button>
          ))}
        </nav>
        <article
          ref={article}
          onScroll={(e) => {
            latest.current.scroll = Math.round(e.currentTarget.scrollTop);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(save, 400);
          }}
        >
          <h2>{chapter.title}</h2>
          <Body text={chapter.body} />
          <div className="row">
            {index > 0 && <button onClick={() => setIndex(index - 1)}>‹ {L('上一章', 'Previous')}</button>}
            <span className="spacer" />
            {index < CHAPTERS.length - 1 && <button className="primary" onClick={() => setIndex(index + 1)}>{L('下一章', 'Next')} ›</button>}
          </div>
        </article>
      </div>
    </div>
  );
}

