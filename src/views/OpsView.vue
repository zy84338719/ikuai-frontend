<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">系统与运维</h1>
        <p class="page-desc">路由器日志查询、系统与内核、高级服务、工具箱与审计</p>
      </div>
      <div class="page-actions">
        <a-button v-if="tab === 'logs'" size="small" :loading="loading" @click="loadTab">刷新</a-button>
        <a-popconfirm
          v-if="tab === 'logs' && store.activeRouterId"
          :title="`确认清空当前「${currentLogLabel}」日志？`"
          @confirm="clearCurrentLog"
        >
          <a-button size="small" danger>清空</a-button>
        </a-popconfirm>
        <a-button v-if="tab !== 'logs'" type="primary" size="small" :loading="loading" @click="loadTab">刷新</a-button>
      </div>
    </div>

    <!-- Primary Pill Tabs matching orig-ops.png -->
    <div class="pill-tabs">
      <div
        v-for="pt in primaryTabs"
        :key="pt.key"
        class="pill-tab"
        :class="{ active: activePrimary === pt.key }"
        @click="selectPrimary(pt.key)"
      >
        <component :is="pt.icon" />
        <span>{{ pt.label }}</span>
      </div>
    </div>

    <!-- Tab 1: 日志 (2-tier pill tabs + search + flat table matching orig-ops.png) -->
    <template v-if="tab === 'logs'">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px">
        <div class="pill-subtabs" style="margin-bottom: 0">
          <div
            v-for="lt in logTypeTabs"
            :key="lt.key"
            class="pill-subtab"
            :class="{ active: logType === lt.key }"
            @click="logType = lt.key; loadTab()"
          >
            {{ lt.label }}
          </div>
        </div>
        <a-input-search v-model:value="logFilter" placeholder="筛选关键字" size="small" style="width: 210px" allow-clear />
      </div>
      <div class="flat-table-wrap">
        <a-table :dataSource="filteredLogs" :columns="logCols" row-key="_k" size="small" :pagination="{ pageSize: 20 }" />
      </div>
    </template>

    <!-- Tab 2: 系统 -->
    <div v-else-if="tab === 'system'" class="flat-table-wrap" style="padding: 16px">
      <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
        <a-descriptions-item label="主机名">{{ sysBasic.hostname || sysBasic.name || '—' }}</a-descriptions-item>
        <a-descriptions-item label="系统版本">{{ sysBasic.verstring || sysBasic.verinfo?.verstring || '—' }}</a-descriptions-item>
        <a-descriptions-item label="时区">{{ sysBasic.time_zone || sysBasic.timezone || 'UTC+8' }}</a-descriptions-item>
        <a-descriptions-item label="NTP 同步">{{ sysBasic.switch_ntp ? '已启用' : '未启用' }} ({{ sysBasic.ntpserver_list || '—' }})</a-descriptions-item>
        <a-descriptions-item label="Web 管理端口">HTTP {{ remote.http_port || '—' }} / HTTPS {{ remote.https_port || '—' }}</a-descriptions-item>
        <a-descriptions-item label="强制 HTTPS">{{ remote.force_https ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="外网 Web 访问">{{ remote.open_wanweb || remote.web_wan ? '允许' : '禁止' }}</a-descriptions-item>
        <a-descriptions-item label="NAT 硬件/快速转发">{{ sysBasic.fast_nat ? '已开启' : '未开启' }} · NAT: {{ sysBasic.switch_nat ? '开启' : '关闭' }}</a-descriptions-item>
        <a-descriptions-item label="BBR 拥塞控制">{{ bbrEnabled ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="SSH / Telnet">SSH {{ remote.open_sshd ? `开启 (${remote.sshd_port || 22})` : '关闭' }} · Telnet {{ remote.open_telnetd ? '开启' : '关闭' }}</a-descriptions-item>
      </a-descriptions>
      <h4 style="margin: 4px 0 10px">ALG 应用层网关</h4>
      <a-descriptions bordered size="small" :column="4">
        <a-descriptions-item label="FTP ALG">{{ algCfg.support_ftp ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="TFTP ALG">{{ algCfg.support_tftp ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="SIP ALG">{{ algCfg.support_sip ? '已开启' : '未开启' }}</a-descriptions-item>
        <a-descriptions-item label="H.323 ALG">{{ algCfg.support_h323 ? '已开启' : '未开启' }}</a-descriptions-item>
      </a-descriptions>
    </div>

    <!-- Tab 3: 工具箱与开关 -->
    <template v-else-if="tab === 'toolbox'">
      <div style="display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); margin-bottom: 14px">
        <div class="stat-card">
          <div class="panel-title"><span>线路测速 (Speedtest)</span></div>
          <a-space style="margin-bottom: 10px">
            <a-input v-model:value="speedWan" size="small" style="width: 120px" placeholder="wan1,wan2" />
            <a-button type="primary" size="small" :loading="acting === 'speedtest'" @click="runSpeedtest">发起测速</a-button>
          </a-space>
          <pre style="background: var(--ui-bg-elevated); padding: 10px; border-radius: 8px; font-size: 12px; max-height: 180px; overflow: auto; margin: 0">{{ JSON.stringify(speedtestData, null, 2) }}</pre>
        </div>

        <div class="stat-card">
          <div class="panel-title"><span>线路重拨与路由体检</span></div>
          <a-space wrap>
            <a-button size="small" :loading="acting === 'reconnect'" @click="runReconnect">重拨 WAN1 (PPPoE)</a-button>
            <a-button size="small" :loading="acting === 'syscheck'" @click="runSyscheck">发起快速体检</a-button>
          </a-space>
          <div style="margin-top: 10px; font-size: 12px; color: var(--ui-text-muted)">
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

    <!-- Tab 4: 硬件与消息中心 -->
    <div v-else-if="tab === 'hardware'" class="stat-card">
      <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
        <a-descriptions-item label="防火墙状态">{{ JSON.stringify(hardwareInfo.firewall || {}) }}</a-descriptions-item>
        <a-descriptions-item label="VRRP / 看门狗">
          VRRP: {{ hardwareInfo.vrrp?.enabled ? '开启' : '关闭' }} · 看门狗: {{ hardwareInfo.watchdog?.enabled ? '开启' : '关闭' }}
        </a-descriptions-item>
      </a-descriptions>
      <h4 style="margin: 8px 0">消息中心</h4>
      <pre style="background: var(--ui-bg-elevated); padding: 10px; border-radius: 8px; font-size: 12px; max-height: 220px; overflow: auto">{{ JSON.stringify(eventsInfo.messages, null, 2) }}</pre>
      <h4 style="margin: 12px 0 8px">硬件与磁盘</h4>
      <pre style="background: var(--ui-bg-elevated); padding: 10px; border-radius: 8px; font-size: 12px; max-height: 220px; overflow: auto">{{ JSON.stringify({ hardware: hardwareInfo.hardware, disks: hardwareInfo.disks }, null, 2) }}</pre>
    </div>

    <!-- Tab 5: 高级服务 -->
    <div v-else-if="tab === 'services'" class="flat-table-wrap" style="padding: 16px">
      <a-descriptions bordered size="small" :column="3">
        <a-descriptions-item label="FTP">
          {{ ftpEnabled ? `已启用 (端口 ${ftpCfg.ftp_port || 21})` : '未启用' }}
        </a-descriptions-item>
        <a-descriptions-item label="Samba">
          {{ sambaEnabled ? `已启用 (${sambaCfg.workgroup || 'WORKGROUP'})` : '未启用' }}
        </a-descriptions-item>
        <a-descriptions-item label="SNMP">
          {{ snmpEnabled ? `已启用 (v${snmpCfg.version || 2} · 端口 ${snmpCfg.listen_port || 161})` : '未启用' }}
        </a-descriptions-item>
      </a-descriptions>
    </div>

    <!-- Tab 6: 计划任务 -->
    <div v-else-if="tab === 'schedules'" class="flat-table-wrap">
      <a-table :dataSource="schedules" :columns="schedCols" row-key="id" size="small" :pagination="false" />
    </div>

    <!-- Tab 7: 定时分流同步 -->
    <div v-else-if="tab === 'sync'" class="stat-card">
      <a-space style="margin-bottom: 12px">
        <a-button type="primary" size="small" @click="triggerSync('custom_isp')">手动同步 Custom ISP</a-button>
        <a-button type="primary" size="small" @click="triggerSync('stream_domain')">手动同步域名分流</a-button>
      </a-space>
      <pre style="background: var(--ui-bg-elevated); padding: 12px; border-radius: 8px; font-size: 12px; margin: 0">{{ JSON.stringify(syncStatus, null, 2) }}</pre>
    </div>

    <!-- Tab 8: 操作审计 -->
    <div v-else-if="tab === 'audit'" class="flat-table-wrap">
      <a-table :dataSource="auditRows" :columns="auditCols" row-key="id" size="small" :pagination="{ pageSize: 15 }" />
    </div>

    <!-- Tab 9: 命令白名单 -->
    <div v-else-if="tab === 'commands'" class="stat-card">
      <a-row :gutter="16">
        <a-col :span="12">
          <h4 style="margin: 0 0 8px">只读命令（{{ commands.read?.length || 0 }}）</h4>
          <div style="max-height: 420px; overflow-y: auto; font-size: 12px; font-family: monospace">
            <div v-for="c in commands.read || []" :key="c" style="padding: 2px 0">{{ c }}</div>
          </div>
        </a-col>
        <a-col :span="12">
          <h4 style="margin: 0 0 8px">写操作命令（{{ commands.write?.length || 0 }}）</h4>
          <div style="max-height: 420px; overflow-y: auto; font-size: 12px; font-family: monospace">
            <div v-for="c in commands.write || []" :key="c" style="padding: 2px 0">{{ c }}</div>
          </div>
        </a-col>
      </a-row>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import {
  AppstoreOutlined,
  AuditOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FileTextOutlined,
  SyncOutlined,
  ToolOutlined,
} from '@ant-design/icons-vue'
import { api, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()

const primaryTabs = [
  { key: 'logs', label: '日志', defaultTab: 'logs', icon: FileTextOutlined },
  { key: 'system', label: '系统', defaultTab: 'system', icon: DesktopOutlined },
  { key: 'services', label: '服务', defaultTab: 'services', icon: AppstoreOutlined },
  { key: 'schedules', label: '计划任务', defaultTab: 'schedules', icon: ClockCircleOutlined },
  { key: 'audit', label: '审计', defaultTab: 'audit', icon: AuditOutlined },
  { key: 'commands', label: '命令白名单', defaultTab: 'commands', icon: CodeOutlined },
  { key: 'toolbox', label: '工具箱', defaultTab: 'toolbox', icon: ToolOutlined },
  { key: 'hardware', label: '硬件与消息', defaultTab: 'hardware', icon: DatabaseOutlined },
  { key: 'sync', label: '定时分流同步', defaultTab: 'sync', icon: SyncOutlined },
]

const logTypeTabs = [
  { key: 'system', label: '系统日志' },
  { key: 'arp', label: 'ARP' },
  { key: 'auth', label: '认证' },
  { key: 'dhcp', label: 'DHCP' },
  { key: 'pppoe', label: 'PPPoE' },
  { key: 'web', label: 'Web 访问' },
  { key: 'url-visits', label: 'URL 访问' },
  { key: 'ddns', label: 'DDNS' },
  { key: 'notice', label: '通知' },
  { key: 'wireless', label: '无线' },
]

const tab = useTabQuery(
  ['logs', 'system', 'services', 'schedules', 'audit', 'commands', 'toolbox', 'hardware', 'sync'],
  'logs'
)

const activePrimary = computed(() => tab.value)
function selectPrimary(key: string) {
  tab.value = key as any
}

const currentLogLabel = computed(() => logTypeTabs.find((x) => x.key === logType.value)?.label || logType.value)

const loading = ref(false)
const acting = ref('')
const logType = ref('system')
const logFilter = ref('')
const speedWan = ref('wan1')

const logs = ref<any[]>([])
const sysBasic = ref<any>({})
const algCfg = ref<any>({})
const ntp = ref<any>({})
const remote = ref<any>({})
const kernel = ref<any>({})
const ftpCfg = ref<any>({})
const sambaCfg = ref<any>({})
const snmpCfg = ref<any>({})

const ftpEnabled = computed(() => Boolean(ftpCfg.value?.open_ftp || ftpCfg.value?.enabled === 'yes' || ftpCfg.value?.enabled === true))
const sambaEnabled = computed(() => Boolean(sambaCfg.value?.enabled === 'yes' || sambaCfg.value?.enabled === true || sambaCfg.value?.open_samba))
const snmpEnabled = computed(() => Boolean(snmpCfg.value?.enabled === 'yes' || snmpCfg.value?.enabled === true || snmpCfg.value?.enable))
const bbrEnabled = computed(() => {
  const v = kernel.value?.bbr
  return v === true || v === 'yes' || Number(v) > 0
})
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
  { title: '时间', customRender: ({ record }: any) => formatLogTime(record), width: 190 },
  { title: '内容', customRender: ({ record }: any) => formatLogContent(record) },
  { title: 'ID', dataIndex: 'id', width: 70 },
]

const schedCols = [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name },
  { title: '动作', dataIndex: 'action' },
  { title: '时间', dataIndex: 'time' },
  { title: '周期', dataIndex: 'cycle' },
  { title: '启用', dataIndex: 'enabled' },
]

const auditCols = [
  { title: '时间', customRender: ({ record }: any) => record.created_at ? dayjs(record.created_at).format('YYYY-MM-DD HH:mm:ss') : '—', width: 170 },
  { title: '操作者', dataIndex: 'actor', width: 120 },
  { title: '方法', dataIndex: 'method', width: 80 },
  { title: '路径', dataIndex: 'path' },
  { title: '状态码', dataIndex: 'status', width: 85 },
  { title: 'IP', dataIndex: 'ip', width: 120 },
]

function formatLogTime(r: any) {
  const ts = Number(r.timestamp ?? r.time ?? 0)
  if (ts > 1e9) return dayjs.unix(ts).format('YYYY/M/D HH:mm:ss')
  if (typeof r.time === 'string' && r.time) return r.time
  return '—'
}

function formatLogContent(r: any) {
  if (r.content) return r.content
  if (r.host || r.url) {
    const target = r.host || r.url
    const who = [r.ip_addr, r.mac, r.appname].filter(Boolean).join(' · ')
    return who ? `[${who}] ${target}` : String(target)
  }
  if (r.username && r.event) {
    return `[${r.ip_addr || ''}] ${r.username} · ${r.function && r.function !== '--' ? `${r.function}: ` : ''}${r.event}`
  }
  if (r.result && r.ip_addr) return `[${r.interface || ''}] ${r.result} (${r.ip_addr})`
  if (r.mac && r.interface) return `[${r.interface}] ${r.event || 'DHCP'} ${r.mac}`
  return r.log || r.info || r.message || JSON.stringify(r)
}

async function clearCurrentLog() {
  const rid = store.activeRouterId
  if (!rid) return
  await api.del(`/api/v1/ikuai/${encodeURIComponent(rid)}/log/${encodeURIComponent(logType.value)}`)
  message.success(`已清空${currentLogLabel.value}`)
  loadTab()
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
      const pathMap: Record<string, string> = {
        system: '/log/system',
        arp: '/log/arp',
        auth: '/log/auth',
        dhcp: '/log/dhcp',
        pppoe: '/log/pppoe',
        web: '/log/web-activity',
        'url-visits': '/log/url-visits',
        ddns: '/log/ddns',
        notice: '/log/notice',
        wireless: '/log/wireless',
      }
      const res = await api.v4Get(rid, pathMap[logType.value] || '/log/system', { limit: 100, order: 'desc', order_by: 'id' }, true).catch(() => [])
      logs.value = unwrapList(res)
        .sort((a: any, b: any) => Number(b.id || 0) - Number(a.id || 0))
        .map((x: any, i: number) => ({ ...x, _k: x.id ?? i }))
    } else if (tab.value === 'system' && rid) {
      const [bc, alg, r, kp, ov] = await Promise.all([
        api.v4Get(rid, '/system/basic/config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/alg', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/remote-access', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/kernel-params', undefined, true).catch(() => ({})),
        api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/overview`, undefined, true).catch(() => ({})),
      ])
      const liveSys = ov?.system?.sysinfo || (Array.isArray(ov?.system) ? ov.system[0] : ov?.system) || {}
      sysBasic.value = {
        ...(bc || {}),
        hostname: bc?.hostname || liveSys.hostname || store.activeRouter?.name || '',
        verstring: liveSys.verinfo?.verstring || liveSys.verinfo?.version || '',
      }
      algCfg.value = alg || {}
      ntp.value = { switch_ntp: bc?.switch_ntp, ntpserver_list: bc?.ntpserver_list }
      remote.value = r || {}
      kernel.value = kp || {}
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
        api.v4Get(rid, '/advanced-service/ftp-config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/advanced-service/samba-config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/advanced-service/snmpd-config', undefined, true).catch(() => ({})),
      ])
      ftpCfg.value = f || {}
      sambaCfg.value = s || {}
      snmpCfg.value = sn || {}
    } else if (tab.value === 'schedules' && rid) {
      const sc = await api.v4Get(rid, '/system/reboot-schedules', undefined, true).catch(() => [])
      schedules.value = unwrapList(sc)
    } else if (tab.value === 'sync' && rid) {
      syncStatus.value = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/sync/status`, undefined, true).catch(() => ({}))
    } else if (tab.value === 'audit' && rid) {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/ops/audit`, { limit: 100 }, true).catch(() => [])
      auditRows.value = Array.isArray(res) ? res : []
    } else if (tab.value === 'commands' && rid) {
      commands.value = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/ops/commands`, undefined, true).catch(() => ({ read: [], write: [] }))
    }
  } finally {
    loading.value = false
  }
}

async function runSpeedtest() {
  acting.value = 'speedtest'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/speedtest`, { interface: speedWan.value || 'wan1' })
    message.success('测速已发起，稍后刷新查看结果')
    setTimeout(loadTab, 2500)
  } finally {
    acting.value = ''
  }
}

async function runReconnect() {
  acting.value = 'reconnect'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/wan/reconnect`, { interface_id: 1 })
    message.success('已发起 WAN1 重拨')
  } finally {
    acting.value = ''
  }
}

async function runSyscheck() {
  acting.value = 'syscheck'
  try {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/health-score/run`)
    message.success('体检已启动')
  } finally {
    acting.value = ''
  }
}

async function toggleSwitch(target: string, enabled: boolean) {
  acting.value = target
  try {
    await api.put(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/tools/switches`, { target, enabled })
    message.success('开关已更新')
    loadTab()
  } finally {
    acting.value = ''
  }
}

async function triggerSync(kind: string) {
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/sync/${kind}`)
  message.success('同步任务已触发')
  loadTab()
}

watch(() => store.activeRouterId, loadTab)
onMounted(() => {
  document.title = '系统与运维 · iKuai 路由器管理'
  loadTab()
})
</script>
