<template>
  <div class="action-card" :class="`status-${local.status}`">
    <div class="action-card-head">
      <div class="action-card-title">
        <span>{{ local.title }}</span>
      </div>
      <a-space :size="4">
        <a-tag v-if="local.retry_safety === 'safe'" color="cyan" style="margin: 0; font-size: 11px">幂等可重放</a-tag>
        <a-tag v-else-if="local.retry_safety === 'unsafe'" color="orange" style="margin: 0; font-size: 11px">单次提交闸</a-tag>
        <a-tag :color="statusMeta.color" style="margin: 0">{{ statusMeta.label }}</a-tag>
      </a-space>
    </div>

    <div class="action-card-summary">{{ local.summary }}</div>

    <div v-if="paramEntries.length > 0" class="action-card-params">
      <div v-for="[k, v] in paramEntries" :key="k" class="action-param-chip">
        <span class="action-param-k">{{ k }}</span>
        <span class="action-param-v">{{ v }}</span>
      </div>
    </div>

    <div v-if="local.idempotency_key" class="action-card-meta">
      幂等键：<code>{{ local.idempotency_key }}</code>
      <span v-if="local.failure_class"> · 失败分类：<code>{{ local.failure_class }}</code></span>
    </div>

    <div v-if="local.result" class="action-card-result">✓ {{ local.result }}</div>
    <div v-if="local.error" class="action-card-err">✕ {{ local.error }}</div>

    <div v-if="local.status === 'pending'" class="action-card-actions">
      <a-button
        type="primary"
        size="small"
        :danger="isDestructive"
        :loading="busy"
        @click="decide(true)"
      >
        确认执行
      </a-button>
      <a-button size="small" :disabled="busy" @click="decide(false)">取消</a-button>
      <span class="action-card-hint">SQLite 持久化 · 并发幂等单赢家</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'

export interface PendingActionItem {
  id: string
  session_id?: string
  router_id: string
  resource?: string
  tool_name: string
  title: string
  summary: string
  params: Record<string, any>
  payload_digest?: string
  idempotency_key?: string
  retry_safety?: string
  status: string
  result?: string
  error?: string
  failure_class?: string
  retryable?: boolean
  created_at: string
  expires_at: string
}

const props = defineProps<{ action: PendingActionItem }>()
const emit = defineEmits<{ (e: 'decided', updated: PendingActionItem): void }>()
const local = ref<PendingActionItem>({ ...props.action })
const busy = ref(false)

watch(
  () => props.action,
  (next) => {
    local.value = { ...next }
  },
  { deep: true }
)

const isDestructive = computed(() =>
  ['block_client', 'kick_client', 'reconnect_wan'].includes(local.value.tool_name)
)

const statusMeta = computed(() => {
  switch (local.value.status) {
    case 'executed':
      return { label: '已执行', color: 'green' }
    case 'rejected':
      return { label: '已取消', color: 'default' }
    case 'failed':
      return { label: '执行失败', color: 'red' }
    case 'uncertain':
      return { label: '结果未知待核对', color: 'volcano' }
    case 'expired':
      return { label: '已过期', color: 'orange' }
    case 'executing':
      return { label: '执行中', color: 'processing' }
    default:
      return { label: '待确认', color: 'blue' }
  }
})

const paramEntries = computed(() => {
  const out: Array<[string, string]> = []
  for (const [k, v] of Object.entries(local.value.params || {})) {
    if (v === undefined || v === null || v === '' || v === '<nil>') continue
    out.push([k, String(v)])
  }
  return out
})

async function decide(approve: boolean) {
  if (busy.value || local.value.status !== 'pending') return
  busy.value = true
  try {
    const updated = await api.post<PendingActionItem>(
      `/api/v1/agent/actions/${encodeURIComponent(local.value.id)}/confirm`,
      { approve },
      { silent: true }
    )
    local.value = { ...local.value, ...updated }
    emit('decided', local.value)
    message.success(approve ? updated.result || '操作已执行' : '已取消该操作')
  } catch (e: any) {
    local.value = {
      ...local.value,
      status: 'failed',
      error: e?.message || '执行失败',
    }
    emit('decided', local.value)
    message.error(e?.message || '执行失败')
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.action-card {
  margin-top: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--ui-bg-elevated, #fff);
  border: 1px solid var(--ui-border-card, #e5e5e5);
}
.action-card.status-pending {
  border-color: var(--ui-primary, #0066ff);
}
.action-card.status-executed {
  border-color: var(--ui-success, #16a34a);
}
.action-card.status-failed,
.action-card.status-uncertain {
  border-color: var(--ui-error, #dc2626);
}
.action-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.action-card-title {
  font-weight: 600;
  font-size: 14px;
  color: var(--ui-text-highlighted, #111827);
}
.action-card-summary {
  font-size: 12px;
  color: var(--ui-text-muted, #6b7280);
  margin-bottom: 8px;
}
.action-card-params {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.action-param-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  background: var(--ui-bg-card, #f6f6f6);
  border: 1px solid var(--ui-border-card, #e5e5e5);
}
.action-param-k {
  color: var(--ui-text-muted, #6b7280);
}
.action-param-v {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--ui-text-highlighted, #111827);
}
.action-card-meta {
  font-size: 11px;
  color: var(--ui-text-muted, #6b7280);
  margin-bottom: 6px;
}
.action-card-meta code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}
.action-card-result {
  font-size: 12px;
  color: var(--ui-success, #16a34a);
  margin-bottom: 6px;
}
.action-card-err {
  font-size: 12px;
  color: var(--ui-error, #dc2626);
  margin-bottom: 6px;
}
.action-card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.action-card-hint {
  font-size: 11px;
  color: var(--ui-text-muted, #6b7280);
  margin-left: auto;
}
</style>
