<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">系统与运维</h1>
        <p class="page-desc">日志查询、系统与内核、高级服务、工具箱（体检/测速/重拨/开关）、硬件规格、计划任务与审计</p>
      </div>
      <a-button type="primary" :loading="loading" @click="loadTab">刷新</a-button>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadTab">
        <a-tab-pane key="logs" tab="日志" />
        <a-tab-pane key="system" tab="系统与内核" />
        <a-tab-pane key="toolbox" tab="工具箱与开关" />
        <a-tab-pane key="hardware" tab="硬件与消息中心" />
        <a-tab-pane key="services" tab="高级服务" />
        <a-tab-pane key="schedules" tab="计划任务" />
        <a-tab-pane key="sync" tab="定时分流同步" />
        <a-tab-pane key="audit" tab="操作审计" />
        <a-tab-pane key="commands" tab="命令白名单" />
      </a-tabs>

      <!-- 9 Log Types -->
      <template v-if="tab === 'logs'">
        <a-space wrap style="margin-bottom: 12px">
          <a-radio-group v-model:value="logType" button-style="solid" size="small" @change="loadTab">
            <a-radio-button value="notice">通知</a-radio-button>
            <a-radio-button value="system">系统日志</a-radio-button>
            <a-radio-button value="dhcp">DHCP</a-radio-button>
            <a-radio-button value="auth">认证</a-radio-button>
            <a-radio-button value="pppoe">PPPoE</a-radio-button>
            <a-radio-button value="arp">ARP</a-radio-button>
            <a-radio-button value="web">Web 访问</a-radio-button>
            <a-radio-button value="ddns">DDNS</a-radio-button>
            <a-radio-button value="wireless">无线</a-radio-button>
          </a-radio-group>
          <a-input-search v-model:value="logFilter" placeholder="筛选关键字" style="width: 200px" size="small" allow-clear />
        </a-space>
        <a-table :dataSource="filteredLogs" :columns="logCols" row-key="_k" size="small" :pagination="{ pageSize: 15 }" />
      </template>

      <!-- System & Kernel -->
      <template v-else-if="tab === 'system'">
        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="主机名">{{ sysBasic.hostname || sysBasic.name || '—' }}</a-descriptions-item>
          <a-descriptions-item label="系统版本">{{ sysBasic.verstring || sysBasic.verinfo?.verstring || '—' }}</a-descriptions-item>
          <a-descriptions-item label="时区">{{ sysBasic.timezone || 'UTC+8' }}</a-descriptions-item>
          <a-descriptions-item label="强制 HTTPS">{{ remote.force_https ? '已开启' : '未开启' }}</a-descriptions-item>
          <a-descriptions-item label="外网 Web 访问">{{ remote.web_wan ? '允许' : '禁止' }}</a-descriptions-item>
          <a-descriptions-item label="BBR">{{ kernel.bbr ? '已开启' : '未开启' }}</a-descriptions-item>
        </a-descriptions>
      </template>

      <!-- Toolbox: Speedtest, WAN Reconnect, Switches, Health Check -->
      <template v-else-if="tab === 'toolbox'">
        <div style="display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); margin-bottom: 16px">
          <div class="stat-card">
            <div class="panel-title"><span>线路测速 (Speedtest)</span></div>
            <a-space style="margin-bottom: 10px">
              <a-input v-model:value="speedWan" size="small" style="width: 120px" placeholder="wan1,wan2" />
              <a-button type="primary" size="small" :loading="acting === 'speedtest'" @click="runSpeedtest">发起测速</a-button>
            </a-space>
            <pre style="background: var(--app-surface-2); padding: 10px; border-radius: 8px; font-size: 12px; max-height: 180px; overflow: auto">{{ JSON.stringify(speedtestData, null, 2) }}</pre>
          </div>

          <div class="stat-card">
            <div class="panel-title"><span>线路重拨与路由体检</span></div>
            <a-space wrap>
              <a-button :loading="acting === 'reconnect'" @click="runReconnect">重拨 WAN1 (PPPoE)</a-button>
              <a-button :loading="acting === 'syscheck'" @click="runSyscheck">发起快速体检</a-button>
            </a-space>
            <div style="margin-top: 10px; font-size: 12px; color: var(--app-muted)">
              健康分：{{ healthInfo.score >= 0 ? `${healthInfo.score} / 100` : '未体检' }} · 异常项：{{ healthInfo.abnormal_count ?? 0 }}
            </div>
          </div>
        </div>

        <div class="stat-card">
          <div class="panel-title"><span>全局开关（UPnP / ARP 防护 / 智能流控）</span></div>
          <a-space size="large" wrap>
            <div>
              <span style="margin-right: 8px">UPnP 自动端口映射：</span>
              <a-switch :checked="switches.upnp_enabled" :loading="acting === 'upnp'" @change="(v: any) => toggleSwitch('upnp', Boolean(v))" />
            </div>
            <div>
              <span style="margin-right: 8px">ARP 防蹭网 / 绑定过滤：</span>
              <a-switch :checked="switches.arp_filter_enabled" :loading="acting === 'arp_filter'" @change="(v: any) => toggleSwitch('arp_filter', Boolean(v))" />
            </div>
            <div>
              <span style="margin-right: 8px">智能流控：</span>
              <a-switch :checked="switches.stream_control_enabled" :loading="acting === 'stream_control'" @change="(v: any) => toggleSwitch('stream_control', Boolean(v))" />
            </div>
          </a-space>
        </div>
      </template>

      <!-- Hardware, Disks & Message Center -->
      <template v-else-if="tab === 'hardware'">
        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="防火墙状态">{{ JSON.stringify(hardwareInfo.firewall || {}) }}</a-descriptions-item>
          <a-descriptions-item label="VRRP / 看门狗">
            VRRP: {{ hardwareInfo.vrrp?.enabled ? '开启' : '关闭' }} · 看门狗: {{ hardwareInfo.watchdog?.enabled ? '开启' : '关闭' }}
          </a-descriptions-item>
        </a-descriptions>
        <h4 style="margin: 8px 0">消息中心</h4>
        <pre style="background: var(--app-surface-2); padding: 10px; border-radius: 8px; font-size: 12px; max-height: 220px; overflow: auto">{{ JSON.stringify(eventsInfo.messages, null, 2) }}</pre>
        <h4 style="margin: 12px 0 8px">硬件与磁盘</h4>
        <pre style="background: var(--app-surface-2); padding: 10px; border-radius: 8px; font-size: 12px; max-height: 220px; overflow: auto">{{ JSON.stringify({ hardware: hardwareInfo.hardware, disks: hardwareInfo.disks }, null, 2) }}</pre>
      </template>

      <!-- Advanced Services -->
      <template v-else-if="tab === 'services'">
        <a-descriptions bordered size="small" :column="3">
          <a-descriptions-item label="FTP">{{ ftpCfg.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="Samba">{{ sambaCfg.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="SNMP">{{ snmpCfg.enabled ? `已启用 (v${snmpCfg.version || 2})` : '未启用' }}</a-descriptions-item>
        </a-descriptions>
      </template>

      <!-- Schedules -->
      <template v-else-if="tab === 'schedules'">
        <a-table :dataSource="schedules" :columns="schedCols" row-key="id" size="small" :pagination="false" />
      </template>

      <!-- Sync Jobs -->
      <template v-else-if="tab === 'sync'">
        <a-space style="margin-bottom: 12px">
          <a-button type="primary" size="small" @click="triggerSync('custom_isp')">手动同步 Custom ISP</a-button>
          <a-button type="primary" size="small" @click="triggerSync('stream_domain')">手动同步域名分流</a-button>
        </a-space>
        <pre style="background: var(--app-surface-2); padding: 12px; border-radius: 8px; font-size: 12px">{{ JSON.stringify(syncStatus, null, 2) }}</pre>
      </template>

      <!-- Audit -->
      <template v-else-if="tab === 'audit'">
        <a-table :dataSource="auditRows" :columns="auditCols" row-key="id" size="small" :pagination="{ pageSize: 15 }" />
      </template>

      <!-- Commands Whitelist -->
      <template v-else-if="tab === 'commands'">
        <a-row :gutter="16">
          <a-col :span="12">
            <h4>只读命令（{{ commands.read?.length || 0 }}）</h4>
            <div style="max-height: 420px; overflow-y: auto; font-size: 12px; font-family: monospace">
              <div v-for="c in commands.read" :key="c" style="padding: 2px 0">{{ c }}</div>
            </div>
          </a-col>
          <a-col :span="12">
            <h4>写入命令（{{ commands.write?.length || 0 }}）</h4>
            <div style="max-height: 420px; overflow-y: auto; font-size: 12px; font-family: monospace">
              <div v-for="c in commands.write" :key="c" style="padding: 2px 0">{{ c }}</div>
            </div>
          </a-col>
        </a-row>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const tab = useTabQuery(['logs', 'system', 'toolbox', 'hardware', 'services', 'schedules', 'sync', 'audit', 'commands'], 'logs')
const loading = ref(false)
const acting = ref('')
const logType = ref('notice')
const logFilter = ref('')
const speedWan = ref('wan1')

const logs = ref<any[]>([])
const sysBasic = ref<any>({})
const ntp = ref<any>({})
const remote = ref<any>({})
const kernel = ref<any>({})
const ftpCfg = ref<any>({})
const sambaCfg = ref<any>({})
const snmpCfg = ref<any>({})
const schedules = ref<any[]>([])
const syncStatus = ref<any>({})
const auditRows = ref<any[]>([])
const commands = ref<any>({ read: [], write: [] })
const speedtestData = ref<any>({})
const healthInfo = ref<any>({})
const switches = ref<any>({ upnp_enabled: false, arp_filter_enabled: false, stream_control_enabled: false })
const hardwareInfo = ref<any>({})
const eventsInfo = ref<any>({})

const logCols = [
  { title: '时间', customRender: ({ record }: any) => formatLogTime(record), width: 180 },
  { title: '日志内容', customRender: ({ record }: any) => record.content || record.log || record.info || JSON.stringify(record) },
]

const schedCols = [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name },
  { title: '动作', dataIndex: 'action' },
  { title: '时间', dataIndex: 'time' },
  { title: '周期', dataIndex: 'cycle' },
  { title: '启用', dataIndex: 'enabled' },
]

const auditCols = [
  { title: '时间', dataIndex: 'created_at', customRender: ({ text }: any) => (text ? dayjs(text).format('MM-DD HH:mm:ss') : '—'), width: 130 },
  { title: '操作者', dataIndex: 'actor', width: 110 },
  { title: '方法', dataIndex: 'method', width: 80 },
  { title: '路径', dataIndex: 'path' },
  { title: '路由器', dataIndex: 'router_id', width: 120 },
  { title: '状态码', dataIndex: 'status', width: 80 },
]

function formatLogTime(r: any) {
  if (r.timestamp) return dayjs.unix(Number(r.timestamp)).format('YYYY/MM/DD HH:mm:ss')
  return r.add_time || r.time || '—'
}

const filteredLogs = computed(() => {
  const kw = logFilter.value.trim().toLowerCase()
  if (!kw) return logs.value
  return logs.value.filter((r) => JSON.stringify(r).toLowerCase().includes(kw))
})

async function loadTab() {
  const rid = store.activeRouterId
  loading.value = true
  try {
    if (tab.value === 'logs' && rid) {
      const res = await api.v4Get(rid, `/log/${logType.value}`, { limit: 100 }, true).catch(() => [])
      const arr = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []
      logs.value = arr.map((x, i) => ({ ...x, _k: i }))
    } else if (tab.value === 'system' && rid) {
      const [r, ov] = await Promise.all([
        api.v4Get(rid, '/system/remote-access', undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/overview`, undefined, true).catch(() => ({})),
      ])
      const liveSys = ov?.system?.sysinfo || (Array.isArray(ov?.system) ? ov.system[0] : ov?.system) || {}
      sysBasic.value = {
        hostname: liveSys.hostname || store.activeRouter?.name || '',
        verstring: liveSys.verinfo?.verstring || liveSys.verinfo?.version || '',
        timezone: 'UTC+8',
      }
      ntp.value = {}
      remote.value = r || {}
      kernel.value = { bbr: false }
    } else if (tab.value === 'toolbox' && rid) {
      const [sp, hl, sw] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/speedtest`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/health-score`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/switches`, undefined, true).catch(() => ({})),
      ])
      speedtestData.value = sp || {}
      healthInfo.value = hl || {}
      switches.value = sw || {}
    } else if (tab.value === 'hardware' && rid) {
      const [hw, ev] = await Promise.all([
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/hardware`, undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/events`, undefined, true).catch(() => ({})),
      ])
      hardwareInfo.value = hw || {}
      eventsInfo.value = ev || {}
    } else if (tab.value === 'services' && rid) {
      const [f, s, sn] = await Promise.all([
        api.v4Get(rid, '/advanced/ftp', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/advanced/samba', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/advanced/snmpd', undefined, true).catch(() => ({})),
      ])
      ftpCfg.value = f || {}
      sambaCfg.value = s || {}
      snmpCfg.value = sn || {}
    } else if (tab.value === 'schedules' && rid) {
      const res = await api.v4Get(rid, '/system/reboot-schedules', { limit: 100 }, true).catch(() => [])
      const arr = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []
      schedules.value = arr.map((x, i) => ({ ...x, id: x.id ?? i }))
    } else if (tab.value === 'sync' && rid) {
      syncStatus.value = (await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/sync/status`, undefined, true).catch(() => ({}))) || {}
    } else if (tab.value === 'audit') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid || 'default')}/ops/audit`, { limit: 100 }, true).catch(() => [])
      auditRows.value = Array.isArray(res) ? res : []
    } else if (tab.value === 'commands') {
      commands.value = (await api.get(`/api/v1/ikuai/${encodeURIComponent(rid || 'default')}/ops/commands`, undefined, true).catch(() => ({ read: [], write: [] }))) || {}
    }
  } finally {
    loading.value = false
  }
}

async function runSpeedtest() {
  acting.value = 'speedtest'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/speedtest`, { interface: speedWan.value || 'wan1' })
    message.success('已发起线路测速，稍后点击刷新查看结果')
  } finally {
    acting.value = ''
  }
}

async function runReconnect() {
  acting.value = 'reconnect'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/wan/reconnect`, { interface_id: 1 })
    message.success('已提交 WAN1 重拨请求')
  } finally {
    acting.value = ''
  }
}

async function runSyscheck() {
  acting.value = 'syscheck'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/health-score/run`)
    message.success('已发起快速体检')
  } finally {
    acting.value = ''
  }
}

async function toggleSwitch(target: string, enabled: boolean) {
  acting.value = target
  try {
    await api.put(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/switches`, { target, enabled })
    message.success('开关状态已更新')
    await loadTab()
  } finally {
    acting.value = ''
  }
}

async function triggerSync(kind: 'custom_isp' | 'stream_domain') {
  if (!store.activeRouterId) return
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/sync/${kind}`)
  message.success(`已触发 ${kind} 同步任务`)
  loadTab()
}

watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
