<script setup lang="ts">
// 单月卡片：固定 42 格（6×7）以保证月卡高度恒定，坐标模型依赖此高度。
import { computed } from 'vue';
import { buildMonthGrid, weekdayLabel } from '@/calendar/dates';

const props = defineProps<{
  year: number;
  month: number; // 1-12
  selectedDate: string | null;
  today: string;
}>();

const emit = defineEmits<{ select: [date: string] }>();

const MONTH_NAMES = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
];

const cells = computed(() => buildMonthGrid(props.year, props.month));
const isCurrentMonth = computed(
  () => props.today.startsWith(`${props.year}-${String(props.month).padStart(2, '0')}`),
);
const weekdays = [0, 1, 2, 3, 4, 5, 6].map(weekdayLabel);

function onCellClick(date: string, inMonth: boolean) {
  if (!inMonth) return; // 非本月填充格不响应选择（与 mockup 一致）
  emit('select', date);
}
</script>

<template>
  <div class="month-card">
    <div class="month-title" :class="{ current: isCurrentMonth }">
      {{ MONTH_NAMES[month - 1] }}
    </div>
    <div class="weekdays">
      <div v-for="(w, i) in weekdays" :key="i">{{ w }}</div>
    </div>
    <div class="days">
      <div
        v-for="cell in cells"
        :key="cell.date"
        class="day"
        :class="{
          'other-month': !cell.inMonth,
          today: cell.date === today,
          selected: cell.date === selectedDate,
        }"
        @click="onCellClick(cell.date, cell.inMonth)"
      >
        {{ cell.day }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.month-card {
  width: var(--cal-month-card-width);
  height: var(--cal-month-card-height);
  box-sizing: border-box;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-lg);
  padding: var(--sp-lg);
  display: flex;
  flex-direction: column;
}
/* line-height 显式锁定，保证标题/星期行高度确定 → 月卡总高恒定 */
.month-title {
  font-size: var(--text-body);
  line-height: 1.2; /* 15 * 1.2 = 18px */
  font-weight: 600;
  color: var(--color-text);
  margin-bottom: var(--sp-md); /* 12px */
}
.month-title.current {
  color: var(--color-accent);
}
.weekdays {
  display: grid;
  grid-template-columns: repeat(7, var(--cal-day-cell));
  margin-bottom: var(--sp-sm); /* 8px */
}
.weekdays div {
  text-align: center;
  font-size: 11px;
  line-height: 1; /* 11px */
  color: var(--color-text-muted);
  padding: var(--sp-xs) 0; /* 上下各 4px → 行高 11 + 8 = 19px */
}
.days {
  display: grid;
  grid-template-columns: repeat(7, var(--cal-day-cell));
  gap: var(--cal-day-gap); /* 1px */
}
.day {
  width: var(--cal-day-cell);
  height: var(--cal-day-cell);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--text-caption);
  color: var(--color-text);
  border-radius: var(--r-sm);
  cursor: pointer;
  user-select: none;
  transition: background 0.12s;
}
.day:hover:not(.other-month):not(.selected) {
  background: var(--color-surface-secondary);
}
.day.other-month {
  color: var(--color-text-muted);
  cursor: default;
}
.day.today {
  background: var(--color-surface-secondary);
  font-weight: 600;
}
.day.selected {
  background: var(--color-accent);
  color: #fff;
  font-weight: 600;
}
.day.today.selected {
  /* 同时为今天与选中：以选中态为主，保留信息但不堆叠；用描边暗示「今天」 */
  box-shadow: inset 0 0 0 2px var(--color-accent-hover);
}
</style>