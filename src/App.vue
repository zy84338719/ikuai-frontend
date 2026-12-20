<template>
  <a-config-provider
    :locale="zhCN"
    :theme="{
      algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: {
        borderRadius: 8,
        colorPrimary: store.darkMode ? '#3b82f6' : '#0f62fe',
        colorBgBase: store.darkMode ? '#0d1320' : '#ffffff',
        colorBgContainer: store.darkMode ? '#131c2e' : '#ffffff',
        colorBgElevated: store.darkMode ? '#162033' : '#ffffff',
      },
    }"
  >
    <router-view />
  </a-config-provider>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import { theme } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { useAppStore } from '@/stores/app'
import { setGlobalDryRun } from '@/api/client'

const store = useAppStore()
setGlobalDryRun(store.dryRun)
watch(
  () => store.dryRun,
  (val) => setGlobalDryRun(val)
)
</script>
