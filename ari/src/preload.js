const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ari', {
  onTick: (cb) => ipcRenderer.on('tick', (_e, data) => cb(data)),
  onSay: (cb) => ipcRenderer.on('say', (_e, kind) => cb(kind)),
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', ignore),
  showMenu: () => ipcRenderer.send('show-menu'),
  busy: (ms) => ipcRenderer.send('busy', ms),
});
