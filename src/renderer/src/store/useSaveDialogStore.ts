import { create } from 'zustand'

export interface SaveResult {
  /** 对话框标题，如“已保存”“已导出 3 个 PDF” */
  title: string
  /** 保存成功的文件或文件夹完整路径；可多个（按页码拆分场景） */
  paths: string[]
  /** file = 可直接用系统程序打开；folder = 只能打开所在文件夹 */
  kind: 'file' | 'folder'
}

interface SaveDialogState {
  result: SaveResult | null
  show: (result: SaveResult) => void
  hide: () => void
}

/** 保存/导出成功后的操作对话框：供 store 与各组件统一触发 */
export const useSaveDialogStore = create<SaveDialogState>((set) => ({
  result: null,
  show: (result) => set({ result }),
  hide: () => set({ result: null })
}))
