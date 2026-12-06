import { LoaderCircle } from 'lucide-react'
import { useUiStore } from '@/store/useUiStore'

/** 全局主色 loading 遮罩：覆盖整个应用并拦截所有指针事件 */
export function BusyOverlay() {
  const busyCount = useUiStore((state) => state.busyCount)
  const busyLabel = useUiStore((state) => state.busyLabel)
  if (busyCount <= 0) return null

  return (
    <div
      role="status"
      aria-live="polite"
      data-busy-overlay
      className="absolute inset-0 z-[100] flex items-center justify-center bg-foreground/[0.08] backdrop-blur-[1px]"
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-black/[0.06] bg-card/90 px-7 py-6 shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
        <div className="relative flex h-10 w-10 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-primary/10" />
          <LoaderCircle className="h-6 w-6 animate-spin text-primary" />
        </div>
        <span className="text-[13px] font-medium text-foreground">{busyLabel ?? '正在处理…'}</span>
      </div>
    </div>
  )
}
