<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">网络</h1>
        <p class="page-desc">接口、DNS、DHCP、VLAN、PPPoE 与 NAT 端口映射配置（支持直连与跨网 Agent）</p>
      </div>
      <a-button type="primary" :loading="loading" @click="loadTab">刷新</a-button>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadTab">
        <!-- Interfaces -->
        <a-tab-pane key="interfaces" tab="接口与物理网卡">
          <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
            <a-descriptions-item label="主机名">{{ sysBasic.hostname || sysBasic.name || '—' }}</a-descriptions-item>
            <a-descriptions-item label="时区">{{ sysBasic.timezone || 'UTC+8' }}</a-descriptions-item>
            <a-descriptions-item label="BBR 拥塞控制">{{ kernel.bbr ? '已开启' : '未开启' }}</a-descriptions-item>
            <a-descriptions-item label="ESTABLISHED 超时">{{ kernel.est_timeout ? `${kernel.est_timeout}s` : '—' }}</a-descriptions-item>
          </a-descriptions>

          <h4 style="margin: 8px 0">接口流量与地址</h4>
          <a-table :dataSource="interfaces" :columns="ifaceCols" row-key="interface" size="small" :pagination="false" />
        </a-tab-pane>

        <!-- DNS -->
        <a-tab-pane key="dns" tab="DNS">
          <a-descriptions bordered size="small" :column="2" style="margin-bottom: 16px">
            <a-descriptions-item label="DNS1">{{ dns.config?.dns1 || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DNS2">{{ dns.config?.dns2 || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DoT / DoH">{{ dns.config?.query || '未配置' }}</a-descriptions-item>
            <a-descriptions-item label="缓存 TTL">{{ dns.config?.cacheTtl ?? dns.config?.cache_ttl ?? 300 }}s</a-descriptions-item>
          </a-descriptions>
          <h4 style="margin: 8px 0">DNS 查询统计</h4>
          <a-table :dataSource="dnsStats" :columns="dnsStatCols" row-key="id" size="small" :pagination="false" />
        </a-tab-pane>

        <!-- DHCP -->
        <a-tab-pane key="dhcp" tab="DHCP">
          <h4 style="margin: 4px 0 10px">DHCP 地址池</h4>
          <a-table :dataSource="dhcpServices" :columns="dhcpCols" row-key="id" size="small" :pagination="false" style="margin-bottom: 20px" />

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
            <h4 style="margin: 0">DHCP 静态绑定（{{ dhcpStatics.length }} 条）</h4>
            <a-button size="small" type="primary" @click="openAddStatic">新增静态绑定</a-button>
          </div>
          <a-table :dataSource="dhcpStatics" :columns="dhcpStaticCols" row-key="id" size="small" :pagination="{ pageSize: 10 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'enabled'">
                <a-tag :color="record.enabled === 'yes' || record.enabled === true ? 'green' : 'default'">
                  {{ record.enabled === 'yes' || record.enabled === true ? '启用' : '停用' }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-popconfirm title="确认删除该静态绑定？" @confirm="deleteStatic(record.id)">
                  <a-button size="small" danger>删除</a-button>
                </a-popconfirm>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- VLAN -->
        <a-tab-pane key="vlan" tab="VLAN">
          <div style="margin-bottom: 10px; text-align: right">
            <a-button size="small" type="primary" @click="vlanModal = true">新增 VLAN</a-button>
          </div>
          <a-table :dataSource="vlans" :columns="vlanCols" row-key="id" size="small" :pagination="false" />
        </a-tab-pane>

        <!-- PPPoE -->
        <a-tab-pane key="pppoe" tab="PPPoE">
          <a-descriptions bordered size="small" :column="2">
            <a-descriptions-item label="状态">{{ pppoe.config?.enabled ? '已启用' : '未启用' }}</a-descriptions-item>
            <a-descriptions-item label="绑定接口">{{ pppoe.config?.interface || 'lan1' }}</a-descriptions-item>
            <a-descriptions-item label="地址池">{{ pppoe.config?.pool || '—' }}</a-descriptions-item>
            <a-descriptions-item label="服务器 IP">{{ pppoe.config?.serverIp || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DNS1">{{ pppoe.config?.dns1 || '—' }}</a-descriptions-item>
            <a-descriptions-item label="DNS2">{{ pppoe.config?.dns2 || '—' }}</a-descriptions-item>
          </a-descriptions>
        </a-tab-pane>

        <!-- NAT / DNAT / DMZ -->
        <a-tab-pane key="nat" tab="NAT / 端口映射">
          <h4 style="margin: 4px 0 10px">端口映射（DNAT）</h4>
          <a-table :dataSource="dnatList" :columns="dnatCols" row-key="id" size="small" :pagination="false" style="margin-bottom: 20px" />
          <h4 style="margin: 4px 0 10px">DMZ 主机</h4>
          <a-table :dataSource="dmzList" :columns="dmzCols" row-key="id" size="small" :pagination="false" />
        </a-tab-pane>
      </a-tabs>
    </div>

    <a-modal v-model:open="staticModal" title="新增 DHCP 静态绑定" @ok="saveStatic">
      <a-form layout="vertical">
        <a-form-item label="名称 (tagname)" required><a-input v-model:value="staticForm.tagname" /></a-form-item>
        <a-form-item label="MAC 地址" required><a-input v-model:value="staticForm.mac" placeholder="aa:bb:cc:dd:ee:ff" /></a-form-item>
        <a-form-item label="IP 地址" required><a-input v-model:value="staticForm.ip_addr" placeholder="10.10.30.60" /></a-form-item>
        <a-form-item label="备注"><a-input v-model:value="staticForm.comment" /></a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="vlanModal" title="新增 VLAN" @ok="saveVlan">
      <a-form layout="vertical">
        <a-form-item label="VLAN ID" required><a-input-number v-model:value="vlanForm.id" :min="2" :max="4094" style="width: 100%" /></a-form-item>
        <a-form-item label="VLAN 名称" required><a-input v-model:value="vlanForm.name" /></a-form-item>
        <a-form-item label="绑定物理网口"><a-input v-model:value="vlanForm.interface" placeholder="eth3" /></a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api, formatRate } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const tab = ref('interfaces')
const loading = ref(false)

const sysBasic = ref<any>({})
const kernel = ref<any>({})
const interfaces = ref<any[]>([])
const dns = ref<any>({})
const dhcpServices = ref<any[]>([])
const dhcpStatics = ref<any[]>([])
const vlans = ref<any[]>([])
const pppoe = ref<any>({})
const dnatList = ref<any[]>([])
const dmzList = ref<any[]>([])

const staticModal = ref(false)
const staticForm = reactive({ tagname: '', mac: '', ip_addr: '', comment: '' })
const vlanModal = ref(false)
const vlanForm = reactive({ id: 10, name: 'vlan10', interface: 'eth3' })

const ifaceCols = [
  { title: '接口', dataIndex: 'interface' },
  { title: 'IP 地址', dataIndex: 'addr' },
  { title: '连接类型', dataIndex: 'connect_type' },
  { title: '实时下行', customRender: ({ record }: any) => formatRate(record.download_rate || record.down || 0, true) },
  { title: '实时上行', customRender: ({ record }: any) => formatRate(record.upload_rate || record.up || 0, true) },
]

const dnsStatCols = [
  { title: '日期', dataIndex: 'date' },
  { title: '总请求', dataIndex: 'request' },
  { title: '命中', dataIndex: 'hit' },
  { title: '未命中', dataIndex: 'miss' },
]

const dhcpCols = [
  { title: '接口', dataIndex: 'interface' },
  { title: '名称', dataIndex: 'tag' },
  { title: '地址池', dataIndex: 'pool' },
  { title: '网关', dataIndex: 'gateway' },
  { title: 'DNS', customRender: ({ record }: any) => `${record.dns1 || '-'} / ${record.dns2 || '-'}` },
  { title: '剩余可用', dataIndex: 'available' },
]

const dhcpStaticCols = [
  { title: '名称', dataIndex: 'tag' },
  { title: '主机名', dataIndex: 'hostname' },
  { title: 'IP 地址', dataIndex: 'ip_addr' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '接口', dataIndex: 'interface' },
  { title: '启用', key: 'enabled' },
  { title: '操作', key: 'action', width: 90 },
]

const vlanCols = [
  { title: 'VLAN ID', dataIndex: 'id' },
  { title: '名称', dataIndex: 'name' },
  { title: '接口', dataIndex: 'interface' },
  { title: '备注', dataIndex: 'comment' },
]

const dnatCols = [
  { title: '名称', dataIndex: 'tagname' },
  { title: '接口', dataIndex: 'interface' },
  { title: '协议', dataIndex: 'protocol' },
  { title: '外网端口', dataIndex: 'wan_port' },
  { title: '内网地址', dataIndex: 'lan_addr' },
  { title: '内网端口', dataIndex: 'lan_port' },
  { title: '启用', dataIndex: 'enabled' },
]

const dmzCols = [
  { title: '名称', dataIndex: 'tagname' },
  { title: '接口', dataIndex: 'interface' },
  { title: '内网主机 IP', dataIndex: 'lan_addr' },
  { title: '启用', dataIndex: 'enabled' },
]

function pickArray(res: any, key?: string): any[] {
  if (Array.isArray(res)) return res
  if (key && Array.isArray(res?.[key])) return res[key]
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.items)) return res.items
  return []
}

const dnsStats = () => dns.value?.stats || []

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  loading.value = true
  try {
    if (tab.value === 'interfaces') {
      const [sys, kr, ifaces] = await Promise.all([
        api.v4Get(rid, '/system/basic', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/system/kernel', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/monitoring/interfaces-traffic', undefined, true).catch(() => []),
      ])
      sysBasic.value = sys || {}
      kernel.value = kr || {}
      interfaces.value = pickArray(ifaces).map((x, idx) => ({ ...x, interface: x.interface || `if_${idx}` }))
    } else if (tab.value === 'dns') {
      const [cfg, stats] = await Promise.all([
        api.v4Get(rid, '/network/dns/config', undefined, true).catch(() => ({})),
        api.v4Get(rid, '/network/dns/stats', undefined, true).catch(() => ({})),
      ])
      dns.value = { ...(cfg || {}), stats: Array.isArray(stats) ? stats : stats?.data || [] }
    } else if (tab.value === 'dhcp') {
      const [svcs, statics] = await Promise.all([
        api.v4Get(rid, '/network/dhcp/services', { limit: 100 }, true).catch(() => []),
        api.v4Get(rid, '/network/dhcp/static', { limit: 100 }, true).catch(() => []),
      ])
      dhcpServices.value = pickArray(svcs)
      dhcpStatics.value = pickArray(statics, "static_data").map((x, i) => ({ ...x, id: x.id || i }))
    } else if (tab.value === 'vlan') {
      const res = await api.v4Get(rid, '/network/vlan', { limit: 100 }, true).catch(() => [])
      vlans.value = pickArray(res)
    } else if (tab.value === 'pppoe') {
      pppoe.value = (await api.v4Get(rid, '/network/pppoe/services', undefined, true).catch(() => ({}))) || {}
    } else if (tab.value === 'nat') {
      const [dnat, dmz] = await Promise.all([
        api.v4Get(rid, '/network/dnat/rules', { limit: 100 }, true).catch(() => []),
        api.v4Get(rid, '/network/dmz/rules', undefined, true).catch(() => []),
      ])
      dnatList.value = pickArray(dnat).map((x, i) => ({ ...x, id: x.id || i }))
      dmzList.value = pickArray(dmz).map((x, i) => ({ ...x, id: x.id || i }))
    }
  } finally {
    loading.value = false
  }
}

function openAddStatic() {
  staticForm.tagname = ''
  staticForm.mac = ''
  staticForm.ip_addr = ''
  staticForm.comment = ''
  staticModal.value = true
}

async function saveStatic() {
  if (!staticForm.tagname || !staticForm.mac || !staticForm.ip_addr) {
    message.warning('请填写名称、MAC 与 IP 地址')
    return
  }
  await api.v4Post(store.activeRouterId, '/network/dhcp/static', {
    enabled: 'yes',
    interface: 'lan1',
    ...staticForm,
  })
  message.success('已添加静态绑定')
  staticModal.value = false
  loadTab()
}

async function deleteStatic(id: any) {
  await api.v4Delete(store.activeRouterId, `/network/dhcp/static/${id}`)
  message.success('已删除静态绑定')
  loadTab()
}

async function saveVlan() {
  await api.v4Post(store.activeRouterId, '/network/vlan', {
    id: String(vlanForm.id),
    name: vlanForm.name,
    interface: vlanForm.interface,
    enabled: 'yes',
  })
  message.success('已创建 VLAN')
  vlanModal.value = false
  loadTab()
}

watch(() => store.activeRouterId, loadTab)
onMounted(loadTab)
</script>
