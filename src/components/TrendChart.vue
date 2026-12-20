<template>
  <div ref="el" :style="{ width: '100%', height: height ? `${height}px` : '100%', minHeight: height ? `${height}px` : '160px', flex: height ? undefined : 1 }" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, PieChart, BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([LineChart, PieChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

const props = withDefaults(
  defineProps<{
    option: any
    height?: number
    dark?: boolean
  }>(),
  { height: 0, dark: false }
)

const el = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

function render() {
  if (!el.value) return
  if (chart) {
    chart.dispose()
    chart = null
  }
  chart = echarts.init(el.value, props.dark ? 'dark' : undefined, {
    backgroundColor: 'transparent',
  })
  chart.setOption(props.option || {})
}

function onResize() {
  chart?.resize()
}

onMounted(() => {
  render()
  window.addEventListener('resize', onResize)
})

watch(
  () => [props.option, props.dark],
  (_, prev) => {
    if (!chart || (prev && prev[1] !== props.dark)) {
      render()
    } else {
      chart.setOption({ backgroundColor: 'transparent', ...(props.option || {}) }, true)
    }
  },
  { deep: true }
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})
</script>
