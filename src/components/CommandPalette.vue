<template>
  <a-modal
    v-model:open="store.cmdPaletteOpen"
    :footer="null"
    :closable="false"
    width="560px"
    :body-style="{ padding: '0' }"
  >
    <div style="padding: 12px 14px; border-bottom: 1px solid var(--ui-border-card); display: flex; align-items: center; gap: 10px">
      <span style="font-size: 16px; color: var(--ui-primary)">⌘K</span>
      <input
        ref="inputRef"
        v-model="query"
        placeholder="搜索功能页、切换路由器、开启演练护栏或唤起 AI..."
        style="flex: 1; border: none; outline: none; background: transparent; color: var(--ui-text-highlighted); font-size: 14px"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="runActive"
      />
      <span style="font-size: 11px; color: var(--ui-text-muted); padding: 2px 6px; border-radius: 4px; background: var(--ui-bg-elevated)">ESC</span>
    </div>

    <div style="max-height: 360px; overflow-y: auto; padding: 8px">
      <div
        v-for="(item, idx) in filteredItems"
        :key="item.id"
        :style="{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '9px 11px',
          borderRadius: '8px',
          cursor: 'pointer',
          background: idx === activeIdx ? 'var(--ui-primary-soft)' : 'transparent',
          color: idx === activeIdx ? 'var(--ui-primary)' : 'var(--ui-text)',
        }"
        @mouseenter="activeIdx = idx"
        @click="execItem(item)"
      >
        <div style="display: flex; align-items: center; gap: 8px; min-width: 0">
          <span style="font-weight: 500; font-size: 13px">{{ item.label }}</span>
          <span v-if="item.hint" style="font-size: 11.5px; color: var(--ui-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
            · {{ item.hint }}
          </span>
        </div>
        <a-tag :color="item.tagColor || 'default'" style="margin: 0; font-size: 11px">{{ item.tag }}</a-tag>
      </div>
      <div v-if="filteredItems.length === 0" style="text-align: center; padding: 28px; color: var(--ui-text-muted); font-size: 13px">
        未找到匹配命令，试试输入「磁盘」「封禁」「API Token」或路由 IP
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { useAppStore } from '@/stores/app'

interface CmdItem {
  id: string
  label: string
  hint?: string
  tag: string
  tagColor?: string
  keywords: string
  run: () => void
}

const store = useAppStore()
const router = useRouter()
const query = ref('')
const activeIdx = ref(0)
const inputRef = ref<HTMLInputElement | null>(null)

const staticPages = [
  { path: '/', label: '全域态势与实时概览', hint: 'CPU / 内存 / 实时速率 / 1h 趋势 / 舰队健康', tag: '态势', kw: '概览 态势 overview fleet 舰队 健康' },
  { path: '/wall', label: '只读挂屏大屏 (Wall Mode)', hint: '适合投屏展示的核心指标大屏', tag: '态势', kw: '大屏 投屏 wall 挂屏' },
  { path: '/network', label: '接口 · DHCP · VLAN · DNS · PPPoE', hint: '物理网口、局域网、IPv4/IPv6 租约、VLAN', tag: '网络', kw: '网络 wan lan dhcp dns vlan pppoe nat dmz' },
  { path: '/portal', label: '端口映射台账与配额公告', hint: '外网端口冲突检测、账号配额与规则对账', tag: '网络', kw: '端口映射 dnat 台账 冲突 配额 公告' },
  { path: '/routing', label: '策略路由 · 多线负载 · 对象组', hint: '静态路由、分流规则、7 类可复用对象组与引用检查', tag: '网络', kw: '路由 静态路由 负载 分流 对象组 ip mac 端口 域名' },
  { path: '/clients', label: '在线终端与快捷治理', hint: 'IPv4/IPv6 在线离线、限时封禁、转静态、WOL', tag: '终端', kw: '终端 客户端 ip mac 封禁 限速 流量 wol' },
  { path: '/security', label: 'ACL · MAC 过滤 · URL 与流控', hint: '防火墙规则、黑白名单、IP/MAC 限速、连接数', tag: '安全', kw: '安全 acl mac 防火墙 黑名单 url 限速 流控 连接数' },
  { path: '/access', label: 'VPN 隧道 · 无线 · Web 认证', hint: 'PPTP / L2TP / OpenVPN / WireGuard / Wi-Fi / 认证', tag: '互联', kw: 'vpn wireguard openvpn l2tp pptp 无线 wifi 认证' },
  { path: '/docker', label: 'Docker 容器与 Compose', hint: '容器生命周期、镜像仓库、网络、自动更新检查', tag: '算力', kw: 'docker 容器 镜像 compose 更新' },
  { path: '/vm', label: 'QEMU / KVM 虚拟机', hint: '虚拟机启停、快照管理、KVM 检测与 noVNC 控制台', tag: '算力', kw: '虚拟机 vm qemu kvm 快照 vnc' },
  { path: '/disks', label: '物理磁盘与分区管理', hint: '磁盘容量、业务用途绑定、重新分区、格式化', tag: '存储', kw: '磁盘 分区 硬盘 ssd 格式化 绑定 storage' },
  { path: '/files', label: '文件管理 (file_mgmt) 与 RAID', hint: '目录浏览、新建/重命名/删除、RAID 阵列', tag: '存储', kw: '文件 file 目录 raid 阵列' },
  { path: '/diagnostics', label: '网络诊断 · 抓包 · 组播 IPTV', hint: 'Ping / Traceroute / 宽带测速 / iPerf / tcpdump / IGMP / IPTV', tag: '排障', kw: 'ping trace 测速 iperf 抓包 tcpdump 组播 igmp iptv udpxy' },
  { path: '/advanced', label: '应用市场 · 双机热备 · 扩展服务', hint: 'App Market、VRRP、DDNS、定时重启、自定义协议、推送、证书、看门狗', tag: '治理', kw: '应用市场 appmarket vrrp 热备 ddns 重启 协议 推送 ssl 防火墙 看门狗' },
  { path: '/api-tokens', label: 'API Token 管理 (/apiTokenAdd)', hint: '路由器 API 令牌查看、创建与吊销', tag: '安全', kw: 'api token 令牌 密钥' },
  { path: '/wol', label: '远程开机中心 (WOL)', hint: '设备名录、企业微信机器人、小爱巴法云与唤醒记录', tag: '互联', kw: 'wol 远程开机 唤醒 微信 小爱 bemfa' },
  { path: '/nas', label: 'NAS 联动与快照导出', hint: '群晖/飞牛配置快照、诊断包与 CSV 导出', tag: '互联', kw: 'nas 群晖 飞牛 快照 导出 csv' },
  { path: '/ops', label: '系统配置 · 日志 · 审计与备份', hint: '系统日志、可编辑系统/FTP/Samba/SNMP、备份恢复、审计账本', tag: '治理', kw: '系统 日志 备份 恢复 升级 ftp samba snmp 审计 看门狗' },
  { path: '/agents', label: '跨网 Agent 舰队管理', hint: '配对令牌、权限上限、上报间隔与暂停控制', tag: '治理', kw: 'agent 跨网 配对 分支' },
  { path: '/settings', label: '设置（路由器 / AI 模型 / 偏好）', hint: '管理路由器凭据、大模型配置与外观主题', tag: '设置', kw: '设置 凭据 token 密码 llm ai 主题 偏好' },
]

const items = computed<CmdItem[]>(() => {
  const list: CmdItem[] = []
  // 1. Registered routers
  for (const r of store.routers) {
    list.push({
      id: `router-${r.name}`,
      label: `切换路由器：${r.comment || r.name}`,
      hint: `${r.mode === 'agent' ? '跨网 Agent' : '直连'} ${r.base_url || ''} ${r.name === store.activeRouterId ? '(当前)' : ''}`,
      tag: '路由器',
      tagColor: r.mode === 'agent' ? 'purple' : 'blue',
      keywords: `${r.name} ${r.comment} ${r.base_url} 路由 切换`,
      run: () => {
        store.setActiveRouter(r.name)
        const cur = router.currentRoute.value
        router.replace({ path: cur.path, query: { ...cur.query, _r: String(Date.now()) } })
        message.success(`已切换至路由器 ${r.comment || r.name}`)
      },
    })
  }
  // 2. Quick product actions
  list.push(
    {
      id: 'act-dryrun',
      label: store.dryRun ? '关闭全局 Dry-Run 演练护栏（切回实机执行）' : '开启全局 Dry-Run 演练护栏（所有写操作仅预览）',
      tag: '安全护栏',
      tagColor: store.dryRun ? 'orange' : 'green',
      keywords: 'dry run 演练 护栏 安全 实机 预览',
      run: () => {
        store.setDryRun(!store.dryRun)
        message.info(store.dryRun ? '已开启全局演练模式 (Dry-Run)' : '已切换回实机执行模式')
      },
    },
    {
      id: 'act-onboard',
      label: '三步接入新路由器（直连 / 跨网 Agent 向导）',
      hint: '自动探测固件版本与 Docker/虚拟机/磁盘能力',
      tag: '接入',
      tagColor: 'blue',
      keywords: '接入 添加 新增 路由器 向导 onboarding',
      run: () => {
        store.onboardingOpen = true
      },
    },
    {
      id: 'act-ai',
      label: '唤起 AI Copilot（携带当前路由与页面上下文）',
      tag: 'AI',
      tagColor: 'cyan',
      keywords: 'ai copilot 助手 巡检 sop 诊断',
      run: () => {
        store.openCopilotWithPrompt(`请帮我分析当前路由器 ${store.activeRouterId || ''} 的健康状况与待处理风险`)
      },
    },
    {
      id: 'act-theme',
      label: store.darkMode ? '切换至亮色主题' : '切换至暗色主题',
      tag: '外观',
      keywords: '主题 暗色 亮色 dark light theme',
      run: () => store.setDarkMode(!store.darkMode),
    }
  )
  // 3. All pages
  for (const p of staticPages) {
    list.push({
      id: `page-${p.path}`,
      label: p.label,
      hint: p.hint,
      tag: p.tag,
      keywords: `${p.label} ${p.kw}`,
      run: () => router.push(p.path),
    })
  }
  return list
})

const filteredItems = computed(() => {
  const kw = query.value.trim().toLowerCase()
  if (!kw) return items.value.slice(0, 14)
  return items.value
    .filter((it) => `${it.label} ${it.hint || ''} ${it.keywords}`.toLowerCase().includes(kw))
    .slice(0, 16)
})

watch(
  () => store.cmdPaletteOpen,
  async (open) => {
    if (open) {
      query.value = ''
      activeIdx.value = 0
      await nextTick()
      inputRef.value?.focus()
    }
  }
)

watch(query, () => {
  activeIdx.value = 0
})

function move(delta: number) {
  if (!filteredItems.value.length) return
  activeIdx.value = (activeIdx.value + delta + filteredItems.value.length) % filteredItems.value.length
}

function runActive() {
  const target = filteredItems.value[activeIdx.value]
  if (target) execItem(target)
}

function execItem(item: CmdItem) {
  store.cmdPaletteOpen = false
  item.run()
}
</script>
