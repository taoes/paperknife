import { useEffect, useState } from 'react'
import { FileCog } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { DocumentMeta } from '@/core/documentTools'

const EMPTY_META: DocumentMeta = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
  creationDate: null,
  modificationDate: null
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function DocumentPropertiesDialog({
  open,
  onOpenChange,
  meta,
  onLoad,
  onConfirm
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  meta: DocumentMeta | null
  onLoad: () => void
  onConfirm: (meta: Pick<DocumentMeta, 'title' | 'author' | 'subject' | 'keywords'>) => void
}) {
  const [form, setForm] = useState(EMPTY_META)

  useEffect(() => {
    if (open) onLoad()
  }, [open, onLoad])

  useEffect(() => {
    if (meta) {
      setForm({
        ...meta,
        keywords: meta.keywords
      })
    }
  }, [meta])

  const handleConfirm = () => {
    onConfirm({
      title: form.title,
      author: form.author,
      subject: form.subject,
      keywords: form.keywords
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-document-properties-dialog className="w-[min(92vw,470px)]">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <FileCog className="h-4 w-4 text-primary" />
          </span>
          <DialogTitle className="text-[15px] font-semibold">文档属性</DialogTitle>
        </div>
        <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
          查看并修改 PDF 的标题、作者等信息。修改会写入文档，需要保存后生效到文件。
        </DialogDescription>

        <div className="mt-5 space-y-2">
          {(
            [
              { key: 'title', label: '标题' },
              { key: 'author', label: '作者' },
              { key: 'subject', label: '主题' },
              { key: 'keywords', label: '关键词（逗号分隔）' }
            ] as const
          ).map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-3 rounded-lg bg-black/[0.03] px-3 py-2">
              <label htmlFor={`meta-${key}`} className="shrink-0 text-[11.5px] font-medium">
                {label}
              </label>
              <Input
                id={`meta-${key}`}
                value={form[key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                className="h-7 flex-1 text-right text-[11.5px]"
              />
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-black/[0.08] bg-black/[0.02] px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <div className="flex justify-between"><span>创建时间</span><span className="tabular-nums">{formatDate(meta?.creationDate ?? null)}</span></div>
          <div className="flex justify-between"><span>修改时间</span><span className="tabular-nums">{formatDate(meta?.modificationDate ?? null)}</span></div>
          <div className="flex justify-between"><span>创建工具</span><span className="truncate pl-3">{meta?.creator || '—'}</span></div>
          <div className="flex justify-between"><span>生成工具</span><span className="truncate pl-3">{meta?.producer || '—'}</span></div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost" size="sm">取消</Button>
          </DialogClose>
          <Button size="sm" onClick={handleConfirm} disabled={!meta} data-confirm-meta>
            保存修改
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
