// 应用入口：挂载全局样式、注入几何变量、Pinia、路由并创建 Vue 实例。
import '@/styles/global.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import router from '@/router';
import App from './App.vue';
import { injectGeometryCssVars } from '@/calendar/geometry';

injectGeometryCssVars();

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');