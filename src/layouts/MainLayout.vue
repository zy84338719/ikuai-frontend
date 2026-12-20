<template>
  <a-config-provider :theme="{ algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm }">
    <div class="app-shell">
      <!-- Borderless Sidebar matching original --ui-bg (#f2f3f4 / #0c0c0d) -->
      <aside v-if="!isMobile" class="app-sidebar" :class="{ collapsed }">
        <div class="sidebar-top">
          <div v-if="!collapsed" class="sidebar-brand">
            <div class="brand-badge">iK</div>
            <div class="brand-meta">
              <div class="brand-title">iKuai 管理台</div>
              <div class="brand-sub">CloudWeGo + oekit</div>
            </div>
          </div>

          <a-select
            v-if="!collapsed"
            :value="store.activeRouterId"
            style="width: 100%"
            class="router-switcher-pill"
            placeholder="选择路由器"
            @change="onSwitchRouter"
          >
            <a-select-option v-for="r in store.routers" :key="r.name" :value="r.name">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px">
                <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{ r.name }}</span>
                <a-tag :color="r.mode === 'agent' ? 'purple' : 'blue'" style="margin: 0; font-size: 10px">
                  {{ r.mode === 'agent' ? 'Agent' : '直连' }}
                </a-tag>
              </div>
            </a-select-option>
          </a-select>
        </div>

        <nav class="sidebar-nav">
          <div
            v-for="item in navItems"
            :key="item.key"
            class="nav-pill-item"
            :class="{ active: selectedKey === item.key }"
            :title="collapsed ? item.label : ''"
            @click="onMenuClick(item.key)"
          >
            <component :is="item.icon" class="nav-icon" />
            <span v-if="!collapsed" class="nav-label">{{ item.label }}</span>
          </div>
        </nav>

        <div class="sidebar-footer">
          <div
            class="nav-pill-item"
            :class="{ active: selectedKey === 'settings' }"
            :title="collapsed ? '设置' : ''"
            @click="onMenuClick('settings')"
          >
            <SettingOutlined class="nav-icon" />
            <span v-if="!collapsed" class="nav-label">设置</span>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 6px 8px 0">
            <a-tooltip :title="store.darkMode ? '浅色模式' : '深色模式'">
              <a-button type="text" size="small" @click="store.setDarkMode(!store.darkMode)">
                <BulbOutlined />
                <span v-if="!collapsed" style="font-size: 12px; margin-left: 4px">{{ store.darkMode ? '浅色' : '深色' }}</span>
              </a-button>
            </a-tooltip>
            <a-tooltip :title="collapsed ? '展开侧栏' : '收起侧栏'">
              <a-button type="text" size="small" @click="collapsed = !collapsed">
                <MenuUnfoldOutlined v-if="collapsed" />
                <MenuFoldOutlined v-else />
              </a-button>
            </a-tooltip>
          </div>
        </div>
      </aside>

      <!-- Inset Rounded Main Panel (18px radius matching original) -->
      <div class="app-main-wrap" :class="{ mobile: isMobile }">
        <main class="app-main-pane">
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
            <a-button size="small" @click="router.push('/settings?tab=routers')">设置</a-button>
          </div>
          <router-view />
        </main>
      </div>

      <!-- Mobile Bottom Quick Navigation Bar (matching original) -->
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
  AuditOutlined,
  BulbOutlined,
  CloudSyncOutlined,
  ContainerOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FundOutlined,
  GlobalOutlined,
  LaptopOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  NodeIndexOutlined,
  PoweroffOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ToolOutlined,
} from '@ant-design/icons-vue'
import { useAppStore } from '@/stores/app'
import { setStoredApiKey } from '@/api/client'
import FloatingAssistantDrawer from '@/components/FloatingAssistantDrawer.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const collapsed = ref(false)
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
  { key: 'agents', label: '跨网 Agent', icon: CloudSyncOutlined },
  { key: 'nas', label: 'NAS 联动', icon: DatabaseOutlined },
  { key: 'wall', label: '只读大屏', icon: FundOutlined },
  { key: 'assistant', label: 'AI 助手', icon: RobotOutlined },
]

const selectedKey = computed(() => String(route.name || 'overview'))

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
  width: 208px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 12px 10px;
  background: var(--ui-bg);
  transition: width 0.2s ease;
  user-select: none;
}
.app-sidebar.collapsed {
  width: 64px;
  align-items: center;
  padding: 12px 8px;
}

.sidebar-top {
  width: 100%;
  margin-bottom: 8px;
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px 10px;
}
.brand-badge {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--ui-primary);
  color: #fff;
  font-weight: 700;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.brand-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  line-height: 1.2;
}
.brand-sub {
  font-size: 11px;
  color: var(--ui-text-muted);
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 2px;
}

.nav-pill-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  color: var(--ui-text-muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  white-space: nowrap;
}
.nav-pill-item:hover {
  background: rgba(0, 102, 255, 0.06);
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
  width: 100%;
  padding-top: 8px;
  border-top: 1px solid var(--ui-border-card);
  margin-top: 8px;
}

.app-main-wrap {
  flex: 1;
  min-width: 0;
  padding: 10px 10px 10px 0;
  display: flex;
}
.app-main-wrap.mobile {
  padding: 8px 8px 68px;
}

.app-main-pane {
  flex: 1;
  min-width: 0;
  background: var(--ui-bg-content);
  border: 1px solid var(--ui-border-card);
  border-radius: var(--ui-radius-panel);
  padding: 0 24px 32px;
  overflow-x: clip;
}

.app-main-wrap.mobile .app-main-pane {
  padding: 10px 16px 24px;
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
