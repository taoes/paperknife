export type MenuAction =
  | 'new'
  | 'open'
  | 'save'
  | 'save-as'
  | 'print'
  | 'close'
  | 'duplicate-page'
  | 'insert-page'
  | 'delete-page'
  | 'read-mode'
  | 'split-mode'
  | 'zoom-in'
  | 'zoom-out'
  | 'fit-width'
  | 'fit-page'
  | 'go-first'
  | 'go-prev'
  | 'go-next'
  | 'go-last'
  | 'split-add-line'
  | 'split-remove-line'
  | 'split-clear-lines'
  | 'split-replace'
  | 'split-export'
  | 'split-by-pages'
  | 'extract-pages'
  | 'rotate-cw'
  | 'rotate-ccw'
  | 'rotate-all-cw'
  | 'crop-page'
  | 'merge-pdf'
  | 'watermark'
  | 'page-numbers'
  | 'document-properties'
  | 'search'
  | 'copy-page-text'
  | 'n-up'
  | 'about'
  | 'tutorial'
  | 'open-recent'
  | 'clear-recent'

/** 最近文件条目（文件菜单动态生成用） */
export interface RecentFileEntry {
  path: string
  name: string
  /** 上次阅读页码（0-based），打开时恢复到该页 */
  lastPage: number
}

/** 持久化在 userData/session.json 的会话数据 */
export interface SessionData {
  /** 最近打开的文件，最多 10 条，按最近使用排序 */
  recentFiles: RecentFileEntry[]
  /** 按文件路径记录的阅读页码，最多 100 条 */
  pagePositions: Record<string, number>
}

export interface PdfFilePayload {
  name: string
  path: string
  data: Uint8Array
}

export interface PaperknifeAPI {
  openPdfs: () => Promise<PdfFilePayload[]>
  savePdfPath: (suggestedName: string) => Promise<string | null>
  selectDirectory: () => Promise<string | null>
  writeFile: (path: string, data: Uint8Array) => Promise<boolean>
  writeFiles: (directory: string, files: Array<{ name: string; data: Uint8Array }>) => Promise<string[]>
  printPdf: (data: Uint8Array) => Promise<boolean>
  /** 读取指定路径的 PDF 字节（最近文件/会话恢复用），文件不存在或读取失败返回 null */
  readPdfFile: (path: string) => Promise<PdfFilePayload | null>
  /** 读取会话数据（最近文件 + 阅读页码） */
  getSession: () => Promise<SessionData>
  /** 记录一个最近文件（内部去重并按上限截断） */
  addRecentFile: (entry: RecentFileEntry) => Promise<SessionData>
  /** 清空最近文件列表（保留阅读页码） */
  clearRecentFiles: () => Promise<SessionData>
  /** 记录某个文件的阅读页码 */
  setPagePosition: (path: string, page: number) => Promise<void>
  onMenuAction: (callback: (action: MenuAction, payload?: string) => void) => () => void
  /** 运行平台，用于区分 Finder / 资源管理器的文案 */
  platform: string
  showItemInFolder: (path: string) => Promise<void>
  copyPath: (path: string) => Promise<void>
  /** 用系统默认浏览器打开外部链接 */
  openExternal: (url: string) => Promise<void>
  /** 用系统默认程序打开本地文件（PDF），返回是否成功 */
  openPath: (path: string) => Promise<boolean>
  /** 读取应用图标 PNG 的 data URL，用于关于窗口展示 */
  getAppIcon: () => Promise<string | null>
  /** 应用版本号 */
  appVersion: string
  /** 把文本写入系统剪贴板 */
  writeClipboardText: (text: string) => Promise<void>
}
