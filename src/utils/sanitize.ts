const DANGEROUS_BLOCK_RE = /<(script|iframe|object|embed|style|link|meta)\b[^>]*>[\s\S]*?<\/\1>/gi
const DANGEROUS_TAG_RE = /<\/?(script|iframe|object|embed|style|link|meta)\b[^>]*>/gi
const INLINE_EVENT_RE = /\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi
const DANGEROUS_URL_RE = /\s(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*')/gi

/**
 * Sanitizes rendered Markdown HTML before passing to v-html.
 * Strips active tags, inline event handlers, and javascript:/data: URIs.
 */
export function sanitizeHtml(raw: string): string {
  if (!raw) return ''
  return raw
    .replace(DANGEROUS_BLOCK_RE, '')
    .replace(DANGEROUS_TAG_RE, '')
    .replace(INLINE_EVENT_RE, '')
    .replace(DANGEROUS_URL_RE, '')
}
