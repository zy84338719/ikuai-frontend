<template>
  <div
    data-theme="dark"
    style="min-height: 100vh; background: #0b1018; color: #e5e7eb; padding: 24px; display: flex; flex-direction: column"
  >
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px">
      <div>
        <div style="font-size: 11px; letter-spacing: 2px; color: #60a5fa">IKUAI · READ ONLY WALL</div>
        <h1 style="margin: 4px 0 0; font-size: 24px; font-weight: 600">
          {{ store.activeRouter?.comment || store.activeRouter?.name || 'iKuai 路由器' }}
        </h1>
        <div style="font-size: 13px; color: #9ca3af; display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
          <span>{{ versionStr }} · 运行 {{ uptimeHuman }}</span>
          <span
            v-if="wallAlertBadge"
            style="padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 600"
            :style="wallAlertBadge.danger ? { background: 'rgba(239,68,68,0.2)', color: '#f87171', border: '1px solid rgba(239,68,68,0.4)' } : { background: 'rgba(245,158,11,0.2)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.4)' }"
          >
            ▲ {{ wallAlertBadge.text }}
          </span>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap">
        <a-select
          v-if="store.routers.length > 1"
          :value="store.activeRouterId"
          size="small"
          style="width: 180px"
          @change="onPickWallRouter"
        >
          <a-select-option v-for="r in store.routers" :key="r.name" :value="r.name">
            {{ r.comment || r.name }}
          </a-select-option>
        </a-select>
        <a-button v-if="store.routers.length > 1" size="small" :type="autoRotate ? 'primary' : 'default'" ghost @click="toggleAutoRotate">
          {{ autoRotate ? '轮播中 (10s)' : '多路由轮播' }}
        </a-button>
        <div style="text-align: right">
          <div class="tabular-nums" style="font-size: 20px; font-weight: 600">{{ clock }}</div>
          <div style="font-size: 12px; color: #9ca3af">{{ dateStr }}</div>
        </div>
        <a-button ghost :loading="loading" @click="load">刷新</a-button>
        <a-button ghost @click="toggleFullscreen">{{ isFullscreen ? '退出全屏' : '全屏投屏 (F)' }}</a-button>
        <a-button ghost @click="router.push('/')">退出大屏</a-button>
      </div>
    </div>

    <a-alert
      v-if="errorMsg"
      type="error"
      show-icon
      :message="errorMsg"
      description="请确认后端服务已启动且已添加可用路由器，然后点击右上角「刷新」重试。"
      style="margin-bottom: 16px"
    />

    <!-- 6 KPI Panels -->
    <div style="display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); margin-bottom: 20px">
      <div v-for="card in kpiCards" :key="card.label" style="background: #141c29; border: 1px solid #243044; border-radius: 12px; padding: 16px">
        <div style="font-size: 12px; color: #9ca3af">{{ card.label }}</div>
        <div class="tabular-nums" style="font-size: 28px; font-weight: 700; margin: 6px 0">{{ card.value }}</div>
        <div style="font-size: 12px; color: #60a5fa">{{ card.hint }}</div>
      </div>
    </div>

    <div style="flex: 1; display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); align-content: stretch">
      <div style="background: #141c29; border: 1px solid #243044; border-radius: 12px; padding: 18px">
        <h3 style="margin: 0 0 12px">接口状态（{{ interfaces.length }}）</h3>
        <div v-if="interfaces.length === 0" style="color: #6b7280">暂无接口数据</div>
        <div v-for="it in interfaces" :key="it.name" style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #1f2937">
          <div>
            <strong>{{ it.name.toUpperCase() }}</strong>
            <span style="margin-left: 8px; font-size: 12px; color: #60a5fa">{{ it.type }}</span>
            <div style="font-size: 12px; color: #9ca3af">{{ it.addr }}</div>
          </div>
          <div class="tabular-nums" style="text-align: right; font-size: 13px">
            <div>↓ {{ it.down }}</div>
            <div>↑ {{ it.up }}</div>
          </div>
        </div>
      </div>

      <div style="background: #141c29; border: 1px solid #243044; border-radius: 12px; padding: 18px">
        <h3 style="margin: 0 0 12px">流量 Top 8</h3>
        <div v-if="topClients.length === 0" style="color: #6b7280">暂无在线终端</div>
        <div v-for="c in topClients" :key="c.ip || c.mac" style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #1f2937">
          <div>
            <div style="font-weight: 500">{{ c.name }}</div>
            <div style="font-size: 12px; color: #9ca3af">{{ c.ip }} · {{ c.mac }}</div>
          </div>
          <div class="tabular-nums" style="text-align: right; font-size: 13px">
            <div>↓ {{ c.down }}</div>
            <div>↑ {{ c.up }}</div>
          </div>
        </div>
      </div>
    </div>

    <div style="margin-top: 18px; display: flex; justify-content: space-between; font-size: 12px; color: #6b7280">
      <span>只读大屏模式 · 每 30 秒自动刷新</span>
      <span>最近更新：{{ lastUpdated }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { api, formatBytes, formatRate } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const router = useRouter()
const overview = ref<any>(null)
const loading = ref(false)
const errorMsg = ref('')
const clock = ref(dayjs().format('HH:mm:ss'))
const dateStr = ref(dayjs().format('YYYY/MM/DD dddd'))
const lastUpdated = ref('—')
const autoRotate = ref(false)
const isFullscreen = ref(false)
let pollTimer: number | null = null
let clockTimer: number | null = null
let rotateTimer: number | null = null

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen()
      isFullscreen.value = true
    } else {
      await document.exitFullscreen()
      isFullscreen.value = false
    }
  } catch {}
}

function onWallKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
  if (e.key.toLowerCase() === 'f') {
    e.preventDefault()
    toggleFullscreen()
  }
}

function onPickWallRouter(name: string) {
  store.setActiveRouter(name)
  load()
}

function toggleAutoRotate() {
  autoRotate.value = !autoRotate.value
  if (rotateTimer) {
    clearInterval(rotateTimer)
    rotateTimer = null
  }
  if (autoRotate.value && store.routers.length > 1) {
    rotateTimer = window.setInterval(() => {
      const list = store.routers
      const idx = list.findIndex((r) => r.name === store.activeRouterId)
      const next = list[(idx + 1) % list.length]
      if (next) {
        store.setActiveRouter(next.name)
        load()
      }
    }, 10000)
  }
}

async function load() {
  if (!store.activeRouterId) {
    errorMsg.value = '未配置或选中任何 iKuai 路由器'
    return
  }
  loading.value = true
  try {
    overview.value = await api.get(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/wall`, undefined, true)
    errorMsg.value = ''
    lastUpdated.value = dayjs().format('HH:mm:ss')
  } catch (e: any) {
    errorMsg.value = e?.message || '无法获取路由器大屏数据，请检查后端服务与路由器连通性'
  } finally {
    loading.value = false
  }
}

const sys = computed(() => {
  const s = overview.value?.system
  return s?.sysinfo || (Array.isArray(s) ? s[0] : s) || {}
})

const versionStr = computed(() => {
  const vi = sys.value?.verinfo
  if (typeof vi === 'string' && vi) return vi
  if (vi && typeof vi === 'object') return vi.verstring || vi.version || '—'
  return store.activeRouter?.router_version || '—'
})

const uptimeHuman = computed(() => {
  const sec = Number(sys.value?.uptime ?? 0)
  if (sec <= 0) return '—'
  return `${Math.floor(sec / 86400)} 天 ${Math.floor((sec % 86400) / 3600)} 小时`
})

function parsePercent(v: any): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v.replace('%', '').trim())
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

const cpuStats = computed(() => {
  const cpu = sys.value?.cpu
  if (Array.isArray(cpu) && cpu.length > 0) {
    const nums = cpu.map(parsePercent).filter((n) => Number.isFinite(n))
    const avg = nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
    return { used: avg, cores: nums.length }
  }
  if (cpu && typeof cpu === 'object') {
    return { used: parsePercent(cpu.used), cores: Number(cpu.cores || 0) }
  }
  return { used: 0, cores: 0 }
})

function formatTrafficTotal(raw: any, unit: 'GB' | 'TB') {
  const n = Number(raw || 0)
  if (!Number.isFinite(n) || n <= 0) return '0 B'
  if (unit === 'GB' && n >= 1024 && n < 1024 * 1024) return `${n.toFixed(1)} GB`
  if (unit === 'TB' && n >= 1024 * 1024) return `${(n / 1024).toFixed(2)} TB`
  // Router total_up/total_down from /monitoring/system are in bytes; values < 1024*1024 may already be MB.
  if (n >= 1024 * 1024) return formatBytes(n)
  return `${n.toFixed(1)} ${unit}`
}

const kpiCards = computed(() => {
  const cs = overview.value?.clients_summary || sys.value?.online_user || {}
  const mem = sys.value?.memory || {}
  const tempArr = Array.isArray(sys.value?.cputemp) ? sys.value.cputemp : []
  const tempStr = tempArr.length > 0 ? `${tempArr[0]}℃` : sys.value?.cputemp?.now ? `${sys.value.cputemp.now}℃` : '—'
  const stream = sys.value?.stream || sys.value?.network || {}
  return [
    { label: '在线终端', value: cs.total ?? cs.count ?? 0, hint: `有线 ${cs.wired ?? cs.count_wired ?? 0} · 无线 ${cs.wireless ?? cs.count_wireless ?? 0}` },
    { label: '下载速率', value: formatRate(stream.down ?? stream.download ?? 0, true), hint: `累计 ${formatTrafficTotal(stream.total_down, 'GB')}` },
    { label: '上传速率', value: formatRate(stream.up ?? stream.upload ?? 0, true), hint: `累计 ${formatTrafficTotal(stream.total_up, 'TB')}` },
    { label: 'CPU 使用率', value: `${cpuStats.value.used.toFixed(1)}%`, hint: cpuStats.value.cores > 0 ? `${cpuStats.value.cores} 核 · ${tempStr}` : tempStr },
    { label: '内存使用率', value: `${parsePercent(mem.used).toFixed(1)}%`, hint: `可用 ${formatBytes(Number(mem.available || 0) * 1024)} · 运行 ${uptimeHuman.value}` },
    { label: '连接数', value: stream.connect_num ?? sys.value?.connection?.total ?? 0, hint: `TCP ${stream.tcp_connect_num ?? 0} · UDP ${stream.udp_connect_num ?? 0}` },
  ]
})

const wallAlertBadge = computed(() => {
  const tempArr = Array.isArray(sys.value?.cputemp) ? sys.value.cputemp : []
  const tempVal = tempArr.length > 0 ? Number(tempArr[0]) : Number(sys.value?.cputemp?.now || 0)
  if (tempVal >= 75) return { danger: true, text: `CPU 高温 ${tempVal}°C` }
  if (cpuStats.value.used >= 85) return { danger: true, text: `CPU 负载 ${cpuStats.value.used.toFixed(0)}%` }
  if (tempVal >= 68) return { danger: false, text: `温度 ${tempVal}°C` }
  return null
})

const interfaces = computed(() => {
  const raw = overview.value?.interfaces
  // Handle both legacy array shape and real iKuai v4 { wans: { data }, lans: { data }, traffic: { wans_stat_history } } shape.
  if (Array.isArray(raw)) {
    return raw.map((x: any) => ({
      name: x.interface || x.name || '—',
      type: String(x.interface || x.name || '').toLowerCase().includes('wan') ? 'WAN' : 'LAN',
      addr: x.addr || x.ip_addr || '—',
      down: formatRate(x.download_rate ?? x.down ?? 0, true),
      up: formatRate(x.upload_rate ?? x.up ?? 0, true),
    }))
  }
  if (!raw || typeof raw !== 'object') return []

  const history: any[] = Array.isArray(raw.traffic?.wans_stat_history) ? raw.traffic.wans_stat_history : []
  const latestRate = new Map<string, { down: number; up: number; ts: number }>()
  for (const h of history) {
    const k = String(h.interface || h.name || '').toLowerCase()
    if (!k) continue
    const ts = Number(h.timestamp || 0)
    const cur = latestRate.get(k)
    if (!cur || ts >= cur.ts) {
      latestRate.set(k, { down: Number(h.download || 0), up: Number(h.upload || 0), ts })
    }
  }

  const out: any[] = []
  const wans: any[] = Array.isArray(raw.wans?.data) ? raw.wans.data : Array.isArray(raw.wans) ? raw.wans : []
  for (const w of wans) {
    const name = w.tagname || w.name || 'wan'
    const rate = latestRate.get(String(name).toLowerCase())
    const ip = w.pppoe_ip_addr || w.dhcp_ip_addr || w.ip_mask || '—'
    out.push({
      name,
      type: Number(w.internet) === 2 ? 'WAN · PPPoE' : Number(w.internet) === 1 ? 'WAN · DHCP' : 'WAN',
      addr: ip,
      down: formatRate(rate?.down ?? w.download ?? 0, true),
      up: formatRate(rate?.up ?? w.upload ?? 0, true),
    })
  }
  const lans: any[] = Array.isArray(raw.lans?.data) ? raw.lans.data : Array.isArray(raw.lans) ? raw.lans : []
  for (const l of lans) {
    const name = l.tagname || l.name || 'lan'
    out.push({
      name,
      type: 'LAN',
      addr: l.ip_mask || l.ip_addr || '—',
      down: formatRate(l.download ?? 0, true),
      up: formatRate(l.upload ?? 0, true),
    })
  }
  return out
})

const topClients = computed(() => {
  const arr = Array.isArray(overview.value?.top_clients) ? overview.value.top_clients : []
  return arr.slice(0, 8).map((x: any) => {
    const r = x.raw || x
    return {
      name: x.name || r.comment || r.termname || r.hostname || x.ip || r.ip_addr || '—',
      ip: x.ip || r.ip_addr || '',
      mac: x.mac || r.mac || '',
      down: formatRate(r.download_rate ?? r.download ?? 0, true),
      up: formatRate(r.upload_rate ?? r.upload ?? 0, true),
    }
  })
})

onMounted(async () => {
  window.addEventListener('keydown', onWallKey)
  await store.checkAuth()
  await store.loadRouters()
  await load()
  pollTimer = window.setInterval(load, 30000)
  clockTimer = window.setInterval(() => {
    clock.value = dayjs().format('HH:mm:ss')
    dateStr.value = dayjs().format('YYYY/MM/DD dddd')
  }, 1000)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWallKey)
  if (pollTimer) clearInterval(pollTimer)
  if (clockTimer) clearInterval(clockTimer)
  if (rotateTimer) clearInterval(rotateTimer)
})
</script>
