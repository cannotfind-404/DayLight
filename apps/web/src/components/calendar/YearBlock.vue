<script setup lang="ts">
// 年份块：某年的完整 12 个月（4 行 × 3 列），尺寸固定为几何常量。
import MonthCard from './MonthCard.vue';
import type { MarkerColor } from '@daylight/contracts';

defineProps<{
  year: number;
  selectedDate: string | null;
  today: string;
  journalDates: Set<string>;
  dateMarkers: Map<string, MarkerColor>;
  dateNotes: Map<string, string>;
  dateUnderlines: Map<string, MarkerColor>;
}>();

const emit = defineEmits<{ select: [date: string] }>();

const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
</script>

<template>
  <div class="year-block">
    <div class="year-title">{{ year }} 年</div>
    <div class="year-grid">
      <MonthCard
        v-for="m in months"
        :key="m"
        :year="year"
        :month="m"
        :selected-date="selectedDate"
        :today="today"
        :journal-dates="journalDates"
        :date-markers="dateMarkers"
        :date-notes="dateNotes"
        :date-underlines="dateUnderlines"
        @select="emit('select', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.year-block {
  width: var(--cal-year-block-width);
  height: var(--cal-year-block-height);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}
.year-title {
  height: var(--cal-year-title-height); /* 34px，与工具栏图标按钮对齐 */
  display: flex;
  align-items: center;
  font-size: var(--text-page-title);
  font-weight: 600;
  color: var(--color-text);
  margin-bottom: var(--sp-xl); /* 24px */
}
.year-grid {
  display: grid;
  grid-template-columns: repeat(3, var(--cal-month-card-width));
  grid-template-rows: repeat(4, var(--cal-month-card-height));
  gap: var(--cal-month-gap); /* 24px */
}
</style>