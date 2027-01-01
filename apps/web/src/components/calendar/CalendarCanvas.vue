<script setup lang="ts">
// 日历画布：视口（overflow:hidden）+ 变换画布（translate+scale）。
// 年份块绝对定位，top 由 yearTop(year) 数学算出；渲染哪些年份由 store.renderYears 反推，
// Vue keyed v-for 自动回收远离视口的节点 → DOM 数量有上界。
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useCalendarStore } from '@/stores/calendar';
import { touchDistance, touchMidpoint, underlineThickness, yearTop } from '@/calendar/geometry';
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
  // 日期横线厚度随缩放反算（UI_DESIGN §6.8：屏幕厚度恒定在 2–4px）。
  // 在画布根节点下发，MonthCard 的 .day-rule 通过继承读取，无需逐格传 prop。
  '--cal-underline-thickness': `${underlineThickness(store.scale)}px`,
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
  if (Date.now() < suppressMouseUntil) return;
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

// —— 触摸手势（触摸屏单指平移 / 双指捏合缩放）——
// tap（单指无位移）不 preventDefault，让 click 自然派发以保留日期点选；
// 单指位移超过阈值才进入平移；双指一旦出现立即接管并阻止浏览器默认手势。
// suppressMouseUntil：触屏会话期间忽略由 touch 合成的 mouse 事件，避免与鼠标拖拽重复处理。
const TAP_SLOP = 6;
let suppressMouseUntil = 0;
let touchDragging = false;
let touchStartX = 0;
let touchStartY = 0;
let touchLastX = 0;
let touchLastY = 0;
let pinching = false;
let pinchLastDistance = 0;
let pinchLastMid = { x: 0, y: 0 };

function touchPoint(e: TouchEvent, idx: number): { x: number; y: number } {
  const t = e.touches[idx];
  const rect = viewportEl.value?.getBoundingClientRect();
  return { x: t.clientX - (rect?.left ?? 0), y: t.clientY - (rect?.top ?? 0) };
}

function onTouchStart(e: TouchEvent) {
  suppressMouseUntil = Number.MAX_SAFE_INTEGER;
  markInteracting();
  if (e.touches.length >= 2) {
    e.preventDefault();
    store.cancelTween();
    touchDragging = false;
    pinching = true;
    const a = touchPoint(e, 0);
    const b = touchPoint(e, 1);
    pinchLastDistance = touchDistance(a, b);
    pinchLastMid = touchMidpoint(a, b);
  } else {
    const p = touchPoint(e, 0);
    touchStartX = p.x;
    touchStartY = p.y;
    touchLastX = p.x;
    touchLastY = p.y;
    touchDragging = false;
    pinching = false;
  }
}

function onTouchMove(e: TouchEvent) {
  if (pinching && e.touches.length >= 2) {
    e.preventDefault();
    markInteracting();
    const a = touchPoint(e, 0);
    const b = touchPoint(e, 1);
    const dist = touchDistance(a, b);
    const mid = touchMidpoint(a, b);
    if (pinchLastDistance > 0 && dist > 0) {
      store.zoomAt(mid.x, mid.y, dist / pinchLastDistance);
    }
    store.panBy(mid.x - pinchLastMid.x, mid.y - pinchLastMid.y);
    pinchLastDistance = dist;
    pinchLastMid = mid;
    return;
  }

  if (e.touches.length === 1 && !pinching) {
    const p = touchPoint(e, 0);
    if (!touchDragging) {
      if (Math.hypot(p.x - touchStartX, p.y - touchStartY) < TAP_SLOP) return;
      touchDragging = true;
      store.cancelTween();
      touchLastX = p.x;
      touchLastY = p.y;
      return;
    }
    e.preventDefault();
    markInteracting();
    store.panBy(p.x - touchLastX, p.y - touchLastY);
    touchLastX = p.x;
    touchLastY = p.y;
  }
}

function onTouchEnd(e: TouchEvent) {
  if (e.touches.length === 0) {
    pinching = false;
    touchDragging = false;
    // 触屏会话结束：留 50ms 窗口忽略 tap 合成的 mouse 事件，之后恢复鼠标交互
    suppressMouseUntil = Date.now() + 50;
  } else if (e.touches.length === 1) {
    // 从双指回落单指：重置单指基准，避免画布跳变
    pinching = false;
    touchDragging = false;
    const p = touchPoint(e, 0);
    touchStartX = p.x;
    touchStartY = p.y;
    touchLastX = p.x;
    touchLastY = p.y;
  }
}

function onTouchCancel() {
  pinching = false;
  touchDragging = false;
  suppressMouseUntil = Date.now() + 50;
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
  viewportEl.value?.addEventListener('touchstart', onTouchStart, { passive: false });
  viewportEl.value?.addEventListener('touchmove', onTouchMove, { passive: false });
  viewportEl.value?.addEventListener('touchend', onTouchEnd);
  viewportEl.value?.addEventListener('touchcancel', onTouchCancel);
});

onBeforeUnmount(() => {
  ro?.disconnect();
  store.cancelTween();
  if (settleTimer !== null) clearTimeout(settleTimer);
  if (viewportEl.value) {
    viewportEl.value.removeEventListener('wheel', onWheel);
    viewportEl.value.removeEventListener('mousedown', onMouseDown);
    viewportEl.value.removeEventListener('touchstart', onTouchStart);
    viewportEl.value.removeEventListener('touchmove', onTouchMove);
    viewportEl.value.removeEventListener('touchend', onTouchEnd);
    viewportEl.value.removeEventListener('touchcancel', onTouchCancel);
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
        :date-notes="store.dateNotes"
        :date-underlines="store.dateUnderlines"
        :style="{ top: yearTop(year) + 'px' }"
        class="year-block-positioned"
        @select="store.selectDateFromGrid"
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
  touch-action: none;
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