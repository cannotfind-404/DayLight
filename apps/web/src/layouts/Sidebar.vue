<script setup lang="ts">
// 侧边栏导航：日历 / 回收站 / 设置。
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { Calendar, Settings, Sun, Trash2 } from 'lucide-vue-next';
import { CONTRACTS_VERSION } from '@daylight/contracts';
import { http } from '@/api/client';

// 窄屏（≤900px）紧凑模式：仅显示图标，隐藏文字，由 AppShell 传入。
defineProps<{ compact?: boolean }>();

type HealthState = 'checking' | 'ok' | 'unreachable';

const route = useRoute();
const health = ref<HealthState>('checking');

// 启动时探测后端连通性，仅用于侧栏状态指示，不影响页面渲染。
onMounted(async () => {
  try {
    await http.get('/health');
    health.value = 'ok';
  } catch {
    health.value = 'unreachable';
  }
});
</script>

<template>
  <aside class="sidebar" :class="{ compact }">
    <div class="brand">
      <span class="brand-mark"><Sun :size="16" /></span>
      <span>Daylight</span>
    </div>
    <nav class="nav">
      <RouterLink to="/" class="nav-item" :class="{ active: route.path === '/' }">
        <Calendar :size="18" />
        <span>日历</span>
      </RouterLink>
      <RouterLink
        to="/recycle-bin"
        class="nav-item"
        :class="{ active: route.path === '/recycle-bin' }"
      >
        <Trash2 :size="18" />
        <span>回收站</span>
      </RouterLink>
      <RouterLink
        to="/settings"
        class="nav-item"
        :class="{ active: route.path === '/settings' }"
      >
        <Settings :size="18" />
        <span>设置</span>
      </RouterLink>
    </nav>
    <div class="sidebar-footer">
      <div class="version">
        <span class="health-dot" :class="health" :title="`后端状态：${health}`" />
        v{{ CONTRACTS_VERSION }}
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  background: var(--color-surface);
  border-right: 1px solid var(--color-border);
  padding: var(--sp-2xl) var(--sp-lg);
  display: flex;
  flex-direction: column;
  gap: var(--sp-3xl);
}
.brand {
  display: flex;
  align-items: center;
  gap: var(--sp-sm);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0.5px;
  color: var(--color-text);
}
.brand-mark {
  width: 28px;
  height: 28px;
  background: var(--color-accent);
  border-radius: var(--r-sm);
  display: grid;
  place-items: center;
  color: var(--color-on-accent);
}
.nav {
  display: flex;
  flex-direction: column;
  gap: var(--sp-xs);
}
.nav-item {
  display: flex;
  align-items: center;
  gap: var(--sp-md);
  padding: var(--sp-sm) var(--sp-md);
  border-radius: var(--r-md);
  color: var(--color-text-secondary);
  font-size: 14px;
  text-decoration: none;
  user-select: none;
  transition: background 0.15s, color 0.15s;
}
.nav-item:hover {
  background: var(--color-surface-secondary);
  color: var(--color-text);
}
.nav-item.active {
  background: var(--color-surface-secondary);
  color: var(--color-text);
  font-weight: 500;
}
.sidebar-footer {
  margin-top: auto;
}
.version {
  display: flex;
  align-items: center;
  gap: var(--sp-xs);
  font-size: var(--text-caption);
  color: var(--color-text-muted);
  padding: 0 var(--sp-md);
}
.health-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-text-muted);
}
.health-dot.ok {
  background: var(--mark-sage);
}
.health-dot.unreachable {
  background: var(--color-danger);
}

/* 窄屏紧凑模式：隐藏文字，仅保留图标，导航项居中 */
.sidebar.compact {
  padding: var(--sp-lg) var(--sp-xs);
  align-items: center;
  gap: var(--sp-2xl);
}
.sidebar.compact .brand-mark {
  width: 32px;
  height: 32px;
}
.sidebar.compact .brand span:not(.brand-mark),
.sidebar.compact .nav-item span {
  display: none;
}
.sidebar.compact .nav {
  width: 100%;
  align-items: center;
}
.sidebar.compact .nav-item {
  justify-content: center;
  padding: var(--sp-sm);
}
.sidebar.compact .version {
  font-size: 0;
  flex-direction: column;
  gap: var(--sp-xs);
}
</style>