<script setup lang="ts">
// 根组件：挂载应用外壳（含路由出口）与全局通知容器。
import AppShell from '@/layouts/AppShell.vue';
import BaseToast from '@/components/base/BaseToast.vue';
</script>

<template>
  <AppShell />
  <BaseToast />
</template>