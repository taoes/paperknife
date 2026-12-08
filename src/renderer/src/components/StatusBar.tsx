import { CircleCheck, Circle } from 'lucide-react'
import { useDocumentStore } from '@/store/useDocumentStore'

export function StatusBar({ pageIndex }: { pageIndex: number }) {
  const { documents, activeId } = useDocumentStore()
  const active = documents.find((d) => d.id === activeId)

  return (
    <div className="flex h-7 shrink-0 items-center gap-3 border-t border-black/[0.08] bg-card/80 px-4 text-[11px] text-muted-foreground backdrop-blur-xl">
      <span>{documents.length} 个文档</span>
      {active && (
        <>
          <span className="h-3 w-px bg-border" />
          <span className="max-w-[260px] truncate">{active.name}</span>
          <span className="tabular-nums">
            第 {Math.min(pageIndex + 1, active.pageCount)} / {active.pageCount} 页
          </span>
          <span className="h-3 w-px bg-border" />
          <span className="flex items-center gap-1">
            {active.dirty ? <Circle className="h-2.5 w-2.5" /> : <CircleCheck className="h-2.5 w-2.5" />}
            {active.dirty ? '有未保存更改' : '已保存'}
          </span>
        </>
      )}
      <span className="ml-auto">Paperknife v{window.paperknife.appVersion}</span>
    </div>
  )
}
