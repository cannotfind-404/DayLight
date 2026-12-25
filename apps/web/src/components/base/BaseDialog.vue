<script setup lang="ts">
// 模态对话框：遮罩 + 居中面板，支持 Esc 键 / 点击遮罩关闭，内容与底部按钮通过插槽注入。
import { onUnmounted, watch } from 'vue';

const props = defineProps<{ open: boolean; title?: string; persistent?: boolean }>();
const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>();

function close() {
  if (props.persistent) return;
  emit('update:open', false);
}

// 点击遮罩（非面板内容）时关闭。
function onMaskClick(e: MouseEvent) {
  if (props.persistent) return;
  if (e.target === e.currentTarget) close();
}

// 打开时监听 Esc 关闭。
function onKeydown(e: KeyboardEvent) {
  if (props.persistent) return;
  if (e.key === 'Escape') close();
}

watch(
  () => props.open,
  (v) => {
    if (v) document.addEventListener('keydown', onKeydown);
    else document.removeEventListener('keydown', onKeydown);
  },
  { immediate: true },
);

onUnmounted(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="dialog-mask" @click="onMaskClick">
      <div class="dialog" role="dialog" aria-modal="true">
        <h3 v-if="title" class="dialog-title">{{ title }}</h3>
        <div class="dialog-body" :class="{ 'no-actions': !$slots.footer }">
          <slot />
        </div>
        <div v-if="$slots.footer" class="dialog-actions">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.dialog-mask {
  position: fixed;
  inset: 0;
  background: var(--color-overlay);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}
.dialog {
  background: var(--color-surface);
  border-radius: var(--r-xl);
  padding: var(--sp-2xl);
  width: 380px;
  max-width: 90vw;
  box-shadow: var(--shadow-lg);
}
.dialog-title {
  font-size: 17px;
  font-weight: 600;
  margin-bottom: var(--sp-sm);
  color: var(--color-text);
}
.dialog-body {
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.7;
  margin-bottom: var(--sp-xl);
}
.dialog-body.no-actions {
  margin-bottom: 0;
}
.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-sm);
}
</style>