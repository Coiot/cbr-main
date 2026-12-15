<template>
  <section class="episode-snapshot" aria-labelledby="snapshot-title">
    <div class="episode-snapshot-header">
      <h2 id="snapshot-title">
        Episode {{ episode }} map
        <span v-if="turn !== null">End of turn {{ turn }}</span>
      </h2>
      <div class="episode-snapshot-controls">
        <button v-if="!showMap" type="button" @click="showMap = true">Load map</button>
        <template v-if="turn !== null">
          <button type="button" aria-label="Zoom out" @click="$refs.map.zoomOut()">−</button>
          <button type="button" aria-label="Zoom in" @click="$refs.map.zoomIn()">+</button>
          <button type="button" @click="$refs.map.fitToView()">Fit</button>
        </template>
        <router-link v-if="!unavailable" :to="episodeMapRoute(episode)">Open full map →</router-link>
      </div>
    </div>
    <PublishedMapEmbed v-if="showMap" ref="map" :episode="episode"
      @ready="turn = $event; unavailable = false" @unavailable="unavailable = true" />
  </section>
</template>

<script setup>
import { defineAsyncComponent, onMounted, ref } from 'vue';
import { episodeMapRoute } from '../../../../shared/episodeMap.mjs';

defineProps({ episode: { type: String, required: true } });
const PublishedMapEmbed = defineAsyncComponent(() => import('../community/official/PublishedMapEmbed.vue'));
const showMap = ref(false);
const turn = ref(null);
const unavailable = ref(false);
onMounted(() => {
  // Keep the heavy map off small screens and metered connections until requested.
  showMap.value = !window.matchMedia('(max-width: 799px), (pointer: coarse)').matches && !navigator.connection?.saveData;
});
</script>

<style scoped>
.episode-snapshot {
  margin-block: 2rem;
  border: 1px solid var(--panel-border-color);
  border-radius: 1rem;
  padding: 1rem;
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
}
.episode-snapshot-header, .episode-snapshot-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .6rem 1rem;
}
.episode-snapshot-controls { justify-content: flex-start; gap: .5rem; }
.episode-snapshot h2 { margin: 0; font-size: 1.35rem; }
.episode-snapshot h2 span { display: block; color: var(--panel-muted-color); font-weight: 500; font-size: .9rem; }
.episode-snapshot-controls button, .episode-snapshot-controls a {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
  min-inline-size: 2.75rem;
  min-block-size: 2.75rem;
  border-radius: .6rem;
  padding: .35rem .8rem;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.episode-snapshot-controls button {
  background: var(--panel-bg-soft-color);
  color: inherit;
  border: 1px solid var(--panel-border-color);
}
.episode-snapshot-controls a {
  background: var(--accent-color);
  color: #171717;
  text-decoration: none;
}
.episode-snapshot-controls :is(a,button):focus-visible { outline: 3px solid var(--field-label-color); outline-offset: 2px; }
.episode-snapshot-controls :is(a,button):hover { text-decoration: underline; }
.episode-snapshot :deep(.tile-map) { margin-block: 1rem 0; }
.episode-snapshot :deep(.tile-map-viewport) { min-block-size: 22rem; overscroll-behavior: auto; }
</style>
