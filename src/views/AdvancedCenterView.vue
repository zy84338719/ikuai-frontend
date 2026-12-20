<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">扩展服务、双机热备与系统治理</h1>
        <p class="page-desc">
          对接爱快 4.0 应用市场 (appmarket)、双机热备 (VRRP)、DDNS、定时重启、路由器 WOL、自定义协议、消息推送、SSL 证书、云防火墙与硬件看门狗
        </p>
      </div>
      <div class="page-actions">
        <a-button
          size="small"
          @click="store.openCopilotWithPrompt('请检查当前路由器的双机热备 VRRP、云防火墙、看门狗、DDNS 与应用市场运行状态')"
        >
          问 AI
        </a-button>
        <a-button type="primary" size="small" :loading="loading" @click="refreshCurrent">刷新</a-button>
      </div>
    </div>

    <a-tabs v-model:activeKey="activeTab" @change="refreshCurrent">
      <!-- 1. App Market -->
      <a-tab-pane key="appmarket" tab="应用市场">
        <div class="panel-card">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px">
            <a-space wrap>
              <a-tag :color="appStatus.is_running === 1 ? 'green' : 'orange'" style="margin: 0">
                Docker 引擎：{{ appStatus.is_running === 1 ? '运行中' : '未运行' }}
              </a-tag>
              <a-tag v-if="appServer.workdisk" color="blue" style="margin: 0">工作盘：{{ appServer.workdisk }}</a-tag>
              <a-tag v-if="appServer.mirrors" style="margin: 0">加速镜像：{{ appServer.mirrors }}</a-tag>
            </a-space>
            <a-space>
              <a-button size="small" @click="appAction('0', 'sync_apps')">同步应用市场</a-button>
              <a-button size="small" @click="router.push('/docker')">打开 Docker 管理</a-button>
            </a-space>
          </div>

          <a-empty v-if="installedApps.length === 0" description="暂无已安装的应用市场容器，可点击右上角同步或前往 Docker 管理" />
          <a-table v-else :dataSource="installedApps" :columns="appCols" row-key="appid" size="small" :pagination="{ pageSize: 12 }">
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

      <!-- 2. Double Hot Standby VRRP (Structured Form) -->
      <a-tab-pane key="vrrp" tab="双机热备 (VRRP)">
        <div class="grid-2">
          <div class="panel-card">
            <div class="panel-title">
              <span>热备核心配置 (vrrp_config)</span>
              <a-tag :color="vrrpForm.enabled === 'yes' ? 'green' : 'default'" style="margin: 0">
                {{ vrrpForm.enabled === 'yes' ? '已启用' : '未启用' }}
              </a-tag>
            </div>
            <div class="setting-row">
              <div>
                <div style="font-weight: 600; color: var(--ui-text-highlighted)">启用双机热备</div>
                <div style="font-size: 11.5px; color: var(--ui-text-muted)">主备机通过互联接口实时同步配置并监测网关状态</div>
              </div>
              <a-switch :checked="vrrpForm.enabled === 'yes'" @change="(v: any) => (vrrpForm.enabled = v ? 'yes' : 'no')" />
            </div>
            <a-row :gutter="12" style="margin-top: 10px">
              <a-col :span="12">
                <a-form-item label="互联接口 (ht_iface)">
                  <a-select v-model:value="vrrpForm.ht_iface" size="small">
                    <a-select-option value="">未选择</a-select-option>
                    <a-select-option v-for="i in vrrpLanIfaces" :key="i" :value="i">{{ i }}</a-select-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="本机优先级 (prio)">
                  <a-input-number v-model:value="vrrpForm.prio" :min="1" :max="254" size="small" style="width: 100%" />
                </a-form-item>
              </a-col>
            </a-row>
            <a-form-item label="健康探测网关 (gateway)">
              <a-input v-model:value="vrrpForm.gateway" size="small" placeholder="如 www.baidu.com 或网关 IP" />
            </a-form-item>
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px">
              <a-checkbox v-model:checked="vrrpForm.auto_sync">自动同步配置到备机</a-checkbox>
              <a-space>
                <a-button size="small" @click="vrrpPower('start')">启动热备</a-button>
                <a-button size="small" @click="vrrpPower('stop')">停止</a-button>
                <a-button size="small" @click="vrrpSync">手动同步</a-button>
                <a-button type="primary" size="small" :loading="saving" @click="saveVrrp">保存配置</a-button>
              </a-space>
            </div>
          </div>

          <div class="panel-card">
            <div class="panel-title">
              <span>同步状态与接口拓扑</span>
              <a-button size="small" type="text" @click="showVrrpJson = !showVrrpJson">
                {{ showVrrpJson ? '切换表单摘要' : '查看原始 JSON' }}
              </a-button>
            </div>
            <pre v-if="showVrrpJson" class="ops-code-block" style="max-height: 280px">{{ JSON.stringify(vrrpRaw, null, 2) }}</pre>
            <template v-else>
              <a-descriptions bordered size="small" :column="1">
                <a-descriptions-item label="主路由器状态">{{ vrrpRaw.status?.master_status || (vrrpForm.enabled === 'yes' ? '待同步/正常' : '未启用') }}</a-descriptions-item>
                <a-descriptions-item label="本端互联地址">{{ vrrpRaw.ht_data?.local_ip || '—' }}</a-descriptions-item>
                <a-descriptions-item label="对端互联地址">{{ vrrpRaw.remote_data?.remote_addr || vrrpRaw.remote_data?.ip || '—' }}</a-descriptions-item>
                <a-descriptions-item label="可用 LAN 口">{{ vrrpLanIfaces.join(' / ') || '—' }}</a-descriptions-item>
                <a-descriptions-item label="可用 WAN 口">{{ vrrpWanIfaces.join(' / ') || '—' }}</a-descriptions-item>
              </a-descriptions>
            </template>
          </div>
        </div>
      </a-tab-pane>

      <!-- 3. DDNS, Reboot Plans & Router WOL -->
      <a-tab-pane key="ddns" tab="DDNS · 定时重启 · 路由器 WOL">
        <div class="grid-2" style="margin-bottom: 14px">
          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>动态域名解析 (DDNS)</span>
              <span class="section-count-badge tabular-nums">{{ ddnsList.length }}</span>
            </div>
            <a-table :dataSource="ddnsList" :columns="ddnsCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'enabled'">
                  <a-switch
                    size="small"
                    :checked="record.enabled === 'yes'"
                    @change="(v: any) => rowAction('ddns', record.id, v ? 'up' : 'down', loadDdnsReboots)"
                  />
                </template>
                <template v-else-if="column.key === 'result'">
                  <a-tag :color="record.result === '成功' ? 'green' : 'default'" style="margin: 0">{{ record.result || '—' }}</a-tag>
                </template>
                <template v-else-if="column.key === 'actions'">
                  <a-popconfirm title="确认删除该 DDNS 规则？" @confirm="rowAction('ddns', record.id, 'del', loadDdnsReboots)">
                    <a-button size="small" type="text" danger>删除</a-button>
                  </a-popconfirm>
                </template>
              </template>
            </a-table>
          </div>

          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>定时重启 / 关机计划 (reboots)</span>
              <span class="section-count-badge tabular-nums">{{ rebootList.length }}</span>
            </div>
            <a-table :dataSource="rebootList" :columns="rebootCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'enabled'">
                  <a-switch
                    size="small"
                    :checked="record.enabled === 'yes'"
                    @change="(v: any) => rowAction('reboot-plans', record.id, v ? 'up' : 'down', loadDdnsReboots)"
                  />
                </template>
                <template v-else-if="column.key === 'actions'">
                  <a-popconfirm title="确认删除该计划？" @confirm="rowAction('reboot-plans', record.id, 'del', loadDdnsReboots)">
                    <a-button size="small" type="text" danger>删除</a-button>
                  </a-popconfirm>
                </template>
              </template>
            </a-table>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-title">
            <span>路由器本地网络唤醒 (router-wol / wakeup)</span>
            <span class="section-count-badge tabular-nums">{{ routerWolList.length }}</span>
          </div>
          <a-empty v-if="routerWolList.length === 0" description="当前路由器本地未配置 WOL 唤醒设备（可前往「远程开机 WOL」中心统一管理）" />
          <a-table v-else :dataSource="routerWolList" :columns="wolCols" row-key="id" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'actions'">
                <a-button size="small" type="primary" ghost @click="rowAction('router-wol', record.id, 'wake_id', loadDdnsReboots)">唤醒</a-button>
              </template>
            </template>
          </a-table>
        </div>
      </a-tab-pane>

      <!-- 4. Custom Protocols & Notification Push -->
      <a-tab-pane key="protos" tab="自定义协议 & 消息推送">
        <div class="grid-2">
          <div class="panel-card">
            <div class="panel-title">
              <span>自定义协议规则 (dprotos / dprotos_l7)</span>
              <span class="section-count-badge tabular-nums">{{ customProtos.length + advProtos.length }}</span>
            </div>
            <a-empty v-if="customProtos.length + advProtos.length === 0" description="暂无自定义协议规则" />
            <a-table
              v-else
              :dataSource="[
                ...customProtos.map((x: any) => ({ ...x, _scope: '传输层', _api: 'custom-protocols' })),
                ...advProtos.map((x: any) => ({ ...x, _scope: 'L7 应用层', _api: 'advanced-custom-protocols' })),
              ]"
              :columns="protoCols"
              row-key="_k"
              size="small"
              :pagination="false"
            />
          </div>

          <div class="panel-card">
            <div class="panel-title">
              <span>消息推送模板与规则 (notice_*)</span>
              <span class="section-count-badge tabular-nums">{{ noticeTemplates.length + noticeCycleRules.length }}</span>
            </div>
            <div v-if="noticeTemplates.length > 0" style="margin-bottom: 10px">
              <div class="kpi-hint" style="margin-bottom: 6px">已配置推送模板</div>
              <div v-for="t in noticeTemplates" :key="t.id" class="setting-row">
                <div>
                  <strong>模板 #{{ t.id }}</strong>
                  <div style="font-size: 12px; color: var(--ui-text-muted)">超时 {{ t.timeout || 60 }}s · 跳转 {{ t.red_url || '无' }}</div>
                </div>
                <a-tag color="blue" style="margin: 0">已就绪</a-tag>
              </div>
            </div>
            <div class="kpi-hint">周期推送规则：{{ noticeCycleRules.length }} 条 · 到期提醒：{{ noticeExpiresCount }} 条 · 阈值提醒：{{ noticeRemindCount }} 条</div>
          </div>
        </div>
      </a-tab-pane>

      <!-- 5. Security, Certificate, Watchdog & Backup (Zero raw <pre>!) -->
      <a-tab-pane key="sys" tab="证书 · 云防火墙 · 看门狗 · 备份">
        <div class="grid-2">
          <div class="panel-card">
            <div class="panel-title">
              <span>硬件看门狗 (watchdog)</span>
              <a-tag :color="watchdogForm.watchdog ? 'green' : 'default'" style="margin: 0">
                {{ watchdogForm.watchdog ? '已开启' : '已关闭' }}
              </a-tag>
            </div>
            <div class="setting-row">
              <div>
                <div style="font-weight: 600; color: var(--ui-text-highlighted)">硬件看门狗状态</div>
                <div style="font-size: 11.5px; color: var(--ui-text-muted)">系统死机超时后自动硬件复位</div>
              </div>
              <a-tag :color="watchdogForm.watchdog ? 'green' : 'default'" style="margin: 0">
                {{ watchdogForm.watchdog ? `已开启 (${watchdogForm.watchdog_thresh}s)` : '已关闭' }}
              </a-tag>
            </div>
            <div style="display: flex; justify-content: flex-end">
              <a-button size="small" @click="router.push('/ops?tab=services')">前往系统服务管理</a-button>
            </div>
          </div>

          <div class="panel-card">
            <div class="panel-title"><span>云防火墙与 SSL 证书</span></div>
            <a-descriptions bordered size="small" :column="1">
              <a-descriptions-item label="云防火墙安装">
                <a-tag :color="cloudFwInstalled ? 'green' : 'default'" style="margin: 0">{{ cloudFwInstalled ? '已启用' : '未安装 / 未启用' }}</a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="云防火墙授权">
                {{ sysExtras.firewall?.license?.result ? '已授权' : '未授权' }}
              </a-descriptions-item>
              <a-descriptions-item label="自定义 SSL 证书">
                <a-tag :color="sslEnabled ? 'green' : 'default'" style="margin: 0">{{ sslEnabled ? '已启用自定义证书' : '默认证书' }}</a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="自动配置备份">
                <a-tag :color="autoBackupEnabled ? 'green' : 'default'" style="margin: 0">{{ autoBackupEnabled ? '已开启定期备份' : '未开启' }}</a-tag>
                <span v-if="autoBackupEnabled" class="tabular-nums" style="margin-left: 8px; font-size: 12px; color: var(--ui-text-muted)">
                  策略：{{ backupPlan.strategy === 'week' ? '每周' : '每月' }} 第 {{ backupPlan.cycle_time || 1 }} 天 {{ backupPlan.time || '03:00' }}
                </span>
              </a-descriptions-item>
            </a-descriptions>
          </div>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const router = useRouter()
const activeTab = ref('appmarket')
const loading = ref(false)
const saving = ref(false)
const showVrrpJson = ref(false)

const appStatus = ref<any>({})
const installedApps = ref<any[]>([])
const vrrpRaw = ref<any>({})
const vrrpForm = reactive({
  enabled: 'no',
  ht_iface: '',
  prio: 150,
  gateway: '',
  auto_sync: false,
})

const ddnsList = ref<any[]>([])
const rebootList = ref<any[]>([])
const routerWolList = ref<any[]>([])
const customProtos = ref<any[]>([])
const advProtos = ref<any[]>([])
const noticeTemplates = ref<any[]>([])
const noticeCycleRules = ref<any[]>([])
const noticeExpiresCount = ref(0)
const noticeRemindCount = ref(0)

const sysExtras = ref<any>({ ssl: {}, firewall: {}, watchdog: {}, backup: {} })
const watchdogForm = reactive({ watchdog: true, watchdog_thresh: 30 })

const appServer = computed(() => (Array.isArray(appStatus.value?.data) ? appStatus.value.data[0] || {} : {}))

const vrrpLanIfaces = computed(() =>
  Array.isArray(vrrpRaw.value?.interface) ? vrrpRaw.value.interface.map((x: any) => (Array.isArray(x) ? String(x[0]) : String(x))) : []
)
const vrrpWanIfaces = computed(() =>
  Array.isArray(vrrpRaw.value?.wan_interface) ? vrrpRaw.value.wan_interface.map((x: any) => (Array.isArray(x) ? String(x[0]) : String(x))) : []
)
const cloudFwInstalled = computed(() => Number(sysExtras.value.firewall?.status?.status || 0) === 1)
const sslEnabled = computed(() => Boolean(sysExtras.value.ssl?.data?.[0]?.enabled === 'yes'))
const backupPlan = computed(() => sysExtras.value.backup?.data?.[0] || {})
const autoBackupEnabled = computed(() => backupPlan.value.enabled === 'yes')

const appCols = [
  { title: '应用 ID', dataIndex: 'appid', width: 150 },
  { title: '名称', dataIndex: 'name', width: 160 },
  { title: '版本', dataIndex: 'version', width: 100 },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: '说明', dataIndex: 'comment' },
  { title: '操作', key: 'actions', width: 130 },
]
const ddnsCols = [
  { title: '域名', dataIndex: 'domain' },
  { title: '服务商', dataIndex: 'server', width: 110 },
  { title: '解析 IP', dataIndex: 'ipaddress', width: 130 },
  { title: '同步状态', key: 'result', width: 90 },
  { title: '启用', key: 'enabled', width: 70 },
  { title: '操作', key: 'actions', width: 80 },
]
const rebootCols = [
  { title: '名称', dataIndex: 'tagname' },
  { title: '动作', dataIndex: 'event', width: 85 },
  { title: '策略 / 时间', customRender: ({ record }: any) => `${record.strategy || ''} · ${record.time || ''}`, width: 130 },
  { title: '启用', key: 'enabled', width: 70 },
  { title: '操作', key: 'actions', width: 80 },
]
const wolCols = [
  { title: '名称', dataIndex: 'name' },
  { title: 'MAC 地址', dataIndex: 'mac' },
  { title: '操作', key: 'actions', width: 90 },
]
const protoCols = [
  { title: '层级', dataIndex: '_scope', width: 90 },
  { title: '名称', dataIndex: 'tagname' },
  { title: '启用', dataIndex: 'enabled', width: 70 },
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
    await api.post(`${base()}/appmarket/${encodeURIComponent(String(id))}/${action}`, {}, { silent: true })
    message.success(store.dryRun ? '演练完成' : '应用指令已下发')
    if (!store.dryRun) await loadAppMarket()
  } catch (e: any) {
    message.error(e?.message || '应用操作失败')
  }
}

async function loadVrrp() {
  const res = (await api.get(`${base()}/vrrp`, undefined, true)) || {}
  vrrpRaw.value = res
  const d = Array.isArray(res.data) ? res.data[0] || {} : {}
  vrrpForm.enabled = d.enabled === 'yes' ? 'yes' : 'no'
  vrrpForm.ht_iface = d.ht_iface || ''
  vrrpForm.prio = Number(d.prio || 150)
  vrrpForm.gateway = d.gateway || 'www.baidu.com'
  vrrpForm.auto_sync = Number(d.auto_sync || 0) === 1
}

async function saveVrrp() {
  saving.value = true
  try {
    await api.put(
      `${base()}/vrrp`,
      {
        ...(vrrpRaw.value?.data?.[0] || {}),
        enabled: vrrpForm.enabled,
        ht_iface: vrrpForm.ht_iface,
        prio: vrrpForm.prio,
        gateway: vrrpForm.gateway,
        auto_sync: vrrpForm.auto_sync ? 1 : 0,
      },
      { silent: true }
    )
    message.success(store.dryRun ? '演练完成' : '双机热备配置已保存')
    if (!store.dryRun) await loadVrrp()
  } catch (e: any) {
    message.error(e?.message || '保存 VRRP 配置失败')
  } finally {
    saving.value = false
  }
}

async function vrrpPower(action: string) {
  try {
    await api.post(`${base()}/vrrp/power`, { action }, { silent: true })
    message.success(store.dryRun ? '演练完成' : '热备控制指令已下发')
    if (!store.dryRun) await loadVrrp()
  } catch (e: any) {
    message.error(e?.message || '操作失败')
  }
}

async function vrrpSync() {
  try {
    await api.post(`${base()}/vrrp/sync`, { modules: '' }, { silent: true })
    message.success(store.dryRun ? '演练完成' : '配置同步指令已下发')
  } catch (e: any) {
    message.error(e?.message || '同步失败')
  }
}

async function loadDdnsReboots() {
  const [d, r, w] = await Promise.all([
    api.get(`${base()}/ddns`, undefined, true),
    api.get(`${base()}/reboot-plans`, undefined, true),
    api.get(`${base()}/router-wol`, undefined, true),
  ])
  ddnsList.value = Array.isArray(d?.data) ? d.data : []
  rebootList.value = Array.isArray(r?.data) ? r.data : []
  routerWolList.value = Array.isArray(w?.data) ? w.data : []
}

async function rowAction(group: string, id: any, action: string, reload: () => Promise<void>) {
  try {
    await api.post(`${base()}/${group}/${encodeURIComponent(String(id))}/${action}`, {}, { silent: true })
    message.success(store.dryRun ? '演练完成' : '操作成功')
    if (!store.dryRun) await reload()
  } catch (e: any) {
    message.error(e?.message || '操作失败')
  }
}

async function loadProtosNotices() {
  const [p1, p2, nt, nc, ne, nr] = await Promise.all([
    api.get(`${base()}/custom-protocols`, undefined, true),
    api.get(`${base()}/advanced-custom-protocols`, undefined, true),
    api.get(`${base()}/notices/templates`, undefined, true),
    api.get(`${base()}/notices/rules/cycle`, undefined, true),
    api.get(`${base()}/notices/rules/expires`, undefined, true).catch(() => ({})),
    api.get(`${base()}/notices/rules/remind`, undefined, true).catch(() => ({})),
  ])
  customProtos.value = Array.isArray(p1?.data) ? p1.data : []
  advProtos.value = Array.isArray(p2?.data) ? p2.data : []
  noticeTemplates.value = Array.isArray(nt?.data) ? nt.data : []
  noticeCycleRules.value = Array.isArray(nc?.data) ? nc.data : []
  noticeExpiresCount.value = Number(ne?.total || (Array.isArray(ne?.data) ? ne.data.length : 0))
  noticeRemindCount.value = Number(nr?.total || (Array.isArray(nr?.data) ? nr.data.length : 0))
}

async function loadSysExtras() {
  const [ssl, fw, wd, bk] = await Promise.all([
    api.get(`${base()}/ssl-certificate`, undefined, true),
    api.get(`${base()}/cloud-firewall`, undefined, true),
    api.get(`${base()}/watchdog`, undefined, true),
    api.get(`${base()}/auto-backup`, undefined, true),
  ])
  sysExtras.value = { ssl, firewall: fw, watchdog: wd, backup: bk }
  const wdCfg = wd?.data?.[0]
  if (wdCfg) {
    watchdogForm.watchdog = Number(wdCfg.watchdog) === 1
    watchdogForm.watchdog_thresh = Number(wdCfg.watchdog_thresh || 30)
  }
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
    if (e?.aborted) return
    message.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

watch(() => store.activeRouterId, () => refreshCurrent())
onMounted(() => refreshCurrent())
</script>
