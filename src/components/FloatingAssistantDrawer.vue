<template>
  <div>
    <button
      v-if="route.name !== 'assistant'"
      type="button"
      class="floating-ai-btn"
      @click="open = true"
    >
      <RobotOutlined style="font-size: 17px" />
      <span>AI 助手</span>
    </button>

    <a-drawer
      v-model:open="open"
      title="AI 运维 Copilot"
      placement="right"
      :width="460"
    >
      <template #extra>
        <a-button size="small" @click="goFullPage">SOP 编排与全屏</a-button>
      </template>

      <div
        style="
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 7px 10px;
          border-radius: 8px;
          background: var(--ui-primary-soft);
          color: var(--ui-primary);
          font-size: 12px;
          margin-bottom: 10px;
        "
      >
        <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
          <strong>上下文：</strong>{{ store.activeRouterId || '未选路由器' }} · {{ String(route.meta?.title || route.name || '概览') }}
        </span>
      </div>

      <a-alert
        v-if="!store.llmConfigured"
        type="info"
        show-icon
        message="尚未配置 AI 模型"
        description="请先在设置中填写兼容 OpenAI 协议的地址、模型与可选降级链。"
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
                  🔧 {{ toolLabel(t.name) }}
                  <span v-if="t.neutralized_injections"> · 🛡{{ t.neutralized_injections }}</span>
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
            <a-space>
              <a-button v-if="loading" danger size="small" @click="stop">停止</a-button>
              <a-button type="primary" size="small" :loading="loading" :disabled="!store.llmConfigured" @click="send">
                发送
              </a-button>
            </a-space>
          </div>
        </div>
      </div>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { RobotOutlined } from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import { useAppStore } from '@/stores/app'
import { sseChatStream } from '@/api/client'
import { ensureMarkdown, renderMarkdownSync } from '@/utils/markdown'
import type { PendingActionItem } from '@/components/PendingActionCard.vue'

const PendingActionCard = defineAsyncComponent(() => import('@/components/PendingActionCard.vue'))

interface ToolTrace {
  id: string
  name: string
  status: string
  ok?: boolean
  neutralized_injections?: number
  summary?: string
}

interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
  tools?: ToolTrace[]
  actions?: PendingActionItem[]
}

const toolNameMap: Record<string, string> = {
  get_overview: '读取实时总览',
  list_online_clients: '查询在线终端',
  list_port_mappings: '查询端口映射',
  list_docker_containers: '查询 Docker 容器',
  list_virtual_machines: '查询虚拟机列表',
  list_disk_partitions: '查询磁盘分区',
  list_api_tokens: '查询 API Token',
  list_files: '浏览存储文件',
  list_packet_captures: '查询抓包任务',
  list_arp_bindings: '查询 ARP 绑定',
  list_wol_devices: '查询 WOL 设备',
  get_health_score: '读取体检报告',
}

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const open = computed({
  get: () => store.copilotOpen,
  set: (v: boolean) => {
    store.copilotOpen = v
  },
})
const input = ref('')
watch(
  () => store.aiContextHint,
  (hint) => {
    if (hint) {
      input.value = hint
      store.aiContextHint = ''
    }
  }
)
const loading = ref(false)
const sessionId = ref('')
const listEl = ref<HTMLDivElement | null>(null)
const messages = ref<ChatMsg[]>([])
const abortCtrl = ref<AbortController | null>(null)

function toolLabel(name: string) {
  return toolNameMap[name] || name
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c))
}

const mdReady = ref(false)
watch(open, async (isOpen) => {
  if (isOpen) {
    await ensureMarkdown()
    mdReady.value = true
  }
})

function renderMd(s: string) {
  void mdReady.value
  return renderMarkdownSync(s)
}

function scrollBottom() {
  nextTick(() => {
    if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight
  })
}

function stop() {
  if (abortCtrl.value) {
    abortCtrl.value.abort()
    abortCtrl.value = null
    loading.value = false
  }
}

async function send() {
  const text = input.value.trim()
  if (!text || loading.value) return
  input.value = ''
  messages.value.push({ role: 'user', content: text })
  const assistantIdx = messages.value.push({ role: 'assistant', content: '', tools: [], actions: [] }) - 1
  loading.value = true
  abortCtrl.value = new AbortController()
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
            Object.assign(existing, {
              status: 'done',
              ok: Boolean(data.ok),
              neutralized_injections: Number(data.neutralized_injections || 0),
              summary: data.summary || '',
            })
          } else {
            target.tools.push({
              id: data.id || data.name,
              name: data.name,
              status: 'done',
              ok: Boolean(data.ok),
              neutralized_injections: Number(data.neutralized_injections || 0),
              summary: data.summary || '',
            })
          }
          scrollBottom()
        } else if (ev === 'action' && data?.id) {
          target.actions = target.actions || []
          target.actions.push(data as PendingActionItem)
          scrollBottom()
        } else if (ev === 'error' && data?.error) {
          message.error(data.error)
        }
      },
      abortCtrl.value.signal
    )
  } catch (e: any) {
    if (e?.name !== 'AbortError') {
      message.error(e?.message || 'AI 对话失败')
    }
  } finally {
    loading.value = false
    abortCtrl.value = null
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
