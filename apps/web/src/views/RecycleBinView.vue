<script setup lang="ts">
// 回收站：列出已软删日记，支持恢复与彻底删除。参考 ui-mockup.html 列表样式。
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { RotateCcw, Trash2 } from 'lucide-vue-next';
import type { RecycleBinJournalItem } from '@daylight/contracts';
import { listRecycleBin, restoreJournal, hardDeleteJournal } from '@/api/journal';
import { ApiError } from '@/api/error';
import { useCalendarStore } from '@/stores/calendar';
import { useNoticeStore } from '@/stores/notice';
import { parseDate } from '@/calendar/dates';
import BaseButton from '@/components/base/BaseButton.vue';
import BaseDialog from '@/components/base/BaseDialog.vue';

const router = useRouter();
const calendar = useCalendarStore();
const notice = useNoticeStore();

const items = ref<RecycleBinJournalItem[]>([]);
const loading = ref(false);
const hardTarget = ref<RecycleBinJournalItem | null>(null);
const showHardDialog = ref(false);

async function load(): Promise<void> {
  loading.value = true;
  try {
    items.value = await listRecycleBin();
  } catch {
    notice.error('加载回收站失败');
  } finally {
    loading.value = false;
  }
}

function fmtDate(date: string): string {
  const p = parseDate(date);
  return p ? `${p.y} 年 ${p.m} 月 ${p.d} 日` : date;
}

function fmtDeletedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function restore(item: RecycleBinJournalItem): Promise<void> {
  try {
    await restoreJournal(item.id);
    calendar.selectDate(item.date);
    calendar.refreshMarkers();
    notice.info('已恢复');
    void router.push('/');
  } catch (err) {
    if (err instanceof ApiError && err.code === 'JOURNAL_RESTORE_CONFLICT') {
      notice.error('原日期已存在日记，无法恢复');
    } else {
      notice.error('恢复失败');
    }
  }
}

async function confirmHardDelete(): Promise<void> {
  const target = hardTarget.value;
  if (!target) return;
  try {
    await hardDeleteJournal(target.id);
    calendar.refreshMarkers();
    items.value = items.value.filter((i) => i.id !== target.id);
    hardTarget.value = null;
    showHardDialog.value = false;
    notice.info('已彻底删除');
  } catch {
    notice.error('删除失败');
  }
}

function openHardDialog(item: RecycleBinJournalItem): void {
  hardTarget.value = item;
  showHardDialog.value = true;
}

function closeHardDialog(): void {
  showHardDialog.value = false;
  hardTarget.value = null;
}

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="recycle-wrap">
    <div class="recycle-header">
      <div class="recycle-title">回收站</div>
      <div class="recycle-sub">{{ items.length }} 篇已删除日记</div>
    </div>

    <div v-if="loading" class="recycle-empty">加载中…</div>
    <div v-else-if="items.length === 0" class="recycle-empty">回收站是空的</div>

    <div v-else class="recycle-list">
      <div v-for="item in items" :key="item.id" class="recycle-item">
        <div class="recycle-item-main">
          <div class="recycle-item-date">{{ fmtDate(item.date) }}</div>
          <div class="recycle-item-preview">{{ item.content || '（无正文）' }}</div>
          <div class="recycle-item-meta">
            删除于 {{ fmtDeletedAt(item.deletedAt ?? '') }} · {{ item.attachmentCount }} 个附件
          </div>
        </div>
        <div class="recycle-item-actions">
          <BaseButton variant="secondary" @click="restore(item)"><RotateCcw :size="14" /> 恢复</BaseButton>
          <BaseButton variant="danger" @click="openHardDialog(item)"><Trash2 :size="14" /> 彻底删除</BaseButton>
        </div>
      </div>
    </div>

    <BaseDialog v-model:open="showHardDialog" title="彻底删除这篇日记？">
      <p>此操作不可恢复，日记及其附件将被永久删除。</p>
      <template #footer>
        <BaseButton variant="secondary" @click="closeHardDialog">取消</BaseButton>
        <BaseButton variant="danger" @click="confirmHardDelete">彻底删除</BaseButton>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.recycle-wrap {
  background: var(--color-bg);
  overflow-y: auto;
  padding: var(--sp-2xl);
  flex: 1;
  min-height: 0;
}
.recycle-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--sp-xl);
}
.recycle-title {
  font-size: 22px;
  font-weight: 600;
  color: var(--color-text);
}
.recycle-sub {
  font-size: 13px;
  color: var(--color-text-muted);
}
.recycle-list {
  display: flex;
  flex-direction: column;
  gap: var(--sp-md);
}
.recycle-item {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-lg);
  padding: var(--sp-lg) var(--sp-xl);
  display: flex;
  align-items: center;
  gap: var(--sp-lg);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.recycle-item:hover {
  border-color: var(--color-border-strong);
}
.recycle-item-main {
  flex: 1;
  min-width: 0;
}
.recycle-item-date {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text);
  margin-bottom: 4px;
}
.recycle-item-preview {
  font-size: 13px;
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.recycle-item-meta {
  font-size: 12px;
  color: var(--color-text-muted);
  margin-top: 4px;
}
.recycle-item-actions {
  display: flex;
  gap: var(--sp-sm);
  flex-shrink: 0;
}
.recycle-empty {
  text-align: center;
  color: var(--color-text-muted);
  font-size: 14px;
  padding: var(--sp-3xl) 0;
}
</style>