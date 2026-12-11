<script setup lang="ts">
import UiSkeleton from './UiSkeleton.vue'

defineProps<{
  kind: 'loading' | 'empty' | 'error' | 'pending'
  title: string
  description?: string
  layout?: 'cards' | 'list' | 'table' | 'form' | 'detail' | 'dashboard' | 'inline'
  count?: number
}>()
</script>
<template>
  <div v-if="kind === 'loading' && layout" class="ui-loading-state" role="status">
    <span class="sr-only">{{ title }}</span>
    <UiSkeleton :layout="layout" :count="count" />
  </div>
  <div v-else class="ui-state" :class="{ 'ui-state--loading': kind === 'loading', 'motion-reveal': kind === 'empty' || kind === 'pending' }" :role="kind === 'error' ? 'alert' : 'status'">
    <span v-if="kind === 'loading'" class="spinner" aria-hidden="true" />
    <h2>{{ title }}</h2>
    <p v-if="description">{{ description }}</p>
    <slot />
  </div>
</template>
