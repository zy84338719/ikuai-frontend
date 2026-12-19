import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:9997', changeOrigin: true },
      '/health': { target: 'http://127.0.0.1:9997', changeOrigin: true },
      '/ready': { target: 'http://127.0.0.1:9997', changeOrigin: true },
      '/version': { target: 'http://127.0.0.1:9997', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'echarts', test: /node_modules[\\/]echarts/ },
            { name: 'antdv', test: /node_modules[\\/](ant-design-vue|@ant-design)/ },
          ],
        },
      },
    },
  },
})
