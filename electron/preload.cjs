const { contextBridge, ipcRenderer } = require('electron');

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('melody', {
  loadSettings: call('settings:load'),
  saveSettings: call('settings:save'),
  listProjects: call('projects:list'),
  readProject: call('projects:read'),
  saveProject: call('projects:save'),
  createProject: call('projects:create'),
  renameProject: call('projects:rename'),
  duplicateProject: call('projects:duplicate'),
  removeProject: call('projects:remove'),
  revealProject: call('projects:reveal'),
  copyAllProjects: call('projects:copyAll'),
  writeRecording: call('recordings:write'),
  readRecording: call('recordings:read'),
  removeRecording: call('recordings:remove'),
  chooseFolder: call('dialog:folder'),
  openFile: call('dialog:open'),
  saveFile: call('dialog:save'),
  showItem: call('shell:showItem'),
  renderPdf: call('export:pdf'),
  pickVoicebank: call('utau:pick'),
  loadVoicebank: call('utau:load'),
  readVoiceSample: call('utau:read'),
  onClosing: (fn) =>
    ipcRenderer.on('app:closing', async () => {
      try {
        await fn();
      } finally {
        ipcRenderer.send('app:closed');
      }
    }),
});
