<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">概览</h1>
        <p class="page-desc">
          <a-badge :status="overview?.online ? 'success' : 'error'" />
          {{ store.activeRouter?.name || '未选择路由器' }}
          <span v-if="overview?.system?.verinfo"> · {{ overview.system.verinfo }}</span>
          <span v-if="overview?.updated_at"> · 更新于 {{ formatTime(overview.updated_at) }}</span>
        </p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <a-button size="middle" :loading="checkingHealth" @click="runHealthCheck">快速体检</a-button>
        <a-button size="middle" @click="router.push('/wall')">只读大屏</a-button>
        <a-button size="middle" @click="store.setPauseRefresh(!store.pauseRefresh)">
          {{ store.pauseRefresh ? '恢复刷新' : '暂停' }}
        </a-button>
        <a-button type="primary" size="middle" :loading="loading" @click="loadData">刷新</a-button>
      </div>
    </div>

    <a-alert
      v-if="!store.activeRouterId"
      type="info"
      show-icon
      message="还没有添加路由器"
      description="你可以添加直连爱快路由器（v4 Token），或前往「跨网 Agent」生成一次性配对令牌让分支路由器主动连入。"
      style="margin-bottom: 16px"
    >
      <template #action>
        <a-space>
          <a-button size="small" type="primary" @click="router.push('/settings?tab=routers')">添加路由器</a-button>
          <a-button size="small" @click="router.push('/agents')">跨网 Agent</a-button>
        </a-space>
      </template>
    </a-alert>

    <!-- 4 Core KPI Cards -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label"><span>CPU 使用率</span><span>{{ cpuCores }} 核</span></div>
        <div class="stat-value tabular-nums">{{ cpuPercent.toFixed(1) }}%</div>
        <a-progress :percent="Math.min(100, Math.max(0, cpuPercent))" :show-info="false" size="small" />
        <div class="stat-hint">{{ cpuFreq || '—' }} · 温度 {{ cpuTemp }}°C</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><span>内存</span><span>{{ memUsedHuman }} / {{ memTotalHuman }}</span></div>
        <div class="stat-value tabular-nums">{{ memPercent.toFixed(1) }}%</div>
        <a-progress :percent="Math.min(100, Math.max(0, memPercent))" :show-info="false" size="small" />
        <div class="stat-hint">运行时长 {{ uptimeHuman }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">
          <span>路由体检健康分</span>
          <span>{{ healthAbnormal > 0 ? `异常 ${healthAbnormal} 项` : '状态良好' }}</span>
        </div>
        <div class="stat-value tabular-nums" :style="{ color: healthScore >= 0 && healthScore < 80 ? '#d97706' : '#16a34a' }">
          {{ healthScore >= 0 ? `${healthScore} / 100` : '未体检' }}
        </div>
        <a-progress :percent="Math.max(0, Math.min(100, healthScore))" :show-info="false" size="small" />
        <div class="stat-hint">点击右上角「快速体检」实时刷新评分</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><span>在线终端</span><span>{{ store.activeRouter?.mode === 'agent' ? 'Agent 上报' : '直连实时' }}</span></div>
        <div class="stat-value tabular-nums" style="color: #16a34a">{{ clientsSummary.total }}</div>
        <div class="stat-hint">有线 {{ clientsSummary.wired }} · 无线 {{ clientsSummary.wireless }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label"><span>连接数</span><span>TCP {{ tcpConn }} · UDP {{ udpConn }}</span></div>
        <div class="stat-value tabular-nums">{{ totalConn }}</div>
        <div class="stat-hint">下行 {{ dlRate }} · 上行 {{ ulRate }}</div>
      </div>
    </div>

    <!-- Realtime Rate + 1h Trends -->
    <div style="display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); margin-bottom: 16px">
      <div class="stat-card">
        <div class="panel-title">实时速率</div>
        <div style="display: flex; justify-content: space-between; padding: 6px 0">
          <span style="color: var(--app-muted)">↓ 下行</span>
          <strong class="tabular-nums">{{ dlRate }}</strong>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--app-border)">
          <span style="color: var(--app-muted)">↑ 上行</span>
          <strong class="tabular-nums">{{ ulRate }}</strong>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; font-size: 12px">
          <div>累计下行：<strong class="tabular-nums">{{ totalDownload }}</strong></div>
          <div>累计上行：<strong class="tabular-nums">{{ totalUpload }}</strong></div>
          <div>CPU 温度：<strong>{{ cpuTemp }}°C</strong></div>
          <div>运行时间：<strong>{{ uptimeHuman }}</strong></div>
        </div>
      </div>

      <div class="stat-card">
        <div class="panel-title"><span>CPU（1 小时）</span><span class="tabular-nums">{{ cpuPercent.toFixed(1) }}%</span></div>
        <TrendChart :height="130" :dark="store.darkMode" :option="cpuChartOpt" />
      </div>

      <div class="stat-card">
        <div class="panel-title"><span>内存（1 小时）</span><span class="tabular-nums">{{ memPercent.toFixed(0) }}%</span></div>
        <TrendChart :height="130" :dark="store.darkMode" :option="memChartOpt" />
      </div>

      <div class="stat-card">
        <div class="panel-title"><span>温度（1 小时）</span><span class="tabular-nums">{{ cpuTemp }}°C</span></div>
        <TrendChart :height="130" :dark="store.darkMode" :option="tempChartOpt" />
      </div>
    </div>

    <!-- Interfaces + Top Clients + Protocols -->
    <div style="display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); margin-bottom: 16px">
      <div class="stat-card">
        <div class="panel-title">
          <span>接口状态</span>
          <a @click="router.push('/network')">查看网络配置 →</a>
        </div>
        <a-empty v-if="interfaceList.length === 0" description="暂无接口数据" />
        <div v-for="it in interfaceList" :key="it.name" style="padding: 8px 0; border-bottom: 1px solid var(--app-border)">
          <div style="display: flex; justify-content: space-between; align-items: center">
            <div>
              <strong>{{ it.name }}</strong>
              <a-tag color="blue" style="margin-left: 6px">{{ it.ifaceType || 'LAN' }}</a-tag>
              <span style="font-size: 12px; color: var(--app-muted)">{{ it.connectType }}</span>
            </div>
            <span class="tabular-nums" style="font-size: 12px">↓ {{ it.down }} · ↑ {{ it.up }}</span>
          </div>
          <div style="font-size: 12px; color: var(--app-muted); margin-top: 2px">{{ it.addr }}</div>
        </div>
      </div>

      <div class="stat-card">
        <div class="panel-title">
          <span>终端流量 Top</span>
          <a @click="router.push('/clients')">全部 →</a>
        </div>
        <a-empty v-if="topClients.length === 0" description="暂无在线终端" />
        <div v-for="c in topClients" :key="c.ip + c.mac" style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--app-border)">
          <div>
            <div style="font-weight: 500">{{ c.name }}</div>
            <div style="font-size: 12px; color: var(--app-muted)">{{ c.ip }}</div>
          </div>
          <div class="tabular-nums" style="font-size: 12px; text-align: right">
            <div>↓ {{ c.down }}</div>
            <div>↑ {{ c.up }}</div>
          </div>
        </div>
      </div>

      <div class="stat-card">
        <div class="panel-title"><span>协议流量分布</span><span style="font-size: 12px; color: var(--app-muted)">累计</span></div>
        <a-empty v-if="protocolList.length === 0" description="暂无协议流量" />
        <div v-for="p in protocolList.slice(0, 6)" :key="p.name" style="margin-bottom: 8px">
          <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 2px">
            <span>{{ p.name }}</span>
            <span class="tabular-nums">{{ p.value }}</span>
          </div>
          <a-progress :percent="p.pct" :show-info="false" size="small" />
        </div>
      </div>
    </div>

    <!-- Recent System Logs -->
    <div class="stat-card">
      <div class="panel-title">
        <span>最近系统日志</span>
        <a @click="router.push('/ops?tab=logs')">查看全部 →</a>
      </div>
      <a-empty v-if="recentLogs.length === 0" description="暂无日志" />
      <div v-for="(lg, i) in recentLogs" :key="i" style="display: flex; gap: 16px; padding: 6px 0; border-bottom: 1px solid var(--app-border); font-size: 13px">
        <span class="tabular-nums" style="color: var(--app-muted); white-space: nowrap">{{ lg.time }}</span>
        <span>{{ lg.content }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api, formatBytes, formatRate } from '@/api/client'
import { useAppStore } from '@/stores/app'
import TrendChart from '@/components/TrendChart.vue'

const store = useAppStore()
const router = useRouter()

const loading = ref(false)
const checkingHealth = ref(false)
const overview = ref<any>(null)
let timer: number | null = null
let sse: EventSource | null = null

async function loadData() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    overview.value = await api.get(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/overview`, undefined, true)
  } catch {
    // Silent background refresh.
  } finally {
    loading.value = false
  }
}

async function runHealthCheck() {
  if (!store.activeRouterId) return
  checkingHealth.value = true
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/health-score/run`)
    message.success('已发起路由体检，约 30 秒后出分')
  } finally {
    checkingHealth.value = false
  }
}

const healthScore = computed(() => Number(overview.value?.health_score?.score ?? -1))
const healthAbnormal = computed(() => Number(overview.value?.health_score?.abnormal_count ?? 0))

function startPolling() {
  stopPolling()
  stopSSE()
  if (store.pauseRefresh.valueOf() || !store.activeRouterId) return

  // Cross-network Agent routers stream live snapshots over SSE to avoid extra HTTP polling overhead.
  if (store.activeRouter?.mode === 'agent') {
    const key = localStorage.getItem('ikuai_api_key') || ''
    const qs = key ? `?token=${encodeURIComponent(key)}` : ''
    sse = new EventSource(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/stream${qs}`, { withCredentials: true })
    sse.addEventListener('overview', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data)
        if (data) overview.value = data
      } catch {}
    })
    sse.addEventListener('telemetry', () => {
      loadData()
    })
    return
  }

  const ms = Math.max(3, store.refreshInterval) * 1000
  timer = window.setInterval(() => {
    if (!store.pauseRefresh) loadData()
  }, ms)
}

function stopSSE() {
  if (sse) {
    sse.close()
    sse = null
  }
}

function stopPolling() {
  stopSSE()
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

const sys = computed(() => overview.value?.system || {})

const cpuPercent = computed(() => {
  const v = Number(sys.value?.cpu?.used ?? sys.value?.cpu_percent ?? 0)
  return Number.isFinite(v) ? v : 0
})
const cpuCores = computed(() => sys.value?.cpu?.cores ?? sys.value?.cpu_num ?? '—')
const cpuFreq = computed(() => {
  const f = Number(sys.value?.cpu?.frequency ?? sys.value?.cpu_freq ?? 0)
  return f > 0 ? `${(f / 1000).toFixed(1)} GHz` : ''
})
const cpuTemp = computed(() => Number(sys.value?.cputemp?.now ?? sys.value?.cpu_temp ?? 0) || '—')

const memPercent = computed(() => {
  const v = Number(sys.value?.memory?.used ?? sys.value?.memory_percent ?? 0)
  if (v > 0 && v <= 100) return v
  const total = Number(sys.value?.memory?.total ?? 0)
  const avail = Number(sys.value?.memory?.available ?? 0)
  if (total > 0) return ((total - avail) / total) * 100
  return 0
})
const memTotalHuman = computed(() => {
  const t = Number(sys.value?.memory?.total ?? 0)
  return t > 1024 * 1024 ? formatBytes(t) : t > 0 ? `${t.toFixed(1)} GB` : '—'
})
const memUsedHuman = computed(() => {
  const t = Number(sys.value?.memory?.total ?? 0)
  const a = Number(sys.value?.memory?.available ?? 0)
  if (t > 0 && a > 0 && t > a) return `${((t - a) / 1024 / 1024 / 1024).toFixed(1)} GB`
  return `${memPercent.value.toFixed(0)}%`
})

const totalConn = computed(() => Number(sys.value?.connection?.total ?? sys.value?.connect_num ?? 0))
const tcpConn = computed(() => Number(sys.value?.connection?.tcp ?? sys.value?.connect_tcp ?? 0))
const udpConn = computed(() => Number(sys.value?.connection?.udp ?? sys.value?.connect_udp ?? 0))

const dlRate = computed(() => formatRate(sys.value?.network?.down ?? sys.value?.down_rate ?? 0, true))
const ulRate = computed(() => formatRate(sys.value?.network?.up ?? sys.value?.up_rate ?? 0, true))
const totalDownload = computed(() => {
  const d = Number(sys.value?.network?.total_down ?? sys.value?.total_download ?? 0)
  return d > 1024 * 1024 * 1024 * 10 ? formatBytes(d) : `${d.toFixed(1)} GB`
})
const totalUpload = computed(() => {
  const u = Number(sys.value?.network?.total_up ?? sys.value?.total_upload ?? 0)
  return u > 1024 * 1024 * 1024 * 10 ? formatBytes(u) : `${u.toFixed(1)} TB`
})
const uptimeHuman = computed(() => {
  const sec = Number(sys.value?.uptime ?? 0)
  if (sec <= 0) return '—'
  const days = Math.floor(sec / 86400)
  const hrs = Math.floor((sec % 86400) / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  if (days > 0) return `${days} 天 ${hrs} 小时`
  if (hrs > 0) return `${hrs} 小时 ${mins} 分`
  return `${mins} 分钟`
})

const clientsSummary = computed(() => {
  const cs = overview.value?.clients_summary || {}
  return { total: Number(cs.total || 0), wired: Number(cs.wired || 0), wireless: Number(cs.wireless || 0) }
})

const interfaceList = computed(() => {
  const raw = overview.value?.interfaces
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []
  return arr.map((x: any) => ({
    name: x.interface || x.name || '—',
    ifaceType: String(x.interface || '').toLowerCase().includes('wan') ? 'WAN' : 'LAN',
    connectType: x.connect_type || x.proto || '已连接',
    addr: x.addr || x.ip_addr || '—',
    down: formatRate(x.download_rate ?? x.down ?? 0, true),
    up: formatRate(x.upload_rate ?? x.up ?? 0, true),
  }))
})

const topClients = computed(() => {
  const arr = Array.isArray(overview.value?.top_clients) ? overview.value.top_clients : []
  return arr.slice(0, 5).map((x: any) => ({
    name: x.name || x.ip || '—',
    ip: x.ip || x.raw?.ip_addr || '',
    mac: x.mac || '',
    down: formatRate(x.raw?.download_rate ?? x.raw?.down ?? 0, true),
    up: formatRate(x.raw?.upload_rate ?? x.raw?.up ?? 0, true),
  }))
})

const protocolList = computed(() => {
  const raw = overview.value?.protocols
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []
  const items = arr.map((x: any) => ({ name: x.appname || x.name || x.proto || '其他', raw: Number(x.total ?? x.download ?? x.up ?? 0) }))
  const max = Math.max(1, ...items.map((i: any) => i.raw))
  return items.map((i: any) => ({
    name: i.name,
    value: i.raw > 1024 * 1024 ? formatBytes(i.raw) : `${i.raw.toFixed(1)} GB`,
    pct: Math.max(4, Math.round((i.raw / max) * 100)),
  }))
})

const recentLogs = computed(() => {
  const raw = overview.value?.notices
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []
  return arr.slice(0, 5).map((x: any) => ({
    time: x.timestamp ? dayjs.unix(Number(x.timestamp)).format('YYYY/M/D HH:mm:ss') : x.add_time || '—',
    content: x.content || x.log || JSON.stringify(x),
  }))
})

function extractSeries(raw: any, fallbackVal: number) {
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.results) ? raw.results : Array.isArray(raw?.data) ? raw.data : []
  if (arr.length === 0) {
    return { x: ['—'], y: [fallbackVal] }
  }
  const sorted = [...arr].sort((a, b) => Number(a.time || a.timestamp || 0) - Number(b.time || b.timestamp || 0))
  return {
    x: sorted.map((pt: any) =>
      pt.time || pt.timestamp ? dayjs.unix(Number(pt.time || pt.timestamp)).format('HH:mm') : ''
    ),
    y: sorted.map((pt: any) => Number(pt.value ?? pt.used ?? pt.avg ?? 0)),
  }
}

function makeLineOpt(raw: any, color: string, fallback: number) {
  const s = extractSeries(raw, fallback)
  return {
    grid: { left: 8, right: 8, top: 8, bottom: 8, containLabel: false },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', show: false, data: s.x },
    yAxis: { type: 'value', show: false },
    series: [
      {
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: s.y,
        lineStyle: { color, width: 2 },
        areaStyle: { color, opacity: 0.16 },
      },
    ],
  }
}

const cpuChartOpt = computed(() => makeLineOpt(overview.value?.resources?.cpu, '#1677ff', cpuPercent.value))
const memChartOpt = computed(() => makeLineOpt(overview.value?.resources?.memory, '#22c55e', memPercent.value))
const tempChartOpt = computed(() => makeLineOpt(overview.value?.resources?.temp, '#f59e0b', Number(cpuTemp.value) || 45))

function formatTime(t: string) {
  if (!t) return ''
  return dayjs(t).format('HH:mm:ss')
}

watch(
  () => [store.activeRouterId, store.refreshInterval, store.pauseRefresh],
  () => {
    loadData()
    startPolling()
  }
)

onMounted(() => {
  loadData()
  startPolling()
})

onBeforeUnmount(() => {
  stopPolling()
})
</script>
