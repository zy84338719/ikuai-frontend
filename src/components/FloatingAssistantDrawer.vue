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
      :width="440"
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
          <div v-if="messages.length === 0" style="text-align: center; color: var(--app-muted); padding: 40px 12px">
            描述你的网络问题，例如：<br />「分析当前路由器的 CPU/内存负载和流量 Top 终端」
          </div>
          <div
            v-for="(m, i) in messages"
            :key="i"
            style="margin-bottom: 12px; display: flex"
            :style="{ justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }"
          >
            <div
              class="chat-md"
              style="max-width: 88%; padding: 10px 12px; border-radius: 10px; font-size: 13px; line-height: 1.6"
              :style="
                m.role === 'user'
                  ? { background: '#1677ff', color: '#fff' }
                  : { background: 'var(--app-surface-2)', border: '1px solid var(--app-border)' }
              "
              v-html="m.role === 'user' ? escapeHtml(m.content) : renderMd(m.content)"
            />
          </div>
        </div>

        <div style="padding-top: 12px; border-top: 1px solid var(--app-border)">
          <a-textarea
            v-model:value="input"
            :rows="2"
            placeholder="输入问题，Enter 发送..."
            :disabled="!store.llmConfigured || loading"
            @pressEnter.prevent="send"
          />
          <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center">
            <span style="font-size: 12px; color: var(--app-muted)">路由器：{{ store.activeRouterId || '未选择' }}</span>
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

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const open = ref(false)
const input = ref('')
const loading = ref(false)
const sessionId = ref('')
const listEl = ref<HTMLDivElement | null>(null)
const messages = ref<Array<{ role: 'user' | 'assistant'; content: string }>>([])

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
  const assistantIdx = messages.value.push({ role: 'assistant', content: '' }) - 1
  loading.value = true
  scrollBottom()

  try {
    await sseChatStream(
      { session_id: sessionId.value, router_id: store.activeRouterId, message: text },
      (ev, data) => {
        if (ev === 'meta' && data?.session_id) {
          sessionId.value = data.session_id
        } else if (ev === 'delta' && data?.delta) {
          messages.value[assistantIdx].content += data.delta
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
