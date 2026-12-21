<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">网络诊断、抓包与组播</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 Ping / Traceroute / 宽带测速 / iPerf 吞吐测试 / tcpdump 抓包 / IGMP Proxy & IPTV & UDPXY
        </p>
      </div>
      <div class="page-actions">
        <a-button
          size="small"
          @click="store.openCopilotWithPrompt('帮我检查当前路由器的线路连通性、抓包任务与组播 IPTV 配置')"
        >
          问 AI
        </a-button>
        <a-button type="primary" size="small" :loading="loading" @click="refreshCurrent">刷新</a-button>
      </div>
    </div>

    <a-tabs v-model:activeKey="activeTab" @change="refreshCurrent">
      <!-- 1. Ping -->
      <a-tab-pane key="ping" tab="Ping 探测">
        <div class="panel-card">
          <div class="panel-title">
            <span>连通性探测 (Ping)</span>
            <a-space>
              <a-button size="small" type="primary" :loading="runningDiag === 'ping'" @click="startPing">开始 Ping</a-button>
              <a-button size="small" :disabled="runningDiag !== 'ping'" @click="stopPing">停止</a-button>
            </a-space>
          </div>
          <a-space wrap style="margin-bottom: 12px">
            <a-select v-model:value="pingForm.interface" size="small" style="width: 140px" placeholder="出口接口">
              <a-select-option v-for="i in pingIfaces" :key="i" :value="i">{{ i }}</a-select-option>
            </a-select>
            <a-input v-model:value="pingForm.host" size="small" style="width: 240px" placeholder="目标 IP 或域名" />
            <a-select v-model:value="pingForm.proto" size="small" style="width: 95px">
              <a-select-option value="ipv4">IPv4</a-select-option>
              <a-select-option value="ipv6">IPv6</a-select-option>
            </a-select>
            <a-input-number v-model:value="pingForm.count" size="small" :min="1" :max="100" addon-after="次" />
          </a-space>
          <pre class="ops-code-block" style="min-height: 180px; max-height: 360px">{{ pingOutput || '点击「开始 Ping」实时探测目标主机连通性...' }}</pre>
        </div>
      </a-tab-pane>

      <!-- 2. Traceroute -->
      <a-tab-pane key="traceroute" tab="路由追踪">
        <div class="panel-card">
          <div class="panel-title">
            <span>路由跳数追踪 (Traceroute)</span>
            <a-space>
              <a-button size="small" type="primary" :loading="runningDiag === 'trace'" @click="startTrace">开始追踪</a-button>
              <a-button size="small" :disabled="runningDiag !== 'trace'" @click="stopTrace">停止</a-button>
            </a-space>
          </div>
          <a-space wrap style="margin-bottom: 12px">
            <a-select v-model:value="traceForm.interface" size="small" style="width: 140px" placeholder="出口接口">
              <a-select-option v-for="i in traceIfaces" :key="i" :value="i">{{ i }}</a-select-option>
            </a-select>
            <a-input v-model:value="traceForm.host" size="small" style="width: 240px" placeholder="目标 IP 或域名" />
            <a-input-number v-model:value="traceForm.max" size="small" :min="1" :max="30" addon-after="跳" />
          </a-space>
          <pre class="ops-code-block" style="min-height: 180px; max-height: 360px">{{ traceOutput || '点击「开始追踪」查看逐跳路由节点与往返延迟...' }}</pre>
        </div>
      </a-tab-pane>

      <!-- 3. Speedtest & iPerf -->
      <a-tab-pane key="speedtest" tab="宽带测速 & iPerf">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 14px">
          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>WAN 宽带测速 (speedtest)</span>
              <a-space size="small">
                <a-button type="primary" size="small" @click="startSpeedtest(['all'])">全口测速</a-button>
                <a-button size="small" @click="stopSpeedtest">停止</a-button>
              </a-space>
            </div>
            <a-table :dataSource="speedIfaces" :columns="speedCols" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'actions'">
                  <a-button size="small" @click="startSpeedtest([record.interface])">测速</a-button>
                </template>
              </template>
            </a-table>
          </div>

          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>吞吐测试 / iPerf (iperf)</span>
              <a-space size="small">
                <a-button size="small" @click="saveIperfServer">保存服务端</a-button>
                <a-button type="primary" size="small" @click="startIperf">发起测试</a-button>
                <a-button size="small" @click="stopIperf">停止</a-button>
              </a-space>
            </div>
            <a-form layout="vertical">
              <a-form-item label="服务端目标主机 (host)">
                <a-input v-model:value="iperfForm.host" placeholder="如 10.10.30.10" />
              </a-form-item>
              <a-row :gutter="8">
                <a-col :span="8">
                  <a-form-item label="端口">
                    <a-input-number v-model:value="iperfForm.port" :min="1" :max="65535" style="width: 100%" />
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="协议">
                    <a-select v-model:value="iperfForm.l4proto">
                      <a-select-option value="tcp">TCP</a-select-option>
                      <a-select-option value="udp">UDP</a-select-option>
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :span="8">
                  <a-form-item label="时长 (秒)">
                    <a-input-number v-model:value="iperfForm.time" :min="3" :max="60" style="width: 100%" />
                  </a-form-item>
                </a-col>
              </a-row>
            </a-form>
          </div>
        </div>
      </a-tab-pane>

      <!-- 4. Packet Capture (tcpdump) -->
      <a-tab-pane key="captures" tab="抓包管理 (tcpdump)">
        <div class="panel-card">
          <div class="panel-title">
            <span>抓包任务列表 (tcpdump)</span>
            <span style="font-size: 12px; font-weight: 400; color: var(--ui-text-muted)">
              可用接口：{{ captureIfaces.join(' / ') || '—' }}
            </span>
          </div>
          <a-table :dataSource="captures" :columns="capCols" row-key="id" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'actions'">
                <a-space size="small">
                  <a-button size="small" @click="capAction(record.id, 'start')">启动</a-button>
                  <a-button size="small" @click="capAction(record.id, 'stop')">停止</a-button>
                  <a-button size="small" danger @click="capAction(record.id, 'del')">删除</a-button>
                </a-space>
              </template>
            </template>
          </a-table>
        </div>
      </a-tab-pane>

      <!-- 5. Multicast / IPTV / UDPXY (Zero raw <pre>!) -->
      <a-tab-pane key="multicast" tab="组播 / IPTV / UDPXY">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px">
          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>IGMP 代理 (igmp_proxy)</span>
              <a-switch :checked="igmpEnabled" @change="(v: any) => saveIgmp(Boolean(v))" />
            </div>
            <a-descriptions bordered size="small" :column="1">
              <a-descriptions-item label="启用状态">{{ igmpEnabled ? '已开启' : '已关闭' }}</a-descriptions-item>
              <a-descriptions-item label="IGMP 版本">v{{ igmpCfg.version || '3' }}</a-descriptions-item>
              <a-descriptions-item label="上行 WAN">{{ igmpCfg.upstream || '未指定' }}</a-descriptions-item>
              <a-descriptions-item label="下行 LAN">{{ igmpCfg.downstream || '未指定' }}</a-descriptions-item>
              <a-descriptions-item label="可用接口">
                WAN: {{ igmpMeta.wan_interface.join(', ') || '—' }} / LAN: {{ igmpMeta.lan_interface.join(', ') || '—' }}
              </a-descriptions-item>
            </a-descriptions>
          </div>

          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>IPTV 单线复用 (iptv)</span>
              <a-switch :checked="iptvEnabled" @change="(v: any) => saveIptv(Boolean(v))" />
            </div>
            <a-descriptions bordered size="small" :column="1">
              <a-descriptions-item label="启用状态">{{ iptvEnabled ? '已开启' : '已关闭' }}</a-descriptions-item>
              <a-descriptions-item label="上行口 / VLAN">{{ iptvCfg.wan_iface || '—' }} (VLAN {{ iptvCfg.wan_vlanid || '—' }})</a-descriptions-item>
              <a-descriptions-item label="下行口 / VLAN">{{ iptvCfg.lan_iface || '—' }} (VLAN {{ iptvCfg.lan_vlanid || '—' }})</a-descriptions-item>
              <a-descriptions-item label="物理网口信息">{{ Object.keys(multicast.iptv?.ether_info || {}).length }} 个物理网口已识别</a-descriptions-item>
            </a-descriptions>
          </div>

          <div class="panel-card" style="margin: 0">
            <div class="panel-title">
              <span>UDPXY 组播转 HTTP (udp_proxy)</span>
              <span class="section-count-badge tabular-nums">{{ udpxyList.length }}</span>
            </div>
            <a-empty v-if="udpxyList.length === 0" description="暂无 UDPXY 转发实例" />
            <a-table v-else :dataSource="udpxyList" :columns="udpxyCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'actions'">
                  <a-space size="small">
                    <a-button size="small" @click="udpxyAction(record.id, record.enabled === 'yes' ? 'down' : 'up')">
                      {{ record.enabled === 'yes' ? '停用' : '启用' }}
                    </a-button>
                    <a-button size="small" danger @click="udpxyAction(record.id, 'del')">删除</a-button>
                  </a-space>
                </template>
              </template>
            </a-table>
          </div>
        </div>
      </a-tab-pane>

      <!-- 6. App-Protocol Flow Breakdown (monitoring/protocols + monitor_app_flow) -->
      <a-tab-pane key="appflow" tab="协议流量分布">
        <div class="panel-card">
          <div class="panel-title">
            <span>协议分类累计流量分布 (monitoring/protocols)</span>
            <span class="section-count-badge tabular-nums">总计 {{ formatTotalProtoBytes }}</span>
          </div>
          <a-empty v-if="protoCategoryRows.length === 0" description="暂无协议分类流量统计数据" />
          <div v-else style="display: flex; flex-direction: column; gap: 10px">
            <div v-for="row in protoCategoryRows" :key="row.range" class="setting-row" style="margin: 0">
              <div style="flex: 1; min-width: 0">
                <div style="display: flex; justify-content: space-between; gap: 12px; margin-bottom: 4px">
                  <strong style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                    {{ row.label }}
                    <span style="font-weight: 400; font-size: 11.5px; color: var(--ui-text-muted)">({{ row.range }})</span>
                  </strong>
                  <span class="tabular-nums" style="flex-shrink: 0">{{ row.human }} · {{ row.pct }}%</span>
                </div>
                <a-progress :percent="row.pct" :show-info="false" size="small" />
              </div>
            </div>
          </div>
        </div>

        <div class="panel-card" style="margin-top: 14px">
          <div class="panel-title">
            <span>Top 应用累计流量明细 (monitor_app_flow)</span>
            <span class="section-count-badge tabular-nums">共 {{ appFlowRows.length }} 项 · 总计 {{ formatTotalAppBytes }}</span>
          </div>
          <a-empty v-if="appFlowRows.length === 0" description="暂无应用流量统计数据" />
          <a-table
            v-else
            :dataSource="appFlowRows"
            :columns="appFlowCols"
            row-key="_rk"
            size="small"
            :pagination="{ pageSize: 20 }"
          />
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api, formatBytes, formatRate, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const activeTab = ref('ping')
const loading = ref(false)
const runningDiag = ref<'' | 'ping' | 'trace'>('')

const pingIfaces = ref<string[]>(['auto'])
const traceIfaces = ref<string[]>(['auto'])
const pingForm = ref({ interface: 'auto', host: 'www.baidu.com', proto: 'ipv4', l4proto: 'icmp', count: 10 })
const traceForm = ref({ interface: 'auto', host: 'www.baidu.com', max: 5, wait: 3 })
const pingOutput = ref('')
const traceOutput = ref('')
let diagTimer: ReturnType<typeof setInterval> | null = null

const speedIfaces = ref<any[]>([])
const iperfForm = ref({ host: '', port: 5201, l4proto: 'udp', time: 10, threads: 1, interface: 'auto', dir: 'upload', l3proto: 'ipv4' })

const captureIfaces = ref<string[]>([])
const captures = ref<any[]>([])
const multicast = ref<any>({})
const protoCategories = ref<any[]>([])
const appFlowApps = ref<any[]>([])

const appFlowCols = [
  { title: '应用名称', dataIndex: 'appname', ellipsis: true },
  { title: '所属分类', dataIndex: 'category', width: 110, ellipsis: true },
  { title: '连接数', dataIndex: 'conn_cnt', width: 80 },
  { title: '实时速率', dataIndex: 'rate', width: 155 },
  { title: '累计下行', dataIndex: 'total_down_human', width: 110 },
  { title: '累计上行', dataIndex: 'total_up_human', width: 110 },
  { title: '总流量', dataIndex: 'total_human', width: 110 },
]

const protoNameMap = computed(() => {
  const m = new Map<string, string>()
  for (const x of protoCategories.value) {
    const key = String(x.proto || '')
    const name = String(x.proto_name || x.appname || '')
    if (key && name) m.set(key, name)
  }
  return m
})

const protoCategoryRows = computed(() => {
  const total = protoCategories.value.reduce((acc: number, x: any) => acc + Number(x.total || 0), 0)
  return protoCategories.value
    .map((x: any, idx: number) => {
      const bytes = Number(x.total || 0)
      const range = String(x.proto || x.id || idx)
      const label = String(x.proto_name || x.appname || `协议段 ${range}`)
      return {
        range,
        label,
        bytes,
        human: formatBytes(bytes),
        pct: total > 0 ? Math.round((bytes / total) * 100) : 0,
      }
    })
    .filter((x: any) => x.bytes > 0)
    .sort((a: any, b: any) => b.bytes - a.bytes)
})

const formatTotalProtoBytes = computed(() => {
  const sum = protoCategoryRows.value.reduce((acc: number, r: any) => acc + Number(r.bytes || 0), 0)
  return formatBytes(sum)
})

const appFlowRows = computed(() => {
  return appFlowApps.value
    .map((x: any, idx: number) => {
      const range = String(x.proto1_name || '')
      const category = protoNameMap.value.get(range) || (range ? `协议段 ${range}` : '—')
      const totalDown = Number(x.total_down ?? 0)
      const totalUp = Number(x.total_up ?? 0)
      const total = Number(x.total ?? (totalDown + totalUp))
      return {
        _rk: `${x.appid || ''}_${x.appname || ''}_${idx}`,
        appid: x.appid,
        appname: String(x.appname || `应用 #${x.appid || idx + 1}`),
        category,
        conn_cnt: Number(x.conn_cnt || 0),
        rate: `↓ ${formatRate(x.download ?? 0, true)} · ↑ ${formatRate(x.upload ?? 0, true)}`,
        total_down_human: formatBytes(totalDown),
        total_up_human: formatBytes(totalUp),
        total,
        total_human: formatBytes(total),
      }
    })
    .sort((a: any, b: any) => b.total - a.total)
})

const formatTotalAppBytes = computed(() => {
  const sum = appFlowRows.value.reduce((acc: number, r: any) => acc + Number(r.total || 0), 0)
  return formatBytes(sum)
})

const igmpCfg = computed(() => multicast.value.igmp_proxy?.data?.[0] || {})
const igmpEnabled = computed(() => igmpCfg.value.enabled === 'yes')
const igmpMeta = computed(() => ({
  lan_interface: flattenIfaces(multicast.value.igmp_proxy?.lan_interface),
  wan_interface: flattenIfaces(multicast.value.igmp_proxy?.wan_interface),
}))
const iptvCfg = computed(() => multicast.value.iptv?.data?.[0] || {})
const iptvEnabled = computed(() => iptvCfg.value.enabled === 'yes')
const udpxyList = computed(() => (Array.isArray(multicast.value.udp_proxy?.data) ? multicast.value.udp_proxy.data : []))

const speedCols = [
  { title: '接口', dataIndex: 'interface', width: 90 },
  { title: '运营商', dataIndex: 'isp', width: 90 },
  { title: 'IP 地址', dataIndex: 'ip' },
  { title: '操作', key: 'actions', width: 80 },
]
const capCols = [
  { title: 'ID', dataIndex: 'id', width: 70 },
  { title: '名称', dataIndex: 'name', width: 160 },
  { title: '接口', dataIndex: 'interface', width: 110 },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: '抓包条件', dataIndex: 'filter' },
  { title: '操作', key: 'actions', width: 160 },
]
const udpxyCols = [
  { title: '名称', dataIndex: 'tagname' },
  { title: '端口', dataIndex: 'port', width: 90 },
  { title: '状态', dataIndex: 'enabled', width: 70 },
  { title: '操作', key: 'actions', width: 130 },
]

function base() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}`
}

function flattenIfaces(list: any): string[] {
  if (!Array.isArray(list)) return []
  return list.map((x) => (Array.isArray(x) ? String(x[0]) : String(x))).filter(Boolean)
}

function stopTimer() {
  if (diagTimer) {
    clearInterval(diagTimer)
    diagTimer = null
  }
}

async function loadDiagIfaces() {
  const res = await api.get(`${base()}/diagnostics/interfaces`, undefined, true)
  pingIfaces.value = flattenIfaces(res?.ping?.interface)
  if (!pingIfaces.value.length) pingIfaces.value = ['auto']
  traceIfaces.value = flattenIfaces(res?.traceroute?.interface)
  if (!traceIfaces.value.length) traceIfaces.value = ['auto']
}

async function pollPing() {
  try {
    const res = await api.get(`${base()}/diagnostics/ping`, undefined, true)
    const rows = Array.isArray(res?.data) ? res.data : []
    pingOutput.value = rows[0]?.response || '等待 Ping 输出...'
    if (rows[0]?.status === 0) {
      stopTimer()
      runningDiag.value = ''
    }
  } catch {}
}

async function startPing() {
  try {
    if (pingForm.value.host.trim().includes(':')) {
      pingForm.value.proto = 'ipv6'
    }
    await api.post(`${base()}/diagnostics/ping/start`, pingForm.value, { silent: true })
    message.success(store.dryRun ? 'Ping 演练预览完成' : 'Ping 已启动')
    if (!store.dryRun) {
      stopTimer()
      runningDiag.value = 'ping'
      pingOutput.value = '探测中...'
      diagTimer = setInterval(pollPing, 1500)
      pollPing()
    }
  } catch (e: any) {
    message.error(e?.message || '启动 Ping 失败')
  }
}

async function stopPing() {
  stopTimer()
  runningDiag.value = ''
  try {
    await api.post(`${base()}/diagnostics/ping/stop`, {}, { silent: true })
    message.success('已停止 Ping')
  } catch (e: any) {
    message.error(e?.message || '停止失败')
  }
}

async function pollTrace() {
  try {
    const res = await api.get(`${base()}/diagnostics/traceroute`, undefined, true)
    const rows = Array.isArray(res?.data) ? res.data : []
    traceOutput.value = rows[0]?.response || '等待 Traceroute 输出...'
    if (rows[0]?.status === 0) {
      stopTimer()
      runningDiag.value = ''
    }
  } catch {}
}

async function startTrace() {
  try {
    await api.post(`${base()}/diagnostics/traceroute/start`, traceForm.value, { silent: true })
    message.success(store.dryRun ? 'Traceroute 演练预览完成' : 'Traceroute 已启动')
    if (!store.dryRun) {
      stopTimer()
      runningDiag.value = 'trace'
      traceOutput.value = '追踪中...'
      diagTimer = setInterval(pollTrace, 1500)
      pollTrace()
    }
  } catch (e: any) {
    message.error(e?.message || '启动路由追踪失败')
  }
}

async function stopTrace() {
  stopTimer()
  runningDiag.value = ''
  try {
    await api.post(`${base()}/diagnostics/traceroute/stop`, {}, { silent: true })
    message.success('已停止路由追踪')
  } catch (e: any) {
    message.error(e?.message || '停止失败')
  }
}

async function loadSpeedAndIperf() {
  const [sp, ip] = await Promise.all([
    api.get(`${base()}/diagnostics/speedtest`, undefined, true),
    api.get(`${base()}/diagnostics/iperf`, undefined, true),
  ])
  speedIfaces.value = Array.isArray(sp?.interfaces?.interface) ? sp.interfaces.interface : []
  if (ip?.port) iperfForm.value.port = Number(ip.port)
}

async function startSpeedtest(interfaces: string[]) {
  try {
    await api.post(`${base()}/diagnostics/speedtest/start`, { interfaces }, { silent: true })
    message.success(store.dryRun ? '测速演练预览完成' : '宽带测速已启动')
  } catch (e: any) {
    message.error(e?.message || '启动测速失败')
  }
}

async function stopSpeedtest() {
  try {
    await api.post(`${base()}/diagnostics/speedtest/stop`, {}, { silent: true })
    message.success('已停止测速')
  } catch (e: any) {
    message.error(e?.message || '停止测速失败')
  }
}

async function saveIperfServer() {
  try {
    await api.put(`${base()}/diagnostics/iperf/server`, { port: iperfForm.value.port, enabled: 'yes' }, { silent: true })
    message.success(store.dryRun ? 'iPerf 服务端配置演练完成' : 'iPerf 服务端已保存')
  } catch (e: any) {
    message.error(e?.message || '保存失败')
  }
}

async function startIperf() {
  if (!iperfForm.value.host.trim()) {
    message.warning('请输入服务端目标主机')
    return
  }
  try {
    await api.post(`${base()}/diagnostics/iperf/start`, iperfForm.value, { silent: true })
    message.success(store.dryRun ? 'iPerf 演练预览完成' : '吞吐测试已启动')
  } catch (e: any) {
    message.error(e?.message || '启动吞吐测试失败')
  }
}

async function stopIperf() {
  try {
    await api.post(`${base()}/diagnostics/iperf/stop`, {}, { silent: true })
    message.success('已停止吞吐测试')
  } catch (e: any) {
    message.error(e?.message || '停止失败')
  }
}

async function loadCaptures() {
  const [list, ifs] = await Promise.all([
    api.get(`${base()}/captures`, undefined, true),
    api.get(`${base()}/captures/interfaces`, undefined, true),
  ])
  captures.value = Array.isArray(list?.data) ? list.data : []
  captureIfaces.value = flattenIfaces(ifs?.interface)
}

async function capAction(id: any, action: string) {
  try {
    await api.post(`${base()}/captures/${encodeURIComponent(String(id))}/${action}`, {}, { silent: true })
    message.success(store.dryRun ? '演练完成' : '抓包操作已下发')
    if (!store.dryRun) await loadCaptures()
  } catch (e: any) {
    message.error(e?.message || '抓包操作失败')
  }
}

async function loadMulticast() {
  multicast.value = (await api.get(`${base()}/multicast`, undefined, true)) || {}
}

async function saveIgmp(enabled: boolean) {
  try {
    await api.put(`${base()}/multicast/igmp`, { ...igmpCfg.value, enabled: enabled ? 'yes' : 'no' }, { silent: true })
    message.success(store.dryRun ? 'IGMP 演练完成' : 'IGMP 代理配置已保存')
    if (!store.dryRun) await loadMulticast()
  } catch (e: any) {
    message.error(e?.message || '保存失败')
  }
}

async function saveIptv(enabled: boolean) {
  try {
    await api.put(`${base()}/multicast/iptv`, { ...iptvCfg.value, enabled: enabled ? 'yes' : 'no' }, { silent: true })
    message.success(store.dryRun ? 'IPTV 演练完成' : 'IPTV 配置已保存')
    if (!store.dryRun) await loadMulticast()
  } catch (e: any) {
    message.error(e?.message || '保存失败')
  }
}

async function udpxyAction(id: any, action: string) {
  try {
    await api.post(`${base()}/multicast/udpxy/${encodeURIComponent(String(id))}/${action}`, {}, { silent: true })
    message.success(store.dryRun ? 'UDPXY 演练完成' : 'UDPXY 操作已下发')
    if (!store.dryRun) await loadMulticast()
  } catch (e: any) {
    message.error(e?.message || 'UDPXY 操作失败')
  }
}

async function refreshCurrent() {
  if (!store.activeRouterId) return
  if (activeTab.value !== 'ping' && activeTab.value !== 'traceroute' && !runningDiag.value) {
    stopTimer()
  }
  loading.value = true
  try {
    if (activeTab.value === 'ping') {
      await loadDiagIfaces()
      await pollPing()
    } else if (activeTab.value === 'traceroute') {
      await loadDiagIfaces()
      await pollTrace()
    } else if (activeTab.value === 'speedtest') {
      await loadSpeedAndIperf()
    } else if (activeTab.value === 'captures') {
      await loadCaptures()
    } else if (activeTab.value === 'multicast') {
      await loadMulticast()
    } else if (activeTab.value === 'appflow') {
      const [protos, flow] = await Promise.all([
        api.get(`${base()}/v4/monitoring/protocols`, undefined, true).catch(() => null),
        api.get(`${base()}/monitoring/app-flow`, { limit: 100 }, true).catch(() => null),
      ])
      protoCategories.value = unwrapList(protos)
      appFlowApps.value = unwrapList(flow)
    }
  } catch (e: any) {
    if (e?.aborted) return
    message.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

watch(() => store.activeRouterId, () => refreshCurrent())
onMounted(() => refreshCurrent())
onUnmounted(() => stopTimer())
</script>
