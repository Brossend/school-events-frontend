export function useMediaQuery(query: string) {
  const matches = ref(false)
  let media: MediaQueryList
  const update = () => { matches.value = media.matches }
  onMounted(() => {
    media = window.matchMedia(query)
    update()
    media.addEventListener('change', update)
  })
  onBeforeUnmount(() => media?.removeEventListener('change', update))
  return readonly(matches)
}
