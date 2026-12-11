<script setup lang="ts">
const props = defineProps<{ title: string }>()
const open = defineModel<boolean>({ default: false })
const dialog = useTemplateRef('dialog')
const titleId = useId()
let previousFocus: HTMLElement | null = null

function syncDialog() {
  const element = dialog.value
  if (!element || element.open === open.value) return
  if (!open.value) {
    closeDialog()
    return
  }

  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  element.showModal()
}

function closeDialog() {
  if (!dialog.value?.open) return
  const target = previousFocus
  previousFocus = null
  const element = dialog.value
  element.style.setProperty('--motion-dialog-exit-size', `${element.offsetHeight}px`)
  element.close()
  if (document.activeElement === document.body && target?.isConnected && !target.closest('dialog:not([open])')) {
    target.focus({ preventScroll: true })
  }
}

onMounted(syncDialog)
watch(open, value => { if (!value) closeDialog() }, { flush: 'pre' })
watch(open, value => { if (value) syncDialog() }, { flush: 'post' })
onBeforeUnmount(closeDialog)
</script>
<template>
  <dialog ref="dialog" class="ui-modal" :inert="!open" :aria-labelledby="titleId" @cancel.prevent="open = false" @click="event => { if (event.target === dialog) open = false }">
    <div class="row"><h2 :id="titleId">{{ props.title }}</h2><button class="text-button" aria-label="Закрыть диалог" @click="open = false">Закрыть</button></div>
    <slot />
  </dialog>
</template>
