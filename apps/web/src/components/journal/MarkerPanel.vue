<script setup lang="ts">
// 标记 tab：为选中日期设置 / 修改 / 移除手动颜色标记（5 色马卡龙 + 无）。
import { computed } from 'vue';
import { MARKER_COLORS, type MarkerColor } from '@daylight/contracts';
import { useCalendarStore } from '@/stores/calendar';
import { useNoticeStore } from '@/stores/notice';
import { upsertDateMarker, deleteDateMarker } from '@/api/date-marker';

const calendar = useCalendarStore();
const notice = useNoticeStore();

const date = computed(() => calendar.selectedDate);
const current = computed<MarkerColor | null>(() =>
  date.value ? calendar.dateMarkers.get(date.value) ?? null : null,
);

// 色块选项：5 种颜色 + 一个「无」。
interface Swatch {
  color: MarkerColor | null;
  label: string;
  cssVar: string;
}
const SWATCHES: Swatch[] = [
  ...MARKER_COLORS.map((c) => ({
    color: c,
    label: c,
    cssVar: `var(--mark-${c})`,
  })),
  { color: null, label: '无', cssVar: 'transparent' },
];

let busy = false;
async function pick(sw: Swatch): Promise<void> {
  if (!date.value || busy) return;
  busy = true;
  try {
    if (sw.color === null) {
      await deleteDateMarker(date.value);
      calendar.unmarkDateMarker(date.value);
    } else {
      await upsertDateMarker(date.value, sw.color);
      calendar.markDateMarker(date.value, sw.color);
    }
    calendar.refreshMarkers();
  } catch {
    notice.error('标记保存失败');
  } finally {
    busy = false;
  }
}
</script>

<template>
  <div class="marker-panel">
    <template v-if="date">
      <p class="hint">为这一天涂上颜色，标记重要的日子。</p>
      <div class="swatches">
        <button
          v-for="sw in SWATCHES"
          :key="sw.label"
          class="swatch"
          :class="{ active: current === sw.color, none: sw.color === null }"
          :style="{ background: sw.cssVar }"
          :title="sw.label"
          @click="pick(sw)"
        >
          <span v-if="sw.color === null" class="none-mark">∅</span>
        </button>
      </div>
    </template>
    <p v-else class="empty">请先在日历上选择一个日期。</p>
  </div>
</template>

<style scoped>
.marker-panel {
  display: flex;
  flex-direction: column;
  gap: var(--sp-md);
}
.hint {
  font-size: var(--text-secondary);
  color: var(--color-text-secondary);
  margin: 0;
  line-height: 1.6;
}
.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-sm);
}
.swatch {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
  display: grid;
  place-items: center;
  transition: transform 0.12s, border-color 0.12s;
}
.swatch:hover {
  transform: scale(1.08);
}
.swatch.active {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 2px rgba(165, 142, 118, 0.25);
}
.swatch.none {
  background: var(--color-surface);
  border: 1px dashed var(--color-border-strong);
}
.none-mark {
  font-size: 14px;
  color: var(--color-text-muted);
  font-weight: 600;
}
.empty {
  font-size: var(--text-secondary);
  color: var(--color-text-muted);
}
</style>