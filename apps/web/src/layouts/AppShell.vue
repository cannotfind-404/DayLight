<script setup lang="ts">
// 应用外壳：三栏布局（侧栏 + 主内容区 + 预留日记区），跨路由持久存在，保证状态不丢失。
import Sidebar from '@/layouts/Sidebar.vue';
</script>

<template>
  <div class="app-shell">
    <Sidebar />
    <main class="main-area">
      <router-view />
    </main>
    <aside class="journal-area" aria-label="日记编辑区">
      <div class="journal-placeholder">
        <p class="ph-title">选择一个日期开始书写</p>
        <p class="ph-sub">日记编辑区将在 G 阶段实现</p>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.app-shell {
  display: grid;
  grid-template-columns: var(--sidebar-width) 1fr var(--journal-width);
  height: 100vh;
  overflow: hidden;
}
.main-area {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--color-bg);
}
.journal-area {
  background: var(--color-surface);
  border-left: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.journal-placeholder {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-xs);
  color: var(--color-text-muted);
  text-align: center;
  padding: var(--sp-2xl);
}
.ph-title {
  font-size: var(--text-body);
  color: var(--color-text-secondary);
}
.ph-sub {
  font-size: var(--text-caption);
}
</style>