<template>
  <div style="display: flex; flex-direction: column; height: calc(100vh - 20px)">
    <div class="page-header" style="margin-bottom: 12px">
      <div>
        <h1 class="page-title">AI 助手</h1>
        <p class="page-desc">
          当前路由器：{{ store.activeRouterId || '未选择' }} · 支持多轮只读工具查询与写操作二次确认卡片
        </p>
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
        <p style="color: var(--ui-text-muted)">填写兼容 OpenAI 协议的地址、模型与密钥即可开始。</p>
        <a-button type="primary" @click="router.push('/settings?tab=llm')">前往设置</a-button>
      </div>

      <template v-else>
        <div ref="scrollEl" style="flex: 1; overflow-y: auto; padding: 8px 4px">
          <div v-if="messages.length === 0" style="text-align: center; color: var(--ui-text-muted); margin-top: 56px">
            <div style="font-size: 15px; margin-bottom: 16px">试试这些运维排障问题：</div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: 620px; margin: 0 auto">
              <a-button v-for="q in quickPrompts" :key="q" size="small" @click="sendPrompt(q)">
                {{ q }}
              </a-button>
            </div>
          </div>

          <div
            v-for="(m, idx) in messages"
            :key="idx"
            style="margin-bottom: 14px; display: flex"
            :style="{ justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start' }"
          >
            <div
              style="max-width: 80%; padding: 12px 14px; border-radius: 12px; line-height: 1.65; font-size: 14px"
              :style="
                m.role === 'user'
                  ? { background: 'var(--ui-primary)', color: '#fff' }
                  : { background: 'var(--ui-bg-card)', border: '1px solid var(--ui-border-card)' }
              "
            >
              <!-- Tool execution chips -->
              <div v-if="m.tools && m.tools.length > 0" style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px">
                <a-tag
                  v-for="t in m.tools"
                  :key="t.id || t.name"
                  :color="t.status === 'running' ? 'processing' : t.ok === false ? 'red' : 'blue'"
                  style="margin: 0; font-size: 12px"
                >
                  🔧 {{ toolLabel(t.name) }}
                  <span v-if="t.summary"> · {{ t.summary }}</span>
                </a-tag>
              </div>

              <!-- Markdown content -->
              <div
                v-if="m.content || (!m.actions?.length && !m.tools?.length)"
                class="chat-md"
                v-html="m.role === 'user' ? esc(m.content) : md(m.content || (loading && idx === messages.length - 1 ? '正在思考...' : ''))"
              />

              <!-- Interactive Write-Action Confirmation Cards -->
              <PendingActionCard
                v-for="act in m.actions || []"
                :key="act.id"
                :action="act"
              />
            </div>
          </div>
        </div>

        <div style="border-top: 1px solid var(--ui-border-card); padding-top: 12px">
          <a-textarea
            v-model:value="input"
            :rows="3"
            placeholder="描述你的网络问题或运维指令，Enter 发送..."
            :disabled="loading"
            @pressEnter.prevent="send"
          />
          <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center">
            <span style="font-size: 12px; color: var(--ui-text-muted)">Enter 发送 · Shift + Enter 换行 · 写操作将弹出确认卡片</span>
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
const router = useRouter()
const input = ref('')
const loading = ref(false)
const sessionId = ref('')
const scrollEl = ref<HTMLDivElement | null>(null)
const messages = ref<ChatMsg[]>([])

const quickPrompts = [
  '分析当前路由器的负载和接口流量是否异常',
  '列出当前在线终端的 Top 10 和连接数',
  '检查路由器健康体检分和异常项',
  '查看当前所有 DNAT 端口映射规则',
]

const toolNameMap: Record<string, string> = {
  get_overview: '读取实时总览',
  list_online_clients: '查询在线终端',
  list_port_mappings: '查询端口映射',
  list_docker_containers: '查询 Docker 容器',
  list_wol_devices: '查询 WOL 设备',
  get_health_score: '读取体检报告',
  block_client: '提议封禁终端',
  unblock_client: '提议解封终端',
  kick_client: '提议踢下线',
  wake_wol: '提议远程唤醒',
  create_port_mapping: '提议端口映射',
  reconnect_wan: '提议重拨 WAN',
}

function toolLabel(name: string) {
  return toolNameMap[name] || name
}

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

function sendPrompt(q: string) {
  input.value = q
  send()
}

async function send() {
  const txt = input.value.trim()
  if (!txt || loading.value) return
  input.value = ''
  messages.value.push({ role: 'user', content: txt })
  const idx = messages.value.push({ role: 'assistant', content: '', tools: [], actions: [] }) - 1
  loading.value = true
  scrollBottom()
  try {
    await sseChatStream(
      { session_id: sessionId.value, router_id: store.activeRouterId, message: txt },
      (ev, data) => {
        const target = messages.value[idx]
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
    message.error(e?.message || '对话请求失败')
  } finally {
    loading.value = false
  }
}
</script>
