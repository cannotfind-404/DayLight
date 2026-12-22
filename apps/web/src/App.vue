<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { CONTRACTS_VERSION } from '@daylight/contracts';

const health = ref('checking...');

onMounted(async () => {
  try {
    const res = await fetch('/api/v1/health');
    const json = await res.json();
    health.value = json.success ? 'ok' : 'failed';
  } catch {
    health.value = 'unreachable';
  }
});
</script>

<template>
  <main class="boot">
    <h1>Daylight</h1>
    <p>contracts: v{{ CONTRACTS_VERSION }}</p>
    <p>server health: {{ health }}</p>
  </main>
</template>

<style scoped>
.boot {
  font-family: system-ui, sans-serif;
  padding: 40px;
}
</style>