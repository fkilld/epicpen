const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ink', {
  send: (channel, data) => ipcRenderer.send('ink', channel, data),
  ask: (channel, data) => ipcRenderer.invoke('ink', channel, data),
  on: (handler) => ipcRenderer.on('ink', (_e, channel, data) => handler(channel, data))
});
