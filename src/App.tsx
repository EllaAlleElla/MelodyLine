import { useEffect } from 'react';
import { THEMES } from './state/settings';
import { player } from './audio/player';
import { useStore } from './state/store';
import { Home } from './ui/Home';
import { Workspace } from './ui/Workspace';
import { SettingsPage } from './ui/Settings';
import { TutorialPage } from './ui/Tutorial';
import { ContextMenu } from './ui/dialogs';
import { handleKey } from './ui/keyboard';

export function App() {
  const ready = useStore((s) => s.ready);
  const page = useStore((s) => s.page);
  const theme = useStore((s) => s.settings.theme);
  const custom = useStore((s) => s.settings.customTheme);
  const language = useStore((s) => s.settings.language);
  const modal = useStore((s) => s.modal);
  const toast = useStore((s) => s.toast);

  useEffect(() => {
    const colors = theme === 'custom' ? custom : THEMES[theme];
    const root = document.documentElement;
    for (const [key, value] of Object.entries(colors)) {
      if (key !== 'scheme') root.style.setProperty(`--${key}`, value);
    }
    root.style.colorScheme = colors.scheme;
  }, [theme, custom]);

  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
    document.title = language === 'zh' ? '旋律线' : 'MelodyLine';
  }, [language]);

  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    if (page === 'home') player.stop();
  }, [page]);

  if (!ready) return null;
  return (
    // Keyed by language so every label re-renders when it changes.
    <div className="app" key={language}>
      {page === 'home' && <Home />}
      {page === 'work' && <Workspace />}
      {page === 'settings' && <SettingsPage />}
      {page === 'tutorial' && <TutorialPage />}
      <ContextMenu />
      {modal?.(() => undefined)}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
