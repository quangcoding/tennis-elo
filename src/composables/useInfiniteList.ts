import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'

export interface InfiniteListOptions {
  initialSize?: number
  step?: number
  rootMargin?: string
}

/**
 * Progressive lazy-rendering helper for long lists.
 * Automatically appends `step` items when `sentinelRef` scrolls near the viewport,
 * while also exposing `loadMore()` as a manual fallback button.
 */
export function useInfiniteList<T>(
  source: Readonly<Ref<T[]>>,
  options: InfiniteListOptions = {},
) {
  const initialSize = options.initialSize ?? 20
  const step = options.step ?? 20
  const rootMargin = options.rootMargin ?? '200px'

  const visibleCount = ref(initialSize)
  const sentinelRef = ref<HTMLElement | null>(null)

  const visibleItems = computed(() => source.value.slice(0, visibleCount.value))
  const hasMore = computed(() => visibleCount.value < source.value.length)
  const remainingCount = computed(() => Math.max(0, source.value.length - visibleCount.value))

  const loadMore = () => {
    if (!hasMore.value) return
    visibleCount.value = Math.min(source.value.length, visibleCount.value + step)
  }

  const reset = () => {
    visibleCount.value = initialSize
  }

  let observer: IntersectionObserver | null = null

  const disconnect = () => {
    if (observer) {
      observer.disconnect()
      observer = null
    }
  }

  watch(
    sentinelRef,
    (el) => {
      disconnect()
      if (!el || typeof IntersectionObserver === 'undefined') return
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            loadMore()
          }
        },
        { rootMargin },
      )
      observer.observe(el)
    },
    { flush: 'post' },
  )

  onBeforeUnmount(disconnect)

  return {
    visibleItems,
    visibleCount,
    hasMore,
    remainingCount,
    sentinelRef,
    loadMore,
    reset,
  }
}
