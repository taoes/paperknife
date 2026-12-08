import { create } from 'zustand'
import { searchInTexts, type PageText, type SearchHit } from '../core/textExtract'

interface SearchState {
  open: boolean
  query: string
  caseSensitive: boolean
  /** 当前已提取的文本，按文档切换/字节变化重建 */
  pages: PageText[]
  loading: boolean
  hits: SearchHit[]
  setOpen: (open: boolean) => void
  setQuery: (query: string) => void
  setCaseSensitive: (value: boolean) => void
  setPages: (pages: PageText[]) => void
  setLoading: (loading: boolean) => void
  refreshHits: () => void
  reset: () => void
}

export const useSearchStore = create<SearchState>((set, get) => ({
  open: false,
  query: '',
  caseSensitive: false,
  pages: [],
  loading: false,
  hits: [],
  setOpen: (open) => set({ open }),
  setQuery: (query) => {
    set({ query })
    get().refreshHits()
  },
  setCaseSensitive: (caseSensitive) => {
    set({ caseSensitive })
    get().refreshHits()
  },
  setPages: (pages) => {
    set({ pages })
    get().refreshHits()
  },
  setLoading: (loading) => set({ loading }),
  refreshHits: () => {
    const { pages, query, caseSensitive } = get()
    set({ hits: searchInTexts(pages, query, caseSensitive) })
  },
  reset: () => set({ query: '', pages: [], hits: [], loading: false, caseSensitive: false })
}))
