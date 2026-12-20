<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">虚拟机</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 QEMU/KVM 虚拟化编排 API（支持直连与跨网 Agent），提供生命周期控制、快照管理与一键 VNC 控制台
        </p>
      </div>
      <a-space wrap>
        <a-button :loading="checkingEnv" @click="runCheckEnv">检测 KVM 加速</a-button>
        <a-button type="primary" @click="openCreateVm">+ 新建虚拟机</a-button>
        <a-button :loading="loading" @click="loadAll">刷新</a-button>
      </a-space>
    </div>

    <a-alert
      v-if="errorMsg"
      type="warning"
      show-icon
      :message="errorMsg"
      description="爱快 4.0 虚拟机模块通过根路径 /Action/login 会话鉴权；请确认已在「设置 → 路由器」中为当前路由器配置了 Web 管理账号与密码。"
      style="margin-bottom: 12px"
    >
      <template #action>
        <a-button size="small" @click="router.push('/settings?tab=routers')">前往配置凭据</a-button>
      </template>
    </a-alert>

    <!-- 4 KPI Cards -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">虚拟机总数</div>
        <div class="stat-value tabular-nums">
          {{ vms.length }}
          <span style="font-size: 13px; font-weight: 400; color: #16a34a">（运行中 {{ runningCount }}）</span>
        </div>
        <div class="stat-hint">已停止 {{ Math.max(0, vms.length - runningCount) }} 台</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">分配 vCPU / 内存</div>
        <div class="stat-value tabular-nums">{{ totalVcpu }} 核</div>
        <div class="stat-hint">总内存 {{ formatMemory(totalMemMb) }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">KVM 硬件加速</div>
        <div class="stat-value" style="font-size: 20px">
          <a-badge :status="kvmStatus === 'ok' ? 'success' : kvmStatus === 'unsupported' ? 'warning' : 'default'" />
          {{ kvmStatus === 'ok' ? '支持已就绪' : kvmStatus === 'unsupported' ? '不可用' : '未检测' }}
        </div>
        <div class="stat-hint">硬件直通网卡组 {{ vfioList.length }} 组</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">可用存储分区 / 接口</div>
        <div class="stat-value tabular-nums">{{ partitions.length }} 个分区</div>
        <div class="stat-hint">网口 {{ bridgeIfaces.join(' / ') || '—' }}</div>
      </div>
    </div>

    <div class="panel-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px">
        <a-input-search
          v-model:value="keyword"
          placeholder="搜索名称 / 系统 / 网卡 / 分区"
          style="width: 260px"
          size="small"
          allow-clear
        />
        <span style="font-size: 12px; color: var(--ui-text-muted)">共 {{ filteredVms.length }} 台虚拟机</span>
      </div>

      <a-table :dataSource="filteredVms" :columns="vmCols" row-key="id" size="small" :pagination="{ pageSize: 12 }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="Number(record.status) === 1 ? 'green' : 'default'" style="margin: 0">
              {{ Number(record.status) === 1 ? '运行中' : '已停止' }}
            </a-tag>
            <span style="margin-left: 6px; font-size: 11px; color: var(--ui-text-muted)">{{ record.system || 'Linux' }}</span>
          </template>
          <template v-else-if="column.key === 'spec'">
            <div class="tabular-nums">
              {{ record.cpu_cores || 1 }} vCPU · {{ formatMemory(Number(record.mem_size || 0)) }}
            </div>
            <div style="font-size: 11px; color: var(--ui-text-muted)">
              <span v-if="record.uefi">UEFI</span><span v-else>BIOS</span>
              · {{ Number(record.accel) === 1 ? 'KVM 加速' : '软件模拟' }}
              <span v-if="Number(record.auto_start) === 1"> · 自启</span>
            </div>
          </template>
          <template v-else-if="column.key === 'disk'">
            <div><code>{{ record.partname || 'disk' }}</code></div>
            <div style="font-size: 11px; color: var(--ui-text-muted)">{{ formatVdisk(record.vdisk) }}</div>
          </template>
          <template v-else-if="column.key === 'nic'">
            <div v-for="n in parseBrname(record.brname)" :key="n.mac" style="font-size: 12px">
              <strong>{{ n.iface }}</strong> <span class="tabular-nums" style="color: var(--ui-text-muted)">{{ n.mac }}</span>
            </div>
          </template>
          <template v-else-if="column.key === 'vnc'">
            <a-button size="small" type="link" style="padding: 0" @click="openVncConsole(record)">
              VNC :{{ record.vnc_port || '—' }}
            </a-button>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space wrap>
              <a-button v-if="Number(record.status) !== 1" size="small" type="primary" @click="vmAction(record.id, 'up')">
                启动
              </a-button>
              <template v-else>
                <a-button size="small" @click="vmAction(record.id, 'down')">关机</a-button>
                <a-popconfirm title="强制断电关机可能导致未落盘数据丢失，确认继续？" @confirm="vmAction(record.id, 'force-down')">
                  <a-button size="small" danger>强关</a-button>
                </a-popconfirm>
              </template>
              <a-button size="small" @click="vmAction(record.id, 'restart')">重启</a-button>
              <a-button size="small" @click="openSnapshots(record)">快照</a-button>
              <a-button size="small" @click="openEditVm(record)">配置</a-button>
              <a-popconfirm title="确认删除该虚拟机（虚拟磁盘文件将保留在分区中）？" @confirm="deleteVm(record.id)">
                <a-button size="small" danger>删除</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <!-- Create / Edit VM Modal -->
    <a-modal
      v-model:open="vmModal"
      :title="editingVmId ? '编辑虚拟机配置' : '新建虚拟机'"
      width="640px"
      @ok="saveVm"
    >
      <a-form layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="虚拟机名称" required>
              <a-input v-model:value="vmForm.name" :disabled="Boolean(editingVmId)" placeholder="如 ubuntu-aiops" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="系统类型">
              <a-select v-model:value="vmForm.system">
                <a-select-option value="Linux">Linux</a-select-option>
                <a-select-option value="Windows">Windows</a-select-option>
                <a-select-option value="OpenWrt">OpenWrt</a-select-option>
                <a-select-option value="iKuai">iKuai</a-select-option>
                <a-select-option value="Other">其他</a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="8">
            <a-form-item label="CPU 核心数" required>
              <a-input-number v-model:value="vmForm.cpu_cores" :min="1" :max="64" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="CPU 权重 (%)">
              <a-input-number v-model:value="vmForm.cpu_usage" :min="10" :max="100" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="内存 (MB)" required>
              <a-input-number v-model:value="vmForm.mem_size" :min="128" :step="512" style="width: 100%" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="存储分区" required>
              <a-select v-model:value="vmForm.partname">
                <a-select-option v-for="p in partitions" :key="p.f_name" :value="p.f_name">
                  {{ p.f_name }} ({{ formatBytes(p.st_size) }})
                </a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="系统盘 (vdisk)">
              <a-input v-model:value="vmForm.vdisk" placeholder="create@100@os@virtio" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="网卡接口 (如 lan1 或 lan1@MAC@none)">
              <a-input v-model:value="vmForm.brname" placeholder="lan1" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="光驱 ISO 路径（可选）">
              <a-input v-model:value="vmForm.iso" placeholder="/disk/ubuntu.iso" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="8">
            <a-form-item label="VNC 端口">
              <a-input-number v-model:value="vmForm.vnc_port" :min="5900" :max="65535" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="VNC 密码">
              <a-input-password v-model:value="vmForm.vnc_pwd" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="VNC 允许访问">
              <a-switch :checked="vmForm.vnc_acl === 0" @change="(v: any) => (vmForm.vnc_acl = v ? 0 : 1)" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-space size="large">
          <span>开机自启：<a-switch :checked="vmForm.auto_start === 1" @change="(v: any) => (vmForm.auto_start = v ? 1 : 0)" /></span>
          <span>UEFI 引导：<a-switch :checked="vmForm.uefi === 1" @change="(v: any) => (vmForm.uefi = v ? 1 : 0)" /></span>
          <span>KVM 硬件加速：<a-switch :checked="vmForm.accel === 1" @change="(v: any) => (vmForm.accel = v ? 1 : 0)" /></span>
        </a-space>
      </a-form>
    </a-modal>

    <!-- Snapshot Modal -->
    <a-modal
      v-model:open="snapModal"
      :title="`快照管理 · ${snapVm?.name || ''}`"
      :footer="null"
      width="680px"
    >
      <div style="display: flex; gap: 8px; margin-bottom: 14px">
        <a-input v-model:value="newSnapName" placeholder="输入新快照名称，如 before-upgrade" @pressEnter="createSnapshot" />
        <a-button type="primary" :loading="acting === 'snap-create'" @click="createSnapshot">创建快照</a-button>
      </div>
      <a-table :dataSource="snapshots" :columns="snapCols" row-key="name" size="small" :pagination="false">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'actions'">
            <a-space>
              <a-popconfirm title="确认恢复此快照？当前虚拟机运行状态与磁盘将回滚到该时间点。" @confirm="snapshotOp('apply', record.name)">
                <a-button size="small" type="primary" ghost>恢复</a-button>
              </a-popconfirm>
              <a-popconfirm title="确认删除此快照？" @confirm="snapshotOp('delete', record.name)">
                <a-button size="small" danger>删除</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </a-modal>

    <!-- VNC Console Modal -->
    <a-modal
      v-model:open="vncModal"
      :title="`VNC 控制台 · ${vncVm?.name || ''} (端口 ${vncPort})`"
      :footer="null"
      width="920px"
    >
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 12px; color: var(--ui-text-muted)">
        <span>控制台地址：<code>{{ vncUrl }}</code></span>
        <a-button size="small" type="primary" @click="openVncExternal">在新标签页打开完整控制台 ↗</a-button>
      </div>
      <iframe
        v-if="vncModal && vncUrl"
        :src="vncUrl"
        style="width: 100%; height: 520px; border: 1px solid var(--ui-border-card); border-radius: 8px; background: #000"
        allow="clipboard-read; clipboard-write"
      />
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api, formatBytes } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const router = useRouter()

const loading = ref(false)
const checkingEnv = ref(false)
const acting = ref('')
const errorMsg = ref('')
const kvmStatus = ref<'unknown' | 'ok' | 'unsupported'>('unknown')

const vms = ref<any[]>([])
const partitions = ref<any[]>([])
const bridgeIfaces = ref<string[]>([])
const vfioList = ref<any[]>([])
const keyword = ref('')

const vmModal = ref(false)
const editingVmId = ref<string>('')
const vmForm = reactive({
  name: '',
  system: 'Linux',
  cpu_cores: 2,
  cpu_usage: 100,
  mem_size: 2048,
  partname: 'disk',
  vdisk: 'create@100@os@virtio',
  brname: 'lan1',
  iso: '',
  vnc_port: 5901,
  vnc_pwd: '123456',
  vnc_acl: 0,
  auto_start: 1,
  uefi: 1,
  accel: 1,
  enabled: 'yes',
})

const snapModal = ref(false)
const snapVm = ref<any>(null)
const snapshots = ref<any[]>([])
const newSnapName = ref('')

const vncModal = ref(false)
const vncVm = ref<any>(null)
const vncPort = ref<number>(5901)
const vncUrl = ref('')

const runningCount = computed(() => vms.value.filter((v) => Number(v.status) === 1).length)
const totalVcpu = computed(() => vms.value.reduce((acc, v) => acc + Number(v.cpu_cores || 0), 0))
const totalMemMb = computed(() => vms.value.reduce((acc, v) => acc + Number(v.mem_size || 0), 0))

const filteredVms = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return vms.value
  return vms.value.filter((v) =>
    [v.name, v.tagname, v.system, v.partname, v.brname, v.iso].some((x) => String(x || '').toLowerCase().includes(kw))
  )
})

const vmCols = [
  { title: 'ID', dataIndex: 'id', width: 60 },
  { title: '虚拟机名称', customRender: ({ record }: any) => record.name || record.tagname || `VM-${record.id}`, width: 150 },
  { title: '状态 / 系统', key: 'status', width: 130 },
  { title: 'CPU / 内存 / 特性', key: 'spec', width: 190 },
  { title: '磁盘', key: 'disk', width: 160 },
  { title: '网络接口 / MAC', key: 'nic' },
  { title: '控制台', key: 'vnc', width: 105 },
  { title: '操作', key: 'actions', width: 285 },
]

const snapCols = [
  { title: '快照名称', dataIndex: 'name' },
  { title: '创建时间', customRender: ({ record }: any) => formatUnixTime(record.created_at || record.timestamp || record.create_time), width: 185 },
  { title: '操作', key: 'actions', width: 150 },
]

function vmBase() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/vm`
}

function formatMemory(mb: number) {
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB`
  return `${mb} MB`
}

function formatVdisk(raw: string) {
  if (!raw) return '—'
  const parts = raw.split('@')
  if (parts.length >= 3 && parts[0] === 'create') {
    return `新建 ${parts[1]} GB (${parts[2]})`
  }
  return raw
}

function parseBrname(raw: string): Array<{ iface: string; mac: string }> {
  if (!raw) return [{ iface: 'lan1', mac: '自动' }]
  return raw.split(',').filter(Boolean).map((seg) => {
    const parts = seg.split('@')
    return { iface: parts[0] || 'lan1', mac: parts[1] && parts[1] !== 'none' ? parts[1] : '自动' }
  })
}

function formatUnixTime(ts: any) {
  const n = Number(ts || 0)
  if (!n) return '—'
  const ms = n > 1e12 ? n : n * 1000
  return new Date(ms).toLocaleString('zh-CN', { hour12: false })
}

async function loadAll() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    const [vmRes, resRes] = await Promise.all([
      api.get(vmBase(), undefined, true),
      api.get(`${vmBase()}/resources`, undefined, true).catch(() => ({})),
    ])
    vms.value = Array.isArray(vmRes?.data) ? vmRes.data : Array.isArray(vmRes) ? vmRes : []
    partitions.value = Array.isArray(resRes?.partlist) ? resRes.partlist : []
    const ifaces: string[] = []
    if (Array.isArray(resRes?.interface)) {
      for (const item of resRes.interface) {
        if (Array.isArray(item) && item[0]) ifaces.push(String(item[0]))
        else if (typeof item === 'string') ifaces.push(item)
      }
    }
    bridgeIfaces.value = ifaces
    vfioList.value = Array.isArray(resRes?.vfio_ethlist) ? resRes.vfio_ethlist : []
    errorMsg.value = ''
  } catch (e: any) {
    errorMsg.value = e?.message || '无法读取虚拟机列表，请检查路由器 Web 凭据配置'
  } finally {
    loading.value = false
  }
}

async function runCheckEnv() {
  checkingEnv.value = true
  try {
    await api.get(`${vmBase()}/check-env`)
    kvmStatus.value = 'ok'
    message.success('当前路由器支持 KVM 硬件加速')
  } catch (e: any) {
    kvmStatus.value = 'unsupported'
    message.warning(e?.message || '当前环境未开启 KVM 硬件加速')
  } finally {
    checkingEnv.value = false
  }
}

async function vmAction(id: any, action: string) {
  try {
    await api.post(`${vmBase()}/${encodeURIComponent(String(id))}/${action}`)
    message.success(`已下发虚拟机操作：${action}`)
    setTimeout(loadAll, 700)
  } catch {}
}

async function deleteVm(id: any) {
  try {
    await api.del(`${vmBase()}/${encodeURIComponent(String(id))}`)
    message.success('已删除虚拟机')
    loadAll()
  } catch {}
}

function openCreateVm() {
  editingVmId.value = ''
  const nextPort = 5901 + vms.value.length
  Object.assign(vmForm, {
    name: '',
    system: 'Linux',
    cpu_cores: 2,
    cpu_usage: 100,
    mem_size: 2048,
    partname: partitions.value[0]?.f_name || 'disk',
    vdisk: 'create@100@os@virtio',
    brname: bridgeIfaces.value[0] || 'lan1',
    iso: '',
    vnc_port: nextPort,
    vnc_pwd: '123456',
    vnc_acl: 0,
    auto_start: 1,
    uefi: 1,
    accel: 1,
    enabled: 'yes',
  })
  vmModal.value = true
}

function openEditVm(rec: any) {
  editingVmId.value = String(rec.id)
  Object.assign(vmForm, {
    name: rec.name || rec.tagname || '',
    system: rec.system || 'Linux',
    cpu_cores: Number(rec.cpu_cores || 2),
    cpu_usage: Number(rec.cpu_usage || 100),
    mem_size: Number(rec.mem_size || 2048),
    partname: rec.partname || partitions.value[0]?.f_name || 'disk',
    vdisk: rec.vdisk || 'create@100@os@virtio',
    brname: rec.brname || 'lan1',
    iso: rec.iso || '',
    vnc_port: Number(rec.vnc_port || 5901),
    vnc_pwd: rec.vnc_pwd || '123456',
    vnc_acl: Number(rec.vnc_acl ?? 0),
    auto_start: Number(rec.auto_start ?? 1),
    uefi: Number(rec.uefi ?? 1),
    accel: Number(rec.accel ?? 1),
    enabled: rec.enabled || 'yes',
  })
  vmModal.value = true
}

async function saveVm() {
  if (!vmForm.name.trim()) {
    message.warning('请填写虚拟机名称')
    return
  }
  try {
    if (editingVmId.value) {
      await api.put(`${vmBase()}/${encodeURIComponent(editingVmId.value)}`, { ...vmForm })
      message.success('已更新虚拟机配置')
    } else {
      await api.post(vmBase(), { ...vmForm })
      message.success('已创建虚拟机')
    }
    vmModal.value = false
    loadAll()
  } catch {}
}

async function openSnapshots(rec: any) {
  snapVm.value = rec
  newSnapName.value = ''
  snapModal.value = true
  await reloadSnapshots()
}

async function reloadSnapshots() {
  if (!snapVm.value) return
  const res = await api.get(`${vmBase()}/${encodeURIComponent(String(snapVm.value.id))}/snapshots`)
  snapshots.value = Array.isArray(res?.snapshot) ? res.snapshot : []
}

async function createSnapshot() {
  if (!snapVm.value || !newSnapName.value.trim()) {
    message.warning('请输入快照名称')
    return
  }
  acting.value = 'snap-create'
  try {
    await api.post(`${vmBase()}/${encodeURIComponent(String(snapVm.value.id))}/snapshots`, {
      action: 'create',
      snapshot_name: newSnapName.value.trim(),
    })
    message.success('快照创建成功')
    newSnapName.value = ''
    await reloadSnapshots()
  } finally {
    acting.value = ''
  }
}

async function snapshotOp(action: 'apply' | 'delete', name: string) {
  if (!snapVm.value) return
  try {
    await api.post(`${vmBase()}/${encodeURIComponent(String(snapVm.value.id))}/snapshots`, {
      action,
      snapshot_name: name,
    })
    message.success(action === 'apply' ? '快照已恢复' : '快照已删除')
    await reloadSnapshots()
  } catch {}
}

async function openVncConsole(rec: any) {
  vncVm.value = rec
  vncPort.value = Number(rec.vnc_port || 5901)
  vncUrl.value = ''
  vncModal.value = true
  try {
    const info = await api.get(`${vmBase()}/${encodeURIComponent(String(rec.id))}/console`)
    if (info?.vnc_port) vncPort.value = Number(info.vnc_port)
    vncUrl.value = info?.vnc_url || `/vnc/index.html?${vncPort.value}`
  } catch {
    const host = (store.activeRouter?.base_url || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '')
    vncUrl.value = host ? `https://${host}/vnc/index.html?${vncPort.value}` : ''
  }
}

function openVncExternal() {
  if (vncUrl.value) window.open(vncUrl.value, '_blank')
}

watch(() => store.activeRouterId, loadAll)
onMounted(loadAll)
</script>
