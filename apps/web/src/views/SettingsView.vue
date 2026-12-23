<script setup lang="ts">
// 设置视图占位：此处预览 E5 基础组件，真实设置项将在后续阶段实现并替换。
import { ref } from 'vue';
import { Palette, Plus, Settings, Trash2 } from 'lucide-vue-next';
import BaseButton from '@/components/base/BaseButton.vue';
import BaseIconButton from '@/components/base/BaseIconButton.vue';
import BaseInput from '@/components/base/BaseInput.vue';
import BaseDialog from '@/components/base/BaseDialog.vue';
import BasePopover from '@/components/base/BasePopover.vue';

const dialogOpen = ref(false);
const inputValue = ref('');

// 演示用的标记色列表，供 Popover 面板展示。
const markerColors = [
  { name: 'terracotta', css: 'var(--mark-terracotta)' },
  { name: 'sage', css: 'var(--mark-sage)' },
  { name: 'blue', css: 'var(--mark-blue)' },
  { name: 'rose', css: 'var(--mark-rose)' },
  { name: 'lavender', css: 'var(--mark-lavender)' },
];
</script>

<template>
  <div class="settings">
    <header class="settings-head">
      <h2>设置</h2>
      <p class="desc">真实设置项将在后续阶段实现。下方为 E5 基础组件预览。</p>
    </header>

    <section class="preview">
      <div class="group">
        <h3>Button</h3>
        <div class="row">
          <BaseButton variant="primary">主要按钮</BaseButton>
          <BaseButton variant="secondary">次要按钮</BaseButton>
          <BaseButton variant="ghost">文字按钮</BaseButton>
          <BaseButton variant="danger">危险按钮</BaseButton>
          <BaseButton disabled>禁用</BaseButton>
        </div>
      </div>

      <div class="group">
        <h3>IconButton</h3>
        <div class="row">
          <BaseIconButton label="新增"><Plus :size="16" /></BaseIconButton>
          <BaseIconButton label="设置"><Settings :size="16" /></BaseIconButton>
          <BaseIconButton label="删除"><Trash2 :size="16" /></BaseIconButton>
          <BaseIconButton label="禁用" disabled><Plus :size="16" /></BaseIconButton>
        </div>
      </div>

      <div class="group">
        <h3>Input</h3>
        <div class="row">
          <BaseInput v-model="inputValue" placeholder="输入内容…" class="input-demo" />
          <span class="input-mirror">当前值：{{ inputValue || '（空）' }}</span>
        </div>
      </div>

      <div class="group">
        <h3>Dialog</h3>
        <div class="row">
          <BaseButton variant="primary" @click="dialogOpen = true">打开对话框</BaseButton>
        </div>
      </div>

      <div class="group">
        <h3>Popover</h3>
        <div class="row">
          <BasePopover>
            <template #trigger>
              <BaseButton variant="secondary">
                <Palette :size="14" /> 颜色选择
              </BaseButton>
            </template>
            <div class="color-row">
              <span
                v-for="c in markerColors"
                :key="c.name"
                class="color-dot"
                :style="{ background: c.css }"
                :title="c.name"
              />
            </div>
          </BasePopover>
        </div>
      </div>
    </section>

    <BaseDialog v-model:open="dialogOpen" title="确认操作">
      这是一个对话框示例。点击遮罩或按 Esc 可关闭，底部按钮通过 footer 插槽注入。
      <template #footer>
        <BaseButton variant="ghost" @click="dialogOpen = false">取消</BaseButton>
        <BaseButton variant="primary" @click="dialogOpen = false">确认</BaseButton>
      </template>
    </BaseDialog>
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
.preview {
  display: flex;
  flex-direction: column;
  gap: var(--sp-xl);
}
.group h3 {
  font-size: var(--text-secondary);
  color: var(--color-text-muted);
  margin-bottom: var(--sp-md);
}
.row {
  display: flex;
  align-items: center;
  gap: var(--sp-sm);
  flex-wrap: wrap;
}
.input-demo {
  max-width: 240px;
}
.input-mirror {
  font-size: var(--text-caption);
  color: var(--color-text-muted);
}
.color-row {
  display: flex;
  gap: var(--sp-sm);
}
.color-dot {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  cursor: pointer;
  border: 1px solid var(--color-border);
}
</style>