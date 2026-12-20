<template>
  <div style="display: flex; flex-direction: column; flex: 1; min-height: calc(100vh - 32px)">
    <div class="page-header">
      <div>
        <h1 class="page-title">AI 助手</h1>
        <p class="page-desc">
          当前路由器：{{ store.activeRouter?.comment || store.activeRouter?.name || store.activeRouterId || '未选择' }}
        </p>
      </div>
      <a-space>
        <a-button size="small" @click="router.push('/settings?tab=llm')">
          <SettingOutlined /> 模型设置
        </a-button>
        <a-button type="primary" size="small" @click="newChat">+ 新对话</a-button>
      </a-space>
    </div>

    <!-- Edge-to-edge full-height canvas matching orig-assistant.png -->
    <div
      v-if="!store.llmConfigured"
      style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 32px 16px"
    >
      <div
        style="width: 64px; height: 64px; border-radius: 18px; background: rgba(0, 102, 255, 0.1); color: var(--ui-primary); display: flex; align-items: center; justify-content: center; font-size: 28px; margin-bottom: 16px"
      >
        <RobotOutlined />
      </div>
      <h2 style="margin: 0 0 6px; font-size: 17px; font-weight: 600; color: var(--ui-text-highlighted)">
        还没有配置 AI 模型
      </h2>
      <p style="margin: 0 0 18px; font-size: 13px; color: var(--ui-text-muted)">
        填写兼容 OpenAI 协议的地址、模型与密钥即可开始。
      </p>
      <a-button type="primary" @click="router.push('/settings?tab=llm')">
        <SettingOutlined /> 前往设置
      </a-button>
    </div>

    <template v-else>
      <div ref="scrollEl" style="flex: 1; overflow-y: auto; padding: 4px 0 12px">
        <div v-if="messages.length === 0" style="text-align: center; color: var(--ui-text-muted); margin-top: 64px">
          <div style="font-size: 14px; margin-bottom: 14px">试试这些运维排障问题：</div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: 640px; margin: 0 auto">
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
            style="max-width: 80%; padding: 12px 14px; border-radius: 14px; line-height: 1.65; font-size: 14px"
            :style="
              m.role === 'user'
                ? { background: 'var(--ui-primary)', color: '#fff' }
                : { background: 'var(--ui-bg-card)', border: '1px solid var(--ui-border-card)' }
            "
          >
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

            <div
              v-if="m.content || (!m.actions?.length && !m.tools?.length)"
              class="chat-md"
              v-html="m.role === 'user' ? esc(m.content) : md(m.content || (loading && idx === messages.length - 1 ? '正在思考...' : ''))"
            />

            <PendingActionCard v-for="act in m.actions || []" :key="act.id" :action="act" />
          </div>
        </div>
      </div>

      <div style="border-top: 1px solid var(--ui-border-card); padding-top: 12px; margin-top: auto">
        <a-textarea
          v-model:value="input"
          :rows="2"
          placeholder="描述你的网络问题，例如：为什么 192.168.1.20 上不了网？"
          :disabled="loading"
          @pressEnter.prevent="send"
        />
        <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center">
          <span style="font-size: 12px; color: var(--ui-text-muted)">Enter 发送 · Shift + Enter 换行 · 写操作将弹出确认卡片</span>
          <a-button type="primary" shape="circle" :loading="loading" @click="send">
            <template #icon><ArrowUpOutlined /></template>
          </a-button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { marked } from 'marked'
import { message } from 'ant-design-vue'
import { ArrowUpOutlined, RobotOutlined, SettingOutlined } from '@ant-design/icons-vue'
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

onMounted(() => {
  document.title = 'AI 助手 · iKuai 路由器管理'
})
</script>
