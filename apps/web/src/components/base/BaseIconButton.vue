<script setup lang="ts">
// 图标按钮：仅渲染图标，用于工具栏等紧凑场景，通过插槽传入 lucide 图标。
withDefaults(
  defineProps<{ label?: string; disabled?: boolean }>(),
  { disabled: false },
);
</script>

<template>
  <button class="icon-btn" :disabled="disabled" :aria-label="label" :title="label">
    <slot />
  </button>
</template>

<style scoped>
.icon-btn {
  width: 34px;
  height: 34px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-md);
  display: grid;
  place-items: center;
  cursor: pointer;
  color: var(--color-text-secondary);
  transition: background 0.15s, color 0.15s;
}
.icon-btn:hover:not(:disabled) {
  background: var(--color-surface-secondary);
  color: var(--color-text);
}
.icon-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>