<script setup lang="ts">
// 设置占位页（H1）：展示应用名、版本、数据目录路径；不实现具体设置功能，留待后续阶段。
import { onMounted, ref } from 'vue';
import { getSystemInfo } from '@/api/system';
import { useNoticeStore } from '@/stores/notice';
import type { SystemInfo } from '@daylight/contracts';

const notice = useNoticeStore();

const info = ref<SystemInfo | null>(null);
const loading = ref(true);
const error = ref<string | null>(null);

// 加载系统信息；失败时给出兜底提示并保留重试入口。
async function load() {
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

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="settings">
    <header class="settings-head">
      <h2>设置</h2>
      <p class="desc">具体设置项将在后续版本提供。此处先展示应用基础信息。</p>
    </header>

    <section class="info-card" v-if="info">
      <div class="info-row">
        <span class="info-label">应用名称</span>
        <span class="info-value">{{ info.appName }}</span>
      </div>
      <div class="info-row">
        <span class="info-label">版本</span>
        <span class="info-value">v{{ info.version }}</span>
      </div>
      <div class="info-row">
        <span class="info-label">数据目录</span>
        <span class="info-value data-dir">{{ info.dataDir }}</span>
      </div>
    </section>

    <section class="info-card placeholder" v-else-if="loading">
      <div class="info-row"><span class="info-label">加载中…</span></div>
    </section>

    <section class="info-card error" v-else>
      <div class="info-row">
        <span class="info-label">无法加载系统信息</span>
      </div>
      <p class="error-msg">{{ error }}</p>
      <button class="retry-btn" @click="load">重试</button>
    </section>
  </div>
</template>

<style scoped>
.settings {
  flex: 1;
  overflow-y: auto;
  padding: var(--sp-3xl);
}
.settings-head {
  margin-bottom: var(--sp-2xl);
}
h2 {
  font-size: 20px;
  font-weight: 600;
  color: var(--color-text);
}
.desc {
  margin-top: var(--sp-xs);
  font-size: var(--text-secondary);
  color: var(--color-text-secondary);
}
.info-card {
  max-width: 560px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--r-md);
  overflow: hidden;
}
.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--sp-lg);
  padding: var(--sp-lg) var(--sp-xl);
  border-bottom: 1px solid var(--color-border);
}
.info-row:last-child {
  border-bottom: none;
}
.info-label {
  font-size: var(--text-secondary);
  color: var(--color-text-muted);
  flex-shrink: 0;
}
.info-value {
  font-size: var(--text-secondary);
  color: var(--color-text);
  text-align: right;
  word-break: break-all;
}
.info-value.data-dir {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
.placeholder .info-row {
  justify-content: flex-start;
  color: var(--color-text-muted);
}
.error {
  padding: var(--sp-xl);
}
.error-msg {
  margin: var(--sp-sm) 0 var(--sp-md);
  font-size: var(--text-caption);
  color: var(--color-text-muted);
  word-break: break-all;
}
.retry-btn {
  background: var(--color-surface-secondary);
  border: 1px solid var(--color-border);
  border-radius: var(--r-md);
  padding: var(--sp-xs) var(--sp-md);
  font-size: var(--text-caption);
  color: var(--color-text);
  cursor: pointer;
}
.retry-btn:hover {
  border-color: var(--color-border-strong);
}
</style>