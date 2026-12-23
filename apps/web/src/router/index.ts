// 前端路由：日历为默认路由，/settings 为占位路由。后续阶段在此扩展更多入口。
import { createRouter, createWebHistory } from 'vue-router';
import CalendarView from '@/views/CalendarView.vue';
import RecycleBinView from '@/views/RecycleBinView.vue';
import SettingsView from '@/views/SettingsView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'calendar', component: CalendarView },
    { path: '/recycle-bin', name: 'recycle-bin', component: RecycleBinView },
    { path: '/settings', name: 'settings', component: SettingsView },
  ],
});

export default router;