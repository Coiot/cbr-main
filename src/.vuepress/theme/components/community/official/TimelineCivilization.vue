<template>
  <router-link v-if="path" :to="destination" :aria-label="label" :title="label" @click.capture="openHistory">View civilization history →<SpoilerBadge placement="text" label="Full season history may contain spoilers" /></router-link>
  <template v-else>{{ displayName }}</template>
</template>

<script setup>
import { computed, inject } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { saveMapVisit, plainClick } from './mapReturn.mjs';
import { civilizationHistoryPath, civilizationName } from './civilizationDisplay.mjs';

const props = defineProps({ ownerId: Number, name: String, published: Boolean, metric: String });
const route = useRoute();
const router = useRouter();
const map = inject('historyMap', null);
const timeline = inject('mapTimeline',null);
const displayName = computed(() => civilizationName(props.name));
const path = computed(() => props.published && civilizationHistoryPath(props.ownerId));
const label = computed(() => displayName.value + ' · View full Season 5 history');

const destination = computed(() => map?.source() ? { path: path.value, query: { fromMap: map.source() } } : path.value);

function openHistory(event) {
  if (!map || !plainClick(event)) return;
  const target = saveMapVisit(router, route, path.value, map.capture(), {
    metric: props.metric,
    detail:timeline?.detail?.type==='tile'?'tile':props.ownerId,
    tableTop: event.currentTarget.closest('.explore-panel')?.querySelector(props.metric ? '.timeline-statistics-scroll' : '.timeline-replay-scroll')?.scrollTop,
  });
  if (!target) return;
  event.preventDefault();
  router.push(target);
}
</script>

<style scoped>
a {position:relative;display:inline-block; margin:.65rem 0; color:var(--link-color); font-weight:700; text-underline-offset:.2em; }
a:hover, a:focus-visible { color:var(--link-color); text-decoration-style:solid; }
a:focus-visible { outline:2px solid currentColor; outline-offset:2px; }
</style>
