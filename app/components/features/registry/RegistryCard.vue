<script setup lang="ts">
import { ref, watch } from 'vue'
import type { RegistryAction, RegistryEntry } from '~/types/registry'
import { registryStatus } from '~/utils/registry'
import { moderationLabel } from '~/utils/generation'
defineProps<{entry:RegistryEntry;mutations?:boolean;busy?:boolean}>()
defineEmits<{action:[entry:RegistryEntry,action:RegistryAction]}>()
const menu=ref(false)
const dropdown = ref<HTMLDetailsElement>()
watch(menu, (open, _, cleanup) => {
  if (!open) return
  function closeOutside(event: Event) {
    if (event.target instanceof Node && !dropdown.value?.contains(event.target)) menu.value = false
  }
  document.addEventListener('click', closeOutside, true)
  cleanup(() => document.removeEventListener('click', closeOutside, true))
})
function date(v:string|null){return v?new Date(v).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'}):'Не указано'}
</script>
<template><article class="registry-card" :data-scenario="entry.id" :class="{'registry-card--review':!entry.is_archived&&!['verification_passed','verification_passed_with_warnings'].includes(entry.moderation_status)}"><div class="registry-card-top"><UiBadge :tone="entry.is_archived?'neutral':entry.status==='completed'?'success':'warning'">{{ registryStatus(entry) }}</UiBadge><details ref="dropdown" :open="menu" class="registry-menu" @keydown.esc.prevent="menu=false" @toggle="menu=($event.target as HTMLDetailsElement).open"><summary :aria-label="`Действия: ${entry.title}`"><img src="/icons/fe009/ellipsis.svg" width="18" height="18" alt=""></summary><nav :aria-label="`Меню сценария ${entry.title}`"><NuxtLink :to="`/scenarios/${entry.id}/edit`">Редактировать</NuxtLink><NuxtLink :to="`/scenarios/${entry.id}?export=1`">Скачать материалы</NuxtLink><template v-if="mutations"><button v-if="!entry.is_archived" :disabled="busy" @click="menu=false;$emit('action',entry,'archive')">Архивировать</button><button v-else :disabled="busy" @click="menu=false;$emit('action',entry,'restore')">Восстановить</button><button class="registry-delete" :disabled="busy" @click="menu=false;$emit('action',entry,'delete')">Удалить сценарий</button></template></nav></details></div><p class="registry-version">{{ entry.current_revision?`Текущая версия ${entry.current_revision.version_number}`:'Номер текущей версии не передан' }}</p><h2><NuxtLink :to="`/scenarios/${entry.id}`">{{ entry.title }}</NuxtLink></h2><dl><div><dt>Создан</dt><dd>{{ date(entry.created_at) }}</dd></div><div><dt>Изменён</dt><dd>{{ date(entry.updated_at) }}</dd></div></dl><p class="registry-moderation">{{ moderationLabel(entry.moderation_status) }}</p></article></template>
