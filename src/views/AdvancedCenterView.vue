<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">扩展应用、双机热备与系统服务</h1>
        <p class="page-desc">
          一站式覆盖爱快 4.0 应用市场 (appmarket)、双机热备 (VRRP)、动态域名 (DDNS)、定时重启、自定义协议、消息推送与证书/看门狗状态
        </p>
      </div>
      <a-button :loading="loading" @click="refreshCurrent">刷新</a-button>
    </div>

    <a-tabs v-model:activeKey="activeTab" @change="refreshCurrent">
      <a-tab-pane key="appmarket" tab="应用市场">
        <div class="panel-card">
          <div style="margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px">
            <a-space wrap>
              <a-tag :color="appStatus.is_running === 1 ? 'green' : 'orange'">
                Docker 引擎：{{ appStatus.is_running === 1 ? '运行中' : '未运行' }}
              </a-tag>
              <a-tag v-if="appStatus.data?.[0]?.workdisk" color="blue">工作盘：{{ appStatus.data[0].workdisk }}</a-tag>
              <a-tag v-if="appStatus.data?.[0]?.mirrors">镜像源：{{ appStatus.data[0].mirrors }}</a-tag>
            </a-space>
            <a-button size="small" @click="appAction('0', 'sync_apps')">同步应用市场</a-button>
          </div>
          <a-table :dataSource="installedApps" :columns="appCols" row-key="appid" size="small" :pagination="{ pageSize: 12 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'actions'">
                <a-space size="small">
                  <a-button size="small" @click="appAction(record.appid, 'up')">启动</a-button>
                  <a-button size="small" @click="appAction(record.appid, 'down')">停止</a-button>
                </a-space>
              </template>
            </template>
          </a-table>
        </div>
      </a-tab-pane>

      <a-tab-pane key="vrrp" tab="双机热备 (VRRP)">
        <div class="panel-card">
          <div style="margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center">
            <strong>双机热备状态与配置 (vrrp_config)</strong>
            <a-space>
              <a-button type="primary" size="small" @click="vrrpPower('start')">启动热备</a-button>
              <a-button size="small" @click="vrrpPower('stop')">停止热备</a-button>
              <a-button size="small" @click="vrrpSync">手动同步</a-button>
            </a-space>
          </div>
          <pre style="background: var(--ui-bg-subtle, #f5f5f5); padding: 12px; border-radius: 6px; font-size: 12px; overflow: auto; max-height: 420px">{{ JSON.stringify(vrrpData, null, 2) }}</pre>
        </div>
      </a-tab-pane>

      <a-tab-pane key="ddns" tab="DDNS & 定时重启">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 14px">
          <div class="panel-card">
            <strong style="display: block; margin-bottom: 10px">动态域名 (DDNS · {{ ddnsList.length }} 条)</strong>
            <a-table :dataSource="ddnsList" :columns="ddnsCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'actions'">
                  <a-space size="small">
                    <a-button size="small" @click="rowAction('ddns', record.id, record.enabled === 'yes' ? 'down' : 'up')">
                      {{ record.enabled === 'yes' ? '停用' : '启用' }}
                    </a-button>
                    <a-button size="small" danger @click="rowAction('ddns', record.id, 'del')">删除</a-button>
                  </a-space>
                </template>
              </template>
            </a-table>
          </div>

          <div class="panel-card">
            <strong style="display: block; margin-bottom: 10px">定时重启 / 关机计划 (reboots · {{ rebootList.length }} 条)</strong>
            <a-table :dataSource="rebootList" :columns="rebootCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'actions'">
                  <a-space size="small">
                    <a-button size="small" @click="rowAction('reboot-plans', record.id, record.enabled === 'yes' ? 'down' : 'up')">
                      {{ record.enabled === 'yes' ? '停用' : '启用' }}
                    </a-button>
                    <a-button size="small" danger @click="rowAction('reboot-plans', record.id, 'del')">删除</a-button>
                  </a-space>
                </template>
              </template>
            </a-table>
          </div>
        </div>
      </a-tab-pane>

      <a-tab-pane key="protos" tab="自定义协议 & 消息推送">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px">
          <div class="panel-card">
            <strong style="display: block; margin-bottom: 8px">自定义协议 (dprotos / dprotos_l7)</strong>
            <pre style="background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px; overflow: auto; max-height: 300px">{{ JSON.stringify({ dprotos, dprotos_l7: advProtos }, null, 2) }}</pre>
          </div>
          <div class="panel-card">
            <strong style="display: block; margin-bottom: 8px">消息推送模板与规则 (notice_*)</strong>
            <pre style="background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px; overflow: auto; max-height: 300px">{{ JSON.stringify(notices, null, 2) }}</pre>
          </div>
        </div>
      </a-tab-pane>

      <a-tab-pane key="sys" tab="证书 / 云防火墙 / 看门狗 / 备份">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px">
          <div class="panel-card">
            <strong>SSL 证书 (key_manager)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px">{{ JSON.stringify(sysExtras.ssl, null, 2) }}</pre>
          </div>
          <div class="panel-card">
            <strong>云防火墙 (firewall)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px">{{ JSON.stringify(sysExtras.firewall, null, 2) }}</pre>
          </div>
          <div class="panel-card">
            <strong>硬件看门狗 (watchdog)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px">{{ JSON.stringify(sysExtras.watchdog, null, 2) }}</pre>
          </div>
          <div class="panel-card">
            <strong>自动备份 (backup)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px">{{ JSON.stringify(sysExtras.backup, null, 2) }}</pre>
          </div>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const activeTab = ref('appmarket')
const loading = ref(false)

const appStatus = ref<any>({})
const installedApps = ref<any[]>([])
const vrrpData = ref<any>({})
const ddnsList = ref<any[]>([])
const rebootList = ref<any[]>([])
const dprotos = ref<any>({})
const advProtos = ref<any>({})
const notices = ref<any>({})
const sysExtras = ref<any>({ ssl: {}, firewall: {}, watchdog: {}, backup: {} })

const appCols = [
  { title: '应用 ID', dataIndex: 'appid', width: 150 },
  { title: '名称', dataIndex: 'name', width: 160 },
  { title: '版本', dataIndex: 'version', width: 110 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '说明', dataIndex: 'comment' },
  { title: '操作', key: 'actions', width: 140 },
]

const ddnsCols = [
  { title: 'ID', dataIndex: 'id', width: 60 },
  { title: '域名', dataIndex: 'domain' },
  { title: '服务商', dataIndex: 'server', width: 110 },
  { title: '解析 IP', dataIndex: 'ipaddress', width: 130 },
  { title: '状态', dataIndex: 'result', width: 90 },
  { title: '操作', key: 'actions', width: 140 },
]

const rebootCols = [
  { title: 'ID', dataIndex: 'id', width: 60 },
  { title: '计划名称', dataIndex: 'tagname' },
  { title: '动作', dataIndex: 'event', width: 90 },
  { title: '策略', dataIndex: 'strategy', width: 90 },
  { title: '时间', dataIndex: 'time', width: 80 },
  { title: '状态', dataIndex: 'enabled', width: 80 },
  { title: '操作', key: 'actions', width: 140 },
]

function base() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}`
}

async function loadAppMarket() {
  const [st, list] = await Promise.all([
    api.get(`${base()}/appmarket/status`, undefined, true),
    api.get(`${base()}/appmarket`, undefined, true),
  ])
  appStatus.value = st || {}
  installedApps.value = Array.isArray(list?.apps_data) ? list.apps_data : []
}

async function appAction(id: any, action: string) {
  try {
    await api.post(`${base()}/appmarket/${encodeURIComponent(String(id))}/${action}`, {}, true)
    message.success('操作已下发')
    await loadAppMarket()
  } catch (e: any) {
    message.error(e?.message || '操作失败')
  }
}

async function loadVrrp() {
  vrrpData.value = (await api.get(`${base()}/vrrp`, undefined, true)) || {}
}

async function vrrpPower(action: string) {
  try {
    await api.post(`${base()}/vrrp/power`, { action }, true)
    message.success('双机热备指令已下发')
    await loadVrrp()
  } catch (e: any) {
    message.error(e?.message || '操作失败')
  }
}

async function vrrpSync() {
  try {
    await api.post(`${base()}/vrrp/sync`, { modules: '' }, true)
    message.success('配置同步指令已下发')
  } catch (e: any) {
    message.error(e?.message || '同步失败')
  }
}

async function loadDdnsReboots() {
  const [d, r] = await Promise.all([
    api.get(`${base()}/ddns`, undefined, true),
    api.get(`${base()}/reboot-plans`, undefined, true),
  ])
  ddnsList.value = Array.isArray(d?.data) ? d.data : []
  rebootList.value = Array.isArray(r?.data) ? r.data : []
}

async function rowAction(group: string, id: any, action: string) {
  try {
    await api.post(`${base()}/${group}/${encodeURIComponent(String(id))}/${action}`, {}, true)
    message.success('操作成功')
    await loadDdnsReboots()
  } catch (e: any) {
    message.error(e?.message || '操作失败')
  }
}

async function loadProtosNotices() {
  const [p1, p2, nt, nc] = await Promise.all([
    api.get(`${base()}/custom-protocols`, undefined, true),
    api.get(`${base()}/advanced-custom-protocols`, undefined, true),
    api.get(`${base()}/notices/templates`, undefined, true),
    api.get(`${base()}/notices/rules/cycle`, undefined, true),
  ])
  dprotos.value = p1 || {}
  advProtos.value = p2 || {}
  notices.value = { templates: nt, cycle: nc }
}

async function loadSysExtras() {
  const [ssl, fw, wd, bk] = await Promise.all([
    api.get(`${base()}/ssl-certificate`, undefined, true),
    api.get(`${base()}/cloud-firewall`, undefined, true),
    api.get(`${base()}/watchdog`, undefined, true),
    api.get(`${base()}/auto-backup`, undefined, true),
  ])
  sysExtras.value = { ssl, firewall: fw, watchdog: wd, backup: bk }
}

async function refreshCurrent() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    if (activeTab.value === 'appmarket') await loadAppMarket()
    else if (activeTab.value === 'vrrp') await loadVrrp()
    else if (activeTab.value === 'ddns') await loadDdnsReboots()
    else if (activeTab.value === 'protos') await loadProtosNotices()
    else if (activeTab.value === 'sys') await loadSysExtras()
  } catch (e: any) {
    message.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

watch(() => store.activeRouterId, () => refreshCurrent())
onMounted(() => refreshCurrent())
</script>
