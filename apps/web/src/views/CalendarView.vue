<script setup lang="ts">
// 日历视图：顶栏（当前中心年份 + 年份导航）+ 多年画布。
import { useCalendarStore } from '@/stores/calendar';
import { ChevronLeft, ChevronRight, Target } from 'lucide-vue-next';
import BaseIconButton from '@/components/base/BaseIconButton.vue';
import CalendarCanvas from '@/components/calendar/CalendarCanvas.vue';

const store = useCalendarStore();
</script>

<template>
  <div class="calendar-view">
    <header class="cal-header">
      <div class="year-title">{{ store.centerYear }} 年</div>
      <div class="cal-tools">
        <BaseIconButton label="上一年" @click="store.goToPrevYear()">
          <ChevronLeft :size="16" />
        </BaseIconButton>
        <BaseIconButton label="回到今天" @click="store.goToToday()">
          <Target :size="15" />
        </BaseIconButton>
        <BaseIconButton label="下一年" @click="store.goToNextYear()">
          <ChevronRight :size="16" />
        </BaseIconButton>
      </div>
    </header>
    <CalendarCanvas />
  </div>
</template>

<style scoped>
.calendar-view {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  position: relative;
}
.cal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--sp-xl) var(--sp-2xl);
  flex-shrink: 0;
}
.year-title {
  font-size: var(--text-page-title);
  font-weight: 600;
  color: var(--color-text);
}
.cal-tools {
  display: flex;
  gap: var(--sp-sm);
}
</style>