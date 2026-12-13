<script setup lang="ts">
const paths = {
  play: 'M6 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 6 4.5Z',
  close: 'M6 6l12 12M6 18 18 6',
  star: 'm12 2 3.08 6.32 6.92 1-5 4.9 1.18 6.9L12 17.86l-6.18 3.26L7 14.22l-5-4.9 6.92-1Z',
  plus: 'M12 5v14M5 12h14',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  spinner: 'M21 12a9 9 0 1 1-9-9',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v6m0 4h.01',
  check: 'm5 12 4 4L19 6',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  variant: 'M4 12a8 8 0 0 1 14-5l2 2m0-5v5h-5m5 3a8 8 0 0 1-14 5l-2-2m0 5v-5h5',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
}
defineProps<{ name: keyof typeof paths, filled?: boolean }>()
</script>
<template>
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" :fill="filled ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" :class="{ spinning: name === 'spinner' }"><path :d="paths[name]" /></svg>
</template>
<style scoped>
svg { flex: none; vertical-align: middle; }
@keyframes rotate { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: no-preference) { .spinning { animation: rotate 1s linear infinite; } }
</style>
