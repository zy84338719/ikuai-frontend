<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">API Token 管理</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 api_tokens API（/loginManagementApiToken & /apiTokenAdd），支持直连与跨网 Agent 路由器
        </p>
      </div>
      <a-space wrap>
        <a-switch v-model:checked="dryRun" checked-children="演练" un-checked-children="实机" size="small" />
        <a-button type="primary" @click="openCreate">+ 新建 API Token</a-button>
        <a-button :loading="loading" @click="loadAll">刷新</a-button>
      </a-space>
    </div>

    <a-alert
      v-if="errorMsg"
      type="warning"
      show-icon
      :message="errorMsg"
      description="爱快 4.0 API Token 管理通过根路径 /Action/login 会话鉴权；请确认已在「设置 → 路由器」中配置了 Web 管理账号与密码。"
      style="margin-bottom: 12px"
    >
      <template #action>
        <a-button size="small" @click="router.push('/settings?tab=routers')">前往配置凭据</a-button>
      </template>
    </a-alert>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">已创建 Token</div>
        <div class="stat-value tabular-nums">{{ tokens.length }} 个</div>
        <div class="stat-hint">当前账号统计 {{ tokenStatus.user_total ?? tokens.length }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">生效中 Token</div>
        <div class="stat-value tabular-nums" style="color: #16a34a">{{ activeCount }} 个</div>
        <div class="stat-hint">已禁用 {{ Math.max(0, tokens.length - activeCount) }} 个</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">路由器侧过期上限</div>
        <div class="stat-value" style="font-size: 18px">
          {{ tokenStatus.expires_at && tokenStatus.expires_at > 0 ? formatTime(tokenStatus.expires_at) : '无限制' }}
        </div>
        <div class="stat-hint">user_group ID: {{ tokenStatus.group_id ?? '—' }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">接入地址限制</div>
        <div class="stat-value" style="font-size: 15px; word-break: break-all">
          {{ tokenStatus.url || '不限制来源 IP' }}
        </div>
        <div class="stat-hint">对齐 /apiTokenAdd 契约</div>
      </div>
    </div>

    <div class="panel-card">
      <a-table :dataSource="tokens" :columns="cols" row-key="id" size="small" :pagination="{ pageSize: 15 }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'permissions'">
            <a-tag :color="record.permissions === 'rw' ? 'orange' : 'blue'" style="margin: 0">
              {{ record.permissions === 'rw' ? '读写 (rw)' : record.permissions === 'r' ? '只读 (r)' : record.permissions || '默认' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="record.enabled === 'yes' ? 'green' : 'default'" style="margin: 0">
              {{ record.enabled === 'yes' ? '已启用' : '已禁用' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'created_at'">
            <span class="tabular-nums">{{ formatTime(record.created_at) }}</span>
          </template>
          <template v-else-if="column.key === 'expires_at'">
            <span class="tabular-nums">{{ Number(record.expires_at) > 0 ? formatTime(record.expires_at) : '永不过期' }}</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-popconfirm title="确认撤销并删除该 API Token？删除后使用该 Token 的客户端将立即失效。" @confirm="deleteToken(record.id)">
              <a-button size="small" danger>删除</a-button>
            </a-popconfirm>
          </template>
        </template>
      </a-table>
    </div>

    <a-modal v-model:open="createModal" title="新建 API Token（对齐 /apiTokenAdd）" :confirm-loading="submitting" @ok="submitCreate">
      <a-form layout="vertical">
        <a-form-item label="Token 名称 (tagname)" required>
          <a-input v-model:value="form.tagname" placeholder="如 ops-agent / ci-runner" />
        </a-form-item>
        <a-form-item label="权限范围 (permissions)" required>
          <a-radio-group v-model:value="form.permissions">
            <a-radio value="r">只读 (r)</a-radio>
            <a-radio value="rw">读写 (rw)</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item label="有效期 (expires_at，0 表示永不过期，最大 365 天)" required>
          <a-input-number v-model:value="form.expires_at" :min="0" :max="365" addon-after="天" style="width: 200px" />
        </a-form-item>
        <a-form-item label="备注 (comment)">
          <a-input v-model:value="form.comment" placeholder="用途说明（可选）" />
        </a-form-item>
        <a-alert v-if="dryRun" type="info" show-icon message="当前为演练模式（Dry-Run），提交后仅返回预览参数，不会创建真实 Token。" />
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const router = useRouter()
const store = useAppStore()

const loading = ref(false)
const submitting = ref(false)
const errorMsg = ref('')
const dryRun = ref(false)

const tokens = ref<any[]>([])
const tokenStatus = ref<any>({})
const createModal = ref(false)
const form = ref({ tagname: '', permissions: 'r', expires_at: 0, comment: '' })

const activeCount = computed(() => tokens.value.filter((t) => t.enabled === 'yes').length)

const cols = [
  { title: 'ID', dataIndex: 'id', width: 65 },
  { title: '名称', dataIndex: 'tagname', width: 150 },
  { title: '用户', dataIndex: 'username', width: 110 },
  { title: '权限', key: 'permissions', width: 115 },
  { title: '状态', key: 'status', width: 90 },
  { title: '创建时间', key: 'created_at', width: 175 },
  { title: '过期时间', key: 'expires_at', width: 175 },
  { title: '备注', dataIndex: 'comment' },
  { title: '操作', key: 'actions', width: 90 },
]

function base() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/api-tokens`
}

function formatTime(ts: any) {
  const n = Number(ts || 0)
  if (!n) return '—'
  const ms = n > 1e12 ? n : n * 1000
  return new Date(ms).toLocaleString('zh-CN', { hour12: false })
}

async function loadAll() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    const [listRes, stRes] = await Promise.all([
      api.get(base(), undefined, true),
      api.get(`${base()}/status`, undefined, true).catch(() => ({})),
    ])
    tokens.value = Array.isArray(listRes?.data) ? listRes.data : []
    tokenStatus.value = stRes || {}
    errorMsg.value = ''
  } catch (e: any) {
    errorMsg.value = e?.message || '读取 API Token 列表失败，请检查路由器 Web 凭据配置'
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.value = { tagname: '', permissions: 'r', expires_at: 0, comment: '' }
  createModal.value = true
}

async function submitCreate() {
  if (!form.value.tagname.trim()) {
    message.warning('请输入 Token 名称')
    return
  }
  submitting.value = true
  try {
    const res = await api.post(`${base()}${dryRun.value ? '?dry_run=1' : ''}`, form.value, { silent: true })
    if (dryRun.value) {
      message.info(`演练预览已生成：${JSON.stringify(res)}`)
    } else {
      message.success('API Token 创建成功')
      createModal.value = false
      await loadAll()
    }
  } catch (e: any) {
    message.error(e?.message || '创建 API Token 失败')
  } finally {
    submitting.value = false
  }
}

async function deleteToken(id: number) {
  try {
    const res = await api.post(`${base()}/delete${dryRun.value ? '?dry_run=1' : ''}`, { ids: [id] }, { silent: true })
    if (dryRun.value) {
      message.info(`演练预览已生成：${JSON.stringify(res)}`)
    } else {
      message.success('API Token 已删除')
      await loadAll()
    }
  } catch (e: any) {
    message.error(e?.message || '删除失败')
  }
}

watch(() => store.activeRouterId, () => loadAll())
onMounted(() => loadAll())
</script>
