import { useEffect, useRef } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Search, X, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useSearchStore } from '@/store/useSearchStore'
import { cn } from '@/lib/utils'

/** 全文搜索浮动面板：无遮罩，点击命中项跳转后仍保持打开 */
export function SearchPanel({ onJump }: { onJump: (pageIndex: number) => void }) {
  const {
    open,
    setOpen,
    query,
    setQuery,
    caseSensitive,
    setCaseSensitive,
    hits,
    loading
  } = useSearchStore()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      // 面板打开后聚焦输入框
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setOpen])

  if (!open) return null

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen} modal={false}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          data-search-panel
          aria-label="全文搜索"
          className={cn(
            'fixed right-5 top-14 z-40 flex max-h-[70vh] w-[min(92vw,380px)] flex-col',
            'rounded-xl border border-black/10 bg-card shadow-2xl outline-none',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0'
          )}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="flex items-center gap-2 border-b border-black/[0.08] px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <DialogPrimitive.Title className="sr-only">全文搜索</DialogPrimitive.Title>
            <Input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入关键词搜索全文…"
              className="h-8 border-0 bg-transparent px-0 text-[12.5px] shadow-none focus-visible:ring-0"
            />
            <button
              type="button"
              title="区分大小写"
              onClick={() => setCaseSensitive(!caseSensitive)}
              className={cn(
                'rounded px-1.5 py-1 text-[10px] font-semibold transition-colors',
                caseSensitive
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:bg-black/[0.05]'
              )}
            >
              Aa
            </button>
            <button
              type="button"
              aria-label="关闭搜索"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-black/[0.06] hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-muted-foreground">
            <span>{loading ? '正在提取文本…' : query ? `${hits.length} 处命中` : '输入关键词开始搜索'}</span>
            {loading && <Loader2 className="h-3 w-3 animate-spin" />}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {hits.length === 0 && !loading && query && (
              <p className="px-2 py-8 text-center text-[11.5px] text-muted-foreground">没有找到匹配内容</p>
            )}
            {hits.map((hit, index) => (
              <button
                key={`${hit.pageIndex}-${hit.matchStart}-${index}`}
                type="button"
                onClick={() => onJump(hit.pageIndex)}
                className="mb-1 flex w-full gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-black/[0.05]"
              >
                <span className="mt-0.5 shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-primary">
                  {hit.pageIndex + 1}
                </span>
                <span className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-foreground/80">
                  {hit.excerpt.slice(0, hit.matchStart)}
                  <mark className="rounded bg-yellow-200/70 px-0.5 text-foreground">
                    {hit.excerpt.slice(hit.matchStart, hit.matchStart + query.length)}
                  </mark>
                  {hit.excerpt.slice(hit.matchStart + query.length)}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-black/[0.08] px-3 py-2 text-[10.5px] text-muted-foreground">
            <span>点击结果跳转到对应页</span>
            <span className="flex items-center gap-1">
              <ChevronLeft className="h-3 w-3" />
              <ChevronRight className="h-3 w-3" />
              页码
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
