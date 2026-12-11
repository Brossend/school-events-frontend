<script setup lang="ts">
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Исследования и сравнения · Школьные события' })
</script>
<template>
  <section class="fe010 research-page">
    <header class="fe010-heading">
      <h1>Исследования и сравнения</h1>
    </header>
    <div class="research-options">
      <UiCard class="research-option">
        <h2>Сравнение сценариев</h2>
        <p>Сопоставьте два варианта одного мероприятия.</p>
        <NuxtLink to="/comparisons" class="ui-button ui-button--primary">Перейти к сравнениям</NuxtLink>
      </UiCard>
      <UiCard class="research-option">
        <h2>Обратная связь</h2>
        <NuxtLink to="/pilot" class="ui-button ui-button--secondary">Посмотреть результаты опроса</NuxtLink>
      </UiCard>
    </div>
  </section>
</template>
