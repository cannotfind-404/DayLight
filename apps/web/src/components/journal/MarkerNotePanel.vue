<script setup lang="ts">
// 「标记与笔记」tab：颜色标记与日期笔记共用底部同一个「保存」按钮。
// 交互：改动先暂存在本地，点击保存后一次性提交，成功后即时刷新日历格展示。
import { computed, ref, watch } from 'vue';
import { DATE_NOTE_MAX_LENGTH, MARKER_COLORS, type MarkerColor } from '@daylight/contracts';
import { useCalendarStore } from '@/stores/calendar';
import { MARKER_COLOR_VARS } from '@/calendar/markers';
import { useNoticeStore } from '@/stores/notice';
import { upsertDateMarker, deleteDateMarker } from '@/api/date-marker';
import { upsertDateNote } from '@/api/date-note';
import { ApiError } from '@/api/error';
import BaseButton from '@/components/base/BaseButton.vue';

// 日期笔记字符上限：与契约层共用同一常量（见 PRD_v0.2 §3.3.4）
const NOTE_MAX = DATE_NOTE_MAX_LENGTH;

const calendar = useCalendarStore();
const notice = useNoticeStore();

const date = computed(() => calendar.selectedDate);

// 服务端当前值（用于判断是否有改动、以及「无标记」时是否需要调用删除）
const savedColor = computed<MarkerColor | null>(() =>
  date.value ? calendar.dateMarkers.get(date.value) ?? null : null,
);
const savedNote = computed<string>(() =>
  date.value ? calendar.dateNotes.get(date.value) ?? '' : '',
);

// 本地暂存值：切换日期或外部数据变化时重置，避免把 A 日期的改动带到 B 日期
const stagedColor = ref<MarkerColor | null>(null);
const stagedNote = ref('');
const saving = ref(false);

function resetStaged(): void {
  stagedColor.value = savedColor.value;
  stagedNote.value = savedNote.value;
}

// 是否有未保存的改动（标记或笔记任一不同即视为有改动）
const isDirty = computed(
  () => stagedColor.value !== savedColor.value || stagedNote.value !== savedNote.value,
);
const noteCount = computed(() => stagedNote.value.length);

watch(date, resetStaged, { immediate: true });
watch([savedColor, savedNote], () => {
  // 仅在本地无改动时跟随外部刷新，避免覆盖用户正在编辑的内容
  if (!isDirty.value) resetStaged();
});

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
    cssVar: MARKER_COLOR_VARS[c],
  })),
  { color: null, label: '无', cssVar: 'transparent' },
];

function pickColor(color: MarkerColor | null): void {
  stagedColor.value = color;
}

// 提交暂存的标记与笔记；两者互不影响，任一失败都会提示并保留其余本地状态
async function save(): Promise<void> {
  const d = date.value;
  if (!d || saving.value || !isDirty.value) return;
  saving.value = true;
  try {
    // 颜色标记：仅当与已保存值不同才提交；选择「无」时删除（无标记则跳过，避免 404）
    if (stagedColor.value !== savedColor.value) {
      if (stagedColor.value === null) {
        if (savedColor.value !== null) await deleteDateMarker(d);
        calendar.unmarkDateMarker(d);
      } else {
        await upsertDateMarker(d, stagedColor.value);
        calendar.markDateMarker(d, stagedColor.value);
      }
    }

    // 日期笔记：空内容由后端按「清空」语义处理（删除该日期笔记并返回 null）
    if (stagedNote.value !== savedNote.value) {
      await upsertDateNote(d, stagedNote.value);
      calendar.setDateNote(d, stagedNote.value);
    }

    calendar.refreshMarkers(); // 与服务端对齐（含范围缓存失效）
    notice.push('success', '已保存标记与笔记');
  } catch (e) {
    const message =
      e instanceof ApiError && e.code === 'VALIDATION_ERROR'
        ? `笔记不能超过 ${NOTE_MAX} 个字符`
        : '保存失败';
    notice.error(message);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="marker-note-panel">
    <template v-if="date">
      <!-- 颜色标记 -->
      <section class="block">
        <p class="hint">为这一天涂上颜色，标记重要的日子。</p>
        <div class="swatches">
          <button
            v-for="sw in SWATCHES"
            :key="sw.label"
            class="swatch"
            :class="{ active: stagedColor === sw.color, none: sw.color === null }"
            :style="{ background: sw.cssVar }"
            :title="sw.label"
            :aria-label="sw.label"
            @click="pickColor(sw.color)"
          >
            <span v-if="sw.color === null" class="none-mark">∅</span>
          </button>
        </div>
      </section>

      <!-- 日期笔记 -->
      <section class="block">
        <div class="note-head">
          <label class="note-label" :for="`date-note-${date}`">日期笔记</label>
          <span class="note-count">{{ noteCount }} / {{ NOTE_MAX }}</span>
        </div>
        <textarea
          :id="`date-note-${date}`"
          v-model="stagedNote"
          class="note-input"
          :maxlength="NOTE_MAX"
          rows="3"
          placeholder="为这一天写一句简短的话……"
        ></textarea>
      </section>

      <!-- 共用保存按钮 -->
      <div class="actions">
        <BaseButton variant="primary" :disabled="!isDirty || saving" @click="save">
          {{ saving ? '保存中…' : '保存' }}
        </BaseButton>
      </div>
    </template>
    <p v-else class="empty">请先在日历上选择一个日期。</p>
  </div>
</template>

<style scoped>
.marker-note-panel {
  display: flex;
  flex-direction: column;
  gap: var(--sp-lg);
}
.block {
  display: flex;
  flex-direction: column;
  gap: var(--sp-sm);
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
  box-shadow: var(--focus-ring);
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
.note-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.note-label {
  font-size: var(--text-caption);
  color: var(--color-text-secondary);
}
.note-count {
  font-size: var(--text-caption);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
/* 笔记输入框：复用日记编辑区的中性输入观感，仅补边框以区分「表单感」与正文 */
.note-input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--color-border);
  border-radius: var(--r-md);
  background: var(--color-surface);
  padding: var(--sp-sm) var(--sp-md);
  font-family: inherit;
  font-size: var(--text-body);
  line-height: 1.6;
  color: var(--color-text);
  resize: vertical;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.note-input::placeholder {
  color: var(--color-text-muted);
}
.note-input:focus {
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
}
.actions {
  display: flex;
  justify-content: flex-end;
}
.empty {
  font-size: var(--text-secondary);
  color: var(--color-text-muted);
}
</style>