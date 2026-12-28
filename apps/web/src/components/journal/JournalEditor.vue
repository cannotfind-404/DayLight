<script setup lang="ts">
// 日记编辑器：按日期加载 → 展示态 / 编辑态切换 → 800ms 防抖自动保存。
// 空日记规则：正文为空且无附件 → 视作没有日记（自动软删除，日历不再显示圆点）。
// 有附件即视作有日记，即便正文为空。
import { nextTick, onUnmounted, ref, watch } from 'vue';
import { ImagePlus, PenLine, Pencil, Trash2, X } from 'lucide-vue-next';
import type { Attachment, Journal } from '@daylight/contracts';
import {
  getJournalByDate,
  createJournal,
  updateJournal,
  softDeleteJournal,
  hardDeleteJournal,
} from '@/api/journal';
import { uploadAttachment, deleteAttachment, attachmentUrl } from '@/api/attachment';
import { useCalendarStore } from '@/stores/calendar';
import { useNoticeStore } from '@/stores/notice';
import { debounce } from '@/utils/debounce';
import BaseButton from '@/components/base/BaseButton.vue';
import BaseDialog from '@/components/base/BaseDialog.vue';

const props = defineProps<{ date: string }>();
const calendar = useCalendarStore();
const notice = useNoticeStore();

type Mode = 'empty' | 'view' | 'edit';

const journal = ref<Journal | null>(null);
const attachments = ref<Attachment[]>([]);
const content = ref('');
const mode = ref<Mode>('empty');
const saving = ref(false);
const uploading = ref(false);
const confirmDelete = ref(false);
const textareaEl = ref<HTMLTextAreaElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

async function load(d: string): Promise<void> {
  const j = await getJournalByDate(d);
  if (d !== props.date) return; // 切换日期后丢弃过期响应
  journal.value = j;
  content.value = j?.content ?? '';
  attachments.value = j?.attachments ?? [];
  mode.value = j ? 'view' : 'empty';
}

// 800ms 防抖保存（TECH_DESIGN §16）
const scheduleSave = debounce(() => {
  void persist();
}, 800);

function isEffectivelyEmpty(): boolean {
  return content.value.trim() === '' && attachments.value.length === 0;
}

async function persist(): Promise<void> {
  if (saving.value) return;
  const c = content.value;
  const d = props.date;

  // 正文为空且无附件 → 视作没有日记：已存在则软删，未创建则什么都不做。
  if (isEffectivelyEmpty()) {
    if (journal.value) {
      saving.value = true;
      try {
        await softDeleteJournal(journal.value.id);
        if (d !== props.date) return;
        calendar.removeJournalDate(d);
        journal.value = null;
        attachments.value = [];
        mode.value = 'empty';
      } catch {
        notice.error('保存失败');
      } finally {
        saving.value = false;
      }
    }
    return;
  }

  saving.value = true;
  try {
    if (journal.value) {
      const updated = await updateJournal(journal.value.id, c);
      if (d !== props.date) return;
      journal.value = updated;
    } else {
      const created = await createJournal(d, c);
      if (d !== props.date) return;
      journal.value = created;
      calendar.addJournalDate(d);
    }
  } catch {
    notice.error('保存失败');
  } finally {
    saving.value = false;
  }
}

function onInput(): void {
  scheduleSave();
}

async function enterEdit(): Promise<void> {
  content.value = journal.value?.content ?? '';
  mode.value = 'edit';
  await nextTick();
  const el = textareaEl.value;
  if (el) {
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }
}

// 选择图片：无日记时先建临时空日记，上传成功则保留（视作有日记），失败则清理临时日记。
async function onPickFile(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ''; // 允许重复选择同一文件
  if (!file) return;

  scheduleSave.flush(); // 先把未落盘的正文改动存上，避免与建临时日记竞争

  let j = journal.value;
  let createdTemp = false;
  if (!j) {
    try {
      j = await createJournal(props.date, content.value);
      journal.value = j;
      createdTemp = true;
    } catch {
      notice.error('保存失败');
      return;
    }
  }

  uploading.value = true;
  try {
    const att = await uploadAttachment(j.id, file);
    if (props.date !== j.date) return; // 切走了日期，丢弃
    attachments.value.push(att);
    calendar.addJournalDate(props.date);
    if (mode.value === 'empty') mode.value = 'edit';
  } catch {
    notice.error('图片上传失败');
    // 上传失败且这篇是刚建的空日记 → 彻底清理，避免残留空日记污染日历与回收站
    if (createdTemp && isEffectivelyEmpty()) {
      try {
        await softDeleteJournal(j.id);
        await hardDeleteJournal(j.id);
      } catch {
        // 清理失败仅记录，不打扰用户
      }
      if (props.date === j.date) {
        journal.value = null;
        attachments.value = [];
        mode.value = 'empty';
        calendar.removeJournalDate(props.date);
      }
    }
  } finally {
    uploading.value = false;
  }
}

async function removeAttachment(id: string): Promise<void> {
  try {
    await deleteAttachment(id);
    attachments.value = attachments.value.filter((a) => a.id !== id);
    // 删完附件后若正文也为空 → 自动清理空日记
    if (isEffectivelyEmpty() && journal.value) {
      await softDeleteJournal(journal.value.id);
      calendar.removeJournalDate(props.date);
      journal.value = null;
      mode.value = 'empty';
    }
  } catch {
    notice.error('删除失败');
  }
}

function openOriginal(id: string): void {
  window.open(attachmentUrl(id), '_blank');
}

async function confirmDeleteJournal(): Promise<void> {
  if (!journal.value) return;
  const id = journal.value.id;
  const d = props.date;
  try {
    await softDeleteJournal(id);
    calendar.removeJournalDate(d);
    if (d === props.date) {
      journal.value = null;
      attachments.value = [];
      content.value = '';
      mode.value = 'empty';
    }
    confirmDelete.value = false;
  } catch {
    notice.error('删除失败');
  }
}

watch(
  () => props.date,
  (d) => {
    scheduleSave.flush(); // 切换日期前先把未保存的改动落盘
    void load(d);
  },
  { immediate: true },
);

onUnmounted(() => {
  scheduleSave.cancel();
});
</script>

<template>
  <div class="editor">
    <!-- 空状态：当天无日记 -->
    <div v-if="mode === 'empty'" class="empty-state">
      <div class="empty-icon"><PenLine :size="22" /></div>
      <p class="empty-title">这一天还没有记录</p>
      <p class="empty-sub">记录今天发生的事情……</p>
      <BaseButton variant="primary" @click="enterEdit">开始记录</BaseButton>
    </div>

    <!-- 展示态 -->
    <div v-else-if="mode === 'view'" class="view">
      <div class="view-toolbar">
        <BaseButton variant="ghost" @click="enterEdit"><Pencil :size="14" /> 编辑</BaseButton>
        <BaseButton variant="ghost" @click="confirmDelete = true"><Trash2 :size="14" /> 删除</BaseButton>
      </div>
      <div v-if="attachments.length" class="attachments">
        <div v-for="att in attachments" :key="att.id" class="thumb" @click="openOriginal(att.id)">
          <img :src="attachmentUrl(att.id)" alt="日记图片" />
        </div>
      </div>
      <div class="view-content" @click="enterEdit">
        <p v-if="journal?.content" class="content-text">{{ journal.content }}</p>
      </div>
    </div>

    <!-- 编辑态 -->
    <div v-else class="edit">
      <div class="attachments">
        <div v-for="att in attachments" :key="att.id" class="thumb">
          <img :src="attachmentUrl(att.id)" alt="日记图片" />
          <button class="thumb-del" :disabled="uploading" @click="removeAttachment(att.id)">
            <X :size="12" />
          </button>
        </div>
        <button class="thumb add" :disabled="uploading" @click="fileInput?.click()">
          <ImagePlus :size="18" />
        </button>
      </div>
      <textarea
        ref="textareaEl"
        v-model="content"
        class="textarea"
        placeholder="记录今天发生的事情……"
        @input="onInput"
      ></textarea>
      <div class="edit-meta">
        <span v-if="uploading" class="saving">上传中…</span>
        <span v-else-if="saving" class="saving">保存中…</span>
        <span v-else class="saved">已自动保存</span>
      </div>
      <input ref="fileInput" type="file" accept="image/*" class="hidden-input" @change="onPickFile" />
    </div>

    <BaseDialog v-model:open="confirmDelete" title="删除这篇日记？">
      <p>删除后将移入回收站，仍可恢复。</p>
      <template #footer>
        <BaseButton variant="secondary" @click="confirmDelete = false">取消</BaseButton>
        <BaseButton variant="danger" @click="confirmDeleteJournal">删除</BaseButton>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
/* 空状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-sm);
  padding: var(--sp-3xl) var(--sp-lg);
  text-align: center;
}
.empty-icon {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--color-surface-secondary);
  color: var(--color-text-muted);
  display: grid;
  place-items: center;
  margin-bottom: var(--sp-xs);
}
.empty-title {
  font-size: var(--text-body);
  color: var(--color-text-secondary);
  margin: 0;
  font-weight: 500;
}
.empty-sub {
  font-size: var(--text-caption);
  color: var(--color-text-muted);
  margin: 0 0 var(--sp-sm);
}
/* 附件缩略图网格 */
.attachments {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--sp-sm);
  margin-bottom: var(--sp-md);
}
.thumb {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: var(--r-md);
  overflow: hidden;
  background: var(--color-surface-secondary);
  cursor: pointer;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.thumb.add {
  display: grid;
  place-items: center;
  color: var(--color-text-muted);
  border: 1px dashed var(--color-border-strong);
  background: transparent;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.thumb.add:hover:not(:disabled) {
  background: var(--color-surface-secondary);
  color: var(--color-text-secondary);
}
.thumb.add:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.thumb-del {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: var(--color-scrim);
  color: var(--color-on-accent);
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 0;
}
.thumb-del:hover {
  background: var(--color-scrim-hover);
}
/* 展示态 */
.view {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.view-toolbar {
  display: flex;
  gap: var(--sp-xs);
  justify-content: flex-end;
  margin-bottom: var(--sp-sm);
}
.view-content {
  flex: 1;
  cursor: text;
  border-radius: var(--r-md);
  padding: var(--sp-sm) 2px;
}
.content-text {
  font-size: var(--text-body);
  line-height: 1.75;
  color: var(--color-text);
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0;
}
/* 编辑态 */
.edit {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: var(--sp-sm);
}
.textarea {
  flex: 1;
  min-height: 240px;
  width: 100%;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  font-family: inherit;
  font-size: var(--text-body);
  line-height: 1.75;
  color: var(--color-text);
  padding: var(--sp-sm) 2px;
}
.textarea::placeholder {
  color: var(--color-text-muted);
}
.edit-meta {
  height: 18px;
  font-size: var(--text-caption);
}
.saving {
  color: var(--color-text-muted);
}
.saved {
  color: var(--color-text-muted);
}
.hidden-input {
  display: none;
}
</style>