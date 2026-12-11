<script setup lang="ts">
withDefaults(defineProps<{
  layout: 'cards' | 'list' | 'table' | 'form' | 'detail' | 'dashboard' | 'inline'
  count?: number
}>(), { count: 3 })
</script>

<template>
  <div :class="['ui-skeleton', `ui-skeleton--${layout}`]" aria-hidden="true">
    <div v-for="item in count" :key="item" class="ui-skeleton__item">
      <span class="ui-skeleton__heading" />
      <span class="ui-skeleton__line" />
      <span v-if="layout !== 'inline'" class="ui-skeleton__line ui-skeleton__line--short" />
    </div>
  </div>
</template>
