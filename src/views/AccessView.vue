<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">接入服务</h1>
        <p class="page-desc">VPN 服务与客户端（PPTP / L2TP / OpenVPN / WireGuard）、无线管理与 Portal 认证</p>
      </div>
      <a-button type="primary" :loading="loading" @click="loadTab">刷新</a-button>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadTab">
        <a-tab-pane key="vpn-pptp" tab="PPTP" />
        <a-tab-pane key="vpn-l2tp" tab="L2TP" />
        <a-tab-pane key="vpn-openvpn" tab="OpenVPN" />
        <a-tab-pane key="vpn-wg" tab="WireGuard" />
        <a-tab-pane key="wireless" tab="无线" />
        <a-tab-pane key="auth" tab="Web 认证 / 账号" />
      </a-tabs>

      <!-- VPN Servers & Clients -->
      <template v-if="tab.startsWith('vpn-')">
        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="服务状态">
            <a-tag :color="serverCfg.enabled === 'yes' || serverCfg.enabled === true ? 'green' : 'default'">
              {{ serverCfg.enabled === 'yes' || serverCfg.enabled === true ? '已启用' : '未启用' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="端口 / 监听">{{ serverCfg.port || serverCfg.listen_port || '—' }}</a-descriptions-item>
          <a-descriptions-item label="服务器 IP / 网段">{{ serverCfg.server_ip || serverCfg.subnet || serverCfg.addr_pool || '—' }}</a-descriptions-item>
          <a-descriptions-item label="DNS">{{ serverCfg.dns1 || '—' }} / {{ serverCfg.dns2 || '—' }}</a-descriptions-item>
        </a-descriptions>

        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
          <h4 style="margin: 0">客户端列表（{{ items.length }}）</h4>
          <a-button size="small" type="primary" @click="addModal = true">新增客户端</a-button>
        </div>
        <a-table :dataSource="items" :columns="vpnCols" row-key="id" size="small" :pagination="false">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'action'">
              <a-popconfirm title="确认删除？" @confirm="deleteItem(record.id)">
                <a-button size="small" danger>删除</a-button>
              </a-popconfirm>
            </template>
          </template>
        </a-table>
      </template>

      <!-- Wireless -->
      <template v-else-if="tab === 'wireless'">
        <h4 style="margin: 4px 0 10px">无线 VLAN 规则</h4>
        <a-table :dataSource="wirelessVlans" :columns="genericNameCols" row-key="id" size="small" :pagination="false" style="margin-bottom: 18px" />
        <h4 style="margin: 4px 0 10px">无线黑名单</h4>
        <a-table :dataSource="wirelessBlacks" :columns="genericNameCols" row-key="id" size="small" :pagination="false" />
      </template>

      <!-- Auth -->
      <template v-else>
        <h4 style="margin: 4px 0 10px">Portal 认证服务端</h4>
        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="启用状态">{{ authServer.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="认证端口">{{ authServer.port || '—' }}</a-descriptions-item>
        </a-descriptions>
        <h4 style="margin: 4px 0 10px">认证账号（{{ authAccounts.length }}）</h4>
        <a-table :dataSource="authAccounts" :columns="authCols" row-key="id" size="small" :pagination="false" />
      </template>
    </div>

    <a-modal v-model:open="addModal" title="新增客户端" @ok="saveClient">
      <a-form layout="vertical">
        <a-form-item label="名称 / 账号" required><a-input v-model:value="newClient.tagname" /></a-form-item>
        <a-form-item label="密码"><a-input-password v-model:value="newClient.password" /></a-form-item>
        <a-form-item label="备注"><a-input v-model:value="newClient.comment" /></a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const tab = useTabQuery(['vpn-pptp', 'vpn-l2tp', 'vpn-openvpn', 'vpn-wg', 'wireless', 'auth'], 'vpn-pptp')
const loading = ref(false)
const serverCfg = ref<any>({})
const items = ref<any[]>([])
const wirelessVlans = ref<any[]>([])
const wirelessBlacks = ref<any[]>([])
const authServer = ref<any>({})
const authAccounts = ref<any[]>([])
const addModal = ref(false)
const newClient = reactive({ tagname: '', password: '', comment: '' })

const vpnCols = [
  { title: 'ID', dataIndex: 'id', width: 70 },
  { title: '名称 / 账号', customRender: ({ record }: any) => record.tagname || record.username || record.name || '—' },
  { title: '分配 IP', customRender: ({ record }: any) => record.ip_addr || record.pwd || '—' },
  { title: '备注', dataIndex: 'comment' },
  { title: '操作', key: 'action', width: 90 },
]

const genericNameCols = [
  { title: 'ID', dataIndex: 'id', width: 70 },
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.ssid || record.name || record.mac || '—' },
  { title: '值 / 规则', customRender: ({ record }: any) => record.mac || record.vlan_id || record.comment || '—' },
]

const authCols = [
  { title: '账号', dataIndex: 'username' },
  { title: '套餐', dataIndex: 'package' },
  { title: '状态', dataIndex: 'enabled' },
  { title: '备注', dataIndex: 'comment' },
]

function pickArr(r: any): any[] {
  const a = Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []
  return a.map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
}

function clientPath() {
  if (tab.value === 'vpn-pptp') return '/vpn/pptp/clients'
  if (tab.value === 'vpn-l2tp') return '/vpn/l2tp/clients'
  if (tab.value === 'vpn-openvpn') return '/vpn/openvpn/users'
  if (tab.value === 'vpn-wg') return '/vpn/wireguard/peers'
  return '/vpn/pptp/clients'
}

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  loading.value = true
  try {
    if (tab.value.startsWith('vpn-')) {
      const srvPath =
        tab.value === 'vpn-wg'
          ? '/vpn/wireguard'
          : `/vpn/${tab.value.replace('vpn-', '')}/services`
      const [cfg, list] = await Promise.all([
        api.v4Get(rid, srvPath, undefined, true).catch(() => ({})),
        api.v4Get(rid, clientPath(), { limit: 100 }, true).catch(() => []),
      ])
      serverCfg.value = cfg || {}
      items.value = pickArr(list)
    } else if (tab.value === 'wireless') {
      const [vl, bl] = await Promise.all([
        api.v4Get(rid, '/wireless/vlan-rules', { limit: 100 }, true).catch(() => []),
        api.v4Get(rid, '/wireless/mac-blacklist', { limit: 100 }, true).catch(() => []),
      ])
      wirelessVlans.value = pickArr(vl)
      wirelessBlacks.value = pickArr(bl)
    } else {
      const [srv, acc] = await Promise.all([
        api.v4Get(rid, '/auth/web/services', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/auth/users', { limit: 100 }, true).catch(() => []),
      ])
      authServer.value = srv || {}
      authAccounts.value = pickArr(acc)
    }
  } finally {
    loading.value = false
  }
}

async function saveClient() {
  await api.v4Post(store.activeRouterId, clientPath(), {
    enabled: 'yes',
    tagname: newClient.tagname,
    username: newClient.tagname,
    password: newClient.password,
    comment: newClient.comment,
  })
  message.success('已添加客户端')
  addModal.value = false
  loadTab()
}

async function deleteItem(id: any) {
  await api.v4Delete(store.activeRouterId, `${clientPath()}/${id}`)
  message.success('已删除')
  loadTab()
}

watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
