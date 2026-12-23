// 全局轻量通知：保存失败等瞬时提示，自动消失。挂载在根组件，跨页面可见。
import { defineStore } from 'pinia';
import { ref } from 'vue';

export type NoticeKind = 'info' | 'error' | 'success';

export interface Notice {
  id: number;
  kind: NoticeKind;
  message: string;
}

export const useNoticeStore = defineStore('notice', () => {
  const notices = ref<Notice[]>([]);
  let seq = 0;

  // 推入一条通知，ttl 毫秒后自动消失。
  function push(kind: NoticeKind, message: string, ttl = 3000): void {
    const id = ++seq;
    notices.value.push({ id, kind, message });
    window.setTimeout(() => dismiss(id), ttl);
  }

  function dismiss(id: number): void {
    const idx = notices.value.findIndex((n) => n.id === id);
    if (idx >= 0) notices.value.splice(idx, 1);
  }

  function error(message: string): void {
    push('error', message);
  }

  function info(message: string): void {
    push('info', message);
  }

  return { notices, push, dismiss, error, info };
});