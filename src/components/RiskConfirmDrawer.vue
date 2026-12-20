<template>
  <a-drawer
    :open="open"
    :title="title"
    placement="right"
    :width="460"
    @update:open="(v: boolean) => emit('update:open', v)"
  >
    <template #extra>
      <a-button size="small" @click="askAI">✦ 问 AI 评估风险</a-button>
    </template>

    <div style="display: flex; flex-direction: column; gap: 14px">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px">
        <a-tag :color="riskColor" style="margin: 0">{{ riskLabel }}</a-tag>
        <a-tag :color="effectiveDryRun ? 'orange' : 'green'" style="margin: 0">
          {{ effectiveDryRun ? '演练预览模式 (Dry-Run)' : '实机执行模式' }}
        </a-tag>
      </div>

      <div
        style="
          padding: 10px 12px;
          border-radius: 10px;
          background: var(--ui-bg-elevated);
          border: 1px solid var(--ui-border-card);
          font-size: 12.5px;
        "
      >
        <div>目标路由器：<strong>{{ store.activeRouter?.comment || store.activeRouterId || '—' }}</strong></div>
        <div style="margin-top: 4px; color: var(--ui-text-muted)">变更对象：<code>{{ targetLabel || '—' }}</code></div>
      </div>

      <!-- Extra action-specific controls slot (e.g., duration select, partition size inputs) -->
      <slot />

      <!-- Before / After Diff Preview -->
      <div>
        <div style="font-size: 12px; font-weight: 600; color: var(--ui-text-muted); margin-bottom: 6px">
          变更前后预览（Diff）
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px">
          <div
            style="
              padding: 10px;
              border-radius: 9px;
              background: var(--ui-error-soft);
              border: 1px solid color-mix(in srgb, var(--ui-error) 32%, transparent);
              font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
              font-size: 11.5px;
              white-space: pre-wrap;
              word-break: break-word;
            "
          >
            <div style="font-weight: 600; color: var(--ui-error); margin-bottom: 4px">变更前</div>
            {{ beforeText || '—' }}
          </div>
          <div
            style="
              padding: 10px;
              border-radius: 9px;
              background: var(--ui-success-soft);
              border: 1px solid color-mix(in srgb, var(--ui-success) 32%, transparent);
              font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
              font-size: 11.5px;
              white-space: pre-wrap;
              word-break: break-word;
            "
          >
            <div style="font-weight: 600; color: var(--ui-success); margin-bottom: 4px">变更后</div>
            {{ afterText || '—' }}
          </div>
        </div>
      </div>

      <!-- Optional warning -->
      <a-alert v-if="warning" type="error" show-icon :message="warning" />

      <!-- High-risk resource name confirmation lock -->
      <div
        v-if="confirmWord && !effectiveDryRun"
        style="
          padding: 11px 12px;
          border-radius: 10px;
          background: var(--ui-error-soft);
          border: 1px solid color-mix(in srgb, var(--ui-error) 32%, transparent);
          font-size: 12.5px;
        "
      >
        <div style="color: var(--ui-error); margin-bottom: 6px">
          为防误操作，请手动输入 <code>{{ confirmWord }}</code> 解除确认锁：
        </div>
        <a-input v-model:value="typedConfirm" :placeholder="`请输入 ${confirmWord}`" allow-clear />
      </div>

      <!-- Dry-Run live response preview if returned -->
      <div v-if="dryRunResult">
        <div style="font-size: 12px; font-weight: 600; color: var(--ui-warning); margin-bottom: 6px">
          演练预览响应（Dry-Run）
        </div>
        <pre class="ops-code-block" style="max-height: 180px">{{ dryRunResult }}</pre>
      </div>

      <div style="font-size: 11.5px; color: var(--ui-text-muted)">
        所有变更均自动记入持久化操作审计账本，支持事后追溯。
      </div>
    </div>

    <template #footer>
      <div style="display: flex; justify-content: flex-end; gap: 8px">
        <a-button @click="emit('update:open', false)">取消</a-button>
        <a-button
          :type="riskLevel === 'high' && !effectiveDryRun ? 'primary' : 'primary'"
          :danger="riskLevel === 'high' && !effectiveDryRun"
          :loading="loading"
          :disabled="confirmBlocked"
          @click="emit('confirm')"
        >
          {{ effectiveDryRun ? '执行演练预览 (Dry-Run)' : '确认下发到路由器' }}
        </a-button>
      </div>
    </template>
  </a-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAppStore } from '@/stores/app'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    riskLevel?: 'high' | 'medium' | 'normal'
    targetLabel?: string
    beforeText?: string
    afterText?: string
    warning?: string
    confirmWord?: string
    loading?: boolean
    dryRunOverride?: boolean
    dryRunResult?: string
  }>(),
  {
    riskLevel: 'medium',
    targetLabel: '',
    beforeText: '',
    afterText: '',
    warning: '',
    confirmWord: '',
    loading: false,
    dryRunOverride: undefined,
    dryRunResult: '',
  }
)

const emit = defineEmits<{
  (e: 'update:open', val: boolean): void
  (e: 'confirm'): void
}>()

const store = useAppStore()
const typedConfirm = ref('')

watch(
  () => [props.open, props.confirmWord],
  () => {
    typedConfirm.value = ''
  }
)

const effectiveDryRun = computed(() =>
  props.dryRunOverride !== undefined ? props.dryRunOverride : store.dryRun
)

const confirmBlocked = computed(() => {
  if (!props.confirmWord || effectiveDryRun.value) return false
  return typedConfirm.value.trim() !== props.confirmWord.trim()
})

const riskColor = computed(() =>
  props.riskLevel === 'high' ? 'red' : props.riskLevel === 'medium' ? 'orange' : 'blue'
)

const riskLabel = computed(() =>
  props.riskLevel === 'high' ? '高危不可逆操作' : props.riskLevel === 'medium' ? '中等风险变更' : '常规配置变更'
)

function askAI() {
  store.openCopilotWithPrompt(
    `请帮我评估路由器 ${store.activeRouterId || ''} 上「${props.title}」（目标：${props.targetLabel || '—'}）的风险与回滚建议`
  )
}
</script>
