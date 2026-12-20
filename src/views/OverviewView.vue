<template>
  <div style="display: flex; flex-direction: column; gap: 12px">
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
        <a-button size="small" @click="store.openCopilotWithPrompt('请帮我体检并分析当前路由器的 CPU/内存/接口流量与在线终端')">问 AI</a-button>
        <a-button size="small" @click="trendRange = trendRange === 'hour' ? 'day' : 'hour'">
          趋势：{{ trendRange === 'hour' ? '1 小时' : '24 小时' }}
        </a-button>
        <a-button size="small" :loading="checkingHealth" @click="runHealthCheck">快速体检</a-button>
        <a-button size="small" @click="router.push('/wall')">只读大屏</a-button>
        <a-button size="small" @click="store.setPauseRefresh(!store.pauseRefresh)">
          {{ store.pauseRefresh ? '恢复' : '暂停' }}
        </a-button>
        <a-button type="primary" size="small" :loading="loading" @click="loadData">刷新</a-button>
      </div>
    </div>

    <!-- Fleet Multi-Router Health Strip -->
    <div v-if="store.routers.length > 0" class="fleet-strip-grid">
      <div
        v-for="rt in store.routers"
        :key="rt.name"
        class="fleet-strip-card"
        :style="rt.name === store.activeRouterId ? { borderColor: 'var(--ui-primary)', background: 'var(--ui-primary-soft)' } : undefined"
        @click="onSelectFleetRouter(rt.name)"
      >
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px">
          <div style="display: flex; align-items: center; gap: 6px; min-width: 0">
            <span class="live-dot" :class="{ offline: rt.last_status === 'offline' }" />
            <strong style="font-size: 13px; color: var(--ui-text-highlighted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
              {{ rt.comment || rt.name }}
            </strong>
          </div>
          <a-tag :color="rt.mode === 'agent' ? 'purple' : 'blue'" style="margin: 0; font-size: 10px">
            {{ rt.mode === 'agent' ? 'Agent' : '直连' }}
          </a-tag>
        </div>
        <div class="tabular-nums" style="margin-top: 6px; display: flex; justify-content: space-between; font-size: 11.5px; color: var(--ui-text-muted)">
          <span>{{ rt.router_version || 'iKuai v4' }}</span>
          <span>{{ rt.last_latency > 0 ? `${rt.last_latency} ms` : (rt.base_url || '已接入') }}</span>
        </div>
      </div>
      <div class="fleet-strip-card" style="display: flex; align-items: center; justify-content: center; border-style: dashed; color: var(--ui-primary); font-weight: 600; font-size: 13px" @click="store.onboardingOpen = true">
        + 接入新路由
      </div>
    </div>

    <a-alert
      v-if="!store.activeRouterId"
      type="info"
      show-icon
      message="还没有添加路由器"
      description="你可以使用三步向导快速接入直连爱快路由器（v4 Token + Web 凭据），或前往「跨网 Agent」生成一次性配对令牌让分支路由器主动连入。"
      style="border-radius: 12px"
    >
      <template #action>
        <a-space>
          <a-button size="small" type="primary" @click="store.onboardingOpen = true">三步接入向导</a-button>
          <a-button size="small" @click="router.push('/agents')">跨网 Agent</a-button>
        </a-space>
      </template>
    </a-alert>

    <!-- Proactive Health & Anomaly Alert Strip -->
    <div v-if="activeAlerts.length > 0" style="display: flex; flex-direction: column; gap: 8px">
      <a-alert
        v-for="al in activeAlerts"
        :key="al.key"
        :type="al.level"
        show-icon
        :message="al.title"
        :description="al.desc"
        style="border-radius: 10px"
      >
        <template #action>
          <a-button v-if="al.actionType === 'ai'" size="small" @click="store.openCopilotWithPrompt(al.aiPrompt || al.title)">
            问 AI 排障
          </a-button>
          <a-button v-else-if="al.route" size="small" @click="router.push(al.route)">{{ al.actionLabel || '立即处理' }}</a-button>
        </template>
      </a-alert>
    </div>

    <!-- Proactive Health & Anomaly Alert Strip -->
    <div v-if="activeAlerts.length > 0" style="display: flex; flex-direction: column; gap: 8px">
      <a-alert
        v-for="al in activeAlerts"
        :key="al.key"
        :type="al.level"
        show-icon
        :message="al.title"
        :description="al.desc"
        style="border-radius: 10px"
      >
        <template #action>
          <a-button v-if="al.actionType === 'ai'" size="small" @click="store.openCopilotWithPrompt(al.aiPrompt || al.title)">
            问 AI 排障
          </a-button>
          <a-button v-else-if="al.route" size="small" @click="router.push(al.route)">{{ al.actionLabel || '立即处理' }}</a-button>
        </template>
      </a-alert>
    </div>

    <!-- 1. Row 1: 4 KPI Cards in ONE single horizontal row at >=1280px (exact original layout) -->
    <div class="stat-grid">
      <div class="stat-card">
        <div>
          <div class="kpi-top">
            <span>CPU 使用率</span>
            <DashboardOutlined style="font-size: 14px; color: var(--ui-text-muted)" />
          </div>
          <div class="kpi-number tabular-nums">{{ cpuPercent.toFixed(1) }}%</div>
          <div style="height: 6px; border-radius: 9999px; background: var(--ui-bg-elevated); overflow: hidden">
            <div
              :style="{
                width: `${Math.min(100, Math.max(0, cpuPercent))}%`,
                height: '100%',
                borderRadius: '9999px',
                background: 'var(--ui-primary)',
              }"
            />
          </div>
        </div>
        <div class="kpi-hint" style="margin-top: 0">{{ cpuCores }} 核 · {{ cpuFreq || '—' }}</div>
      </div>

      <div class="stat-card">
        <div>
          <div class="kpi-top">
            <span>内存</span>
            <DatabaseOutlined style="font-size: 14px; color: var(--ui-text-muted)" />
          </div>
          <div class="kpi-number tabular-nums">{{ memPercent.toFixed(0) }}%</div>
          <div style="height: 6px; border-radius: 9999px; background: var(--ui-bg-elevated); overflow: hidden">
            <div
              :style="{
                width: `${Math.min(100, Math.max(0, memPercent))}%`,
                height: '100%',
                borderRadius: '9999px',
                background: 'var(--ui-primary)',
              }"
            />
          </div>
        </div>
        <div class="kpi-hint" style="margin-top: 0">{{ memUsedHuman }} / {{ memTotalHuman }}</div>
      </div>

      <div class="stat-card">
        <div>
          <div class="kpi-top">
            <span>在线终端</span>
            <LaptopOutlined style="font-size: 14px; color: var(--ui-text-muted)" />
          </div>
          <div class="kpi-number tabular-nums" style="color: var(--ui-success)">{{ clientsSummary.total }}</div>
        </div>
        <div class="kpi-hint" style="margin-top: 0">有线 {{ clientsSummary.wired }}<span v-if="clientsSummary.wireless"> · 无线 {{ clientsSummary.wireless }}</span></div>
      </div>

      <div class="stat-card">
        <div>
          <div class="kpi-top">
            <span>连接数</span>
            <ApiOutlined style="font-size: 14px; color: var(--ui-text-muted)" />
          </div>
          <div class="kpi-number tabular-nums">{{ totalConn }}</div>
        </div>
        <div class="kpi-hint" style="margin-top: 0">TCP {{ tcpConn }} · UDP {{ udpConn }}</div>
      </div>
    </div>

    <!-- 2. Row 2: Realtime Rate (320px) + 3 Equal-Height 1h Trend Charts (234px) -->
    <div class="overview-row2">
      <!-- Left: Realtime Rate -->
      <div class="overview-section-card" style="margin: 0; height: 234px; display: flex; flex-direction: column">
        <div class="panel-title" style="margin-bottom: 10px">
          <span>实时速率</span>
          <ThunderboltOutlined style="font-size: 14px; color: var(--ui-text-muted)" />
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px">
          <div class="overview-pill-row">
            <span style="font-size: 12px; color: var(--ui-text-muted)">↓ 下行</span>
            <strong class="tabular-nums" style="font-size: 16px; color: var(--ui-text-highlighted)">{{ dlRate }}</strong>
          </div>
          <div class="overview-pill-row">
            <span style="font-size: 12px; color: var(--ui-text-muted)">↑ 上行</span>
            <strong class="tabular-nums" style="font-size: 16px; color: var(--ui-text-highlighted)">{{ ulRate }}</strong>
          </div>
        </div>
        <div style="margin-top: auto; padding-top: 12px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px">
          <div>
            <div style="font-size: 11px; color: var(--ui-text-muted)">累计下行</div>
            <div class="tabular-nums" style="font-size: 12px; font-weight: 600; color: var(--ui-text-highlighted)">{{ totalDownload }}</div>
          </div>
          <div>
            <div style="font-size: 11px; color: var(--ui-text-muted)">累计上行</div>
            <div class="tabular-nums" style="font-size: 12px; font-weight: 600; color: var(--ui-text-highlighted)">{{ totalUpload }}</div>
          </div>
          <div>
            <div style="font-size: 11px; color: var(--ui-text-muted)">运行时长</div>
            <div style="font-size: 12px; font-weight: 600; color: var(--ui-text-highlighted)">{{ uptimeHuman }}</div>
          </div>
          <div>
            <div style="font-size: 11px; color: var(--ui-text-muted)">CPU 温度</div>
            <div class="tabular-nums" style="font-size: 12px; font-weight: 600; color: var(--ui-text-highlighted)">{{ cpuTemp }}°C</div>
          </div>
        </div>
      </div>

      <!-- Right: 3 Equal-Height Trend Charts -->
      <div class="overview-3col">
        <div class="overview-section-card" style="margin: 0; height: 234px; display: flex; flex-direction: column">
          <div class="panel-title" style="margin-bottom: 8px">
            <span>CPU（1 小时）</span>
            <span class="tabular-nums" style="font-size: 13px; font-weight: 600">{{ cpuPercent.toFixed(1) }}%</span>
          </div>
          <TrendChart :dark="store.darkMode" :option="cpuChartOpt" />
        </div>
        <div class="overview-section-card" style="margin: 0; height: 234px; display: flex; flex-direction: column">
          <div class="panel-title" style="margin-bottom: 8px">
            <span>内存（1 小时）</span>
            <span class="tabular-nums" style="font-size: 13px; font-weight: 600">{{ memPercent.toFixed(0) }}%</span>
          </div>
          <TrendChart :dark="store.darkMode" :option="memChartOpt" />
        </div>
        <div class="overview-section-card" style="margin: 0; height: 234px; display: flex; flex-direction: column">
          <div class="panel-title" style="margin-bottom: 8px">
            <span>温度（1 小时）</span>
            <span class="tabular-nums" style="font-size: 13px; font-weight: 600">{{ cpuTemp }}°C</span>
          </div>
          <TrendChart :dark="store.darkMode" :option="tempChartOpt" />
        </div>
      </div>
    </div>

    <!-- 3. Row 3: Interface Status (4-column horizontal tiles matching original) -->
    <div class="overview-section-card" style="margin: 0">
      <div class="panel-title" style="margin-bottom: 10px">
        <span>接口状态</span>
        <a-button size="small" @click="router.push('/network')">详情 →</a-button>
      </div>
      <a-empty v-if="interfaceList.length === 0" description="暂无接口数据" />
      <div v-else class="overview-ifaces-grid">
        <div
          v-for="it in interfaceList"
          :key="it.name"
          class="overview-pill-row"
          style="flex-direction: column; align-items: stretch; gap: 5px; cursor: pointer; padding: 11px 12px"
          @click="openIfaceDrawer(it)"
        >
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px">
            <div style="display: flex; align-items: center; gap: 6px; min-width: 0">
              <span style="width: 7px; height: 7px; border-radius: 50%; background: #22c55e; flex-shrink: 0" />
              <strong style="font-size: 13px; color: var(--ui-text-highlighted)">{{ it.name }}</strong>
              <a-tag :color="it.ifaceType === 'WAN' ? 'blue' : 'green'" style="margin: 0; font-size: 10px; line-height: 17px; padding: 0 6px">{{ it.ifaceType }}</a-tag>
            </div>
            <span style="font-size: 11px; color: var(--ui-text-muted); white-space: nowrap">{{ it.connectType }}</span>
          </div>
          <div class="tabular-nums" style="font-size: 11.5px; color: var(--ui-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ it.addr }}</div>
          <div style="display: flex; justify-content: space-between; font-size: 11.5px" class="tabular-nums">
            <span style="color: var(--ui-text)">↓ {{ it.down }}</span>
            <span style="color: var(--ui-text)">↑ {{ it.up }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 4. Row 4: Symmetric 2-Column Cards (Top Clients + Protocols) — visible inside 900px fold -->
    <div class="overview-2col">
      <div class="overview-section-card" style="margin: 0; display: flex; flex-direction: column">
        <div class="panel-title" style="margin-bottom: 8px">
          <span>终端流量 Top</span>
          <a-button size="small" @click="router.push('/clients')">全部 →</a-button>
        </div>
        <div v-if="topClients.length === 0" style="padding: 24px 0; text-align: center; font-size: 12px; color: var(--ui-text-muted)">暂无在线终端</div>
        <div v-else style="flex: 1; display: flex; flex-direction: column; gap: 8px">
          <div
            v-for="c in topClients"
            :key="c.ip + c.mac"
            style="display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12.5px"
          >
            <div style="min-width: 0; display: flex; flex-direction: column">
              <span style="font-weight: 500; color: var(--ui-text-highlighted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ c.name }}</span>
              <span v-if="c.name !== c.ip" class="tabular-nums" style="font-size: 11px; color: var(--ui-text-muted)">{{ c.ip }}</span>
            </div>
            <div class="tabular-nums" style="font-size: 12px; display: flex; gap: 12px; flex-shrink: 0">
              <span>↓ {{ c.down }}</span>
              <span>↑ {{ c.up }}</span>
            </div>
          </div>
        </div>
        <div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--ui-border-card); font-size: 11px; color: var(--ui-text-muted)">
          当前在线 {{ clientsSummary.total }} 台
        </div>
      </div>

      <div class="overview-section-card" style="margin: 0; display: flex; flex-direction: column">
        <div class="panel-title" style="margin-bottom: 8px">
          <span>协议流量分布</span>
          <span style="font-size: 12px; font-weight: 400; color: var(--ui-text-muted)">累计</span>
        </div>
        <div v-if="protocolList.length === 0" style="padding: 24px 0; text-align: center; font-size: 12px; color: var(--ui-text-muted)">暂无协议流量</div>
        <div v-else style="flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 7px">
          <div v-for="p in protocolList.slice(0, 5)" :key="p.name">
            <div style="display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 3px">
              <span style="color: var(--ui-text)">{{ p.name }}</span>
              <span class="tabular-nums" style="color: var(--ui-text-muted)">{{ p.value }}</span>
            </div>
            <div style="height: 5px; border-radius: 9999px; background: var(--ui-bg-elevated); overflow: hidden">
              <div :style="{ width: `${p.pct}%`, height: '100%', borderRadius: '9999px', background: 'var(--ui-primary)' }" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 5. Row 5: Recent System Logs -->
    <div class="overview-section-card" style="margin: 0">
      <div class="panel-title" style="margin-bottom: 8px">
        <span>最近系统日志</span>
        <a-button size="small" @click="router.push('/ops?tab=logs')">日志 →</a-button>
      </div>
      <div v-if="recentLogs.length === 0" style="padding: 14px 0; text-align: center; font-size: 12px; color: var(--ui-text-muted)">暂无系统日志</div>
      <div
        v-for="(lg, i) in recentLogs"
        :key="i"
        style="display: flex; gap: 14px; padding: 6px 0; border-bottom: 1px solid var(--ui-border-card); font-size: 12px"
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
import { ApiOutlined, DashboardOutlined, DatabaseOutlined, LaptopOutlined, ThunderboltOutlined } from '@ant-design/icons-vue'
import { api, formatBytes, formatRate, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import TrendChart from '@/components/TrendChart.vue'

const store = useAppStore()
const router = useRouter()

const loading = ref(false)
const checkingHealth = ref(false)
const overview = ref<any>(null)
const trendRange = ref<'hour' | 'day'>('hour')
const customResources = ref<any>(null)
const pendingAiCount = ref(0)
const ifaceDrawerOpen = ref(false)
const selectedIface = ref<any>(null)
let timer: number | null = null
let sse: EventSource | null = null

async function loadData() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    const rid = store.activeRouterId
    overview.value = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/overview`, undefined, true)
    api.get<any[]>('/api/v1/agent/actions', { router_id: rid, status: 'pending' }, true)
      .then((acts) => { pendingAiCount.value = Array.isArray(acts) ? acts.length : 0 })
      .catch(() => { pendingAiCount.value = 0 })
  } catch (e: any) {
    if (e?.aborted) return
    // Silent background refresh.
  } finally {
    loading.value = false
  }
}

function onSelectFleetRouter(name: string) {
  if (name === store.activeRouterId) return
  store.setActiveRouter(name)
  loadData()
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
    const bytes = diff > 1024 * 1024 ? diff * 1024 : diff
    return formatBytes(bytes)
  }
  if (total > 0 && total <= 1024 * 1024 && pct > 0) {
    return `${((total * (pct / 100)) / 1024).toFixed(1)} GB`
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

const activeAlerts = computed(() => {
  const list: Array<{ key: string; level: 'error' | 'warning' | 'info'; title: string; desc: string; actionType?: string; aiPrompt?: string; route?: string; actionLabel?: string }> = []
  if (store.activeRouterId && overview.value && !overview.value.online) {
    list.push({
      key: 'offline',
      level: 'error',
      title: `路由器 ${store.activeRouter?.comment || store.activeRouterId} 当前离线`,
      desc: '无法获取实时遥测，请检查网络连通性或跨网 Agent 在线状态。',
      route: '/settings?tab=routers',
      actionLabel: '检查路由器',
    })
  }
  if (Number(cpuTemp.value) >= 75) {
    list.push({
      key: 'temp-high',
      level: 'warning',
      title: `CPU 温度偏高（${cpuTemp.value}°C）`,
      desc: '持续高温可能触发降频，建议检查机箱风道、风扇转速或查看高负载进程。',
      actionType: 'ai',
      aiPrompt: `当前路由器 CPU 温度 ${cpuTemp.value}°C，使用率 ${cpuPercent.value.toFixed(1)}%，帮我分析是否异常`,
    })
  }
  if (cpuPercent.value >= 85 || memPercent.value >= 85) {
    list.push({
      key: 'load-high',
      level: 'warning',
      title: `系统资源高负载告警（CPU ${cpuPercent.value.toFixed(1)}% · 内存 ${memPercent.value.toFixed(0)}%）`,
      desc: '检测到路由资源逼近阈值，建议查看 Top 流量终端与异常连接。',
      actionType: 'ai',
      aiPrompt: `路由器负载偏高（CPU ${cpuPercent.value.toFixed(1)}%，内存 ${memPercent.value.toFixed(0)}%），请帮我排查 Top 终端和原因`,
    })
  }
  if (pendingAiCount.value > 0) {
    list.push({
      key: 'pending-ai',
      level: 'info',
      title: `有 ${pendingAiCount.value} 项 AI 提议变更等待人工确认`,
      desc: '遵循安全护栏机制，所有写操作均需您人工审批后才会下发到路由器。',
      route: '/assistant',
      actionLabel: '前往审批',
    })
  }
  return list
})

const interfaceList = computed(() => {
  const ifBox = overview.value?.interfaces || {}
  const wans = unwrapList(ifBox.wans)
  const lans = unwrapList(ifBox.lans)
  const history = unwrapList(ifBox.traffic?.wans_stat_history ?? ifBox.wans_stat_history)
  const latestWanRate = new Map<string, { down: number; up: number }>()
  for (const h of history) {
    const key = String(h.interface || h.name || '').toLowerCase()
    if (!key) continue
    const cur = latestWanRate.get(key)
    const ts = Number(h.timestamp || 0)
    if (!cur || ts >= (cur as any).ts) {
      latestWanRate.set(key, { down: Number(h.download || 0), up: Number(h.upload || 0), ts } as any)
    }
  }

  const liveIfaces: any[] = []
  for (const l of lans) {
    liveIfaces.push({
      name: String(l.tagname || l.name || 'lan1').toUpperCase(),
      ifaceType: 'LAN',
      connectType: l.linkmode === 4 ? '已连接' : '静态',
      addr: l.ip_mask || l.ip_addr || '—',
      gateway: '',
      down: dlRate.value,
      up: ulRate.value,
      totalDown: totalDownload.value,
      totalUp: totalUpload.value,
      connectNum: totalConn.value,
    })
  }
  for (const w of wans) {
    const key = String(w.name || w.tagname || '').toLowerCase()
    const isPppoe = Number(w.internet) === 2 || Number(w.pppoe_status) > 0
    const isDhcp = Number(w.internet) === 1 || Number(w.dhcp_status) > 0
    const connectType = isPppoe ? 'PPPOE' : isDhcp ? 'DHCP' : w.ip_mask ? '静态' : '已连接'
    const addr = w.pppoe_ip_addr || w.dhcp_ip_addr || w.ip_mask || '—'
    const rate = latestWanRate.get(key)
    liveIfaces.push({
      name: String(w.tagname || w.name || 'wan1').toUpperCase(),
      ifaceType: 'WAN',
      connectType,
      addr: addr.includes('/') || addr === '—' ? addr : `${addr}/255.255.255.255`,
      gateway: w.pppoe_gateway || w.dhcp_gateway || w.gateway || '',
      down: rate ? formatRate(rate.down, true) : '0 B/s',
      up: rate ? formatRate(rate.up, true) : '0 B/s',
      totalDown: '—',
      totalUp: '—',
      connectNum: 0,
    })
  }
  return liveIfaces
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
  return arr.slice(0, 4).map((x: any) => ({
    time: x.timestamp ? dayjs.unix(Number(x.timestamp)).format('YYYY/M/D HH:mm:ss') : x.time || x.add_time || '—',
    content: x.content || x.log || JSON.stringify(x),
  }))
})

function extractSeries(raw: any, fallbackVal: number): number[] {
  if (!raw) return []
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

function buildAreaOption(color: string, data: number[], mode: 'zero' | 'auto') {
  let yMin: number | undefined = mode === 'zero' ? 0 : undefined
  let yMax: number | undefined
  if (data.length > 0) {
    const lo = Math.min(...data)
    const hi = Math.max(...data)
    const spread = hi - lo
    if (spread < 2) {
      yMin = Math.max(0, Math.floor(lo - 5))
      yMax = Math.ceil(hi + 5)
    } else if (mode === 'auto') {
      yMin = Math.max(0, Math.floor(lo - spread * 0.25))
      yMax = Math.ceil(hi + spread * 0.25)
    } else {
      yMax = Math.max(10, Math.ceil(hi * 1.35))
    }
  }
  return {
    grid: { left: 2, right: 2, top: 8, bottom: 4 },
    xAxis: {
      type: 'category',
      show: false,
      boundaryGap: false,
      data: data.map((_, i) => String(i)),
    },
    yAxis: {
      type: 'value',
      show: false,
      min: yMin,
      max: yMax,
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

async function loadTrendResources() {
  if (trendRange.value === 'hour' || !store.activeRouterId) {
    customResources.value = null
    return
  }
  try {
    customResources.value = await api.get(
      `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/monitor/resources`,
      { range: trendRange.value },
      true
    )
  } catch {
    customResources.value = null
  }
}

watch(trendRange, () => {
  loadTrendResources()
})

const activeResources = computed(() => customResources.value || overview.value?.resources)

const cpuSeries = computed(() => extractSeries(activeResources.value?.cpu, cpuPercent.value))
const memSeries = computed(() => extractSeries(activeResources.value?.memory, memPercent.value))
const tempBase = computed(() => (typeof cpuTemp.value === 'number' ? cpuTemp.value : 0))
const tempSeries = computed(() => extractSeries(activeResources.value?.temp || activeResources.value?.cputemp, tempBase.value))

const cpuChartOpt = computed(() => buildAreaOption('#2b7fff', cpuSeries.value, 'zero'))
const memChartOpt = computed(() => buildAreaOption('#3b82f6', memSeries.value, 'auto'))
const tempChartOpt = computed(() => buildAreaOption('#f59e0b', tempSeries.value, 'auto'))

function formatTime(t: string) {
  return dayjs(t).format('HH:mm:ss')
}

watch(
  () => store.activeRouterId,
  () => {
    customResources.value = null
    if (trendRange.value !== 'hour') trendRange.value = 'hour'
    loadData()
    startPolling()
  }
)

watch(
  () => store.pauseRefresh,
  () => startPolling()
)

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

onMounted(() => {
  document.title = '概览 · iKuai 路由器管理'
  loadData()
  startPolling()
})

onBeforeUnmount(() => stopPolling())
</script>
