<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">设置</h1>
        <p class="page-desc">路由器管理（直连 / 跨网 Agent）、AI 模型、刷新偏好与外观主题</p>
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

        <!-- LLM -->
        <a-tab-pane key="llm" tab="AI 模型">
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
            <a-descriptions-item label="后端框架">CloudWeGo Hertz + CloudWeGo Kitex + oekit + ikuai-api v1.3.5</a-descriptions-item>
            <a-descriptions-item label="跨网 Agent">CloudWeGo Kitex HTTP/2 Protobuf 双向流 + 本地 SQLite 断网缓冲 + 三档权限护栏</a-descriptions-item>
            <a-descriptions-item label="AI 运行时">oagentkit (guardx/runtime/textx/promptx) + goagent-kernel (sideeffect/commitgate) + goagent-runtime (chat.Model 多模型降级链)</a-descriptions-item>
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
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const router = useRouter()

const tab = useTabQuery(['routers', 'llm', 'prefs', 'appearance', 'about'], 'routers')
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

onMounted(async () => {
  await Promise.all([refreshRoutersAndAgents(), loadLLM()])
})
</script>
