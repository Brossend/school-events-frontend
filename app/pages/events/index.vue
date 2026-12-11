<script setup lang="ts">
import { onBeforeRouteLeave } from 'vue-router'
import type { RegistryPage, RegistryQuery } from '~/types/registry'
import { createRegistryController } from '~/utils/registry-controller'
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Мои сценарии · Школьные события' })
const auth=useAuthStore(),context=()=>({user:auth.user?.id??'',school:auth.tenant?.school_id??'',role:auth.tenant?.role??'',authenticated:auth.authenticated})
const identity=computed(()=>JSON.stringify(context())),ctrl=createRegistryController(useRegistryApi(),context,{getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value),removeItem:key=>sessionStorage.removeItem(key)}, undefined, auth.listSnapshots<RegistryPage>('registry'))
const {query,page,listError,loading,dialog,busy}=ctrl
const mutations=computed(()=>auth.authenticated&&!!auth.tenant&&['teacher','school_admin'].includes(auth.tenant.role))
const workspace = useTemplateRef('workspace')
const scrollRegion = () => workspace.value?.closest<HTMLElement>('.app-content')
let restore = auth.registryViewport
let entered = false

watch(identity, (_, previous) => {
  if (previous !== undefined) {
    restore = null
    const region = scrollRegion()
    if (region) region.scrollTop = 0
  }
  ctrl.reset()
  if (!auth.authenticated || !auth.tenant) return
  if (restore) void ctrl.setQuery(restore.query)
  else void ctrl.refresh()
}, { immediate: true, flush: 'sync' })

watch([workspace, page, loading], () => {
  const region = scrollRegion()
  if (!region) return
  if (!entered) {
    entered = true
    region.scrollTop = 0
  }
  if (!restore || !page.value) return
  if (loading.value && restore.top > region.scrollHeight - region.clientHeight) return
  const saved = restore
  restore = null
  region.scrollTop = saved.top
  if (saved.scenario && [document.body, region].includes(document.activeElement as HTMLElement)) {
    workspace.value?.querySelector<HTMLElement>(`[data-scenario="${CSS.escape(saved.scenario)}"] h2 a`)?.focus({ preventScroll: true })
  }
}, { flush: 'post' })

onBeforeRouteLeave(to => {
  if (!auth.tenant || !auth.authenticated) return
  auth.registryViewport = {
    query: { ...query.value },
    top: restore?.top ?? scrollRegion()?.scrollTop ?? 0,
    scenario: /^\/(?:scenarios|events)\/([^/]+)/.exec(to.path)?.[1] ?? '',
  }
})

function changeQuery(patch: Partial<RegistryQuery>) {
  if (busy.value) return
  restore = null
  const results = workspace.value?.querySelector<HTMLElement>('.registry-results')
  const region = scrollRegion()
  if (patch.page && results && region) {
    if (results.getBoundingClientRect().top < region.getBoundingClientRect().top) {
      results.scrollIntoView({ block: 'start' })
    }
    results.focus({ preventScroll: true })
  }
  void ctrl.setQuery(patch)
}
onBeforeUnmount(ctrl.reset)
</script>
<template><div ref="workspace"><RegistryWorkspace :key="identity" :query="query" :page="page" :error="listError" :loading="loading" :dialog="dialog" :busy="busy" :mutations="mutations" @change="changeQuery" @refresh="ctrl.refresh" @action="ctrl.prepare" @close="ctrl.close" @confirm="ctrl.confirm" @reconcile="ctrl.reconcile" @prepare-again="ctrl.prepareAgain" /></div></template>
