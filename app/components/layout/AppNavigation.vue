<script setup lang="ts">
import { useAppSections } from '~/composables/useAppSections'

const { route, items, section } = useAppSections()
const emit = defineEmits<{ repeat: [] }>()
</script>
<template><nav aria-label="Основные разделы" class="app-nav"><NuxtLink v-for="item in items" :key="item.to" :to="item.to" class="app-nav__link" :class="{ 'is-active': section?.to === item.to }" :aria-current="route.path === item.to ? 'page' : section?.to === item.to ? 'location' : undefined" @click="route.fullPath === item.to && emit('repeat')"><span aria-hidden="true" class="app-nav__icon" :style="{ '--icon': `url(/icons/${item.icon}.svg)` }" /><span>{{ item.label }}</span></NuxtLink></nav></template>
