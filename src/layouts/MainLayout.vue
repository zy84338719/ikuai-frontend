<template>
  <a-config-provider :theme="{ algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm }">
    <a-layout style="min-height: 100vh">
      <a-layout-sider
        v-model:collapsed="collapsed"
        collapsible
        :theme="store.darkMode ? 'dark' : 'light'"
        :width="228"
        :style="{ borderRight: '1px solid var(--app-border)' }"
      >
        <div style="padding: 12px 12px 8px">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px" v-if="!collapsed">
            <div
              style="width: 28px; height: 28px; border-radius: 8px; background: #1677ff; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px"
            >
              iK
            </div>
            <div style="min-width: 0">
              <div style="font-weight: 600; font-size: 14px; line-height: 1.2">iKuai 管理台</div>
              <div style="font-size: 11px; color: var(--app-muted)">CloudWeGo + oekit</div>
            </div>
          </div>

          <a-select
            v-if="!collapsed"
            :value="store.activeRouterId"
            style="width: 100%"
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

        <a-menu
          mode="inline"
          :theme="store.darkMode ? 'dark' : 'light'"
          :selected-keys="[selectedKey]"
          @click="onMenuClick"
        >
          <a-menu-item key="overview"><DashboardOutlined /><span>概览</span></a-menu-item>
          <a-menu-item key="network"><GlobalOutlined /><span>网络</span></a-menu-item>
          <a-menu-item key="clients"><LaptopOutlined /><span>终端</span></a-menu-item>
          <a-menu-item key="security"><SafetyCertificateOutlined /><span>安全与流控</span></a-menu-item>
          <a-menu-item key="routing"><NodeIndexOutlined /><span>路由与策略</span></a-menu-item>
          <a-menu-item key="access"><ApiOutlined /><span>接入服务</span></a-menu-item>
          <a-menu-item key="ops"><ToolOutlined /><span>系统与运维</span></a-menu-item>
          <a-menu-item key="wol"><PoweroffOutlined /><span>远程开机 WOL</span></a-menu-item>
          <a-menu-item key="portal"><AuditOutlined /><span>端口台账与公告</span></a-menu-item>
          <a-menu-item key="docker"><ContainerOutlined /><span>Docker 容器</span></a-menu-item>
          <a-menu-item key="agents"><CloudSyncOutlined /><span>跨网 Agent</span></a-menu-item>
          <a-menu-item key="nas"><DatabaseOutlined /><span>NAS 联动</span></a-menu-item>
          <a-menu-item key="wall"><FundOutlined /><span>只读大屏</span></a-menu-item>
          <a-menu-item key="assistant"><RobotOutlined /><span>AI 助手</span></a-menu-item>
        </a-menu>

        <div style="padding: 12px; border-top: 1px solid var(--app-border)">
          <a-menu
            mode="inline"
            :theme="store.darkMode ? 'dark' : 'light'"
            :selected-keys="[selectedKey]"
            @click="onMenuClick"
            style="border: none"
          >
            <a-menu-item key="settings"><SettingOutlined /><span>设置</span></a-menu-item>
          </a-menu>
        </div>
      </a-layout-sider>

      <a-layout>
        <a-layout-header
          :style="{
            background: 'var(--app-surface)',
            borderBottom: '1px solid var(--app-border)',
            padding: '0 20px',
            height: '52px',
            lineHeight: '52px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }"
        >
          <div style="display: flex; align-items: center; gap: 10px; overflow: hidden">
            <a-badge
              :status="store.activeRouter?.last_status === 'online' ? 'success' : 'warning'"
            />
            <span style="font-weight: 600">{{ store.activeRouter?.name || '未添加路由器' }}</span>
            <a-tag v-if="store.activeRouter" :color="store.activeRouter.mode === 'agent' ? 'purple' : 'cyan'">
              {{ store.activeRouter.mode === 'agent' ? '跨网 Agent' : '直连模式' }}
            </a-tag>
            <span v-if="store.activeRouter?.router_version" style="font-size: 12px; color: var(--app-muted)">
              {{ store.activeRouter.router_version }}
            </span>
          </div>
          <div style="display: flex; align-items: center; gap: 8px">
            <a-tooltip title="只读大屏">
              <a-button size="small" @click="router.push('/wall')"><FundOutlined /></a-button>
            </a-tooltip>
            <a-tooltip :title="store.darkMode ? '切换浅色' : '切换深色'">
              <a-button size="small" @click="store.setDarkMode(!store.darkMode)">
                <BulbOutlined />
              </a-button>
            </a-tooltip>
          </div>
        </a-layout-header>

        <a-layout-content style="padding: 20px; overflow-y: auto">
          <router-view />
        </a-layout-content>
      </a-layout>
    </a-layout>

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
import { computed, onMounted, ref } from 'vue'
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
const loginModal = ref(false)
const apiKeyInput = ref('')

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

function onMenuClick(info: { key: string }) {
  const target = routeMap[info.key]
  if (target) router.push(target)
}

function onSwitchRouter(val: string) {
  store.setActiveRouter(val)
  // Reload current view data smoothly by re-pushing current path with query epoch.
  router.replace({ path: route.path, query: { ...route.query, _r: String(Date.now()) } })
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
  } catch {
    // Toast handled by api client.
  }
}

onMounted(async () => {
  try {
    const ok = await store.checkAuth()
    if (!ok) {
      loginModal.value = true
      return
    }
    await store.loadRouters()
    await store.loadLLMStatus()
  } catch {
    // Keep layout responsive even if initial check fails.
  }
})
</script>
