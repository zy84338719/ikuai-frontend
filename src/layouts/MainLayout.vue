<template>
  <a-config-provider :theme="{ algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm }">
    <div class="app-shell">
      <!-- Borderless Sidebar matching original --ui-bg (#f2f3f4 / #0c0c0d) -->
      <aside v-if="!isMobile" class="app-sidebar" :class="{ collapsed }">
        <!-- Elevated White Rounded Router Switcher Card matching original -->
        <div class="sidebar-top">
          <a-popover v-if="!collapsed" trigger="click" placement="bottomLeft" overlay-class-name="router-picker-pop">
            <template #content>
              <div style="min-width: 220px; display: flex; flex-direction: column; gap: 4px">
                <div
                  v-for="r in store.routers"
                  :key="r.name"
                  class="router-pop-row"
                  :class="{ active: r.name === store.activeRouterId }"
                  @click="onSwitchRouter(r.name)"
                >
                  <div>
                    <div style="font-weight: 500; font-size: 13px">{{ r.name }}</div>
                    <div style="font-size: 11px; color: var(--ui-text-muted)">
                      {{ r.mode === 'agent' ? '跨网 Agent 主动连入' : (r.base_url || '直连路由器') }}
                    </div>
                  </div>
                  <a-tag :color="r.mode === 'agent' ? 'purple' : 'blue'" style="margin: 0; font-size: 10px">
                    {{ r.mode === 'agent' ? 'Agent' : '直连' }}
                  </a-tag>
                </div>
                <a-divider style="margin: 6px 0" />
                <a-button type="link" size="small" style="padding: 0" @click="router.push('/settings?tab=routers')">
                  + 管理 / 添加路由器
                </a-button>
              </div>
            </template>

            <div class="router-pill-card">
              <div class="router-pill-icon">
                <WifiOutlined />
              </div>
              <div class="router-pill-meta">
                <div class="router-pill-name">{{ store.activeRouter?.comment || store.activeRouter?.name || '选择路由器' }}</div>
                <div class="router-pill-sub">
                  <span
                    class="status-dot"
                    :style="{ background: store.activeRouter ? '#22c55e' : '#9ca3af' }"
                  />
                  <span>{{ store.activeRouter ? '在线' : '未选择' }}</span>
                  <span v-if="activeRouterHost"> {{ activeRouterHost }}</span>
                </div>
              </div>
              <SwapOutlined class="router-pill-swap" />
            </div>
          </a-popover>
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
          <div v-if="!collapsed" class="sidebar-footer-tools">
            <a-tooltip :title="store.darkMode ? '浅色模式' : '深色模式'">
              <button type="button" class="sidebar-icon-btn" @click="store.setDarkMode(!store.darkMode)">
                <BulbOutlined />
                <span>{{ store.darkMode ? '浅色' : '深色' }}</span>
              </button>
            </a-tooltip>
            <a-tooltip :title="collapsed ? '展开侧栏' : '收起侧栏'">
              <button type="button" class="sidebar-icon-btn" @click="collapsed = !collapsed">
                <MenuFoldOutlined />
              </button>
            </a-tooltip>
          </div>
        </div>
      </aside>

      <!-- Inset Rounded Main Panel (18px radius matching original) -->
      <div class="app-main-wrap" :class="{ mobile }">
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
  NodeIndexOutlined,
  PoweroffOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  SwapOutlined,
  ToolOutlined,
  WifiOutlined,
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

const activeRouterHost = computed(() => {
  if (store.activeRouter?.name) return store.activeRouter.name
  const url = store.activeRouter?.base_url || ''
  if (!url) return ''
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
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
  padding: 10px 10px 12px;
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
  margin-bottom: 10px;
}

/* Original-matching elevated white router selector card */
.router-pill-card {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 14px;
  background: var(--ui-bg-elevated);
  border: 1px solid var(--ui-border-card);
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.router-pill-card:hover {
  border-color: var(--ui-primary);
}
.router-pill-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgba(0, 102, 255, 0.1);
  color: var(--ui-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  flex-shrink: 0;
}
.router-pill-meta {
  flex: 1;
  min-width: 0;
}
.router-pill-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.router-pill-sub {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--ui-text-muted);
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 2px;
}

.nav-pill-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border-radius: 11px;
  font-size: 13.5px;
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
  font-size: 15.5px;
  flex-shrink: 0;
}

.sidebar-footer {
  width: 100%;
  padding-top: 8px;
  margin-top: 6px;
}

.sidebar-footer-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px 0;
}
.sidebar-icon-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--ui-text-muted);
  font-size: 12px;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 6px;
}
.sidebar-icon-btn:hover {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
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
  padding: 0 24px 28px;
  overflow-x: clip;
  display: flex;
  flex-direction: column;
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
