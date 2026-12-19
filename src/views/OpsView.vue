<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">系统与运维</h1>
        <p class="page-desc">9 类路由器日志、系统与内核参数、高级服务（FTP/Samba/SNMP）、计划任务、定时分流同步、操作审计与命令白名单</p>
      </div>
      <a-button type="primary" :loading="loading" @click="loadTab">刷新</a-button>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadTab">
        <a-tab-pane key="logs" tab="日志" />
        <a-tab-pane key="system" tab="系统与内核" />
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
          <a-descriptions-item label="时区">{{ sysBasic.timezone || '—' }}</a-descriptions-item>
          <a-descriptions-item label="NTP 同步">{{ ntp.enabled ? `已启用 · ${ntp.server || ''}` : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="强制 HTTPS">{{ remote.force_https ? '已开启' : '未开启' }}</a-descriptions-item>
          <a-descriptions-item label="外网 Web 访问">{{ remote.web_wan ? '允许' : '禁止' }}</a-descriptions-item>
          <a-descriptions-item label="BBR">{{ kernel.bbr ? '已开启' : '未开启' }}</a-descriptions-item>
        </a-descriptions>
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

const store = useAppStore()
const tab = ref('logs')
const loading = ref(false)
const logType = ref('notice')
const logFilter = ref('')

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
      const [b, n, r, k] = await Promise.all([
        api.v4Get(rid, '/system/basic', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/ntp', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/remote-access', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/kernel', undefined, true).catch(() => ({})),
      ])
      sysBasic.value = b || {}
      ntp.value = n || {}
      remote.value = r || {}
      kernel.value = k || {}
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

async function triggerSync(kind: 'custom_isp' | 'stream_domain') {
  if (!store.activeRouterId) return
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/sync/${kind}`)
  message.success(`已触发 ${kind} 同步任务`)
  loadTab()
}

watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
