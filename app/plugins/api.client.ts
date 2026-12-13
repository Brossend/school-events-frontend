import { createApiClient } from '~/utils/api-client'

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  const auth = useAuthStore()
  const notifications = useNotificationsStore()
  const api = createApiClient({
    origin: config.public.apiOrigin,
    getSchoolId: () => auth.tenant?.school_id,
    getCookie: () => document.cookie,
    // Sanctum needs the site origin even while the public survey's no-referrer meta is still active.
    fetch: (input, init) => globalThis.fetch(input, { ...init, referrerPolicy: 'strict-origin' }),
    onUnauthorized: () => {
      auth.clear()
      if (window.location.pathname !== '/login') void navigateTo({ path: '/login', query: { redirect: window.location.pathname + window.location.search } })
    },
    onError: error => { notifications.message = error.message },
  })
  return { provide: { api } }
})
