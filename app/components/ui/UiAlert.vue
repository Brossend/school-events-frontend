<script setup lang="ts">
import { vMotion } from '~/utils/motion'

withDefaults(defineProps<{ tone?: 'info' | 'error' | 'warning' }>(), { tone: 'info' })
</script>
<template>
  <div v-motion="tone === 'error' ? undefined : tone" :class="['ui-alert', `ui-alert--${tone}`, { 'motion-reveal': tone !== 'error' }]" :role="tone === 'error' ? 'alert' : 'status'"><slot /></div>
</template>
