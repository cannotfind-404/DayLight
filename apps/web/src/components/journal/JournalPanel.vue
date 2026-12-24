<script setup lang="ts">
// 右侧面板：顶部 tab（日记在前 / 标记与笔记在后，默认日记）+ 日期标题 + 内容区。
import { computed, ref } from 'vue';
import { useCalendarStore } from '@/stores/calendar';
import { parseDate, todayStr, weekdayLabel } from '@/calendar/dates';
import MarkerNotePanel from '@/components/journal/MarkerNotePanel.vue';
import JournalEditor from '@/components/journal/JournalEditor.vue';

const calendar = useCalendarStore();
const activeTab = ref<'marker' | 'journal'>('journal');

// 把选中日期格式化为面板标题（M月D日 + 星期 + 今天标注）。
const dateTitle = computed(() => {
  const d = calendar.selectedDate;
  if (!d) return null;
  const p = parseDate(d);
  if (!p) return { main: d, sub: '' };
  const wd = new Date(p.y, p.m - 1, p.d).getDay();
  const parts = [`${p.m} 月 ${p.d} 日`, `星期${weekdayLabel(wd)}`];
  if (d === todayStr()) parts.push('今天');
  return { main: `${p.m} 月 ${p.d} 日`, sub: parts.slice(1).join(' · ') };
});
</script>

<template>
  <div class="journal-panel">
    <div class="tabs">
      <button
        class="tab"
        :class="{ active: activeTab === 'journal' }"
        @click="activeTab = 'journal'"
      >
        日记
      </button>
      <button
        class="tab"
        :class="{ active: activeTab === 'marker' }"
        @click="activeTab = 'marker'"
      >
        标记与笔记
      </button>
    </div>

    <template v-if="dateTitle">
      <header class="date-head">
        <h2 class="date-main">{{ dateTitle.main }}</h2>
        <p class="date-sub">{{ dateTitle.sub }}</p>
      </header>

      <div class="panel-body">
        <MarkerNotePanel v-if="activeTab === 'marker'" />
        <JournalEditor v-else :date="calendar.selectedDate!" />
      </div>
    </template>

    <div v-else class="no-selection">
      <p class="ns-title">选择一个日期开始书写</p>
      <p class="ns-sub">在日历上点击任意日期</p>
    </div>
  </div>
</template>

<style scoped>
.journal-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.tabs {
  display: flex;
  gap: var(--sp-xs);
  padding: var(--sp-md) var(--sp-lg) 0;
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}
.tab {
  appearance: none;
  border: none;
  background: transparent;
  padding: var(--sp-sm) var(--sp-md);
  font-size: var(--text-secondary);
  color: var(--color-text-muted);
  cursor: pointer;
  border-radius: var(--r-md) var(--r-md) 0 0;
  position: relative;
  transition: color 0.15s;
}
.tab:hover {
  color: var(--color-text-secondary);
}
.tab.active {
  color: var(--color-text);
  font-weight: 600;
}
.tab.active::after {
  content: '';
  position: absolute;
  left: var(--sp-md);
  right: var(--sp-md);
  bottom: -1px;
  height: 2px;
  background: var(--color-accent);
  border-radius: 1px;
}
.date-head {
  padding: var(--sp-lg) var(--sp-lg) var(--sp-sm);
  flex-shrink: 0;
}
.date-main {
  font-size: var(--text-section-title);
  font-weight: 600;
  color: var(--color-text);
  margin: 0;
}
.date-sub {
  font-size: var(--text-caption);
  color: var(--color-text-muted);
  margin: 2px 0 0;
}
.panel-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--sp-sm) var(--sp-lg) var(--sp-lg);
}
.no-selection {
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
.ns-title {
  font-size: var(--text-body);
  color: var(--color-text-secondary);
  margin: 0;
}
.ns-sub {
  font-size: var(--text-caption);
  margin: 0;
}
</style>