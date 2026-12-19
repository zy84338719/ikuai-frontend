<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">NAS 联动</h1>
        <p class="page-desc">将配置快照、诊断包与在线终端 CSV 一键保存到共享目录</p>
      </div>
      <a-button :loading="loading" @click="loadStatus">刷新</a-button>
    </div>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">导出存储目录</div>
        <div class="stat-value" style="font-size: 16px">{{ status.share?.dir || '—' }}</div>
        <div class="stat-hint">状态：{{ status.share?.writable ? '可写' : '只读' }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">当前主机</div>
        <div class="stat-value" style="font-size: 20px">{{ status.nas?.hostname || 'ikuai-server' }}</div>
        <div class="stat-hint">快照 {{ (status.snapshots || []).length }} 份 · 报告 {{ (status.reports || []).length }} 份</div>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-title"><span>一键保存（只读快照，不会修改路由器配置）</span></div>
      <a-space wrap style="margin-bottom: 16px">
        <a-button type="primary" :loading="busy === 'snap'" @click="runAction('snapshot', 'snap')">生成配置快照</a-button>
        <a-button :loading="busy === 'diag'" @click="runAction('diagnostic', 'diag')">生成诊断包</a-button>
        <a-button :loading="busy === 'csv'" @click="runAction('export/clients', 'csv')">导出终端 CSV</a-button>
      </a-space>

      <a-space>
        <a-switch v-model:checked="autoSnap" checked-children="开" un-checked-children="关" />
        <span>定时自动快照</span>
        <a-button size="small" @click="saveNasPrefs">保存设置</a-button>
      </a-space>
    </div>

    <div style="display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr))">
      <div class="panel-card">
        <div class="panel-title"><span>配置快照</span><span>{{ (status.snapshots || []).length }} 份</span></div>
        <a-empty v-if="!(status.snapshots || []).length" description="暂无快照" />
        <div v-for="s in status.snapshots" :key="s.name" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--app-border); font-size: 13px">
          <div>
            <strong>{{ s.name }}</strong>
            <div style="font-size: 12px; color: var(--app-muted)">{{ formatBytes(s.size_bytes) }}</div>
          </div>
          <a-space>
            <a-button size="small" @click="previewFile('snapshots', s.name)">预览</a-button>
            <a-button size="small" type="link" :href="fileUrl('snapshots', s.name)" target="_blank">下载</a-button>
          </a-space>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-title"><span>诊断与导出</span><span>{{ (status.reports || []).length }} 个文件</span></div>
        <a-empty v-if="!(status.reports || []).length" description="暂无导出文件" />
        <div v-for="r in status.reports" :key="r.name" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--app-border); font-size: 13px">
          <div>
            <strong>{{ r.name }}</strong>
            <div style="font-size: 12px; color: var(--app-muted)">{{ formatBytes(r.size_bytes) }}</div>
          </div>
          <a-space>
            <a-button size="small" @click="previewFile('reports', r.name)">预览</a-button>
            <a-button size="small" type="link" :href="fileUrl('reports', r.name)" target="_blank">下载</a-button>
          </a-space>
        </div>
      </div>
    </div>

    <a-modal v-model:open="previewOpen" :title="previewName" :footer="null" width="760px">
      <pre style="max-height: 60vh; overflow: auto; background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; font-size: 12px">{{ previewContent }}</pre>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import { api, formatBytes } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const loading = ref(false)
const busy = ref('')
const status = ref<any>({})
const autoSnap = ref(true)
const previewOpen = ref(false)
const previewName = ref('')
const previewContent = ref('')

function fileUrl(kind: 'snapshots' | 'reports', name: string) {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId || 'default')}/nas/files/${kind}/${encodeURIComponent(name)}`
}

async function previewFile(kind: 'snapshots' | 'reports', name: string) {
  const res = await fetch(fileUrl(kind, name), { credentials: 'same-origin' })
  const txt = await res.text()
  try {
    previewContent.value = JSON.stringify(JSON.parse(txt), null, 2)
  } catch {
    previewContent.value = txt
  }
  previewName.value = name
  previewOpen.value = true
}

async function loadStatus() {
  loading.value = true
  try {
    status.value = (await api.get(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId || 'default')}/nas/status`, undefined, true)) || {}
    autoSnap.value = Boolean(status.value?.settings?.auto_snapshot)
  } finally {
    loading.value = false
  }
}

async function runAction(action: string, key: string) {
  if (!store.activeRouterId) {
    message.warning('请先选择路由器')
    return
  }
  busy.value = key
  try {
    const res = await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/nas/${action}`)
    message.success(`已生成：${res.name}`)
    await loadStatus()
  } finally {
    busy.value = ''
  }
}

async function saveNasPrefs() {
  await api.put(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId || 'default')}/nas/settings`, {
    auto_snapshot: autoSnap.value,
  })
  message.success('NAS 联动设置已保存')
}

onMounted(loadStatus)
</script>
