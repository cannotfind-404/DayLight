<script setup lang="ts">
// 轻量弹出层：触发器插槽切换面板显示，点击外部关闭。最小实现，不引入定位库。
import { onMounted, onUnmounted, ref } from 'vue';

const open = ref(false);
const root = ref<HTMLElement | null>(null);

function toggle() {
  open.value = !open.value;
}

// 点击弹层外部时关闭。
function onDocClick(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) {
    open.value = false;
  }
}

onMounted(() => document.addEventListener('click', onDocClick));
onUnmounted(() => document.removeEventListener('click', onDocClick));
</script>

<template>
  <div ref="root" class="popover">
    <div class="popover-trigger" @click.stop="toggle">
      <slot name="trigger" />
    </div>
    <div v-if="open" class="popover-panel" @click.stop>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.popover {
  position: relative;
  display: inline-block;
}
.popover-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-md);
  box-shadow: var(--shadow-md);
  padding: var(--sp-sm);
  z-index: 50;
  min-width: 160px;
}
</style>