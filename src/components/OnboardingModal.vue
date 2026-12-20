<template>
  <a-modal
    v-model:open="store.onboardingOpen"
    title="三步接入新路由器"
    width="560px"
    :footer="null"
  >
    <a-steps :current="step - 1" size="small" style="margin-bottom: 18px">
      <a-step title="接入方式" />
      <a-step title="凭据配置" />
      <a-step title="连通与画像" />
    </a-steps>

    <!-- Step 1: Choose Direct vs Cross-network Agent -->
    <div v-if="step === 1">
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px">
        <div
          class="fleet-strip-card"
          :style="{ borderColor: mode === 'direct' ? 'var(--ui-primary)' : undefined, background: mode === 'direct' ? 'var(--ui-primary-soft)' : undefined }"
          @click="mode = 'direct'"
        >
          <div style="font-weight: 600; font-size: 14px; color: var(--ui-text-highlighted); margin-bottom: 4px">局域网直连路由器</div>
          <div style="font-size: 12px; color: var(--ui-text-muted); line-height: 1.5">
            中心侧可直接访问路由器管理 IP。支持同时配置 v4 API Token 与 Web 管理凭据（解锁 Docker / 虚拟机 / 磁盘分区）。
          </div>
        </div>
        <div
          class="fleet-strip-card"
          :style="{ borderColor: mode === 'agent' ? 'var(--ui-primary)' : undefined, background: mode === 'agent' ? 'var(--ui-primary-soft)' : undefined }"
          @click="mode = 'agent'"
        >
          <div style="font-weight: 600; font-size: 14px; color: var(--ui-text-highlighted); margin-bottom: 4px">跨网 Agent 主动连入</div>
          <div style="font-size: 12px; color: var(--ui-text-muted); line-height: 1.5">
            分支门店或无公网 IP 路由器运行 ikuai-agent，通过 Kitex 双向流主动连入，无需开端口。
          </div>
        </div>
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 8px">
        <a-button @click="store.onboardingOpen = false">取消</a-button>
        <a-button v-if="mode === 'agent'" type="primary" @click="goAgents">前往跨网 Agent 配对 →</a-button>
        <a-button v-else type="primary" @click="step = 2">下一步：填写凭据</a-button>
      </div>
    </div>

    <!-- Step 2: Direct Credentials -->
    <div v-else-if="step === 2">
      <a-form layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="路由标识 (英文唯一名)" required>
              <a-input v-model:value="form.name" placeholder="如 hq-router" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="显示备注">
              <a-input v-model:value="form.comment" placeholder="如 总部主路由" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="管理地址 (base_url)" required>
          <a-input v-model:value="form.base_url" placeholder="https://10.10.30.254" />
        </a-form-item>
        <a-form-item label="v4 API Token">
          <a-input-password v-model:value="form.token" placeholder="爱快后台「系统设置 → API Token」生成" />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="可选 Web 账号（解锁 Docker / VM / 磁盘）">
              <a-input v-model:value="form.username" placeholder="admin" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="可选 Web 密码（AES-256-GCM 加密存储）">
              <a-input-password v-model:value="form.password" placeholder="留空则跳过 /Action/call" />
            </a-form-item>
          </a-col>
        </a-row>
        <div style="display: flex; justify-content: space-between; margin-top: 8px">
          <a-checkbox v-model:checked="form.insecure">跳过自签名 TLS 证书校验</a-checkbox>
          <a-space>
            <a-button @click="step = 1">上一步</a-button>
            <a-button type="primary" :loading="probing" @click="createAndProbe">保存并探测连通性</a-button>
          </a-space>
        </div>
      </a-form>
    </div>

    <!-- Step 3: Probe Result -->
    <div v-else>
      <a-alert
        :type="probeResult.ok ? 'success' : 'warning'"
        show-icon
        :message="probeResult.ok ? '路由器连通性验证通过，已自动纳管' : `已保存配置，但探测未通过：${probeResult.error || '请检查网络与凭据'}`"
        style="margin-bottom: 14px"
      />
      <div class="stat-grid" style="grid-template-columns: repeat(3, 1fr); margin-bottom: 16px">
        <div class="stat-card">
          <div class="stat-label">固件版本</div>
          <div class="stat-value" style="font-size: 16px">{{ probeResult.version || 'iKuai OS 4.x' }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">往返延迟</div>
          <div class="stat-value tabular-nums" style="font-size: 16px">{{ probeResult.latency_ms || 0 }} ms</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Web 会话能力</div>
          <div class="stat-value" style="font-size: 16px; color: var(--ui-success)">
            {{ form.username && form.password ? '已解锁全套' : '基础 REST' }}
          </div>
        </div>
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 8px">
        <a-button @click="resetAndClose">完成</a-button>
        <a-button type="primary" @click="enterNewRouter">立即进入工作台 →</a-button>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { api } from '@/api/client'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const router = useRouter()

const step = ref(1)
const mode = ref<'direct' | 'agent'>('direct')
const probing = ref(false)
const probeResult = ref<{ ok: boolean; version?: string; latency_ms?: number; error?: string }>({ ok: false })

const form = ref({
  name: '',
  comment: '',
  base_url: 'https://',
  token: '',
  username: '',
  password: '',
  insecure: true,
})

function goAgents() {
  store.onboardingOpen = false
  router.push('/agents')
}

async function createAndProbe() {
  if (!form.value.name.trim() || !form.value.base_url.trim()) {
    message.warning('请填写路由标识和管理地址')
    return
  }
  if (!form.value.token.trim() && (!form.value.username.trim() || !form.value.password.trim())) {
    message.warning('请至少配置 API Token 或 Web 管理账号/密码')
    return
  }
  probing.value = true
  const createdName = form.value.name.trim()
  try {
    await api.post('/api/v1/routers', {
      name: createdName,
      mode: 'direct',
      base_url: form.value.base_url.trim(),
      token: form.value.token.trim(),
      username: form.value.username.trim(),
      password: form.value.password,
      insecure: form.value.insecure,
      timeout: 15,
      comment: form.value.comment.trim(),
    })
    await store.loadRouters()
    store.setActiveRouter(createdName)
    try {
      const tr = await api.post<{ ok: boolean; version?: string; latency_ms?: number; error?: string }>(
        `/api/v1/routers/${encodeURIComponent(createdName)}/test`,
        undefined,
        { silent: true }
      )
      probeResult.value = tr || { ok: true }
    } catch (e: any) {
      probeResult.value = { ok: false, error: e?.message || '探测超时' }
    }
    step.value = 3
  } catch (e: any) {
    message.error(e?.message || '保存路由器失败')
  } finally {
    probing.value = false
  }
}

function resetAndClose() {
  store.onboardingOpen = false
  step.value = 1
  form.value = { name: '', comment: '', base_url: 'https://', token: '', username: '', password: '', insecure: true }
}

function enterNewRouter() {
  resetAndClose()
  router.push('/')
}
</script>
