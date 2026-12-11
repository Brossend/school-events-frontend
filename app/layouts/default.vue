<script setup lang="ts">
const auth = useAuthStore()
const route = useRoute()
const { section } = useAppSections()
const content = useTemplateRef('content')
const menuOpen = ref(false)
const desktop = useMediaQuery('(min-width: 1024px)')
watch(desktop, value => { if (value) menuOpen.value = false })
watch(() => route.path, path => {
  // The registry restores its own position after its cached or fresh rows render.
  if (content.value && path !== '/events') content.value.scrollTop = 0
}, { flush: 'post' })
watch(() => route.fullPath, async () => {
  if (!menuOpen.value) return
  menuOpen.value = false
  await nextTick()
  if (document.activeElement?.closest('.compact-menu-trigger')) content.value?.focus({ preventScroll: true })
})
const notices = useNotificationsStore()
const initials = computed(() => auth.user?.name.split(/\s+/).slice(0, 2).map(s => s[0]).join('') ?? '')
const logoutError = ref('')
const logoutOpen = ref(false)
async function logout() {
  logoutError.value = ''
  try { await auth.logout(); logoutOpen.value = false }
  catch (error) { logoutError.value = error instanceof Error ? error.message : 'Не удалось выйти.' }
}
</script>
<template>
  <div class="app-layout">
    <a class="skip-link" href="#main">Перейти к содержимому</a>
    <aside class="app-sidebar">
      <NuxtLink to="/" class="app-brand">Школьные<br>события</NuxtLink>
      <div class="partner-mark partner-mark--small">Сбер × УрФУ</div>
      <AppNavigation />
    </aside>
    <div class="app-workspace">
      <header class="app-header">
        <button type="button" class="icon-button compact-menu-trigger" aria-label="Открыть меню" aria-haspopup="dialog" :aria-expanded="menuOpen" @click="menuOpen = true">
          <span class="menu-icon" aria-hidden="true" />
        </button>
        <span class="workspace-label">{{ auth.systemRole !== 'none' ? 'Рабочее пространство эксперта' : 'Рабочее пространство педагога' }}</span>
        <span class="compact-section">{{ section?.label ?? (route.path === '/profile' ? 'Мой профиль' : 'Школьные события') }}</span>
        <div class="app-user"><NuxtLink to="/profile" aria-label="Мой профиль"><span class="user-name">{{ auth.user?.name }}</span><span class="avatar" aria-hidden="true">{{ initials }}</span></NuxtLink><button class="text-button desktop-logout" :disabled="auth.busy" @click="logoutOpen = true">Выйти</button></div>
      </header>
      <main id="main" ref="content" class="app-content" tabindex="-1">
        <UiAlert v-if="notices.message" tone="error"><div class="row"><span>{{ notices.message }}</span><button class="text-button" @click="notices.clear">Закрыть</button></div></UiAlert>
        <div :key="auth.tenant?.school_id ?? 'system'"><slot /></div>
      </main>
      <footer class="app-footer">Школьные события · Сбер × УрФУ</footer>
    </div>
    <UiModal v-model="menuOpen" class="compact-menu" title="Разделы">
      <AppNavigation @repeat="menuOpen = false" />
      <div class="compact-menu-account"><NuxtLink to="/profile" @click="route.path === '/profile' && (menuOpen = false)">Мой профиль</NuxtLink><button class="text-button" :disabled="auth.busy" @click="menuOpen = false; logoutOpen = true">Выйти</button></div>
    </UiModal>
    <UiModal v-model="logoutOpen" title="Завершить сеанс?">
      <p>Вы сможете продолжить работу после повторного входа.</p>
      <UiAlert v-if="logoutError" tone="error">{{ logoutError }}</UiAlert>
      <div class="actions"><UiButton variant="secondary" @click="logoutOpen = false">Остаться</UiButton><UiButton :loading="auth.busy" @click="logout">Выйти</UiButton></div>
    </UiModal>
  </div>
</template>
