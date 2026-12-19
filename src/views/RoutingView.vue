<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">路由与策略</h1>
        <p class="page-desc">静态路由、域名分流、五元组分流、应用分流、多 WAN 负载均衡、上下行分离与对象分组</p>
      </div>
      <a-space>
        <a-input-search v-model:value="keyword" placeholder="筛选规则" style="width: 220px" allow-clear />
        <a-button @click="loadTab">刷新</a-button>
        <a-button type="primary" @click="openAdd">新增</a-button>
      </a-space>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadTab">
        <a-tab-pane v-for="t in tabs" :key="t.key" :tab="t.label" />
      </a-tabs>

      <a-table :dataSource="filteredRows" :columns="cols" row-key="id" size="small" :pagination="{ pageSize: 12 }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'enabled'">
            <a-switch
              :checked="record.enabled === 'yes' || record.enabled === true"
              size="small"
              @change="(v: any) => toggleRule(record, Boolean(v))"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-popconfirm title="确认删除该条目？" @confirm="deleteRule(record.id)">
              <a-button size="small" danger>删除</a-button>
            </a-popconfirm>
          </template>
        </template>
      </a-table>
    </div>

    <a-modal v-model:open="modal" :title="`新增${currentLabel}`" @ok="saveRule">
      <a-form layout="vertical">
        <a-form-item label="名称 (tagname)" required><a-input v-model:value="form.tagname" /></a-form-item>
        <template v-if="tab === 'static'">
          <a-form-item label="目的网段" required><a-input v-model:value="form.dst_addr" placeholder="10.20.0.0" /></a-form-item>
          <a-form-item label="子网掩码" required><a-input v-model:value="form.netmask" placeholder="255.255.255.0" /></a-form-item>
          <a-form-item label="下一跳网关" required><a-input v-model:value="form.gateway" placeholder="10.10.30.1" /></a-form-item>
          <a-form-item label="出接口"><a-input v-model:value="form.interface" placeholder="lan1" /></a-form-item>
        </template>
        <template v-else-if="tab === 'objects-ip' || tab === 'objects-mac'">
          <a-form-item :label="tab === 'objects-ip' ? 'IP 列表（逗号分隔）' : 'MAC 列表（逗号分隔）'" required>
            <a-input v-model:value="form.values" placeholder="10.10.30.29, 10.10.30.30" />
          </a-form-item>
        </template>
        <template v-else>
          <a-form-item label="源地址 / 匹配内容"><a-input v-model:value="form.src" /></a-form-item>
          <a-form-item label="出口接口 (interface)"><a-input v-model:value="form.interface" placeholder="wan1" /></a-form-item>
        </template>
        <a-form-item label="备注"><a-input v-model:value="form.comment" /></a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const tab = ref('static')
const keyword = ref('')
const rows = ref<any[]>([])
const modal = ref(false)

const form = reactive({
  tagname: '',
  dst_addr: '',
  netmask: '255.255.255.0',
  gateway: '10.10.30.1',
  interface: 'lan1',
  src: '',
  values: '',
  comment: '',
})

const tabs = [
  { key: 'static', label: '静态路由', path: '/routing/static-routes' },
  { key: 'domain', label: '域名分流', path: '/routing/domain-stream-rules' },
  { key: 'five-tuple', label: '五元组分流', path: '/routing/five-tuple-stream-rules' },
  { key: 'l7', label: '应用分流', path: '/routing/l7-stream-rules' },
  { key: 'lb', label: '负载均衡', path: '/routing/load-balance-rules' },
  { key: 'updown', label: '上下行分离', path: '/routing/updown-rules' },
  { key: 'objects-ip', label: 'IP 分组', path: '/objects/ip-objects', objKey: 'ip_data' },
  { key: 'objects-mac', label: 'MAC 分组', path: '/objects/mac-objects', objKey: 'mac_data' },
]

const currentTabObj = computed(() => tabs.find((t) => t.key === tab.value) || tabs[0])
const currentLabel = computed(() => currentTabObj.value.label)

const cols = computed(() => [
  { title: '名称', customRender: ({ record }: any) => record.tagname || record.group_name || record.name || '—' },
  { title: '目标网段 / 匹配规则', customRender: ({ record }: any) => summarizeTarget(record) },
  { title: '网关 / 出口', customRender: ({ record }: any) => record.gateway || record.interface || record.interfaces || '—' },
  { title: '状态', key: 'enabled', width: 90 },
  { title: '操作', key: 'action', width: 90 },
])

function summarizeTarget(r: any) {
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
  const res = await api.v4Get(rid, currentTabObj.value.path, { limit: 100 }, true).catch(() => [])
  const arr = Array.isArray(res)
    ? res
    : currentTabObj.value.objKey && Array.isArray(res?.[currentTabObj.value.objKey])
      ? res[currentTabObj.value.objKey]
      : Array.isArray(res?.data)
        ? res.data
        : []
  rows.value = arr.map((x: any, i: number) => ({ ...x, id: x.id ?? i }))
}

function openAdd() {
  form.tagname = ''
  form.dst_addr = ''
  form.src = ''
  form.values = ''
  modal.value = true
}

async function saveRule() {
  const rid = store.activeRouterId
  const t = currentTabObj.value
  let body: any = { enabled: 'yes', tagname: form.tagname, comment: form.comment }
  if (tab.value === 'static') {
    body = {
      enabled: 'yes',
      tagname: form.tagname,
      dst_addr: form.dst_addr,
      netmask: form.netmask,
      gateway: form.gateway,
      interface: form.interface,
      comment: form.comment,
    }
  } else if (tab.value === 'objects-ip') {
    body = {
      group_name: form.tagname,
      group_type: 'ip',
      comment: form.comment,
      group_value: form.values.split(',').map((s) => ({ ip: s.trim(), comment: '' })).filter((x) => x.ip),
    }
  } else if (tab.value === 'objects-mac') {
    body = {
      group_name: form.tagname,
      group_type: 'mac',
      comment: form.comment,
      group_value: form.values.split(',').map((s) => ({ mac: s.trim(), comment: '' })).filter((x) => x.mac),
    }
  } else {
    body.src_addr = { custom: form.src, object: [] }
    body.interface = form.interface
  }
  await api.v4Post(rid, t.path, body)
  message.success('已保存')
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
onMounted(loadTab)
</script>
