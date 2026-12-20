<template>
  <a-config-provider :theme="{ algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm }">
    <div class="app-shell">
      <!-- Fixed 208px Sidebar matching original: 8px top router card, 40px clean nav pills, footer Settings only -->
      <aside v-if="!isMobile" class="app-sidebar">
        <div class="sidebar-top">
          <a-popover trigger="click" placement="bottomLeft" overlay-class-name="router-picker-pop">
            <template #content>
              <div style="min-width: 224px; display: flex; flex-direction: column; gap: 4px">
                <div
                  v-for="r in store.routers"
                  :key="r.name"
                  class="router-pop-row"
                  :class="{ active: r.name === store.activeRouterId }"
                  @click="onSwitchRouter(r.name)"
                >
                  <div>
                    <div style="font-weight: 500; font-size: 13px">{{ r.comment || r.name }}</div>
                    <div style="font-size: 11px; color: var(--ui-text-muted)">
                      {{ r.mode === 'agent' ? '跨网 Agent 主动连入' : (r.base_url || '直连路由器') }}
                    </div>
                  </div>
                  <a-tag :color="r.mode === 'agent' ? 'purple' : 'blue'" style="margin: 0; font-size: 10px">
                    {{ r.mode === 'agent' ? 'Agent' : '直连' }}
                  </a-tag>
                </div>
                <a-divider style="margin: 6px 0" />
                <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 4px">
                  <a-button type="link" size="small" style="padding: 0" @click="router.push('/settings?tab=routers')">
                    路由器清单
                  </a-button>
                  <a-button type="link" size="small" style="padding: 0" @click="router.push('/agents')">
                    跨网 Agent 配对 →
                  </a-button>
                </div>
              </div>
            </template>

            <button type="button" class="router-pill-card">
              <GlobalOutlined class="router-pill-icon" />
              <span class="router-pill-meta">
                <span class="router-pill-name">{{ routerCardTitle }}</span>
                <span class="router-pill-sub">
                  <span
                    class="status-dot"
                    :style="{ background: store.activeRouter ? '#22c55e' : '#9ca3af' }"
                  />
                  <span>{{ store.activeRouter ? '在线' : '未选择' }}</span>
                  <span v-if="activeRouterHost" style="overflow: hidden; text-overflow: ellipsis">{{ activeRouterHost }}</span>
                </span>
              </span>
              <SwapOutlined class="router-pill-swap" />
            </button>
          </a-popover>
        </div>

        <nav class="sidebar-nav">
          <div
            v-for="item in navItems"
            :key="item.key"
            class="nav-pill-item"
            :class="{ active: selectedKey === item.key }"
            @click="onMenuClick(item.key)"
          >
            <component :is="item.icon" class="nav-icon" />
            <span class="nav-label">{{ item.label }}</span>
          </div>
        </nav>

        <div class="sidebar-footer">
          <div
            class="nav-pill-item"
            :class="{ active: selectedKey === 'settings' }"
            @click="onMenuClick('settings')"
          >
            <SettingOutlined class="nav-icon" />
            <span class="nav-label">设置</span>
          </div>
        </div>
      </aside>

      <!-- Flush Main Panel starting at x=208px -->
      <div class="app-main-wrap" :class="{ mobile: isMobile }">
        <div class="app-main-inner">
          <div v-if="isMobile" class="mobile-top-bar">
            <a-select
              :value="store.activeRouterId"
              size="small"
              style="flex: 1"
              placeholder="选择路由器"
              @change="onSwitchRouter"
            >
              <a-select-option v-for="r in store.routers" :key="r.name" :value="r.name">
                {{ r.name }} ({{ r.mode === 'agent' ? 'Agent' : '直连' }})
              </a-select-option>
            </a-select>
            <a-button size="small" @click="router.push('/wol')">WOL</a-button>
            <a-button size="small" @click="router.push('/docker')">Docker</a-button>
            <a-button size="small" @click="router.push('/vm')">虚拟机</a-button>
            <a-button size="small" @click="router.push('/disks')">磁盘</a-button>
            <a-button size="small" @click="router.push('/settings?tab=routers')">设置</a-button>
          </div>
          <router-view />
        </div>
      </div>

      <!-- Mobile Bottom Quick Navigation Bar -->
      <nav v-if="isMobile" class="mobile-bottom-nav">
        <div class="m-nav-item" :class="{ active: selectedKey === 'overview' }" @click="onMenuClick('overview')">
          <DashboardOutlined /><span>概览</span>
        </div>
        <div class="m-nav-item" :class="{ active: selectedKey === 'clients' }" @click="onMenuClick('clients')">
          <LaptopOutlined /><span>终端</span>
        </div>
        <div class="m-nav-item" :class="{ active: selectedKey === 'network' }" @click="onMenuClick('network')">
          <GlobalOutlined /><span>网络</span>
        </div>
        <div class="m-nav-item" :class="{ active: selectedKey === 'agents' }" @click="onMenuClick('agents')">
          <CloudSyncOutlined /><span>Agent</span>
        </div>
      </nav>
    </div>

    <FloatingAssistantDrawer />

    <a-modal
      v-model:open="loginModal"
      title="管理员验证"
      :closable="false"
      :maskClosable="false"
      @ok="doLogin"
    >
      <a-form layout="vertical">
        <a-form-item label="API Key">
          <a-input-password v-model:value="apiKeyInput" placeholder="请输入服务端配置的 auth.api_key" @pressEnter="doLogin" />
        </a-form-item>
      </a-form>
    </a-modal>
  </a-config-provider>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { theme } from 'ant-design-vue'
import {
  ApiOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BulbOutlined,
  CloudSyncOutlined,
  ContainerOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FolderOpenOutlined,
  FundOutlined,
  GlobalOutlined,
  HddOutlined,
  KeyOutlined,
  LaptopOutlined,
  NodeIndexOutlined,
  PoweroffOutlined,
  RadarChartOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  SwapOutlined,
  ToolOutlined,
} from '@ant-design/icons-vue'
import { useAppStore } from '@/stores/app'
import { setStoredApiKey } from '@/api/client'
import FloatingAssistantDrawer from '@/components/FloatingAssistantDrawer.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const isMobile = ref(false)
const loginModal = ref(false)
const apiKeyInput = ref('')

const navItems = [
  { key: 'overview', label: '概览', icon: DashboardOutlined },
  { key: 'network', label: '网络', icon: GlobalOutlined },
  { key: 'clients', label: '终端', icon: LaptopOutlined },
  { key: 'security', label: '安全与流控', icon: SafetyCertificateOutlined },
  { key: 'routing', label: '路由与策略', icon: NodeIndexOutlined },
  { key: 'access', label: '接入服务', icon: ApiOutlined },
  { key: 'ops', label: '系统与运维', icon: ToolOutlined },
  { key: 'wol', label: '远程开机 WOL', icon: PoweroffOutlined },
  { key: 'portal', label: '端口台账与公告', icon: AuditOutlined },
  { key: 'docker', label: 'Docker 容器', icon: ContainerOutlined },
  { key: 'vm', label: '虚拟机', icon: DesktopOutlined },
  { key: 'disks', label: '磁盘管理', icon: HddOutlined },
  { key: 'files', label: '文件与存储', icon: FolderOpenOutlined },
  { key: 'diagnostics', label: '诊断与抓包', icon: RadarChartOutlined },
  { key: 'advanced', label: '扩展与热备', icon: AppstoreOutlined },
  { key: 'api-tokens', label: 'API Token', icon: KeyOutlined },
  { key: 'agents', label: '跨网 Agent', icon: CloudSyncOutlined },
  { key: 'nas', label: 'NAS 联动', icon: DatabaseOutlined },
  { key: 'wall', label: '只读大屏', icon: FundOutlined },
  { key: 'assistant', label: 'AI 助手', icon: RobotOutlined },
]

const selectedKey = computed(() => String(route.name || 'overview'))

const activeRouterHost = computed(() => {
  const url = store.activeRouter?.base_url || ''
  if (url) {
    try {
      return new URL(url).hostname
    } catch {}
  }
  return store.activeRouter?.name || ''
})

const routerCardTitle = computed(() => {
  if (!store.activeRouter) return '选择路由器'
  const host = activeRouterHost.value
  if (host && host !== '127.0.0.1') {
    return `${store.activeRouter.comment || store.activeRouter.name}（${host}）`
  }
  return store.activeRouter.comment || store.activeRouter.name
})

const routeMap: Record<string, string> = {
  overview: '/',
  network: '/network',
  clients: '/clients',
  security: '/security',
  routing: '/routing',
  access: '/access',
  ops: '/ops',
  wol: '/wol',
  portal: '/portal',
  docker: '/docker',
  vm: '/vm',
  disks: '/disks',
  files: '/files',
  diagnostics: '/diagnostics',
  advanced: '/advanced',
  'api-tokens': '/api-tokens',
  agents: '/agents',
  nas: '/nas',
  wall: '/wall',
  assistant: '/assistant',
  settings: '/settings',
}

function onMenuClick(key: string) {
  const target = routeMap[key]
  if (target) router.push(target)
}

function onSwitchRouter(val: string) {
  store.setActiveRouter(val)
  router.replace({ path: route.path, query: { ...route.query, _r: String(Date.now()) } })
}

function handleResize() {
  isMobile.value = window.innerWidth < 768
}

async function doLogin() {
  setStoredApiKey(apiKeyInput.value.trim())
  try {
    await store.checkAuth()
    if (store.authenticated) {
      loginModal.value = false
      await store.loadRouters()
      await store.loadLLMStatus()
    }
  } catch {}
}

onMounted(async () => {
  handleResize()
  window.addEventListener('resize', handleResize)
  try {
    const ok = await store.checkAuth()
    if (!ok) {
      loginModal.value = true
      return
    }
    await store.loadRouters()
    await store.loadLLMStatus()
  } catch {}
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  background: var(--ui-bg);
  color: var(--ui-text);
}

.app-sidebar {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: var(--ui-sidebar-w, 208px);
  z-index: 30;
  display: flex;
  flex-direction: column;
  background: var(--ui-bg);
  user-select: none;
}

.sidebar-top {
  padding: 8px 8px 0;
}

/* Original-matching 51px router switcher button */
.router-pill-card {
  width: 100%;
  height: 51px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border-card);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s;
}
.router-pill-card:hover {
  border-color: var(--ui-primary);
}
.router-pill-icon {
  font-size: 16px;
  color: var(--ui-text-muted);
  flex-shrink: 0;
}
.router-pill-meta {
  flex: 1;
  min-width: 0;
  display: block;
}
.router-pill-name {
  display: block;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  color: var(--ui-text-highlighted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.router-pill-sub {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size: 10px;
  line-height: 14px;
  color: var(--ui-text-muted);
}
.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.router-pill-swap {
  font-size: 12px;
  color: var(--ui-text-muted);
  flex-shrink: 0;
}

.router-pop-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 10px;
  cursor: pointer;
}
.router-pop-row:hover,
.router-pop-row.active {
  background: var(--ui-bg-card);
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-pill-item {
  height: 38px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-radius: 11px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ui-text);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  white-space: nowrap;
}
.nav-pill-item:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
}
.nav-pill-item.active {
  background: var(--ui-bg-elevated);
  color: var(--ui-primary);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
.nav-icon {
  font-size: 16px;
  flex-shrink: 0;
}

.sidebar-footer {
  padding: 0 8px 8px;
}

.mobile-top-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.mobile-bottom-nav {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: 10px;
  height: 54px;
  border-radius: 16px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border-card);
  display: flex;
  align-items: center;
  justify-content: space-around;
  z-index: 999;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
}
.m-nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  color: var(--ui-text-muted);
  cursor: pointer;
}
.m-nav-item.active {
  color: var(--ui-primary);
  font-weight: 600;
}
</style>
