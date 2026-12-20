<template>
  <div>
    <a-button
      v-if="route.name !== 'assistant'"
      type="primary"
      shape="circle"
      size="large"
      class="floating-ai-btn"
      @click="open = true"
    >
      <template #icon><RobotOutlined /></template>
    </a-button>

    <a-drawer
      v-model:open="open"
      title="AI 运维助手"
      placement="right"
      :width="460"
    >
      <template #extra>
        <a-button size="small" @click="goFullPage">全屏模式</a-button>
      </template>

      <a-alert
        v-if="!store.llmConfigured"
        type="info"
        show-icon
        message="尚未配置 AI 模型"
        description="请先在设置中填写兼容 OpenAI 协议的地址、模型与 API Key。"
        style="margin-bottom: 12px"
      >
        <template #action>
          <a-button size="small" type="primary" @click="goLLMSettings">去配置</a-button>
        </template>
      </a-alert>

      <div style="display: flex; flex-direction: column; height: calc(100vh - 150px)">
        <div ref="listEl" style="flex: 1; overflow-y: auto; padding-right: 4px">
          <div v-if="messages.length === 0" style="text-align: center; color: var(--ui-text-muted); padding: 40px 12px">
            描述你的网络问题，例如：<br />「分析当前路由器的 CPU/内存负载和流量 Top 终端」
          </div>
          <div
            v-for="(m, i) in messages"
            :key="i"
            style="margin-bottom: 12px; display: flex"
            :style="{ justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }"
          >
            <div
              style="max-width: 92%; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.6"
              :style="
                m.role === 'user'
                  ? { background: 'var(--ui-primary)', color: '#fff' }
                  : { background: 'var(--ui-bg-card)', border: '1px solid var(--ui-border-card)' }
              "
            >
              <div v-if="m.tools && m.tools.length > 0" style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px">
                <a-tag
                  v-for="t in m.tools"
                  :key="t.id || t.name"
                  :color="t.status === 'running' ? 'processing' : t.ok === false ? 'red' : 'blue'"
                  style="margin: 0; font-size: 11px"
                >
                  🔧 {{ t.name }}
                </a-tag>
              </div>

              <div
                v-if="m.content || (!m.actions?.length && !m.tools?.length)"
                class="chat-md"
                v-html="m.role === 'user' ? escapeHtml(m.content) : renderMd(m.content)"
              />

              <PendingActionCard
                v-for="act in m.actions || []"
                :key="act.id"
                :action="act"
              />
            </div>
          </div>
        </div>

        <div style="padding-top: 12px; border-top: 1px solid var(--ui-border-card)">
          <a-textarea
            v-model:value="input"
            :rows="2"
            placeholder="输入问题，Enter 发送..."
            :disabled="!store.llmConfigured || loading"
            @pressEnter.prevent="send"
          />
          <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center">
            <span style="font-size: 12px; color: var(--ui-text-muted)">路由器：{{ store.activeRouterId || '未选择' }}</span>
            <a-button type="primary" size="small" :loading="loading" :disabled="!store.llmConfigured" @click="send">
              发送
            </a-button>
          </div>
        </div>
      </div>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { marked } from 'marked'
import { RobotOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { useAppStore } from '@/stores/app'
import { sseChatStream } from '@/api/client'
import PendingActionCard, { type PendingActionItem } from '@/components/PendingActionCard.vue'

interface ToolTrace {
  id: string
  name: string
  status: string
  ok?: boolean
  summary?: string
}

interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
  tools?: ToolTrace[]
  actions?: PendingActionItem[]
}

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const open = ref(false)
const input = ref('')
const loading = ref(false)
const sessionId = ref('')
const listEl = ref<HTMLDivElement | null>(null)
const messages = ref<ChatMsg[]>([])

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c))
}

function renderMd(s: string) {
  return marked.parse(s || '', { async: false }) as string
}

function scrollBottom() {
  nextTick(() => {
    if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight
  })
}

async function send() {
  const text = input.value.trim()
  if (!text || loading.value) return
  input.value = ''
  messages.value.push({ role: 'user', content: text })
  const assistantIdx = messages.value.push({ role: 'assistant', content: '', tools: [], actions: [] }) - 1
  loading.value = true
  scrollBottom()

  try {
    await sseChatStream(
      { session_id: sessionId.value, router_id: store.activeRouterId, message: text },
      (ev, data) => {
        const target = messages.value[assistantIdx]
        if (ev === 'meta' && data?.session_id) {
          sessionId.value = data.session_id
        } else if (ev === 'delta' && data?.delta) {
          target.content += data.delta
          scrollBottom()
        } else if (ev === 'tool_call' && data?.name) {
          target.tools = target.tools || []
          target.tools.push({ id: data.id || data.name, name: data.name, status: 'running' })
          scrollBottom()
        } else if (ev === 'tool_result' && data?.name) {
          target.tools = target.tools || []
          const existing = target.tools.find((t) => (data.id && t.id === data.id) || t.name === data.name)
          if (existing) {
            existing.status = 'done'
            existing.ok = Boolean(data.ok)
            existing.summary = data.summary || ''
          } else {
            target.tools.push({ id: data.id || data.name, name: data.name, status: 'done', ok: Boolean(data.ok), summary: data.summary || '' })
          }
          scrollBottom()
        } else if (ev === 'action' && data?.id) {
          target.actions = target.actions || []
          target.actions.push(data as PendingActionItem)
          scrollBottom()
        } else if (ev === 'error' && data?.error) {
          message.error(data.error)
        }
      }
    )
  } catch (e: any) {
    message.error(e?.message || 'AI 对话失败')
  } finally {
    loading.value = false
  }
}

function goFullPage() {
  open.value = false
  router.push('/assistant')
}

function goLLMSettings() {
  open.value = false
  router.push('/settings?tab=llm')
}
</script>
