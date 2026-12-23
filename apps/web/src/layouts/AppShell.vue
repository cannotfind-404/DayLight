<script setup lang="ts">
// 应用外壳：三栏布局（侧栏 + 主内容区 + 日记区），跨路由持久存在，保证状态不丢失。
// 回收站路由下隐藏右侧日记区，让列表占满主区域。
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import Sidebar from '@/layouts/Sidebar.vue';
import JournalPanel from '@/components/journal/JournalPanel.vue';

const route = useRoute();
const showJournal = computed(() => !route.path.startsWith('/recycle-bin'));
</script>

<template>
  <div class="app-shell" :class="{ 'no-journal': !showJournal }">
    <Sidebar />
    <main class="main-area">
      <router-view />
    </main>
    <aside v-if="showJournal" class="journal-area" aria-label="日记编辑区">
      <JournalPanel />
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
.app-shell.no-journal {
  grid-template-columns: var(--sidebar-width) 1fr;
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
</style>