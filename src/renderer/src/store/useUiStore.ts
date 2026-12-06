import { create } from 'zustand'

interface UiState {
  busyCount: number
  busyLabel: string | null
  runBusy: <T>(label: string, task: () => Promise<T>) => Promise<T>
}

/** 全局忙碌状态：支持并发嵌套，最后一个任务结束时自动清除 */
export const useUiStore = create<UiState>((set) => ({
  busyCount: 0,
  busyLabel: null,
  runBusy: async (label, task) => {
    set((state) => ({ busyCount: state.busyCount + 1, busyLabel: label }))
    try {
      return await task()
    } finally {
      set((state) => {
        const next = Math.max(0, state.busyCount - 1)
        return { busyCount: next, busyLabel: next > 0 ? state.busyLabel : null }
      })
    }
  }
}))
