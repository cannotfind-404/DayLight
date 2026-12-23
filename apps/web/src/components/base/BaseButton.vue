<script setup lang="ts">
// 基础按钮：支持 primary / secondary / ghost / danger 变体与禁用态，可嵌入图标与文字。
import { computed } from 'vue';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const props = withDefaults(
  defineProps<{
    variant?: Variant;
    disabled?: boolean;
    type?: 'button' | 'submit';
  }>(),
  { variant: 'secondary', disabled: false, type: 'button' },
);

const classes = computed(() => ['base-btn', `base-btn--${props.variant}`]);
</script>

<template>
  <button :class="classes" :disabled="disabled" :type="type">
    <slot />
  </button>
</template>

<style scoped>
.base-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  padding: 6px 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  cursor: pointer;
  user-select: none;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.base-btn:hover:not(:disabled) {
  background: var(--color-surface-secondary);
  color: var(--color-text);
}
.base-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.base-btn--primary {
  background: var(--color-accent);
  color: var(--color-on-accent);
  border-color: var(--color-accent);
}
.base-btn--primary:hover:not(:disabled) {
  background: var(--color-accent-hover);
  border-color: var(--color-accent-hover);
  color: var(--color-on-accent);
}
.base-btn--ghost {
  background: transparent;
  border-color: transparent;
  color: var(--color-text-secondary);
}
.base-btn--ghost:hover:not(:disabled) {
  background: var(--color-surface-secondary);
  color: var(--color-text);
}
.base-btn--danger {
  color: var(--color-danger);
  border-color: var(--color-danger-soft-border);
}
.base-btn--danger:hover:not(:disabled) {
  background: var(--color-danger-soft-bg);
  color: var(--color-danger);
}
</style>