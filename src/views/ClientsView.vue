<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">终端</h1>
        <p class="page-desc">在线与离线终端、流量排行、认证用户、上下线事件、定时断网封禁与 WOL 网络唤醒</p>
      </div>
      <a-space>
        <a-input-search v-model:value="keyword" placeholder="筛选名称 / IP / MAC" style="width: 240px" allow-clear />
        <a-button @click="openBlockModal()">手动封禁 MAC</a-button>
        <a-button @click="openWolModal">WOL 唤醒</a-button>
        <a-button type="primary" :loading="loading" @click="loadTab">刷新</a-button>
      </a-space>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadTab">
        <a-tab-pane key="v4_online" tab="IPv4 在线" />
        <a-tab-pane key="v4_offline" tab="IPv4 离线" />
        <a-tab-pane key="v6_online" tab="IPv6 在线" />
        <a-tab-pane key="v6_offline" tab="IPv6 离线" />
        <a-tab-pane key="top" tab="流量排行" />
        <a-tab-pane key="auth" tab="认证在线" />
        <a-tab-pane key="blocks" tab="定时封禁" />
        <a-tab-pane key="presence" tab="上下线事件" />
      </a-tabs>

      <!-- Timed Blocks Table -->
      <a-table
        v-if="tab === 'blocks'"
        :dataSource="filteredList"
        :columns="blockCols"
        row-key="id"
        size="small"
        :pagination="{ pageSize: 15 }"
      >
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
            <a-popconfirm v-if="record.status === 'active'" title="确认立即解封该 MAC？" @confirm="unblockClient(record.mac)">
              <a-button size="small">立即解封</a-button>
            </a-popconfirm>
          </template>
        </template>
      </a-table>

      <!-- Presence Events Table -->
      <a-table
        v-else-if="tab === 'presence'"
        :dataSource="filteredList"
        :columns="presenceCols"
        row-key="_rk"
        size="small"
        :pagination="{ pageSize: 15 }"
      />

    <!-- Standard Clients Table -->
    <div v-else class="flat-table-wrap">
    <a-table
      :dataSource="filteredList"
      :columns="cols"
      row-key="_rk"
      size="small"
      :pagination="{ pageSize: 15 }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'name'">
          <strong>{{ record.comment || record.termname || record.hostname || record.ip_addr || '—' }}</strong>
        </template>
        <template v-else-if="column.key === 'rate'">
          <span class="tabular-nums">↓ {{ formatRate(record.download_rate ?? record.download ?? 0, true) }} · ↑ {{ formatRate(record.upload_rate ?? record.upload ?? 0, true) }}</span>
        </template>
        <template v-else-if="column.key === 'total'">
          <span class="tabular-nums">↓ {{ formatBytes(record.total_down || record.down_bytes || 0) }} · ↑ {{ formatBytes(record.total_up || record.up_bytes || 0) }}</span>
        </template>
          <template v-else-if="column.key === 'actions'">
            <a-space>
              <a-button
                v-if="tab === 'v4_online' && record.mac && record.ip_addr"
                size="small"
                @click="convertStatic(record)"
              >
                转静态
              </a-button>
              <a-button
                v-if="record.mac"
                size="small"
                @click="saveToWol(record)"
              >
                加 WOL
              </a-button>
              <a-button
                v-if="record.mac"
                size="small"
                danger
                @click="openBlockModal(record)"
              >
                定时断网
              </a-button>
              <a-button
                v-if="record.mac"
                size="small"
                @click="sendWol(record.mac)"
              >
                WOL
              </a-button>
              <a-popconfirm v-if="tab === 'auth'" title="确认强制下线该认证用户？" @confirm="kickUser(record)">
                <a-button size="small" danger>踢出</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>
    </div>

    <!-- Timed Block Modal -->
    <a-modal v-model:open="blockModal" title="定时断网 / MAC 封禁" @ok="submitBlock">
      <a-alert
        type="warning"
        show-icon
        message="仅在路由器处于 MAC 黑名单模式下生效；白名单模式下系统会自动阻止以防误放行。"
        style="margin-bottom: 12px"
      />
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
          <a-input v-model:value="blockForm.reason" placeholder="如：儿童设备晚间断网" />
        </a-form-item>
      </a-form>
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
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api, formatBytes, formatRate } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const tab = useTabQuery(['v4_online', 'v4_offline', 'v6_online', 'v6_offline', 'top', 'auth', 'blocks', 'presence'], 'v4_online')
const keyword = ref('')
const loading = ref(false)
const rows = ref<any[]>([])

const blockModal = ref(false)
const blockForm = reactive({ mac: '', client_name: '', minutes: 120, reason: '' })
const wolModal = ref(false)
const wolMac = ref('')

const cols = [
  { title: '终端名称', key: 'name' },
  { title: 'IP 地址', dataIndex: 'ip_addr' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '接口', dataIndex: 'interface' },
  { title: '当前速率', key: 'rate' },
  { title: '累计流量', key: 'total' },
  { title: '连接数', dataIndex: 'connect_num' },
  { title: '操作', key: 'actions', width: 210 },
]

const blockCols = [
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '终端名', dataIndex: 'client_name' },
  { title: '规则标签', dataIndex: 'rule_tag' },
  { title: '到期时间', key: 'expires' },
  { title: '原因', dataIndex: 'reason' },
  { title: '状态', key: 'status' },
  { title: '操作', key: 'actions', width: 110 },
]

const presenceCols = [
  { title: '时间', dataIndex: 'time', width: 170 },
  { title: '事件类型', dataIndex: 'event', width: 110 },
  { title: '终端名称', dataIndex: 'name' },
  { title: 'IP 地址', dataIndex: 'ip' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '详情', dataIndex: 'detail' },
]

const filteredList = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return rows.value
  return rows.value.filter((r) =>
    [r.comment, r.termname, r.hostname, r.ip_addr, r.ip, r.mac, r.client_name, r.username, r.detail].some((v) =>
      String(v || '').toLowerCase().includes(kw)
    )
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
  return t ? dayjs(t).format('MM-DD HH:mm:ss') : '—'
}

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  loading.value = true
  try {
    if (tab.value === 'blocks') {
      const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/clients/blocks`, undefined, true).catch(() => [])
      rows.value = Array.isArray(res) ? res : []
      return
    }
    if (tab.value === 'presence') {
      const ev = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/tools/events`, undefined, true).catch(() => ({}))
      const presArr = Array.isArray(ev?.presence_events)
        ? ev.presence_events
        : Array.isArray(ev?.presence_events?.data)
          ? ev.presence_events.data
          : []
      const offArr = Array.isArray(ev?.offline_clients)
        ? ev.offline_clients
        : Array.isArray(ev?.offline_clients?.data)
          ? ev.offline_clients.data
          : []
      const merged = [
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
          time: x.offline_time ? formatTs(x.offline_time) : '—',
          event: '离线记录',
          name: x.comment || x.hostname || x.termname || '—',
          ip: x.ip_addr || x.ip || '—',
          mac: x.mac || '—',
          detail: x.interface || '—',
        })),
      ]
      rows.value = merged
      return
    }

    const path = (endpointMap[tab.value] || endpointMap.v4_online).replace('{id}', encodeURIComponent(rid))
    const res = await api.get(path, { limit: 200 }, true)
    const arr = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []
    rows.value = arr.map((x: any, idx: number) => ({ ...x, _rk: `${x.ip_addr || ''}_${x.mac || ''}_${idx}` }))
  } finally {
    loading.value = false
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
  for (const m of macs) {
    await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/clients/block`, {
      mac: m,
      client_name: blockForm.client_name,
      minutes: blockForm.minutes,
      reason: blockForm.reason,
    })
  }
  message.success(blockForm.minutes > 0 ? `已封禁 ${macs.length} 台终端（${blockForm.minutes} 分钟后自动解封）` : `已永久封禁 ${macs.length} 台终端`)
  blockModal.value = false
  loadTab()
}

async function unblockClient(mac: string) {
  await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/clients/unblock`, { mac })
  message.success(`已解封 ${mac}`)
  loadTab()
}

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

watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
