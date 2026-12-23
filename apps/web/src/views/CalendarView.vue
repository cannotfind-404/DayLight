<script setup lang="ts">
// 日历视图占位：F 阶段实现年视图。此处用最小交互验证 useCalendarStore 跨路由持久化。
import { useCalendarStore } from '@/stores/calendar';

const calendar = useCalendarStore();

// 生成本地时区的今天日期串（YYYY-MM-DD），避免 toISOString 的 UTC 偏移。
function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
</script>

<template>
  <div class="view-placeholder">
    <h2>日历 · {{ calendar.viewYear }} 年</h2>
    <p class="meta">
      选中日期：{{ calendar.selectedDate ?? '（未选中）' }} · 缩放：{{ calendar.scale }}
    </p>
    <div class="actions">
      <button class="btn" @click="calendar.selectDate(todayStr())">选中今天</button>
      <button class="btn" @click="calendar.goToPrevYear()">上一年</button>
      <button class="btn" @click="calendar.goToNextYear()">下一年</button>
      <button class="btn" @click="calendar.clearSelection()">清除选中</button>
    </div>
    <p class="hint">提示：切换到「设置」再切回来，以上状态应保持不变。</p>
  </div>
</template>

<style scoped>
.view-placeholder {
  padding: var(--sp-3xl);
}
h2 {
  font-size: var(--text-page-title);
  color: var(--color-text);
  margin-bottom: var(--sp-xs);
}
.meta {
  font-size: var(--text-secondary);
  color: var(--color-text-secondary);
  margin-bottom: var(--sp-lg);
}
.actions {
  display: flex;
  gap: var(--sp-sm);
  flex-wrap: wrap;
  margin-bottom: var(--sp-lg);
}
.btn {
  padding: var(--sp-xs) var(--sp-md);
  border-radius: var(--r-md);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--text-secondary);
  transition: background 0.15s, color 0.15s;
}
.btn:hover {
  background: var(--color-surface-secondary);
  color: var(--color-text);
}
.hint {
  font-size: var(--text-caption);
  color: var(--color-text-muted);
}
</style>