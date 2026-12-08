import { app } from 'electron'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { PdfFilePayload, RecentFileEntry, SessionData } from '../shared/ipc'

/** 最近文件最多保留 10 条 */
const MAX_RECENT_FILES = 10
/** 阅读页码记录最多保留 100 条 */
const MAX_PAGE_POSITIONS = 100

const EMPTY_SESSION: SessionData = { recentFiles: [], pagePositions: {} }

function sessionPath(): string {
  return join(app.getPath('userData'), 'session.json')
}

/** 修正反序列化数据，容忍字段缺失、类型错误、越界页码 */
function sanitize(raw: unknown): SessionData {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_SESSION, pagePositions: {} }
  const data = raw as Partial<SessionData>

  const recentFiles: RecentFileEntry[] = Array.isArray(data.recentFiles)
    ? data.recentFiles
        .filter((e): e is RecentFileEntry => !!e && typeof e.path === 'string' && e.path.length > 0)
        .map((e) => ({
          path: e.path,
          name: typeof e.name === 'string' && e.name ? e.name : basename(e.path),
          lastPage: Number.isFinite(e.lastPage) ? Math.max(0, Math.floor(e.lastPage)) : 0
        }))
        .slice(0, MAX_RECENT_FILES)
    : []

  const pagePositions: Record<string, number> = {}
  if (data.pagePositions && typeof data.pagePositions === 'object' && !Array.isArray(data.pagePositions)) {
    for (const [path, page] of Object.entries(data.pagePositions)) {
      if (typeof path === 'string' && path && typeof page === 'number' && Number.isFinite(page)) {
        pagePositions[path] = Math.max(0, Math.floor(page))
      }
    }
  }

  return { recentFiles, pagePositions }
}

/** 会话缓存：启动加载一次，之后读写都命中内存，写盘串行化避免并发覆盖 */
let cache: SessionData | null = null
let writeQueue: Promise<void> = Promise.resolve()

async function load(): Promise<SessionData> {
  if (cache) return cache
  try {
    const text = await readFile(sessionPath(), 'utf-8')
    cache = sanitize(JSON.parse(text))
  } catch {
    // 文件不存在或 JSON 损坏：用空会话，不阻断启动
    cache = { ...EMPTY_SESSION, pagePositions: {} }
  }
  return cache
}

function persist(): Promise<void> {
  const snapshot = JSON.stringify(cache ?? EMPTY_SESSION)
  writeQueue = writeQueue.then(async () => {
    try {
      const path = sessionPath()
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, snapshot, 'utf-8')
    } catch {
      // 写盘失败不影响内存态，下次写入会重试
    }
  })
  return writeQueue
}

export async function getSession(): Promise<SessionData> {
  const data = await load()
  // 返回副本，避免渲染层通过 IPC 拿到引用后被意外修改
  return {
    recentFiles: data.recentFiles.map((e) => ({ ...e })),
    pagePositions: { ...data.pagePositions }
  }
}

/**
 * 记录最近文件：按路径去重并置顶，超过 10 条截断。
 * 若该路径已有阅读页码则保留，否则初始化为 0。
 */
export async function addRecentFile(entry: RecentFileEntry): Promise<SessionData> {
  const data = await load()
  const path = entry.path
  const name = entry.name || basename(path)
  const lastPage = Math.max(0, Math.floor(entry.lastPage ?? 0))

  const rest = data.recentFiles.filter((e) => e.path !== path)
  data.recentFiles = [{ path, name, lastPage }, ...rest].slice(0, MAX_RECENT_FILES)

  if (!(path in data.pagePositions)) data.pagePositions[path] = lastPage
  await persist()
  return getSession()
}

/** 清空最近文件，但保留阅读页码（用户可能还想恢复阅读位置） */
export async function clearRecentFiles(): Promise<SessionData> {
  const data = await load()
  data.recentFiles = []
  await persist()
  return getSession()
}

/**
 * 记录阅读页码，按 recentFiles 上限同步维护 pagePositions 容量（最多 100 条）。
 * 淘汰策略：超出时移除最久未使用路径的页码记录。
 */
export async function setPagePosition(path: string, page: number): Promise<void> {
  if (!path) return
  const data = await load()
  const safePage = Math.max(0, Math.floor(Number.isFinite(page) ? page : 0))
  data.pagePositions[path] = safePage

  if (Object.keys(data.pagePositions).length > MAX_PAGE_POSITIONS) {
    const recentPaths = new Set(data.recentFiles.map((e) => e.path))
    const count = () => Object.keys(data.pagePositions).length

    // 优先淘汰不在最近文件列表里的旧记录（保留本次写入的 path）
    for (const key of Object.keys(data.pagePositions)) {
      if (count() <= MAX_PAGE_POSITIONS) break
      if (key !== path && !recentPaths.has(key)) delete data.pagePositions[key]
    }
    // 仍超限则按插入顺序淘汰最旧（保留本次写入的 path）
    for (const key of Object.keys(data.pagePositions)) {
      if (count() <= MAX_PAGE_POSITIONS) break
      if (key !== path) delete data.pagePositions[key]
    }
    // recentFiles 里被淘汰的记录同步归零 lastPage
    data.recentFiles = data.recentFiles.map((e) =>
      e.path in data.pagePositions ? e : { ...e, lastPage: 0 }
    )
  }

  // 同步更新对应最近文件条目的 lastPage，菜单恢复用得上
  const hit = data.recentFiles.find((e) => e.path === path)
  if (hit) hit.lastPage = safePage

  await persist()
}

/** 读取最近文件路径的 PDF 字节；不存在或损坏返回 null */
export async function readPdfFile(path: string): Promise<PdfFilePayload | null> {
  try {
    const buffer = await readFile(path)
    return { name: basename(path), path, data: new Uint8Array(buffer) }
  } catch {
    return null
  }
}
