<script setup lang="ts">
// 全局通知容器：固定右上角，多条堆叠，点击可提前关闭。
import { useNoticeStore } from '@/stores/notice';

const store = useNoticeStore();
</script>

<template>
  <Teleport to="body">
    <div class="toast-wrap">
      <transition-group name="toast">
        <div
          v-for="n in store.notices"
          :key="n.id"
          class="toast"
          :class="n.kind"
          @click="store.dismiss(n.id)"
        >
          {{ n.message }}
        </div>
      </transition-group>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-wrap {
  position: fixed;
  top: var(--sp-xl);
  right: var(--sp-xl);
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: var(--sp-sm);
  pointer-events: none;
}
.toast {
  pointer-events: auto;
  padding: var(--sp-sm) var(--sp-md);
  border-radius: var(--r-md);
  font-size: var(--text-secondary);
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  box-shadow: var(--shadow-md);
  cursor: pointer;
  max-width: 280px;
  line-height: 1.5;
}
.toast.error {
  color: var(--color-danger);
  border-color: var(--color-danger-soft-border);
  background: var(--color-danger-soft-bg);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>