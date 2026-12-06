import { app, BrowserWindow, dialog, Menu } from 'electron'
import { join } from 'node:path'

/** 菜单动作：主进程 → 渲染层，渲染层映射到 store / viewer 方法 */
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

function showAbout() {
  dialog.showMessageBox({
    type: 'info',
    title: '关于 Paperknife',
    message: 'Paperknife',
    detail: '轻量级 PDF 阅读与水平切分工具\n版本 0.1.0',
    icon: join(__dirname, '../../resources/icon.png'),
    buttons: ['确定']
  })
}

export function setupApplicationMenu(getWindow: () => BrowserWindow | null) {
  app.setName('Paperknife')

  const send = (action: MenuAction) => getWindow()?.webContents.send('menu:action', action)

  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { label: `关于 ${app.name}`, click: showAbout },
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
        { type: 'separator' },
        { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => send('save') },
        { label: '另存为…', accelerator: 'Shift+CmdOrCtrl+S', click: () => send('save-as') },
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
        { label: '复制当前页', accelerator: 'CmdOrCtrl+D', click: () => send('duplicate-page') },
        { label: '在当前页后插入空白页', click: () => send('insert-page') },
        { label: '删除当前页', click: () => send('delete-page') }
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
        { label: '按页码分割整个文档…', accelerator: 'CmdOrCtrl+Shift+P', click: () => send('split-by-pages') }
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
      submenu: [{ label: `关于 ${app.name}`, click: showAbout }]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
