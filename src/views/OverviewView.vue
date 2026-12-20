<template>
  <div>
    <!-- Sticky Page Header matching original .page-header -->
    <div class="page-header">
      <div style="min-width: 0; flex: 1">
        <h1 class="page-title">概览</h1>
        <p class="page-desc">
          <span
            style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px"
            :style="{ background: overview?.online ? '#22c55e' : '#ef4444' }"
          />
          <span>{{ overview?.online ? '在线' : '离线' }}</span>
          <span v-if="sys.hostname"> · {{ sys.hostname }}</span>
          <span v-else-if="store.activeRouter?.name"> · {{ store.activeRouter.name }}</span>
          <span v-if="verText"> · {{ verText }}</span>
          <span v-if="overview?.updated_at"> · 更新于 {{ formatTime(overview.updated_at) }}</span>
        </p>
      </div>
      <div class="page-actions">
        <a-button size="small" :loading="checkingHealth" @click="runHealthCheck">快速体检</a-button>
        <a-button size="small" @click="router.push('/wall')">只读大屏</a-button>
        <a-button size="small" @click="store.setPauseRefresh(!store.pauseRefresh)">
          {{ store.pauseRefresh ? '恢复' : '暂停' }}
        </a-button>
        <a-button type="primary" size="small" :loading="loading" @click="loadData">刷新</a-button>
      </div>
    </div>

    <a-alert
      v-if="!store.activeRouterId"
      type="info"
      show-icon
      message="还没有添加路由器"
      description="你可以添加直连爱快路由器（v4 Token），或前往「跨网 Agent」生成一次性配对令牌让分支路由器主动连入。"
      style="margin-bottom: 14px; border-radius: 14px"
    >
      <template #action>
        <a-space>
          <a-button size="small" type="primary" @click="router.push('/settings?tab=routers')">添加路由器</a-button>
          <a-button size="small" @click="router.push('/agents')">跨网 Agent</a-button>
        </a-space>
      </template>
    </a-alert>

    <!-- 1. 2x2 Core KPI Grid (exact original layout) -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="kpi-top">
          <span>CPU 使用率</span>
          <span style="display: inline-flex; align-items: center; gap: 8px">
            <span>{{ cpuCores }} 核 · {{ cpuFreq || '—' }}</span>
            <DashboardOutlined style="font-size: 14px; color: var(--ui-text-dimmed)" />
          </span>
        </div>
        <div class="kpi-number tabular-nums">{{ cpuPercent.toFixed(1) }}%</div>
        <a-progress :percent="Math.min(100, Math.max(0, cpuPercent))" :show-info="false" size="small" stroke-color="#0066ff" />
        <div class="kpi-hint">CPU 温度 {{ cpuTemp }}°C · 运行 {{ uptimeHuman }}</div>
      </div>

      <div class="stat-card">
        <div class="kpi-top">
          <span>内存</span>
          <span style="display: inline-flex; align-items: center; gap: 8px">
            <span>{{ memUsedHuman }} / {{ memTotalHuman }}</span>
            <DatabaseOutlined style="font-size: 14px; color: var(--ui-text-dimmed)" />
          </span>
        </div>
        <div class="kpi-number tabular-nums">{{ memPercent.toFixed(0) }}%</div>
        <a-progress :percent="Math.min(100, Math.max(0, memPercent))" :show-info="false" size="small" stroke-color="#0066ff" />
        <div class="kpi-hint">路由体检健康分 {{ healthScore >= 0 ? `${healthScore} / 100` : '未体检' }}</div>
      </div>

      <div class="stat-card">
        <div class="kpi-top">
          <span>在线终端</span>
          <LaptopOutlined style="font-size: 14px; color: var(--ui-text-dimmed)" />
        </div>
        <div class="kpi-number tabular-nums" style="color: var(--ui-success)">{{ clientsSummary.total }}</div>
        <div class="kpi-hint">有线 {{ clientsSummary.wired }} · 无线 {{ clientsSummary.wireless }}</div>
      </div>

      <div class="stat-card">
        <div class="kpi-top">
          <span>连接数</span>
          <ApiOutlined style="font-size: 14px; color: var(--ui-text-dimmed)" />
        </div>
        <div class="kpi-number tabular-nums">{{ totalConn }}</div>
        <div class="kpi-hint">TCP {{ tcpConn }} · UDP {{ udpConn }} · 异常告警 {{ healthAbnormal }} 项</div>
      </div>
    </div>

    <!-- 2. Row 2: 4-Column Grid (Realtime Rate + CPU + Mem + Temp 1h Charts) matching original -->
    <div class="overview-4col">
      <!-- Col 1: Realtime Rate Card -->
      <div class="overview-section-card" style="margin: 0; display: flex; flex-direction: column; justify-content: space-between">
        <div>
          <div class="panel-title">
            <span>实时速率</span>
            <span style="font-size: 12px; font-weight: 400; color: var(--ui-text-muted)">{{ dlRate }} ↓ / {{ ulRate }} ↑</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px">
            <div class="overview-pill-row">
              <span style="font-size: 12.5px; color: var(--ui-text-muted)">↓ 下行</span>
              <strong class="tabular-nums" style="font-size: 16px; color: var(--ui-text-highlighted)">{{ dlRate }}</strong>
            </div>
            <div class="overview-pill-row">
              <span style="font-size: 12.5px; color: var(--ui-text-muted)">↑ 上行</span>
              <strong class="tabular-nums" style="font-size: 16px; color: var(--ui-text-highlighted)">{{ ulRate }}</strong>
            </div>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; font-size: 12px">
          <div>
            <div style="color: var(--ui-text-muted)">累计下行</div>
            <div class="tabular-nums" style="font-weight: 600; color: var(--ui-text-highlighted)">{{ totalDownload }}</div>
          </div>
          <div>
            <div style="color: var(--ui-text-muted)">累计上行</div>
            <div class="tabular-nums" style="font-weight: 600; color: var(--ui-text-highlighted)">{{ totalUpload }}</div>
          </div>
          <div>
            <div style="color: var(--ui-text-muted)">运行时长</div>
            <div style="font-weight: 600; color: var(--ui-text-highlighted)">{{ uptimeHuman }}</div>
          </div>
          <div>
            <div style="color: var(--ui-text-muted)">CPU 温度</div>
            <div class="tabular-nums" style="font-weight: 600; color: var(--ui-text-highlighted)">{{ cpuTemp }}°C</div>
          </div>
        </div>
      </div>

      <!-- Col 2: CPU (1h) -->
      <div class="overview-section-card" style="margin: 0">
        <div class="panel-title">
          <span>CPU（1 小时）</span>
          <span class="tabular-nums" style="font-size: 13px">{{ cpuPercent.toFixed(1) }}%</span>
        </div>
        <TrendChart :height="122" :dark="store.darkMode" :option="cpuChartOpt" />
      </div>

      <!-- Col 3: Memory (1h) -->
      <div class="overview-section-card" style="margin: 0">
        <div class="panel-title">
          <span>内存（1 小时）</span>
          <span class="tabular-nums" style="font-size: 13px">{{ memPercent.toFixed(0) }}%</span>
        </div>
        <TrendChart :height="122" :dark="store.darkMode" :option="memChartOpt" />
      </div>

      <!-- Col 4: Temp (1h) -->
      <div class="overview-section-card" style="margin: 0">
        <div class="panel-title">
          <span>温度（1 小时）</span>
          <span class="tabular-nums" style="font-size: 13px">{{ cpuTemp }}°C</span>
        </div>
        <TrendChart :height="122" :dark="store.darkMode" :option="tempChartOpt" />
      </div>
    </div>

    <!-- 3. Interface Status 2x2 Cards (clickable for detail drawer) -->
    <div class="overview-section-card">
      <div class="panel-title">
        <span>接口状态</span>
        <a class="section-link" @click="router.push('/network')">详情 →</a>
      </div>
      <a-empty v-if="interfaceList.length === 0" description="暂无接口数据" />
      <div v-else class="overview-2col">
        <div
          v-for="it in interfaceList"
          :key="it.name"
          class="overview-pill-row"
          style="flex-direction: column; align-items: stretch; gap: 5px; cursor: pointer; transition: border-color 0.15s"
          @click="openIfaceDrawer(it)"
        >
          <div style="display: flex; justify-content: space-between; align-items: center">
            <div style="display: flex; align-items: center; gap: 6px">
              <span style="width: 7px; height: 7px; border-radius: 50%; background: #22c55e" />
              <strong style="font-size: 13.5px; color: var(--ui-text-highlighted)">{{ it.name }}</strong>
              <a-tag :color="it.ifaceType === 'WAN' ? 'blue' : 'green'" style="margin: 0; font-size: 10.5px; line-height: 18px">{{ it.ifaceType }}</a-tag>
            </div>
            <span style="font-size: 12px; color: var(--ui-text-muted)">{{ it.connectType }}</span>
          </div>
          <div class="tabular-nums" style="font-size: 12px; color: var(--ui-text-muted)">{{ it.addr }}</div>
          <div style="display: flex; justify-content: space-between; font-size: 12px" class="tabular-nums">
            <span style="color: var(--ui-text)">↓ {{ it.down }}</span>
            <span style="color: var(--ui-text)">↑ {{ it.up }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 4. Bottom Symmetric 2-Column Cards (Top Clients + Protocols) -->
    <div class="overview-2col" style="margin-bottom: 10px">
      <div class="overview-section-card" style="margin: 0; display: flex; flex-direction: column; justify-content: space-between">
        <div>
          <div class="panel-title">
            <span>终端流量 Top</span>
            <a class="section-link" @click="router.push('/clients')">全部 →</a>
          </div>
          <a-empty v-if="topClients.length === 0" description="暂无在线终端" />
          <div
            v-for="c in topClients"
            :key="c.ip + c.mac"
            style="display: flex; justify-content: space-between; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--ui-border-card)"
          >
            <div style="min-width: 0">
              <div style="font-weight: 500; font-size: 13px; color: var(--ui-text-highlighted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ c.name }}</div>
              <div class="tabular-nums" style="font-size: 11.5px; color: var(--ui-text-muted)">{{ c.ip }}</div>
            </div>
            <div class="tabular-nums" style="font-size: 12px; text-align: right">
              <div>↓ {{ c.down }}</div>
              <div>↑ {{ c.up }}</div>
            </div>
          </div>
        </div>
        <div style="padding-top: 8px; font-size: 12px; color: var(--ui-text-muted)">
          当前在线 {{ clientsSummary.total }} 台
        </div>
      </div>

      <div class="overview-section-card" style="margin: 0">
        <div class="panel-title">
          <span>协议流量分布</span>
          <span style="font-size: 12px; font-weight: 400; color: var(--ui-text-muted)">累计</span>
        </div>
        <a-empty v-if="protocolList.length === 0" description="暂无协议流量" />
        <div v-for="p in protocolList.slice(0, 6)" :key="p.name" style="margin-bottom: 9px">
          <div style="display: flex; justify-content: space-between; font-size: 12.5px; margin-bottom: 4px">
            <span style="color: var(--ui-text)">{{ p.name }}</span>
            <span class="tabular-nums" style="color: var(--ui-text-muted)">{{ p.value }}</span>
          </div>
          <a-progress :percent="p.pct" :show-info="false" size="small" stroke-color="#0066ff" />
        </div>
      </div>
    </div>

    <!-- 5. Recent System Logs -->
    <div class="overview-section-card">
      <div class="panel-title">
        <span>最近系统日志</span>
        <a class="section-link" @click="router.push('/ops?tab=logs')">日志 →</a>
      </div>
      <a-empty v-if="recentLogs.length === 0" description="暂无日志" />
      <div
        v-for="(lg, i) in recentLogs"
        :key="i"
        style="display: flex; gap: 14px; padding: 6px 0; border-bottom: 1px solid var(--ui-border-card); font-size: 12.5px"
      >
        <span class="tabular-nums" style="color: var(--ui-text-muted); white-space: nowrap">{{ lg.time }}</span>
        <span style="color: var(--ui-text)">{{ lg.content }}</span>
      </div>
    </div>

    <!-- Interface Detail Drawer -->
    <a-drawer v-model:open="ifaceDrawerOpen" :title="`接口详情：${selectedIface?.name || ''}`" placement="right" :width="420">
      <a-descriptions v-if="selectedIface" bordered size="small" :column="1">
        <a-descriptions-item label="接口名称">{{ selectedIface.name }}</a-descriptions-item>
        <a-descriptions-item label="接口类型">{{ selectedIface.ifaceType }}</a-descriptions-item>
        <a-descriptions-item label="连接状态">{{ selectedIface.connectType }}</a-descriptions-item>
        <a-descriptions-item label="IP / 掩码">{{ selectedIface.addr }}</a-descriptions-item>
        <a-descriptions-item label="网关">{{ selectedIface.gateway || '—' }}</a-descriptions-item>
        <a-descriptions-item label="实时下行">{{ selectedIface.down }}</a-descriptions-item>
        <a-descriptions-item label="实时上行">{{ selectedIface.up }}</a-descriptions-item>
        <a-descriptions-item label="累计下行">{{ selectedIface.totalDown }}</a-descriptions-item>
        <a-descriptions-item label="累计上行">{{ selectedIface.totalUp }}</a-descriptions-item>
        <a-descriptions-item label="连接数">{{ selectedIface.connectNum }}</a-descriptions-item>
      </a-descriptions>
      <div style="margin-top: 16px; text-align: right">
        <a-button type="primary" @click="ifaceDrawerOpen = false; router.push('/network')">前往网络配置</a-button>
      </div>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { ApiOutlined, DashboardOutlined, DatabaseOutlined, LaptopOutlined } from '@ant-design/icons-vue'
import { api, formatBytes, formatRate, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import TrendChart from '@/components/TrendChart.vue'

const store = useAppStore()
const router = useRouter()

const loading = ref(false)
const checkingHealth = ref(false)
const overview = ref<any>(null)
const ifaceDrawerOpen = ref(false)
const selectedIface = ref<any>(null)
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

function openIfaceDrawer(it: any) {
  selectedIface.value = it
  ifaceDrawerOpen.value = true
}

const healthScore = computed(() => Number(overview.value?.health_score?.score ?? -1))
const healthAbnormal = computed(() => Number(overview.value?.health_score?.abnormal_count ?? 0))

function startPolling() {
  stopPolling()
  stopSSE()
  if (store.pauseRefresh.valueOf() || !store.activeRouterId) return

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

const sys = computed(() => {
  const raw = overview.value?.system
  if (!raw) return {}
  const base = Array.isArray(raw) ? raw[0] : raw?.data ? (Array.isArray(raw.data) ? raw.data[0] : raw.data) : raw
  if (base?.sysinfo && typeof base.sysinfo === 'object') return base.sysinfo
  return base || {}
})

const verText = computed(() => {
  const v = sys.value?.verinfo
  if (!v) return ''
  if (typeof v === 'string') return v
  return v.verstring || v.version || ''
})

function parsePct(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number.parseFloat(v.replace('%', '').trim())
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

function avgNum(v: unknown): number {
  if (Array.isArray(v)) {
    const nums = v.map((x) => Number.parseFloat(String(x ?? '').replace('%', '').trim())).filter((n) => Number.isFinite(n))
    if (nums.length === 0) return 0
    return nums.reduce((a, b) => a + b, 0) / nums.length
  }
  const n = Number.parseFloat(String(v ?? '').replace('%', '').trim())
  return Number.isFinite(n) ? n : 0
}

const cpuPercent = computed(() => {
  if (Array.isArray(sys.value?.cpu)) return Number(avgNum(sys.value.cpu).toFixed(1))
  const v = Number(sys.value?.cpu?.used ?? sys.value?.cpu?.percent ?? sys.value?.cpu_percent ?? 0)
  return Number.isFinite(v) ? v : 0
})
const cpuCores = computed(() => {
  if (Array.isArray(sys.value?.cpu)) return sys.value.cpu.length
  return sys.value?.cpu?.cores ?? sys.value?.cpu_num ?? '—'
})
const cpuFreq = computed(() => {
  if (Array.isArray(sys.value?.freq) && sys.value.freq.length > 0) {
    const mhz = avgNum(sys.value.freq)
    if (mhz > 0) return `${(mhz / 1000).toFixed(1)} GHz`
  }
  const f = Number(sys.value?.cpu?.frequency ?? sys.value?.cpu_freq ?? 0)
  return f > 0 ? `${(f / 1000).toFixed(1)} GHz` : ''
})
const cpuTemp = computed(() => {
  if (Array.isArray(sys.value?.cputemp) && sys.value.cputemp.length > 0) {
    const t = avgNum(sys.value.cputemp)
    if (t > 0) return Math.round(t)
  }
  const t = Number(sys.value?.cputemp?.now ?? sys.value?.cpu_temp ?? 0)
  return t > 0 ? t : '—'
})

const memPercent = computed(() => {
  const mem = sys.value?.memory
  if (!mem) return 0
  if (mem.percent !== undefined) {
    const p = parsePct(mem.percent)
    if (p > 0 && p <= 100) return p
  }
  if (mem.used !== undefined) {
    const p = parsePct(mem.used)
    if (p > 0 && p <= 100) return p
  }
  const total = Number(mem.total ?? 0)
  const avail = Number(mem.available ?? 0)
  if (total > 0 && avail >= 0) return ((total - avail) / total) * 100
  return 0
})
const memTotalHuman = computed(() => {
  const t = Number(sys.value?.memory?.total ?? 0)
  if (!Number.isFinite(t) || t <= 0) return '—'
  if (t > 1024 * 1024 * 1024) return formatBytes(t)
  if (t > 1024 * 1024) return formatBytes(t * 1024)
  return `${(t / 1024).toFixed(1)} GB`
})
const memUsedHuman = computed(() => {
  const total = Number(sys.value?.memory?.total ?? 0)
  const avail = Number(sys.value?.memory?.available ?? 0)
  const pct = memPercent.value
  if (total > 0 && avail > 0 && total > avail) {
    const diff = total - avail
    // iKuai v4 sysinfo.memory reports total/available in KB (e.g. 24398660 KB = 23.3 GB).
    const bytes = diff > 1024 * 1024 ? diff * 1024 : diff
    return formatBytes(bytes)
  }
  if (total > 0 && total <= 1024 * 1024 && pct > 0) {
    const usedGB = (total * (pct / 100)) / 1024
    return `${usedGB.toFixed(1)} GB`
  }
  return `${pct.toFixed(0)}%`
})

const totalConn = computed(() => Number(sys.value?.stream?.connect_num ?? sys.value?.connection?.total ?? sys.value?.connect_num ?? 0))
const tcpConn = computed(() => Number(sys.value?.stream?.tcp_connect_num ?? sys.value?.connection?.tcp ?? sys.value?.connect_tcp ?? 0))
const udpConn = computed(() => Number(sys.value?.stream?.udp_connect_num ?? sys.value?.connection?.udp ?? sys.value?.connect_udp ?? 0))

const dlRate = computed(() => {
  if (sys.value?.stream?.download !== undefined) return formatRate(sys.value.stream.download, false)
  return formatRate(sys.value?.network?.down ?? sys.value?.down_rate ?? 0, true)
})
const ulRate = computed(() => {
  if (sys.value?.stream?.upload !== undefined) return formatRate(sys.value.stream.upload, false)
  return formatRate(sys.value?.network?.up ?? sys.value?.up_rate ?? 0, true)
})
const totalDownload = computed(() => {
  if (sys.value?.stream?.total_down !== undefined) return formatBytes(Number(sys.value.stream.total_down))
  const d = Number(sys.value?.network?.total_down ?? sys.value?.total_download ?? 0)
  return d > 1024 * 1024 * 1024 * 10 ? formatBytes(d) : `${d.toFixed(1)} GB`
})
const totalUpload = computed(() => {
  if (sys.value?.stream?.total_up !== undefined) return formatBytes(Number(sys.value.stream.total_up))
  const u = Number(sys.value?.network?.total_up ?? sys.value?.total_upload ?? 0)
  return u > 1024 * 1024 * 1024 * 10 ? formatBytes(u) : `${u.toFixed(1)} TB`
})
const uptimeHuman = computed(() => {
  const raw = sys.value?.uptime
  if (typeof raw === 'string' && raw.trim() && !/^\d+(\.\d+)?$/.test(raw.trim())) {
    return raw.trim()
  }
  const sec = Number(raw ?? 0)
  if (!Number.isFinite(sec) || sec <= 0) return '—'
  const days = Math.floor(sec / 86400)
  const hrs = Math.floor((sec % 86400) / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  if (days > 0) return `${days} 天 ${hrs} 小时`
  if (hrs > 0) return `${hrs} 小时 ${mins} 分`
  return `${mins} 分钟`
})

const clientsSummary = computed(() => {
  const ou = sys.value?.online_user
  if (ou && typeof ou === 'object') {
    return {
      total: Number(ou.count || 0),
      wired: Number(ou.count_wired || 0),
      wireless: Number(ou.count_wireless || 0),
    }
  }
  const cs = overview.value?.clients_summary || {}
  return { total: Number(cs.total || 0), wired: Number(cs.wired || 0), wireless: Number(cs.wireless || 0) }
})

const interfaceList = computed(() => {
  const ifBox = overview.value?.interfaces || {}
  const wans = unwrapList(ifBox.wans)
  const lans = unwrapList(ifBox.lans)
  const liveIfaces: any[] = []

  for (const l of lans) {
    liveIfaces.push({
      name: String(l.tagname || l.name || 'lan1').toUpperCase(),
      ifaceType: 'LAN',
      connectType: l.linkmode === 4 ? '已连接' : '静态',
      addr: l.ip_mask || l.ip_addr || '—',
      gateway: '',
      down: '0 B/s',
      up: '0 B/s',
      totalDown: '—',
      totalUp: '—',
      connectNum: totalConn.value,
    })
  }
  for (const w of wans) {
    const isPppoe = Number(w.internet) === 2 || Number(w.pppoe_status) > 0
    const isDhcp = Number(w.internet) === 1 || Number(w.dhcp_status) > 0
    const connectType = isPppoe ? 'PPPOE' : isDhcp ? 'DHCP' : w.ip_mask ? '静态' : '已连接'
    const addr = w.pppoe_ip_addr || w.dhcp_ip_addr || w.ip_mask || '—'
    liveIfaces.push({
      name: String(w.tagname || w.name || 'wan1').toUpperCase(),
      ifaceType: 'WAN',
      connectType,
      addr: addr.includes('/') || addr === '—' ? addr : `${addr}/255.255.255.255`,
      gateway: w.pppoe_gateway || w.dhcp_gateway || w.gateway || '',
      down: '0 B/s',
      up: '0 B/s',
      totalDown: '—',
      totalUp: '—',
      connectNum: 0,
    })
  }

  if (liveIfaces.length > 0) return liveIfaces

  const arr = unwrapList(ifBox)
  return arr.map((x: any) => {
    const key = String(x.type || x.interface || x.name || '').toLowerCase()
    const isWan = key.includes('wan')
    return {
      name: x.interface || x.name || '—',
      ifaceType: isWan ? 'WAN' : 'LAN',
      connectType: x.connect_type || x.proto || (isWan ? 'PPPOE' : '已连接'),
      addr: x.addr || x.ip_addr || '—',
      gateway: x.gateway || '',
      down: formatRate(x.download_rate ?? x.down ?? 0, true),
      up: formatRate(x.upload_rate ?? x.up ?? 0, true),
      totalDown: x.total_down ? formatBytes(x.total_down) : '—',
      totalUp: x.total_up ? formatBytes(x.total_up) : '—',
      connectNum: Number(x.connect_num ?? x.connections ?? 0),
    }
  })
})

const topClients = computed(() => {
  const arr = Array.isArray(overview.value?.top_clients) ? overview.value.top_clients : []
  return arr.slice(0, 5).map((x: any) => ({
    name: x.name || x.ip || '—',
    ip: x.ip || x.raw?.ip_addr || '',
    mac: x.mac || '',
    down: formatRate(x.raw?.download_rate ?? x.raw?.download ?? x.raw?.down ?? 0, true),
    up: formatRate(x.raw?.upload_rate ?? x.raw?.upload ?? x.raw?.up ?? 0, true),
  }))
})

const protocolList = computed(() => {
  const arr = unwrapList(overview.value?.protocols)
  const items = arr.map((x: any) => ({
    name: x.proto_name || x.appname || x.name || x.proto || '其他',
    raw: Number(x.total ?? x.download ?? x.up ?? 0),
  }))
  const max = Math.max(1, ...items.map((i: any) => i.raw))
  return items.map((i: any) => ({
    name: i.name,
    value: formatBytes(i.raw),
    pct: Math.max(4, Math.round((i.raw / max) * 100)),
  }))
})

const recentLogs = computed(() => {
  const arr = unwrapList(overview.value?.notices)
  return arr.slice(0, 5).map((x: any) => ({
    time: x.timestamp ? dayjs.unix(Number(x.timestamp)).format('YYYY/M/D HH:mm:ss') : x.time || x.add_time || '—',
    content: x.content || x.log || JSON.stringify(x),
  }))
})

function extractSeries(raw: any, fallbackVal: number): number[] {
  if (!raw) return []
  // iKuai v4 returns { cpu: [{cpu, timestamp}] }, { memory: [{memory_use, timestamp}] }, { temp: { cputemp1: [{cputemp1, timestamp}] } }.
  let list: any[] = []
  if (Array.isArray(raw?.cpu)) list = raw.cpu
  else if (Array.isArray(raw?.memory)) list = raw.memory
  else if (Array.isArray(raw?.cputemp1)) list = raw.cputemp1
  else {
    const unwrapped = unwrapList(raw)
    if (unwrapped.length > 0) list = unwrapped
  }
  const values = list
    .map((x: any) => {
      if (typeof x === 'number') return x
      const v = x?.cpu ?? x?.memory_use ?? x?.cputemp1 ?? x?.value ?? x?.avg ?? x?.percent
      return Number(v)
    })
    .filter((n: number) => Number.isFinite(n))
  if (values.length >= 2) return values.slice(-36)
  if (values.length === 1) return Array.from({ length: 12 }, () => values[0])
  if (fallbackVal > 0) return Array.from({ length: 12 }, () => fallbackVal)
  return []
}

function buildAreaOption(color: string, data: number[]) {
  return {
    grid: { left: 2, right: 2, top: 10, bottom: 4 },
    xAxis: {
      type: 'category',
      show: false,
      boundaryGap: false,
      data: data.map((_, i) => String(i)),
    },
    yAxis: {
      type: 'value',
      show: false,
      scale: true,
    },
    tooltip: { trigger: 'axis', appendToBody: true },
    series: [
      {
        type: 'line',
        data,
        smooth: false,
        showSymbol: false,
        lineStyle: { width: 1.8, color },
        areaStyle: { color: `${color}22` },
      },
    ],
  }
}

const cpuSeries = computed(() => extractSeries(overview.value?.resources?.cpu, cpuPercent.value))
const memSeries = computed(() => extractSeries(overview.value?.resources?.memory, memPercent.value))
const tempBase = computed(() => (typeof cpuTemp.value === 'number' ? cpuTemp.value : 0))
const tempSeries = computed(() => extractSeries(overview.value?.resources?.temp, tempBase.value))

const cpuChartOpt = computed(() => buildAreaOption('#2b7fff', cpuSeries.value))
const memChartOpt = computed(() => buildAreaOption('#3b82f6', memSeries.value))
const tempChartOpt = computed(() => buildAreaOption('#f59e0b', tempSeries.value))

function formatTime(t: string) {
  return dayjs(t).format('HH:mm:ss')
}

watch(
  () => store.activeRouterId,
  () => {
    loadData()
    startPolling()
  }
)

watch(
  () => store.pauseRefresh,
  () => startPolling()
)

onMounted(() => {
  document.title = '概览 · iKuai 路由器管理'
  loadData()
  startPolling()
})

onBeforeUnmount(() => stopPolling())
</script>
