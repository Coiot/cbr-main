<template>
  <section class="market-record supporter-panel">
    <div class="lab-line">
      <h3>Markets{{ slate.season ? ', Season ' + slate.season : '' }}</h3>
      <router-link :to="{path:marketPath,query:{view:'markets',season:slate.season===6?'6':undefined}}">Open markets <ReaderIcon name="right" :size="15"/></router-link>
    </div>
    <p v-if="slate.current">Episode {{ slate.current.target }}, {{ Object.keys(slate.current.picks || {}).length }} of
      {{ slate.current.markets.length }} picked, {{ slate.current.open ? 'Open' : 'Locked' }}</p>
    <p v-if="slate.previous">
      <router-link :to="marketPath + '?view=results'">Results</router-link>
      <span v-if="stats.played">, {{ stats.correct }} of {{ stats.played }} correct</span>
      <span v-else-if="!slate.previous.results">, Awaiting results</span>
      <span v-else-if="!stats.voids">, No free picks</span><span v-if="stats.voids">, {{ stats.voids }} void</span>
    </p>
    <p v-else-if="!slate.current">{{ status }}</p>
    <p v-if="slate.trading?.activity.length">{{ slate.trading.cash.toLocaleString('en') }} credits available, {{ signedCredits(slate.trading.net) }} realized</p>
    <small>{{ store.user ? 'Saved to your account.' : 'Private to this browser.' }} Market deadlines follow the release schedule.</small>
  </section>
</template>
<script setup>
import { computed, ref, onMounted, onActivated, onDeactivated, onBeforeUnmount } from 'vue';
import { marketPath } from '../communitySeason/week.mjs';
import { fetchSlate, marketRecord, signedCredits } from './readerApi.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { useReaderSession } from '../labs/readerSession.mjs';
const store = useReaderSession();
const slate = ref({}), status = ref('Checking releases…');
const stats = computed(() => marketRecord(slate.value));
let controller;
async function refresh() {
  controller?.abort();
  controller = new AbortController();
  try {
    slate.value = (await fetchSlate(store,controller.signal)).slate;
    status.value = 'No open markets.';
  } catch (e) {
    if (e.name !== 'AbortError') status.value = 'Couldn’t read your saved picks.';
  }
}
onMounted(refresh);
onActivated(() => { if (!controller || controller.signal.aborted) refresh(); });
onDeactivated(() => controller?.abort());
onBeforeUnmount(() => controller?.abort());
</script>
<style scoped>
.market-record { margin:1rem 0; }
h3,p { margin:0 0 .4rem; }
a { display:inline-flex; align-items:center; gap:.25rem; font-weight:700; }
</style>
