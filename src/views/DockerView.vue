<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">Docker 容器</h1>
        <p class="page-desc">
          对接爱快 4.0 原生 Docker 编排 API（支持直连与跨网 Agent），无需挂 docker.sock 或 SSH，就地更新不脱离爱快编排层
        </p>
      </div>
      <a-space wrap>
        <a-button @click="openServerSettings">服务设置 / 加速源</a-button>
        <a-button :loading="checkingUpdates" @click="checkUpdates">检测镜像更新</a-button>
        <a-button @click="openCreateContainer">新建容器</a-button>
        <a-button @click="openPullImage">拉取镜像</a-button>
        <a-button type="primary" :loading="loading" @click="loadAll">刷新</a-button>
      </a-space>
    </div>

    <a-alert
      v-if="errorMsg"
      type="warning"
      show-icon
      :message="errorMsg"
      description="爱快 4.0 Docker 通过根路径 /Action/login 会话鉴权；请确认已在「设置 → 路由器」中为当前路由器填写了 Web 管理账号与密码。"
      style="margin-bottom: 12px"
    >
      <template #action>
        <a-button size="small" @click="router.push('/settings?tab=routers')">前往配置凭据</a-button>
      </template>
    </a-alert>

    <!-- Docker Overview KPI Grid -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">容器数量</div>
        <div class="stat-value tabular-nums">
          {{ containers.length }}
          <span style="font-size: 13px; font-weight: 400; color: #16a34a">（运行中 {{ runningContainers }}）</span>
        </div>
        <div class="stat-hint">
          Docker {{ dockerOverview.docker_version || overviewData.docker_version || '—' }}
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-label">本地镜像</div>
        <div class="stat-value tabular-nums">{{ images.length }}</div>
        <div class="stat-hint">Docker 网络 {{ networks.length }} 个 · Compose {{ composes.length }} 个项目</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Docker 服务状态</div>
        <div class="stat-value" style="font-size: 20px">
          <a-badge :status="serverEnabled ? 'success' : 'default'" />
          {{ serverEnabled ? '运行中' : '已停止' }}
        </div>
        <div class="stat-hint">
          <a-switch
            :checked="serverEnabled"
            checked-children="开"
            un-checked-children="关"
            size="small"
            :loading="acting === 'server-power'"
            @change="toggleServerPower"
          />
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-label">更新检测结果</div>
        <div class="stat-value tabular-nums" :style="{ color: updatableCount > 0 ? '#d97706' : '#16a34a' }">
          {{ hasChecked ? (updatableCount > 0 ? `${updatableCount} 可更新` : '全部最新') : '未检测' }}
        </div>
        <div class="stat-hint">按上游 amd64 digest 与语义版本线比对</div>
      </div>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadAll">
        <!-- Containers -->
        <a-tab-pane key="containers" tab="容器管理">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px">
            <a-input-search
              v-model:value="ctrKeyword"
              placeholder="搜索容器名 / 镜像 / IP"
              style="width: 260px"
              size="small"
              allow-clear
            />
            <span style="font-size: 12px; color: var(--app-muted)">
              共 {{ filteredContainers.length }} 个容器
            </span>
          </div>

          <a-table :dataSource="filteredContainers" :columns="ctrCols" :row-key="(r: any) => r.id || r.name" size="small" :pagination="{ pageSize: 12 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'status'">
                <a-tag :color="record.state === 'running' ? 'green' : record.state === 'paused' ? 'orange' : 'default'">
                  {{ record.state === 'running' ? '运行中' : record.state || '未知' }}
                </a-tag>
                <div style="font-size: 11px; color: var(--app-muted)">{{ record.status }}</div>
              </template>
              <template v-else-if="column.key === 'image'">
                <code>{{ record.image }}</code>
                <a-tag
                  v-if="updateMap[record.name]?.update_status === 'update_available'"
                  color="orange"
                  style="margin-left: 6px"
                >
                  {{ updateMap[record.name]?.suggested_tag ? `可升 ${updateMap[record.name].suggested_tag}` : '有新版本' }}
                </a-tag>
                <a-tag
                  v-else-if="updateMap[record.name]?.update_status === 'up_to_date'"
                  color="green"
                  style="margin-left: 6px"
                >
                  已是最新
                </a-tag>
              </template>
              <template v-else-if="column.key === 'net'">
                <div>{{ record.ipaddr || '—' }}</div>
                <div style="font-size: 11px; color: var(--app-muted)">{{ record.interface || '—' }}</div>
              </template>
              <template v-else-if="column.key === 'usage'">
                <div class="tabular-nums">
                  CPU {{ record.cpu_used || '0%' }} · 内存 {{ record.memused ? formatBytes(record.memused) : '—' }}
                </div>
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-space wrap>
                  <a-button
                    v-if="record.state !== 'running'"
                    size="small"
                    type="primary"
                    @click="ctrAction(record.id, 'up')"
                  >
                    启动
                  </a-button>
                  <a-button v-else size="small" @click="ctrAction(record.id, 'down')">停止</a-button>
                  <a-button size="small" @click="ctrAction(record.id, 'restart')">重启</a-button>
                  <a-button size="small" @click="openLogs(record)">日志</a-button>
                  <a-button size="small" @click="openEditContainer(record)">配置</a-button>
                  <a-popconfirm title="确认删除该容器（挂载数据不会丢失）？" @confirm="ctrAction(record.id, 'del')">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- Images -->
        <a-tab-pane key="images" tab="镜像仓库">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px">
            <a-input-search
              v-model:value="searchKw"
              placeholder="在线搜索镜像库（如 lucky / nginx）"
              enter-button="在线搜索"
              style="max-width: 420px"
              size="small"
              :loading="searching"
              @search="runImageSearch"
            />
            <a-button size="small" type="primary" @click="openPullImage">手动拉取镜像</a-button>
          </div>

          <div v-if="searchResults.length > 0" style="margin-bottom: 18px">
            <h4 style="margin: 4px 0 8px">在线搜索结果（{{ searchResults.length }}）</h4>
            <a-table :dataSource="searchResults" :columns="searchCols" row-key="id" size="small" :pagination="false">
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'repo'">
                  <strong>{{ record.repository_name || `${record.namespace}/${record.name}` }}</strong>
                </template>
                <template v-else-if="column.key === 'pull'">
                  <a-button size="small" type="primary" @click="pullFromSearch(record)">选版本拉取</a-button>
                </template>
              </template>
            </a-table>
          </div>

          <h4 style="margin: 4px 0 8px">本地镜像（{{ images.length }}）</h4>
          <a-table :dataSource="images" :columns="imgCols" :row-key="(r: any) => r.id || `${r.name}:${r.tag}`" size="small" :pagination="{ pageSize: 12 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'name'">
                <code>{{ record.name }}:{{ record.tag }}</code>
              </template>
              <template v-else-if="column.key === 'size'">
                <span class="tabular-nums">{{ formatBytes(record.size) }}</span>
              </template>
              <template v-else-if="column.key === 'usage'">
                <a-tag :color="Number(record.container_count || 0) > 0 ? 'blue' : 'default'">
                  {{ Number(record.container_count || 0) }} 个容器
                </a-tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-popconfirm title="确认删除该本地镜像？" @confirm="deleteImage(record)">
                  <a-button size="small" danger>删除</a-button>
                </a-popconfirm>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- Networks -->
        <a-tab-pane key="networks" tab="网络管理">
          <div style="display: flex; justify-content: flex-end; margin-bottom: 10px">
            <a-button size="small" type="primary" @click="netModal = true">新建 Docker 网络</a-button>
          </div>
          <a-table :dataSource="networks" :columns="netCols" row-key="id" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'containers'">
                <a-tag v-for="cn in (Array.isArray(record.containers) ? record.containers : [])" :key="cn" color="blue">
                  {{ cn }}
                </a-tag>
                <span v-if="!Array.isArray(record.containers) || record.containers.length === 0" style="color: var(--app-muted)">无</span>
              </template>
              <template v-else-if="column.key === 'action'">
                <a-popconfirm title="确认删除该 Docker 网络？" @confirm="deleteNetwork(record.id)">
                  <a-button size="small" danger>删除</a-button>
                </a-popconfirm>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- Compose -->
        <a-tab-pane key="compose" tab="Compose 编排">
          <a-table :dataSource="composes" :columns="composeCols" :row-key="(r: any) => r.id || r.name" size="small" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'actions'">
                <a-space>
                  <a-button size="small" @click="composeAction(record.id, 'up')">启动</a-button>
                  <a-button size="small" @click="composeAction(record.id, 'down')">停止</a-button>
                  <a-button size="small" @click="composeAction(record.id, 'restart')">重启</a-button>
                  <a-button size="small" @click="openComposeLogs(record)">日志</a-button>
                  <a-popconfirm title="确认清理该 Compose 项目？" @confirm="composeAction(record.id, 'clean')">
                    <a-button size="small" danger>清理</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </a-tab-pane>
      </a-tabs>
    </div>

    <!-- Create / Edit Container Modal -->
    <a-modal v-model:open="ctrModal" :title="editingCtrId ? '编辑容器配置（就地更新，不脱离编排层）' : '新建 Docker 容器'" width="640px" @ok="saveContainer">
      <a-form layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="容器名称" required><a-input v-model:value="ctrForm.name" :disabled="Boolean(editingCtrId)" /></a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="镜像名称（不含 tag）" required><a-input v-model:value="ctrForm.image" placeholder="gdy666/lucky" /></a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="8">
            <a-form-item label="镜像 Tag" required><a-input v-model:value="ctrForm.tag" placeholder="latest" /></a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="Docker 网络"><a-input v-model:value="ctrForm.interface" placeholder="doc_docker" /></a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="固定 IPv4（可选）"><a-input v-model:value="ctrForm.ipaddr" placeholder="留空自动分配" /></a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="端口映射（宿主:容器/协议，逗号分隔）">
          <a-input v-model:value="ctrForm.ports" placeholder="8080:80/tcp,443:443/tcp" />
        </a-form-item>
        <a-form-item label="目录挂载（源:目标，逗号分隔）">
          <a-input v-model:value="ctrForm.mounts" placeholder="/docker/ikuai/lucky:/goodluck" />
        </a-form-item>
        <a-form-item label="环境变量（K=V，逗号分隔）">
          <a-input v-model:value="ctrForm.env" placeholder="TZ=Asia/Shanghai" />
        </a-form-item>
        <a-form-item label="启动命令 cmd（可选）">
          <a-input v-model:value="ctrForm.cmd" placeholder="留空使用镜像默认 entrypoint" />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="开机自启">
              <a-switch :checked="ctrForm.auto_start === 1" @change="(v: any) => (ctrForm.auto_start = v ? 1 : 0)" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="备注"><a-input v-model:value="ctrForm.comment" /></a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>

    <!-- Pull Image Modal -->
    <a-modal v-model:open="pullModal" title="拉取 Docker 镜像" @ok="submitPull">
      <a-form layout="vertical">
        <a-form-item label="镜像全名（namespace/name 或 name）" required>
          <a-input v-model:value="pullForm.image" placeholder="gdy666/lucky" />
        </a-form-item>
        <a-form-item label="版本 Tag" required>
          <a-auto-complete v-model:value="pullForm.tag" :options="availableTags.map((t) => ({ value: t }))" placeholder="latest" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- Create Network Modal -->
    <a-modal v-model:open="netModal" title="新建 Docker 网络" @ok="saveNetwork">
      <a-form layout="vertical">
        <a-form-item label="网络名称" required><a-input v-model:value="netForm.name" placeholder="app-net" /></a-form-item>
        <a-row :gutter="12">
          <a-col :span="12"><a-form-item label="IPv4 子网"><a-input v-model:value="netForm.subnet" placeholder="192.168.50.0/24" /></a-form-item></a-col>
          <a-col :span="12"><a-form-item label="IPv4 网关"><a-input v-model:value="netForm.gateway" placeholder="192.168.50.1" /></a-form-item></a-col>
        </a-row>
        <a-form-item label="备注"><a-input v-model:value="netForm.comment" /></a-form-item>
      </a-form>
    </a-modal>

    <!-- Docker Server Settings Modal -->
    <a-modal v-model:open="serverModal" title="Docker 服务设置与镜像加速源" @ok="saveServerSettings">
      <a-form layout="vertical">
        <a-form-item label="工作磁盘 (workdisk)" required>
          <a-select v-model:value="serverForm.workdisk">
            <a-select-option v-for="d in serverDisks" :key="d.f_name" :value="d.f_name">
              {{ d.f_name }} ({{ formatBytes(d.st_size) }})
            </a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="镜像加速源 mirrors（多个用英文逗号分隔）">
          <a-textarea v-model:value="serverForm.mirrors" :rows="3" placeholder="https://docker.1ms.run,https://docker.m.daocloud.io" />
        </a-form-item>
        <a-form-item label="开机自动启动 Docker">
          <a-switch :checked="serverForm.autostart === 1" @change="(v: any) => (serverForm.autostart = v ? 1 : 0)" />
        </a-form-item>
        <a-form-item label="备注">
          <a-input v-model:value="serverForm.comment" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- Logs Modal -->
    <a-modal v-model:open="logModal" :title="logTitle" :footer="null" width="780px">
      <pre style="max-height: 60vh; overflow: auto; background: #0f172a; color: #e2e8f0; padding: 14px; border-radius: 8px; font-size: 12px">{{ logContent }}</pre>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api, formatBytes } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const router = useRouter()
const tab = useTabQuery(['containers', 'images', 'networks', 'compose', 'updates', 'server'], 'containers')
const loading = ref(false)
const acting = ref('')
const checkingUpdates = ref(false)
const errorMsg = ref('')

const serverModal = ref(false)
const serverDisks = ref<any[]>([])
const serverForm = reactive({ workdisk: '', mirrors: '', autostart: 1, enabled: 'yes', comment: '' })

const overviewData = ref<any>({})
const dockerOverview = ref<any>({})
const containers = ref<any[]>([])
const images = ref<any[]>([])
const networks = ref<any[]>([])
const composes = ref<any[]>([])
const updateItems = ref<any[]>([])
const hasChecked = ref(false)

const ctrKeyword = ref('')
const searchKw = ref('')
const searching = ref(false)
const searchResults = ref<any[]>([])

const ctrModal = ref(false)
const editingCtrId = ref('')
const ctrForm = reactive({
  name: '',
  image: '',
  tag: 'latest',
  interface: 'doc_docker',
  ipaddr: '',
  ports: '',
  mounts: '',
  env: '',
  cmd: '',
  comment: '',
  auto_start: 1,
  memory: 0,
  file_size: 1048576,
  file_num: 1,
  cpushares: 0,
  enabled: 'yes',
})

const pullModal = ref(false)
const pullForm = reactive({ image: '', tag: 'latest' })
const availableTags = ref<string[]>([])

const netModal = ref(false)
const netForm = reactive({ name: '', subnet: '', gateway: '', comment: '' })

const logModal = ref(false)
const logTitle = ref('容器日志')
const logContent = ref('')

const overviewInner = computed(() => overviewData.value?.results || overviewData.value?.data || overviewData.value || {})
const serverEnabled = computed(() => {
  const d = overviewInner.value
  if (d?.status !== undefined) return String(d.status) === "1" || d.status === 'running' || d.status === true
  return containers.value.length > 0 || images.value.length > 0
})
const runningContainers = computed(() => containers.value.filter((c) => c.state === 'running').length)
const updateMap = computed(() => {
  const m: Record<string, any> = {}
  for (const it of updateItems.value) m[it.container_name] = it
  return m
})
const updatableCount = computed(() => updateItems.value.filter((i) => i.update_status === 'update_available').length)

const filteredContainers = computed(() => {
  const kw = ctrKeyword.value.trim().toLowerCase()
  if (!kw) return containers.value
  return containers.value.filter((c) =>
    [c.name, c.image, c.ipaddr, c.interface, c.comment].some((v) => String(v || '').toLowerCase().includes(kw))
  )
})

const ctrCols = [
  { title: '容器名称', dataIndex: 'name', width: 150 },
  { title: '镜像 / 版本状态', key: 'image' },
  { title: '状态', key: 'status', width: 130 },
  { title: '网络 / IP', key: 'net', width: 140 },
  { title: '资源占用', key: 'usage', width: 170 },
  { title: '操作', key: 'actions', width: 280 },
]

const imgCols = [
  { title: '镜像名称:Tag', key: 'name' },
  { title: '大小', key: 'size', width: 110 },
  { title: '占用状态', key: 'usage', width: 110 },
  { title: '操作', key: 'action', width: 90 },
]

const searchCols = [
  { title: '镜像仓库', key: 'repo' },
  { title: '简介', dataIndex: 'description' },
  { title: '下载量', dataIndex: 'pull_count', width: 100 },
  { title: '操作', key: 'pull', width: 120 },
]

const netCols = [
  { title: '网络名称', dataIndex: 'name' },
  { title: 'IPv4 子网', dataIndex: 'subnet' },
  { title: '网关', dataIndex: 'gateway' },
  { title: '成员容器', key: 'containers' },
  { title: '操作', key: 'action', width: 90 },
]

const composeCols = [
  { title: 'ID', dataIndex: 'id', width: 70 },
  { title: '项目名称', dataIndex: 'name' },
  { title: '状态', dataIndex: 'status', width: 120 },
  { title: '操作', key: 'actions', width: 260 },
]

function unwrapList(res: any): any[] {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.results?.data)) return res.results.data
  return []
}

function dkrBase() {
  return `/api/v1/ikuai/${encodeURIComponent(store.activeRouterId)}/docker`
}

async function loadAll() {
  if (!store.activeRouterId) return
  loading.value = true
  try {
    const base = dkrBase()
    const [ov, ctrs, imgs, nets, cps] = await Promise.all([
      api.get(`${base}/overview`, undefined, true),
      api.get(`${base}/containers`, undefined, true).catch(() => ({})),
      api.get(`${base}/images`, undefined, true).catch(() => ({})),
      api.get(`${base}/networks`, undefined, true).catch(() => ({})),
      api.get(`${base}/compose`, undefined, true).catch(() => ({})),
    ])
    if (ov && Object.keys(ov).length > 0) {
      overviewData.value = ov
      dockerOverview.value = overviewInner.value
    }
    containers.value = unwrapList(ctrs)
    images.value = unwrapList(imgs)
    networks.value = unwrapList(nets)
    composes.value = unwrapList(cps)
    errorMsg.value = ''
  } catch (e: any) {
    errorMsg.value = e?.message || '无法读取爱快 Docker 状态，请检查路由器 Web 凭据配置'
  } finally {
    loading.value = false
  }
}

async function openServerSettings() {
  const res = await api.get(`${dkrBase()}/server`)
  const row = unwrapList(res?.settings)[0] || {}
  serverDisks.value = unwrapList(res?.disks?.disks ? res.disks : res?.disks)
  serverForm.workdisk = row.workdisk || serverDisks.value[0]?.f_name || 'disk'
  serverForm.mirrors = row.mirrors || ''
  serverForm.autostart = Number(row.autostart ?? 1)
  serverForm.enabled = row.enabled || 'yes'
  serverForm.comment = row.comment || ''
  serverModal.value = true
}

async function saveServerSettings() {
  await api.put(`${dkrBase()}/server`, { ...serverForm })
  message.success('已保存 Docker 服务设置')
  serverModal.value = false
  loadAll()
}

async function toggleServerPower(checked: boolean) {
  acting.value = 'server-power'
  try {
    await api.post(`${dkrBase()}/server/power`, { action: checked ? 'up' : 'down' })
    message.success(checked ? '已启动 Docker 服务' : '已停止 Docker 服务')
    await loadAll()
  } finally {
    acting.value = ''
  }
}

async function ctrAction(id: string, action: string) {
  await api.post(`${dkrBase()}/containers/${encodeURIComponent(id)}/${action}`)
  message.success(`容器操作 ${action} 已下发`)
  setTimeout(loadAll, 600)
}

async function openLogs(rec: any) {
  logTitle.value = `容器日志：${rec.name}`
  logContent.value = '加载中...'
  logModal.value = true
  const res = await api.get(`${dkrBase()}/containers/${encodeURIComponent(rec.id)}/logs`, { minutes: 30 })
  logContent.value = typeof res === 'string' ? res : res?.logs || res?.data || JSON.stringify(res, null, 2)
}

function openCreateContainer() {
  editingCtrId.value = ''
  Object.assign(ctrForm, {
    name: '',
    image: '',
    tag: 'latest',
    interface: networks.value[0]?.name || 'doc_docker',
    ipaddr: '',
    ports: '',
    mounts: '',
    env: '',
    cmd: '',
    comment: '',
    auto_start: 1,
    memory: 0,
    file_size: 1048576,
    file_num: 1,
    cpushares: 0,
    enabled: 'yes',
  })
  ctrModal.value = true
}

async function openEditContainer(rec: any) {
  editingCtrId.value = rec.id
  try {
    const detail = await api.get(`${dkrBase()}/containers/${encodeURIComponent(rec.id)}`)
    const raw = detail?.inspect?.inspect?.[0] || detail?.inspect?.results?.inspect?.[0] || {}
    const imgFull = String(raw.image || rec.image || '')
    const [imgRepo, imgTag] = imgFull.includes(':') ? imgFull.split(':') : [imgFull, 'latest']
    const mountsStr = Array.isArray(raw.mounts)
      ? raw.mounts.map((m: any) => `${m.Source}:${m.Destination}`).join(',')
      : rec.mounts || ''
    const envStr = Array.isArray(raw.env) ? raw.env.filter((e: string) => !e.startsWith('PATH=')).join(',') : rec.env || ''
    const cmdStr = Array.isArray(raw.cmd) ? raw.cmd.join(' ') : rec.cmd || ''
    Object.assign(ctrForm, {
      name: raw.name || rec.name || '',
      image: imgRepo,
      tag: imgTag || 'latest',
      interface: raw.interface || rec.interface || 'doc_docker',
      ipaddr: rec.ipaddr || '',
      ports: '',
      mounts: mountsStr,
      env: envStr,
      cmd: cmdStr,
      comment: rec.comment || '',
      auto_start: Number(raw.auto_start ?? rec.auto_start ?? 1),
      memory: Number(raw.memory ?? rec.memory ?? 0),
      file_size: Number(raw.file_size ?? 1048576),
      file_num: Number(raw.file_num ?? 1),
      cpushares: Number(raw.cpushares ?? 0),
      enabled: 'yes',
    })
  } catch {
    Object.assign(ctrForm, { name: rec.name, image: rec.image, tag: 'latest', interface: rec.interface || 'doc_docker' })
  }
  ctrModal.value = true
}

async function saveContainer() {
  if (!ctrForm.name.trim() || !ctrForm.image.trim()) {
    message.warning('请填写容器名称与镜像名称')
    return
  }
  if (editingCtrId.value) {
    await api.put(`${dkrBase()}/containers/${encodeURIComponent(editingCtrId.value)}`, { ...ctrForm })
    message.success('已提交就地更新请求')
  } else {
    await api.post(`${dkrBase()}/containers`, { ...ctrForm })
    message.success('已提交新建容器请求')
  }
  ctrModal.value = false
  setTimeout(loadAll, 800)
}

async function checkUpdates() {
  checkingUpdates.value = true
  try {
    const res = await api.post(`${dkrBase()}/check-updates`)
    updateItems.value = Array.isArray(res?.items) ? res.items : []
    hasChecked.value = true
    message.success(res?.updatable_count > 0 ? `检测到 ${res.updatable_count} 个容器可更新镜像` : '全部容器均已是最新')
  } finally {
    checkingUpdates.value = false
  }
}

function openPullImage() {
  pullForm.image = ''
  pullForm.tag = 'latest'
  availableTags.value = []
  pullModal.value = true
}

async function pullFromSearch(rec: any) {
  const repo = rec.repository_name || `${rec.namespace}/${rec.name}`
  pullForm.image = repo
  pullForm.tag = 'latest'
  availableTags.value = []
  pullModal.value = true
  try {
    const res = await api.get(`${dkrBase()}/images/tags`, { image: repo })
    const arr: string[] = Array.isArray(res?.tag_list)
      ? res.tag_list
      : unwrapList(res).map((t: any) => t.name || t.tag).filter(Boolean)
    availableTags.value = arr
    if (availableTags.value.length > 0 && !availableTags.value.includes('latest')) {
      pullForm.tag = availableTags.value[0]
    }
  } catch {}
}

async function submitPull() {
  if (!pullForm.image.trim()) {
    message.warning('请输入镜像名')
    return
  }
  try {
    await api.post(`${dkrBase()}/images/pull`, { image: pullForm.image.trim(), tag: pullForm.tag || 'latest' })
    message.success(`已开始后台拉取 ${pullForm.image}:${pullForm.tag || 'latest'}`)
    pullModal.value = false
  } catch {}
}

async function deleteImage(rec: any) {
  const [ns, n] = String(rec.name || '').includes('/') ? String(rec.name).split('/') : ['library', rec.name]
  try {
    await api.post(`${dkrBase()}/images/delete`, {
      id: rec.id,
      namespace: ns,
      name: n,
      tag: rec.tag,
    })
    message.success('已删除镜像')
    loadAll()
  } catch {}
}

async function runImageSearch() {
  if (!searchKw.value.trim()) return
  searching.value = true
  try {
    const res = await api.get(`${dkrBase()}/images/search`, { keyword: searchKw.value.trim() })
    const list = Array.isArray(res?.image?.list) ? res.image.list : unwrapList(res)
    searchResults.value = list.map((x: any) => ({ ...x, id: x.id || x.repository_name || `${x.namespace}/${x.name}` }))
  } finally {
    searching.value = false
  }
}

async function saveNetwork() {
  if (!netForm.name.trim()) {
    message.warning('请填写网络名称')
    return
  }
  try {
    await api.post(`${dkrBase()}/networks`, { ...netForm })
    message.success('已创建 Docker 网络')
    netModal.value = false
    loadAll()
  } catch {}
}

async function deleteNetwork(id: string) {
  try {
    await api.del(`${dkrBase()}/networks/${encodeURIComponent(id)}`)
    message.success('已删除 Docker 网络')
    loadAll()
  } catch {}
}

async function composeAction(id: any, action: string) {
  try {
    await api.post(`${dkrBase()}/compose/${encodeURIComponent(id)}/${action}`)
    message.success(`Compose 操作 ${action} 已下发`)
    loadAll()
  } catch {}
}

async function openComposeLogs(rec: any) {
  logTitle.value = `Compose 日志：${rec.name || rec.id}`
  logContent.value = '加载中...'
  logModal.value = true
  const res = await api.get(`${dkrBase()}/compose/${encodeURIComponent(rec.id)}/logs`)
  logContent.value = typeof res === 'string' ? res : res?.logs || res?.data || JSON.stringify(res, null, 2)
}

watch(() => store.activeRouterId, loadAll)
onMounted(loadAll)
</script>
