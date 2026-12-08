import { contextBridge, ipcRenderer } from 'electron'
import type { MenuAction, PaperknifeAPI } from '../shared/ipc'

const api: PaperknifeAPI = {
  openPdfs: () => ipcRenderer.invoke('dialog:openPdfs'),
  savePdfPath: (suggestedName) => ipcRenderer.invoke('dialog:savePdf', suggestedName),
  selectDirectory: () => ipcRenderer.invoke('dialog:selectDirectory'),
  writeFile: (path, data) => ipcRenderer.invoke('file:write', path, data),
  writeFiles: (directory, files) => ipcRenderer.invoke('file:writeMany', directory, files),
  printPdf: (data) => ipcRenderer.invoke('print:pdf', data),
  readPdfFile: (path) => ipcRenderer.invoke('file:readPdf', path),
  getSession: () => ipcRenderer.invoke('session:get'),
  addRecentFile: (entry) => ipcRenderer.invoke('session:addRecent', entry),
  clearRecentFiles: () => ipcRenderer.invoke('session:clearRecent'),
  setPagePosition: (path, page) => ipcRenderer.invoke('session:setPage', path, page),
  onMenuAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: MenuAction, payload?: string) =>
      callback(action, payload)
    ipcRenderer.on('menu:action', listener)
    return () => ipcRenderer.removeListener('menu:action', listener)
  },
  platform: process.platform,
  showItemInFolder: (path) => ipcRenderer.invoke('shell:showItemInFolder', path),
  copyPath: (path) => ipcRenderer.invoke('shell:copyPath', path),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  openPath: (path) => ipcRenderer.invoke('shell:openPath', path),
  getAppIcon: () => ipcRenderer.invoke('app:getIcon'),
  appVersion: ipcRenderer.sendSync('app:getVersion') as string,
  writeClipboardText: (text) => ipcRenderer.invoke('clipboard:writeText', text)
}

contextBridge.exposeInMainWorld('paperknife', api)
