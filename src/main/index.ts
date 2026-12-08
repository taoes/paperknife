import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { setupApplicationMenu, refreshRecentMenu } from './menu'
import {
  getSession,
  addRecentFile,
  clearRecentFiles,
  setPagePosition,
  readPdfFile
} from './session'
import type { RecentFileEntry } from '../shared/ipc'

const isDev = !app.isPackaged
let mainWindow: BrowserWindow | null = null
const getWindow = () => mainWindow

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 680,
    title: 'Paperknife',
    backgroundColor: '#f2f2f7',
    // macOS 隐藏原生标题栏（深色模式下会变成黑条），改用工具栏承载红绿灯，
    // 与浅色 macOS 风格保持一致；Windows/Linux 保留原生标题栏。
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 17, y: 16 } }
      : {}),
    show: false,
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      // 开发版允许打开调试控制台，发布版彻底禁用（含 Cmd/Ctrl+Shift+I 快捷键）
      devTools: isDev
    }
  })

  mainWindow = win
  win.on('ready-to-show', () => win.show())
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })

  if (isDev) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'] ?? 'http://localhost:5173')
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(join(__dirname, '../../resources/icon.png'))
  }
  setupApplicationMenu(() => mainWindow)
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/** 读取指定路径的 PDF（最近文件用） */
ipcMain.handle('file:readPdf', async (_event, path: string) => readPdfFile(path))

/** 会话：最近文件与阅读页码 */
ipcMain.handle('session:get', async () => getSession())

ipcMain.handle('session:addRecent', async (_event, entry: RecentFileEntry) => {
  const data = await addRecentFile(entry)
  refreshRecentMenu(data.recentFiles)
  return data
})

ipcMain.handle('session:clearRecent', async () => {
  const data = await clearRecentFiles()
  refreshRecentMenu(data.recentFiles)
  return data
})

ipcMain.handle('session:setPage', async (_event, path: string, page: number) => {
  await setPagePosition(path, page)
})

ipcMain.handle('dialog:openPdfs', async () => {
  const result = await dialog.showOpenDialog({
    title: '打开 PDF',
    filters: [{ name: 'PDF 文件', extensions: ['pdf'] }],
    properties: ['openFile', 'multiSelections']
  })
  if (result.canceled) return []

  const files: Array<{ name: string; path: string; data: Uint8Array }> = []
  for (const filePath of result.filePaths) {
    try {
      const buffer = await readFile(filePath)
      files.push({ name: basename(filePath), path: filePath, data: new Uint8Array(buffer) })
    } catch {
      // 单个文件读取失败时跳过，不阻断其他文件
    }
  }
  return files
})

ipcMain.handle('dialog:savePdf', async (_event, suggestedName: string) => {
  const result = await dialog.showSaveDialog({
    title: '保存 PDF',
    defaultPath: suggestedName,
    filters: [{ name: 'PDF 文件', extensions: ['pdf'] }]
  })
  return result.canceled ? null : result.filePath
})

ipcMain.handle('dialog:selectDirectory', async () => {
  const result = await dialog.showOpenDialog({
    title: '选择输出文件夹',
    properties: ['openDirectory', 'createDirectory']
  })
  return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
})

ipcMain.handle('file:write', async (_event, filePath: string, data: Uint8Array) => {
  await writeFile(filePath, data)
  return true
})

/** 批量写出拆分结果，返回实际写入的完整路径 */
ipcMain.handle('file:writeMany', async (_event, directory: string, files: Array<{ name: string; data: Uint8Array }>) => {
  const written: string[] = []
  for (const file of files) {
    const safeName = basename(file.name)
    const fullPath = join(directory, safeName)
    await writeFile(fullPath, file.data)
    written.push(fullPath)
  }
  return written
})

/**
 * 方案 A：把 PDF 字节写成临时文件，交给隐藏窗口里的内置 PDF Viewer 加载，
 * 再调用系统打印对话框。打印完成后销毁窗口并清理临时文件。
 * 返回 false 表示用户在系统对话框中取消。
 */
ipcMain.handle('print:pdf', async (_event, data: Uint8Array) => {
  const tempPath = join(app.getPath('temp'), `paperknife-print-${randomUUID()}.pdf`)
  await writeFile(tempPath, data)

  let printWindow: BrowserWindow | null = null

  try {
    printWindow = new BrowserWindow({
      show: false,
      title: 'Paperknife 打印',
      webPreferences: {
        plugins: true,
        nodeIntegration: false,
        contextIsolation: true
      }
    })

    await printWindow.loadFile(tempPath)

    // PDF Viewer 插件在 did-finish-load 之后仍需短暂时间完成首屏
    await new Promise((resolve) => setTimeout(resolve, 300))

    const printed = await new Promise<boolean>((resolve, reject) => {
      printWindow!.webContents.print({ printBackground: true }, (success, failureReason) => {
        if (success) resolve(true)
        // 用户取消打印时 failureReason 为空，不算错误
        else if (failureReason) reject(new Error(failureReason))
        else resolve(false)
      })
    })
    return printed
  } finally {
    printWindow?.destroy()
    await unlink(tempPath).catch(() => {})
  }
})

/** 在系统文件管理器中定位文件（macOS Finder / Windows 资源管理器） */
ipcMain.handle('shell:showItemInFolder', async (_event, filePath: string) => {
  shell.showItemInFolder(filePath)
})

/** 复制文件完整路径到系统剪贴板 */
ipcMain.handle('shell:copyPath', async (_event, filePath: string) => {
  clipboard.writeText(filePath)
})

/** 用系统默认浏览器打开外部链接，只允许 http/https */
ipcMain.handle('shell:openExternal', async (_event, url: string) => {
  if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
})

/** 用系统默认程序打开本地 PDF；shell.openPath 返回空串表示成功 */
ipcMain.handle('shell:openPath', async (_event, path: string) => {
  if (!path) return false
  const error = await shell.openPath(path)
  return error === ''
})

/** 关于窗口展示的应用图标（PNG → data URL） */
ipcMain.handle('app:getIcon', async () => {
  try {
    const iconPath = join(__dirname, '../../resources/icon.png')
    const data = await readFile(iconPath)
    return `data:image/png;base64,${data.toString('base64')}`
  } catch {
    return null
  }
})

/** 同步读取应用版本号，供 preload 暴露给渲染层 */
ipcMain.on('app:getVersion', (event) => {
  event.returnValue = app.getVersion()
})

/** 把文本写入系统剪贴板 */
ipcMain.handle('clipboard:writeText', async (_event, text: string) => {
  clipboard.writeText(text)
})
