<template>
  <div style="display: flex; flex-direction: column; height: calc(100vh - 96px)">
    <div class="page-header" style="margin-bottom: 12px">
      <div>
        <h1 class="page-title">AI 助手</h1>
        <p class="page-desc">当前路由器：{{ store.activeRouterId || '未选择' }} · 自动注入实时状态 JSON 进行网络排障</p>
      </div>
      <a-space>
        <a-button @click="router.push('/settings?tab=llm')">模型设置</a-button>
        <a-button @click="newChat">新对话</a-button>
      </a-space>
    </div>

    <div
      class="panel-card"
      style="flex: 1; display: flex; flex-direction: column; margin: 0; overflow: hidden"
    >
      <div
        v-if="!store.llmConfigured"
        style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center"
      >
        <h3>还没有配置 AI 模型</h3>
        <p style="color: var(--app-muted)">填写兼容 OpenAI 协议的地址、模型与密钥即可开始。</p>
        <a-button type="primary" @click="router.push('/settings?tab=llm')">前往设置</a-button>
      </div>

      <template v-else>
        <div ref="scrollEl" style="flex: 1; overflow-y: auto; padding: 8px 4px">
          <div v-if="messages.length === 0" style="text-align: center; color: var(--app-muted); margin-top: 80px">
            试试问：「帮我分析当前路由器的负载和流量 Top 终端是否有异常」
          </div>
          <div
            v-for="(m, idx) in messages"
            :key="idx"
            style="margin-bottom: 14px; display: flex"
            :style="{ justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }"
          >
            <div
              class="chat-md"
              style="max-width: 78%; padding: 12px 14px; border-radius: 10px; line-height: 1.65; font-size: 14px"
              :style="
                m.role === 'user'
                  ? { background: '#1677ff', color: '#fff' }
                  : { background: 'var(--app-surface-2)', border: '1px solid var(--app-border)' }
              "
              v-html="m.role === 'user' ? esc(m.content) : md(m.content)"
            />
          </div>
        </div>

        <div style="border-top: 1px solid var(--app-border); padding-top: 12px">
          <a-textarea
            v-model:value="input"
            :rows="3"
            placeholder="描述你的网络问题，Enter 发送..."
            :disabled="loading"
            @pressEnter.prevent="send"
          />
          <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center">
            <span style="font-size: 12px; color: var(--app-muted)">Enter 发送 · Shift + Enter 换行</span>
            <a-button type="primary" :loading="loading" @click="send">发送</a-button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import { marked } from 'marked'
import { message } from 'ant-design-vue'
import { useAppStore } from '@/stores/app'
import { sseChatStream } from '@/api/client'

const store = useAppStore()
const router = useRouter()
const input = ref('')
const loading = ref(false)
const sessionId = ref('')
const scrollEl = ref<HTMLDivElement | null>(null)
const messages = ref<Array<{ role: 'user' | 'assistant'; content: string }>>([])

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c))
}
function md(s: string) {
  return marked.parse(s || '', { async: false }) as string
}
function scrollBottom() {
  nextTick(() => {
    if (scrollEl.value) scrollEl.value.scrollTop = scrollEl.value.scrollHeight
  })
}

function newChat() {
  sessionId.value = ''
  messages.value = []
}

async function send() {
  const txt = input.value.trim()
  if (!txt || loading.value) return
  input.value = ''
  messages.value.push({ role: 'user', content: txt })
  const idx = messages.value.push({ role: 'assistant', content: '' }) - 1
  loading.value = true
  scrollBottom()
  try {
    await sseChatStream(
      { session_id: sessionId.value, router_id: store.activeRouterId, message: txt },
      (ev, data) => {
        if (ev === 'meta' && data?.session_id) sessionId.value = data.session_id
        else if (ev === 'delta' && data?.delta) {
          messages.value[idx].content += data.delta
          scrollBottom()
        } else if (ev === 'error' && data?.error) {
          message.error(data.error)
        }
      }
    )
  } catch (e: any) {
    message.error(e?.message || '对话请求失败')
  } finally {
    loading.value = false
  }
}
</script>
