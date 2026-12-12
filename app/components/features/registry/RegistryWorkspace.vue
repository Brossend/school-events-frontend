<script setup lang="ts">
import UiRefreshStatus from '../../ui/UiRefreshStatus.vue'
import { vStableLoading } from '~/utils/motion'
import type { RegistryAction, RegistryDialog, RegistryEntry, RegistryPage, RegistryQuery } from '~/types/registry'
defineProps<{query:RegistryQuery;page:RegistryPage|null;loading?:boolean;error?:Error|null;busy?:boolean;dialog:RegistryDialog|null;mutations?:boolean}>()
defineEmits<{change:[patch:Partial<RegistryQuery>];refresh:[];action:[entry:RegistryEntry,action:RegistryAction];close:[];confirm:[];reconcile:[];prepareAgain:[]}>()
</script>
<template>
  <div class="registry-page">
    <header class="registry-heading">
      <div><h1>Мои сценарии</h1></div>
      <NuxtLink to="/constructor" class="ui-button ui-button--primary">
        <img src="/icons/fe009/plus.svg" width="17" height="17" alt="">Создать мероприятие
      </NuxtLink>
    </header>
    <RegistryFilters :query="query" :busy="busy" @change="$emit('change', $event)">
      <UiButton class="registry-refresh" variant="secondary" aria-label="Обновить список" title="Обновить список" :disabled="loading || busy" @click="$emit('refresh')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 11a9 9 0 0 1 15-6l3 3m0-6v6h-6M21 13a9 9 0 0 1-15 6l-3-3m0 6v-6h6" />
        </svg>
      </UiButton>
    </RegistryFilters>

    <div v-stable-loading="!!loading" class="registry-results ui-refresh-region" role="region" aria-label="Сценарии" tabindex="-1">
      <UiRefreshStatus v-if="loading && page" />
      <UiState v-if="loading && !page" kind="loading" layout="cards" title="Загружаем сценарии" />
      <UiCard v-else-if="error">
        <UiState kind="error" title="Список недоступен" :description="error.message">
          <UiButton @click="$emit('refresh')">Повторить чтение</UiButton>
        </UiState>
      </UiCard>
      <template v-else-if="page">
        <div v-if="page.data.length" class="registry-grid" :aria-busy="loading || undefined">
          <RegistryCard
            v-for="entry in page.data" :key="entry.id" :entry="entry" :mutations="mutations" :busy="busy || loading"
            @action="(item, action) => $emit('action', item, action)"
          />
        </div>
        <section v-else class="registry-empty">
          <span><img src="/icons/fe009/files-empty.svg" width="40" height="40" alt=""></span>
          <h2>{{ query.q ? 'Ничего не найдено' : query.view === 'archived' ? 'Архив пока пуст' : 'Сценариев пока нет' }}</h2>
          <p v-if="query.q">Измените запрос или выберите другой раздел.</p>
          <p v-else-if="query.view === 'archived'">Сюда попадают сценарии, которые вы отправляете в архив.</p>
          <p v-else-if="query.view !== 'active'">Выберите другой раздел списка.</p>
          <p v-else>Создайте мероприятие или выберите событие в календаре.</p>
          <NuxtLink to="/constructor" class="ui-button ui-button--primary">
            <img src="/icons/fe009/plus.svg" width="17" height="17" alt="">Создать мероприятие
          </NuxtLink>
        </section>
        <UiPagination :meta="page.meta" :disabled="loading || busy" @change="$emit('change', { page: $event })" />
      </template>
    </div>

    <RegistryActionDialog :dialog="dialog" :busy="busy" @close="$emit('close')" @confirm="$emit('confirm')" @reconcile="$emit('reconcile')" @prepare-again="$emit('prepareAgain')" />
  </div>
</template>
