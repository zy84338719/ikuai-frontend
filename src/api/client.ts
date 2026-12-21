import { message } from 'ant-design-vue'

export interface ApiEnvelope<T = any> {
  code: number
  message: string
  data: T
}

const API_KEY_STORAGE = 'ikuai_api_key'

export function getStoredApiKey(): string {
  return localStorage.getItem(API_KEY_STORAGE) || ''
}

export function setStoredApiKey(key: string) {
  if (key) localStorage.setItem(API_KEY_STORAGE, key)
  else localStorage.removeItem(API_KEY_STORAGE)
}

let currentRouterId = ''
let routerGeneration = 0
let globalDryRun = false
const activeReadControllers = new Map<AbortController, string>()

function extractRouterScope(path: string): string | null {
  const m = path.match(/\/ikuai\/([^/?#]+)/)
  if (m) {
    try {
      return decodeURIComponent(m[1])
    } catch {
      return m[1]
    }
  }
  if (path.startsWith('/api/v1/wol/')) return currentRouterId || null
  return null
}

export function setActiveRouterHeader(id: string) {
  if (id !== currentRouterId) {
    routerGeneration++
    for (const [controller, reqRouterId] of activeReadControllers.entries()) {
      if (reqRouterId !== id) {
        controller.abort()
        activeReadControllers.delete(controller)
      }
    }
  }
  currentRouterId = id
}
export function setGlobalDryRun(enabled: boolean) {
  globalDryRun = enabled
}
export function getRouterGeneration() {
  return routerGeneration
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extra,
  }
  const key = getStoredApiKey()
  if (key) {
    headers['Authorization'] = `Bearer ${key}`
    headers['X-API-Key'] = key
  }
  if (currentRouterId) {
    headers['X-Ikuai-Router'] = currentRouterId
  }
  return headers
}

function sanitizeErrorMessage(status: number, msg: string): string {
  if (/circuit breaker is open/i.test(msg)) return '路由器连接暂时熔断保护中，请稍后重试'
  if (!/<\/?(?:html|head|body|title|center|h1|!doctype)\b/i.test(msg)) return msg
  if (status === 404) return '接口不存在或当前路由器固件不支持 (HTTP 404)'
  if (status === 502 || status === 503) return `上游服务暂不可用 (HTTP ${status})`
  if (status === 504) return '上游服务响应超时 (HTTP 504)'
  return `服务端返回异常 (HTTP ${status})`
}

async function request<T = any>(
  method: string,
  path: string,
  opts?: { body?: any; query?: Record<string, any>; dryRun?: boolean; silent?: boolean }
): Promise<T> {
  let url = path
  const effectiveDryRun = opts?.dryRun ?? (globalDryRun && method !== 'GET' && !path.includes('dry_run='))
  if (opts?.query) {
    const sp = new URLSearchParams()
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== null && v !== '') sp.set(k, String(v))
    }
    if (effectiveDryRun) sp.set('dry_run', '1')
    const qs = sp.toString()
    if (qs) url += (url.includes('?') ? '&' : '?') + qs
  } else if (effectiveDryRun) {
    url += (url.includes('?') ? '&' : '?') + 'dry_run=1'
  }

  const methodUpper = method.toUpperCase()
  const reqRouterId = extractRouterScope(path)
  let controller: AbortController | null = null
  if (methodUpper === 'GET' && reqRouterId !== null && typeof AbortController !== 'undefined') {
    if (currentRouterId !== '' && reqRouterId !== '' && reqRouterId !== currentRouterId && reqRouterId !== 'default') {
      const aborted: any = new Error('request aborted due to router switch')
      aborted.aborted = true
      throw aborted
    }
    controller = new AbortController()
    activeReadControllers.set(controller, reqRouterId)
  }

  const init: RequestInit = {
    method,
    credentials: 'same-origin',
    headers: buildHeaders(opts?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined),
    signal: controller?.signal,
  }
  if (opts?.body !== undefined) {
    init.body = JSON.stringify(opts.body)
  }

  let res: Response
  try {
    res = await fetch(url, init)
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      const aborted: any = new Error('request aborted due to router switch')
      aborted.aborted = true
      throw aborted
    }
    throw e
  } finally {
    if (controller) {
      activeReadControllers.delete(controller)
    }
  }
  const json = (await res.json().catch(() => ({
    code: res.status,
    message: `HTTP ${res.status}`,
    data: null,
  }))) as ApiEnvelope<T>

  if (!res.ok || json.code !== 0) {
    const errMsg = sanitizeErrorMessage(res.status, json.message || `请求失败 (${res.status})`)
    if (!opts?.silent) {
      message.error(errMsg)
    }
    const err: any = new Error(errMsg)
    err.status = res.status
    err.code = json.code
    throw err
  }
  return json.data
}

export const api = {
  get: <T = any>(path: string, query?: Record<string, any>, silent = false) =>
    request<T>('GET', path, { query, silent }),
  post: <T = any>(path: string, body?: any, opts?: { query?: Record<string, any>; dryRun?: boolean; silent?: boolean }) =>
    request<T>('POST', path, { body, ...opts }),
  put: <T = any>(path: string, body?: any, opts?: { query?: Record<string, any>; dryRun?: boolean; silent?: boolean }) =>
    request<T>('PUT', path, { body, ...opts }),
  patch: <T = any>(path: string, body?: any, opts?: { query?: Record<string, any>; silent?: boolean }) =>
    request<T>('PATCH', path, { body, ...opts }),
  del: <T = any>(path: string, opts?: { dryRun?: boolean; silent?: boolean }) =>
    request<T>('DELETE', path, opts),
  // Transparent v4 gateway (works identically for Direct and cross-network Agent routers)
  v4Get: <T = any>(routerId: string, path: string, query?: Record<string, any>, silent = false) =>
    request<T>('GET', `/api/v1/ikuai/${encodeURIComponent(routerId)}/v4/${path.replace(/^\/+/, '')}`, { query, silent }),
  v4Post: <T = any>(routerId: string, path: string, body?: any, dryRun = false) =>
    request<T>('POST', `/api/v1/ikuai/${encodeURIComponent(routerId)}/v4/${path.replace(/^\/+/, '')}`, { body, dryRun }),
  v4Put: <T = any>(routerId: string, path: string, body?: any, dryRun = false) =>
    request<T>('PUT', `/api/v1/ikuai/${encodeURIComponent(routerId)}/v4/${path.replace(/^\/+/, '')}`, { body, dryRun }),
  v4Patch: <T = any>(routerId: string, path: string, body?: any) =>
    request<T>('PATCH', `/api/v1/ikuai/${encodeURIComponent(routerId)}/v4/${path.replace(/^\/+/, '')}`, { body }),
  v4Delete: <T = any>(routerId: string, path: string, dryRun = false) =>
    request<T>('DELETE', `/api/v1/ikuai/${encodeURIComponent(routerId)}/v4/${path.replace(/^\/+/, '')}`, { dryRun }),
}

export async function sseChatStream(
  payload: { session_id?: string; router_id: string; message: string },
  onEvent: (event: string, data: any) => void,
  signal?: AbortSignal
) {
  const res = await fetch('/api/v1/agent/chat', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders({ 'Content-Type': 'application/json', Accept: 'text/event-stream' }),
    body: JSON.stringify(payload),
    signal,
  })
  if (!res.ok || !res.body) {
    const txt = await res.text().catch(() => '')
    throw new Error(txt || `AI 请求失败 (${res.status})`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    let idx = buf.indexOf('\n\n')
    while (idx >= 0) {
      const chunk = buf.slice(0, idx)
      buf = buf.slice(idx + 2)
      let ev = 'message'
      const dataLines: string[] = []
      for (const line of chunk.split('\n')) {
        if (line.startsWith(':')) continue
        if (line.startsWith('event:')) ev = line.slice(6).trim()
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
      }
      if (dataLines.length > 0) {
        try {
          onEvent(ev, JSON.parse(dataLines.join('\n')))
        } catch {
          onEvent(ev, dataLines.join('\n'))
        }
      }
      idx = buf.indexOf('\n\n')
    }
  }
}

export function unwrapList<T = any>(raw: any): T[] {
  let cur = raw
  for (let i = 0; i < 4; i++) {
    if (!cur) return []
    if (Array.isArray(cur)) {
      if (cur.length === 1 && cur[0] && typeof cur[0] === 'object' && ('data' in cur[0] || 'results' in cur[0])) {
        cur = cur[0].data ?? cur[0].results
        continue
      }
      return cur as T[]
    }
    if (typeof cur === 'object') {
      if (Array.isArray(cur.data)) {
        cur = cur.data
        continue
      }
      if (Array.isArray(cur.results)) {
        cur = cur.results
        continue
      }
      for (const v of Object.values(cur)) {
        if (Array.isArray(v)) {
          cur = v
          break
        }
      }
    }
    break
  }
  return Array.isArray(cur) ? (cur as T[]) : []
}

export function formatBytes(bytes: number | undefined | null): string {
  const n = Number(bytes || 0)
  if (!Number.isFinite(n) || n <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let idx = 0
  let val = n
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx++
  }
  return `${val.toFixed(val >= 100 || idx === 0 ? 0 : 1)} ${units[idx]}`
}

export function formatRate(kbOrBytes: number | undefined | null, assumeKB = false): string {
  const n = Number(kbOrBytes || 0)
  if (!Number.isFinite(n) || n <= 0) return '0 B/s'
  const bps = assumeKB ? n * 1024 : n
  return `${formatBytes(bps)}/s`
}
