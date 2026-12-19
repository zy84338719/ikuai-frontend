<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">跨网络 Agent 管理</h1>
        <p class="page-desc">
          基于 CloudWeGo Kitex HTTP/2 双向流的旁侧数据上报与按需反代通道；路由器 Token 仅留在分支本机，不经过中心服务端。
        </p>
      </div>
      <a-space>
        <a-button @click="loadAll">刷新</a-button>
        <a-button type="primary" @click="openTokenModal">生成一次性配对令牌</a-button>
      </a-space>
    </div>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">已配对 Agent</div>
        <div class="stat-value tabular-nums">{{ agents.length }}</div>
        <div class="stat-hint">在线 {{ onlineCount }} 台</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">默认上报间隔</div>
        <div class="stat-value tabular-nums">15s</div>
        <div class="stat-hint">有前端在线自动提速至 5s</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">权限护栏模式</div>
        <div class="stat-value" style="font-size: 20px">本地优先交集</div>
        <div class="stat-hint">report_only &lt; read_proxy &lt; full_control</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">AgentGateway 协议</div>
        <div class="stat-value" style="font-size: 20px">Kitex gRPC Bidi</div>
        <div class="stat-hint">端口 9898 · Protobuf + gzip</div>
      </div>
    </div>

    <div class="panel-card">
      <div class="panel-title"><span>在线与已注册 Agent 列表</span></div>
      <a-table :dataSource="agents" :columns="agentCols" row-key="id" size="middle" :pagination="false">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-badge :status="record.online ? 'success' : 'default'" :text="record.online ? '在线' : '离线'" />
          </template>
          <template v-else-if="column.key === 'router'">
            <div><strong>{{ record.router_name }}</strong></div>
            <div style="font-size: 12px; color: var(--app-muted)">{{ record.hostname }} · v{{ record.version }}</div>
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
            <div style="font-size: 11px; color: var(--app-muted); margin-top: 2px">
              本地上限：{{ record.local_permission_mode || '—' }}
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
            <div style="font-size: 12px; color: var(--app-muted)">
              断网缓冲 {{ record.buffered_reports }} 条 · {{ record.paused ? '已暂停' : '采集中' }}
            </div>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space>
              <a-button size="small" @click="togglePause(record)">
                {{ record.paused ? '恢复上报' : '暂停' }}
              </a-button>
              <a-popconfirm title="确定解绑该 Agent 并删除关联路由器吗？" @confirm="removeAgent(record.id)">
                <a-button size="small" danger>解绑</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <div class="panel-card">
      <div class="panel-title"><span>最近生成的配对令牌</span></div>
      <a-table :dataSource="tokens" :columns="tokenCols" row-key="id" size="small" :pagination="false">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="record.used_at ? 'default' : 'green'">
              {{ record.used_at ? `已使用 (${record.used_by_agent_id})` : '待使用' }}
            </a-tag>
          </template>
        </template>
      </a-table>
    </div>

    <a-modal v-model:open="tokenModal" title="生成一次性 Agent 配对令牌" @ok="createToken">
      <a-form layout="vertical">
        <a-form-item label="分支名称 / 路由器名">
          <a-input v-model:value="tokenForm.name" placeholder="如 branch-office-01" />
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

    <a-modal v-model:open="snippetModal" title="配对令牌已生成（仅展示一次）" :footer="null" width="640px">
      <a-alert type="success" show-icon message="请立即保存以下配置并填入分支主机的 agent.yaml，令牌仅可配对一次。" style="margin-bottom: 12px" />
      <pre style="background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; overflow-x: auto; font-size: 12px">{{ generatedYaml }}</pre>
      <div style="margin-top: 10px; text-align: right">
        <a-button type="primary" @click="copyYaml">复制 agent.yaml 片段</a-button>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const agents = ref<any[]>([])
const tokens = ref<any[]>([])
const tokenModal = ref(false)
const snippetModal = ref(false)
const generatedYaml = ref('')

const tokenForm = reactive({
  name: '',
  permission_mode: 'read_proxy',
  ttl_hours: 24,
})

const onlineCount = computed(() => agents.value.filter((a) => a.online).length)

const agentCols = [
  { title: '状态', key: 'status', width: 90 },
  { title: '关联路由器 / 主机', key: 'router' },
  { title: '服务端权限上限', key: 'permission' },
  { title: '上报间隔', key: 'interval', width: 130 },
  { title: '运行状态', key: 'runtime' },
  { title: '操作', key: 'actions', width: 160 },
]

const tokenCols = [
  { title: '名称', dataIndex: 'name' },
  { title: '前缀', dataIndex: 'token_prefix' },
  { title: '权限', dataIndex: 'permission_mode' },
  { title: '过期时间', dataIndex: 'expires_at', customRender: ({ text }: any) => (text ? dayjs(text).format('YYYY-MM-DD HH:mm') : '—') },
  { title: '状态', key: 'status' },
]

async function loadAll() {
  const [a, t] = await Promise.all([
    api.get('/api/v1/agents', undefined, true),
    api.get('/api/v1/agents/enrollment-tokens', undefined, true),
  ])
  agents.value = Array.isArray(a) ? a : []
  tokens.value = Array.isArray(t) ? t : []
}

function openTokenModal() {
  tokenForm.name = `branch-${agents.value.length + 1}`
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

async function copyYaml() {
  await navigator.clipboard.writeText(generatedYaml.value)
  message.success('已复制到剪贴板')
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
  message.success('已解绑 Agent')
  await Promise.all([loadAll(), store.loadRouters()])
}

onMounted(loadAll)
</script>
