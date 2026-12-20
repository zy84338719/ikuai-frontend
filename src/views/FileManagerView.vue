<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">文件管理与 RAID 存储</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 file_mgmt 与 raid_mgmt API（/diskManagementFileManagement & /diskManagementRaidManagement）
        </p>
      </div>
      <a-space wrap>
        <a-switch v-model:checked="dryRun" checked-children="演练" un-checked-children="实机" size="small" />
        <a-button type="primary" @click="openMkdir">+ 新建目录</a-button>
        <a-button :loading="loading" @click="refreshCurrent">刷新</a-button>
      </a-space>
    </div>

    <a-tabs v-model:activeKey="activeTab" @change="onTabChange">
      <a-tab-pane key="files" tab="文件浏览 (file_mgmt)">
        <div class="panel-card">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px">
            <a-breadcrumb>
              <a-breadcrumb-item>
                <a @click="goPath('/')">根目录 /</a>
              </a-breadcrumb-item>
              <a-breadcrumb-item v-for="(seg, idx) in pathSegments" :key="idx">
                <a @click="goPath('/' + pathSegments.slice(0, idx + 1).join('/'))">{{ seg }}</a>
              </a-breadcrumb-item>
            </a-breadcrumb>
            <span class="tabular-nums" style="font-size: 12px; color: var(--ui-text-muted)">共 {{ files.length }} 项</span>
          </div>

          <a-table :dataSource="files" :columns="fileCols" row-key="f_name" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'name'">
                <a v-if="isDir(record)" @click="enterDir(record.f_name)" style="font-weight: 500">
                  📁 {{ record.f_name }}
                </a>
                <span v-else>📄 {{ record.f_name }}</span>
              </template>
              <template v-else-if="column.key === 'type'">
                <a-tag :color="isDir(record) ? 'blue' : 'default'" style="margin: 0">
                  {{ isDir(record) ? '目录' : '文件' }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'size'">
                <span class="tabular-nums">{{ isDir(record) ? '—' : formatBytes(record.st_size) }}</span>
              </template>
              <template v-else-if="column.key === 'mtime'">
                <span class="tabular-nums">{{ formatTime(record.st_mtime) }}</span>
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-space size="small">
                  <a-button size="small" @click="openRename(record.f_name)">重命名</a-button>
                  <a-popconfirm :title="`确认删除 ${record.f_name}？`" @confirm="removeFile(record.f_name)">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </div>
      </a-tab-pane>

      <a-tab-pane key="raid" tab="RAID 阵列管理 (raid_mgmt)">
        <div class="panel-card">
          <a-table :dataSource="raids" :columns="raidCols" row-key="id" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'size'">
                <span class="tabular-nums">{{ formatBytes(record.size) }}</span>
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-space size="small">
                  <a-button size="small" @click="openRaidEdit(record)">备注</a-button>
                  <a-button size="small" danger @click="openRaidDeleteDrawer(record)">删除</a-button>
                </a-space>
              </template>
            </template>
          </a-table>
        </div>
      </a-tab-pane>
    </a-tabs>

    <a-modal v-model:open="mkdirModal" title="新建目录" :confirm-loading="submitting" @ok="submitMkdir">
      <a-form layout="vertical">
        <a-form-item label="当前路径">
          <a-input :value="currentPath" disabled />
        </a-form-item>
        <a-form-item label="目录名" required>
          <a-input v-model:value="newDirName" placeholder="如 backup" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="renameModal" title="重命名" :confirm-loading="submitting" @ok="submitRename">
      <a-form layout="vertical">
        <a-form-item :label="`新名称（原名称：${renameOld}）`" required>
          <a-input v-model:value="renameNew" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="raidModal" title="编辑 RAID 备注" :confirm-loading="submitting" @ok="submitRaidEdit">
      <a-form layout="vertical">
        <a-form-item label="备注说明">
          <a-input v-model:value="raidComment" />
        </a-form-item>
      </a-form>
    </a-modal>

    <RiskConfirmDrawer
      v-model:open="raidDelModal"
      :title="`删除 RAID 阵列 · ${raidDelTarget?.name || ''}`"
      risk-level="high"
      :target-label="`${raidDelTarget?.name || ''} (${raidDelTarget?.level || 'RAID'})`"
      :before-text="`成员盘: ${raidDelTarget?.disks || '—'}\n容量: ${formatBytes(raidDelTarget?.size || 0)}`"
      :after-text="`action: raid_mgmt.del\n阵列将被销毁并解除成员盘绑定`"
      warning="高风险：删除软件 RAID 阵列将破坏阵列数据且不可恢复。"
      :confirm-word="raidDelTarget?.name || ''"
      :loading="submitting"
      :dry-run-result="raidDelDryResult"
      @confirm="confirmDeleteRaid"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import RiskConfirmDrawer from '@/components/RiskConfirmDrawer.vue'

const store = useAppStore()
const activeTab = ref('files')
const loading = ref(false)
const submitting = ref(false)
const dryRun = ref(false)

const currentPath = ref('/')
const files = ref<any[]>([])
const raids = ref<any[]>([])

const mkdirModal = ref(false)
const newDirName = ref('')
const renameModal = ref(false)
const renameOld = ref('')
const renameNew = ref('')
const raidModal = ref(false)
const raidEditId = ref('')
const raidComment = ref('')
const raidDelModal = ref(false)
const raidDelTarget = ref<any>(null)
const raidDelDryResult = ref('')

const pathSegments = computed(() => currentPath.value.split('/').filter(Boolean))

const fileCols = [
  { title: '名称', key: 'name' },
  { title: '类型', key: 'type', width: 90 },
  { title: '大小', key: 'size', width: 130 },
  { title: '修改时间', key: 'mtime', width: 175 },
  { title: '操作', key: 'actions', width: 140 },
]

const raidCols = [
  { title: '设备名', dataIndex: 'name', width: 120 },
  { title: 'RAID 级别', dataIndex: 'level', width: 110 },
  { title: '状态', dataIndex: 'status', width: 110 },
  { title: '容量', key: 'size', width: 130 },
  { title: '成员盘', dataIndex: 'disks' },
  { title: '备注', dataIndex: 'comment' },
  { title: '操作', key: 'actions', width: 140 },
]

function baseUrl() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}`
}

function isDir(rec: any) {
  return Number(rec.st_type) === 0 || rec.st_type === 'dir'
}

function formatBytes(bytes: number) {
  const b = Number(bytes || 0)
  if (b <= 0) return '0 B'
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(2)} GB`
  if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(2)} MB`
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${b} B`
}

function formatTime(ts: any) {
  const n = Number(ts || 0)
  if (!n) return '—'
  return new Date(n > 1e12 ? n : n * 1000).toLocaleString('zh-CN', { hour12: false })
}

async function loadFiles(path = currentPath.value) {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    const res = await api.get(`${baseUrl()}/files?path=${encodeURIComponent(path)}`, undefined, true)
    currentPath.value = path
    files.value = Array.isArray(res?.data) ? res.data : []
  } catch (e: any) {
    message.error(e?.message || '读取目录失败')
  } finally {
    loading.value = false
  }
}

async function loadRaids() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    const res = await api.get(`${baseUrl()}/raid`, undefined, true)
    raids.value = Array.isArray(res?.data) ? res.data : []
  } catch (e: any) {
    message.error(e?.message || '读取 RAID 阵列失败')
  } finally {
    loading.value = false
  }
}

function refreshCurrent() {
  if (activeTab.value === 'files') loadFiles()
  else loadRaids()
}

function onTabChange() {
  refreshCurrent()
}

function goPath(p: string) {
  loadFiles(p)
}

function enterDir(name: string) {
  const next = currentPath.value === '/' ? `/${name}` : `${currentPath.value.replace(/\/$/, '')}/${name}`
  loadFiles(next)
}

function openMkdir() {
  newDirName.value = ''
  mkdirModal.value = true
}

async function submitMkdir() {
  if (!newDirName.value.trim()) return
  submitting.value = true
  try {
    await api.post(`${baseUrl()}/files/mkdir${dryRun.value ? '?dry_run=1' : ''}`, { path: currentPath.value, name: newDirName.value.trim() }, { silent: true })
    message.success(dryRun.value ? '演练完成' : '目录创建成功')
    mkdirModal.value = false
    if (!dryRun.value) await loadFiles()
  } catch (e: any) {
    message.error(e?.message || '新建目录失败')
  } finally {
    submitting.value = false
  }
}

function openRename(name: string) {
  renameOld.value = name
  renameNew.value = name
  renameModal.value = true
}

async function submitRename() {
  if (!renameNew.value.trim()) return
  submitting.value = true
  try {
    await api.post(
      `${baseUrl()}/files/rename${dryRun.value ? '?dry_run=1' : ''}`,
      { path: currentPath.value, old_name: renameOld.value, new_name: renameNew.value.trim() },
      { silent: true }
    )
    message.success(dryRun.value ? '演练完成' : '重命名成功')
    renameModal.value = false
    if (!dryRun.value) await loadFiles()
  } catch (e: any) {
    message.error(e?.message || '重命名失败')
  } finally {
    submitting.value = false
  }
}

async function removeFile(name: string) {
  try {
    await api.post(`${baseUrl()}/files/remove${dryRun.value ? '?dry_run=1' : ''}`, { path: currentPath.value, name }, { silent: true })
    message.success(dryRun.value ? '演练完成' : '删除成功')
    if (!dryRun.value) await loadFiles()
  } catch (e: any) {
    message.error(e?.message || '删除失败')
  }
}

function openRaidEdit(rec: any) {
  raidEditId.value = String(rec.id)
  raidComment.value = rec.comment || ''
  raidModal.value = true
}

async function submitRaidEdit() {
  submitting.value = true
  try {
    await api.put(`${baseUrl()}/raid/${encodeURIComponent(raidEditId.value)}${dryRun.value ? '?dry_run=1' : ''}`, { comment: raidComment.value }, { silent: true })
    message.success(dryRun.value ? '演练完成' : '备注已更新')
    raidModal.value = false
    if (!dryRun.value) await loadRaids()
  } catch (e: any) {
    message.error(e?.message || '更新 RAID 备注失败')
  } finally {
    submitting.value = false
  }
}

function openRaidDeleteDrawer(rec: any) {
  raidDelTarget.value = rec
  raidDelDryResult.value = ''
  raidDelModal.value = true
}

async function confirmDeleteRaid() {
  if (!raidDelTarget.value) return
  submitting.value = true
  try {
    const res = await api.del(
      `${baseUrl()}/raid/${encodeURIComponent(String(raidDelTarget.value.id))}`,
      { silent: true }
    )
    if (store.dryRun) {
      raidDelDryResult.value = JSON.stringify(res, null, 2)
      message.info('删除 RAID 演练预览完成')
    } else {
      message.success('RAID 已删除')
      raidDelModal.value = false
      await loadRaids()
    }
  } catch (e: any) {
    message.error(e?.message || '删除 RAID 失败')
  } finally {
    submitting.value = false
  }
}

watch(() => store.activeRouterId, () => refreshCurrent())
onMounted(() => refreshCurrent())
</script>
