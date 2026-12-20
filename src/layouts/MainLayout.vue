<template>
  <a-config-provider :theme="{ algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm }">
    <div class="app-shell">
      <!-- Collapsible 6-Domain Product Sidebar -->
      <aside
        v-if="!isMobile"
        class="product-sidebar"
        :class="{ collapsed: store.sidebarCollapsed }"
      >
        <!-- Brand & Collapse Header -->
        <div class="sidebar-brand">
          <div class="brand-left" @click="router.push('/')">
            <div class="brand-mark">N</div>
            <div v-if="!store.sidebarCollapsed" class="brand-text">
              <span class="brand-title">iKuai Nexus</span>
              <span class="brand-sub">网络与边缘智管台</span>
            </div>
          </div>
          <button
            type="button"
            class="collapse-btn"
            :title="store.sidebarCollapsed ? '展开导航' : '折叠导航'"
            @click="store.toggleSidebar()"
          >
            <MenuUnfoldOutlined v-if="store.sidebarCollapsed" />
            <MenuFoldOutlined v-else />
          </button>
        </div>

        <!-- Fleet Router Switcher Card -->
        <div class="sidebar-router-wrap">
          <a-popover trigger="click" placement="bottomLeft" overlay-class-name="router-picker-pop">
            <template #content>
              <div style="min-width: 248px; display: flex; flex-direction: column; gap: 4px">
                <div
                  v-for="r in store.routers"
                  :key="r.name"
                  class="router-pop-row"
                  :class="{ active: r.name === store.activeRouterId }"
                  @click="onSwitchRouter(r.name)"
                >
                  <div style="min-width: 0; flex: 1">
                    <div style="font-weight: 600; font-size: 13px; color: var(--ui-text-highlighted)">
                      {{ r.comment || r.name }}
                    </div>
                    <div class="tabular-nums" style="font-size: 11px; color: var(--ui-text-muted)">
                      {{ r.mode === 'agent' ? '跨网 Agent 主动连入' : (r.base_url || '直连路由器') }}
                      <span v-if="r.last_latency > 0"> · {{ r.last_latency }}ms</span>
                    </div>
                  </div>
                  <a-tag :color="r.mode === 'agent' ? 'purple' : 'blue'" style="margin: 0; font-size: 10px">
                    {{ r.mode === 'agent' ? 'Agent' : '直连' }}
                  </a-tag>
                </div>
                <a-divider style="margin: 6px 0" />
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px">
                  <a-button type="primary" size="small" @click="store.onboardingOpen = true">
                    + 接入新路由
                  </a-button>
                  <a-button size="small" @click="router.push('/settings?tab=routers')">
                    路由器清单
                  </a-button>
                  <a-button size="small" @click="router.push('/agents')">
                    Agent
                  </a-button>
                </div>
              </div>
            </template>

            <button type="button" class="router-pill-card" :class="{ compact: store.sidebarCollapsed }">
              <span class="live-dot" :class="{ offline: !store.activeRouter }" />
              <span v-if="!store.sidebarCollapsed" class="router-pill-meta">
                <span class="router-pill-name">{{ routerCardTitle }}</span>
                <span class="router-pill-sub tabular-nums">
                  {{ store.activeRouter ? (store.activeRouter.mode === 'agent' ? '跨网 Agent' : '直连在线') : '未选择路由器' }}
                  <span v-if="activeRouterHost"> · {{ activeRouterHost }}</span>
                </span>
              </span>
              <SwapOutlined v-if="!store.sidebarCollapsed" class="router-pill-swap" />
            </button>
          </a-popover>
        </div>

        <!-- 6-Domain Grouped Navigation -->
        <nav class="sidebar-scroll">
          <div v-for="domain in navDomains" :key="domain.id" class="domain-group">
            <div v-if="!store.sidebarCollapsed" class="domain-title">
              <span class="domain-dot" :style="{ background: domain.color }" />
              <span>{{ domain.title }}</span>
            </div>
            <a-tooltip
              v-for="item in domain.items"
              :key="item.key"
              :title="store.sidebarCollapsed ? item.label : ''"
              placement="right"
            >
              <div
                class="nav-pill-item"
                :class="{ active: selectedKey === item.key, compact: store.sidebarCollapsed }"
                @click="onMenuClick(item.key)"
              >
                <component :is="item.icon" class="nav-icon" />
                <span v-if="!store.sidebarCollapsed" class="nav-label">{{ item.label }}</span>
              </div>
            </a-tooltip>
          </div>
        </nav>

        <!-- Pinned Footer Actions -->
        <div class="sidebar-footer">
          <a-tooltip :title="store.sidebarCollapsed ? '三步接入新路由' : ''" placement="right">
            <div
              class="nav-pill-item accent-item"
              :class="{ compact: store.sidebarCollapsed }"
              @click="store.onboardingOpen = true"
            >
              <PlusCircleOutlined class="nav-icon" style="color: var(--ui-primary)" />
              <span v-if="!store.sidebarCollapsed" class="nav-label" style="color: var(--ui-primary); font-weight: 600">
                接入新路由器
              </span>
            </div>
          </a-tooltip>

          <a-tooltip :title="store.sidebarCollapsed ? '系统设置' : ''" placement="right">
            <div
              class="nav-pill-item"
              :class="{ active: selectedKey === 'settings', compact: store.sidebarCollapsed }"
              @click="onMenuClick('settings')"
            >
              <SettingOutlined class="nav-icon" />
              <span v-if="!store.sidebarCollapsed" class="nav-label">设置与凭据</span>
            </div>
          </a-tooltip>
        </div>
      </aside>

      <!-- Main Workspace Shell -->
      <div
        class="app-main-wrap"
        :class="{ mobile: isMobile, 'sidebar-collapsed': store.sidebarCollapsed && !isMobile }"
      >
        <!-- Top Global Product Command Bar -->
        <header class="global-topbar">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0">
            <a-button v-if="isMobile" size="small" @click="mobileMenuOpen = true">
              <MenuUnfoldOutlined />
            </a-button>
            <div v-if="!isMobile" style="display: flex; align-items: center; gap: 8px; min-width: 0">
              <span style="font-size: 12px; color: var(--ui-text-muted)">{{ currentDomainTitle }}</span>
              <span style="color: var(--ui-text-dimmed)">/</span>
              <strong style="font-size: 13.5px; color: var(--ui-text-highlighted)">{{ currentPageTitle }}</strong>
            </div>
            <a-select
              v-else
              :value="store.activeRouterId"
              size="small"
              style="width: 150px"
              placeholder="选择路由器"
              @change="onSwitchRouter"
            >
              <a-select-option v-for="r in store.routers" :key="r.name" :value="r.name">
                {{ r.comment || r.name }}
              </a-select-option>
            </a-select>
          </div>

          <!-- Center Command Palette Trigger -->
          <button
            v-if="!isMobile"
            type="button"
            class="cmd-bar-trigger"
            @click="store.cmdPaletteOpen = true"
          >
            <SearchOutlined style="font-size: 13px" />
            <span style="flex: 1; text-align: left">搜索功能、切换路由或发起动作...</span>
            <span class="kbd-chip">⌘K</span>
          </button>

          <!-- Right Global Safety & Appearance Controls -->
          <div style="display: flex; align-items: center; gap: 8px">
            <a-tooltip title="开启后全站所有写操作自动附带 dry_run=1，仅生成变更预览不改动实机">
              <button
                type="button"
                class="guard-mode-pill"
                :class="{ dry: store.dryRun }"
                @click="store.setDryRun(!store.dryRun)"
              >
                <span
                  style="width: 7px; height: 7px; border-radius: 50%"
                  :style="{ background: store.dryRun ? 'var(--ui-warning)' : 'var(--ui-success)' }"
                />
                <span v-if="!isMobile">{{ store.dryRun ? '演练护栏 (Dry-Run)' : '实机执行' }}</span>
                <span v-else>{{ store.dryRun ? '演练' : '实机' }}</span>
              </button>
            </a-tooltip>

            <a-tooltip :title="store.darkMode ? '切换亮色主题' : '切换暗色主题'">
              <button type="button" class="topbar-icon-btn" @click="store.setDarkMode(!store.darkMode)">
                <BulbOutlined :style="{ color: store.darkMode ? '#fbbf24' : 'inherit' }" />
              </button>
            </a-tooltip>
          </div>
        </header>

        <!-- Global Dry-Run Guard Banner -->
        <div v-if="store.dryRun" class="dry-run-banner">
          <span>
            <strong>全局安全演练模式已激活（Dry-Run Guard）</strong>：所有写操作均仅生成预览与 Diff 结果，不会修改真实路由器配置。
          </span>
          <a-button size="small" type="link" style="color: var(--ui-warning); padding: 0" @click="store.setDryRun(false)">
            切回实机
          </a-button>
        </div>

        <!-- Routed View Container -->
        <div class="app-main-inner">
          <router-view v-slot="{ Component }">
            <transition name="fade" mode="out-in">
              <component :is="Component" />
            </transition>
          </router-view>
        </div>
      </div>

      <!-- Mobile Full Navigation Drawer -->
      <a-drawer v-model:open="mobileMenuOpen" title="iKuai Nexus 导航" placement="left" :width="270">
        <div v-for="domain in navDomains" :key="domain.id" style="margin-bottom: 14px">
          <div class="domain-title">
            <span class="domain-dot" :style="{ background: domain.color }" />
            <span>{{ domain.title }}</span>
          </div>
          <div
            v-for="item in domain.items"
            :key="item.key"
            class="nav-pill-item"
            :class="{ active: selectedKey === item.key }"
            @click="onMobileNav(item.key)"
          >
            <component :is="item.icon" class="nav-icon" />
            <span class="nav-label">{{ item.label }}</span>
          </div>
        </div>
        <a-divider style="margin: 12px 0" />
        <a-space direction="vertical" style="width: 100%">
          <a-button block type="primary" @click="mobileMenuOpen = false; store.onboardingOpen = true">
            + 接入新路由器
          </a-button>
          <a-button block @click="onMobileNav('settings')">设置与凭据</a-button>
        </a-space>
      </a-drawer>

      <!-- Global Command Palette & 3-Step Onboarding Modal -->
      <CommandPalette />
      <OnboardingModal />
      <FloatingAssistantDrawer />

      <!-- Admin Auth Modal -->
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
    </div>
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
  DesktopOutlined,
  FolderOpenOutlined,
  FundOutlined,
  GlobalOutlined,
  HddOutlined,
  KeyOutlined,
  LaptopOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  NodeIndexOutlined,
  PlusCircleOutlined,
  PoweroffOutlined,
  RadarChartOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  SettingOutlined,
  SwapOutlined,
  ToolOutlined,
} from '@ant-design/icons-vue'
import { setStoredApiKey } from '@/api/client'
import { useAppStore } from '@/stores/app'
import CommandPalette from '@/components/CommandPalette.vue'
import OnboardingModal from '@/components/OnboardingModal.vue'
import FloatingAssistantDrawer from '@/components/FloatingAssistantDrawer.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const isMobile = ref(false)
const mobileMenuOpen = ref(false)
const loginModal = ref(false)
const apiKeyInput = ref('')

const navDomains = [
  {
    id: 'overview',
    title: '全域态势与巡检',
    color: '#0f62fe',
    items: [
      { key: 'overview', label: '态势与舰队总览', icon: DashboardOutlined },
      { key: 'wall', label: '只读挂屏大屏', icon: FundOutlined },
    ],
  },
  {
    id: 'network',
    title: '网络接入与分流',
    color: '#0f6e56',
    items: [
      { key: 'network', label: '接口 · DHCP · VLAN', icon: GlobalOutlined },
      { key: 'portal', label: '端口台账与公告', icon: AuditOutlined },
      { key: 'routing', label: '策略路由 · 对象组', icon: NodeIndexOutlined },
    ],
  },
  {
    id: 'clients',
    title: '终端与安全边界',
    color: '#0f6e56',
    items: [
      { key: 'clients', label: '在线终端与治理', icon: LaptopOutlined },
      { key: 'security', label: 'ACL · 过滤 · 流控', icon: SafetyCertificateOutlined },
    ],
  },
  {
    id: 'compute',
    title: '边缘算力与存储',
    color: '#6366f1',
    items: [
      { key: 'docker', label: 'Docker 与 Compose', icon: ContainerOutlined },
      { key: 'vm', label: 'QEMU 虚拟机与 VNC', icon: DesktopOutlined },
      { key: 'disks', label: '物理磁盘与分区', icon: HddOutlined },
      { key: 'files', label: '文件管理与 RAID', icon: FolderOpenOutlined },
    ],
  },
  {
    id: 'diag',
    title: '互联与智能排障',
    color: '#6366f1',
    items: [
      { key: 'access', label: 'VPN · 无线 · 认证', icon: ApiOutlined },
      { key: 'wol', label: '远程开机 WOL', icon: PoweroffOutlined },
      { key: 'nas', label: 'NAS 联动与快照', icon: CloudSyncOutlined },
      { key: 'diagnostics', label: '诊断 · 抓包 · 组播', icon: RadarChartOutlined },
    ],
  },
  {
    id: 'ops',
    title: '高可用与舰队治理',
    color: '#d97706',
    items: [
      { key: 'advanced', label: '应用市场 · VRRP · 扩展', icon: AppstoreOutlined },
      { key: 'api-tokens', label: 'API Token 管理', icon: KeyOutlined },
      { key: 'ops', label: '系统配置 · 日志 · 备份', icon: ToolOutlined },
      { key: 'agents', label: '跨网 Agent 舰队', icon: CloudSyncOutlined },
      { key: 'assistant', label: 'AI Copilot 与 SOP', icon: RobotOutlined },
    ],
  },
]

const routeMap: Record<string, { path: string; title: string; domain: string }> = {
  overview: { path: '/', title: '态势与舰队总览', domain: '全域态势与巡检' },
  wall: { path: '/wall', title: '只读挂屏大屏', domain: '全域态势与巡检' },
  network: { path: '/network', title: '接口 · DHCP · VLAN', domain: '网络接入与分流' },
  portal: { path: '/portal', title: '端口台账与公告', domain: '网络接入与分流' },
  routing: { path: '/routing', title: '策略路由 · 对象组', domain: '网络接入与分流' },
  clients: { path: '/clients', title: '在线终端与治理', domain: '终端与安全边界' },
  security: { path: '/security', title: 'ACL · 过滤 · 流控', domain: '终端与安全边界' },
  docker: { path: '/docker', title: 'Docker 与 Compose', domain: '边缘算力与存储' },
  vm: { path: '/vm', title: 'QEMU 虚拟机与 VNC', domain: '边缘算力与存储' },
  disks: { path: '/disks', title: '物理磁盘与分区', domain: '边缘算力与存储' },
  files: { path: '/files', title: '文件管理与 RAID', domain: '边缘算力与存储' },
  access: { path: '/access', title: 'VPN · 无线 · 认证', domain: '互联与智能排障' },
  wol: { path: '/wol', title: '远程开机 WOL', domain: '互联与智能排障' },
  nas: { path: '/nas', title: 'NAS 联动与快照', domain: '互联与智能排障' },
  diagnostics: { path: '/diagnostics', title: '诊断 · 抓包 · 组播', domain: '互联与智能排障' },
  advanced: { path: '/advanced', title: '应用市场 · VRRP · 扩展', domain: '高可用与舰队治理' },
  'api-tokens': { path: '/api-tokens', title: 'API Token 管理', domain: '高可用与舰队治理' },
  ops: { path: '/ops', title: '系统配置 · 日志 · 备份', domain: '高可用与舰队治理' },
  agents: { path: '/agents', title: '跨网 Agent 舰队', domain: '高可用与舰队治理' },
  assistant: { path: '/assistant', title: 'AI Copilot 与 SOP', domain: '高可用与舰队治理' },
  settings: { path: '/settings', title: '设置与凭据', domain: '平台配置' },
}

const selectedKey = computed(() => String(route.name || 'overview'))
const currentPageTitle = computed(() => routeMap[selectedKey.value]?.title || String(route.meta?.title || '概览'))
const currentDomainTitle = computed(() => routeMap[selectedKey.value]?.domain || '工作台')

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
    return `${store.activeRouter.comment || store.activeRouter.name}`
  }
  return store.activeRouter.comment || store.activeRouter.name
})

function onMenuClick(key: string) {
  const target = routeMap[key]?.path
  if (target) router.push(target)
}

function onMobileNav(key: string) {
  mobileMenuOpen.value = false
  onMenuClick(key)
}

function onSwitchRouter(val: string) {
  store.setActiveRouter(val)
  router.replace({ path: route.path, query: { ...route.query, _r: String(Date.now()) } })
}

function handleResize() {
  isMobile.value = window.innerWidth < 820
}

async function doLogin() {
  setStoredApiKey(apiKeyInput.value.trim())
  try {
    await store.checkAuth()
    if (store.authenticated) {
      loginModal.value = false
      await store.loadRouters()
      await store.loadFleetHealth()
      await store.loadLLMStatus()
    } else {
      loginModal.value = true
    }
  } catch {}
}

function onGlobalKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  const inInput = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    store.cmdPaletteOpen = !store.cmdPaletteOpen
    return
  }
  if (inInput || e.metaKey || e.ctrlKey || e.altKey) return
  if (pendingG) {
    pendingG = false
    const chordMap: Record<string, string> = {
      o: 'overview',
      n: 'network',
      c: 'clients',
      s: 'security',
      d: 'docker',
      v: 'vm',
      k: 'disks',
      t: 'diagnostics',
      a: 'assistant',
    }
    const dest = chordMap[e.key.toLowerCase()]
    if (dest) {
      e.preventDefault()
      onMenuClick(dest)
    }
    return
  }
  if (e.key.toLowerCase() === 'g') {
    pendingG = true
    if (gTimer) clearTimeout(gTimer)
    gTimer = setTimeout(() => { pendingG = false }, 850)
  }
}

let pendingG = false
let gTimer: ReturnType<typeof setTimeout> | null = null

onMounted(async () => {
  handleResize()
  window.addEventListener('resize', handleResize)
  window.addEventListener('keydown', onGlobalKey)
  try {
    const ok = await store.checkAuth()
    if (!ok) {
      loginModal.value = true
      return
    }
    await store.loadRouters()
    await store.loadFleetHealth()
    await store.loadLLMStatus()
  } catch {
    loginModal.value = true
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('keydown', onGlobalKey)
})
</script>

<style scoped>
.product-sidebar {
  position: fixed;
  left: 0;
  top: 0;
  bottom: 0;
  width: var(--ui-sidebar-w, 224px);
  background: var(--ui-bg-sidebar);
  border-right: 1px solid var(--ui-border-card);
  display: flex;
  flex-direction: column;
  z-index: 35;
  transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}
.product-sidebar.collapsed {
  width: 64px;
}
.sidebar-brand {
  height: 52px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--ui-border-card);
}
.brand-left {
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  min-width: 0;
}
.brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #0f62fe, #3b82f6);
  color: #fff;
  font-weight: 800;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.brand-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ui-text-highlighted);
  letter-spacing: -0.01em;
  line-height: 1.2;
}
.brand-sub {
  font-size: 10.5px;
  color: var(--ui-text-muted);
}
.collapse-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid var(--ui-border-card);
  background: transparent;
  color: var(--ui-text-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.collapse-btn:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
}
.product-sidebar.collapsed .sidebar-brand {
  justify-content: center;
  padding: 0;
}
.product-sidebar.collapsed .brand-left {
  display: none;
}
.product-sidebar.collapsed .collapse-btn {
  border: none;
}
.sidebar-router-wrap {
  padding: 10px 10px 6px;
}
.router-pill-card {
  width: 100%;
  border-radius: 10px;
  border: 1px solid var(--ui-border-card);
  background: var(--ui-bg-elevated);
  padding: 8px 10px;
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s;
}
.router-pill-card:hover {
  border-color: var(--ui-primary);
}
.router-pill-card.compact {
  justify-content: center;
  padding: 10px 0;
}
.router-pill-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.router-pill-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.router-pill-sub {
  font-size: 11px;
  color: var(--ui-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.router-pill-swap {
  font-size: 12px;
  color: var(--ui-text-muted);
}
.sidebar-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 4px 10px 12px;
}
.domain-group {
  margin-bottom: 8px;
}
.domain-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--ui-text-dimmed);
  padding: 8px 8px 4px;
  letter-spacing: 0.3px;
}
.domain-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.nav-pill-item {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 33px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--ui-text);
  cursor: pointer;
  margin-bottom: 2px;
  transition: background 0.14s, color 0.14s;
  user-select: none;
}
.nav-pill-item:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
}
.nav-pill-item.active {
  background: var(--ui-primary-soft);
  color: var(--ui-primary);
  font-weight: 600;
}
.nav-pill-item.compact {
  justify-content: center;
  padding: 0;
}
.nav-icon {
  font-size: 15px;
  flex-shrink: 0;
}
.nav-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sidebar-footer {
  padding: 8px 10px 10px;
  border-top: 1px solid var(--ui-border-card);
}
.cmd-bar-trigger {
  flex: 1;
  max-width: 360px;
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--ui-border-card);
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  font-size: 12.5px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}
.cmd-bar-trigger:hover {
  border-color: var(--ui-primary);
  color: var(--ui-text-highlighted);
}
.kbd-chip {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg-card);
  color: var(--ui-text-muted);
}
.guard-mode-pill {
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--ui-border-card);
  background: var(--ui-bg-card);
  color: var(--ui-text);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.15s;
}
.guard-mode-pill.dry {
  background: var(--ui-warning-soft);
  border-color: var(--ui-warning);
  color: var(--ui-warning);
}
.topbar-icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--ui-border-card);
  background: var(--ui-bg-card);
  color: var(--ui-text);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.topbar-icon-btn:hover {
  background: var(--ui-bg-elevated);
}
.router-pop-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 8px;
  cursor: pointer;
}
.router-pop-row:hover,
.router-pop-row.active {
  background: var(--ui-primary-soft);
}
</style>
