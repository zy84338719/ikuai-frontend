<template>
  <div>
    <div class="page-header">
      <div>
        <h1 class="page-title">远程开机 WOL</h1>
        <p class="page-desc">
          集成爱快宿主网络唤醒（直连与跨网 Agent 通用）+ UDP 魔术包兜底 + 企业微信机器人 / 小爱同学（巴法云）远程语音开机，无需公网 IP
        </p>
      </div>
      <a-space>
        <a-button :loading="testingBemfa" @click="testBemfa">模拟小爱开机</a-button>
        <a-button @click="openAdd">添加 WOL 设备</a-button>
        <a-button type="primary" :loading="loading" @click="loadAll">刷新</a-button>
      </a-space>
    </div>

    <!-- Live Status KPI Grid -->
    <div class="stat-grid">
      <div class="stat-card">
        <div class="stat-label">已登记设备</div>
        <div class="stat-value tabular-nums">{{ devices.length }}</div>
        <div class="stat-hint">群聊 @机器人 说「打开 设备名」即可开机</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">企业微信机器人通道</div>
        <div class="stat-value tabular-nums">
          {{ onlineBots }} / {{ settings.wecom_bots?.length || 0 }}
        </div>
        <div class="stat-hint">
          <a-badge :status="onlineBots > 0 ? 'success' : 'default'" />
          {{ settings.wecom_enabled ? '长连接运行中（支持多主体并行）' : '未启用' }}
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-label">小爱同学（巴法云）</div>
        <div class="stat-value" style="font-size: 20px">
          <a-badge :status="status.bemfa?.subscribed ? 'success' : settings.bemfa_enabled ? 'processing' : 'default'" />
          {{ status.bemfa?.subscribed ? `已订阅 (${status.bemfa.protocol.toUpperCase()})` : settings.bemfa_enabled ? '连接中...' : '未启用' }}
        </div>
        <div class="stat-hint">主题：{{ settings.bemfa_topic || '未配置' }}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">累计唤醒次数</div>
        <div class="stat-value tabular-nums">{{ logs.length }}</div>
        <div class="stat-hint">最近 50 条唤醒记录均可追溯</div>
      </div>
    </div>

    <div class="panel-card">
      <a-tabs v-model:activeKey="tab" @change="loadAll">
        <!-- Device Roster -->
        <a-tab-pane key="devices" tab="设备名录">
          <a-table :dataSource="devices" :columns="deviceCols" row-key="id" size="middle" :pagination="false">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'mac'">
                <code>{{ record.mac }}</code>
              </template>
              <template v-else-if="column.key === 'router'">
                <a-tag :color="record.router_name ? 'blue' : 'default'">
                  {{ record.router_name || '默认路由器 / UDP' }}
                </a-tag>
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-space>
                  <a-button type="primary" size="small" :loading="wakingId === record.id" @click="wakeDevice(record)">
                    一键唤醒
                  </a-button>
                  <a-button size="small" @click="openEdit(record)">编辑</a-button>
                  <a-popconfirm title="确认删除该 WOL 设备？" @confirm="removeDevice(record.id)">
                    <a-button size="small" danger>删除</a-button>
                  </a-popconfirm>
                </a-space>
              </template>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- WeCom Bot Channel -->
        <a-tab-pane key="wecom" tab="企业微信机器人">
          <a-form layout="vertical" style="max-width: 720px">
            <a-form-item label="启用企业微信智能机器人长连接">
              <a-switch v-model:checked="settings.wecom_enabled" />
            </a-form-item>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px">
              <strong>机器人主体列表（多主体可并行添加）</strong>
              <a-button size="small" @click="addBotRow">+ 添加机器人</a-button>
            </div>

            <div
              v-for="(b, idx) in settings.wecom_bots"
              :key="idx"
              style="display: grid; grid-template-columns: 140px 1fr 1fr 90px 70px; gap: 8px; margin-bottom: 10px; align-items: center"
            >
              <a-input v-model:value="b.label" placeholder="备注(如:公司)" />
              <a-input v-model:value="b.bot_id" placeholder="Bot ID" />
              <a-input-password v-model:value="b.secret" placeholder="Secret (只显示一次)" />
              <a-tag :color="b.subscribed ? 'green' : 'default'" style="text-align: center; margin: 0">
                {{ b.subscribed ? '已订阅' : b.connected ? '连接中' : '未连接' }}
              </a-tag>
              <a-button size="small" danger @click="settings.wecom_bots.splice(idx, 1)">删除</a-button>
            </div>

            <a-form-item label="用户白名单（企微 userid，逗号分隔；留空则群内所有人均可触发）">
              <a-input v-model:value="settings.wecom_allow_users" placeholder="zhangsan,lisi" />
            </a-form-item>
            <a-space>
              <a-button type="primary" :loading="saving" @click="saveSettings">保存并热重载通道</a-button>
            </a-space>
          </a-form>
        </a-tab-pane>

        <!-- XiaoAi / Bemfa Voice Channel -->
        <a-tab-pane key="bemfa" tab="小爱同学（巴法云）">
          <a-alert
            type="info"
            show-icon
            message="米家语音配对方便，无需公网 IP：在巴法云新建主题（后三位 001 为插座 / 006 为开关），米家 App → 其他平台设备绑定「巴法」，同步后对小爱说「打开电脑」即可触发爱快 WOL，3 秒后自动发 off 回弹。"
            style="margin-bottom: 16px; max-width: 720px"
          />
          <a-form layout="vertical" style="max-width: 560px">
            <a-form-item label="启用小爱同学（巴法云）语音开机">
              <a-switch v-model:checked="settings.bemfa_enabled" />
            </a-form-item>
            <a-form-item label="巴法云私钥 (UID)" required>
              <a-input-password v-model:value="settings.bemfa_uid" :placeholder="settings.bemfa_uid_set ? '已配置，留空或星号保持不变' : '巴法云控制台私钥'" />
            </a-form-item>
            <a-form-item label="巴法云主题名" required>
              <a-input v-model:value="settings.bemfa_topic" placeholder="例如 diannao001（001=插座 / 006=开关）" />
            </a-form-item>
            <a-form-item label="收到语音开机指令时唤醒哪台设备">
              <a-select v-model:value="settings.bemfa_target_name" allow-clear placeholder="留空且仅有 1 台设备时自动选中">
                <a-select-option v-for="d in devices" :key="d.id" :value="d.name">
                  {{ d.name }} ({{ d.mac }})
                </a-select-option>
              </a-select>
            </a-form-item>
            <a-form-item label="协议模式">
              <a-select v-model:value="settings.bemfa_proto">
                <a-select-option value="auto">自动（优先 MQTT 3.1.1/9503 TLS，失败退回 TCP/8344）</a-select-option>
                <a-select-option value="mqtt">仅 MQTT（9503 TLS / 9501 明文）</a-select-option>
                <a-select-option value="tcp">仅 巴法 TCP（8344）</a-select-option>
              </a-select>
            </a-form-item>
            <a-space>
              <a-button type="primary" :loading="saving" @click="saveSettings">保存并热重载</a-button>
              <a-button :loading="testingBemfa" @click="testBemfa">模拟小爱开机</a-button>
            </a-space>
          </a-form>
        </a-tab-pane>

        <!-- Wake History Logs -->
        <a-tab-pane key="logs" tab="唤醒记录">
          <a-table :dataSource="logs" :columns="logCols" row-key="id" size="small" :pagination="{ pageSize: 15 }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'success'">
                <a-tag :color="record.success ? 'green' : 'red'">{{ record.success ? '成功' : '失败' }}</a-tag>
              </template>
              <template v-else-if="column.key === 'created_at'">
                {{ formatTs(record.created_at) }}
              </template>
            </template>
          </a-table>
        </a-tab-pane>
      </a-tabs>
    </div>

    <!-- Add / Edit Device Modal -->
    <a-modal v-model:open="modal" :title="editingId ? '编辑 WOL 设备' : '添加 WOL 设备'" @ok="saveDevice">
      <a-form layout="vertical">
        <a-form-item label="设备名称（群聊/语音中的别名）" required>
          <a-input v-model:value="devForm.name" placeholder="如：办公电脑 / 戴尔主机" />
        </a-form-item>
        <a-form-item label="有线网卡 MAC 地址" required>
          <a-input v-model:value="devForm.mac" placeholder="AA:BB:CC:DD:EE:FF" />
        </a-form-item>
        <a-form-item label="绑定出口路由器（支持直连与跨网 Agent）">
          <a-select v-model:value="devForm.router_name" allow-clear placeholder="默认路由器">
            <a-select-option v-for="r in store.routers" :key="r.name" :value="r.name">
              {{ r.name }} ({{ r.mode === 'agent' ? '跨网 Agent' : '直连' }})
            </a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="备注">
          <a-input v-model:value="devForm.comment" placeholder="如：三楼研发工位" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'
import { useTabQuery } from '@/composables/useTabQuery'

const store = useAppStore()
const tab = useTabQuery(['devices', 'wecom', 'bemfa', 'logs'], 'devices')
const loading = ref(false)
const saving = ref(false)
const wakingId = ref<number | null>(null)
const testingBemfa = ref(false)

const devices = ref<any[]>([])
const logs = ref<any[]>([])
const status = ref<any>({ wecom_bots: [], bemfa: {} })
const settings = reactive<any>({
  wecom_enabled: false,
  wecom_bots: [] as any[],
  wecom_allow_users: '',
  bemfa_enabled: false,
  bemfa_uid: '',
  bemfa_uid_set: false,
  bemfa_topic: '',
  bemfa_target_name: '',
  bemfa_proto: 'auto',
})

const modal = ref(false)
const editingId = ref<number | null>(null)
const devForm = reactive({ name: '', mac: '', router_name: '', comment: '' })

const onlineBots = computed(() => (status.value?.wecom_bots || []).filter((b: any) => b.subscribed).length)

const deviceCols = [
  { title: '设备别名', dataIndex: 'name' },
  { title: 'MAC 地址', key: 'mac' },
  { title: '绑定路由器', key: 'router' },
  { title: '备注', dataIndex: 'comment' },
  { title: '操作', key: 'actions', width: 210 },
]

const logCols = [
  { title: '时间', key: 'created_at', width: 170 },
  { title: '设备', dataIndex: 'device_name' },
  { title: 'MAC', dataIndex: 'mac' },
  { title: '来源通道', dataIndex: 'channel', width: 120 },
  { title: '触发人', dataIndex: 'actor' },
  { title: '执行方式', dataIndex: 'method', width: 110 },
  { title: '状态', key: 'success', width: 80 },
  { title: '返回说明', dataIndex: 'message' },
]

function formatTs(t: any) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm:ss') : '—'
}

async function loadAll() {
  loading.value = true
  try {
    const [devs, cfg, st, lg] = await Promise.all([
      api.get('/api/v1/wol/devices', undefined, true),
      api.get('/api/v1/wol/settings', undefined, true),
      api.get('/api/v1/wol/status', undefined, true),
      api.get('/api/v1/wol/logs', undefined, true),
    ])
    devices.value = Array.isArray(devs) ? devs : []
    status.value = st || {}
    logs.value = Array.isArray(lg) ? lg : []
    if (cfg) {
      settings.wecom_enabled = Boolean(cfg.wecom_enabled)
      settings.wecom_bots = Array.isArray(cfg.wecom_bots) ? cfg.wecom_bots : []
      settings.wecom_allow_users = cfg.wecom_allow_users || ''
      settings.bemfa_enabled = Boolean(cfg.bemfa_enabled)
      settings.bemfa_uid = cfg.bemfa_uid || ''
      settings.bemfa_uid_set = Boolean(cfg.bemfa_uid_set)
      settings.bemfa_topic = cfg.bemfa_topic || ''
      settings.bemfa_target_name = cfg.bemfa_target_name || ''
      settings.bemfa_proto = cfg.bemfa_proto || 'auto'
    }
  } finally {
    loading.value = false
  }
}

function openAdd() {
  editingId.value = null
  devForm.name = ''
  devForm.mac = ''
  devForm.router_name = store.activeRouterId || ''
  devForm.comment = ''
  modal.value = true
}

function openEdit(rec: any) {
  editingId.value = rec.id
  devForm.name = rec.name
  devForm.mac = rec.mac
  devForm.router_name = rec.router_name || ''
  devForm.comment = rec.comment || ''
  modal.value = true
}

async function saveDevice() {
  if (!devForm.name.trim() || !devForm.mac.trim()) {
    message.warning('请填写设备名称和 MAC 地址')
    return
  }
  if (editingId.value) {
    await api.put(`/api/v1/wol/devices/${editingId.value}`, { ...devForm })
    message.success('已更新 WOL 设备')
  } else {
    await api.post('/api/v1/wol/devices', { ...devForm })
    message.success('已添加 WOL 设备')
  }
  modal.value = false
  await loadAll()
}

async function removeDevice(id: number) {
  await api.del(`/api/v1/wol/devices/${id}`)
  message.success('已删除设备')
  await loadAll()
}

async function wakeDevice(rec: any) {
  wakingId.value = rec.id
  try {
    const res = await api.post('/api/v1/wol/wake', { device_id: rec.id })
    message.success(res?.message || `已向 ${rec.name} 发送唤醒指令`)
    await loadAll()
  } finally {
    wakingId.value = null
  }
}

function addBotRow() {
  settings.wecom_bots.push({ label: `bot-${settings.wecom_bots.length + 1}`, bot_id: '', secret: '' })
}

async function saveSettings() {
  saving.value = true
  try {
    await api.put('/api/v1/wol/settings', {
      wecom_enabled: settings.wecom_enabled,
      wecom_bots: settings.wecom_bots,
      wecom_allow_users: settings.wecom_allow_users,
      bemfa_enabled: settings.bemfa_enabled,
      bemfa_uid: settings.bemfa_uid,
      bemfa_topic: settings.bemfa_topic,
      bemfa_target_name: settings.bemfa_target_name,
      bemfa_proto: settings.bemfa_proto,
    })
    message.success('配置已保存并已热重载通道')
    await loadAll()
  } finally {
    saving.value = false
  }
}

async function testBemfa() {
  testingBemfa.value = true
  try {
    const res = await api.post('/api/v1/wol/bemfa/test')
    message.success(res?.message || '模拟小爱唤醒成功')
    await loadAll()
  } finally {
    testingBemfa.value = false
  }
}

onMounted(async () => {
  await store.loadRouters().catch(() => {})
  await loadAll()
})
</script>
