<template>
  <div style="display: flex; flex-direction: column; flex: 1; min-height: calc(100vh - 32px)">
    <div class="page-header">
      <div>
        <h1 class="page-title">AI 助手</h1>
        <p class="page-desc">
          当前路由器：{{ store.activeRouter?.comment || store.activeRouter?.name || store.activeRouterId || '未选择' }}
          · 非绕过调用链 + 持久化副作用提交闸 + 确定性排障 SOP
        </p>
      </div>
      <div class="page-actions">
        <a-button v-if="sessionId" size="small" @click="openTraceDrawer">
          <BranchesOutlined /> 运行轨迹 (Trace)
        </a-button>
        <a-button size="small" @click="openAuditDrawer">
          <AuditOutlined /> 操作与工具审计
          <span v-if="pendingActionCount > 0" style="margin-left: 4px; color: var(--ui-primary); font-weight: 600">({{ pendingActionCount }})</span>
        </a-button>
        <a-button size="small" @click="router.push('/settings?tab=llm')">
          <SettingOutlined /> 模型设置
        </a-button>
        <a-button type="primary" size="small" @click="newChat">+ 新对话</a-button>
      </div>
    </div>

    <!-- Deterministic Go-Orchestrated SOP Playbooks Strip ("编排是代码，LLM 只做单环节") -->
    <div
      v-if="store.llmConfigured"
      class="overview-section-card"
      style="margin-bottom: 12px; padding: 12px 14px"
    >
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 8px">
        <div style="font-size: 13px; font-weight: 600; color: var(--ui-text-highlighted)">
          确定性排障编排 SOP（代码编排步骤 → 围栏采集证据 → AI 根因诊断与确认卡片）
        </div>
        <a-input
          v-model:value="sopTarget"
          size="small"
          placeholder="终端排障目标 IP/MAC（可选）"
          style="width: 220px"
          allow-clear
        />
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px">
        <div
          v-for="wf in workflows"
          :key="wf.id"
          class="overview-pill-row"
          style="flex-direction: column; align-items: stretch; gap: 6px; cursor: pointer"
          @click="runSop(wf.id)"
        >
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px">
            <strong style="font-size: 13px; color: var(--ui-text-highlighted)">{{ wf.title }}</strong>
            <a-button
              size="small"
              type="primary"
              ghost
              :disabled="loading"
              @click.stop="runSop(wf.id)"
            >
              运行 ({{ wf.step_count }} 步)
            </a-button>
          </div>
          <div style="font-size: 12px; color: var(--ui-text-muted); line-height: 1.45">{{ wf.description }}</div>
        </div>
      </div>
    </div>

    <!-- Edge-to-edge full-height canvas -->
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
        填写兼容 OpenAI 协议的地址、主模型与可选降级备用模型链即可开始。
      </p>
      <a-button type="primary" @click="router.push('/settings?tab=llm')">
        <SettingOutlined /> 前往设置
      </a-button>
    </div>

    <template v-else>
      <div ref="scrollEl" style="flex: 1; overflow-y: auto; padding: 4px 0 12px">
        <div v-if="messages.length === 0" style="text-align: center; color: var(--ui-text-muted); margin-top: 44px">
          <div style="font-size: 14px; margin-bottom: 14px">点击上方确定性 SOP 一键巡检，或直接用自然语言提问：</div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: 660px; margin: 0 auto">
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
            style="max-width: 82%; padding: 12px 14px; border-radius: 14px; line-height: 1.65; font-size: 14px"
            :style="
              m.role === 'user'
                ? { background: 'var(--ui-primary)', color: '#fff' }
                : { background: 'var(--ui-bg-card)', border: '1px solid var(--ui-border-card)' }
            "
          >
            <!-- Model fallback hop notice -->
            <div v-if="m.modelNotice" style="margin-bottom: 6px; font-size: 11px; color: var(--ui-warning)">
              ⚡ {{ m.modelNotice }}
            </div>

            <!-- Deterministic SOP Workflow Step Timeline -->
            <div v-if="m.workflowSteps && m.workflowSteps.length > 0" style="margin-bottom: 10px; display: flex; flex-direction: column; gap: 4px">
              <div
                v-for="ws in m.workflowSteps"
                :key="ws.step_index"
                style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 9px; border-radius: 8px; font-size: 12px; background: var(--ui-bg-elevated); border: 1px solid var(--ui-border-card)"
              >
                <span>
                  <a-tag
                    :color="ws.status === 'running' ? 'processing' : ws.status === 'failed' ? 'red' : 'green'"
                    style="margin: 0 6px 0 0; font-size: 11px"
                  >
                    {{ ws.step_index }}/{{ m.workflowSteps.length }}
                  </a-tag>
                  {{ ws.step_name }}
                </span>
                <span class="tabular-nums" style="font-size: 11px; color: var(--ui-text-muted)">
                  {{ ws.duration_ms ? `${ws.duration_ms}ms` : '' }} {{ ws.summary || '' }}
                </span>
              </div>
            </div>

            <!-- Non-bypassable ToolChain Execution Trace Chips -->
            <div v-if="m.tools && m.tools.length > 0" style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px">
              <a-tag
                v-for="t in m.tools"
                :key="t.id || t.name"
                :color="t.status === 'running' ? 'processing' : t.ok === false ? 'red' : 'blue'"
                style="margin: 0; font-size: 12px"
              >
                🔧 {{ toolLabel(t.name) }}
                <span v-if="t.duration_ms"> · {{ t.duration_ms }}ms</span>
                <span v-if="t.failure_class"> · {{ t.failure_class }}</span>
                <span v-if="t.neutralized_injections"> · 🛡 已拦截注入 {{ t.neutralized_injections }}</span>
              </a-tag>
            </div>

            <!-- Markdown content -->
            <div
              v-if="m.content || (!m.actions?.length && !m.tools?.length && !m.workflowSteps?.length)"
              class="chat-md"
              v-html="m.role === 'user' ? esc(m.content) : md(m.content || (loading && idx === messages.length - 1 ? '正在编排执行与思考...' : ''))"
            />

            <!-- Durable Write-Action Confirmation Cards -->
            <PendingActionCard
              v-for="act in m.actions || []"
              :key="act.id"
              :action="act"
              @decided="onActionDecided"
            />
          </div>
        </div>
      </div>

      <div style="border-top: 1px solid var(--ui-border-card); padding-top: 12px; margin-top: auto">
        <a-textarea
          v-model:value="input"
          :rows="2"
          placeholder="描述你的网络问题或运维指令，Enter 发送..."
          :disabled="loading"
          @pressEnter.prevent="send"
        />
        <div style="margin-top: 8px; display: flex; justify-content: space-between; align-items: center">
          <span style="font-size: 12px; color: var(--ui-text-muted)">
            Enter 发送 · Shift + Enter 换行 · 写操作经不可绕过提交闸与二次确认
          </span>
          <a-space>
            <a-button v-if="loading && sessionId" size="small" @click="steerCurrentRun">插入转向</a-button>
            <a-button v-if="loading" danger size="small" @click="abortRun">停止</a-button>
            <a-button type="primary" shape="circle" :loading="loading" @click="send">
              <template #icon><ArrowUpOutlined /></template>
            </a-button>
          </a-space>
        </div>
      </div>
    </template>

    <!-- Durable SQLite-Backed Action, Invocation Journal & Workflow Audit Drawer -->
    <a-drawer v-model:open="auditOpen" title="AI 操作提交闸与工具调用审计" placement="right" :width="560">
      <a-tabs v-model:activeKey="auditTab" size="small">
        <a-tab-pane key="actions" :tab="`持久化操作 (${auditActions.length})`">
          <div v-if="auditActions.length === 0" style="padding: 24px 0; text-align: center; color: var(--ui-text-muted)">
            暂无持久化的写操作记录
          </div>
          <PendingActionCard
            v-for="act in auditActions"
            :key="act.id"
            :action="act"
            @decided="loadAuditData"
          />
        </a-tab-pane>

        <a-tab-pane key="invocations" :tab="`工具调用账本 (${auditInvocations.length})`">
          <a-table
            :dataSource="auditInvocations"
            :columns="invCols"
            row-key="id"
            size="small"
            :pagination="{ pageSize: 12 }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'status'">
                <a-tag :color="record.status === 'executed' ? 'green' : record.status === 'pending_approval' ? 'blue' : 'red'" style="margin: 0">
                  {{ record.status }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'safety'">
                <span>
                  <a-tag :color="record.risk_level === 'write' ? 'orange' : 'cyan'" style="margin: 0 4px 0 0">{{ record.risk_level }}</a-tag>
                  <span v-if="record.failure_class" style="font-size: 11px; color: var(--ui-error)">{{ record.failure_class }}</span>
                  <span v-if="record.neutralized_injections > 0" style="font-size: 11px; color: var(--ui-warning)">🛡{{ record.neutralized_injections }}</span>
                </span>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <a-tab-pane key="runs" :tab="`SOP 执行记录 (${auditRuns.length})`">
          <div v-if="auditRuns.length === 0" style="padding: 24px 0; text-align: center; color: var(--ui-text-muted)">
            暂无 SOP 执行记录
          </div>
          <div
            v-for="r in auditRuns"
            :key="r.run_id"
            class="overview-pill-row"
            style="margin-bottom: 8px; flex-direction: column; align-items: stretch; gap: 4px"
          >
            <div style="display: flex; justify-content: space-between; align-items: center">
              <strong style="font-size: 13px">{{ r.workflow_title }}</strong>
              <a-tag :color="r.status === 'completed' ? 'green' : 'orange'" style="margin: 0">{{ r.status }}</a-tag>
            </div>
            <div style="font-size: 12px; color: var(--ui-text-muted)">
              路由器：{{ r.router_id }}<span v-if="r.target"> · 目标：{{ r.target }}</span> · 耗时 {{ r.duration_ms }}ms
            </div>
          </div>
        </a-tab-pane>
      </a-tabs>
    </a-drawer>

    <!-- goagent-runtime/trace Session → Run → Turn → ToolCall/Step Hierarchical Trace Drawer -->
    <a-drawer v-model:open="traceOpen" title="会话运行轨迹（goagent-runtime/trace）" placement="right" :width="580">
      <a-spin :spinning="traceLoading">
        <div v-if="!traceData || !traceData.session" style="padding: 24px 0; text-align: center; color: var(--ui-text-muted)">
          当前会话暂无运行时轨迹，请先发起一轮对话或 SOP 巡检。
        </div>
        <template v-else>
          <a-descriptions bordered size="small" :column="2" style="margin-bottom: 14px">
            <a-descriptions-item label="会话 ID">{{ traceData.session.session_id }}</a-descriptions-item>
            <a-descriptions-item label="运行轮次 (Runs)">{{ traceData.run_count ?? 0 }}</a-descriptions-item>
            <a-descriptions-item label="累计 Token">
              {{ traceData.usage_summary?.usage?.total_tokens ?? 0 }}
              (入 {{ traceData.usage_summary?.usage?.prompt_tokens ?? 0 }} / 出 {{ traceData.usage_summary?.usage?.completion_tokens ?? 0 }})
            </a-descriptions-item>
            <a-descriptions-item label="最慢工具">
              <span v-if="traceData.slowest_tool?.tool">{{ traceData.slowest_tool.tool }} ({{ traceData.slowest_tool.duration_ms }}ms)</span>
              <span v-else>—</span>
            </a-descriptions-item>
          </a-descriptions>

          <div
            v-for="r in traceData.session.runs || []"
            :key="r.run_id"
            class="overview-pill-row"
            style="margin-bottom: 10px; flex-direction: column; align-items: stretch; gap: 8px"
          >
            <div style="display: flex; justify-content: space-between; align-items: center">
              <strong style="font-size: 13px">{{ r.run_id }}</strong>
              <a-tag color="blue" style="margin: 0">{{ r.status || 'running' }}</a-tag>
            </div>
            <div style="font-size: 12px; color: var(--ui-text-muted)">
              模型回合数：{{ (r.turns || []).length }} · 工具调用：{{ (r.turns || []).reduce((acc: number, t: any) => acc + (t.tool_calls?.length || 0), 0) }}
              <span v-if="r.executor"> · 执行体：{{ r.executor }}</span>
            </div>
            <div v-for="(t, ti) in r.turns || []" :key="ti" style="padding-left: 10px; border-left: 2px solid var(--ui-border-card); font-size: 12px">
              <div style="color: var(--ui-text-muted); margin-bottom: 4px">
                Turn #{{ Number(ti) + 1 }} · {{ t.prompt_tokens || 0 }}/{{ t.completion_tokens || 0 }} tok
              </div>
              <div v-for="tc in t.tool_calls || []" :key="tc.call_id" style="margin-bottom: 2px">
                <a-tag :color="tc.ok ? 'green' : 'red'" style="margin: 0 6px 0 0">{{ tc.ok ? 'OK' : 'ERR' }}</a-tag>
                <span>{{ tc.tool }}</span>
                <span style="color: var(--ui-text-muted)"> ({{ tc.duration_ms || 0 }}ms)</span>
              </div>
            </div>
          </div>
        </template>
      </a-spin>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { ArrowUpOutlined, AuditOutlined, BranchesOutlined, RobotOutlined, SettingOutlined } from '@ant-design/icons-vue'
import { useAppStore } from '@/stores/app'
import { api, sseChatStream } from '@/api/client'
import { ensureMarkdown, renderMarkdownSync } from '@/utils/markdown'
import PendingActionCard, { type PendingActionItem } from '@/components/PendingActionCard.vue'

interface ToolTrace {
  id: string
  name: string
  status: string
  ok?: boolean
  duration_ms?: number
  failure_class?: string
  retryable?: boolean
  neutralized_injections?: number
  summary?: string
}

interface WorkflowStepTrace {
  run_id: string
  workflow_id: string
  step_index: number
  step_name: string
  tool_name: string
  status: string
  duration_ms?: number
  summary?: string
}

interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
  modelNotice?: string
  tools?: ToolTrace[]
  workflowSteps?: WorkflowStepTrace[]
  actions?: PendingActionItem[]
}

interface WorkflowCatalogItem {
  id: string
  title: string
  description: string
  needs_target: boolean
  target_hint?: string
  step_count: number
}

const store = useAppStore()
const router = useRouter()
const input = ref('')
const sopTarget = ref('')
const loading = ref(false)
const sessionId = ref('')
const scrollEl = ref<HTMLDivElement | null>(null)
const messages = ref<ChatMsg[]>([])
const abortCtrl = ref<AbortController | null>(null)

const workflows = ref<WorkflowCatalogItem[]>([
  { id: 'network_health_sop', title: '全网健康巡检 SOP', description: '确定性采集系统负载、WAN 链路 RTT/丢包、在线终端与端口映射，输出排障结论。', needs_target: false, step_count: 4 },
  { id: 'client_troubleshoot_sop', title: '终端断网与限速排障 SOP', description: '输入 IP/MAC/主机名（留空自动锁定流量 Top 终端），排查限速、MAC 规则与定时封禁。', needs_target: true, step_count: 3 },
  { id: 'port_security_audit_sop', title: '端口映射与安全边界审计 SOP', description: '审计 DNAT 冲突台账、DMZ 主机、ACL 与 MAC 过滤模式，识别高危暴露面。', needs_target: false, step_count: 2 },
])

const auditOpen = ref(false)
const auditTab = ref('actions')
const auditActions = ref<PendingActionItem[]>([])
const auditInvocations = ref<any[]>([])
const auditRuns = ref<any[]>([])

const invCols = [
  { title: '工具', dataIndex: 'tool_name', width: 135 },
  { title: '状态', key: 'status', width: 110 },
  { title: '风险/围栏', key: 'safety', width: 140 },
  { title: '耗时', customRender: ({ record }: any) => `${record.duration_ms}ms`, width: 70 },
]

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
  list_virtual_machines: '查询虚拟机列表',
  list_disk_partitions: '查询磁盘分区',
  list_api_tokens: '查询 API Token',
  list_files: '浏览存储文件',
  list_packet_captures: '查询抓包任务',
  list_arp_bindings: '查询 ARP 绑定',
  list_wol_devices: '查询 WOL 设备',
  get_health_score: '读取体检报告',
  block_client: '提议封禁终端',
  unblock_client: '提议解封终端',
  kick_client: '提议踢下线',
  wake_wol: '提议远程唤醒',
  create_port_mapping: '提议端口映射',
  reconnect_wan: '提议重拨 WAN',
}

const pendingActionCount = computed(() => auditActions.value.filter((a) => a.status === 'pending').length)

function toolLabel(name: string) {
  return toolNameMap[name] || name
}
function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c))
}
const mdReady = ref(false)
function md(s: string) {
  void mdReady.value
  return renderMarkdownSync(s)
}
function scrollBottom() {
  nextTick(() => {
    if (scrollEl.value) scrollEl.value.scrollTop = scrollEl.value.scrollHeight
  })
}

function newChat() {
  abortRun()
  sessionId.value = ''
  messages.value = []
}

function abortRun() {
  if (abortCtrl.value) {
    abortCtrl.value.abort()
    abortCtrl.value = null
    loading.value = false
    message.info('已停止当前生成')
  }
}

function sendPrompt(q: string) {
  input.value = q
  send()
}

async function runSop(wfId: string) {
  if (loading.value) return
  const wf = workflows.value.find((w) => w.id === wfId)
  const label = wf ? `运行 SOP：${wf.title}${sopTarget.value.trim() ? ` (${sopTarget.value.trim()})` : ''}` : wfId
  messages.value.push({ role: 'user', content: label })
  const idx = messages.value.push({ role: 'assistant', content: '', tools: [], workflowSteps: [], actions: [] }) - 1
  loading.value = true
  abortCtrl.value = new AbortController()
  scrollBottom()
  try {
    const res = await fetch(`/api/v1/agent/workflows/${encodeURIComponent(wfId)}/run`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(store.activeRouterId ? { 'X-Ikuai-Router': store.activeRouterId } : {}),
      },
      body: JSON.stringify({
        session_id: sessionId.value,
        router_id: store.activeRouterId,
        target: sopTarget.value.trim(),
      }),
      signal: abortCtrl.value.signal,
    })
    if (!res.ok || !res.body) {
      throw new Error(`SOP 执行失败 (${res.status})`)
    }
    await consumeSSE(res.body.getReader(), idx)
  } catch (e: any) {
    if (e?.name !== 'AbortError') {
      message.error(e?.message || 'SOP 执行失败')
    }
  } finally {
    loading.value = false
    abortCtrl.value = null
    loadAuditData()
  }
}

async function consumeSSE(reader: ReadableStreamDefaultReader<Uint8Array>, idx: number) {
  const decoder = new TextDecoder()
  let buf = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    let sep = buf.indexOf('\n\n')
    while (sep >= 0) {
      const rawChunk = buf.slice(0, sep)
      buf = buf.slice(sep + 2)
      let ev = 'message'
      const dataLines: string[] = []
      for (const line of rawChunk.split('\n')) {
        if (line.startsWith(':')) continue
        if (line.startsWith('event:')) ev = line.slice(6).trim()
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
      }
      if (dataLines.length > 0) {
        try {
          handleStreamEvent(ev, JSON.parse(dataLines.join('\n')), idx)
        } catch {
          handleStreamEvent(ev, dataLines.join('\n'), idx)
        }
      }
      sep = buf.indexOf('\n\n')
    }
  }
}

function handleStreamEvent(ev: string, data: any, idx: number) {
  const target = messages.value[idx]
  if (!target) return
  if (ev === 'meta' && data?.session_id) {
    sessionId.value = data.session_id
  } else if (ev === 'model_info' && data?.fallback_hops?.length) {
    target.modelNotice = `已自动降级至备用模型 ${data.model}`
    scrollBottom()
  } else if (ev === 'workflow_step' && data?.step_index) {
    target.workflowSteps = target.workflowSteps || []
    const existing = target.workflowSteps.find((w) => w.step_index === data.step_index)
    if (existing) {
      Object.assign(existing, data)
    } else {
      target.workflowSteps.push(data as WorkflowStepTrace)
    }
    scrollBottom()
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
        duration_ms: data.duration_ms,
        failure_class: data.failure_class || '',
        retryable: Boolean(data.retryable),
        neutralized_injections: Number(data.neutralized_injections || 0),
        summary: data.summary || '',
      })
    } else {
      target.tools.push({
        id: data.id || data.name,
        name: data.name,
        status: 'done',
        ok: Boolean(data.ok),
        duration_ms: data.duration_ms,
        failure_class: data.failure_class || '',
        retryable: Boolean(data.retryable),
        neutralized_injections: Number(data.neutralized_injections || 0),
        summary: data.summary || '',
      })
    }
    scrollBottom()
  } else if (ev === 'action' && data?.id) {
    target.actions = target.actions || []
    target.actions.push(data as PendingActionItem)
    scrollBottom()
    loadAuditData()
  } else if (ev === 'error' && data?.error) {
    message.error(data.error)
  }
}

async function send() {
  const txt = input.value.trim()
  if (!txt || loading.value) return
  input.value = ''
  messages.value.push({ role: 'user', content: txt })
  const idx = messages.value.push({ role: 'assistant', content: '', tools: [], actions: [] }) - 1
  loading.value = true
  abortCtrl.value = new AbortController()
  scrollBottom()
  try {
    await sseChatStream(
      { session_id: sessionId.value, router_id: store.activeRouterId, message: txt },
      (ev, data) => handleStreamEvent(ev, data, idx),
      abortCtrl.value.signal
    )
  } catch (e: any) {
    if (e?.name !== 'AbortError') {
      message.error(e?.message || '对话请求失败')
    }
  } finally {
    loading.value = false
    abortCtrl.value = null
    loadAuditData()
  }
}

function onActionDecided() {
  loadAuditData()
}

async function loadAuditData() {
  const rid = store.activeRouterId
  const [acts, invs, wfs] = await Promise.all([
    api.get<PendingActionItem[]>('/api/v1/agent/actions', rid ? { router_id: rid } : undefined, true).catch(() => []),
    api.get<any[]>('/api/v1/agent/invocations', rid ? { router_id: rid, limit: 60 } : { limit: 60 }, true).catch(() => []),
    api.get<{ workflows: WorkflowCatalogItem[]; runs: any[] }>('/api/v1/agent/workflows', rid ? { router_id: rid } : undefined, true).catch(() => null),
  ])
  auditActions.value = Array.isArray(acts) ? acts : []
  auditInvocations.value = Array.isArray(invs) ? invs : []
  if (wfs) {
    if (Array.isArray(wfs.workflows) && wfs.workflows.length > 0) workflows.value = wfs.workflows
    auditRuns.value = Array.isArray(wfs.runs) ? wfs.runs : []
  }
}

function openAuditDrawer() {
  auditOpen.value = true
  loadAuditData()
}

const traceOpen = ref(false)
const traceLoading = ref(false)
const traceData = ref<any>(null)

async function openTraceDrawer() {
  if (!sessionId.value) return
  traceOpen.value = true
  traceLoading.value = true
  try {
    traceData.value = await api.get('/api/v1/agent/traces', { session_id: sessionId.value }, true)
  } finally {
    traceLoading.value = false
  }
}

async function steerCurrentRun() {
  const txt = input.value.trim()
  if (!txt || !sessionId.value) {
    message.warning('请在输入框填写转向指令后再点击「插入转向」')
    return
  }
  await api.post(`/api/v1/agent/sessions/${encodeURIComponent(sessionId.value)}/steer`, { content: txt })
  input.value = ''
  message.success('转向指令已入队，将在当前安全点注入')
}

onMounted(async () => {
  document.title = 'AI 助手 · iKuai 路由器管理'
  await ensureMarkdown()
  mdReady.value = true
  loadAuditData()
})
</script>
