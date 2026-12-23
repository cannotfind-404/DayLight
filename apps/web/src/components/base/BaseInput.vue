<script setup lang="ts">
// 基础文本输入：双向绑定 modelValue，统一外观与焦点态。
withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
    type?: string;
    disabled?: boolean;
  }>(),
  { type: 'text', disabled: false },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();
</script>

<template>
  <input
    class="base-input"
    :value="modelValue"
    :placeholder="placeholder"
    :type="type"
    :disabled="disabled"
    @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  />
</template>

<style scoped>
.base-input {
  width: 100%;
  padding: 8px 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--text-body);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.base-input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
}
.base-input:disabled {
  background: var(--color-surface-secondary);
  color: var(--color-text-muted);
}
.base-input::placeholder {
  color: var(--color-text-muted);
}
</style>