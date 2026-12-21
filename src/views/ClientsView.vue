<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">终端</h1>
        <p class="page-desc">在线与离线终端、流量排行、认证用户、定时封禁与 WOL 网络唤醒</p>
      </div>
      <div class="page-actions">
        <a-button size="small" @click="exportCsv">导出 CSV</a-button>
        <a-button size="small" @click="openBlockModal()">手动封禁</a-button>
        <a-button size="small" @click="openWolModal">WOL 唤醒</a-button>
        <a-button type="primary" size="small" :loading="loading" @click="loadTab">刷新</a-button>
      </div>
    </div>

    <!-- Top Row: Primary Pill Tabs + Search Input matching orig-clients.png -->
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px">
      <div class="pill-tabs" style="margin-bottom: 0">
        <div
          v-for="t in primaryTabs"
          :key="t.key"
          class="pill-tab"
          :class="{ active: tab === t.key }"
          @click="tab = t.key as any"
        >
          {{ t.label }}
        </div>
      </div>
      <a-input-search
        v-model:value="keyword"
        placeholder="筛选名称 / IP / MAC"
        size="small"
        style="width: 220px"
        allow-clear
      />
    </div>

    <!-- Secondary Extended Pills (Timed Blocks & Presence Events) -->
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px">
      <div class="pill-subtabs" style="margin-bottom: 0">
        <div class="pill-subtab" :class="{ active: tab === 'blocks' }" @click="tab = 'blocks'">
          定时封禁台账
        </div>
        <div class="pill-subtab" :class="{ active: tab === 'presence' }" @click="tab = 'presence'">
          上下线事件
        </div>
      </div>
      <span class="section-count-badge tabular-nums">共 {{ filteredList.length }} {{ countUnit }}</span>
    </div>

    <!-- Timed Blocks Table -->
    <div v-if="tab === 'blocks'" class="flat-table-wrap">
      <a-table :key="tab" :dataSource="filteredList" :columns="blockCols" row-key="id" size="small" :loading="loading" :pagination="{ pageSize: 15 }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="record.status === 'active' ? 'red' : record.status === 'expired' ? 'default' : 'blue'">
              {{ record.status === 'active' ? '封禁中' : record.status === 'expired' ? '已到期自动解封' : '已手动解封' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'expires'">
            <span v-if="record.expires_at" class="tabular-nums">{{ formatTs(record.expires_at) }}（{{ record.minutes }} 分钟）</span>
            <span v-else>永久</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button v-if="record.status === 'active'" size="small" @click="openUnblockDrawer(record)">立即解封</a-button>
          </template>
        </template>
      </a-table>
    </div>

    <!-- Presence Events Table -->
    <div v-else-if="tab === 'presence'" class="flat-table-wrap">
      <a-table :key="tab" :dataSource="filteredList" :columns="presenceCols" row-key="_rk" size="small" :loading="loading" :pagination="{ pageSize: 15 }" />
    </div>

    <!-- Compact Single-Line Clients Table matching orig-clients.png -->
    <div v-else class="flat-table-wrap">
      <a-table
        :key="tab"
        :dataSource="filteredList"
        :columns="activeCols"
        row-key="_rk"
        size="small"
        :loading="loading"
        :pagination="{ pageSize: 20 }"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'rank'">
            <span class="tabular-nums">{{ index + 1 }}</span>
          </template>
          <template v-else-if="column.key === 'name'">
            <span style="font-weight: 500; color: var(--ui-text-highlighted)">
              {{ record.comment || record.termname || record.hostname || record.username || record.ip_addr || '—' }}
            </span>
          </template>
          <template v-else-if="column.key === 'username'">
            <span style="font-weight: 500; color: var(--ui-text-highlighted)">
              {{ record.username || record.comment || record.name || '—' }}
            </span>
          </template>
          <template v-else-if="column.key === 'type'">
            <span style="color: var(--ui-text-muted)">{{ record.client_type || record.auth_type || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'auth_meta'">
            <span style="color: var(--ui-text-muted)">{{ record.package_name || record.auth_type || record.interface || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'vendor'">
            <span style="color: var(--ui-text-muted)">{{ record.client_vendor || record.vendor || 'Unknown' }}</span>
          </template>
          <template v-else-if="column.key === 'down'">
            <span class="tabular-nums">{{ formatRate(record.download_rate ?? record.download ?? 0, true) }}</span>
          </template>
          <template v-else-if="column.key === 'up'">
            <span class="tabular-nums">{{ formatRate(record.upload_rate ?? record.upload ?? 0, true) }}</span>
          </template>
          <template v-else-if="column.key === 'total_down'">
            <span class="tabular-nums">{{ formatBytes(record.sum_total_down ?? record.total_down ?? record.down_bytes ?? 0) }}</span>
          </template>
          <template v-else-if="column.key === 'total_up'">
            <span class="tabular-nums">{{ formatBytes(record.sum_total_up ?? record.total_up ?? record.up_bytes ?? 0) }}</span>
          </template>
          <template v-else-if="column.key === 'sum_total'">
            <span class="tabular-nums">{{ formatBytes(record.sum_total ?? ((record.sum_total_down || 0) + (record.sum_total_up || 0))) }}</span>
          </template>
          <template v-else-if="column.key === 'logout_time'">
            <span class="tabular-nums">{{ formatTs(record.logout_time || record.offline_time) }}</span>
          </template>
          <template v-else-if="column.key === 'auth_uptime'">
            <span class="tabular-nums">{{ record.uptime || formatTs(record.timestamp || record.login_time || record.add_time) }}</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space :size="2" wrap>
              <a-button size="small" type="text" @click="openDetail(record)">详情</a-button>
              <a-button v-if="record.ip_addr" size="small" type="text" @click="quickPingClient(record)">Ping</a-button>
              <a-popconfirm
                v-if="tab === 'v4_online' && record.mac && record.ip_addr"
                title="转为静态 DHCP 绑定？"
                @confirm="convertStatic(record)"
              >
                <a-button size="small" type="text">转静态</a-button>
              </a-popconfirm>
              <a-button v-if="record.mac" size="small" type="text" danger @click="openBlockModal(record)">封禁</a-button>
              <a-tooltip title="询问 AI Copilot">
                <a-button size="small" type="text" @click="askAIClient(record)">✦</a-button>
              </a-tooltip>
              <a-popconfirm v-if="tab === 'auth'" title="确认强制下线该认证用户？" @confirm="kickUser(record)">
                <a-button size="small" type="text" danger>踢出</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <!-- Client Detail Drawer (keeps row layout clean & 1:1 while preserving Convert-to-Static / WOL / Timed-Block!) -->
    <a-drawer
      v-model:open="detailOpen"
      :title="`终端详情 · ${detailClient?.comment || detailClient?.termname || detailClient?.hostname || detailClient?.username || detailClient?.ip_addr || ''}`"
      placement="right"
      :width="420"
    >
      <a-descriptions v-if="detailClient" bordered size="small" :column="1">
        <a-descriptions-item label="终端名称">{{ detailClient.comment || detailClient.termname || detailClient.hostname || detailClient.username || '—' }}</a-descriptions-item>
        <a-descriptions-item v-if="detailClient.username" label="认证用户">{{ detailClient.username }}</a-descriptions-item>
        <a-descriptions-item label="IP 地址"><span class="tabular-nums">{{ detailClient.ip_addr || detailClient.ip || '—' }}</span></a-descriptions-item>
        <a-descriptions-item v-if="detailClient.link_addr" label="IPv6 链路本地"><span class="tabular-nums">{{ detailClient.link_addr }}</span></a-descriptions-item>
        <a-descriptions-item label="MAC 地址"><span class="tabular-nums">{{ detailClient.mac || '—' }}</span></a-descriptions-item>
        <a-descriptions-item label="接口">{{ detailClient.interface || '—' }}</a-descriptions-item>
        <a-descriptions-item label="类型 / 厂商">{{ detailClient.client_type || detailClient.client_model || '—' }} / {{ detailClient.client_vendor || 'Unknown' }}</a-descriptions-item>
        <a-descriptions-item label="连接数"><span class="tabular-nums">{{ detailClient.connect_num ?? 0 }}</span></a-descriptions-item>
        <a-descriptions-item v-if="detailClient.download !== undefined || detailClient.download_rate !== undefined || detailClient.upload !== undefined" label="实时速率">
          <span class="tabular-nums">↓ {{ formatRate(detailClient.download_rate ?? detailClient.download ?? 0, true) }} · ↑ {{ formatRate(detailClient.upload_rate ?? detailClient.upload ?? 0, true) }}</span>
        </a-descriptions-item>
        <a-descriptions-item label="累计流量">
          <span class="tabular-nums">
            ↓ {{ formatBytes(detailClient.sum_total_down ?? detailClient.total_down ?? 0) }}
            · ↑ {{ formatBytes(detailClient.sum_total_up ?? detailClient.total_up ?? 0) }}
          </span>
        </a-descriptions-item>
        <a-descriptions-item v-if="detailClient.uptime" label="上线时间">{{ detailClient.uptime }}</a-descriptions-item>
        <a-descriptions-item v-if="detailClient.logout_time" label="下线时间">{{ formatTs(detailClient.logout_time) }}</a-descriptions-item>
      </a-descriptions>
      <div v-if="detailClient" style="margin-top: 18px; display: flex; flex-wrap: wrap; gap: 8px">
        <a-button v-if="detailClient.ip_addr || detailClient.ip" size="small" @click="quickPingClient(detailClient)">Ping 探测</a-button>
        <a-button v-if="tab === 'v4_online' && detailClient.mac && detailClient.ip_addr" size="small" @click="convertStatic(detailClient)">转为静态 DHCP</a-button>
        <a-button v-if="detailClient.mac" size="small" @click="saveToWol(detailClient)">加入 WOL 名录</a-button>
        <a-button v-if="detailClient.mac" size="small" @click="sendWol(detailClient.mac)">发送 WOL 唤醒</a-button>
        <a-button size="small" @click="store.openCopilotWithPrompt(`分析终端 ${detailClient.comment || detailClient.username || detailClient.ip_addr} (${detailClient.ip_addr} / ${detailClient.mac}) 当前流量与连接数是否异常`)">问 AI</a-button>
        <a-button v-if="detailClient.mac" size="small" danger @click="detailOpen = false; openBlockModal(detailClient)">定时断网 / 封禁</a-button>
      </div>
    </a-drawer>

    <!-- Timed Block RiskConfirmDrawer -->
    <RiskConfirmDrawer
      v-model:open="blockModal"
      title="定时断网 / MAC 封禁审批"
      risk-level="medium"
      :target-label="blockForm.client_name || blockForm.mac || '批量 MAC'"
      :before-text="`状态: 正常联网\n终端: ${blockForm.client_name || '未知'}\nMAC: ${blockForm.mac || '—'}`"
      :after-text="`动作: MAC 黑名单封禁\n时长: ${blockForm.minutes > 0 ? `${blockForm.minutes} 分钟后自动解封` : '永久封禁'}\n原因: ${blockForm.reason || '管理员手动封禁'}`"
      warning="仅在路由器处于 MAC 黑名单模式下生效；白名单模式下系统会自动阻止以防误放行。"
      :confirm-word="blockForm.minutes === 0 && blockForm.mac ? blockForm.mac.split(/[,，\\s]+/)[0] : ''"
      :loading="actingBlock"
      :dry-run-result="blockDryResult"
      @confirm="submitBlock"
    >
      <a-form layout="vertical">
        <a-form-item label="目标 MAC 地址（支持逗号/空格批量）" required>
          <a-input v-model:value="blockForm.mac" placeholder="aa:bb:cc:dd:ee:ff" />
        </a-form-item>
        <a-form-item label="封禁时长">
          <a-select v-model:value="blockForm.minutes">
            <a-select-option :value="15">15 分钟（自动解封）</a-select-option>
            <a-select-option :value="30">30 分钟（自动解封）</a-select-option>
            <a-select-option :value="60">1 小时（自动解封）</a-select-option>
            <a-select-option :value="120">2 小时（自动解封）</a-select-option>
            <a-select-option :value="360">6 小时（自动解封）</a-select-option>
            <a-select-option :value="1440">24 小时（自动解封）</a-select-option>
            <a-select-option :value="0">永久封禁</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="原因备注">
          <a-input v-model:value="blockForm.reason" placeholder="如：儿童设备晚间断网 / 异常大流量" />
        </a-form-item>
      </a-form>
    </RiskConfirmDrawer>

    <!-- Unblock RiskConfirmDrawer -->
    <RiskConfirmDrawer
      v-model:open="unblockModal"
      title="立即解封终端"
      risk-level="normal"
      :target-label="unblockTarget?.mac || ''"
      :before-text="`状态: 封禁中\n原因: ${unblockTarget?.reason || '—'}`"
      :after-text="`动作: 移出封禁列表\n状态: 立即恢复联网`"
      :loading="actingBlock"
      :dry-run-result="unblockDryResult"
      @confirm="confirmUnblock"
    />

    <!-- Live Quick-Ping Modal -->
    <a-modal v-model:open="pingModal" :title="`实时 Ping 探测 · ${pingTargetIp}`" width="560px" :footer="null">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
        <span style="font-size: 12px; color: var(--ui-text-muted)">每 1.2 秒刷新探测输出</span>
        <a-space size="small">
          <a-button size="small" type="primary" :loading="pingRunning" @click="startQuickPing">重新探测</a-button>
          <a-button size="small" @click="stopQuickPing">停止</a-button>
        </a-space>
      </div>
      <pre class="ops-code-block" style="min-height: 180px; max-height: 320px">{{ pingOutput || '正在探测...' }}</pre>
    </a-modal>

    <!-- WOL Modal -->
    <a-modal v-model:open="wolModal" title="发送 WOL 网络唤醒魔术包" @ok="submitWol">
      <a-form layout="vertical">
        <a-form-item label="目标设备 MAC 地址" required>
          <a-input v-model:value="wolMac" placeholder="aa:bb:cc:dd:ee:ff" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api, formatBytes, formatRate, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'
import RiskConfirmDrawer from '@/components/RiskConfirmDrawer.vue'

const store = useAppStore()

const primaryTabs = [
  { key: 'v4_online', label: 'IPv4 在线' },
  { key: 'v4_offline', label: 'IPv4 离线' },
  { key: 'v6_online', label: 'IPv6 在线' },
  { key: 'v6_offline', label: 'IPv6 离线' },
  { key: 'top', label: '流量排行' },
  { key: 'auth', label: '认证在线' },
]

const tab = useTabQuery(['v4_online', 'v4_offline', 'v6_online', 'v6_offline', 'top', 'auth', 'blocks', 'presence'], 'v4_online')
const keyword = ref('')
const loading = ref(false)
const rows = ref<any[]>([])

const detailOpen = ref(false)
const detailClient = ref<any>(null)

const blockModal = ref(false)
const actingBlock = ref(false)
const blockDryResult = ref('')
const blockForm = reactive({ mac: '', client_name: '', minutes: 120, reason: '' })
const unblockModal = ref(false)
const unblockTarget = ref<any>(null)
const unblockDryResult = ref('')
const pingModal = ref(false)
const pingTargetIp = ref('')
const pingOutput = ref('')
const pingRunning = ref(false)
let pingTimer: ReturnType<typeof setInterval> | null = null
const wolModal = ref(false)
const wolMac = ref('')

const onlineCols = computed(() => [
  { title: '终端名称', key: 'name', width: 170, ellipsis: true },
  { title: 'IP 地址', dataIndex: 'ip_addr', ellipsis: true },
  { title: 'MAC 地址', dataIndex: 'mac', width: 145 },
  { title: '类型', key: 'type', width: 95 },
  { title: '厂商', key: 'vendor', width: 105, ellipsis: true },
  { title: '连接数', dataIndex: 'connect_num', width: 76 },
  { title: '下行速率', key: 'down', width: 100 },
  { title: '上行速率', key: 'up', width: 100 },
  { title: '累计下行', key: 'total_down', width: 100 },
  { title: '操作', key: 'actions', width: tab.value === 'v4_online' ? 220 : 190 },
])

const offlineCols = [
  { title: '终端名称', key: 'name', width: 170, ellipsis: true },
  { title: 'IP 地址', dataIndex: 'ip_addr', ellipsis: true },
  { title: 'MAC 地址', dataIndex: 'mac', width: 145 },
  { title: '类型', key: 'type', width: 95 },
  { title: '厂商', key: 'vendor', width: 105, ellipsis: true },
  { title: '累计下行', key: 'total_down', width: 100 },
  { title: '累计上行', key: 'total_up', width: 100 },
  { title: '下线时间', key: 'logout_time', width: 150 },
  { title: '操作', key: 'actions', width: 165 },
]

const topCols = [
  { title: '排名', key: 'rank', width: 64 },
  { title: '终端名称', key: 'name', width: 180, ellipsis: true },
  { title: 'IP 地址', dataIndex: 'ip_addr', width: 135 },
  { title: 'MAC 地址', dataIndex: 'mac', width: 145 },
  { title: '累计下行', key: 'total_down', width: 110 },
  { title: '累计上行', key: 'total_up', width: 110 },
  { title: '总流量', key: 'sum_total', width: 110 },
  { title: '操作', key: 'actions', width: 165 },
]

const authCols = [
  { title: '用户名', key: 'username', width: 160, ellipsis: true },
  { title: 'IP 地址', dataIndex: 'ip_addr', ellipsis: true },
  { title: 'MAC 地址', dataIndex: 'mac', width: 145 },
  { title: '认证方式 / 套餐', key: 'auth_meta', width: 130, ellipsis: true },
  { title: '上线时间', key: 'auth_uptime', width: 160 },
  { title: '操作', key: 'actions', width: 165 },
]

const activeCols = computed(() => {
  if (tab.value === 'v4_offline' || tab.value === 'v6_offline') return offlineCols
  if (tab.value === 'top') return topCols
  if (tab.value === 'auth') return authCols
  return onlineCols.value
})

const countUnit = computed(() => (tab.value === 'blocks' || tab.value === 'presence' || tab.value === 'auth' ? '条' : '台'))

const blockCols = [
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '终端名称', dataIndex: 'client_name' },
  { title: '原因', dataIndex: 'reason' },
  { title: '状态', key: 'status', width: 120 },
  { title: '到期时间', key: 'expires' },
  { title: '操作', key: 'actions', width: 100 },
]

const presenceCols = [
  { title: '时间', dataIndex: 'time', width: 170 },
  { title: '事件类型', dataIndex: 'event', width: 110 },
  { title: '终端名称', dataIndex: 'name' },
  { title: 'IP 地址', dataIndex: 'ip' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '详情', dataIndex: 'detail' },
]

function openDetail(rec: any) {
  detailClient.value = rec
  detailOpen.value = true
}

const filteredList = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return rows.value
  return rows.value.filter((r) =>
    [
      r.comment,
      r.termname,
      r.hostname,
      r.username,
      r.ip_addr,
      r.ip,
      r.link_addr,
      r.mac,
      r.client_name,
      r.client_vendor,
      r.client_model,
      r.package_name,
      r.detail,
    ].some((v) => String(v || '').toLowerCase().includes(kw))
  )
})

const endpointMap: Record<string, string> = {
  v4_online: '/api/v1/ikuai/{id}/v4/monitoring/clients-online',
  v4_offline: '/api/v1/ikuai/{id}/v4/monitoring/clients-offline',
  v6_online: '/api/v1/ikuai/{id}/v4/monitoring/clients-ip6-online',
  v6_offline: '/api/v1/ikuai/{id}/v4/monitoring/clients-ip6-offline',
  top: '/api/v1/ikuai/{id}/v4/monitoring/clients-traffic-summary',
  auth: '/api/v1/ikuai/{id}/v4/auth/online-users',
}

function formatTs(t: any) {
  if (!t) return '—'
  if (typeof t === 'number' || /^\d{10,13}$/.test(String(t))) {
    const n = Number(t)
    const d = n < 1e12 ? dayjs.unix(n) : dayjs(n)
    return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '—'
  }
  const d = dayjs(t)
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm:ss') : '—'
}

let loadSeq = 0

async function loadTab() {
  const rid = store.activeRouterId
  const activeTab = tab.value
  if (!rid) return
  const seq = ++loadSeq
  loading.value = true
  rows.value = []
  try {
    if (activeTab === 'blocks') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/clients/blocks`, undefined, true).catch(() => [])
      if (seq !== loadSeq) return
      rows.value = Array.isArray(res) ? res : []
      return
    }
    if (activeTab === 'presence') {
      const ev = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/events`, undefined, true).catch(() => ({}))
      if (seq !== loadSeq) return
      const presArr = unwrapList(ev?.presence_events)
      const offArr = unwrapList(ev?.offline_clients)
      rows.value = [
        ...presArr.map((x: any, i: number) => ({
          _rk: `p_${i}`,
          time: x.timestamp ? dayjs.unix(Number(x.timestamp)).format('YYYY-MM-DD HH:mm:ss') : x.add_time || '—',
          event: x.type || x.action || '上下线',
          name: x.hostname || x.comment || x.termname || '—',
          ip: x.ip_addr || x.ip || '—',
          mac: x.mac || '—',
          detail: x.content || x.msg || x.interface || '—',
        })),
        ...offArr.map((x: any, i: number) => ({
          _rk: `o_${i}`,
          time: x.offline_time || x.logout_time ? formatTs(x.offline_time || x.logout_time) : '—',
          event: '离线记录',
          name: x.comment || x.hostname || x.termname || '—',
          ip: x.ip_addr || x.ip || '—',
          mac: x.mac || '—',
          detail: x.interface || x.client_model || '—',
        })),
      ]
      return
    }

    const path = (endpointMap[activeTab] || endpointMap.v4_online).replace('{id}', encodeURIComponent(rid))
    const res = await api.get(path, { limit: 200 }, true)
    if (seq !== loadSeq) return
    const arr = unwrapList(res)
    rows.value = arr.map((x: any, idx: number) => ({ ...x, _rk: `${x.ip_addr || x.username || ''}_${x.mac || ''}_${idx}` }))
  } catch (e: any) {
    if (seq !== loadSeq || e?.aborted) return
    rows.value = []
    message.error(e?.message || '加载终端数据失败')
  } finally {
    if (seq === loadSeq) {
      loading.value = false
    }
  }
}

async function convertStatic(rec: any) {
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/clients/convert-static`, {
    enabled: 'yes',
    tagname: rec.comment || rec.hostname || rec.ip_addr,
    mac: rec.mac,
    ip_addr: rec.ip_addr,
    interface: 'lan1',
  })
  message.success(`已将 ${rec.ip_addr} (${rec.mac}) 转为静态 DHCP 绑定`)
}

async function kickUser(rec: any) {
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/clients/kick`, {
    id: rec.id,
    ip_addr: rec.ip_addr,
    mac: rec.mac,
    username: rec.username,
  })
  message.success('已踢出该终端')
  loadTab()
}

function openBlockModal(rec?: any) {
  blockForm.mac = rec?.mac || ''
  blockForm.client_name = rec ? rec.comment || rec.hostname || rec.ip_addr || '' : ''
  blockForm.minutes = 120
  blockForm.reason = ''
  blockDryResult.value = ''
  blockModal.value = true
}

async function submitBlock() {
  const macs = blockForm.mac
    .split(/[,\s;，]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (macs.length === 0) {
    message.warning('请输入有效的 MAC 地址')
    return
  }
  actingBlock.value = true
  try {
    const lastResults: any[] = []
    for (const m of macs) {
      const r = await api.post(
        `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/clients/block`,
        {
          mac: m,
          client_name: blockForm.client_name,
          minutes: blockForm.minutes,
          reason: blockForm.reason,
        },
        { silent: true }
      )
      lastResults.push(r)
    }
    if (store.dryRun) {
      blockDryResult.value = JSON.stringify(lastResults, null, 2)
      message.info('封禁演练预览完成')
    } else {
      message.success(blockForm.minutes > 0 ? `已封禁 ${macs.length} 台终端（${blockForm.minutes} 分钟后自动解封）` : `已永久封禁 ${macs.length} 台终端`)
      blockModal.value = false
      loadTab()
    }
  } catch (e: any) {
    message.error(e?.message || '封禁失败')
  } finally {
    actingBlock.value = false
  }
}

function openUnblockDrawer(rec: any) {
  unblockTarget.value = rec
  unblockDryResult.value = ''
  unblockModal.value = true
}

async function confirmUnblock() {
  if (!unblockTarget.value?.mac) return
  actingBlock.value = true
  try {
    const r = await api.post(
      `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/clients/unblock`,
      { mac: unblockTarget.value.mac },
      { silent: true }
    )
    if (store.dryRun) {
      unblockDryResult.value = JSON.stringify(r, null, 2)
      message.info('解封演练预览完成')
    } else {
      message.success(`已解封 ${unblockTarget.value.mac}`)
      unblockModal.value = false
      loadTab()
    }
  } catch (e: any) {
    message.error(e?.message || '解封失败')
  } finally {
    actingBlock.value = false
  }
}

function stopQuickPing() {
  if (pingTimer) {
    clearInterval(pingTimer)
    pingTimer = null
  }
  pingRunning.value = false
}

async function pollQuickPing() {
  try {
    const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/diagnostics/ping`, undefined, true)
    const rows = Array.isArray(res?.data) ? res.data : []
    pingOutput.value = rows[0]?.response || '等待探测响应...'
    if (rows[0]?.status === 0) stopQuickPing()
  } catch {}
}

async function startQuickPing() {
  if (!pingTargetIp.value) return
  try {
    const proto = pingTargetIp.value.includes(':') ? 'ipv6' : 'ipv4'
    await api.post(
      `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/diagnostics/ping/start`,
      { interface: 'auto', host: pingTargetIp.value, proto, l4proto: 'icmp', count: 6 },
      { silent: true }
    )
    if (store.dryRun) {
      pingOutput.value = `[演练模式] 已跳过实机 Ping ${pingTargetIp.value}`
      return
    }
    stopQuickPing()
    pingRunning.value = true
    pingOutput.value = `正在探测 ${pingTargetIp.value}...`
    pingTimer = setInterval(pollQuickPing, 1200)
    pollQuickPing()
  } catch (e: any) {
    pingOutput.value = `探测失败：${e?.message || '路由器不可用'}`
    stopQuickPing()
  }
}

function quickPingClient(rec: any) {
  pingTargetIp.value = rec.ip_addr || rec.ip || ''
  pingModal.value = true
  pingOutput.value = ''
  startQuickPing()
}

function askAIClient(rec: any) {
  const label = rec.comment || rec.hostname || rec.termname || rec.ip_addr || rec.mac
  store.openCopilotWithPrompt(`请帮我排查在线终端 ${label}（IP: ${rec.ip_addr || '—'}, MAC: ${rec.mac || '—'}）当前上下行速率与连接数是否异常`)
}

function exportCsv() {
  const list = filteredList.value
  if (list.length === 0) {
    message.info('当前列表为空，无需导出')
    return
  }
  const headers = ['IP', 'MAC', '名称', '类型', '厂商', '连接数', '下行KB/s', '上行KB/s', '累计下行Bytes', '累计上行Bytes']
  const escapeCell = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [headers.join(',')]
  for (const r of list) {
    const totalDown = r.sum_total_down ?? r.total_down ?? r.down_bytes ?? 0
    const totalUp = r.sum_total_up ?? r.total_up ?? r.up_bytes ?? 0
    lines.push([
      r.ip_addr || r.ip || '',
      r.mac || '',
      r.comment || r.hostname || r.termname || r.username || '',
      r.client_type || r.auth_type || '',
      r.client_vendor || r.vendor || '',
      r.connect_num ?? 0,
      r.download_rate ?? r.download ?? 0,
      r.upload_rate ?? r.upload ?? 0,
      totalDown,
      totalUp,
    ].map(escapeCell).join(','))
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ikuai-clients-${tab.value}-${store.activeRouterId || 'router'}-${dayjs().format('YYYYMMDD-HHmm')}.csv`
  a.click()
  URL.revokeObjectURL(url)
  message.success(`已导出 ${list.length} 条终端记录`)
}

onBeforeUnmount(() => stopQuickPing())

function openWolModal() {
  wolMac.value = ''
  wolModal.value = true
}

async function sendWol(mac: string) {
  await api.post('/api/v1/wol/wake', { mac, router_id: store.activeRouterId })
  message.success(`已向 ${mac} 发送 WOL 唤醒魔术包`)
}

async function submitWol() {
  if (!wolMac.value.trim()) {
    message.warning('请输入 MAC 地址')
    return
  }
  await sendWol(wolMac.value.trim())
  wolModal.value = false
}

async function saveToWol(rec: any) {
  const name = rec.comment || rec.hostname || rec.termname || rec.ip_addr || rec.mac
  await api.post('/api/v1/wol/devices', {
    name,
    mac: rec.mac,
    router_name: store.activeRouterId,
    comment: rec.ip_addr || '',
  })
  message.success(`已将 ${name} (${rec.mac}) 加入 WOL 常用开机名录`)
}

watch(tab, () => loadTab())
watch(() => store.activeRouterId, loadTab)
onMounted(() => {
  document.title = '终端 · iKuai 路由器管理'
  loadTab()
})
</script>
