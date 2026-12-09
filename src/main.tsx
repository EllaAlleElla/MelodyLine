import { createRoot } from 'react-dom/client';
import { App } from './App';
import { bridge } from './state/bridge';
import { withDefaults } from './state/settings';
import { flushSave, setState, startAutosave } from './state/store';
import { applyVoicebank } from './state/files';
import './styles.css';

async function boot() {
  const root = createRoot(document.getElementById('root')!);
  if (!bridge) {
    root.render(<p style={{ padding: 24 }}>请用桌面程序打开（npm run dev）。Run this inside the desktop app.</p>);
    return;
  }
  const { settings, defaultSaveDir, version, systemLocale } = await bridge.loadSettings();
  setState({ settings: withDefaults(settings, systemLocale), defaultSaveDir, version, ready: true });
  startAutosave();
  bridge.onClosing(flushSave);
  void bridge.loadVoicebank().then(applyVoicebank).catch(() => undefined);
  root.render(<App />);
}

void boot();
