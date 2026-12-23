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

// 「交互中」状态：拖拽/滚轮/resize 期间保持 will-change 以保流畅，
// 静止后移除，让浏览器按当前 scale 重新栅格化文字（修复放大后文字模糊）。
const interacting = ref(false);
let settleTimer: ReturnType<typeof setTimeout> | null = null;

function markInteracting() {
  interacting.value = true;
  if (settleTimer !== null) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    interacting.value = false;
    settleTimer = null;
  }, 150);
}

const canvasStyle = computed(() => ({
  transform: `translate(${store.panX}px, ${store.panY}px) scale(${store.scale})`,
  willChange: interacting.value ? 'transform' : 'auto',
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
  markInteracting();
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
    // 普通滚轮 / 触控板双指滑动 = 平移画布：
    //   滚下（deltaY>0）→ 视口看向下方 → panY 减小
    //   双指向右滑（deltaX>0）→ 视口看向右侧 → panX 减小
    store.panBy(-e.deltaX, -e.deltaY);
  }
}

function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return;
  markInteracting();
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  store.cancelTween();
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}
function onMouseMove(e: MouseEvent) {
  if (!dragging) return;
  markInteracting();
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
  // 视口尺寸就绪后，按视口宽度适配默认缩放（含留白的年块完整可见），
  // 再把今天的日期格居中（无动画），首屏即完整落在当下
  store.setScale(store.fitScale());
  store.centerDateOnScreen(today, false);
  if (viewportEl.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      markInteracting();
      measure();
    });
    ro.observe(viewportEl.value);
  }
  viewportEl.value?.addEventListener('wheel', onWheel, { passive: false });
  viewportEl.value?.addEventListener('mousedown', onMouseDown);
});

onBeforeUnmount(() => {
  ro?.disconnect();
  store.cancelTween();
  if (settleTimer !== null) clearTimeout(settleTimer);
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
}
.year-block-positioned {
  position: absolute;
  left: var(--cal-canvas-margin-x);
}
</style>