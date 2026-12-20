<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">接入服务</h1>
        <p class="page-desc">VPN 服务与客户端（PPTP / L2TP / OpenVPN / WireGuard）、无线管理与 Portal 认证</p>
      </div>
      <div class="page-actions">
        <a-button size="small" @click="router.push('/clients?tab=auth')">认证在线终端 →</a-button>
        <a-button type="primary" size="small" :loading="loading" @click="loadTab">刷新</a-button>
      </div>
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
        <div class="setting-row" style="margin-bottom: 14px">
          <div>
            <div style="font-weight: 600; color: var(--ui-text-highlighted)">
              {{ tab.replace('vpn-', '').toUpperCase() }} 服务端状态
              <a-tag :color="isVpnServerEnabled ? 'green' : 'default'" style="margin-left: 6px">
                {{ isVpnServerEnabled ? '已启用' : '未启用' }}
              </a-tag>
            </div>
            <div class="tabular-nums" style="font-size: 12px; color: var(--ui-text-muted); margin-top: 2px">
              端口: {{ serverCfg.port || serverCfg.listen_port || '—' }} · 网段: {{ serverCfg.server_ip || serverCfg.subnet || serverCfg.addr_pool || '—' }} · DNS: {{ serverCfg.dns1 || '—' }}
            </div>
          </div>
          <a-space>
            <a-button size="small" @click="openServerEdit">编辑服务端参数</a-button>
            <a-switch :checked="isVpnServerEnabled" @change="(v: any) => toggleVpnServer(Boolean(v))" />
          </a-space>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
          <h4 style="margin: 0; color: var(--ui-text-highlighted)">客户端列表（{{ items.length }}）</h4>
          <a-button size="small" type="primary" @click="addModal = true">新增客户端</a-button>
        </div>
        <a-table :dataSource="items" :columns="vpnCols" row-key="id" size="small" :pagination="false">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'enabled'">
              <a-switch
                size="small"
                :checked="record.enabled !== 'no' && record.enabled !== false"
                @change="(v: any) => toggleVpnClient(record, Boolean(v))"
              />
            </template>
            <template v-else-if="column.key === 'action'">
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
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
          <h4 style="margin: 0; color: var(--ui-text-highlighted)">Portal 认证服务端</h4>
          <a-button size="small" type="primary" @click="addModal = true">新增认证账号</a-button>
        </div>
        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
          <a-descriptions-item label="启用状态">{{ authServer.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
          <a-descriptions-item label="认证端口">{{ authServer.port || '—' }}</a-descriptions-item>
        </a-descriptions>
        <h4 style="margin: 4px 0 10px; color: var(--ui-text-highlighted)">认证账号（{{ authAccounts.length }}）</h4>
        <a-table :dataSource="authAccounts" :columns="authCols" row-key="id" size="small" :pagination="false">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'action'">
              <a-popconfirm title="确认删除该认证账号？" @confirm="deleteAuthUser(record.id)">
                <a-button size="small" type="text" danger>删除</a-button>
              </a-popconfirm>
            </template>
          </template>
        </a-table>
      </template>
    </div>

    <a-modal v-model:open="addModal" :title="tab === 'auth' ? '新增 Web 认证账号' : '新增 VPN 客户端'" @ok="saveClient">
      <a-form layout="vertical">
        <a-form-item label="名称 / 账号" required><a-input v-model:value="newClient.tagname" /></a-form-item>
        <a-form-item label="密码"><a-input-password v-model:value="newClient.password" /></a-form-item>
        <a-form-item label="备注"><a-input v-model:value="newClient.comment" /></a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="srvEditModal" :title="`编辑 ${tab.replace('vpn-', '').toUpperCase()} 服务端参数`" @ok="saveServerEdit">
      <a-form layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12"><a-form-item label="监听端口"><a-input-number v-model:value="srvForm.port" :min="1" :max="65535" style="width: 100%" /></a-form-item></a-col>
          <a-col :span="12"><a-form-item label="启用状态"><a-switch v-model:checked="srvForm.enabled" /></a-form-item></a-col>
        </a-row>
        <a-form-item label="服务器 IP / 网段"><a-input v-model:value="srvForm.server_ip" placeholder="如 10.10.40.1 或 10.10.40.0/24" /></a-form-item>
        <a-row :gutter="12">
          <a-col :span="12"><a-form-item label="主 DNS"><a-input v-model:value="srvForm.dns1" placeholder="223.5.5.5" /></a-form-item></a-col>
          <a-col :span="12"><a-form-item label="备 DNS"><a-input v-model:value="srvForm.dns2" placeholder="119.29.29.29" /></a-form-item></a-col>
        </a-row>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const router = useRouter()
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
const srvEditModal = ref(false)
const srvForm = reactive({ port: 1723, enabled: false, server_ip: '', dns1: '223.5.5.5', dns2: '' })

const isVpnServerEnabled = computed(() => Boolean(serverCfg.value?.enabled === 'yes' || serverCfg.value?.enabled === true))

const vpnCols = [
  { title: 'ID', dataIndex: 'id', width: 65 },
  { title: '名称 / 账号', customRender: ({ record }: any) => record.tagname || record.username || record.name || '—' },
  { title: '分配 IP', customRender: ({ record }: any) => record.ip_addr || record.pwd || '—' },
  { title: '备注', dataIndex: 'comment' },
  { title: '启用', key: 'enabled', width: 76 },
  { title: '操作', key: 'action', width: 84 },
]

async function toggleVpnServer(enabled: boolean) {
  const rid = store.activeRouterId
  const srvPath = tab.value === 'vpn-wg' ? '/vpn/wireguard' : `/vpn/${tab.value.replace('vpn-', '')}/services`
  try {
    if (tab.value === 'vpn-wg' && serverCfg.value?.id) {
      await api.v4Patch(rid, `${srvPath}/${serverCfg.value.id}`, { enabled: enabled ? 'yes' : 'no' })
    } else {
      await api.v4Put(rid, srvPath, { ...serverCfg.value, enabled: enabled ? 'yes' : 'no' }, store.dryRun)
    }
    message.success(store.dryRun ? 'VPN 服务端开关演练完成' : (enabled ? '已启用 VPN 服务端' : '已停用 VPN 服务端'))
    if (!store.dryRun) loadTab()
  } catch (e: any) {
    message.error(e?.message || '更新 VPN 服务端状态失败')
  }
}

async function toggleVpnClient(rec: any, enabled: boolean) {
  try {
    await api.v4Patch(store.activeRouterId, `${clientPath()}/${rec.id}`, { enabled: enabled ? 'yes' : 'no' })
    message.success(enabled ? '已启用客户端' : '已停用客户端')
    loadTab()
  } catch (e: any) {
    message.error(e?.message || '更新客户端状态失败')
  }
}

const genericNameCols = [
  { title: 'ID', dataIndex: 'id', width: 70 },
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.ssid || record.name || record.mac || '—' },
  { title: '值 / 规则', customRender: ({ record }: any) => record.mac || record.vlan_id || record.comment || '—' },
]

const authCols = [
  { title: '账号', dataIndex: 'username' },
  { title: '套餐', dataIndex: 'package' },
  { title: '状态', dataIndex: 'enabled', width: 90 },
  { title: '备注', dataIndex: 'comment' },
  { title: '操作', key: 'action', width: 80 },
]

function openServerEdit() {
  srvForm.port = Number(serverCfg.value?.port || serverCfg.value?.listen_port || 1723)
  srvForm.enabled = isVpnServerEnabled.value
  srvForm.server_ip = serverCfg.value?.server_ip || serverCfg.value?.subnet || serverCfg.value?.addr_pool || ''
  srvForm.dns1 = serverCfg.value?.dns1 || '223.5.5.5'
  srvForm.dns2 = serverCfg.value?.dns2 || ''
  srvEditModal.value = true
}

async function saveServerEdit() {
  const rid = store.activeRouterId
  const srvPath = tab.value === 'vpn-wg' ? '/vpn/wireguard' : `/vpn/${tab.value.replace('vpn-', '')}/services`
  try {
    await api.v4Put(
      rid,
      srvPath,
      { ...serverCfg.value, port: srvForm.port, server_ip: srvForm.server_ip, dns1: srvForm.dns1, dns2: srvForm.dns2, enabled: srvForm.enabled ? 'yes' : 'no' },
      store.dryRun
    )
    message.success(store.dryRun ? 'VPN 服务端编辑演练完成' : 'VPN 服务端配置已保存')
    srvEditModal.value = false
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '保存服务端配置失败')
  }
}

async function deleteAuthUser(id: any) {
  try {
    await api.v4Delete(store.activeRouterId, `/auth/users/${id}`, store.dryRun)
    message.success(store.dryRun ? '删除演练完成' : '认证账号已删除')
    if (!store.dryRun) await loadTab()
  } catch (e: any) {
    message.error(e?.message || '删除账号失败')
  }
}

function pickArr(r: any): any[] {
  return unwrapList(r).map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
}

function clientPath() {
  if (tab.value === 'vpn-pptp') return '/vpn/pptp/clients'
  if (tab.value === 'vpn-l2tp') return '/vpn/l2tp/clients'
  if (tab.value === 'vpn-openvpn') return '/vpn/openvpn/clients'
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
        api.v4Get(rid, '/wireless/vlan/rules', { limit: 100 }, true).catch(() => []),
        api.v4Get(rid, '/wireless/access-control/rules', { limit: 100 }, true).catch(() => []),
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
