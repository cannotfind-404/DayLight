<script setup lang="ts">
// 设置页：应用标识 + 「数据管理」卡片（导出数据包 / 导入数据包弹窗）+ 版本与数据目录。
// 对应 UI_DESIGN §8.1–§8.4；视觉参照 ui-mockup.html 的 settings-wrap。
import { computed, onMounted, ref } from 'vue';
import { Sun } from 'lucide-vue-next';
import { downloadExport, getSystemInfo, uploadImport } from '@/api/system';
import { useNoticeStore } from '@/stores/notice';
import type { SystemInfo } from '@daylight/contracts';
import BaseButton from '@/components/base/BaseButton.vue';
import BaseDialog from '@/components/base/BaseDialog.vue';

const notice = useNoticeStore();

// 重载后待弹出的提示语：导入成功需整页重载让所有内存缓存失效，用 sessionStorage 跨重载传递
const FLASH_KEY = 'daylight:flash';

const info = ref<SystemInfo | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

const exporting = ref(false);
const importing = ref(false);
const showImport = ref(false);
const pickedFile = ref<File | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

// 底部信息行：正常展示版本与数据目录，加载中/失败给出对应文案
const meta = computed(() => {
  if (info.value) {
    return `版本 v${info.value.version} · 数据目录：${info.value.dataDir}`;
  }
  return loading.value ? '加载中…' : '无法读取系统信息';
});

// 加载系统信息；失败时给出兜底提示并保留重试入口
async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    info.value = await getSystemInfo();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载失败';
    notice.error('设置信息加载失败');
  } finally {
    loading.value = false;
  }
}

// 触发浏览器下载：临时 objectURL 用完即撤销，避免内存泄漏
function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// 导出：进行中由 persistent 弹窗遮罩阻塞全部交互（导航与再次点击都不可达）；
// 成功触发下载并提示，失败仅提示错误，弹窗在 finally 中必须撤销，避免遮罩卡死
async function onExport(): Promise<void> {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const { blob, fileName } = await downloadExport();
    triggerDownload(blob, fileName);
    notice.push('success', '已导出数据包');
  } catch (e) {
    notice.error(e instanceof Error ? e.message : '导出失败');
  } finally {
    exporting.value = false;
  }
}

// 打开导入弹窗：每次打开都重置已选文件，避免沿用上次选择
function openImport(): void {
  pickedFile.value = null;
  showImport.value = true;
}

// 关闭导入弹窗：导入进行中不允许关闭，避免出现无法反馈结果的状态
function closeImport(): void {
  if (importing.value) return;
  showImport.value = false;
  pickedFile.value = null;
}

// 弹窗开关回调：仅在关闭方向生效，打开方向由 openImport 控制
function onDialogUpdate(open: boolean): void {
  if (!open) closeImport();
}

// 选择文件：accept 已限定 .zip，选中后立即展示文件名
function onPickFile(e: Event): void {
  const input = e.target as HTMLInputElement;
  pickedFile.value = input.files?.[0] ?? null;
}

// 点击虚线区域转发到隐藏的文件输入；导入进行中禁止改选文件，
// 否则失败重试时会静默换成另一个包（用户看不到这次切换）
function pickFile(): void {
  if (importing.value) return;
  fileInput.value?.click();
}

// 导入：成功后整页重载（所有模块的内存态一起失效，新增模块无需各自适配），
// 提示语经 sessionStorage 传递，重载后由 onMounted 弹出
async function confirmImport(): Promise<void> {
  if (importing.value) return;
  const file = pickedFile.value;
  if (!file) {
    notice.error('请先选择数据包');
    return;
  }
  importing.value = true;
  try {
    const result = await uploadImport(file);
    showImport.value = false;
    sessionStorage.setItem(
      FLASH_KEY,
      `导入成功，共写入 ${result.attachmentCount} 个附件`,
    );
    window.location.reload();
  } catch (e) {
    notice.error(e instanceof Error ? e.message : '导入失败');
  } finally {
    importing.value = false;
  }
}

onMounted(() => {
  void load();
  // 导入后重载回来：弹出重载前暂存的提示语，读完即清除避免重复展示
  const flash = sessionStorage.getItem(FLASH_KEY);
  if (flash) {
    sessionStorage.removeItem(FLASH_KEY);
    notice.push('success', flash);
  }
});
</script>

<template>
  <div class="settings">
    <div class="settings-logo"><Sun :size="28" /></div>
    <div class="settings-name">Daylight</div>
    <p class="settings-desc">本地优先的个人生活记录应用。数据保存在本机，可随时导出备份。</p>

    <section class="settings-card">
      <h3>数据管理</h3>
      <p class="card-desc">
        导出完整数据包（manifest + database.sqlite + attachments），用于备份或在另一台电脑导入。导入会以数据包为准覆盖当前数据。
      </p>
      <div class="data-actions">
        <BaseButton variant="primary" :disabled="exporting" @click="onExport">
          导出数据包
        </BaseButton>
        <BaseButton :disabled="exporting" @click="openImport">导入数据包</BaseButton>
      </div>
    </section>

    <div class="settings-meta">
      <span>{{ meta }}</span>
      <BaseButton v-if="error" variant="ghost" @click="load">重试</BaseButton>
    </div>

    <BaseDialog :open="exporting" title="正在导出数据包" persistent>
      <div class="export-loading">
        <span class="spinner" />
        <span>正在打包当前全部数据，完成后将自动开始下载。</span>
      </div>
    </BaseDialog>

    <BaseDialog :open="showImport" title="导入数据包" @update:open="onDialogUpdate">
      <p class="import-desc">
        导入会以数据包为准<b>覆盖当前全部数据</b>（日记、附件、标记与笔记）。
      </p>
      <p class="import-desc">
        导入前会自动备份当前数据；若校验失败将整体回滚，不影响现有数据。
      </p>
      <div
        class="file-pick"
        :class="{ 'has-file': pickedFile, disabled: importing }"
        @click="pickFile"
      >
        {{ pickedFile ? pickedFile.name : '选择 .zip 数据包' }}
      </div>
      <input
        ref="fileInput"
        type="file"
        accept=".zip,application/zip"
        class="hidden-input"
        @change="onPickFile"
      />
      <template #footer>
        <BaseButton variant="ghost" :disabled="importing" @click="closeImport">取消</BaseButton>
        <BaseButton variant="primary" :disabled="importing" @click="confirmImport">
          {{ importing ? '导入中…' : '开始导入' }}
        </BaseButton>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.settings {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background: var(--color-bg);
  padding: var(--sp-3xl);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-lg);
  text-align: center;
}
.settings-logo {
  width: 56px;
  height: 56px;
  background: var(--color-accent);
  border-radius: var(--r-lg);
  display: grid;
  place-items: center;
  color: var(--color-on-accent);
}
.settings-name {
  font-size: 20px;
  font-weight: 600;
  color: var(--color-text);
}
.settings-desc {
  font-size: var(--text-secondary);
  color: var(--color-text-secondary);
  max-width: 360px;
  line-height: 1.7;
}
.settings-card {
  width: 100%;
  max-width: 420px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-lg);
  padding: var(--sp-xl);
  display: flex;
  flex-direction: column;
  gap: var(--sp-md);
  text-align: left;
}
.settings-card h3 {
  font-size: 15px;
  font-weight: 600;
  color: var(--color-text);
}
.card-desc {
  font-size: var(--text-caption);
  color: var(--color-text-secondary);
  line-height: 1.7;
}
.data-actions {
  display: flex;
  gap: var(--sp-sm);
}
.settings-meta {
  display: flex;
  align-items: center;
  gap: var(--sp-sm);
  font-size: var(--text-caption);
  color: var(--color-text-muted);
  word-break: break-all;
}
.import-desc {
  margin-bottom: var(--sp-sm);
  font-size: var(--text-secondary);
  color: var(--color-text-secondary);
  line-height: 1.7;
}
.import-desc b {
  color: var(--color-text);
  font-weight: 600;
}
.file-pick {
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--r-md);
  padding: var(--sp-lg);
  text-align: center;
  color: var(--color-text-secondary);
  font-size: var(--text-secondary);
  cursor: pointer;
  user-select: none;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
  word-break: break-all;
}
.file-pick:hover {
  background: var(--color-surface-secondary);
}
.file-pick.disabled {
  cursor: default;
  opacity: 0.6;
}
.file-pick.disabled:hover {
  background: transparent;
}
.file-pick.has-file {
  border-style: solid;
  color: var(--color-text);
}
.hidden-input {
  display: none;
}
.export-loading {
  display: flex;
  align-items: center;
  gap: var(--sp-sm);
}
.spinner {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--color-border);
  border-top-color: var(--color-accent);
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>