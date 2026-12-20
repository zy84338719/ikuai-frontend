import { sanitizeHtml } from './sanitize'

type MarkedFn = (src: string) => string

let cachedParse: MarkedFn | null = null
let loadingPromise: Promise<MarkedFn> | null = null

export async function ensureMarkdown(): Promise<MarkedFn> {
  if (cachedParse) return cachedParse
  if (!loadingPromise) {
    loadingPromise = import('marked').then((mod) => {
      const fn: MarkedFn = (src: string) => sanitizeHtml(mod.marked.parse(src || '', { async: false }) as string)
      cachedParse = fn
      return fn
    })
  }
  return loadingPromise
}

export function renderMarkdownSync(s: string): string {
  if (!s) return ''
  if (cachedParse) return cachedParse(s)
  // Trigger background chunk load so the next reactive render upgrades to rich Markdown.
  void ensureMarkdown()
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)).replace(/\n/g, '<br>')
}
