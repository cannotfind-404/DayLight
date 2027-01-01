<script setup lang="ts">
// 单月卡片：固定 42 格（6×7）以保证月卡高度恒定，坐标模型依赖此高度。
// 日期格内除日期数字外可展示当日笔记（8px、格内换行、超出裁切）；
// 完整笔记通过约 1 秒悬停浮层展示，浮层 Teleport 到 body，避免被日历视口 overflow:hidden 裁切。
// v0.3 新增日期横线：底边内侧的水平色条（UI_DESIGN §6.8），与荧光笔背景、日期笔记分属不同视觉通道。
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { buildMonthGrid, weekdayLabel } from '@/calendar/dates';
import { MARKER_COLOR_VARS, MARKER_UNDERLINE_COLOR_VARS } from '@/calendar/markers';
import type { MarkerColor } from '@daylight/contracts';

const props = defineProps<{
  year: number;
  month: number; // 1-12
  selectedDate: string | null;
  today: string;
  journalDates: Set<string>; // 存在正常日记的日期集合（供底部日记圆点）
  dateMarkers: Map<string, MarkerColor>; // 手动颜色标记 date -> color（供荧光笔背景）
  dateNotes: Map<string, string>; // 日期笔记 date -> content（供日期格内展示与悬停浮层）
  dateUnderlines: Map<string, MarkerColor>; // 日期横线 date -> color（供底边内侧色条）
}>();

const emit = defineEmits<{ select: [date: string] }>();

const MONTH_NAMES = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
];

const SHOW_JOURNAL_DOT = false;
function hasJournal(date: string): boolean {
  return props.journalDates.has(date);
}
function markerStyle(date: string): { background: string } | undefined {
  const color = props.dateMarkers.get(date);
  return color ? { background: MARKER_COLOR_VARS[color] } : undefined;
}
// 日期横线的渲染色（加深版）；非本月填充格不渲染，与日期数字的处理一致。
function underlineStyle(date: string, inMonth: boolean): { background: string } | undefined {
  if (!inMonth) return undefined;
  const color = props.dateUnderlines.get(date);
  return color ? { background: MARKER_UNDERLINE_COLOR_VARS[color] } : undefined;
}
// 取日期格内要展示的笔记文本（仅本月格、且内容非空时展示）
function noteOf(date: string, inMonth: boolean): string | null {
  if (!inMonth) return null;
  const text = props.dateNotes.get(date);
  return text && text.trim() !== '' ? text : null;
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

// —— 悬停浮层（UI_DESIGN §6.7）：仅悬停设备、约 1 秒后展示完整笔记 ——
const HOVER_DELAY_MS = 1000;
const TOOLTIP_MARGIN = 8; // 与屏幕边缘的安全距离
const TOOLTIP_OFFSET = 6; // 与日期格的间距

interface TooltipState {
  text: string;
  left: number;
  top: number;
  ready: boolean; // 首次渲染隐藏，测量完尺寸后再显示，避免闪烁到左上角
}

const tooltip = ref<TooltipState | null>(null);
const tooltipEl = ref<HTMLElement | null>(null);
let hoverTimer: ReturnType<typeof setTimeout> | null = null;

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// 仅支持悬停的设备启用浮层；触屏设备通过选中日期后的右侧栏查看完整笔记
function supportsHover(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
}

// 日历平移 / 缩放 / 页面滚动后浮层位置失效，直接关闭
function onViewportChange(): void {
  hideTooltip();
}

// 挂上「位置失效即关闭」的全局监听（仅在浮层生命周期内存在）
function attachDismissListeners(): void {
  window.addEventListener('wheel', onViewportChange, { passive: true, capture: true });
  window.addEventListener('pointerdown', onViewportChange, { passive: true, capture: true });
  window.addEventListener('scroll', onViewportChange, { passive: true, capture: true });
  window.addEventListener('resize', onViewportChange, { passive: true });
}

function detachDismissListeners(): void {
  window.removeEventListener('wheel', onViewportChange, true);
  window.removeEventListener('pointerdown', onViewportChange, true);
  window.removeEventListener('scroll', onViewportChange, true);
  window.removeEventListener('resize', onViewportChange);
}

// 关闭浮层：清计时器、清状态、摘监听（三者保持一致，避免残留监听）
function hideTooltip(): void {
  if (hoverTimer !== null) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
  if (tooltip.value !== null) {
    tooltip.value = null;
  }
  detachDismissListeners();
}

// 计算并展示浮层：水平居中于日期格并避开左右边缘；优先显示在格子上方，空间不足改到下方
async function showTooltip(date: string, cellEl: HTMLElement): Promise<void> {
  const text = props.dateNotes.get(date);
  if (!text || text.trim() === '') return;
  const rect = cellEl.getBoundingClientRect();
  tooltip.value = { text, left: rect.left, top: rect.top, ready: false };
  await nextTick();
  const el = tooltipEl.value;
  if (!el || tooltip.value === null) return; // 测量前已被关闭

  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const left = clampNum(
    rect.left + rect.width / 2 - w / 2,
    TOOLTIP_MARGIN,
    Math.max(TOOLTIP_MARGIN, vw - w - TOOLTIP_MARGIN),
  );
  let top = rect.top - h - TOOLTIP_OFFSET;
  if (top < TOOLTIP_MARGIN) {
    top = rect.bottom + TOOLTIP_OFFSET; // 上方空间不足 → 改到下方
  }
  top = clampNum(top, TOOLTIP_MARGIN, Math.max(TOOLTIP_MARGIN, vh - h - TOOLTIP_MARGIN));

  tooltip.value = { text, left, top, ready: true };
}

// 鼠标进入日期格：有笔记且设备支持悬停时，延迟 1 秒后显示完整笔记浮层
function onCellEnter(date: string, inMonth: boolean, ev: MouseEvent): void {
  if (!inMonth || !supportsHover()) return;
  const text = props.dateNotes.get(date);
  if (!text || text.trim() === '') return;
  const cellEl = ev.currentTarget as HTMLElement | null;
  if (!cellEl) return;
  hideTooltip();
  attachDismissListeners();
  hoverTimer = setTimeout(() => {
    hoverTimer = null;
    void showTooltip(date, cellEl);
  }, HOVER_DELAY_MS);
}

onBeforeUnmount(hideTooltip);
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
          'has-note': noteOf(cell.date, cell.inMonth) !== null,
          /* 仅在圆点启用时追加圆点带；SHOW_JOURNAL_DOT 为 false 时该类永不出现，
             底部空间只剩横线带 5px，与 v0.3 默认布局一致 */
          'has-dot': SHOW_JOURNAL_DOT,
        }"
        :style="cell.inMonth ? markerStyle(cell.date) : undefined"
        @click="onCellClick(cell.date, cell.inMonth)"
        @mouseenter="onCellEnter(cell.date, cell.inMonth, $event)"
        @mouseleave="hideTooltip"
      >
        <span class="day-num">{{ cell.day }}</span>
        <span v-if="noteOf(cell.date, cell.inMonth)" class="day-note">{{
          noteOf(cell.date, cell.inMonth)
        }}</span>
        <!-- v0.3 日期横线：底边内侧色条（UI_DESIGN §6.8）。绝对定位，不参与布局，
             因此当天有无横线都不会让日期数字或笔记上下跳动；底部空间恒定预留（见 .day 样式） -->
        <span
          v-if="underlineStyle(cell.date, cell.inMonth)"
          class="day-rule"
          :style="underlineStyle(cell.date, cell.inMonth)"
        />
        <!-- v0.3 停用日记存在圆点：几乎每天都有日记，圆点铺满整月造成视觉噪声；
             实现与样式均保留，将 SHOW_JOURNAL_DOT 改回 true 即可完整恢复 -->
        <span v-if="SHOW_JOURNAL_DOT && cell.inMonth && hasJournal(cell.date)" class="journal-dot" />
      </div>
    </div>
  </div>

  <!-- 完整笔记浮层：挂到 body，避免被日历视口 overflow:hidden 裁切 -->
  <Teleport to="body">
    <div
      v-if="tooltip"
      ref="tooltipEl"
      class="day-note-tooltip"
      role="tooltip"
      :style="{
        left: `${tooltip.left}px`,
        top: `${tooltip.top}px`,
        opacity: tooltip.ready ? '1' : '0',
      }"
    >{{ tooltip.text }}</div>
  </Teleport>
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
  position: relative; /* 供底部日记圆点与日期横线绝对定位 */
  width: var(--cal-day-cell);
  height: var(--cal-day-cell);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  /* 底部恒定预留横线带（UI_DESIGN §6.8：2px 线 + 3px 底距 = 5px）。
     恒定预留而非「有横线才留」，避免同月内日期数字随有无横线上下跳动。 */
  padding-bottom: var(--cal-underline-band);
  overflow: hidden; /* 笔记超出格子的部分在此裁切，保证不撑格、不溢出 */
  font-size: var(--text-caption);
  color: var(--color-text);
  border-radius: var(--r-sm);
  cursor: pointer;
  user-select: none;
  transition: background 0.12s;
}
/* 有笔记：日期数字上移、为下方笔记腾出空间；底部横线带与无笔记格一致（5px）。
   旧版为日记圆点预留 8px，v0.3 圆点停用后收窄到横线带所需高度，笔记带因此多出 3px。 */
.day.has-note {
  justify-content: flex-start;
  padding: 1px 2px var(--cal-underline-band);
}
.day-num {
  line-height: 1.05; /* 12px → 12.6px，为笔记留出稳定空间 */
}
/* 格内笔记：8px、自动换行、最多两行后裁切（不改变格子尺寸与列宽）；颜色与日期数字一致 */
.day-note {
  width: 100%;
  font-size: 8px;
  line-height: 1.1;
  color: inherit;
  text-align: center;
  overflow-wrap: anywhere;
  word-break: break-word;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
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
  /* 日记存在标记：深墨色小圆点，与荧光笔背景区分。
     v0.3 起横线占据底边内侧 3–5px，圆点必须让位：抬到横线带之上（6–10px），两者不重叠。
     §6.4「恢复时须按 §6.8 的底部空间分配重新确认布局」即指此处的让位。 */
  position: absolute;
  bottom: calc(var(--cal-underline-band) + 1px);
  left: 50%;
  transform: translateX(-50%);
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--color-text);
}
/* 圆点恢复时（SHOW_JOURNAL_DOT = true）在横线带之上追加 5px 圆点带，保证笔记不被圆点压住。
   常量保持 false 时该 class 永不出现，横线布局与 v0.3 默认表现完全一致。 */
.day.has-dot {
  padding-bottom: calc(var(--cal-underline-band) + 5px);
}
.day.has-note.has-dot {
  padding: 1px 2px calc(var(--cal-underline-band) + 5px);
}
/* 日期横线（UI_DESIGN §6.8）：底边内侧水平色条，与荧光笔背景、日期笔记分属不同视觉通道。
   - 位置：距底边 3px；宽度：日期格宽度的 60% 且水平居中；颜色由内联 style 取加深版变量。
   - 厚度不写死：--cal-underline-thickness 由 CalendarCanvas 按当前 scale 算出，
     保证屏幕厚度恒在 [2px, 4px]（缩到很小也不消失、放大也不变成粗块）。
   - 圆角取厚度的一半，scale=1 时正好是 §6.8 要求的 1px，其它缩放级别保持同样的胶囊形，
     不会因为格子变小而变成直角矩形。
   - 绝对定位：不参与布局，因此有无横线都不影响日期数字与笔记的位置。 */
.day-rule {
  position: absolute;
  bottom: var(--cal-underline-bottom-offset);
  left: 50%;
  transform: translateX(-50%);
  width: 60%;
  height: var(--cal-underline-thickness);
  border-radius: calc(var(--cal-underline-thickness) / 2);
}
/* 完整笔记浮层：固定定位挂到 body（不受日历 transform 与 overflow:hidden 影响），
   层级高于浮层容器、低于弹窗；pointer-events:none 不干扰日期格交互 */
.day-note-tooltip {
  position: fixed;
  z-index: 60;
  max-width: 200px;
  padding: 6px 10px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-md);
  box-shadow: var(--shadow-md);
  font-size: var(--text-caption);
  line-height: 1.45;
  color: var(--color-text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  pointer-events: none;
  transition: opacity 0.12s ease;
}
</style>