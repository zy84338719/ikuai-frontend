<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">设置</h1>
        <p class="page-desc">路由器管理（直连 / 跨网 Agent）、MCP 服务接入、AI 模型、刷新偏好与外观主题</p>
      </div>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="onTabChange">
        <!-- Routers (Direct + Cross-Network Agent Unified View) -->
        <a-tab-pane key="routers" tab="路由器">
          <div class="overview-pill-row" style="margin-bottom: 14px; flex-wrap: wrap; gap: 10px">
            <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 13px">
              <span>已接入 <strong>{{ store.routers.length }}</strong> 台路由器</span>
              <a-tag color="blue" style="margin: 0">直连 HTTP：{{ directRouterCount }}</a-tag>
              <a-tag color="purple" style="margin: 0">跨网 Agent：{{ agentRouterCount }}（在线 {{ onlineAgentCount }} 台）</a-tag>
            </div>
            <a-space>
              <a-button size="small" @click="refreshRoutersAndAgents">刷新状态</a-button>
              <a-button size="small" type="primary" @click="store.onboardingOpen = true">三步接入向导</a-button>
              <a-button size="small" @click="openRouterModal()">手动添加</a-button>
              <a-button size="small" @click="router.push('/agents')">配对跨网 Agent（生成令牌）</a-button>
            </a-space>
          </div>

          <div class="flat-table-wrap">
            <a-table :dataSource="store.routers" :columns="routerCols" row-key="name" size="middle" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'name'">
                  <div>
                    <strong>{{ record.comment || record.name }}</strong>
                    <span v-if="record.comment" style="margin-left: 6px; font-size: 11px; color: var(--ui-text-muted)">{{ record.name }}</span>
                  </div>
                </template>
                <template v-else-if="column.key === 'mode'">
                  <template v-if="record.mode === 'agent'">
                    <a-space :size="4" wrap>
                      <a-tag color="purple" style="margin: 0">跨网 Agent</a-tag>
                      <a-tag :color="isAgentOnline(record) ? 'green' : 'default'" style="margin: 0">
                        {{ isAgentOnline(record) ? '在线' : '离线' }}
                      </a-tag>
                      <a-tag v-if="agentMeta(record)?.effective_permission" color="cyan" style="margin: 0">
                        {{ agentMeta(record)?.effective_permission }}
                      </a-tag>
                    </a-space>
                  </template>
                  <a-tag v-else color="blue" style="margin: 0">直连 HTTP v4</a-tag>
                </template>
                <template v-else-if="column.key === 'address'">
                  <template v-if="record.mode === 'agent'">
                    <div>分支 Agent 主动连入</div>
                    <div style="font-size: 12px; color: var(--ui-text-muted)">
                      <span v-if="agentMeta(record)?.hostname">节点：{{ agentMeta(record)?.hostname }}</span>
                      <span v-else>Agent ID：{{ record.agent_id || '—' }}</span>
                      <span v-if="agentMeta(record)?.version"> · v{{ agentMeta(record)?.version }}</span>
                    </div>
                  </template>
                  <span v-else>{{ record.base_url || '—' }}</span>
                </template>
                <template v-else-if="column.key === 'status'">
                  <a-badge
                    :status="isRouterOnline(record) ? 'success' : 'default'"
                    :text="isRouterOnline(record) ? `在线${record.last_latency ? ` (${record.last_latency}ms)` : ''}` : '离线'"
                  />
                </template>
                <template v-else-if="column.key === 'actions'">
                  <a-space wrap>
                    <a-button size="small" type="primary" ghost @click="switchAndViewRouter(record.name)">查看概览</a-button>
                    <a-button v-if="record.mode === 'agent'" size="small" @click="router.push({ path: '/agents', query: { router: record.name } })">
                      Agent 管控
                    </a-button>
                    <a-button size="small" @click="testRouter(record.name)">测试</a-button>
                    <a-button v-if="record.mode !== 'agent'" size="small" @click="openRouterModal(record)">编辑</a-button>
                    <a-popconfirm
                      :title="record.mode === 'agent' ? '确认删除该路由器？如仍在跨网 Agent 中绑定，请前往 Agent 管控执行解绑。' : '确认删除该路由器？'"
                      @confirm="deleteRouter(record.name)"
                    >
                      <a-button size="small" danger>删除</a-button>
                    </a-popconfirm>
                  </a-space>
                </template>
              </template>
            </a-table>
          </div>
        </a-tab-pane>

        <!-- MCP Service -->
        <a-tab-pane key="mcp" tab="MCP 服务">
          <div class="mcp-panel">
            <div class="overview-pill-row" style="margin-bottom: 14px; flex-wrap: wrap; gap: 10px">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px">
                <a-tag :color="mcpInfo?.enabled ? 'green' : 'default'" style="margin: 0">
                  {{ mcpInfo?.enabled ? 'MCP 服务已就绪' : '加载中...' }}
                </a-tag>
                <a-tag color="blue" style="margin: 0">Streamable HTTP</a-tag>
                <a-tag color="geekblue" style="margin: 0">协议 {{ mcpInfo?.protocol_version || '2025-11-25' }}</a-tag>
                <a-tag :color="mcpInfo?.auth_enabled ? 'orange' : 'cyan'" style="margin: 0">
                  {{ mcpInfo?.auth_enabled ? '鉴权：Bearer / X-API-Key' : '局域网免密模式' }}
                </a-tag>
                <a-tag color="purple" style="margin: 0">
                  工具 {{ mcpInfo?.tool_count || 0 }}（只读 {{ mcpInfo?.read_tool_count || 0 }} / 人工审批 {{ mcpInfo?.write_tool_count || 0 }}）
                </a-tag>
                <span style="color: var(--ui-text-muted)">
                  纳管路由器 {{ mcpInfo?.online_router_count || 0 }}/{{ mcpInfo?.router_count || 0 }} 在线
                </span>
              </div>
              <a-space>
                <a-button size="small" :loading="mcpLoading" @click="loadMCPInfo">刷新信息</a-button>
                <a-button size="small" type="primary" :loading="mcpChecking" @click="runMCPSelfCheck">一键连通自检</a-button>
              </a-space>
            </div>

            <!-- Endpoint Card -->
            <div class="mcp-card" style="margin-bottom: 14px">
              <div class="mcp-card-head">
                <div>
                  <div class="mcp-card-title">远程 Streamable HTTP 端点</div>
                  <div class="mcp-card-sub">
                    支持 MiMo Desktop、Claude Desktop、Cursor、VS Code、Cherry Studio 等 MCP 客户端直接通过 HTTPS 接入，直连与跨网 Agent 路由器统一透明代理。
                  </div>
                </div>
                <a-button size="small" type="primary" ghost @click="copyText(mcpEndpointUrl, '已复制 MCP 端点地址')">复制端点</a-button>
              </div>
              <div class="mcp-endpoint-bar">
                <code>{{ mcpEndpointUrl }}</code>
              </div>
            </div>

            <!-- Self-check Results (after clicking 一键连通自检) -->
            <div v-if="mcpSelfCheck" class="mcp-card" style="margin-bottom: 14px">
              <div class="mcp-card-head" style="margin-bottom: 10px">
                <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap">
                  <span class="mcp-card-title">自检结果</span>
                  <a-tag :color="mcpSelfCheck.ok ? 'green' : 'red'" style="margin: 0">
                    {{ mcpSelfCheck.ok ? '全链路通过' : '存在异常' }}
                  </a-tag>
                  <span style="font-size: 12px; color: var(--ui-text-muted)">
                    总耗时 {{ mcpSelfCheck.total_latency_ms }}ms · 协议 {{ mcpSelfCheck.protocol_version || '-' }} · 默认路由 {{ mcpSelfCheck.default_router || '-' }}
                  </span>
                </div>
              </div>
              <a-table
                :data-source="mcpSelfCheck.steps || []"
                :columns="mcpSelfCheckCols"
                row-key="name"
                size="small"
                :pagination="false"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.key === 'status'">
                    <a-tag :color="record.status === 'ok' ? 'green' : record.status === 'skipped' ? 'default' : 'red'" style="margin: 0">
                      {{ record.status === 'ok' ? '通过' : record.status === 'skipped' ? '已跳过' : '失败' }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'latency_ms'">
                    {{ record.latency_ms }} ms
                  </template>
                  <template v-else-if="column.key === 'detail'">
                    <span>{{ record.detail || '—' }}</span>
                    <div v-if="record.data?.preview" class="mcp-preview-snippet">{{ record.data.preview }}</div>
                  </template>
                </template>
              </a-table>
            </div>

            <!-- Quick Connect Config -->
            <div class="mcp-card" style="margin-bottom: 14px">
              <div class="mcp-card-head" style="margin-bottom: 10px">
                <div>
                  <div class="mcp-card-title">客户端一键接入配置</div>
                  <div class="mcp-card-sub">按目标 AI 客户端选择配置格式，复制到客户端 MCP 配置文件即可使用。</div>
                </div>
                <a-button size="small" @click="copyText(activeSnippetText, '已复制接入配置')">复制当前配置</a-button>
              </div>
              <div class="mcp-pill-tabs" style="margin-bottom: 10px">
                <button
                  v-for="item in snippetTabs"
                  :key="item.key"
                  type="button"
                  class="mcp-pill-btn"
                  :class="{ active: snippetTab === item.key }"
                  @click="snippetTab = item.key"
                >
                  {{ item.label }}
                </button>
              </div>
              <pre class="mcp-code-block"><code>{{ activeSnippetText }}</code></pre>
            </div>

            <!-- Security Guardrail Notice -->
            <a-alert
              type="info"
              show-icon
              style="margin-bottom: 14px"
              message="安全治理与审批护栏"
              description="所有 MCP 工具调用均经过非绕过式 ToolChain 治理（凭据脱敏、结果体积预算、防提示注入与审计留痕）：只读查询自动执行；6 项路由器变更工具（封禁/解封/踢人/唤醒/端口映射/重拨 WAN）永不直接下发路由器，仅创建待审批动作并通知管理员在后台确认。"
            />

            <!-- Tool Catalog -->
            <div class="mcp-card">
              <div class="mcp-card-head" style="margin-bottom: 12px; flex-wrap: wrap; gap: 10px">
                <div>
                  <div class="mcp-card-title">可用 MCP 工具清单（{{ mcpInfo?.tool_count || 0 }}）</div>
                  <div class="mcp-card-sub">支持可选参数 router_id 指定目标路由器；展开行可查看完整 JSON Schema。</div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap">
                  <a-input
                    v-model:value="mcpSearch"
                    size="small"
                    allow-clear
                    placeholder="搜索工具名或描述..."
                    style="width: 200px"
                  />
                </div>
              </div>

              <div class="mcp-pill-tabs" style="margin-bottom: 12px">
                <button
                  v-for="f in toolFilterTabs"
                  :key="f.key"
                  type="button"
                  class="mcp-pill-btn"
                  :class="{ active: mcpRiskFilter === f.key }"
                  @click="mcpRiskFilter = f.key"
                >
                  {{ f.label }} ({{ f.count }})
                </button>
              </div>

              <div class="flat-table-wrap">
                <a-table
                  :data-source="filteredMCPTools"
                  :columns="mcpToolCols"
                  row-key="name"
                  size="small"
                  :pagination="false"
                  :expand-column-width="36"
                >
                  <template #expandedRowRender="{ record }">
                    <div style="padding: 4px 8px">
                      <div style="font-size: 12px; color: var(--ui-text-muted); margin-bottom: 6px">
                        JSON 参数 Schema（{{ record.name }}）：
                      </div>
                      <pre class="mcp-code-block" style="margin: 0">{{ formatSchema(record.parameters) }}</pre>
                    </div>
                  </template>
                  <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'name'">
                      <div>
                        <strong style="font-family: var(--ui-font-mono, monospace)">{{ record.name }}</strong>
                        <div style="font-size: 12px; color: var(--ui-text-muted)">{{ record.title }}</div>
                      </div>
                    </template>
                    <template v-else-if="column.key === 'risk'">
                      <a-space :size="4" wrap>
                        <a-tag :color="record.risk_level === 'write' ? 'volcano' : 'green'" style="margin: 0">
                          {{ record.risk_level === 'write' ? '变更 · 需人工确认' : '只读 · 自动执行' }}
                        </a-tag>
                        <a-tag :color="record.scope === 'platform' ? 'blue' : 'default'" style="margin: 0">
                          {{ record.scope === 'platform' ? '平台级' : '需 router_id' }}
                        </a-tag>
                      </a-space>
                    </template>
                    <template v-else-if="column.key === 'description'">
                      <span>{{ record.description }}</span>
                    </template>
                  </template>
                </a-table>
              </div>
            </div>
          </div>
        </a-tab-pane>

        <!-- LLM -->
        <a-tab-pane key="llm" tab="AI 模型">
          <div style="margin-bottom: 14px">
            <a-button size="small" @click="tab = 'mcp'">配置外部 AI MCP 接入 →</a-button>
          </div>
          <a-form layout="vertical" style="max-width: 520px">
            <a-form-item label="OpenAI 兼容 Base URL" required>
              <a-input v-model:value="llmForm.base_url" placeholder="https://api.openai.com/v1" />
            </a-form-item>
            <a-form-item label="主模型名称" required>
              <a-auto-complete v-model:value="llmForm.model" :options="modelOptions" placeholder="gpt-4o-mini / deepseek-chat">
                <a-input />
              </a-auto-complete>
            </a-form-item>
            <a-form-item label="降级备用模型链（逗号分隔，可选）">
              <a-input v-model:value="llmForm.fallback_models" placeholder="如：qwen-plus, deepseek-chat（主模型瞬时故障/限流时自动降级）" />
            </a-form-item>
            <a-form-item label="API Key">
              <a-input-password v-model:value="llmForm.api_key" placeholder="留空保留原有密钥" />
            </a-form-item>
            <a-space>
              <a-button type="primary" @click="saveLLM">保存模型配置</a-button>
              <a-button :loading="fetchingModels" @click="fetchModels">拉取可用模型</a-button>
            </a-space>
          </a-form>
        </a-tab-pane>

        <!-- Preferences -->
        <a-tab-pane key="prefs" tab="偏好">
          <a-form layout="vertical" style="max-width: 400px">
            <a-form-item label="概览自动刷新间隔（秒）">
              <a-input-number
                :value="store.refreshInterval"
                :min="3"
                :max="300"
                style="width: 180px"
                @change="(v: any) => store.setRefreshInterval(Number(v || 5))"
              />
            </a-form-item>
            <a-form-item label="暂停自动刷新（排障时锁定数据）">
              <a-switch :checked="store.pauseRefresh" @change="(v: any) => store.setPauseRefresh(Boolean(v))" />
            </a-form-item>
          </a-form>
        </a-tab-pane>

        <!-- Appearance -->
        <a-tab-pane key="appearance" tab="外观">
          <a-radio-group :value="store.darkMode ? 'dark' : 'light'" button-style="solid" @change="onThemeChange">
            <a-radio-button value="light">浅色主题</a-radio-button>
            <a-radio-button value="dark">深色主题</a-radio-button>
          </a-radio-group>
        </a-tab-pane>

        <!-- About -->
        <a-tab-pane key="about" tab="关于">
          <a-descriptions bordered size="small" :column="1" style="max-width: 640px">
            <a-descriptions-item label="前端框架">Vue 3.5 + Vite + TypeScript + Ant Design Vue 4.2 + ECharts 6</a-descriptions-item>
            <a-descriptions-item label="后端框架">CloudWeGo Hertz + CloudWeGo Kitex + oekit + ikuai-api v1.7.0</a-descriptions-item>
            <a-descriptions-item label="跨网 Agent">CloudWeGo Kitex HTTP/2 Protobuf 双向流 + 本地 SQLite 断网缓冲 + 三档权限护栏</a-descriptions-item>
            <a-descriptions-item label="AI 运行时">oagentkit (guardx/runtime/textx/promptx) + goagent-kernel (sideeffect/commitgate) + goagent-runtime (chat.Model 多模型降级链)</a-descriptions-item>
            <a-descriptions-item label="MCP 能力">Streamable HTTP (/api/v1/mcp) + Stdio 桥接器 (ikuai-mcp) + ToolChain 变更人工审批护栏</a-descriptions-item>
            <a-descriptions-item label="凭证安全">路由器 Token 与 AI Key 采用 oekit/pkg/secretx (AES-256-GCM) 加密落库</a-descriptions-item>
          </a-descriptions>
        </a-tab-pane>
      </a-tabs>
    </div>

    <a-modal v-model:open="routerModal" :title="editingName ? '编辑路由器' : '添加直连路由器'" @ok="saveRouter">
      <a-form layout="vertical">
        <a-form-item label="路由器名称 (唯一 ID)" required>
          <a-input v-model:value="routerForm.name" :disabled="Boolean(editingName)" placeholder="如 main-router" />
        </a-form-item>
        <a-form-item label="路由器 v4 地址" required>
          <a-input v-model:value="routerForm.base_url" placeholder="https://10.10.30.254" />
        </a-form-item>
        <a-form-item label="个人 API 令牌">
          <a-input-password v-model:value="routerForm.token" :placeholder="editingName ? '留空保持不变' : '爱快后台 → 系统设置 → 个人令牌'" />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="Web 管理账号（Docker/虚拟机用）">
              <a-input v-model:value="routerForm.username" placeholder="如 admin" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="Web 管理密码（AES 加密存储）">
              <a-input-password
                v-model:value="routerForm.password"
                :placeholder="editingName ? '留空保持不变' : '用于 /Action/login 管理 Docker 与 QEMU 虚拟机'"
              />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="跳过自签证书校验 (Insecure)">
          <a-switch v-model:checked="routerForm.insecure" />
        </a-form-item>
        <a-form-item label="备注">
          <a-input v-model:value="routerForm.comment" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api, getStoredApiKey } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const router = useRouter()

const tab = useTabQuery(['routers', 'mcp', 'llm', 'prefs', 'appearance', 'about'], 'routers')
const routerModal = ref(false)
const editingName = ref('')
const agentList = ref<any[]>([])

const routerForm = reactive({
  name: '',
  base_url: 'https://10.10.30.254',
  token: '',
  username: '',
  password: '',
  insecure: true,
  comment: '',
})

const llmForm = reactive({ base_url: '', model: '', fallback_models: '', api_key: '' })
const fetchingModels = ref(false)
const modelOptions = ref<Array<{ value: string }>>([])

interface MCPToolItem {
  name: string
  title: string
  description: string
  risk_level: 'read' | 'write'
  scope: 'platform' | 'router'
  resource_tag: string
  parameters: Record<string, any>
  annotations: Record<string, boolean>
}

interface MCPInfoData {
  enabled: boolean
  server_name: string
  server_title: string
  server_version: string
  protocol_version: string
  supported_protocol_versions: string[]
  transport: string
  endpoint_path: string
  auth_enabled: boolean
  write_policy: string
  default_router: string
  router_count: number
  online_router_count: number
  tool_count: number
  read_tool_count: number
  write_tool_count: number
  instructions: string
  tools: MCPToolItem[]
}

interface MCPSelfCheckData {
  ok: boolean
  total_latency_ms: number
  server_name: string
  server_version: string
  protocol_version: string
  default_router: string
  tool_count: number
  read_tool_count: number
  write_tool_count: number
  steps: Array<{
    name: string
    label: string
    status: 'ok' | 'skipped' | 'failed'
    latency_ms: number
    detail?: string
    data?: Record<string, any>
  }>
}

const mcpInfo = ref<MCPInfoData | null>(null)
const mcpLoading = ref(false)
const mcpChecking = ref(false)
const mcpSelfCheck = ref<MCPSelfCheckData | null>(null)
const mcpSearch = ref('')
const mcpRiskFilter = ref<'all' | 'read' | 'write' | 'platform' | 'router'>('all')
const snippetTab = ref<'json' | 'stdio' | 'curl'>('json')

const snippetTabs = [
  { key: 'json' as const, label: 'Streamable HTTP（通用 JSON）' },
  { key: 'stdio' as const, label: 'Stdio 桥接（ikuai-mcp）' },
  { key: 'curl' as const, label: 'cURL 命令行探测' },
]

const mcpToolCols = [
  { title: '工具名称', key: 'name', width: 220 },
  { title: '风险与作用域', key: 'risk', width: 240 },
  { title: '功能说明', key: 'description' },
]

const mcpSelfCheckCols = [
  { title: '检查项', dataIndex: 'label', key: 'label', width: 260 },
  { title: '状态', key: 'status', width: 90 },
  { title: '耗时', key: 'latency_ms', width: 90 },
  { title: '详情', key: 'detail' },
]

const mcpEndpointUrl = computed(() => {
  const path = mcpInfo.value?.endpoint_path || '/api/v1/mcp'
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`
  }
  return path
})

const toolFilterTabs = computed(() => {
  const tools = mcpInfo.value?.tools || []
  return [
    { key: 'all' as const, label: '全部', count: tools.length },
    { key: 'read' as const, label: '只读自动执行', count: tools.filter((t) => t.risk_level === 'read').length },
    { key: 'write' as const, label: '变更需人工确认', count: tools.filter((t) => t.risk_level === 'write').length },
    { key: 'platform' as const, label: '平台级', count: tools.filter((t) => t.scope === 'platform').length },
    { key: 'router' as const, label: '路由器级', count: tools.filter((t) => t.scope === 'router').length },
  ]
})

const filteredMCPTools = computed(() => {
  const list = mcpInfo.value?.tools || []
  const kw = mcpSearch.value.trim().toLowerCase()
  return list.filter((t) => {
    if (mcpRiskFilter.value === 'read' && t.risk_level !== 'read') return false
    if (mcpRiskFilter.value === 'write' && t.risk_level !== 'write') return false
    if (mcpRiskFilter.value === 'platform' && t.scope !== 'platform') return false
    if (mcpRiskFilter.value === 'router' && t.scope !== 'router') return false
    if (!kw) return true
    return (
      t.name.toLowerCase().includes(kw) ||
      (t.title || '').toLowerCase().includes(kw) ||
      (t.description || '').toLowerCase().includes(kw) ||
      (t.resource_tag || '').toLowerCase().includes(kw)
    )
  })
})

const activeSnippetText = computed(() => {
  const url = mcpEndpointUrl.value
  const keyPlaceholder = getStoredApiKey() || '<YOUR_IKUAI_API_KEY>'
  const needAuth = Boolean(mcpInfo.value?.auth_enabled)
  if (snippetTab.value === 'json') {
    const serverCfg: Record<string, any> = { url }
    if (needAuth) {
      serverCfg.headers = { Authorization: `Bearer ${keyPlaceholder}` }
    }
    return JSON.stringify({ mcpServers: { ikuai: serverCfg } }, null, 2)
  }
  if (snippetTab.value === 'stdio') {
    const args = ['--url', url]
    if (url.startsWith('https://')) args.push('--insecure')
    if (needAuth) args.push('--api-key', keyPlaceholder)
    return JSON.stringify(
      {
        mcpServers: {
          ikuai: {
            command: 'ikuai-mcp',
            args,
          },
        },
      },
      null,
      2
    )
  }
  const authPart = needAuth ? `-H "Authorization: Bearer ${keyPlaceholder}" \\\n  ` : ''
  const insecurePart = url.startsWith('https://') ? '-k ' : ''
  return `curl ${insecurePart}-sS -X POST "${url}" \\\n  -H "Content-Type: application/json" \\\n  -H "Accept: application/json, text/event-stream" \\\n  ${authPart}-d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"curl","version":"1.0"}}}'`
})

function formatSchema(schema: any) {
  try {
    return JSON.stringify(schema || {}, null, 2)
  } catch {
    return '{}'
  }
}

async function copyText(text: string, okMsg: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    message.success(okMsg)
  } catch {
    message.warning('复制失败，请手动选中复制')
  }
}

async function loadMCPInfo() {
  mcpLoading.value = true
  try {
    const data = await api.get<MCPInfoData>('/api/v1/mcp/info', undefined, true)
    if (data) mcpInfo.value = data
  } finally {
    mcpLoading.value = false
  }
}

async function runMCPSelfCheck() {
  mcpChecking.value = true
  try {
    const res = await api.post<MCPSelfCheckData>('/api/v1/mcp/selfcheck', undefined, { silent: true })
    if (res) {
      mcpSelfCheck.value = res
      if (res.ok) {
        message.success(`MCP 自检全部通过（${res.tool_count} 个工具，耗时 ${res.total_latency_ms}ms）`)
      } else {
        message.warning('MCP 自检存在异常步骤，请查看详情')
      }
    }
  } finally {
    mcpChecking.value = false
  }
}

const directRouterCount = computed(() => store.routers.filter((r) => r.mode !== 'agent').length)
const agentRouterCount = computed(() => store.routers.filter((r) => r.mode === 'agent').length)
const onlineAgentCount = computed(() => agentList.value.filter((a) => a.online).length)

function agentMeta(rec: any) {
  return agentList.value.find((a) => (rec.agent_id && a.id === rec.agent_id) || a.router_name === rec.name) || null
}

function isAgentOnline(rec: any) {
  const m = agentMeta(rec)
  return m ? Boolean(m.online) : rec.last_status === 'online'
}

function isRouterOnline(rec: any) {
  if (rec.mode === 'agent') return isAgentOnline(rec)
  return rec.last_status === 'online'
}

const routerCols = [
  { title: '路由器 / 名称', key: 'name' },
  { title: '接入方式与权限', key: 'mode', width: 240 },
  { title: '地址 / 节点', key: 'address' },
  { title: '状态', key: 'status', width: 120 },
  { title: '操作', key: 'actions', width: 330 },
]

function switchAndViewRouter(name: string) {
  store.setActiveRouter(name)
  router.push('/')
}

async function refreshRoutersAndAgents() {
  const [_, ags, healthRes] = await Promise.all([
    store.loadRouters(),
    api.get<any[]>('/api/v1/agents', undefined, true).catch(() => []),
    api.get<{ health: Array<{ router_id: string; online: boolean; latency: number; status: string }> }>('/api/v1/routers/health', undefined, true).catch(() => null),
  ])
  agentList.value = Array.isArray(ags) ? ags : []
  if (healthRes?.health && Array.isArray(healthRes.health)) {
    const hMap = new Map(healthRes.health.map((h) => [h.router_id, h]))
    store.routers = store.routers.map((r) => {
      const h = hMap.get(r.name)
      return h ? { ...r, last_status: h.online ? 'online' : h.status, last_latency: h.latency } : r
    })
  }
}

function onTabChange(k: any) {
  router.replace({ path: '/settings', query: { tab: String(k) } })
}

function onThemeChange(e: any) {
  store.setDarkMode((e?.target?.value || 'light') === 'dark')
}

function openRouterModal(rec?: any) {
  editingName.value = rec?.name || ''
  routerForm.name = rec?.name || ''
  routerForm.base_url = rec?.base_url || 'https://10.10.30.254'
  routerForm.token = ''
  routerForm.username = rec?.username || 'admin'
  routerForm.password = ''
  routerForm.insecure = rec ? Boolean(rec.insecure) : true
  routerForm.comment = rec?.comment || ''
  routerModal.value = true
}

async function saveRouter() {
  if (!routerForm.name || !routerForm.base_url) {
    message.warning('请填写路由器名称与地址')
    return
  }
  if (editingName.value) {
    await api.put(`/api/v1/routers/${encodeURIComponent(editingName.value)}`, {
      base_url: routerForm.base_url,
      token: routerForm.token,
      username: routerForm.username,
      password: routerForm.password,
      insecure: routerForm.insecure,
      comment: routerForm.comment,
    })
    message.success('已更新路由器配置')
  } else {
    await api.post('/api/v1/routers', {
      name: routerForm.name,
      mode: 'direct',
      base_url: routerForm.base_url,
      token: routerForm.token,
      username: routerForm.username,
      password: routerForm.password,
      insecure: routerForm.insecure,
      comment: routerForm.comment,
    })
    message.success('已添加路由器')
  }
  routerModal.value = false
  await refreshRoutersAndAgents()
}

async function testRouter(name: string) {
  const res = await api.post(`/api/v1/routers/${encodeURIComponent(name)}/test`)
  if (res?.online) {
    const extra = res.mode === 'agent'
      ? ` · 有效权限 ${res.effective_permission || res.permission_mode || '-'}`
      : ` (${res.latency || 0}ms)`
    message.success(`${name} 连通正常${extra}`)
  } else {
    message.warning(`${name} 连通异常：${res?.error || '离线'}`)
  }
}

async function deleteRouter(name: string) {
  await api.del(`/api/v1/routers/${encodeURIComponent(name)}`)
  message.success('已删除路由器')
  await refreshRoutersAndAgents()
}

async function loadLLM() {
  const cfg = await api.get('/api/v1/settings/llm', undefined, true)
  if (cfg) {
    llmForm.base_url = cfg.base_url || ''
    llmForm.model = cfg.model || ''
    llmForm.fallback_models = cfg.fallback_models || ''
    llmForm.api_key = cfg.api_key || ''
  }
}

async function saveLLM() {
  await api.put('/api/v1/settings/llm', { ...llmForm })
  message.success('AI 模型配置已保存')
  await Promise.all([loadLLM(), store.loadLLMStatus()])
}

async function fetchModels() {
  fetchingModels.value = true
  try {
    const res = await api.post('/api/v1/settings/llm/models')
    modelOptions.value = (res?.models || []).map((m: string) => ({ value: m }))
    message.success(`获取到 ${modelOptions.value.length} 个可用模型`)
  } finally {
    fetchingModels.value = false
  }
}

watch(tab, (next) => {
  if (next === 'mcp' && !mcpInfo.value && !mcpLoading.value) {
    void loadMCPInfo()
  }
})

onMounted(async () => {
  const tasks: Promise<any>[] = [refreshRoutersAndAgents(), loadLLM(), loadMCPInfo()]
  if (tab.value === 'mcp') {
    // MCP info loads in parallel
  }
  await Promise.all(tasks)
})
</script>

<style scoped>
.mcp-panel {
  padding-top: 4px;
}
.mcp-card {
  border: 1px solid var(--ui-border, #e5e7eb);
  border-radius: 10px;
  padding: 14px 16px;
  background: var(--ui-surface-muted, rgba(148, 163, 184, 0.05));
}
.mcp-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.mcp-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text, #0f172a);
}
.mcp-card-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ui-text-muted, #64748b);
}
.mcp-endpoint-bar {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--ui-surface, #ffffff);
  border: 1px solid var(--ui-border, #e5e7eb);
  font-family: var(--ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 13px;
  word-break: break-all;
}
.mcp-pill-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mcp-pill-btn {
  border: 1px solid var(--ui-border, #e5e7eb);
  background: transparent;
  color: var(--ui-text, #0f172a);
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.mcp-pill-btn:hover {
  border-color: #1677ff;
  color: #1677ff;
}
.mcp-pill-btn.active {
  background: #1677ff;
  border-color: #1677ff;
  color: #ffffff;
}
.mcp-code-block {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 12px;
  line-height: 1.55;
  overflow-x: auto;
  font-family: var(--ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
}
.mcp-preview-snippet {
  margin-top: 4px;
  font-size: 11px;
  color: var(--ui-text-muted, #64748b);
  font-family: var(--ui-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  word-break: break-all;
}
</style>
