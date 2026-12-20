<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">磁盘与分区管理</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 disk_mgmt 分区 API（支持直连与跨网 Agent），管理物理磁盘容量、业务用途挂载、分区与格式化
        </p>
      </div>
      <a-space wrap>
        <a-switch v-model:checked="dryRun" checked-children="演练" un-checked-children="实机" size="small" />
        <a-button :loading="loading" @click="loadDisks">刷新</a-button>
      </a-space>
    </div>

    <a-alert
      v-if="errorMsg"
      type="warning"
      show-icon
      :message="errorMsg"
      description="爱快 4.0 磁盘管理模块通过根路径 /Action/login 会话鉴权；请确认已在「设置 → 路由器」中为当前路由器配置了 Web 管理账号与密码。"
      style="margin-bottom: 12px"
    >
      <template #action>
        <a-button size="small" @click="router.push('/settings?tab=routers')">前往配置凭据</a-button>
      </template>
    </a-alert>

    <a-alert
      v-if="summary.busy"
      type="info"
      show-icon
      style="margin-bottom: 12px"
      message="磁盘分区或格式化操作正在后台执行中，页面每 4 秒自动刷新进度..."
    />

    <!-- 4 KPI Cards -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">物理磁盘</div>
        <div class="stat-value tabular-nums">{{ summary.disk_count }} 块</div>
        <div class="stat-hint">有效分区共 {{ summary.partition_count }} 个</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">总存储容量</div>
        <div class="stat-value tabular-nums">{{ formatBytes(summary.total_capacity) }}</div>
        <div class="stat-hint">所有已识别物理磁盘汇总</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">已用空间</div>
        <div class="stat-value tabular-nums">{{ formatBytes(summary.used_space) }}</div>
        <div class="stat-hint">按已挂载分区统计</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">剩余可用空间</div>
        <div class="stat-value tabular-nums" style="color: #16a34a">{{ formatBytes(summary.available_space) }}</div>
        <div class="stat-hint">使用率 {{ overallUsagePercent }}%</div>
      </div>
    </div>

    <!-- Physical Disk Cards -->
    <div v-if="disks.length === 0 && !loading && !errorMsg" class="panel-card" style="text-align: center; color: var(--ui-text-muted); padding: 36px">
      当前路由器未检测到可管理的物理磁盘
    </div>

    <div v-for="disk in disks" :key="disk.disk" class="panel-card" style="margin-bottom: 14px">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px">
        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px">
          <strong style="font-size: 16px">{{ disk.disk }}</strong>
          <span v-if="disk.model" style="color: var(--ui-text-muted)">{{ disk.model }}</span>
          <span class="tabular-nums" style="color: var(--ui-text-muted)">（{{ formatBytes(disk.size) }}）</span>
          <a-tag v-if="disk.is_ssd" color="blue" style="margin: 0">SSD</a-tag>
          <a-tag v-else color="default" style="margin: 0">机械盘</a-tag>
          <a-tag v-if="disk.is_system" color="processing" style="margin: 0">系统盘</a-tag>
          <a-tag v-if="disk.is_removable" color="cyan" style="margin: 0">可移动</a-tag>
          <a-tag v-if="disk.raid_member || disk.raid_holder" color="purple" style="margin: 0">
            RAID {{ disk.raid_member || disk.raid_holder }}
          </a-tag>
          <a-tag v-if="disk.is_busy" color="warning" style="margin: 0">处理中</a-tag>
          <a-tag v-if="disk.type" style="margin: 0">{{ disk.type.toUpperCase() }}</a-tag>
        </div>
        <a-button size="small" danger @click="openPartitionModal(disk)">重新分区</a-button>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px">
        <div
          v-for="part in disk.partitions"
          :key="part.name"
          style="border: 1px solid var(--ui-border, #e5e7eb); border-radius: 8px; padding: 12px"
        >
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 6px">
            <div>
              <div style="font-weight: 600; font-size: 14px">
                <code>{{ part.name }}</code>
                <span v-if="part.mount_name" style="margin-left: 4px; font-weight: 400; color: var(--ui-text-muted)">
                  ({{ part.mount_name }})
                </span>
              </div>
              <div style="margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px">
                <a-tag color="default" style="margin: 0">{{ part.type_label }}</a-tag>
                <a-tag :color="purposeColor(part)" style="margin: 0">{{ part.purpose_label }}</a-tag>
                <a-tag v-if="part.fs_type" color="geekblue" style="margin: 0">{{ part.fs_type }}</a-tag>
                <a-tag v-if="part.formatting" color="warning" style="margin: 0">格式化中</a-tag>
              </div>
            </div>
            <a-space size="small">
              <a-tooltip :title="part.protected ? '系统内置分区（part3/part5）不支持修改业务绑定' : '修改业务用途与挂载名'">
                <a-button size="small" :disabled="part.protected" @click="openBindModal(part)">绑定</a-button>
              </a-tooltip>
              <a-button size="small" danger @click="openFormatDrawer(part)">格式化</a-button>
            </a-space>
          </div>

          <div v-if="part.mounted" style="margin-top: 8px">
            <div class="tabular-nums" style="display: flex; justify-content: space-between; font-size: 12px; color: var(--ui-text-muted); margin-bottom: 4px">
              <span>已用 {{ formatBytes(part.used_bytes) }} / {{ formatBytes(part.total_bytes) }}</span>
              <span>{{ part.usage_percent }}%</span>
            </div>
            <a-progress
              :percent="part.usage_percent"
              :show-info="false"
              :stroke-color="usageColor(part.usage_percent)"
              size="small"
            />
          </div>
          <div v-else style="margin-top: 8px; font-size: 12px; color: var(--ui-text-muted)">
            未挂载 · 分区容量 {{ formatBytes(part.size) }}
          </div>

          <div v-if="part.fs_uuid" class="tabular-nums" style="margin-top: 6px; font-size: 11px; color: var(--ui-text-muted); word-break: break-all">
            UUID: {{ part.fs_uuid }}
          </div>
        </div>
      </div>
    </div>

    <!-- Bind Business Purpose Modal -->
    <a-modal
      v-model:open="bindModal"
      :title="`分区业务绑定 · ${bindForm.part}`"
      :confirm-loading="submitting"
      @ok="submitBind"
    >
      <a-form layout="vertical">
        <a-form-item label="业务用途 (mt_purpose)" required>
          <a-select v-model:value="bindForm.mt_purpose">
            <a-select-option v-for="opt in purposeOptions" :key="opt.value" :value="opt.value">
              {{ opt.value }} - {{ opt.label }}
            </a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item
          v-if="bindForm.mt_purpose === 1"
          label="挂载目录名 (mt_name)"
          required
          extra="最多 16 字节 UTF-8，仅支持中文、字母、数字、下划线与短横线（如 disk）"
        >
          <a-input v-model:value="bindForm.mt_name" placeholder="如 disk" :maxlength="16" />
        </a-form-item>
        <a-alert
          v-if="dryRun"
          type="info"
          show-icon
          message="当前处于演练模式（Dry-Run），提交后仅返回预览参数，不会改动路由器配置。"
        />
      </a-form>
    </a-modal>

    <!-- Re-Partition Disk RiskConfirmDrawer -->
    <RiskConfirmDrawer
      v-model:open="partModal"
      :title="`重新分区磁盘 · ${activeDisk?.disk || ''}`"
      risk-level="high"
      :target-label="`${activeDisk?.disk || ''} (${formatBytes(activeDisk?.size || 0)})`"
      :before-text="`${activeDisk?.partitions?.length || 0} 个现有分区`"
      :after-text="`${partSizesGb.length} 个新分区 (${partSizesGb.join('GB + ')}GB)`"
      :warning="activeDisk?.is_system ? '高风险：系统盘最多 4 个分区，执行后可能需要重启路由器生效。' : '高风险：重新分区将清空磁盘原有全部数据，最后一个分区自动占满剩余容量。'"
      :confirm-word="activeDisk?.disk || ''"
      :loading="submitting"
      :dry-run-result="partDryResult"
      @confirm="submitPartition"
    >
      <div v-if="activeDisk">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px">
          <span class="tabular-nums" style="font-size: 12px; color: var(--ui-text-muted)">
            分区数上限 {{ maxParts }} 个
          </span>
          <a-space size="small">
            <a-button size="small" :disabled="partSizesGb.length >= maxParts" @click="addPartRow">+ 增加</a-button>
            <a-button size="small" :disabled="partSizesGb.length <= 1" @click="removePartRow">减少</a-button>
          </a-space>
        </div>
        <div v-for="(_, idx) in partSizesGb" :key="idx" style="margin-bottom: 6px">
          <a-form-item
            :label="`分区 ${idx + 1}`"
            style="margin-bottom: 4px"
            :extra="idx === partSizesGb.length - 1 && partSizesGb.length > 1 ? '自动填满剩余空间（提交 0 MB）' : ''"
          >
            <a-input-number
              v-model:value="partSizesGb[idx]"
              :min="1"
              :max="Math.max(1, Math.floor(activeDisk.size / 1073741824))"
              addon-after="GB"
              style="width: 100%"
              :disabled="idx === partSizesGb.length - 1 && partSizesGb.length > 1"
            />
          </a-form-item>
        </div>
      </div>
    </RiskConfirmDrawer>

    <!-- Format Partition RiskConfirmDrawer -->
    <RiskConfirmDrawer
      v-model:open="formatModal"
      :title="`格式化分区 · ${formatTarget?.name || ''}`"
      risk-level="high"
      :target-label="`${formatTarget?.name || ''} (${formatBytes(formatTarget?.size || 0)})`"
      :before-text="`FS: ${formatTarget?.fs_type || '未知'}\n用途: ${formatTarget?.purpose_label || '未分配'}\n已用: ${formatBytes(formatTarget?.used_bytes || 0)}`"
      :after-text="`action: partition_format\n数据将被全部清空并重建文件系统`"
      :warning="formatTarget?.protected ? '高风险：正在格式化系统内置分区，完成后必须重启路由器！' : '高风险：格式化将清空该分区全部数据且不可撤销。'"
      :confirm-word="formatTarget?.name || ''"
      :loading="submitting"
      :dry-run-result="formatDryResult"
      @confirm="doFormat"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import RiskConfirmDrawer from '@/components/RiskConfirmDrawer.vue'

const router = useRouter()
const store = useAppStore()

const loading = ref(false)
const submitting = ref(false)
const errorMsg = ref('')
const dryRun = ref(false)

const summary = ref({
  disk_count: 0,
  partition_count: 0,
  total_capacity: 0,
  used_space: 0,
  available_space: 0,
  busy: false,
})
const disks = ref<any[]>([])

let pollTimer: ReturnType<typeof setTimeout> | null = null

const purposeOptions = [
  { value: 0, label: '未分配' },
  { value: 1, label: '普通存储' },
  { value: 2, label: '有由放行' },
  { value: 3, label: '视频缓存' },
  { value: 4, label: '行为记录' },
  { value: 5, label: '钉钉传输' },
]

const overallUsagePercent = computed(() => {
  const total = Number(summary.value.used_space || 0) + Number(summary.value.available_space || 0)
  if (!total) return 0
  return Math.round((Number(summary.value.used_space || 0) / total) * 100)
})

const bindModal = ref(false)
const bindForm = ref({ part: '', mt_purpose: 1, mt_name: '' })

const partModal = ref(false)
const activeDisk = ref<any>(null)
const partSizesGb = ref<number[]>([100])
const partDryResult = ref('')
const maxParts = computed(() => (activeDisk.value?.is_system ? 4 : 8))

const formatModal = ref(false)
const formatTarget = ref<any>(null)
const formatDryResult = ref('')

function disksBase() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/disks`
}

function formatBytes(bytes: number) {
  const b = Number(bytes || 0)
  if (b <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let div = 1024
  let idx = 0
  let n = b / 1024
  while (n >= 1024 && idx < units.length - 1) {
    div *= 1024
    n /= 1024
    idx++
  }
  if (b < 1024) return `${b} B`
  const val = b / div
  return `${val >= 100 ? Math.round(val) : val.toFixed(2)} ${units[idx + 1]}`
}

function usageColor(pct: number) {
  if (pct >= 85) return '#ef4444'
  if (pct >= 70) return '#f59e0b'
  return '#16a34a'
}

function purposeColor(part: any) {
  if (part.protected) return 'processing'
  if (Number(part.purpose) === 1) return 'green'
  if (Number(part.purpose) === 0) return 'default'
  return 'purple'
}

function clearPoll() {
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

async function loadDisks(silent = false) {
  if (!store.activeRouterId) return
  if (!silent) loading.value = true
  clearPoll()
  try {
    const res = await api.get(disksBase(), undefined, true)
    summary.value = res?.summary || {
      disk_count: 0,
      partition_count: 0,
      total_capacity: 0,
      used_space: 0,
      available_space: 0,
      busy: false,
    }
    disks.value = Array.isArray(res?.disks) ? res.disks : []
    errorMsg.value = ''
    if (summary.value.busy) {
      pollTimer = setTimeout(() => loadDisks(true), 4000)
    }
  } catch (e: any) {
    errorMsg.value = e?.message || '读取磁盘与分区信息失败，请检查路由器 Web 凭据配置'
  } finally {
    if (!silent) loading.value = false
  }
}

function openBindModal(part: any) {
  bindForm.value = {
    part: part.name,
    mt_purpose: Number(part.purpose ?? 1),
    mt_name: part.mount_name || 'disk',
  }
  bindModal.value = true
}

async function submitBind() {
  submitting.value = true
  try {
    const res = await api.post(
      `${disksBase()}/bind${dryRun.value ? '?dry_run=1' : ''}`,
      {
        part: bindForm.value.part,
        mt_purpose: bindForm.value.mt_purpose,
        mt_name: bindForm.value.mt_purpose === 1 ? bindForm.value.mt_name.trim() : '',
      },
      { silent: true }
    )
    if (dryRun.value) {
      message.info(`演练预览已生成：${JSON.stringify(res)}`)
    } else {
      message.success('分区业务绑定已更新')
      bindModal.value = false
      await loadDisks(true)
    }
  } catch (e: any) {
    message.error(e?.message || '绑定业务用途失败')
  } finally {
    submitting.value = false
  }
}

function openPartitionModal(disk: any) {
  activeDisk.value = disk
  partDryResult.value = ''
  const totalGb = Math.max(1, Math.floor(Number(disk.size || 0) / 1073741824))
  partSizesGb.value = [totalGb]
  partModal.value = true
}

function addPartRow() {
  if (partSizesGb.value.length >= maxParts.value) return
  const totalGb = Math.max(1, Math.floor(Number(activeDisk.value?.size || 0) / 1073741824))
  const nextCount = partSizesGb.value.length + 1
  const each = Math.max(1, Math.floor(totalGb / nextCount))
  const next = Array.from({ length: nextCount }, (_, idx) => (idx === nextCount - 1 ? totalGb - each * (nextCount - 1) : each))
  partSizesGb.value = next.map((v) => Math.max(1, v))
}

function removePartRow() {
  if (partSizesGb.value.length <= 1) return
  const totalGb = Math.max(1, Math.floor(Number(activeDisk.value?.size || 0) / 1073741824))
  const nextCount = partSizesGb.value.length - 1
  const each = Math.max(1, Math.floor(totalGb / nextCount))
  partSizesGb.value = Array.from({ length: nextCount }, (_, idx) => (idx === nextCount - 1 ? totalGb - each * (nextCount - 1) : each))
}

async function submitPartition() {
  if (!activeDisk.value) return
  submitting.value = true
  try {
    const res = await api.post(
      `${disksBase()}/partition${store.dryRun ? '?dry_run=1' : ''}`,
      {
        disk: activeDisk.value.disk,
        sizes_gb: partSizesGb.value,
      },
      { silent: true }
    )
    if (store.dryRun) {
      partDryResult.value = JSON.stringify(res, null, 2)
      message.info('演练预览完成（未改动磁盘）')
    } else {
      if (res?.requires_restart) {
        message.warning('系统盘分区指令已下发，处理完成后建议重启路由器')
      } else {
        message.success('磁盘分区指令已下发')
      }
      partModal.value = false
      await loadDisks(true)
    }
  } catch (e: any) {
    message.error(e?.message || '分区失败')
  } finally {
    submitting.value = false
  }
}

function openFormatDrawer(part: any) {
  formatTarget.value = part
  formatDryResult.value = ''
  formatModal.value = true
}

async function doFormat() {
  if (!formatTarget.value) return
  submitting.value = true
  try {
    const res = await api.post(
      `${disksBase()}/format${store.dryRun ? '?dry_run=1' : ''}`,
      { part: formatTarget.value.name },
      { silent: true }
    )
    if (store.dryRun) {
      formatDryResult.value = JSON.stringify(res, null, 2)
      message.info('格式化演练预览完成')
    } else {
      if (res?.requires_restart) {
        message.warning(`系统分区 ${formatTarget.value.name} 格式化指令已下发，完成后需重启路由器`)
      } else {
        message.success(`分区 ${formatTarget.value.name} 格式化指令已下发`)
      }
      formatModal.value = false
      await loadDisks(true)
    }
  } catch (e: any) {
    message.error(e?.message || '格式化失败')
  } finally {
    submitting.value = false
  }
}

watch(
  () => store.activeRouterId,
  () => {
    loadDisks()
  }
)

onMounted(() => {
  loadDisks()
})

onBeforeUnmount(() => {
  clearPoll()
})
</script>
