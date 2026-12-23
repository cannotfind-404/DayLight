// 日记状态占位：当前日记与加载状态。G 阶段填充按日期加载、保存正文、附件管理等逻辑。
import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Journal } from '@daylight/contracts';

export const useJournalStore = defineStore('journal', () => {
  const current = ref<Journal | null>(null);
  const loading = ref(false);

  // 设置当前编辑的日记；传 null 表示清空选中。
  function setCurrent(journal: Journal | null) {
    current.value = journal;
  }

  return { current, loading, setCurrent };
});