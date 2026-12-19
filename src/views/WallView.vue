<template>
  <div
    data-theme="dark"
    style="min-height: 100vh; background: #0b1018; color: #e5e7eb; padding: 24px; display: flex; flex-direction: column"
  >
  >
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px">
      <div>
        <div style="font-size: 11px; letter-spacing: 2px; color: #60a5fa">IKUAI · READ ONLY WALL</div>
        <h1 style="margin: 4px 0 0; font-size: 24px; font-weight: 600">
          {{ store.activeRouter?.name || 'iKuai 路由器' }}
        </h1>
        <div style="font-size: 13px; color: #9ca3af">
          {{ overview?.system?.verinfo || '—' }} · 运行 {{ uptimeHuman }}
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 16px">
        <div style="text-align: right">
          <div class="tabular-nums" style="font-size: 20px; font-weight: 600">{{ clock }}</div>
          <div style="font-size: 12px; color: #9ca3af">{{ dateStr }}</div>
        </div>
        <a-button ghost @click="router.push('/')">退出大屏</a-button>
      </div>
    </div>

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
        <h3 style="margin: 0 0 12px">接口状态</h3>
        <div v-if="interfaces.length === 0" style="color: #6b7280">暂无接口数据</div>
        <div v-for="it in interfaces" :key="it.name" style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #1f2937">
          <div>
            <strong>{{ it.name }}</strong>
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
        <div v-for="c in topClients" :key="c.ip" style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #1f2937">
          <div>
            <div style="font-weight: 500">{{ c.name }}</div>
            <div style="font-size: 12px; color: #9ca3af">{{ c.ip }}</div>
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
const clock = ref(dayjs().format('HH:mm:ss'))
const dateStr = ref(dayjs().format('YYYY/MM/DD dddd'))
const lastUpdated = ref('—')
let pollTimer: number | null = null
let clockTimer: number | null = null

async function load() {
  if (!store.activeRouterId) return
  try {
    overview.value = await api.get(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/wall`, undefined, true)
    lastUpdated.value = dayjs().format('HH:mm:ss')
  } catch {
    // Keep wall steady on transient errors.
  }
}

const sys = computed(() => overview.value?.system || {})
const uptimeHuman = computed(() => {
  const sec = Number(sys.value?.uptime ?? 0)
  if (sec <= 0) return '—'
  return `${Math.floor(sec / 86400)} 天 ${Math.floor((sec % 86400) / 3600)} 小时`
})

function formatTrafficTotal(raw: any, unit: 'GB' | 'TB') {
  const n = Number(raw || 0)
  if (!Number.isFinite(n) || n <= 0) return '0 B'
  if (unit === 'GB' && n < 10000) return `${n.toFixed(1)} GB`
  if (unit === 'TB' && n < 1000) return `${n.toFixed(1)} TB`
  return formatBytes(n)
}

const kpiCards = computed(() => {
  const cs = overview.value?.clients_summary || {}
  return [
    { label: '在线终端', value: cs.total || 0, hint: `有线 ${cs.wired || 0} · 无线 ${cs.wireless || 0}` },
    { label: '下载速率', value: formatRate(sys.value?.network?.down ?? 0, true), hint: `累计 ${formatTrafficTotal(sys.value?.network?.total_down, 'GB')}` },
    { label: '上传速率', value: formatRate(sys.value?.network?.up ?? 0, true), hint: `累计 ${formatTrafficTotal(sys.value?.network?.total_up, 'TB')}` },
    { label: 'CPU 使用率', value: `${Number(sys.value?.cpu?.used || 0).toFixed(1)}%`, hint: `${sys.value?.cpu?.cores || '—'} 核 · ${sys.value?.cputemp?.now || '—'}℃` },
    { label: '内存使用率', value: `${Number(sys.value?.memory?.used || 0).toFixed(1)}%`, hint: `运行 ${uptimeHuman.value}` },
    { label: '连接数', value: sys.value?.connection?.total || 0, hint: `TCP ${sys.value?.connection?.tcp || 0} · UDP ${sys.value?.connection?.udp || 0}` },
  ]
})

const interfaces = computed(() => {
  const raw = overview.value?.interfaces
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : []
  return arr.map((x: any) => ({
    name: x.interface || x.name,
    type: String(x.interface || '').toLowerCase().includes('wan') ? 'WAN' : 'LAN',
    addr: x.addr || x.ip_addr || '—',
    down: formatRate(x.download_rate ?? 0, true),
    up: formatRate(x.upload_rate ?? 0, true),
  }))
})

const topClients = computed(() => {
  const arr = Array.isArray(overview.value?.top_clients) ? overview.value.top_clients : []
  return arr.slice(0, 8).map((x: any) => ({
    name: x.name || x.ip,
    ip: x.ip || x.raw?.ip_addr || '',
    down: formatRate(x.raw?.download_rate ?? 0, true),
    up: formatRate(x.raw?.upload_rate ?? 0, true),
  }))
})

onMounted(async () => {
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
  if (pollTimer) clearInterval(pollTimer)
  if (clockTimer) clearInterval(clockTimer)
})
</script>
