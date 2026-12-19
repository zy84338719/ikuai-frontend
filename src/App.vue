<template>
  <a-config-provider
    :locale="zhCN"
    :theme="{
      algorithm: store.darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { borderRadius: 8, colorPrimary: '#1677ff' },
    }"
  >
    <router-view />
  </a-config-provider>
</template>

<script setup lang="ts">
import { theme } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
</script>
