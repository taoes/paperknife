import { app, BrowserWindow, Menu } from 'electron'
import type { MenuAction, RecentFileEntry } from '../shared/ipc'
import { getSession } from './session'

type GetWindow = () => BrowserWindow | null

export function setupApplicationMenu(getWindow: GetWindow) {
  app.setName('Paperknife')

  const send = (action: MenuAction, payload?: string) =>
    getWindow()?.webContents.send('menu:action', action, payload)

  const buildTemplate = (recentFiles: RecentFileEntry[]): Electron.MenuItemConstructorOptions[] => {
    const recentSubmenu: Electron.MenuItemConstructorOptions[] =
      recentFiles.length === 0
        ? [{ label: '（暂无最近文件）', enabled: false }]
        : [
            ...recentFiles.map((entry) => ({
              label: entry.name,
              click: () => send('open-recent', entry.path)
            })),
            { type: 'separator' as const },
            { label: '清空最近文件', click: () => send('clear-recent') }
          ]

    return [
      {
        label: app.name,
        submenu: [
          { label: `关于 ${app.name}`, click: () => send('about') },
          { type: 'separator' },
          { role: 'services', label: '服务' },
          { type: 'separator' },
          { role: 'hide', label: `隐藏 ${app.name}` },
          { role: 'hideOthers', label: '隐藏其他' },
          { role: 'unhide', label: '显示全部' },
          { type: 'separator' },
          { role: 'quit', label: `退出 ${app.name}` }
        ]
      },
      {
        label: '文件',
        submenu: [
          { label: '新建空文档', accelerator: 'CmdOrCtrl+N', click: () => send('new') },
          { label: '打开 PDF…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
          { label: '最近文件', submenu: recentSubmenu },
          { type: 'separator' },
          { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => send('save') },
          { label: '另存为…', accelerator: 'Alt+CmdOrCtrl+S', click: () => send('save-as') },
          { label: '文档属性…', click: () => send('document-properties') },
          { label: '打印…', accelerator: 'CmdOrCtrl+P', click: () => send('print') },
          { type: 'separator' },
          { label: '关闭文档', accelerator: 'CmdOrCtrl+W', click: () => send('close') }
        ]
      },
      {
        label: '编辑',
        submenu: [
          { role: 'undo', label: '撤销' },
          { role: 'redo', label: '重做' },
          { type: 'separator' },
          { role: 'cut', label: '剪切' },
          { role: 'copy', label: '复制' },
          { role: 'paste', label: '粘贴' },
          { role: 'selectAll', label: '全选' },
          { type: 'separator' },
          { label: '查找全文…', accelerator: 'CmdOrCtrl+F', click: () => send('search') },
          { label: '复制当前页文本', click: () => send('copy-page-text') },
          { type: 'separator' },
          { label: '复制当前页', accelerator: 'CmdOrCtrl+D', click: () => send('duplicate-page') },
          { label: '在当前页后插入空白页', click: () => send('insert-page') },
          { label: '删除当前页', click: () => send('delete-page') },
          { type: 'separator' },
          { label: '当前页顺时针旋转 90°', accelerator: 'CmdOrCtrl+Shift+R', click: () => send('rotate-cw') },
          { label: '当前页逆时针旋转 90°', accelerator: 'CmdOrCtrl+Shift+[', click: () => send('rotate-ccw') },
          { label: '全部页顺时针旋转 90°', click: () => send('rotate-all-cw') },
          { type: 'separator' },
          { label: '裁剪页面…', click: () => send('crop-page') },
          { label: '添加页码…', click: () => send('page-numbers') },
          { label: '合并外部 PDF…', click: () => send('merge-pdf') },
          { label: '添加文字水印…', click: () => send('watermark') }
        ]
      },
      {
        label: '分割',
        submenu: [
          { label: '新增分割线', accelerator: 'CmdOrCtrl+Shift+L', click: () => send('split-add-line') },
          { label: '删除一条分割线', accelerator: 'CmdOrCtrl+Shift+Backspace', click: () => send('split-remove-line') },
          { label: '清空分割线', click: () => send('split-clear-lines') },
          { type: 'separator' },
          { label: '切分并替换当前页', click: () => send('split-replace') },
          { label: '导出当前页为新 PDF', click: () => send('split-export') },
          { type: 'separator' },
          { label: '按页码分割整个文档…', accelerator: 'CmdOrCtrl+Shift+P', click: () => send('split-by-pages') },
          { label: '自定义选取页面生成新 PDF…', accelerator: 'CmdOrCtrl+Shift+E', click: () => send('extract-pages') },
          { label: 'N-up 拼版…', click: () => send('n-up') }
        ]
      },
      {
        label: '视图',
        submenu: [
          { label: '阅读视图', click: () => send('read-mode') },
          { label: '切分视图', click: () => send('split-mode') },
          { type: 'separator' },
          { label: '放大', accelerator: 'CmdOrCtrl+Plus', click: () => send('zoom-in') },
          { label: '缩小', accelerator: 'CmdOrCtrl+-', click: () => send('zoom-out') },
          { label: '适合宽度', click: () => send('fit-width') },
          { label: '适合页面', click: () => send('fit-page') },
          { type: 'separator' },
          { label: '第一页', click: () => send('go-first') },
          { label: '上一页', click: () => send('go-prev') },
          { label: '下一页', click: () => send('go-next') },
          { label: '最后一页', click: () => send('go-last') },
          { type: 'separator' },
          { role: 'togglefullscreen', label: '进入全屏' }
        ]
      },
      {
        label: '窗口',
        submenu: [
          { role: 'minimize', label: '最小化' },
          { role: 'zoom', label: '缩放' },
          { type: 'separator' },
          { role: 'front', label: '置于顶层' }
        ]
      },
      {
        label: '帮助',
        submenu: [
          { label: '使用教程', accelerator: 'F1', click: () => send('tutorial') },
          { type: 'separator' },
          { label: `关于 ${app.name}`, click: () => send('about') },
          // DevTools 快捷键依附于菜单项：开发版提供入口，发布版不显示且 devTools:false
          ...(!app.isPackaged
            ? ([
                { type: 'separator' as const },
                { role: 'toggleDevTools' as const, label: '开发者工具' }
              ] as Electron.MenuItemConstructorOptions[])
            : [])
        ]
      }
    ]
  }

  const applyMenu = (recentFiles: RecentFileEntry[]) => {
    Menu.setApplicationMenu(Menu.buildFromTemplate(buildTemplate(recentFiles)))
  }

  // 首次构建空菜单，随后异步加载最近文件填充
  applyMenu([])
  void getSession().then((data) => applyMenu(data.recentFiles))

  // 供 index.ts 在文件变动后刷新
  refreshRecentMenu = (recentFiles: RecentFileEntry[]) => applyMenu(recentFiles)
}

/** 由 setupApplicationMenu 赋值，外部调用以刷新“最近文件”子菜单 */
export let refreshRecentMenu: (recentFiles: RecentFileEntry[]) => void = () => {}
