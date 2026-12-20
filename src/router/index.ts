import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '@/layouts/MainLayout.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/wall',
      name: 'wall',
      component: () => import('@/views/WallView.vue'),
      meta: { title: '只读大屏', standalone: true },
    },
    {
      path: '/',
      component: MainLayout,
      children: [
        { path: '', name: 'overview', component: () => import('@/views/OverviewView.vue'), meta: { title: '概览' } },
        { path: 'network', name: 'network', component: () => import('@/views/NetworkView.vue'), meta: { title: '网络' } },
        { path: 'clients', name: 'clients', component: () => import('@/views/ClientsView.vue'), meta: { title: '终端' } },
        { path: 'security', name: 'security', component: () => import('@/views/SecurityView.vue'), meta: { title: '安全与流控' } },
        { path: 'routing', name: 'routing', component: () => import('@/views/RoutingView.vue'), meta: { title: '路由与策略' } },
        { path: 'access', name: 'access', component: () => import('@/views/AccessView.vue'), meta: { title: '接入服务' } },
        { path: 'ops', name: 'ops', component: () => import('@/views/OpsView.vue'), meta: { title: '系统与运维' } },
        { path: 'wol', name: 'wol', component: () => import('@/views/WolView.vue'), meta: { title: '远程开机 WOL' } },
        { path: 'portal', name: 'portal', component: () => import('@/views/PortalView.vue'), meta: { title: '端口台账与公告' } },
        { path: 'docker', name: 'docker', component: () => import('@/views/DockerView.vue'), meta: { title: 'Docker 容器' } },
        { path: 'vm', name: 'vm', component: () => import('@/views/VirtualMachineView.vue'), meta: { title: '虚拟机' } },
        { path: 'disks', name: 'disks', component: () => import('@/views/DiskManagementView.vue'), meta: { title: '磁盘管理' } },
        { path: 'api-tokens', name: 'api-tokens', component: () => import('@/views/ApiTokenView.vue'), meta: { title: 'API Token' } },
        { path: 'files', name: 'files', component: () => import('@/views/FileManagerView.vue'), meta: { title: '文件与存储' } },
        { path: 'diagnostics', name: 'diagnostics', component: () => import('@/views/DiagnosticsView.vue'), meta: { title: '诊断与抓包' } },
        { path: 'advanced', name: 'advanced', component: () => import('@/views/AdvancedCenterView.vue'), meta: { title: '扩展与热备' } },
        { path: 'agents', name: 'agents', component: () => import('@/views/AgentsView.vue'), meta: { title: '跨网 Agent' } },
        { path: 'nas', name: 'nas', component: () => import('@/views/NasView.vue'), meta: { title: 'NAS 联动' } },
        { path: 'assistant', name: 'assistant', component: () => import('@/views/AssistantView.vue'), meta: { title: 'AI 助手' } },
        { path: 'settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { title: '设置' } },
      ],
    },
  ],
})

router.afterEach((to) => {
  const title = (to.meta?.title as string) || 'iKuai'
  document.title = `${title} · iKuai 路由器管理`
})

export default router
