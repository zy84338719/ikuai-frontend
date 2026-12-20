<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">路由与策略</h1>
        <p class="page-desc">静态路由、多线路分流与负载均衡、上下行分离与全部 7 类可复用对象管理</p>
      </div>
      <a-space>
        <a-input-search v-model:value="keyword" placeholder="筛选规则" size="small" style="width: 210px" allow-clear />
        <a-button size="small" @click="loadTab">刷新</a-button>
        <a-button type="primary" size="small" @click="openAdd">+ 新增</a-button>
      </a-space>
    </div>

    <!-- Primary Pill Tabs matching orig-routing.png (7 pills, zero overflow!) -->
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

    <!-- Secondary segmented pills for all 7 Object Groups -->
    <div v-if="activeGroup === 'objects'" class="pill-subtabs">
      <div
        v-for="st in objectSubTabs"
        :key="st.key"
        class="pill-subtab"
        :class="{ active: tab === st.key }"
        @click="tab = st.key"
      >
        {{ st.label }}
      </div>
    </div>

    <!-- Section Sub-Toolbar matching orig-routing.png -->
    <div class="section-toolbar">
      <div class="section-toolbar-left">
        <span>{{ currentLabel }}</span>
        <span class="section-count-badge tabular-nums">{{ filteredRows.length }}</span>
      </div>
    </div>

    <!-- Clean single-layer flat table card matching orig-routing.png -->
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
            <a-tag v-if="currentTabObj.refType" color="blue" style="margin: 0">
              引用 {{ countObjectRefs(record) }}
            </a-tag>
            <a-switch
              v-else
              :checked="record.enabled === 'yes' || record.enabled === true"
              size="small"
              @change="(v: any) => toggleRule(record, Boolean(v))"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-if="currentTabObj.refType" size="small" @click="openRefs(record)">引用检查</a-button>
              <a-button v-else size="small" type="text" @click="openEdit(record)">编辑</a-button>
              <a-popconfirm title="确认删除该条目？" @confirm="deleteRule(record.id)">
                <a-button size="small" type="text" danger>删除</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </div>

    <!-- Add / Edit Modal -->
    <a-modal v-model:open="modal" :title="editingId ? `编辑${currentLabel}` : `新增${currentLabel}`" @ok="saveRule">
      <a-form layout="vertical">
        <a-form-item label="名称 (tagname / 分组名)" required><a-input v-model:value="form.tagname" /></a-form-item>

        <template v-if="tab === 'static'">
          <a-form-item label="目的网段" required><a-input v-model:value="form.dst_addr" placeholder="10.20.0.0" /></a-form-item>
          <a-form-item label="子网掩码" required><a-input v-model:value="form.netmask" placeholder="255.255.255.0" /></a-form-item>
          <a-form-item label="下一跳网关" required><a-input v-model:value="form.gateway" placeholder="10.10.30.1" /></a-form-item>
          <a-form-item label="出接口"><a-input v-model:value="form.interface" placeholder="lan1" /></a-form-item>
        </template>
        <template v-else-if="currentTabObj.refType">
          <a-form-item :label="objectValueLabel" required>
            <a-input v-model:value="form.values" :placeholder="objectValuePlaceholder" />
          </a-form-item>
          <a-form-item v-if="tab === 'objects-time'" label="适用星期">
            <a-select v-model:value="form.week" mode="multiple" placeholder="留空表示每天">
              <a-select-option value="mon">周一</a-select-option>
              <a-select-option value="tue">周二</a-select-option>
              <a-select-option value="wed">周三</a-select-option>
              <a-select-option value="thu">周四</a-select-option>
              <a-select-option value="fri">周五</a-select-option>
              <a-select-option value="sat">周六</a-select-option>
              <a-select-option value="sun">周日</a-select-option>
            </a-select>
          </a-form-item>
        </template>
        <template v-else>
          <a-form-item label="源地址 / 匹配内容"><a-input v-model:value="form.src" /></a-form-item>
          <a-form-item label="出口接口 (interface)"><a-input v-model:value="form.interface" placeholder="wan1" /></a-form-item>
        </template>
        <a-form-item label="备注"><a-input v-model:value="form.comment" /></a-form-item>
      </a-form>
    </a-modal>

    <!-- Object Reverse-Reference Lookup Modal -->
    <a-modal
      v-model:open="refModalOpen"
      :title="`对象引用反查 · ${refModalTitle}`"
      :footer="null"
      width="640px"
    >
      <a-spin :spinning="refLoading">
        <div v-if="matchedRefs.length === 0" style="padding: 16px 0; text-align: center; color: var(--ui-text-muted)">
          未检测到其它规则引用此对象分组，可安全编辑或删除。
        </div>
        <div v-else style="display: flex; flex-direction: column; gap: 8px">
          <div
            v-for="(item, idx) in matchedRefs"
            :key="idx"
            class="overview-pill-row"
            style="border-radius: 10px"
          >
            <div>
              <div style="font-weight: 600; font-size: 13px; color: var(--ui-text-highlighted)">
                {{ refRuleName(item) }}
              </div>
              <div style="font-size: 12px; color: var(--ui-text-muted)">
                模块：{{ refModuleLabel(item.module || item.type || '') }}
                <span v-if="item.comment"> · {{ item.comment }}</span>
              </div>
            </div>
            <a-button v-if="refTargetTab(item.module || item.type || '')" size="small" @click="jumpToRefTab(item)">
              前往模块
            </a-button>
          </div>
        </div>
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import {
  ApartmentOutlined,
  BranchesOutlined,
  ClusterOutlined,
  DatabaseOutlined,
  FilterOutlined,
  GlobalOutlined,
  NodeIndexOutlined,
  ShareAltOutlined,
  SwapOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons-vue'
import { api, unwrapList } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const router = useRouter()
const keyword = ref('')
const rows = ref<any[]>([])
const modal = ref(false)
const editingId = ref<string | null>(null)
const editingRaw = ref<any>(null)

const refModalOpen = ref(false)
const refLoading = ref(false)
const refModalTitle = ref('')
const refModalRow = ref<any>(null)
const allRefsCache = ref<any[]>([])

const form = reactive({
  tagname: '',
  dst_addr: '',
  netmask: '255.255.255.0',
  gateway: '10.10.30.1',
  interface: 'lan1',
  src: '',
  values: '',
  week: [] as string[],
  comment: '',
})

interface TabDef {
  key: string
  label: string
  group: string
  path: string
  objKey?: string
  refType?: 'ip' | 'mac' | 'port' | 'domain' | 'ip6' | 'proto' | 'time'
}

const tabs: TabDef[] = [
  { key: 'static', label: '静态路由', group: 'static', path: '/routing/static-routes' },
  { key: 'domain', label: '域名分流', group: 'domain', path: '/routing/domain-rules' },
  { key: 'five-tuple', label: '五元组分流', group: 'five-tuple', path: '/routing/five-tuple-rules' },
  { key: 'l7', label: '应用分流', group: 'l7', path: '/routing/app-protocols' },
  { key: 'lb', label: '负载均衡', group: 'lb', path: '/routing/load-balance-rules' },
  { key: 'updown', label: '上下行分离', group: 'updown', path: '/routing/updown' },
  { key: 'objects-ip', label: 'IP 分组', group: 'objects', path: '/objects/ip-objects', objKey: 'ip_data', refType: 'ip' },
  { key: 'objects-mac', label: 'MAC 分组', group: 'objects', path: '/objects/mac-objects', objKey: 'mac_data', refType: 'mac' },
  { key: 'objects-port', label: '端口分组', group: 'objects', path: '/objects/port-objects', objKey: 'port_data', refType: 'port' },
  { key: 'objects-domain', label: '域名分组', group: 'objects', path: '/objects/domain-objects', objKey: 'domain_data', refType: 'domain' },
  { key: 'objects-ip6', label: 'IPv6 分组', group: 'objects', path: '/objects/ip6-objects', objKey: 'ip6_data', refType: 'ip6' },
  { key: 'objects-proto', label: '协议分组', group: 'objects', path: '/objects/proto-objects', objKey: 'proto_data', refType: 'proto' },
  { key: 'objects-time', label: '时间分组', group: 'objects', path: '/objects/time-objects', objKey: 'time_data', refType: 'time' },
]

const primaryGroups = [
  { key: 'static', label: '静态路由', defaultTab: 'static', icon: NodeIndexOutlined },
  { key: 'domain', label: '域名分流', defaultTab: 'domain', icon: GlobalOutlined },
  { key: 'five-tuple', label: '五元组分流', defaultTab: 'five-tuple', icon: FilterOutlined },
  { key: 'l7', label: '应用分流', defaultTab: 'l7', icon: ShareAltOutlined },
  { key: 'lb', label: '负载均衡', defaultTab: 'lb', icon: ClusterOutlined },
  { key: 'updown', label: '上下行分离', defaultTab: 'updown', icon: SwapOutlined },
  { key: 'objects', label: '对象管理', defaultTab: 'objects-ip', icon: ApartmentOutlined },
]

const objectSubTabs = tabs.filter((t) => t.group === 'objects')

const tab = useTabQuery(
  tabs.map((t) => t.key),
  'static',
  () => loadTab()
)

const activeGroup = computed(() => tabs.find((t) => t.key === tab.value)?.group || 'static')

function selectGroup(gKey: string) {
  const grp = primaryGroups.find((g) => g.key === gKey)
  if (grp) tab.value = grp.defaultTab
}

const currentTabObj = computed(() => tabs.find((t) => t.key === tab.value) || tabs[0])
const currentLabel = computed(() => currentTabObj.value.label)

const objectValueLabel = computed(() => {
  switch (currentTabObj.value.refType) {
    case 'ip':
      return 'IP / 网段列表（逗号分隔）'
    case 'mac':
      return 'MAC 列表（逗号分隔）'
    case 'port':
      return '端口 / 端口段（逗号分隔，如 80, 443, 8000-8010）'
    case 'domain':
      return '域名列表（逗号分隔，如 example.com, *.cdn.net）'
    case 'ip6':
      return 'IPv6 地址/网段（逗号分隔）'
    case 'proto':
      return '协议/号列表（逗号分隔，如 tcp, udp, 47）'
    case 'time':
      return '时间段（格式 HH:MM-HH:MM，逗号分隔，如 09:00-18:00）'
    default:
      return '对象值列表（逗号分隔）'
  }
})

const objectValuePlaceholder = computed(() => {
  switch (currentTabObj.value.refType) {
    case 'ip':
      return '10.10.30.29, 10.10.30.30'
    case 'mac':
      return 'aa:bb:cc:dd:ee:ff, 11:22:33:44:55:66'
    case 'port':
      return '80, 443, 8080-8090'
    case 'domain':
      return 'example.com, *.github.com'
    case 'ip6':
      return '240e::/48, fe80::1'
    case 'proto':
      return 'tcp, udp'
    case 'time':
      return '09:00-12:00, 14:00-18:00'
    default:
      return ''
  }
})

const cols = computed(() => {
  if (tab.value === 'static') {
    return [
      { title: '名称', customRender: ({ record }: any) => record.tagname || record.name || '—' },
      { title: '目的网段', customRender: ({ record }: any) => record.dst_addr || '—' },
      { title: '掩码', customRender: ({ record }: any) => record.netmask || '—' },
      { title: '网关', customRender: ({ record }: any) => record.gateway || '—' },
      { title: '接口', customRender: ({ record }: any) => record.interface || 'auto' },
      { title: '状态', key: 'enabled', width: 84 },
      { title: '操作', key: 'action', width: 120 },
    ]
  }
  return [
    { title: '名称', customRender: ({ record }: any) => record.tagname || record.group_name || record.name || '—' },
    { title: currentTabObj.value.refType ? '对象值列表' : '目标网段 / 匹配规则', customRender: ({ record }: any) => summarizeTarget(record) },
    { title: currentTabObj.value.refType ? '备注' : '网关 / 出口', customRender: ({ record }: any) => currentTabObj.value.refType ? (record.comment || '—') : (record.gateway || record.interface || record.interfaces || '—') },
    { title: currentTabObj.value.refType ? '引用数 / 状态' : '状态', key: 'enabled', width: 105 },
    { title: '操作', key: 'action', width: 185 },
  ]
})

function summarizeTarget(r: any) {
  if (currentTabObj.value.refType && Array.isArray(r.group_value)) {
    const parts = r.group_value.map((g: any) => {
      if (typeof g === 'string') return g
      if (g.start && g.end) return `${g.start}-${g.end}`
      return g.ip || g.mac || g.domain || g.port || g.proto || g.proto_name || g.value || JSON.stringify(g)
    })
    return parts.join(', ') || '—'
  }
  if (r.dst_addr) return `${r.dst_addr}/${r.netmask || ''}`
  if (Array.isArray(r.group_value)) return r.group_value.map((g: any) => g.ip || g.mac || g.domain || JSON.stringify(g)).join(', ')
  if (r.src_addr) return typeof r.src_addr === 'object' ? r.src_addr.custom : r.src_addr
  return r.domain || '—'
}

const filteredRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return rows.value
  return rows.value.filter((r) => JSON.stringify(r).toLowerCase().includes(kw))
})

async function loadTab() {
  const rid = store.activeRouterId
  if (!rid) return
  allRefsCache.value = []
  const res = await api.v4Get(rid, currentTabObj.value.path, { limit: 100 }, true).catch(() => [])
  const objKey = currentTabObj.value.objKey
  const arr = unwrapList(objKey && res?.[objKey] ? res[objKey] : res)
  rows.value = arr.map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
}

async function openRefs(rec: any) {
  const rid = store.activeRouterId
  const refType = currentTabObj.value.refType
  if (!rid || !refType) return
  refModalTitle.value = rec.group_name || rec.tagname || `#${rec.id}`
  refModalRow.value = rec
  refModalOpen.value = true
  refLoading.value = true
  try {
    const res = await api.get(`/api/v1/ikuai/${encodeURIComponent(rid)}/objects-refs/${refType}`, undefined, true).catch(() => null)
    allRefsCache.value = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []
  } finally {
    refLoading.value = false
  }
}

const matchedRefs = computed(() => {
  const target = refModalRow.value
  if (!target) return []
  const targetName = String(target.group_name || target.tagname || '').toLowerCase()
  const targetID = String(target.id ?? '')
  const all: any[] = []
  for (const entry of allRefsCache.value) {
    if (entry && typeof entry === 'object') {
      const ename = String(entry.group_name || entry.name || '').toLowerCase()
      const eid = String(entry.id ?? entry.group_id ?? '')
      if ((ename && ename === targetName) || (eid && eid === targetID)) {
        if (Array.isArray(entry.refs)) {
          all.push(...entry.refs.map((r: any) => ({ module: entry.module || entry.type, ...r })))
        } else if (Array.isArray(entry.rules)) {
          all.push(...entry.rules.map((r: any) => ({ module: entry.module || entry.type, ...r })))
        } else {
          all.push(entry)
        }
      }
    }
  }
  return all
})

function countObjectRefs(rec: any) {
  if (typeof rec.ref_count === 'number') return rec.ref_count
  if (typeof rec.refs_count === 'number') return rec.refs_count
  if (Array.isArray(rec.refs)) return rec.refs.length
  return '—'
}

function refRuleName(item: any) {
  return item.tagname || item.name || item.rule_name || item.group_name || `#${item.id ?? ''}`
}

const refModuleMap: Record<string, { label: string; route: string; tab: string }> = {
  'security/acl-rules': { label: 'ACL 规则', route: '/security', tab: 'acl' },
  'acl-rules': { label: 'ACL 规则', route: '/security', tab: 'acl' },
  'security/mac-rules': { label: 'MAC 过滤', route: '/security', tab: 'mac' },
  'security/l7-rules': { label: '应用过滤', route: '/security', tab: 'l7' },
  'security/domain-blacklist-rules': { label: '域名黑名单', route: '/security', tab: 'domain' },
  'security/url-black-rules': { label: 'URL 黑名单', route: '/security', tab: 'url-black' },
  'security/url-keywords-rules': { label: 'URL 关键字', route: '/security', tab: 'url-keywords' },
  'routing/domain-rules': { label: '域名分流', route: '/routing', tab: 'domain' },
  'routing/five-tuple-rules': { label: '五元组分流', route: '/routing', tab: 'five-tuple' },
  'routing/l7-rules': { label: '应用分流', route: '/routing', tab: 'l7' },
  'routing/static-routes': { label: '静态路由', route: '/routing', tab: 'static' },
  'qos/ip-limits': { label: 'IP 限速', route: '/security', tab: 'qos-ip' },
  'qos/mac-limits': { label: 'MAC 限速', route: '/security', tab: 'qos-mac' },
}

function refModuleLabel(mod: string) {
  return refModuleMap[mod]?.label || mod || '策略规则'
}

function refTargetTab(mod: string) {
  return refModuleMap[mod]
}

function jumpToRefTab(item: any) {
  const target = refTargetTab(item.module || item.type || '')
  if (!target) return
  refModalOpen.value = false
  router.push({ path: target.route, query: { tab: target.tab } })
}

function openAdd() {
  editingId.value = null
  editingRaw.value = null
  form.tagname = ''
  form.dst_addr = ''
  form.src = ''
  form.values = ''
  form.week = []
  form.comment = ''
  modal.value = true
}

function openEdit(rec: any) {
  editingId.value = String(rec.id)
  editingRaw.value = { ...rec }
  form.tagname = rec.tagname || rec.name || ''
  form.dst_addr = rec.dst_addr || ''
  form.netmask = rec.netmask || '255.255.255.0'
  form.gateway = rec.gateway || '10.10.30.1'
  form.interface = rec.interface || 'lan1'
  form.src = typeof rec.src_addr === 'object' ? (rec.src_addr?.custom || '') : (rec.src_addr || rec.domain || '')
  form.comment = rec.comment || ''
  modal.value = true
}

async function saveRule() {
  const rid = store.activeRouterId
  const t = currentTabObj.value
  let body: any = {
    ...(editingRaw.value || {}),
    enabled: editingRaw.value?.enabled || 'yes',
    tagname: form.tagname,
    comment: form.comment,
  }
  if (tab.value === 'static') {
    body = {
      ...body,
      enabled: editingRaw.value?.enabled || 'yes',
      tagname: form.tagname,
      dst_addr: form.dst_addr,
      netmask: form.netmask,
      gateway: form.gateway,
      interface: form.interface,
      comment: form.comment,
    }
  } else if (t.refType) {
    const items = form.values.split(',').map((s) => s.trim()).filter(Boolean)
    let groupValue: any[] = []
    if (t.refType === 'ip') {
      groupValue = items.map((ip) => ({ ip, comment: '' }))
    } else if (t.refType === 'mac') {
      groupValue = items.map((mac) => ({ mac, comment: '' }))
    } else if (t.refType === 'domain') {
      groupValue = items.map((domain) => ({ domain, comment: '' }))
    } else if (t.refType === 'port') {
      groupValue = items.map((p) => (p.includes('-') ? { start: p.split('-')[0], end: p.split('-')[1], comment: '' } : { port: p, comment: '' }))
    } else if (t.refType === 'ip6') {
      groupValue = items.map((ip6) => ({ ip6, comment: '' }))
    } else if (t.refType === 'proto') {
      groupValue = items.map((proto) => ({ proto, comment: '' }))
    } else if (t.refType === 'time') {
      groupValue = items.map((seg) => {
        const [start = '00:00', end = '23:59'] = seg.split('-')
        return { start, end, week: form.week, comment: '' }
      })
    }
    body = {
      ...body,
      group_name: form.tagname,
      group_type: t.refType,
      comment: form.comment,
      group_value: groupValue,
    }
  } else {
    body.src_addr = { custom: form.src, object: [] }
    body.interface = form.interface
  }
  if (editingId.value) {
    await api.v4Put(rid, `${t.path}/${editingId.value}`, body, store.dryRun)
    message.success(store.dryRun ? '路由规则编辑演练完成' : '路由规则已更新')
  } else {
    await api.v4Post(rid, t.path, body, store.dryRun)
    message.success(store.dryRun ? '路由规则创建演练完成' : '已保存')
  }
  modal.value = false
  loadTab()
}

async function toggleRule(rec: any, enabled: boolean) {
  await api.v4Patch(store.activeRouterId, `${currentTabObj.value.path}/${rec.id}`, { enabled: enabled ? 'yes' : 'no' })
  message.success(enabled ? '已启用' : '已停用')
  loadTab()
}

async function deleteRule(id: any) {
  await api.v4Delete(store.activeRouterId, `${currentTabObj.value.path}/${id}`)
  message.success('已删除')
  loadTab()
}

watch(() => store.activeRouterId, loadTab)
onMounted(() => {
  document.title = '路由与策略 · iKuai 路由器管理'
  loadTab()
})
</script>
