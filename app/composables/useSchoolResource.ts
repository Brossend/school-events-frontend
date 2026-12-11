import { createLatestResource, type ResourceOptions } from '~/utils/latest-resource'

export function useSchoolResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  dependencies: () => unknown = () => null,
  enabled: () => boolean = () => true,
  options?: ResourceOptions,
) {
  const auth = useAuthStore()
  const context = () => JSON.stringify([auth.user?.id, auth.tenant?.school_id, auth.tenant?.role, auth.systemRole])
  const resource = createLatestResource(load, context, options)
  watch(() => [context(), dependencies(), enabled()], () => {
    if (auth.tenant && enabled()) void resource.refresh()
    else resource.reset()
  }, { immediate: true, flush: 'sync', deep: true })
  onBeforeUnmount(resource.reset)
  return resource
}
