import { createContextMutation } from '~/utils/context-mutation'
export function useTraditionMutation(id: () => string = () => '') {
  const auth = useAuthStore()
  const key = () => `${auth.authenticated}:${auth.user?.id ?? ''}:${auth.tenant?.school_id ?? ''}:${auth.tenant?.role ?? ''}:${auth.systemRole}:${id()}`
  const mutation = createContextMutation(key)
  const snapshots = auth.listSnapshots('traditions')
  watch(key, mutation.reset, { flush: 'sync' })
  onBeforeUnmount(mutation.reset)
  function run<T>(work: (signal: AbortSignal) => Promise<T>) {
    return mutation.run(signal => {
      snapshots.clear()
      return work(signal)
    })
  }
  return { ...mutation, run }
}
