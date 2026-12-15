<template>
  <section class="region-map" :class="{ 'supporter-panel': !results }" :aria-label="region.name + ' map'">
    <h2 v-if="!results">Candidate map</h2>
    <a v-if="mapUrl" class="map-image" :href="mapUrl" :style="{ maxWidth: (20 * artwork.width / artwork.height) + 'rem' }" target="_blank" rel="noopener" :aria-label="'Open full-size ' + region.name + ' map in a new tab'">
      <VotingMapImage :emblem="art.emblem" :src="mapUrl" :artwork="artwork" :icons="icons" :alt="region.name + ' candidate starting locations'" />
    </a>
    <p v-else class="supporter-muted">Region map coming soon.</p>
    <ul v-if="!results" class="map-preview" aria-label="Candidate ranks">
      <li v-for="(candidate, i) in region.candidates" :key="region.id + '-' + i"
        :class="{ chosen: ranks.has(i+1) }">
        <span class="marker" aria-hidden="true">{{ ranks.get(i+1) ?? '–' }}</span>
        <span v-if="art" class="vote-crest" aria-hidden="true" :style="art.emblem(region.number, i+1)"></span>
        <span><span class="sr-only">{{ ranks.has(i+1) ? 'Rank ' + ranks.get(i+1) : 'Unranked' }}. </span>{{ candidate.name }}
          <small v-if="repeated.has(candidate.name)">{{ candidate.leader }}</small>
        </span>
      </li>
    </ul>
  </section>
</template>
<script setup>
import { computed } from 'vue';
import VotingMapImage from './VotingMapImage.vue';
import { regionEmblems } from './mapEmblems.mjs';
import { regionArt } from './votingArtwork.js';
const props = defineProps({
  region:Object, highlight:Number, ranking:{ type:Array, default:() => [] }, results:Boolean,
  winners:{ type:Array, default:() => [] }, runnersUp:{ type:Array, default:() => [] },
});
const art = computed(() => regionArt(props.region.id));
const artwork = computed(() => art.value?.regions[props.region.number]);
const mapUrl = computed(() => artwork.value ? art.value.url('region-' + props.region.number + '.webp') : '');
const ranks = computed(() => new Map(props.ranking.map((id,i) => [id,i+1])));
const icons = computed(() => artwork.value ? regionEmblems(artwork.value.icons, props).map(icon => icon.id === props.highlight ? { ...icon, picked:true, light:1.3, saturation:1 } : icon) : []);
const repeated = computed(() => {
  const seen = new Set(), duplicates = new Set();
  for (const { name } of props.region.candidates) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  return duplicates;
});
</script>
<style scoped>
.region-map { min-width:0; }
.map-image { display:block; position:relative; isolation:isolate; width:100%; margin:.6rem auto; overflow:hidden; border-radius:.55rem; }
.region-map:not(.supporter-panel) .map-image { margin-top:0; }
.map-preview { display:grid; align-content:center; gap:.55rem .8rem;
  grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr)); list-style:none;
  border:1px solid var(--panel-border-color); border-radius:.65rem; padding:1rem; margin:.75rem 0 0;
  background:radial-gradient(var(--panel-border-color) 1px,transparent 1px) 0 0/14px 14px var(--panel-bg-elevated-color); }
.map-preview li { display:flex; align-items:center; gap:.5rem; line-height:1.25; }
.marker { border:1px dashed var(--color-text-muted); border-radius:50%; display:grid; place-items:center;
  flex:0 0 1.65rem; height:1.65rem; background:var(--panel-bg-color); font-weight:bold; font-variant-numeric:tabular-nums; }
.chosen .marker { background:var(--accent-color); border:1px solid var(--accent-color); color:#171717; }
.map-preview .vote-crest { width:1.5rem; height:1.5rem; }
.map-preview small { display:block; }
.sr-only { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
</style>
