<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">网络诊断、抓包与组播</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 Ping / Traceroute / 宽带测速 / iPerf 吞吐测试 / tcpdump 抓包 / IGMP Proxy & IPTV & UDPXY 能力
        </p>
      </div>
      <a-space wrap>
        <a-switch v-model:checked="dryRun" checked-children="演练" un-checked-children="实机" size="small" />
        <a-button :loading="loading" @click="refreshCurrent">刷新</a-button>
      </a-space>
    </div>

    <a-tabs v-model:activeKey="activeTab" @change="refreshCurrent">
      <a-tab-pane key="ping" tab="Ping 探测">
        <div class="panel-card">
          <a-space wrap style="margin-bottom: 12px">
            <a-select v-model:value="pingForm.interface" size="small" style="width: 140px" placeholder="出口接口">
              <a-select-option v-for="i in pingIfaces" :key="i" :value="i">{{ i }}</a-select-option>
            </a-select>
            <a-input v-model:value="pingForm.host" size="small" style="width: 220px" placeholder="目标 IP 或域名" />
            <a-select v-model:value="pingForm.proto" size="small" style="width: 90px">
              <a-select-option value="ipv4">IPv4</a-select-option>
              <a-select-option value="ipv6">IPv6</a-select-option>
            </a-select>
            <a-input-number v-model:value="pingForm.count" size="small" :min="1" :max="100" addon-after="次" />
            <a-button type="primary" size="small" @click="startPing">开始 Ping</a-button>
            <a-button size="small" @click="stopPing">停止</a-button>
          </a-space>
          <pre style="background: var(--ui-bg-subtle, #f5f5f5); padding: 12px; border-radius: 6px; min-height: 160px; max-height: 360px; overflow: auto; font-size: 12px">{{ pingOutput || '暂无 Ping 输出' }}</pre>
        </div>
      </a-tab-pane>

      <a-tab-pane key="traceroute" tab="路由追踪">
        <div class="panel-card">
          <a-space wrap style="margin-bottom: 12px">
            <a-select v-model:value="traceForm.interface" size="small" style="width: 140px" placeholder="出口接口">
              <a-select-option v-for="i in traceIfaces" :key="i" :value="i">{{ i }}</a-select-option>
            </a-select>
            <a-input v-model:value="traceForm.host" size="small" style="width: 220px" placeholder="目标 IP 或域名" />
            <a-input-number v-model:value="traceForm.max" size="small" :min="1" :max="30" addon-after="跳" />
            <a-button type="primary" size="small" @click="startTrace">开始追踪</a-button>
            <a-button size="small" @click="stopTrace">停止</a-button>
          </a-space>
          <pre style="background: var(--ui-bg-subtle, #f5f5f5); padding: 12px; border-radius: 6px; min-height: 160px; max-height: 360px; overflow: auto; font-size: 12px">{{ traceOutput || '暂无 Traceroute 输出' }}</pre>
        </div>
      </a-tab-pane>

      <a-tab-pane key="speedtest" tab="宽带测速 & iPerf">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 14px">
          <div class="panel-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
              <strong>WAN 宽带测速 (speedtest)</strong>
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

          <div class="panel-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
              <strong>吞吐测试 / iPerf (iperf)</strong>
              <a-space size="small">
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

      <a-tab-pane key="captures" tab="抓包管理 (tcpdump)">
        <div class="panel-card">
          <div style="margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center">
            <span style="font-size: 12px; color: var(--ui-text-muted)">
              可用抓包接口：{{ captureIfaces.join(' / ') || '—' }}
            </span>
            <span class="tabular-nums" style="font-size: 12px">任务 {{ captures.length }} 项</span>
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

      <a-tab-pane key="multicast" tab="组播 / IPTV / UDPXY">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px">
          <div class="panel-card">
            <strong>IGMP 代理 (igmp_proxy)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px; overflow: auto">{{ JSON.stringify(multicast.igmp_proxy || {}, null, 2) }}</pre>
          </div>
          <div class="panel-card">
            <strong>IPTV 单线复用 (iptv)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px; overflow: auto">{{ JSON.stringify(multicast.iptv || {}, null, 2) }}</pre>
          </div>
          <div class="panel-card">
            <strong>UDPXY 组播转 HTTP (udp_proxy)</strong>
            <pre style="margin-top: 8px; background: var(--ui-bg-subtle, #f5f5f5); padding: 10px; border-radius: 6px; font-size: 12px; overflow: auto">{{ JSON.stringify(multicast.udp_proxy || {}, null, 2) }}</pre>
          </div>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const activeTab = ref('ping')
const loading = ref(false)
const dryRun = ref(false)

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
  { title: '操作', key: 'actions', width: 170 },
]

function base() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}`
}

function flattenIfaces(list: any): string[] {
  if (!Array.isArray(list)) return ['auto']
  const out = list.map((x) => (Array.isArray(x) ? String(x[0]) : String(x))).filter(Boolean)
  return out.length ? out : ['auto']
}

async function loadDiagIfaces() {
  const res = await api.get(`${base()}/diagnostics/interfaces`, undefined, true)
  pingIfaces.value = flattenIfaces(res?.ping?.interface)
  traceIfaces.value = flattenIfaces(res?.traceroute?.interface)
}

async function pollPing() {
  try {
    const res = await api.get(`${base()}/diagnostics/ping`, undefined, true)
    const rows = Array.isArray(res?.data) ? res.data : []
    pingOutput.value = rows[0]?.response || JSON.stringify(res, null, 2)
    if (rows[0]?.status === 0 && diagTimer) {
      clearInterval(diagTimer)
      diagTimer = null
    }
  } catch {}
}

async function startPing() {
  try {
    await api.post(`${base()}/diagnostics/ping/start${dryRun.value ? '?dry_run=1' : ''}`, pingForm.value, true)
    message.success(dryRun.value ? 'Ping 演练完成' : 'Ping 已启动')
    if (!dryRun.value) {
      if (diagTimer) clearInterval(diagTimer)
      diagTimer = setInterval(pollPing, 1500)
      pollPing()
    }
  } catch (e: any) {
    message.error(e?.message || '启动 Ping 失败')
  }
}

async function stopPing() {
  if (diagTimer) {
    clearInterval(diagTimer)
    diagTimer = null
  }
  try {
    await api.post(`${base()}/diagnostics/ping/stop${dryRun.value ? '?dry_run=1' : ''}`, {}, true)
    message.success('已停止 Ping')
  } catch (e: any) {
    message.error(e?.message || '停止失败')
  }
}

async function pollTrace() {
  try {
    const res = await api.get(`${base()}/diagnostics/traceroute`, undefined, true)
    const rows = Array.isArray(res?.data) ? res.data : []
    traceOutput.value = rows[0]?.response || JSON.stringify(res, null, 2)
    if (rows[0]?.status === 0 && diagTimer) {
      clearInterval(diagTimer)
      diagTimer = null
    }
  } catch {}
}

async function startTrace() {
  try {
    await api.post(`${base()}/diagnostics/traceroute/start${dryRun.value ? '?dry_run=1' : ''}`, traceForm.value, true)
    message.success(dryRun.value ? 'Traceroute 演练完成' : 'Traceroute 已启动')
    if (!dryRun.value) {
      if (diagTimer) clearInterval(diagTimer)
      diagTimer = setInterval(pollTrace, 1500)
      pollTrace()
    }
  } catch (e: any) {
    message.error(e?.message || '启动路由追踪失败')
  }
}

async function stopTrace() {
  if (diagTimer) {
    clearInterval(diagTimer)
    diagTimer = null
  }
  try {
    await api.post(`${base()}/diagnostics/traceroute/stop${dryRun.value ? '?dry_run=1' : ''}`, {}, true)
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
    await api.post(`${base()}/diagnostics/speedtest/start${dryRun.value ? '?dry_run=1' : ''}`, { interfaces }, true)
    message.success(dryRun.value ? '测速演练完成' : '宽带测速已启动')
  } catch (e: any) {
    message.error(e?.message || '启动测速失败')
  }
}

async function stopSpeedtest() {
  try {
    await api.post(`${base()}/diagnostics/speedtest/stop${dryRun.value ? '?dry_run=1' : ''}`, {}, true)
    message.success('已停止测速')
  } catch (e: any) {
    message.error(e?.message || '停止测速失败')
  }
}

async function startIperf() {
  try {
    await api.post(`${base()}/diagnostics/iperf/start${dryRun.value ? '?dry_run=1' : ''}`, iperfForm.value, true)
    message.success(dryRun.value ? 'iPerf 演练完成' : '吞吐测试已启动')
  } catch (e: any) {
    message.error(e?.message || '启动吞吐测试失败')
  }
}

async function stopIperf() {
  try {
    await api.post(`${base()}/diagnostics/iperf/stop${dryRun.value ? '?dry_run=1' : ''}`, {}, true)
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
    await api.post(`${base()}/captures/${encodeURIComponent(String(id))}/${action}${dryRun.value ? '?dry_run=1' : ''}`, {}, true)
    message.success('抓包操作已下发')
    if (!dryRun.value) await loadCaptures()
  } catch (e: any) {
    message.error(e?.message || '抓包操作失败')
  }
}

async function loadMulticast() {
  multicast.value = await api.get(`${base()}/multicast`, undefined, true)
}

async function refreshCurrent() {
  if (!store.activeRouterId) return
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
    }
  } catch (e: any) {
    message.error(e?.message || '加载数据失败')
  } finally {
    loading.value = false
  }
}

watch(() => store.activeRouterId, () => refreshCurrent())
onMounted(() => refreshCurrent())
onUnmounted(() => {
  if (diagTimer) clearInterval(diagTimer)
})
</script>
