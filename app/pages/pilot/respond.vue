<script setup lang="ts">
definePageMeta({ public: true, layout: false })
useHead({ title: 'Анкета педагога · Школьные события', meta: [{ name: 'referrer', content: 'no-referrer' }] })
</script>
<template>
  <main id="main" class="fe010-public">
    <NuxtLink to="/pilot" class="ui-button ui-button--secondary survey-back" replace>Назад</NuxtLink>
    <PilotQuestionnaire />
  </main>
</template>
