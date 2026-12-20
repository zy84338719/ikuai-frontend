<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">端口台账与公告</h1>
        <p class="page-desc">多用户端口映射配额台账、一键路由器规则对账、外网端口冲突扫描与站点公告管理</p>
      </div>
      <a-space>
        <a-button :loading="reconciling" @click="reconcile">一键对账同步</a-button>
        <a-button type="primary" :loading="loading" @click="loadAll">刷新</a-button>
      </a-space>
    </div>

    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">当前路由器 DNAT 规则</div>
        <div class="stat-value tabular-nums">{{ summary.total_rules || 0 }}</div>
        <div class="stat-hint">启用 {{ summary.enabled_rules || 0 }} · 停用 {{ summary.disabled_rules || 0 }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">占用外网端口数</div>
        <div class="stat-value tabular-nums">{{ summary.wan_port_slots || 0 }}</div>
        <div class="stat-hint">当前路由器：{{ store.activeRouterId || '未选择' }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">端口冲突告警</div>
        <div class="stat-value tabular-nums" :style="{ color: conflicts.length > 0 ? '#dc2626' : '#16a34a' }">
          {{ conflicts.length }}
        </div>
        <div class="stat-hint">{{ conflicts.length > 0 ? '存在同接口同协议重叠规则' : '未发现外网端口冲突' }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">公告与配额主体</div>
        <div class="stat-value tabular-nums">{{ announcements.length }} / {{ quotas.length }}</div>
        <div class="stat-hint">已发布公告 / 配额账号数</div>
      </div>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab">
        <!-- Port Ledger -->
        <a-tab-pane key="ledger" tab="端口映射台账">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px">
            <span style="font-size: 12.5px; color: var(--ui-text-muted)">受管 DNAT 规则实时同步路由器，创建时自动执行外网端口重叠冲突检测</span>
            <a-space>
              <a-button size="small" @click="router.push('/network?tab=nat')">完整 NAT/DMZ 配置 →</a-button>
              <a-button size="small" type="primary" @click="openDnatModal()">+ 新增端口映射</a-button>
            </a-space>
          </div>
          <a-alert
            v-if="conflicts.length > 0"
            type="error"
            show-icon
            :message="`扫描到 ${conflicts.length} 处外网端口冲突`"
            :description="conflicts.map((c: any) => `${c.interface} [${c.protocol}]: ${c.rule_a}(${c.port_a}) ↔ ${c.rule_b}(${c.port_b})`).join(' | ')"
            style="margin-bottom: 14px"
          />
          <a-table :dataSource="rules" :columns="ruleCols" row-key="id" size="small" :pagination="{ pageSize: 12 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'wan'">
                <span class="tabular-nums">{{ record.interface || 'wan1' }}:{{ record.wan_port }}</span>
              </template>
              <template v-else-if="column.key === 'lan'">
                <span class="tabular-nums">{{ record.lan_addr }}:{{ record.lan_port }}</span>
              </template>
              <template v-else-if="column.key === 'managed'">
                <a-tag :color="record.managed ? 'blue' : 'default'">{{ record.managed ? '受管台账' : '路由器原生' }}</a-tag>
              </template>
              <template v-else-if="column.key === 'enabled'">
                <a-switch
                  size="small"
                  :checked="record.enabled !== 'no' && record.enabled !== false"
                  @change="(v: any) => togglePortRule(record, Boolean(v))"
                />
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-space size="small">
                  <a-button size="small" type="text" @click="openDnatModal(record)">编辑</a-button>
                  <a-popconfirm title="确认删除该端口映射？" @confirm="deletePortRule(record.id)">
                    <a-button size="small" type="text" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- Quotas -->
        <a-tab-pane key="quotas" tab="账号配额">
          <div style="display: flex; justify-content: flex-end; margin-bottom: 12px">
            <a-button size="small" type="primary" @click="openQuotaModal()">新增/调整配额</a-button>
          </div>
          <a-table :dataSource="quotas" :columns="quotaCols" row-key="owner" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'usage'">
                <div style="min-width: 180px">
                  <a-progress
                    :percent="record.max_ports > 0 ? Math.min(100, Math.round((record.used_ports / record.max_ports) * 100)) : 0"
                    :status="record.used_ports >= record.max_ports ? 'exception' : 'normal'"
                    size="small"
                  />
                  <span class="tabular-nums" style="font-size: 12px; color: var(--app-muted)">
                    已用 {{ record.used_ports }} / 上限 {{ record.max_ports }}
                  </span>
                </div>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-button size="small" @click="openQuotaModal(record)">调整上限</a-button>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- Announcements & Site Info -->
        <a-tab-pane key="portal" tab="公告与站点配置">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px">
            <h4 style="margin: 0">系统公告（{{ announcements.length }} 条）</h4>
            <a-button size="small" type="primary" @click="openAnnModal()">发布公告</a-button>
          </div>
          <a-table :dataSource="announcements" :columns="annCols" row-key="id" size="small" :pagination="false" style="margin-bottom: 24px">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'created_at'">
                {{ formatTs(record.created_at) }}
              </template>
              <template v-else-if="column.key === 'action'">
                <a-space>
                  <a-button size="small" @click="openAnnModal(record)">编辑</a-button>
                  <a-popconfirm title="确认删除该公告？" @confirm="deleteAnn(record.id)">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>

          <h4 style="margin: 12px 0">站点展示配置</h4>
          <a-form layout="vertical" style="max-width: 520px">
            <a-form-item label="站点名称"><a-input v-model:value="site.site_name" /></a-form-item>
            <a-form-item label="站点副标题 / 描述"><a-input v-model:value="site.site_desc" /></a-form-item>
            <a-form-item label="运维联系方式"><a-input v-model:value="site.contact_info" /></a-form-item>
            <a-form-item label="页脚文案"><a-input v-model:value="site.footer_text" /></a-form-item>
            <a-button type="primary" @click="saveSite">保存站点配置</a-button>
          </a-form>
        </a-tab-pane>
      </a-tabs>
    </div>

    <a-modal v-model:open="quotaModal" title="设置账号端口映射配额" @ok="saveQuota">
      <a-form layout="vertical">
        <a-form-item label="归属账号 (owner)" required>
          <a-input v-model:value="quotaForm.owner" :disabled="Boolean(editingQuotaOwner)" placeholder="admin / dev / team-a" />
        </a-form-item>
        <a-form-item label="最大允许端口映射数" required>
          <a-input-number v-model:value="quotaForm.max_ports" :min="0" :max="10000" style="width: 100%" />
        </a-form-item>
        <a-form-item label="备注">
          <a-input v-model:value="quotaForm.comment" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="annModal" :title="editingAnnId ? '编辑公告' : '发布公告'" @ok="saveAnn">
      <a-form layout="vertical">
        <a-form-item label="标题" required><a-input v-model:value="annForm.title" /></a-form-item>
        <a-form-item label="正文"><a-textarea v-model:value="annForm.content" :rows="4" /></a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="dnatModal" :title="editingDnatId ? '编辑受管端口映射' : '新增受管端口映射'" :confirm-loading="savingDnat" @ok="savePortRule">
      <a-form layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12"><a-form-item label="规则名称" required><a-input v-model:value="dnatForm.tagname" placeholder="如 web-https" /></a-form-item></a-col>
          <a-col :span="12"><a-form-item label="归属账号"><a-input v-model:value="dnatForm.owner" placeholder="admin" /></a-form-item></a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="8"><a-form-item label="外网接口"><a-input v-model:value="dnatForm.interface" placeholder="wan1" /></a-form-item></a-col>
          <a-col :span="8">
            <a-form-item label="协议">
              <a-select v-model:value="dnatForm.protocol">
                <a-select-option value="tcp">TCP</a-select-option>
                <a-select-option value="udp">UDP</a-select-option>
                <a-select-option value="tcp+udp">TCP+UDP</a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="8"><a-form-item label="外网端口" required><a-input v-model:value="dnatForm.wan_port" placeholder="443 或 8000-8010" /></a-form-item></a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12"><a-form-item label="内网目标 IP" required><a-input v-model:value="dnatForm.lan_addr" placeholder="10.10.30.29" /></a-form-item></a-col>
          <a-col :span="12"><a-form-item label="内网目标端口" required><a-input v-model:value="dnatForm.lan_port" placeholder="443" /></a-form-item></a-col>
        </a-row>
        <a-form-item label="备注"><a-input v-model:value="dnatForm.comment" /></a-form-item>
        <a-checkbox v-model:checked="dnatForm.allow_conflict">允许覆盖外网端口重叠冲突告警 (allow_conflict)</a-checkbox>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const router = useRouter()
const store = useAppStore()
const tab = useTabQuery(['ledger', 'quotas', 'portal'], 'ledger')
const loading = ref(false)
const reconciling = ref(false)

const rules = ref<any[]>([])
const conflicts = ref<any[]>([])
const summary = ref<any>({})
const quotas = ref<any[]>([])
const announcements = ref<any[]>([])
const site = reactive({ site_name: '', site_desc: '', contact_info: '', footer_text: '' })

const quotaModal = ref(false)
const editingQuotaOwner = ref('')
const quotaForm = reactive({ owner: '', max_ports: 20, comment: '' })

const annModal = ref(false)
const editingAnnId = ref<number | null>(null)
const annForm = reactive({ title: '', content: '' })

const dnatModal = ref(false)
const savingDnat = ref(false)
const editingDnatId = ref<any>(null)
const dnatForm = reactive({
  tagname: '',
  owner: 'admin',
  interface: 'wan1',
  protocol: 'tcp',
  wan_port: '',
  lan_addr: '',
  lan_port: '',
  comment: '',
  enabled: true,
  allow_conflict: false,
})

const ruleCols = [
  { title: '规则名称', customRender: ({ record }: any) => record.tagname || record.name || `PM_${record.id}` },
  { title: '外网入口', key: 'wan' },
  { title: '内网目标', key: 'lan' },
  { title: '协议', dataIndex: 'protocol', width: 85 },
  { title: '归属账号', dataIndex: 'owner', width: 100 },
  { title: '台账状态', key: 'managed', width: 105 },
  { title: '启用', key: 'enabled', width: 70 },
  { title: '操作', key: 'actions', width: 115 },
]

const quotaCols = [
  { title: '归属账号', dataIndex: 'owner', width: 160 },
  { title: '配额使用情况', key: 'usage' },
  { title: '备注', dataIndex: 'comment' },
  { title: '操作', key: 'action', width: 110 },
]

const annCols = [
  { title: '标题', dataIndex: 'title', width: 220 },
  { title: '正文', dataIndex: 'content' },
  { title: '发布人', dataIndex: 'author', width: 100 },
  { title: '发布时间', key: 'created_at', width: 160 },
  { title: '操作', key: 'action', width: 120 },
]

function formatTs(t: any) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm:ss') : '—'
}

async function loadAll() {
  loading.value = true
  try {
    const rid = store.activeRouterId
    const [pm, q, an, st] = await Promise.all([
      rid ? api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/port-mappings`, undefined, true).catch(() => ({})) : Promise.resolve({}),
      api.get('/api/v1/portal/quotas', undefined, true).catch(() => []),
      api.get('/api/v1/portal/announcements', undefined, true).catch(() => []),
      api.get('/api/v1/portal/site', undefined, true).catch(() => ({})),
    ])
    rules.value = Array.isArray(pm?.rules) ? pm.rules : []
    conflicts.value = Array.isArray(pm?.conflicts) ? pm.conflicts : []
    summary.value = pm?.summary || {}
    quotas.value = Array.isArray(q) ? q : []
    announcements.value = Array.isArray(an) ? an : []
    if (st) {
      site.site_name = st.site_name || ''
      site.site_desc = st.site_desc || ''
      site.contact_info = st.contact_info || ''
      site.footer_text = st.footer_text || ''
    }
  } finally {
    loading.value = false
  }
}

async function reconcile() {
  if (!store.activeRouterId) {
    message.warning('请先选择路由器')
    return
  }
  reconciling.value = true
  try {
    const res = await api.post(`/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/port-mappings/reconcile`)
    message.success(`对账完成：同步 ${res?.live_rules ?? 0} 条实时规则，清理 ${res?.pruned ?? 0} 条过期记录`)
    await loadAll()
  } finally {
    reconciling.value = false
  }
}

function openQuotaModal(rec?: any) {
  editingQuotaOwner.value = rec?.owner || ''
  quotaForm.owner = rec?.owner || ''
  quotaForm.max_ports = rec?.max_ports ?? 20
  quotaForm.comment = rec?.comment || ''
  quotaModal.value = true
}

async function saveQuota() {
  await api.put('/api/v1/portal/quotas', { ...quotaForm })
  message.success('已保存配额设置')
  quotaModal.value = false
  await loadAll()
}

function openAnnModal(rec?: any) {
  editingAnnId.value = rec?.id ?? null
  annForm.title = rec?.title || ''
  annForm.content = rec?.content || ''
  annModal.value = true
}

async function saveAnn() {
  if (!annForm.title.trim()) {
    message.warning('请填写公告标题')
    return
  }
  if (editingAnnId.value) {
    await api.put(`/api/v1/portal/announcements/${editingAnnId.value}`, { ...annForm })
    message.success('公告已更新')
  } else {
    await api.post('/api/v1/portal/announcements', { ...annForm })
    message.success('公告已发布')
  }
  annModal.value = false
  await loadAll()
}

async function deleteAnn(id: number) {
  await api.del(`/api/v1/portal/announcements/${id}`)
  message.success('公告已删除')
  await loadAll()
}

async function saveSite() {
  await api.put('/api/v1/portal/site', { ...site })
  message.success('站点配置已保存')
}

function openDnatModal(rec?: any) {
  editingDnatId.value = rec?.id ?? null
  dnatForm.tagname = rec?.tagname || rec?.name || ''
  dnatForm.owner = rec?.owner && rec.owner !== 'router' ? rec.owner : 'admin'
  dnatForm.interface = rec?.interface || 'wan1'
  dnatForm.protocol = rec?.protocol || 'tcp'
  dnatForm.wan_port = rec?.wan_port || ''
  dnatForm.lan_addr = rec?.lan_addr || ''
  dnatForm.lan_port = rec?.lan_port || ''
  dnatForm.comment = rec?.comment || ''
  dnatForm.enabled = rec ? rec.enabled !== 'no' && rec.enabled !== false : true
  dnatForm.allow_conflict = false
  dnatModal.value = true
}

async function savePortRule() {
  if (!dnatForm.wan_port || !dnatForm.lan_addr || !dnatForm.lan_port) {
    message.warning('请完整填写外网端口、内网 IP 与内网端口')
    return
  }
  savingDnat.value = true
  const rid = encodeURIComponent(store.activeRouterId)
  try {
    if (editingDnatId.value) {
      await api.put(`/api/v1/ikuai/${rid}/port-mappings/${editingDnatId.value}`, { ...dnatForm }, { silent: true })
      message.success('端口映射已更新')
    } else {
      await api.post(`/api/v1/ikuai/${rid}/port-mappings`, { ...dnatForm }, { silent: true })
      message.success('受管端口映射已创建')
    }
    dnatModal.value = false
    await loadAll()
  } catch (e: any) {
    message.error(e?.message || '保存端口映射失败（若存在冲突可勾选 allow_conflict）')
  } finally {
    savingDnat.value = false
  }
}

async function togglePortRule(rec: any, enabled: boolean) {
  const rid = encodeURIComponent(store.activeRouterId)
  await api.patch(`/api/v1/ikuai/${rid}/port-mappings/${rec.id}`, { enabled })
  message.success(enabled ? '已启用端口映射' : '已停用端口映射')
  await loadAll()
}

async function deletePortRule(id: any) {
  const rid = encodeURIComponent(store.activeRouterId)
  await api.del(`/api/v1/ikuai/${rid}/port-mappings/${id}`)
  message.success('端口映射已删除')
  await loadAll()
}

watch(() => store.activeRouterId, loadAll)
onMounted(loadAll)
</script>
