// 日历 UI 状态：仅管理前端展示状态（不入库）。服务器数据始终以 API 返回结果为准。
import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useCalendarStore = defineStore('calendar', () => {
  // 当前展示的年份
  const viewYear = ref(new Date().getFullYear());
  // 选中的日期（YYYY-MM-DD），null 表示未选中
  const selectedDate = ref<string | null>(null);
  // 画布缩放比例，1 为默认
  const scale = ref(1);

  function selectDate(date: string) {
    selectedDate.value = date;
  }

  function clearSelection() {
    selectedDate.value = null;
  }

  function setViewYear(year: number) {
    viewYear.value = year;
  }

  function goToPrevYear() {
    viewYear.value -= 1;
  }

  function goToNextYear() {
    viewYear.value += 1;
  }

  function setScale(value: number) {
    scale.value = value;
  }

  return {
    viewYear,
    selectedDate,
    scale,
    selectDate,
    clearSelection,
    setViewYear,
    goToPrevYear,
    goToNextYear,
    setScale,
  };
});