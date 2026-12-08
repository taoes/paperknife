import {
  BookOpen,
  Scissors,
  Files,
  Keyboard,
  Save,
  FolderOpen,
  MousePointer2,
  Copy,
  Trash2,
  ClipboardCopy,
  ClipboardPaste,
  ZoomIn,
  MoveVertical,
  ExternalLink,
  Github
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

const REPO_URL = 'https://github.com/taoes/paperknife'

interface Step {
  icon: React.ElementType
  title: string
  lines: string[]
}

const sections: { icon: React.ElementType; title: string; steps: Step[] }[] = [
  {
    icon: BookOpen,
    title: '阅读 PDF',
    steps: [
      {
        icon: FolderOpen,
        title: '打开文档',
        lines: ['点击工具栏「打开」或按 Ctrl/Cmd+O，可一次选中多个 PDF。', '也可「新建空文档」从空白页开始。']
      },
      {
        icon: MousePointer2,
        title: '翻阅与缩放',
        lines: ['连续纵向滚动阅读，Ctrl/⌘ + 滚轮或触控板双指捏合缩放。', '右下角控件可放大、缩小、适合宽度、适合页面。', '底部输入框或侧栏页码列表可跳转到指定页。']
      }
    ]
  },
  {
    icon: Files,
    title: '页面编辑',
    steps: [
      {
        icon: Copy,
        title: '增删与复制页',
        lines: ['侧栏缩略图 / 页码列表下方可新增、插入、复制、删除页面。', '右键页面项有完整菜单；按住右键上下拖动可调整页序。']
      },
      {
        icon: ClipboardCopy,
        title: '跨文档复制',
        lines: ['右键「复制到剪切板」再在目标文档「贴到此页之后」。', '至少保留一页；剪贴板保存快照，源文档后续改动不影响已复制的页。']
      }
    ]
  },
  {
    icon: Scissors,
    title: '切分页面',
    steps: [
      {
        icon: MoveVertical,
        title: '水平切分',
        lines: ['切到「切分」模式，在单页上点击添加水平分割线、拖动微调、双击删除。', '「切分并替换当前页」或「导出当前页为新 PDF」。']
      },
      {
        icon: Files,
        title: '按页码批量拆分',
        lines: ['「分割 → 按页码分割整个文档」，设每 N 页一组，批量导出到所选文件夹。', '例如 11 页按每 2 页拆成 6 份。']
      }
    ]
  },
  {
    icon: Keyboard,
    title: '快捷键',
    steps: [
      {
        icon: Save,
        title: '文件',
        lines: ['Ctrl/Cmd+N 新建 · Ctrl/Cmd+O 打开 · Ctrl/Cmd+S 保存', 'Ctrl/Cmd+Alt+S 另存为 · Ctrl/Cmd+P 打印 · Ctrl/Cmd+W 关闭']
      },
      {
        icon: Trash2,
        title: '页面功能区',
        lines: ['点击缩略图或页码项使其获得焦点后：', 'Ctrl/Cmd+C 复制页 · Ctrl/Cmd+V 粘贴 · Delete 删除', '↑/↓ 上下选页 · Ctrl/Cmd+D 复制当前页']
      },
      {
        icon: ZoomIn,
        title: '视图与切分',
        lines: ['Ctrl/Cmd + / - 缩放 · F1 打开本教程', 'Ctrl/Cmd+Shift+L 加分割线 · Ctrl/Cmd+Shift+P 按页码分割']
      }
    ]
  }
]

/** 应用内使用教程窗口：按主题分组列出核心操作与快捷键 */
export function TutorialDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-tutorial-dialog className="flex max-h-[86vh] w-[min(92vw,640px)] flex-col p-0">
        <div className="border-b border-black/[0.08] px-6 pb-4 pt-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <BookOpen className="h-4 w-4 text-primary" />
            </span>
            <DialogTitle className="text-[16px] font-semibold">使用教程</DialogTitle>
          </div>
          <DialogDescription className="text-[12px] leading-relaxed text-muted-foreground">
            快速了解 Paperknife 的阅读、页面编辑与切分功能。按 F1 可随时打开。
          </DialogDescription>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {sections.map((section, sectionIndex) => {
            const SectionIcon = section.icon
            return (
              <section key={section.title}>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-black/[0.05]">
                    <SectionIcon className="h-3.5 w-3.5 text-foreground/70" />
                  </span>
                  <h3 className="text-[13px] font-semibold">
                    {sectionIndex + 1}. {section.title}
                  </h3>
                </div>
                <div className="ml-3 space-y-3 border-l border-black/[0.08] pl-4">
                  {section.steps.map((step) => {
                    const StepIcon = step.icon
                    return (
                      <div key={step.title}>
                        <div className="flex items-center gap-1.5 text-[12px] font-medium">
                          <StepIcon className="h-3.5 w-3.5 text-muted-foreground" />
                          {step.title}
                        </div>
                        <ul className="mt-1 space-y-1">
                          {step.lines.map((line, i) => (
                            <li
                              key={i}
                              className="text-[11.5px] leading-relaxed text-muted-foreground before:mr-1.5 before:content-['·']"
                            >
                              {line}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>

        <div className="flex items-center justify-between border-t border-black/[0.08] px-6 py-3">
          <Button
            variant="link"
            size="sm"
            className="h-auto gap-1.5 p-0 text-[11.5px]"
            onClick={() => window.paperknife.openExternal(REPO_URL)}
          >
            <Github className="h-3.5 w-3.5" />
            GitHub
            <ExternalLink className="h-3 w-3" />
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            知道了
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
