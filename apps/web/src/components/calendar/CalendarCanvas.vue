<script setup lang="ts">
// 日历画布：视口（overflow:hidden）+ 变换画布（translate+scale）。
// 年份块绝对定位，top 由 yearTop(year) 数学算出；渲染哪些年份由 store.renderYears 反推，
// Vue keyed v-for 自动回收远离视口的节点 → DOM 数量有上界。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useCalendarStore } from '@/stores/calendar';
import { yearTop } from '@/calendar/geometry';
import { todayStr } from '@/calendar/dates';
import YearBlock from './YearBlock.vue';

const store = useCalendarStore();
const viewportEl = ref<HTMLElement | null>(null);
const today = todayStr();

const canvasStyle = computed(() => ({
  transform: `translate(${store.panX}px, ${store.panY}px) scale(${store.scale})`,
}));

let ro: ResizeObserver | null = null;
let dragging = false;
let lastX = 0;
let lastY = 0;

function measure() {
  const el = viewportEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  store.setViewport(rect.width, rect.height);
}

function onWheel(e: WheelEvent) {
  const el = viewportEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    // 滚上（deltaY<0）放大；每次约 1.1 倍
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    store.zoomAt(x, y, factor);
  } else {
    e.preventDefault();
    // 普通滚轮 = 纵向平移画布：滚下（deltaY>0）→ 视口看向下方内容 → panY 减小
    store.panBy(0, -e.deltaY);
  }
}

function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return;
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  store.cancelTween();
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}
function onMouseMove(e: MouseEvent) {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  store.panBy(dx, dy);
}
function onMouseUp() {
  dragging = false;
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
}

onMounted(() => {
  measure();
  store.initToToday();
  // 视口尺寸就绪后，把今天所在年块垂直居中（无动画），首屏即落在当下
  const y = Number(today.slice(0, 4));
  store.centerYearOnScreen(y, false);
  if (viewportEl.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => measure());
    ro.observe(viewportEl.value);
  }
  viewportEl.value?.addEventListener('wheel', onWheel, { passive: false });
  viewportEl.value?.addEventListener('mousedown', onMouseDown);
});

onBeforeUnmount(() => {
  ro?.disconnect();
  store.cancelTween();
  if (viewportEl.value) {
    viewportEl.value.removeEventListener('wheel', onWheel);
    viewportEl.value.removeEventListener('mousedown', onMouseDown);
  }
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
});
</script>

<template>
  <div ref="viewportEl" class="cal-viewport">
    <div class="cal-canvas" :style="canvasStyle">
      <YearBlock
        v-for="year in store.renderYears"
        :key="year"
        :year="year"
        :selected-date="store.selectedDate"
        :today="today"
        :journal-dates="store.journalDates"
        :date-markers="store.dateMarkers"
        :style="{ top: yearTop(year) + 'px' }"
        class="year-block-positioned"
        @select="store.selectDate"
      />
    </div>
  </div>
</template>

<style scoped>
.cal-viewport {
  position: relative;
  flex: 1;
  overflow: hidden;
  background: var(--color-bg);
  cursor: grab;
}
.cal-viewport:active {
  cursor: grabbing;
}
.cal-canvas {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  will-change: transform;
}
.year-block-positioned {
  position: absolute;
  left: 0;
}
</style>