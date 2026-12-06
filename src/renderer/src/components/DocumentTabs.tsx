import { X, FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDocumentStore } from '@/store/useDocumentStore'

export function DocumentTabs() {
  const { documents, activeId, setActive, requestClose } = useDocumentStore()

  if (documents.length === 0) {
    return (
      <div className="flex h-9 shrink-0 items-center border-b border-black/[0.08] bg-background/60 px-4 text-xs text-muted-foreground">
        未打开文档
      </div>
    )
  }

  return (
    <div className="flex h-9 shrink-0 items-end gap-0.5 overflow-x-auto border-b border-black/[0.08] bg-background/60 px-2 pt-1">
      {documents.map((doc) => {
        const active = doc.id === activeId
        return (
          <div
            key={doc.id}
            role="tab"
            aria-selected={active}
            onClick={() => setActive(doc.id)}
            className={cn(
              'group flex h-8 max-w-[220px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-md px-2.5 text-[12px] transition-colors',
              active
                ? 'bg-card text-foreground shadow-[0_-1px_2px_rgba(0,0,0,0.04)]'
                : 'text-muted-foreground hover:bg-card/50'
            )}
          >
            <FileText className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span className="truncate">{doc.name}</span>
            {doc.dirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />}
            <button
              type="button"
              aria-label="关闭文档"
              onClick={(e) => {
                e.stopPropagation()
                requestClose(doc.id)
              }}
              className="ml-0.5 rounded p-0.5 opacity-0 transition-opacity hover:bg-black/[0.08] group-hover:opacity-60"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
