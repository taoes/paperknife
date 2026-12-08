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
  onMenuAction: (callback: (action: MenuAction) => void) => () => void
  /** 运行平台，用于区分 Finder / 资源管理器的文案 */
  platform: string
  showItemInFolder: (path: string) => Promise<void>
  copyPath: (path: string) => Promise<void>
  /** 用系统默认浏览器打开外部链接 */
  openExternal: (url: string) => Promise<void>
  /** 读取应用图标 PNG 的 data URL，用于关于窗口展示 */
  getAppIcon: () => Promise<string | null>
  /** 应用版本号 */
  appVersion: string
  /** 把文本写入系统剪贴板 */
  writeClipboardText: (text: string) => Promise<void>
}
