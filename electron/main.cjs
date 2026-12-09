const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');

// Lets automated tests run against a throw-away profile.
const testDir = process.env.MELODYLINE_TEST_DIR;
if (testDir) app.setPath('userData', path.join(testDir, 'userData'));

let win = null;
let settings = {};
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const defaultSaveDir = () => (testDir ? path.join(testDir, 'projects') : path.join(app.getPath('documents'), 'MelodyLine'));
const saveDir = () => settings.saveDir || defaultSaveDir();

function loadSettings() {
  try {
    settings = JSON.parse(fsSync.readFileSync(settingsFile(), 'utf8'));
  } catch {
    settings = {};
  }
}

async function writeAtomic(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

/** A single path segment that is safe to use as a file or folder name on Windows. */
function safeName(name) {
  let s = String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim().slice(0, 80);
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = `_${s}`;
  return s || 'untitled';
}

function projectDir(id) {
  if (safeName(id) !== id || id === '.' || id === '..') throw new Error('Invalid project id');
  return path.join(saveDir(), id);
}

async function freeId(name, keep) {
  const base = safeName(name);
  let id = base;
  // Windows names are case-insensitive, so changing only the case is not a clash.
  const mine = (candidate) => candidate.toLowerCase() === keep?.toLowerCase();
  for (let i = 2; !mine(id) && fsSync.existsSync(path.join(saveDir(), id)); i++) id = `${base} (${i})`;
  return id;
}

async function listProjects() {
  await fs.mkdir(saveDir(), { recursive: true });
  const out = [];
  for (const entry of await fs.readdir(saveDir(), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(saveDir(), entry.name, 'project.json');
    try {
      const stat = await fs.stat(file);
      const data = JSON.parse(await fs.readFile(file, 'utf8'));
      out.push({ id: entry.name, name: data.name || entry.name, modified: stat.mtimeMs, notes: data.notes?.length ?? 0 });
    } catch {
      /* not a project folder */
    }
  }
  return out.sort((a, b) => b.modified - a.modified);
}

function handle(channel, fn) {
  ipcMain.handle(channel, (_event, ...args) => fn(...args));
}

handle('settings:load', () => ({ settings, defaultSaveDir: defaultSaveDir(), version: app.getVersion(), systemLocale: app.getLocale() }));
handle('settings:save', async (next) => {
  settings = next;
  await writeAtomic(settingsFile(), JSON.stringify(next, null, 2));
});

handle('projects:list', listProjects);
handle('projects:read', (id) => fs.readFile(path.join(projectDir(id), 'project.json'), 'utf8'));
handle('projects:save', (id, json) => writeAtomic(path.join(projectDir(id), 'project.json'), json));
handle('projects:create', async (name, json) => {
  await fs.mkdir(saveDir(), { recursive: true });
  const id = await freeId(name);
  await writeAtomic(path.join(projectDir(id), 'project.json'), json);
  return id;
});
handle('projects:rename', async (id, name) => {
  const next = await freeId(name, id);
  if (next !== id) await fs.rename(projectDir(id), projectDir(next));
  const file = path.join(projectDir(next), 'project.json');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  data.name = name;
  await writeAtomic(file, JSON.stringify(data));
  return next;
});
handle('projects:duplicate', async (id, name) => {
  const next = await freeId(name);
  await fs.cp(projectDir(id), projectDir(next), { recursive: true });
  const file = path.join(projectDir(next), 'project.json');
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  data.name = name;
  await writeAtomic(file, JSON.stringify(data));
  return next;
});
handle('projects:remove', (id) => shell.trashItem(projectDir(id)));
handle('projects:reveal', async (id) => {
  const dir = id ? projectDir(id) : saveDir();
  await fs.mkdir(dir, { recursive: true });
  await shell.openPath(dir);
});
handle('projects:copyAll', async (fromDir) => {
  // Used after the save location changes; never overwrites an existing project.
  const from = fromDir || defaultSaveDir();
  const to = saveDir();
  if (path.resolve(from) === path.resolve(to) || path.resolve(to).startsWith(path.resolve(from) + path.sep)) return 0;
  let count = 0;
  for (const entry of await fs.readdir(from, { withFileTypes: true }).catch(() => [])) {
    const source = path.join(from, entry.name);
    if (!entry.isDirectory() || !fsSync.existsSync(path.join(source, 'project.json'))) continue;
    const id = await freeId(entry.name);
    await fs.cp(source, path.join(to, id), { recursive: true });
    count++;
  }
  return count;
});

const recordingPath = (id, file) => path.join(projectDir(id), 'recordings', safeName(file));
handle('recordings:write', async (id, file, bytes) => writeAtomic(recordingPath(id, file), Buffer.from(bytes)));
handle('recordings:read', async (id, file) => new Uint8Array(await fs.readFile(recordingPath(id, file))));
handle('recordings:remove', (id, file) => shell.trashItem(recordingPath(id, file)).catch(() => {}));

handle('dialog:folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
handle('dialog:open', async (filters) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled) return null;
  const file = r.filePaths[0];
  return { name: path.basename(file), bytes: new Uint8Array(await fs.readFile(file)) };
});
handle('dialog:save', async (defaultName, filters, bytes) => {
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(settings.exportDir || app.getPath('documents'), safeName(defaultName)),
    filters,
  });
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, Buffer.from(bytes));
  return r.filePath;
});
handle('shell:showItem', (file) => shell.showItemInFolder(file));

/** Renders SVG pages to an A4 PDF with Chromium's own printer. */
handle('export:pdf', async (pages) => {
  const html =
    '<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:0}html,body{margin:0}' +
    'svg{display:block;width:210mm;height:297mm;page-break-after:always}svg:last-child{page-break-after:auto}</style>' +
    pages.join('');
  const tmp = path.join(app.getPath('temp'), `melodyline-print-${Date.now()}.html`);
  await fs.writeFile(tmp, html);
  const printer = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await printer.loadFile(tmp);
    return new Uint8Array(await printer.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } }));
  } finally {
    printer.destroy();
    await fs.rm(tmp, { force: true });
  }
});

// UTAU voicebanks: only folders the user picked may be read.
async function scanVoicebank(dir) {
  const otos = [];
  async function walk(rel, depth) {
    const abs = path.join(dir, rel);
    for (const entry of await fs.readdir(abs, { withFileTypes: true })) {
      if (entry.isDirectory() && depth < 3) await walk(path.posix.join(rel, entry.name), depth + 1);
      else if (entry.name.toLowerCase() === 'oto.ini') {
        otos.push({ folder: rel, bytes: new Uint8Array(await fs.readFile(path.join(abs, entry.name))) });
      }
    }
  }
  await walk('', 0);
  return { dir, name: path.basename(dir), otos };
}
handle('utau:pick', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (r.canceled) return null;
  return scanVoicebank(r.filePaths[0]);
});
handle('utau:load', async () => (settings.utauDir ? scanVoicebank(settings.utauDir).catch(() => null) : null));
handle('utau:read', async (dir, file) => {
  const full = path.resolve(dir, file);
  if (!full.startsWith(path.resolve(dir) + path.sep) || !/\.wav$/i.test(full)) throw new Error('Refused');
  return new Uint8Array(await fs.readFile(full));
});

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: '旋律线 MelodyLine',
    backgroundColor: '#1c1e26',
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Give the renderer a chance to flush its autosave before the window goes away.
  let closing = false;
  win.on('close', (event) => {
    if (closing) return;
    event.preventDefault();
    closing = true;
    const done = () => win && !win.isDestroyed() && win.destroy();
    ipcMain.once('app:closed', done);
    win.webContents.send('app:closing');
    setTimeout(done, 3000);
  });
  win.on('closed', () => (win = null));

  if (process.env.VITE_DEV_URL) win.loadURL(process.env.VITE_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

if (!testDir && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    loadSettings();
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'media'));
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
