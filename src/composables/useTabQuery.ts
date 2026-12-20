import { ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * Synchronizes a view's active tab ref with the `?tab=` URL query parameter
 * so deep links, browser back/forward, and cross-page shortcuts work seamlessly.
 */
export function useTabQuery<T extends string>(
  validKeys: readonly T[],
  defaultTab: T,
  onChange?: (tab: T) => void
): Ref<T> {
  const route = useRoute()
  const router = useRouter()

  function parseTab(raw: unknown): T {
    const s = Array.isArray(raw) ? String(raw[0] || '') : String(raw || '')
    return (validKeys as readonly string[]).includes(s) ? (s as T) : defaultTab
  }

  const tab = ref<T>(parseTab(route.query.tab)) as Ref<T>

  watch(tab, (val) => {
    const cur = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
    if (cur !== val) {
      router.replace({ query: { ...route.query, tab: val } })
    }
    onChange?.(val)
  })

  watch(
    () => route.query.tab,
    (raw) => {
      const next = parseTab(raw)
      if (next !== tab.value) {
        tab.value = next
      }
    }
  )

  return tab
}
