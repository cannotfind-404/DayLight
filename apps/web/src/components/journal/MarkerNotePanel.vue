<script setup lang="ts">
// 「标记与笔记」tab：颜色标记、日期横线、日期笔记三项共用底部同一个「保存」按钮。
// 交互：改动先暂存在本地，点击保存后一次性提交（三项并行、只提交改动项），
// 成功后即时刷新日历格展示；部分失败时按项提示并保留失败项的暂存值。
import { computed, ref, watch } from 'vue';
import { DATE_NOTE_MAX_LENGTH, MARKER_COLORS, type MarkerColor } from '@daylight/contracts';
import { useCalendarStore } from '@/stores/calendar';
import {
  MARKER_COLOR_VARS,
  UNDERLINE_OPTIONS,
  toggleUnderline,
} from '@/calendar/markers';
import { saveDateMarks, saveOutcomeNotice, type DateMarkValues } from '@/calendar/date-marks';
import { useNoticeStore } from '@/stores/notice';
import { upsertDateMarker, deleteDateMarker } from '@/api/date-marker';
import { upsertDateNote } from '@/api/date-note';
import {
  upsertDateUnderlineMarker,
  deleteDateUnderlineMarker,
} from '@/api/date-underline-marker';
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
// 横线：与颜色标记分开存储，同一天可同时存在两者
const savedUnderline = computed<MarkerColor | null>(() =>
  date.value ? calendar.dateUnderlines.get(date.value) ?? null : null,
);

// 本地暂存值：切换日期或外部数据变化时重置，避免把 A 日期的改动带到 B 日期
const stagedColor = ref<MarkerColor | null>(null);
const stagedUnderline = ref<MarkerColor | null>(null);
const stagedNote = ref('');
const saving = ref(false);

function resetStaged(): void {
  stagedColor.value = savedColor.value;
  stagedUnderline.value = savedUnderline.value;
  stagedNote.value = savedNote.value;
}

// 是否有未保存的改动（三项任一不同即视为有改动）
const isDirty = computed(
  () =>
    stagedColor.value !== savedColor.value ||
    stagedUnderline.value !== savedUnderline.value ||
    stagedNote.value !== savedNote.value,
);
const noteCount = computed(() => stagedNote.value.length);

watch(date, resetStaged, { immediate: true });
watch([savedColor, savedUnderline, savedNote], () => {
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

// 横线选项与切换逻辑来自共享模块（6 项、单选可取消），组件只负责渲染与点击。
// 预览色取加深版变量，与日历格 .day-rule 完全一致。
// 单选 + 可取消：再次点击已选中的同一项即取消（等价于「无」），因此不单独放清除按钮。
function pickUnderline(color: MarkerColor | null): void {
  stagedUnderline.value = toggleUnderline(stagedUnderline.value, color);
}

// 提交三项暂存值：颜色标记 / 日期横线 / 日期笔记共用这一个保存动作。
// 只提交改动项、三项并行；成功后按项同步到 store，失败项保留暂存值不清空。
async function save(): Promise<void> {
  const d = date.value;
  if (!d || saving.value || !isDirty.value) return;
  saving.value = true;
  try {
    const saved: DateMarkValues = {
      color: savedColor.value,
      underline: savedUnderline.value,
      note: savedNote.value,
    };
    const draft: DateMarkValues = {
      color: stagedColor.value,
      underline: stagedUnderline.value,
      note: stagedNote.value,
    };

    const outcome = await saveDateMarks(d, saved, draft, {
      upsertMarker: upsertDateMarker,
      deleteMarker: deleteDateMarker,
      upsertUnderline: upsertDateUnderlineMarker,
      deleteUnderline: deleteDateUnderlineMarker,
      upsertNote: upsertDateNote,
    });

    // 只把真正保存成功的项写回 store：失败项保持服务端旧值，
    // 于是 isDirty 仍为真、按钮仍可用，用户改的内容原样留在暂存里可直接重试。
    for (const kind of outcome.saved) {
      if (kind === 'color') {
        if (stagedColor.value === null) calendar.unmarkDateMarker(d);
        else calendar.markDateMarker(d, stagedColor.value);
      } else if (kind === 'underline') {
        if (stagedUnderline.value === null) calendar.unsetDateUnderline(d);
        else calendar.setDateUnderline(d, stagedUnderline.value);
      } else {
        calendar.setDateNote(d, stagedNote.value);
      }
    }

    if (outcome.saved.length > 0) calendar.refreshMarkers(); // 与服务端对齐（含范围缓存失效）
    const { kind, message } = saveOutcomeNotice(outcome);
    if (kind === 'success') notice.push('success', message);
    else notice.error(message);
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

      <!-- 日期横线 -->
      <section class="block">
        <p class="hint">在日期格底边画一条线，标出重要的日子。</p>
        <div class="underlines">
          <button
            v-for="op in UNDERLINE_OPTIONS"
            :key="op.label"
            class="underline-swatch"
            :class="{ active: stagedUnderline === op.color, none: op.color === null }"
            :title="op.label"
            :aria-label="op.label"
            :aria-pressed="stagedUnderline === op.color"
            @click="pickUnderline(op.color)"
          >
            <!-- 预览块内底部横线：位置/宽度/厚度与日历格一致，做到所见即所得 -->
            <span
              v-if="op.color !== null"
              class="underline-preview"
              :style="{ background: op.cssVar }"
            />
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
/* 日期横线选择器（UI_DESIGN §7.6）：6 项、36×26px、间距 6px，320px 侧栏内可完整放下。
   允许换行但不得横向滚动（§12 窄屏约束），因此用 flex-wrap 而非 nowrap。 */
.underlines {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
/* 每项即预览块：圆角矩形而非圆形——圆形会让人误以为这是第二种「颜色标记」 */
.underline-swatch {
  position: relative;
  width: 36px;
  height: 26px;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  padding: 0;
  cursor: pointer;
  transition: border-color 0.12s, box-shadow 0.12s;
}
.underline-swatch:hover {
  border-color: var(--color-border-strong);
}
/* 选中项以 Accent 描边高亮 */
.underline-swatch.active {
  border-color: var(--color-accent);
  box-shadow: var(--focus-ring);
}
/* 「无」：虚线边框、内部无横线，用于清除横线 */
.underline-swatch.none {
  border-style: dashed;
  border-color: var(--color-border-strong);
}
.underline-swatch.none.active {
  border-color: var(--color-accent);
}
/* 预览块内底部横线：距底边 3px、宽度 60% 居中、厚 2px，
   与日历格 .day-rule 的几何一致（颜色取加深版变量），做到所见即所得。 */
.underline-preview {
  position: absolute;
  bottom: 3px;
  left: 50%;
  transform: translateX(-50%);
  width: 60%;
  height: 2px;
  border-radius: 1px;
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