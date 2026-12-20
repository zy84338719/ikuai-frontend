<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">安全与流控</h1>
        <p class="page-desc">ACL、MAC 过滤、应用过滤、域名黑名单、URL 过滤、连接数限制、终端标注与带宽策略</p>
      </div>
      <a-space>
        <a-input-search v-model:value="keyword" placeholder="筛选规则" size="small" style="width: 210px" allow-clear />
        <a-button size="small" @click="router.push('/routing?tab=objects-ip')">对象组管理</a-button>
        <a-button size="small" @click="loadRules">刷新</a-button>
        <a-button type="primary" size="small" @click="openAdd">+ 新增</a-button>
      </a-space>
    </div>

    <!-- Primary Pill Tabs matching orig-security.png -->
    <div class="pill-tabs">
      <div
        v-for="g in primaryGroups"
        :key="g.key"
        class="pill-tab"
        :class="{ active: activeGroup === g.key }"
        @click="selectGroup(g.key)"
      >
        <component :is="g.icon" />
        <span>{{ g.label }}</span>
      </div>
    </div>

    <!-- Secondary segmented pills for URL 过滤 (4 types) & 带宽控制 (IP/MAC) -->
    <div v-if="activeGroup === 'url'" class="pill-subtabs">
      <div
        v-for="st in urlSubTabs"
        :key="st.key"
        class="pill-subtab"
        :class="{ active: tab === st.key }"
        @click="tab = st.key"
      >
        {{ st.label }}
      </div>
    </div>

    <div v-if="activeGroup === 'qos'" class="pill-subtabs">
      <div
        v-for="st in qosSubTabs"
        :key="st.key"
        class="pill-subtab"
        :class="{ active: tab === st.key }"
        @click="tab = st.key"
      >
        {{ st.label }}
      </div>
    </div>

    <!-- Section Sub-Toolbar matching orig-security.png -->
    <div class="section-toolbar">
      <div class="section-toolbar-left">
        <span>{{ currentLabel }}</span>
        <span class="section-count-badge tabular-nums">{{ filteredRows.length }}</span>
      </div>
      <div v-if="tab === 'mac'" style="display: flex; align-items: center; gap: 10px">
        <span style="font-size: 12px; color: var(--ui-text-muted)">过滤模式：</span>
        <a-radio-group :value="macMode" button-style="solid" size="small" @change="onMacModeChange">
          <a-radio-button value="0">黑名单模式</a-radio-button>
          <a-radio-button value="1">白名单模式</a-radio-button>
        </a-radio-group>
      </div>
    </div>

    <!-- Clean single-layer flat table card matching orig-security.png -->
    <div class="flat-table-wrap">
      <a-table
        :dataSource="filteredRows"
        :columns="cols"
        row-key="id"
        size="small"
        :pagination="{ pageSize: 12 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'enabled'">
            <a-switch
              :checked="record.enabled === 'yes' || record.enabled === true"
              size="small"
              @change="(v: any) => toggleRule(record, Boolean(v))"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="4">
              <a-button size="small" type="text" @click="openEdit(record)">编辑</a-button>
              <a-popconfirm title="确认删除该规则？" @confirm="deleteRule(record.id)">
                <a-button size="small" type="text" danger>删除</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <a-modal v-model:open="modal" :title="editingId ? `编辑${currentLabel}规则` : `新增${currentLabel}规则`" @ok="saveRule">
      <a-form layout="vertical">
        <a-form-item label="名称 / 标签" required>
          <a-input v-model:value="form.tagname" placeholder="ASCII 标识，例如 rule_1" />
        </a-form-item>
        <a-form-item v-if="isUrlTab" label="源地址范围 (src_addr)">
          <a-input v-model:value="form.src_addr" placeholder="留空表示所有内网 IP，或填写 10.10.30.100" />
        </a-form-item>
        <a-form-item v-if="tab === 'url-black'" label="匹配 URL / 通配符" required>
          <a-input v-model:value="form.target" placeholder="例如 *.ads.example.com/*" />
        </a-form-item>
        <a-form-item v-else-if="tab === 'url-keywords'" label="URL 关键字" required>
          <a-input v-model:value="form.target" placeholder="例如 gambling 或 video" />
        </a-form-item>
        <template v-else-if="tab === 'url-redirect'">
          <a-form-item label="原始 URL (src_url)" required>
            <a-input v-model:value="form.src_url" placeholder="http://old.example.com/*" />
          </a-form-item>
          <a-form-item label="重定向目标 URL (dst_url)" required>
            <a-input v-model:value="form.dst_url" placeholder="http://new.example.com" />
          </a-form-item>
        </template>
        <template v-else-if="tab === 'url-replace'">
          <a-form-item label="原字符串 / 匹配串 (old_url)" required>
            <a-input v-model:value="form.old_url" placeholder="http://" />
          </a-form-item>
          <a-form-item label="替换字符串 (new_url)" required>
            <a-input v-model:value="form.new_url" placeholder="https://" />
          </a-form-item>
        </template>
        <a-form-item v-else :label="targetLabel" required>
          <a-input v-model:value="form.target" :placeholder="targetPlaceholder" />
        </a-form-item>

        <a-form-item v-if="tab === 'peerconn'" label="最大连接数">
          <a-input-number v-model:value="form.conn_num" :min="1" style="width: 100%" />
        </a-form-item>
        <a-form-item v-if="tab === 'qos-ip' || tab === 'qos-mac'" label="上行限速 (KB/s)">
          <a-input-number v-model:value="form.upload" :min="0" style="width: 100%" />
        </a-form-item>
        <a-form-item v-if="tab === 'acl'" label="动作">
          <a-select v-model:value="form.action">
            <a-select-option value="drop">拒绝 (drop)</a-select-option>
            <a-select-option value="accept">允许 (accept)</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="备注">
          <a-input v-model:value="form.comment" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  ApiOutlined,
  ClockCircleOutlined,
  CloudServerOutlined,
  DisconnectOutlined,
  GlobalOutlined,
  LinkOutlined,
  SafetyCertificateOutlined,
  TagOutlined,
} from '@ant-design/icons-vue'
import { api, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const router = useRouter()
const keyword = ref('')
const rows = ref<any[]>([])
const macMode = ref('0')
const modal = ref(false)
const editingId = ref<string | null>(null)
const editingRaw = ref<any>(null)

const form = reactive({
  tagname: '',
  target: '',
  src_addr: '',
  src_url: '',
  dst_url: '',
  old_url: '',
  new_url: '',
  conn_num: 200,
  upload: 5000,
  action: 'drop',
  comment: '',
})

const tabs = [
  { key: 'acl', label: 'ACL', group: 'acl', path: '/security/acl-rules' },
  { key: 'mac', label: 'MAC 过滤', group: 'mac', path: '/security/mac-rules' },
  { key: 'l7', label: '应用过滤', group: 'l7', path: '/security/app-protocols/professional/rules' },
  { key: 'domain', label: '域名黑名单', group: 'domain', path: '/security/domain-blacklist/rules' },
  { key: 'url-black', label: 'URL 黑名单', group: 'url', path: '/security/url-black/rules' },
  { key: 'url-keywords', label: 'URL 关键字', group: 'url', path: '/security/url-keywords/rules' },
  { key: 'url-redirect', label: 'URL 重定向', group: 'url', path: '/security/url-redirect/rules' },
  { key: 'url-replace', label: 'URL 内容替换', group: 'url', path: '/security/url-replace/rules' },
  { key: 'peerconn', label: '连接数限制', group: 'peerconn', path: '/security/peerconn/rules' },
  { key: 'terminals', label: '终端标注', group: 'terminals', path: '/security/terminals' },
  { key: 'qos-ip', label: 'IP 限速', group: 'qos', path: '/network/qos/ip' },
  { key: 'qos-mac', label: 'MAC 限速', group: 'qos', path: '/network/qos/mac' },
]

const primaryGroups = [
  { key: 'acl', label: 'ACL', defaultTab: 'acl', icon: SafetyCertificateOutlined },
  { key: 'mac', label: 'MAC 过滤', defaultTab: 'mac', icon: GlobalOutlined },
  { key: 'l7', label: '应用过滤', defaultTab: 'l7', icon: CloudServerOutlined },
  { key: 'domain', label: '域名黑名单', defaultTab: 'domain', icon: DisconnectOutlined },
  { key: 'url', label: 'URL 过滤', defaultTab: 'url-black', icon: LinkOutlined },
  { key: 'peerconn', label: '连接数限制', defaultTab: 'peerconn', icon: ApiOutlined },
  { key: 'terminals', label: '终端标注', defaultTab: 'terminals', icon: TagOutlined },
  { key: 'qos', label: '带宽控制', defaultTab: 'qos-ip', icon: ClockCircleOutlined },
]

const urlSubTabs = tabs.filter((t) => t.group === 'url')
const qosSubTabs = tabs.filter((t) => t.group === 'qos')

const tab = useTabQuery(
  tabs.map((t) => t.key),
  'acl',
  () => loadRules()
)

const activeGroup = computed(() => tabs.find((t) => t.key === tab.value)?.group || 'acl')

function selectGroup(gKey: string) {
  const grp = primaryGroups.find((g) => g.key === gKey)
  if (grp) tab.value = grp.defaultTab
}

const isUrlTab = computed(() => tab.value.startsWith('url-'))
const currentLabel = computed(() => tabs.find((t) => t.key === tab.value)?.label || '')
const currentPath = computed(() => tabs.find((t) => t.key === tab.value)?.path || '/security/acl-rules')

const targetLabel = computed(() => {
  if (tab.value === 'mac' || tab.value === 'terminals' || tab.value === 'qos-mac') return 'MAC 地址'
  if (tab.value === 'domain') return '域名'
  if (tab.value === 'l7') return '应用协议'
  return '目标 IP / 网段'
})

const targetPlaceholder = computed(() => {
  if (tab.value === 'mac' || tab.value === 'terminals' || tab.value === 'qos-mac') return 'aa:bb:cc:dd:ee:ff'
  if (tab.value === 'domain') return 'example.com'
  return '10.10.30.100'
})

const cols = computed(() => [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.name || '—' },
  { title: '目标 / 规则内容', customRender: ({ record }: any) => formatTarget(record) },
  { title: '参数 / 备注', customRender: ({ record }: any) => formatExtra(record) },
  { title: '状态', key: 'enabled', width: 90 },
  { title: '操作', key: 'action', width: 120 },
])

function formatTarget(r: any) {
  if (r.src_url || r.dst_url) return `${r.src_url || ''} → ${r.dst_url || ''}`
  if (r.old_url || r.new_url) return `${r.old_url || ''} ⇒ ${r.new_url || ''}`
  if (r.url) return Array.isArray(r.url) ? r.url.join(', ') : String(r.url)
  if (r.keyword) return Array.isArray(r.keyword) ? r.keyword.join(', ') : String(r.keyword)
  if (typeof r.mac === 'string') return r.mac
  if (r.target?.custom) return Array.isArray(r.target.custom) ? r.target.custom.join(', ') : r.target.custom
  if (r.src_addr?.custom) return Array.isArray(r.src_addr.custom) ? r.src_addr.custom.join(', ') : r.src_addr.custom
  if (r.domain) return r.domain
  if (r.app_proto?.custom) return Array.isArray(r.app_proto.custom) ? r.app_proto.custom.join(', ') : r.app_proto.custom
  return r.ip_addr || r.src_addr || r.dst_addr || '—'
}

function formatExtra(r: any) {
  const parts: string[] = []
  if (r.action) parts.push(`动作: ${r.action}`)
  if (r.conn_num) parts.push(`连接上限: ${r.conn_num}`)
  if (r.upload) parts.push(`上行: ${r.upload} KB/s`)
  if (r.comment) parts.push(r.comment)
  return parts.join(' · ') || '—'
}

const filteredRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return rows.value
  return rows.value.filter((r) => JSON.stringify(r).toLowerCase().includes(kw))
})

async function loadRules() {
  const rid = store.activeRouterId
  if (!rid) return
  const [list, mode] = await Promise.all([
    api.v4Get(rid, currentPath.value, { limit: 100 }, true).catch(() => []),
    tab.value === 'mac' ? api.v4Get(rid, '/security/mac-mode', undefined, true).catch(() => null) : Promise.resolve(null),
  ])
  rows.value = unwrapList(list).map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
  if (mode?.mode !== undefined) macMode.value = String(mode.mode)
}

async function onMacModeChange(e: any) {
  const val = e?.target?.value || '0'
  macMode.value = val
  await api.v4Put(store.activeRouterId, '/security/mac-mode', { mode: val })
  message.success('已切换 MAC 过滤模式')
}

function openAdd() {
  editingId.value = null
  editingRaw.value = null
  form.tagname = ''
  form.target = ''
  form.src_addr = ''
  form.src_url = ''
  form.dst_url = ''
  form.old_url = ''
  form.new_url = ''
  form.comment = ''
  modal.value = true
}

function firstCustom(v: any): string {
  if (!v) return ''
  if (typeof v === 'string') return v
  if (Array.isArray(v?.custom)) return v.custom.join(', ')
  if (typeof v?.custom === 'string') return v.custom
  return ''
}

function openEdit(rec: any) {
  editingId.value = String(rec.id)
  editingRaw.value = { ...rec }
  form.tagname = rec.tagname || rec.name || ''
  form.comment = rec.comment || ''
  form.src_addr = firstCustom(rec.src_addr)
  form.src_url = rec.src_url || ''
  form.dst_url = rec.dst_url || ''
  form.old_url = rec.old_url || ''
  form.new_url = rec.new_url || ''
  form.conn_num = Number(rec.conn_num || 200)
  form.upload = Number(rec.upload || 5000)
  form.action = rec.action || 'drop'
  form.target =
    rec.mac ||
    rec.domain ||
    firstCustom(rec.url) ||
    firstCustom(rec.keyword) ||
    firstCustom(rec.target) ||
    firstCustom(rec.app_proto) ||
    firstCustom(rec.src_addr) ||
    ''
  modal.value = true
}

async function saveRule() {
  const body: any = {
    ...(editingRaw.value || {}),
    enabled: editingRaw.value?.enabled || 'yes',
    tagname: form.tagname,
    comment: form.comment,
  }
  if (tab.value === 'url-black') {
    body.src_addr = { custom: form.src_addr, object: [] }
    body.url = { custom: form.target, object: [] }
  } else if (tab.value === 'url-keywords') {
    body.src_addr = { custom: form.src_addr, object: [] }
    body.keyword = { custom: form.target, object: [] }
  } else if (tab.value === 'url-redirect') {
    body.src_addr = { custom: form.src_addr, object: [] }
    body.src_url = form.src_url
    body.dst_url = form.dst_url
  } else if (tab.value === 'url-replace') {
    body.src_addr = { custom: form.src_addr, object: [] }
    body.old_url = form.old_url
    body.new_url = form.new_url
  } else if (tab.value === 'mac' || tab.value === 'terminals') {
    body.mac = form.target
  } else if (tab.value === 'qos-mac' || tab.value === 'qos-ip') {
    body.target = { custom: form.target, object: [] }
    body.interface = editingRaw.value?.interface || 'wan1'
    body.upload = String(form.upload)
    body.download = editingRaw.value?.download || '0'
  } else if (tab.value === 'domain') {
    body.domain = form.target
  } else if (tab.value === 'peerconn') {
    body.src_addr = { custom: form.target, object: [] }
    body.conn_num = String(form.conn_num)
  } else if (tab.value === 'acl') {
    body.action = form.action
    body.protocol = editingRaw.value?.protocol || 'tcp+udp'
    body.dir = editingRaw.value?.dir || 'forward'
    body.src_addr = { custom: form.target, object: [] }
    body.dst_addr = editingRaw.value?.dst_addr || { custom: '', object: [] }
    body.dst_port = editingRaw.value?.dst_port || { custom: '', object: [] }
  } else {
    body.app_proto = { custom: form.target, object: [] }
  }
  if (editingId.value) {
    await api.v4Put(store.activeRouterId, `${currentPath.value}/${editingId.value}`, body, store.dryRun)
    message.success(store.dryRun ? '规则编辑演练完成' : '规则已更新')
  } else {
    await api.v4Post(store.activeRouterId, currentPath.value, body, store.dryRun)
    message.success(store.dryRun ? '规则创建演练完成' : '已创建规则')
  }
  modal.value = false
  loadRules()
}

async function toggleRule(rec: any, enabled: boolean) {
  await api.v4Patch(store.activeRouterId, `${currentPath.value}/${rec.id}`, { enabled: enabled ? 'yes' : 'no' })
  message.success(enabled ? '已启用' : '已停用')
  loadRules()
}

async function deleteRule(id: any) {
  await api.v4Delete(store.activeRouterId, `${currentPath.value}/${id}`)
  message.success('已删除规则')
  loadRules()
}

watch(() => store.activeRouterId, loadRules)
onMounted(() => {
  document.title = '安全与流控 · iKuai 路由器管理'
  loadRules()
})
</script>
