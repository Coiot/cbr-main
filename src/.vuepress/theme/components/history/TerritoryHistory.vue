<template>
  <HistoryChart v-if="rows.length" :rows="rows" :civilization="profile.name" :key="rows.length" />
  <section v-else class="territory-status" role="status">
    <h2>Territory</h2>
    <p v-if="loading">Loading official map history…</p>
    <template v-else>
      <p>Official map history is unavailable.</p>
      <button type="button" @click="refresh">Retry</button>
    </template>
  </section>
</template>

<script setup>
import { onMounted, shallowRef, ref } from 'vue';
import { currentTerritory } from './currentTerritory.mjs';
import HistoryChart from './HistoryChart.vue';

const props = defineProps({ profile: { type: Object, required: true } });
const rows = shallowRef(props.profile.territory);
const loading = ref(true);
async function refresh() {
  loading.value = true;
  try {
    const next = await currentTerritory(props.profile.territoryRelease, props.profile.owner);
    rows.value = next ?? props.profile.territory;
  } catch {
    // The last verified series is already in the HTML, including offline.
  } finally {
    loading.value = false;
  }
}
onMounted(refresh);
</script>

<style scoped>
.territory-status { border:1px solid var(--panel-border-color); background:var(--panel-bg-color); padding:1.2rem; border-radius:14px; }
h2 { margin:0; font-size:clamp(1.4rem,3vw,2rem); }
button { padding:.55rem 1rem; font:inherit; border:none; border-radius:.55rem; cursor:pointer; background:var(--accent-color); color:#171717; }
</style>
