<script setup lang="ts">
// 单月卡片：固定 42 格（6×7）以保证月卡高度恒定，坐标模型依赖此高度。
import { computed } from 'vue';
import { buildMonthGrid, weekdayLabel } from '@/calendar/dates';
import type { MarkerColor } from '@daylight/contracts';

const props = defineProps<{
  year: number;
  month: number; // 1-12
  selectedDate: string | null;
  today: string;
  journalDates: Set<string>; // 存在正常日记的日期集合（供底部日记圆点）
  dateMarkers: Map<string, MarkerColor>; // 手动颜色标记 date -> color（供荧光笔背景）
}>();

const emit = defineEmits<{ select: [date: string] }>();

const MONTH_NAMES = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
];

// 标记色枚举 → CSS 变量（低饱和度，荧光笔背景）
const MARKER_COLOR_VARS: Record<MarkerColor, string> = {
  terracotta: 'var(--mark-terracotta)',
  sage: 'var(--mark-sage)',
  blue: 'var(--mark-blue)',
  rose: 'var(--mark-rose)',
  lavender: 'var(--mark-lavender)',
};

function hasJournal(date: string): boolean {
  return props.journalDates.has(date);
}
function markerStyle(date: string): { background: string } | undefined {
  const color = props.dateMarkers.get(date);
  return color ? { background: MARKER_COLOR_VARS[color] } : undefined;
}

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
        :style="cell.inMonth ? markerStyle(cell.date) : undefined"
        @click="onCellClick(cell.date, cell.inMonth)"
      >
        {{ cell.day }}
        <span v-if="cell.inMonth && hasJournal(cell.date)" class="journal-dot" />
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
  position: relative; /* 供底部日记圆点绝对定位 */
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
  /* 选中改用 Accent 粗描边，不填充背景，避免覆盖荧光笔颜色背景 */
  box-shadow: inset 0 0 0 2px var(--color-accent);
  font-weight: 600;
}
.day.today.selected {
  /* 今天 + 选中：柔和背景（今天）+ 粗描边（选中）+ 加粗，两者信息均保留 */
  background: var(--color-surface-secondary);
  box-shadow: inset 0 0 0 2px var(--color-accent);
  font-weight: 600;
}
.journal-dot {
  /* 日记存在标记：底部深墨色小圆点，与荧光笔背景区分 */
  position: absolute;
  bottom: 3px;
  left: 50%;
  transform: translateX(-50%);
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--color-text);
}
</style>