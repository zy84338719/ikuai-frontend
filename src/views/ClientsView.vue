<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">终端</h1>
        <p class="page-desc">在线与离线终端、IPv4/IPv6、流量排行、认证在线用户、强制下线与一键转静态绑定</p>
      </div>
      <a-space>
        <a-input-search v-model:value="keyword" placeholder="筛选名称 / IP / MAC" style="width: 240px" allow-clear />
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
      </a-tabs>

      <a-table :dataSource="filteredList" :columns="cols" row-key="_rk" size="small" :pagination="{ pageSize: 15 }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <strong>{{ record.comment || record.termname || record.hostname || record.ip_addr || '—' }}</strong>
          </template>
          <template v-else-if="column.key === 'rate'">
            <span class="tabular-nums">↓ {{ formatRate(record.download_rate || 0, true) }} · ↑ {{ formatRate(record.upload_rate || 0, true) }}</span>
          </template>
          <template v-else-if="column.key === 'total'">
            <span class="tabular-nums">↓ {{ formatBytes(record.download || 0) }} · ↑ {{ formatBytes(record.upload || 0) }}</span>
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
              <a-popconfirm v-if="tab === 'auth'" title="确认强制下线该认证用户？" @confirm="kickUser(record)">
                <a-button size="small" danger>踢出</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api, formatBytes, formatRate } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const tab = ref('v4_online')
const keyword = ref('')
const loading = ref(false)
const rows = ref<any[]>([])

const cols = [
  { title: '终端名称', key: 'name' },
  { title: 'IP 地址', dataIndex: 'ip_addr' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '接口', dataIndex: 'interface' },
  { title: '当前速率', key: 'rate' },
  { title: '累计流量', key: 'total' },
  { title: '连接数', dataIndex: 'connect_num' },
  { title: '操作', key: 'actions', width: 120 },
]

const filteredList = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return rows.value
  return rows.value.filter((r) =>
    [r.comment, r.termname, r.hostname, r.ip_addr, r.mac, r.username].some((v) =>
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

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  loading.value = true
  try {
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

watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
