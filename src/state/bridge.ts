export interface ProjectMeta {
  id: string;
  name: string;
  modified: number;
  notes: number;
}

export interface Voicebank {
  dir: string;
  name: string;
  otos: { folder: string; bytes: Uint8Array }[];
}

type Filter = { name: string; extensions: string[] };

/** The API exposed by electron/preload.cjs. */
export interface Bridge {
  loadSettings(): Promise<{ settings: any; defaultSaveDir: string; version: string; systemLocale: string }>;
  saveSettings(settings: unknown): Promise<void>;
  listProjects(): Promise<ProjectMeta[]>;
  readProject(id: string): Promise<string>;
  saveProject(id: string, json: string): Promise<void>;
  createProject(name: string, json: string): Promise<string>;
  renameProject(id: string, name: string): Promise<string>;
  duplicateProject(id: string, name: string): Promise<string>;
  removeProject(id: string): Promise<void>;
  revealProject(id: string | null): Promise<void>;
  copyAllProjects(fromDir: string): Promise<number>;
  writeRecording(id: string, file: string, bytes: Uint8Array): Promise<void>;
  readRecording(id: string, file: string): Promise<Uint8Array>;
  removeRecording(id: string, file: string): Promise<void>;
  chooseFolder(): Promise<string | null>;
  openFile(filters: Filter[]): Promise<{ name: string; bytes: Uint8Array } | null>;
  saveFile(defaultName: string, filters: Filter[], bytes: Uint8Array): Promise<string | null>;
  showItem(path: string): Promise<void>;
  renderPdf(pages: string[]): Promise<Uint8Array>;
  pickVoicebank(): Promise<Voicebank | null>;
  loadVoicebank(): Promise<Voicebank | null>;
  readVoiceSample(dir: string, file: string): Promise<Uint8Array>;
  onClosing(fn: () => Promise<void>): void;
}

export const bridge: Bridge = (globalThis as any).melody;
