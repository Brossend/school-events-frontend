import { shallowRef, ref } from 'vue'

export type ResourceOptions = { retainWhileLoading?: boolean }

export function createLatestResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  getContext: () => string,
  { retainWhileLoading = false }: ResourceOptions = {},
) {
  const data = shallowRef<T | null>(null), error = shallowRef<Error | null>(null), pending = ref(false)
  let version = 0, controller: AbortController | undefined
  let loadedContext: string | undefined
  function reset() { version++; controller?.abort(); data.value = null; error.value = null; pending.value = false }
  async function refresh() {
    const current = ++version, context = getContext()
    controller?.abort()
    if (!retainWhileLoading || loadedContext !== context) data.value = null
    error.value = null
    const active = new AbortController()
    controller = active
    pending.value = true
    const valid = () => version === current && !active.signal.aborted && context === getContext()
    try {
      const result = await load(active.signal)
      if (valid()) {
        loadedContext = context
        data.value = result
      }
    } catch (cause) {
      if (valid()) {
        data.value = null
        error.value = cause instanceof Error ? cause : new Error('Не удалось загрузить данные.')
      }
    }
    finally { if (version === current) pending.value = false }
  }
  return { data, error, pending, refresh, reset }
}
