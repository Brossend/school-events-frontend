<template>
  <div class="auth-layout">
    <a class="skip-link" href="#main">Перейти к форме</a>
    <BrandPanel />
    <main id="main" class="auth-main">
      <slot />
      <p class="auth-footer compact-only"><span class="compact-only">Сбер × УрФУ · Пилот для педагогов Свердловской области</span></p>
    </main>
  </div>
</template>
