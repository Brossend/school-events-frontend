import { defineStore } from 'pinia'
import { shallowRef, watch } from 'vue'
import type { LoginInput, SessionProfile, Tenant } from '~/types/auth'
import type { RegistryQuery } from '~/types/registry'
import { ApiError } from '~/utils/api-error'
import { parseSessionProfile } from '~/utils/session'
import { createListSnapshots } from '~/utils/list-snapshots'

export const useAuthStore = defineStore('auth', () => {
  const nuxtApp = useNuxtApp()
  const profile = ref<SessionProfile | null>(null)
  const tenant = ref<Tenant | null>(null)
  const initialized = ref(false)
  const busy = ref(false)
  const bootstrapError = ref('')
  const user = computed(() => profile.value?.user)
  const schools = computed(() => profile.value?.schools ?? [])
  const authenticated = computed(() => !!user.value)
  const systemRole = computed(() => user.value?.system_role ?? 'none')
  const needsSchool = computed(() => authenticated.value && schools.value.length > 0 && !tenant.value)
  const snapshots = createListSnapshots()
  const registryViewport = shallowRef<{ query: RegistryQuery; top: number; scenario: string } | null>(null)
  watch(() => JSON.stringify([user.value?.id, tenant.value?.school_id, tenant.value?.role, systemRole.value]),
    () => { snapshots.clear(); registryViewport.value = null }, { flush: 'sync' })
  let initialization: Promise<void> | undefined
  let schoolSelection = 0
  const schoolKey = computed(() => `school-events:selected-school:${user.value?.id}`)

  function savedSchool() {
    try { return window.localStorage.getItem(schoolKey.value) }
    catch { return null }
  }

  function clear() { schoolSelection++; profile.value = null; tenant.value = null; bootstrapError.value = ''; busy.value = false }

  async function selectSchool(id: string) {
    if (!schools.value.some(s => s.school_id === id)) throw new Error('Школа недоступна в вашем профиле.')
    const selection = ++schoolSelection
    busy.value = true
    try {
      const result = await nuxtApp.$api.request('get', '/tenant/current', { schoolId: id })
      if (selection !== schoolSelection) return
      tenant.value = result.data
      try { window.localStorage.setItem(schoolKey.value, result.data.school_id) }
      catch { /* Выбор остаётся в памяти, если браузер запретил хранилище. */ }
    } finally { if (selection === schoolSelection) busy.value = false }
  }

  async function applyProfile(payload: unknown) {
    const next = parseSessionProfile(payload)
    const previousSchool = user.value?.id === next.user.id ? tenant.value?.school_id : undefined
    schoolSelection++
    profile.value = next
    tenant.value = null
    const preferred = previousSchool ?? savedSchool()
    const selected = schools.value.find(s => s.school_id === preferred) ?? schools.value.find(s => s.is_default) ?? (schools.value.length === 1 ? schools.value[0] : undefined)
    if (selected) await selectSchool(selected.school_id)
    else busy.value = false
  }

  async function initialize(force = false) {
    if (initialized.value && !force) return
    if (initialization) return initialization
    initialization = (async () => {
      bootstrapError.value = ''
      try { await applyProfile(await nuxtApp.$api.request('get', '/auth/me', { tenant: false, redirectOnUnauthorized: false })) }
      catch (error) {
        if (error instanceof ApiError && error.status === 401) clear()
        else bootstrapError.value = error instanceof Error ? error.message : 'Не удалось загрузить профиль.'
      } finally { initialized.value = true }
    })().finally(() => { initialization = undefined })
    return initialization
  }

  async function login(input: LoginInput) {
    busy.value = true
    bootstrapError.value = ''
    try {
      const result = await nuxtApp.$api.request('post', '/auth/login', { body: input, tenant: false })
      await applyProfile(result)
      initialized.value = true
    } finally { busy.value = false }
  }

  async function logout() {
    busy.value = true
    try {
      await nuxtApp.$api.request('post', '/auth/logout', { tenant: false })
      clear()
      await navigateTo('/login')
    } finally { busy.value = false }
  }
  return { profile, user, schools, tenant, initialized, busy, bootstrapError, authenticated, systemRole, needsSchool, registryViewport, clear, initialize, login, logout, selectSchool, listSnapshots: snapshots.list }
})
