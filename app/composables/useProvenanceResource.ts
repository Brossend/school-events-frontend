import { createLatestResource, type ResourceOptions } from '~/utils/latest-resource'
import { canReviewSources } from '~/utils/provenance'
export function useProvenanceResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  dependencies: () => unknown = () => null,
  enabled: () => boolean = () => true,
  options?: ResourceOptions,
) {
  const auth = useAuthStore()
  const context = () => JSON.stringify([auth.authenticated, auth.user?.id, auth.tenant?.school_id, auth.tenant?.role, auth.systemRole])
  const snapshots = options?.snapshotList ? auth.listSnapshots<T>(options.snapshotList) : undefined
  const resource = createLatestResource(load, context, options, snapshots && { list: snapshots, query: dependencies })
  watch(() => [context(), dependencies(), enabled()], () => {
    if (auth.authenticated && (auth.tenant || canReviewSources(auth.systemRole)) && enabled()) void resource.refresh()
    else resource.reset()
  }, { immediate: true, flush: 'sync', deep: true })
  onBeforeUnmount(resource.reset)
  return resource
}
