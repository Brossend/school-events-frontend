import { computed } from 'vue'

export function useAppSections() {
  const route = useRoute()
  const auth = useAuthStore()
  const items = computed(() => [
    { to: '/', label: 'Главная', icon: 'house' },
    { to: '/calendar', label: 'Календарь событий', icon: 'calendar' },
    { to: '/constructor', label: 'Создать мероприятие', icon: 'create-event' },
    { to: '/events', label: 'Мои сценарии', icon: 'files' },
    { to: '/music', label: 'Музыка', icon: 'music' },
    { to: '/comparisons', label: 'Сравнение сценариев', icon: 'compare' },
    { to: '/traditions', label: 'Традиции школы', icon: 'traditions' },
    { to: '/pilot', label: 'Обратная связь', icon: 'feedback' },
    { to: '/school', label: 'Профиль школы', icon: 'school' },
    ...(['catalog_curator', 'system_admin'].includes(auth.systemRole) ? [{ to: '/catalog', label: 'Каталог и проверка источников', icon: 'catalog-check' }, { to: '/system', label: 'Диагностика', icon: 'diagnostics' }] : []),
  ])
  const section = computed(() => {
    const root = '/' + (route.path.split('/')[1] ?? '')
    const aliases: Record<string, string> = {
      '/scenarios': '/events', '/generation': '/constructor', '/generation-runs': '/constructor',
      '/claims': '/catalog', '/sources': '/catalog',
    }
    return items.value.find(item => item.to === (aliases[root] ?? root))
  })
  return { route, items, section }
}
