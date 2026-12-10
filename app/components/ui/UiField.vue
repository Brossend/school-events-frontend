<script setup lang="ts">
import { computed, useId, type InputHTMLAttributes } from 'vue'
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ id?: string; label: string; type?: string; error?: string; hint?: string; disabled?: boolean; inputmode?: InputHTMLAttributes['inputmode']; digitsOnly?: boolean }>(), { id: undefined, type: 'text', error: undefined, hint: undefined, inputmode: undefined })
const model = defineModel<string>({ default: '' })
const generatedId = useId()
const id = computed(() => props.id ?? generatedId)

function restrictToDigits(event: Event) {
  const input = event.target as HTMLInputElement
  if (props.digitsOnly && /\D/.test(input.value)) input.value = model.value
}
</script>

<template>
  <div class="ui-field">
    <label :for="id">{{ label }}</label>
    <div class="ui-field__control">
      <input :id="id" v-model="model" v-bind="$attrs" :type="type" :inputmode="digitsOnly ? 'numeric' : inputmode" :disabled="disabled" :class="{ invalid: error }" :aria-invalid="!!error" :aria-describedby="error || hint ? `${id}-help` : undefined" @input.capture="restrictToDigits">
      <div v-if="$slots.action" class="ui-field__action"><slot name="action" /></div>
    </div>
    <p v-if="error || hint" :id="`${id}-help`" :class="['ui-field__help', { 'text-danger': error }]">{{ error || hint }}</p>
  </div>
</template>
