<script setup lang="ts">
definePageMeta({ public: true, layout: false })
useHead({ title: 'Анкета педагога · Школьные события', meta: [{ name: 'referrer', content: 'no-referrer' }] })
const router = useRouter()
function goBack() {
  if (router.options.history.state.back) router.back()
  else void router.replace('/pilot')
}
</script>
<template>
  <main id="main" class="fe010-public">
    <button type="button" class="ui-button ui-button--secondary survey-back" @click="goBack">Назад</button>
    <PilotQuestionnaire />
  </main>
</template>
