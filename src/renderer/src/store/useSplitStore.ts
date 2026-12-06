import { create } from 'zustand'

interface SplitState {
  /** 当前切分页的水平分割线比例（相对页高 0..1） */
  ratios: number[]
  setRatios: (ratios: number[]) => void
  /** 在最大空白区间中部新增一条线 */
  addLine: () => void
  /** 删除最后添加的一条线 */
  removeLine: () => void
  clearLines: () => void
}

/** 在最大间隙处插入新线，避免线与线/页边过近 */
function nextRatio(ratios: number[]): number {
  const sorted = [...ratios].sort((a, b) => a - b)
  const bounds = [0, ...sorted, 1]
  let bestGap = 0
  let bestMid = 0.5
  for (let i = 0; i < bounds.length - 1; i++) {
    const gap = bounds[i + 1] - bounds[i]
    if (gap > bestGap) {
      bestGap = gap
      bestMid = (bounds[i] + bounds[i + 1]) / 2
    }
  }
  return bestMid
}

export const useSplitStore = create<SplitState>((set) => ({
  ratios: [],
  setRatios: (ratios) => set({ ratios }),
  addLine: () => set((state) => ({ ratios: [...state.ratios, nextRatio(state.ratios)] })),
  removeLine: () => set((state) => ({ ratios: state.ratios.slice(0, -1) })),
  clearLines: () => set({ ratios: [] })
}))
