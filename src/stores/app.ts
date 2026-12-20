import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, setActiveRouterHeader, getStoredApiKey, getRouterGeneration } from '@/api/client'

export interface RouterItem {
  id: number
  name: string
  mode: 'direct' | 'agent'
  agent_id: string
  base_url: string
  insecure: boolean
  timeout: number
  status: number
  last_status: string
  last_latency: number
  router_version: string
  last_seen_at: string
  comment: string
  has_token: boolean
  has_password?: boolean
  username?: string
  token_masked: string
}

export interface FleetHealthItem {
  router_name: string
  mode: 'direct' | 'agent'
  online: boolean
  latency_ms: number
  version?: string
  cpu_percent?: number
  mem_percent?: number
  online_clients?: number
  error?: string
}

export const useAppStore = defineStore('app', () => {
  const routers = ref<RouterItem[]>([])
  const fleetHealth = ref<FleetHealthItem[]>([])
  const activeRouterName = ref<string>(localStorage.getItem('ikuai_active_router') || '')
  const authEnabled = ref(false)
  const authenticated = ref(true)
  const darkMode = ref(localStorage.getItem('ikuai_theme') === 'dark')
  const sidebarCollapsed = ref(localStorage.getItem('ikuai_sidebar_collapsed') === '1')
  const dryRun = ref(localStorage.getItem('ikuai_dry_run') === '1')
  const refreshInterval = ref<number>(Number(localStorage.getItem('ikuai_refresh_sec') || 5))
  const pauseRefresh = ref<boolean>(localStorage.getItem('ikuai_pause') === '1')
  const llmConfigured = ref(false)

  // Global overlays
  const cmdPaletteOpen = ref(false)
  const onboardingOpen = ref(false)
  const copilotOpen = ref(false)
  const aiContextHint = ref('')

  const activeRouter = computed(() =>
    routers.value.find((r) => r.name === activeRouterName.value) || routers.value[0] || null
  )

  const activeRouterId = computed(() => activeRouter.value?.name || '')

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', darkMode.value ? 'dark' : 'light')
  }

  function setDarkMode(val: boolean) {
    darkMode.value = val
    localStorage.setItem('ikuai_theme', val ? 'dark' : 'light')
    applyTheme()
  }

  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value
    localStorage.setItem('ikuai_sidebar_collapsed', sidebarCollapsed.value ? '1' : '0')
  }

  function setDryRun(val: boolean) {
    dryRun.value = val
    localStorage.setItem('ikuai_dry_run', val ? '1' : '0')
  }

  function setRefreshInterval(sec: number) {
    refreshInterval.value = sec
    localStorage.setItem('ikuai_refresh_sec', String(sec))
  }

  function setPauseRefresh(val: boolean) {
    pauseRefresh.value = val
    localStorage.setItem('ikuai_pause', val ? '1' : '0')
  }

  function setActiveRouter(name: string) {
    activeRouterName.value = name
    localStorage.setItem('ikuai_active_router', name)
    setActiveRouterHeader(name)
  }

  function openCopilotWithPrompt(hint: string) {
    aiContextHint.value = hint
    copilotOpen.value = true
  }

  async function checkAuth() {
    applyTheme()
    const st = await api.get<{ auth_enabled: boolean }>('/api/v1/auth/status', undefined, true)
    authEnabled.value = Boolean(st?.auth_enabled)
    if (!authEnabled.value) {
      authenticated.value = true
      return true
    }
    try {
      await api.get('/api/v1/routers', undefined, true)
      authenticated.value = true
      return true
    } catch {
      authenticated.value = Boolean(getStoredApiKey()) && false
      return false
    }
  }

  async function loadRouters() {
    const list = await api.get<RouterItem[]>('/api/v1/routers', undefined, true)
    routers.value = Array.isArray(list) ? list : []
    const effectiveId = activeRouterId.value
    if (effectiveId) {
      setActiveRouterHeader(effectiveId)
    } else if (activeRouterName.value) {
      setActiveRouterHeader(activeRouterName.value)
    }
  }

  async function loadFleetHealth() {
    const gen = getRouterGeneration()
    try {
      const res = await api.get<any>('/api/v1/routers/health', undefined, true)
      if (gen !== getRouterGeneration()) return
      const list = Array.isArray(res) ? res : Array.isArray(res?.health) ? res.health : []
      fleetHealth.value = list
    } catch {
      if (gen === getRouterGeneration()) fleetHealth.value = []
    }
  }

  async function loadLLMStatus() {
    try {
      const cfg = await api.get<{ configured: boolean }>('/api/v1/settings/llm', undefined, true)
      llmConfigured.value = Boolean(cfg?.configured)
    } catch {
      llmConfigured.value = false
    }
  }

  return {
    routers,
    fleetHealth,
    activeRouter,
    activeRouterId,
    authEnabled,
    authenticated,
    darkMode,
    sidebarCollapsed,
    dryRun,
    refreshInterval,
    pauseRefresh,
    llmConfigured,
    cmdPaletteOpen,
    onboardingOpen,
    copilotOpen,
    aiContextHint,
    applyTheme,
    setDarkMode,
    toggleSidebar,
    setDryRun,
    setRefreshInterval,
    setPauseRefresh,
    setActiveRouter,
    openCopilotWithPrompt,
    checkAuth,
    loadRouters,
    loadFleetHealth,
    loadLLMStatus,
  }
})
