<script setup lang="ts">
// 应用外壳：三栏布局（侧栏 + 主内容区 + 日记区），跨路由持久存在，保证状态不丢失。
// H2：左右两侧宽度可拖拽调整；宽度仅本会话有效，刷新后回到默认值。
// 回收站路由下隐藏右侧日记区（及其分隔条），让列表占满主区域。
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { X } from 'lucide-vue-next';
import Sidebar from '@/layouts/Sidebar.vue';
import JournalPanel from '@/components/journal/JournalPanel.vue';
import { useCalendarStore } from '@/stores/calendar';

const route = useRoute();
const showJournal = computed(() => !route.path.startsWith('/recycle-bin'));

// 三栏宽度（px）：默认值对齐 UI_DESIGN §4.2 建议区间，不持久化到 localStorage。
const SIDEBAR_DEFAULT = 220;
const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 320;
const JOURNAL_DEFAULT = 380;
const JOURNAL_MIN = 280;
const JOURNAL_MAX = 560;

// 窄屏断点（px）与紧凑侧栏宽度：≤900px 时侧栏收缩为图标导航、日记区改为浮层。
const NARROW_BP = 900;
const SIDEBAR_COMPACT_WIDTH = 64;

const sidebarWidth = ref(SIDEBAR_DEFAULT);
const journalWidth = ref(JOURNAL_DEFAULT);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// 启动一次横向拖拽：side='left' 调整侧栏（右拉变宽），side='right' 调整日记区（左拉变宽）。
// 拖动期间给 body 加 resizing 类，全局禁用文本选中并固定光标，避免选区干扰。
function startDrag(side: 'left' | 'right', e: MouseEvent) {
  if (e.button !== 0) return;
  e.preventDefault();
  const startX = e.clientX;
  const startW = side === 'left' ? sidebarWidth.value : journalWidth.value;

  function onMove(ev: MouseEvent) {
    const delta = ev.clientX - startX;
    if (side === 'left') {
      sidebarWidth.value = clamp(startW + delta, SIDEBAR_MIN, SIDEBAR_MAX);
    } else {
      journalWidth.value = clamp(startW - delta, JOURNAL_MIN, JOURNAL_MAX);
    }
  }
  function onUp() {
    document.body.classList.remove('resizing');
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  }

  document.body.classList.add('resizing');
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

// grid 列模板：侧栏 | 主区自适应 | 日记区；回收站路由隐藏日记区；
// 窄屏下日记区为浮层、不占 grid 列，固定为「紧凑侧栏 + 主区」两列。
const isNarrow = ref(false);
// 窄屏日记浮层开合：默认收起；用户点击日历日期（selectionSeq 变化）时打开。
const journalOpen = ref(false);
let narrowMql: MediaQueryList | null = null;

function onNarrowChange(e: MediaQueryListEvent) {
  isNarrow.value = e.matches;
  if (!e.matches) journalOpen.value = false; // 回到宽屏，复位浮层状态
}

onMounted(() => {
  narrowMql = window.matchMedia(`(max-width: ${NARROW_BP}px)`);
  isNarrow.value = narrowMql.matches;
  narrowMql.addEventListener('change', onNarrowChange);
});
onBeforeUnmount(() => {
  narrowMql?.removeEventListener('change', onNarrowChange);
});

const calendar = useCalendarStore();
watch(
  () => calendar.selectionSeq,
  () => {
    if (isNarrow.value) journalOpen.value = true;
  },
);

const gridTemplate = computed(() => {
  if (isNarrow.value) return `${SIDEBAR_COMPACT_WIDTH}px 1fr`;
  return showJournal.value
    ? `${sidebarWidth.value}px 1fr ${journalWidth.value}px`
    : `${sidebarWidth.value}px 1fr`;
});
</script>

<template>
  <div class="app-shell" :class="{ 'no-journal': !showJournal }" :style="{ gridTemplateColumns: gridTemplate }">
    <Sidebar :compact="isNarrow" />
    <div
      v-if="!isNarrow"
      class="divider divider-left"
      role="separator"
      aria-orientation="vertical"
      aria-label="调整侧栏宽度"
      :style="{ left: sidebarWidth + 'px' }"
      @mousedown="startDrag('left', $event)"
    />
    <main class="main-area">
      <router-view />
    </main>
    <template v-if="showJournal">
      <div
        v-if="!isNarrow"
        class="divider divider-right"
        role="separator"
        aria-orientation="vertical"
        aria-label="调整日记区宽度"
        :style="{ right: journalWidth + 'px' }"
        @mousedown="startDrag('right', $event)"
      />
      <aside
        class="journal-area"
        :class="{ 'journal-overlay': isNarrow, 'is-open': !isNarrow || journalOpen }"
        aria-label="日记编辑区"
      >
        <button
          v-if="isNarrow"
          class="journal-close"
          aria-label="关闭日记"
          @click="journalOpen = false"
        >
          <X :size="18" />
        </button>
        <JournalPanel />
      </aside>
    </template>
    <div
      v-if="isNarrow && journalOpen && showJournal"
      class="journal-backdrop"
      aria-hidden="true"
      @click="journalOpen = false"
    ></div>
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  display: grid;
  height: 100vh;
  overflow: hidden;
}
.main-area {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--color-bg);
  min-width: 0;
}
.journal-area {
  background: var(--color-surface);
  border-left: 1px solid var(--color-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}
/* 拖拽分隔条：以边界为中心的 6px 命中区，悬浮时显示一条高亮线 */
.divider {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 6px;
  transform: translateX(-50%);
  cursor: col-resize;
  z-index: 20;
  background: transparent;
}
.divider::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  transform: translateX(-50%);
  background: transparent;
  transition: background 0.15s ease;
}
.divider:hover::after {
  background: var(--color-border-strong);
}
.divider-right {
  transform: translateX(50%);
}
/* 窄屏：日记区改为右侧浮层 + 半透明遮罩 */
.journal-overlay {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(380px, 85vw);
  z-index: 40;
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.18);
  transform: translateX(100%);
  transition: transform 0.22s ease;
}
.journal-overlay.is-open {
  transform: translateX(0);
}
.journal-close {
  position: absolute;
  top: var(--sp-sm);
  right: var(--sp-sm);
  z-index: 41;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.journal-close:hover {
  background: var(--color-surface-secondary);
  color: var(--color-text);
}
.journal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.32);
  z-index: 39;
}
</style>

<style>
/* 拖拽期间全局禁选 + 固定光标，写在非 scoped 中以覆盖 iframe 外的 body */
body.resizing,
body.resizing * {
  user-select: none !important;
  cursor: col-resize !important;
}
</style>