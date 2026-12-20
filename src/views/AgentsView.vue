<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">跨网络 Agent 管理</h1>
        <p class="page-desc">
          基于 CloudWeGo Kitex HTTP/2 双向流的旁侧数据上报与按需反代通道；每个已配对 Agent 自动绑定为受管路由器，Token 仅留在分支本机。
        </p>
      </div>
      <div class="page-actions">
        <a-button size="small" @click="router.push('/settings?tab=routers')">
          路由器清单（{{ store.routers.length }} 台）
        </a-button>
        <a-button size="small" @click="loadAll">刷新</a-button>
        <a-button type="primary" size="small" @click="openTokenModal">+ 生成一次性配对令牌</a-button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="kpi-top"><span>已配对 Agent</span></div>
        <div class="kpi-number tabular-nums">{{ agents.length }}</div>
        <div class="kpi-hint">在线 {{ onlineCount }} 台 · 自动关联路由器清单</div>
      </div>
      <div class="stat-card">
        <div class="kpi-top"><span>默认上报间隔</span></div>
        <div class="kpi-number tabular-nums">15s</div>
        <div class="kpi-hint">有前端在线自动提速至 5s</div>
      </div>
      <div class="stat-card">
        <div class="kpi-top"><span>权限护栏模式</span></div>
        <div class="kpi-number" style="font-size: 20px; line-height: 32px">本地 ∩ 服务端</div>
        <div class="kpi-hint">report_only &lt; read_proxy &lt; full_control</div>
      </div>
      <div class="stat-card">
        <div class="kpi-top"><span>AgentGateway 协议</span></div>
        <div class="kpi-number" style="font-size: 20px; line-height: 32px">Kitex gRPC Bidi</div>
        <div class="kpi-hint">端口 9898 · Protobuf + gzip</div>
      </div>
    </div>

    <div class="overview-section-card" style="margin-bottom: 12px">
      <div class="panel-title">
        <span>在线与已注册 Agent（与「设置 → 路由器」双向同步）</span>
        <span class="section-count-badge">在线 {{ onlineCount }} / {{ agents.length }}</span>
      </div>
      <div class="flat-table-wrap">
        <a-table
          :dataSource="agents"
          :columns="agentCols"
          :row-key="(r: any) => r.id"
          :row-class-name="(r: any) => (highlightRouter && r.router_name === highlightRouter ? 'agent-row-highlight' : '')"
          size="middle"
          :pagination="false"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <a-badge :status="record.online ? 'success' : 'default'" :text="record.online ? '在线' : '离线'" />
            </template>
            <template v-else-if="column.key === 'router'">
              <div>
                <strong>{{ routerDisplayAlias(record.router_name) }}</strong>
                <a-button size="small" type="link" style="padding: 0 4px; height: auto; font-size: 12px" @click="openAliasModal(record.router_name)">
                  改备注
                </a-button>
              </div>
              <div style="font-size: 12px; color: var(--ui-text-muted)">
                路由 ID：{{ record.router_name }} · 节点：{{ record.hostname || '—' }} · v{{ record.version || '-' }}
              </div>
            </template>
            <template v-else-if="column.key === 'permission'">
              <a-select
                :value="record.permission_mode"
                size="small"
                style="width: 132px"
                @change="(v: any) => updatePerm(record.id, v)"
              >
                <a-select-option value="report_only">report_only</a-select-option>
                <a-select-option value="read_proxy">read_proxy</a-select-option>
                <a-select-option value="full_control">full_control</a-select-option>
              </a-select>
              <div style="font-size: 11px; color: var(--ui-text-muted); margin-top: 2px">
                生效：{{ record.effective_permission || '—' }}（本机上限 {{ record.local_permission_mode || '—' }}）
              </div>
            </template>
            <template v-else-if="column.key === 'interval'">
              <a-input-number
                :value="record.report_interval_sec"
                :min="5"
                :max="3600"
                size="small"
                addon-after="s"
                style="width: 96px"
                @blur="(e: any) => updateInterval(record.id, Number(e?.target?.value || record.report_interval_sec))"
              />
            </template>
            <template v-else-if="column.key === 'runtime'">
              <div>路由器：{{ record.router_online ? `在线 (${record.router_latency_ms}ms)` : '离线' }}</div>
              <div style="font-size: 12px; color: var(--ui-text-muted)">
                断网缓冲 {{ record.buffered_reports }} 条 · {{ record.paused ? '已暂停' : '采集中' }}
              </div>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space wrap>
                <a-button size="small" type="primary" ghost @click="openRouterPage(record.router_name, '/')">切入概览</a-button>
                <a-button size="small" @click="testAgentRouter(record.router_name)">测试</a-button>
                <a-button size="small" @click="togglePause(record)">
                  {{ record.paused ? '恢复' : '暂停' }}
                </a-button>
                <a-popconfirm title="确定解绑该 Agent 并删除关联路由器吗？" @confirm="removeAgent(record.id)">
                  <a-button size="small" danger>解绑</a-button>
                </a-popconfirm>
              </a-space>
            </template>
          </template>
        </a-table>
      </div>
    </div>

    <div class="overview-section-card">
      <div class="panel-title">
        <span>最近生成的配对令牌</span>
        <a-button size="small" @click="openTokenModal">+ 新建配对令牌</a-button>
      </div>
      <div class="flat-table-wrap">
        <a-table :dataSource="tokens" :columns="tokenCols" row-key="id" size="small" :pagination="false">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <strong>{{ record.router_comment || record.name }}</strong>
              <span v-if="record.router_comment" style="margin-left: 6px; font-size: 12px; color: var(--ui-text-muted)">({{ record.name }})</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.used_at ? 'default' : 'green'">
                {{ record.used_at ? `已配对 (${record.used_by_agent_id})` : '待使用' }}
              </a-tag>
            </template>
          </template>
        </a-table>
      </div>
    </div>

    <!-- Create Enrollment Token Modal -->
    <a-modal v-model:open="tokenModal" title="生成一次性 Agent 配对令牌" @ok="createToken">
      <a-form layout="vertical">
        <a-form-item label="分支路由 ID (英文标识，用于 API 与唯一索引)" required>
          <a-input v-model:value="tokenForm.name" placeholder="如 branch-sz-01" />
        </a-form-item>
        <a-form-item label="路由器备注 / 显示名称（可选，配对后自动继承至路由器清单与侧栏）">
          <a-input v-model:value="tokenForm.router_comment" placeholder="如：深圳分部主路由" />
        </a-form-item>
        <a-form-item label="服务端权限上限">
          <a-select v-model:value="tokenForm.permission_mode">
            <a-select-option value="report_only">report_only（仅上报数据，拒绝一切反代查询）</a-select-option>
            <a-select-option value="read_proxy">read_proxy（上报 + 只读反代查询，推荐）</a-select-option>
            <a-select-option value="full_control">full_control（上报 + 受控读写，双端审计）</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="有效期（小时）">
          <a-input-number v-model:value="tokenForm.ttl_hours" :min="1" :max="720" style="width: 160px" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- Edit Router Alias Modal -->
    <a-modal v-model:open="aliasModal" :title="`修改路由器备注 · ${editingRouterName}`" @ok="saveAlias">
      <a-form layout="vertical">
        <a-form-item label="备注 / 侧栏显示名称">
          <a-input v-model:value="aliasInput" placeholder="如：深圳分部主路由" @pressEnter="saveAlias" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- Generated YAML Snippet Modal -->
    <a-modal v-model:open="snippetModal" title="配对令牌已生成（仅展示一次）" :footer="null" width="640px">
      <a-alert type="success" show-icon message="请立即保存以下配置并填入分支主机的 agent.yaml，令牌仅可配对一次。" style="margin-bottom: 12px" />
      <pre style="background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; overflow-x: auto; font-size: 12px">{{ generatedYaml }}</pre>
      <div style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center">
        <a-button :loading="checkingPair" @click="checkPairStatus">检查配对状态</a-button>
        <a-space>
          <a-button @click="snippetModal = false">关闭</a-button>
          <a-button type="primary" @click="copyYaml">复制 agent.yaml 片段</a-button>
        </a-space>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const agents = ref<any[]>([])
const tokens = ref<any[]>([])
const tokenModal = ref(false)
const snippetModal = ref(false)
const generatedYaml = ref('')
const checkingPair = ref(false)
const highlightRouter = computed(() => String(route.query.router || ''))

const aliasModal = ref(false)
const editingRouterName = ref('')
const aliasInput = ref('')

const tokenForm = reactive({
  name: '',
  router_comment: '',
  permission_mode: 'read_proxy',
  ttl_hours: 24,
})

const onlineCount = computed(() => agents.value.filter((a) => a.online).length)

const agentCols = [
  { title: '状态', key: 'status', width: 86 },
  { title: '关联路由器 / 主机', key: 'router' },
  { title: '服务端权限上限', key: 'permission', width: 230 },
  { title: '上报间隔', key: 'interval', width: 120 },
  { title: '运行状态', key: 'runtime', width: 165 },
  { title: '操作', key: 'actions', width: 270 },
]

const tokenCols = [
  { title: '分支名称 / 备注', key: 'name' },
  { title: '前缀', dataIndex: 'token_prefix', width: 150 },
  { title: '权限', dataIndex: 'permission_mode', width: 120 },
  { title: '过期时间', dataIndex: 'expires_at', customRender: ({ text }: any) => (text ? dayjs(text).format('YYYY-MM-DD HH:mm') : '—') },
  { title: '状态', key: 'status', width: 180 },
]

function routerDisplayAlias(routerName: string) {
  const r = store.routers.find((x) => x.name === routerName)
  return r?.comment || routerName
}

async function loadAll() {
  const [a, t] = await Promise.all([
    api.get('/api/v1/agents', undefined, true),
    api.get('/api/v1/agents/enrollment-tokens', undefined, true),
    store.loadRouters(),
  ])
  agents.value = Array.isArray(a) ? a : []
  tokens.value = Array.isArray(t) ? t : []
}

function openTokenModal() {
  tokenForm.name = `branch-${agents.value.length + 1}`
  tokenForm.router_comment = ''
  tokenModal.value = true
}

async function createToken() {
  const res = await api.post('/api/v1/agents/enrollment-tokens', { ...tokenForm })
  const host = window.location.hostname || '127.0.0.1'
  generatedYaml.value = `agent:
  server_addr: "${host}:9898"
  insecure: true
  enrollment_token: "${res.token}"
  permission_mode: "${res.permission_mode}"
  report_interval_sec: 15
router:
  name: "${res.name || 'branch-router'}"
  base_url: "https://192.168.1.1"
  token: "<爱快个人令牌>"
  insecure: true`
  tokenModal.value = false
  snippetModal.value = true
  await loadAll()
}

async function checkPairStatus() {
  checkingPair.value = true
  try {
    await loadAll()
    if (agents.value.some((a) => a.router_name === tokenForm.name)) {
      message.success(`分支 Agent「${tokenForm.name}」已完成配对并加入路由器列表`)
    } else {
      message.info('暂未检测到该分支上线，请确认分支 ikuai-agent 已启动且 9898 端口连通')
    }
  } finally {
    checkingPair.value = false
  }
}

async function copyYaml() {
  await navigator.clipboard.writeText(generatedYaml.value)
  message.success('已复制到剪贴板')
}

function openAliasModal(routerName: string) {
  editingRouterName.value = routerName
  const r = store.routers.find((x) => x.name === routerName)
  aliasInput.value = r?.comment || ''
  aliasModal.value = true
}

async function saveAlias() {
  await api.put(`/api/v1/routers/${encodeURIComponent(editingRouterName.value)}`, { comment: aliasInput.value.trim() })
  message.success('已更新路由器显示名称')
  aliasModal.value = false
  await store.loadRouters()
}

function openRouterPage(routerName: string, targetPath: string) {
  store.setActiveRouter(routerName)
  router.push(targetPath)
}

async function testAgentRouter(routerName: string) {
  const res = await api.post(`/api/v1/routers/${encodeURIComponent(routerName)}/test`)
  if (res?.online) {
    message.success(`${routerName} 链路正常 · 有效权限 ${res.effective_permission || res.permission_mode || '-'}`)
  } else {
    message.warning(`${routerName} 链路离线`)
  }
}

async function updatePerm(id: string, perm: string) {
  await api.patch(`/api/v1/agents/${id}`, { permission_mode: perm })
  message.success('权限档位已热更新并下发至 Agent')
  await loadAll()
}

async function updateInterval(id: string, sec: number) {
  if (!sec || sec < 5) return
  await api.patch(`/api/v1/agents/${id}`, { report_interval_sec: sec })
  message.success('上报间隔已更新')
  await loadAll()
}

async function togglePause(rec: any) {
  await api.patch(`/api/v1/agents/${rec.id}`, { paused: !rec.paused })
  await loadAll()
}

async function removeAgent(id: string) {
  await api.del(`/api/v1/agents/${id}`)
  message.success('已解绑 Agent 并同步更新路由器清单')
  await loadAll()
}

watch(highlightRouter, () => {
  if (highlightRouter.value) loadAll()
})

onMounted(() => {
  document.title = '跨网 Agent · iKuai 路由器管理'
  loadAll()
})
</script>

<style scoped>
:deep(.agent-row-highlight) td {
  background: rgba(0, 102, 255, 0.06) !important;
}
</style>
