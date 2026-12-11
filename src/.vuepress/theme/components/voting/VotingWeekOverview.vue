<template>
  <section class="supporter-panel week-overview" :class="{ 'released-week':released }" aria-labelledby="overview-title">
    <header>
      <div>
        <h2 id="overview-title" tabindex="-1">{{ released ? 'Week ' + week + ' · ' + name : name + ' · ' + (results ? 'Current Winners' : cast ? 'Your Cast Ballot' : 'Your Ballot Review') }}</h2>
        <div v-if="receipt" class="cast-receipt" role="status">
          <p><strong>Week {{ week }} ballot cast</strong>
            <template v-if="receipt.submittedAt"> · <time :datetime="receipt.submittedAt">{{ submittedTime }}</time></template>
          </p>
          <router-link :to="receipt.to">View cast ballot ↓</router-link>
        </div>
        <p v-if="!results" class="rank-summary">
          <strong>{{ rankedCount }} ranked · {{ skipped.length }} skipped</strong><span v-if="unrankedCount"> · {{ unrankedCount }} unranked</span>
        </p>
        <p v-if="artwork && !released">{{ results ? 'Each highlighted emblem marks a current slot winner.' : 'Your top choice is highlighted in each region, or your top two where there are two slots.' }}</p>
      </div>
    </header>
    <div v-if="!results && !readonly && skipped.length" class="skipped-regions">
      <h3>Edit skipped regions</h3>
      <ul>
        <li v-for="region in skipped" :key="region.id">
          <button type="button" :aria-label="'Rank ' + region.name" @click="$emit('edit', region.id)">{{ region.name }}</button>
        </li>
      </ul>
    </div>
    <div class="overview-body" :class="{ portrait: artwork && artwork.width < 1.2 * artwork.height }">
      <div v-if="artwork" id="week-map" class="map-viewport"
        role="region" :aria-label="name + ' voting map'">
        <VotingMapImage :src="withBase('/voting/s5/week-' + week + '.webp')" :artwork="artwork" :icons="icons"
          :alt="name + ' candidate locations. Highlighted choices are listed below.'" overview
          :style="{ width: 'min(100%, ' + ((released ? 28 : 42) * artwork.width / artwork.height) + 'rem)' }" />
      </div>
      <div :id="receipt ? 'cast-ballot' : undefined" :tabindex="receipt ? -1 : undefined" class="choices-grid">
        <section v-for="region in regions" :key="region.id" class="choices">
          <h3><a v-if="results && !released" :href="'#' + region.id">{{ region.name }}</a><template v-else>{{ region.name }}</template></h3>
          <ol v-if="picks[region.id].length" class="top-choices">
            <li v-for="id in picks[region.id]" :key="id">{{ candidateLabel(region, id) }}</li>
          </ol>
          <small v-if="results && (!outcomes[region.id] || outcomes[region.id].status)">{{ outcomes[region.id]?.status ?? 'Counting…' }}</small>
          <slot name="region-replay" :region="region" />
          <template v-if="!results">
            <span v-if="rankings[region.id]?.length === 0" class="supporter-muted">Left blank</span>
            <span v-else-if="cast && !rankings[region.id]" class="supporter-muted">No ballot on record</span>
            <details v-if="(rankings[region.id]?.length ?? 0) > region.seats">
              <summary>Remaining Ranks</summary>
              <ol :start="region.seats + 1"><li v-for="id in rankings[region.id].slice(region.seats)" :key="id">{{ candidateLabel(region, id) }}</li></ol>
            </details>
            <button v-if="!readonly && rankings[region.id]?.length !== 0" class="edit-link" type="button" :aria-label="'View ballot for ' + region.name" @click="$emit('edit', region.id)">Edit ranking →</button>
          </template>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { withBase } from 'vuepress/client';
import VotingMapImage from './VotingMapImage.vue';
import { weekEmblems } from './mapEmblems.mjs';
import regionMaps from './s5MapIcons.json';
import weekMaps from './s5WeekMaps.json';
const props = defineProps({
  week:Number, name:String, regions:Array, results:Boolean, released:Boolean, readonly:Boolean, cast:Boolean, trial:Boolean, receipt:Object,
  rankings:{ type:Object, default:() => ({}) }, outcomes:{ type:Object, default:() => ({}) },
});
defineEmits(['edit']);
const artwork = computed(() => props.trial && weekMaps[props.week]);
const skipped = computed(() => props.regions.filter(region => props.rankings[region.id]?.length === 0));
const rankedCount = computed(() => props.regions.filter(region => props.rankings[region.id]?.length > 0).length);
const unrankedCount = computed(() => props.regions.length - rankedCount.value - skipped.value.length);
const submittedTime = computed(() => new Date(props.receipt.submittedAt).toLocaleString(undefined, {
  year:'numeric', month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
}));
const picks = computed(() => Object.fromEntries(props.regions.map(region => [
  region.id, props.results ? props.outcomes[region.id]?.winners ?? [] : (props.rankings[region.id] ?? []).slice(0, region.seats),
])));
const icons = computed(() => weekEmblems(props.regions, regionMaps, artwork.value.offsets, picks.value, props.results ? undefined : props.rankings));
function candidateLabel(region, id) {
  const { name, leader } = region.candidates[id-1];
  return region.candidates.some((c, index) => index !== id-1 && c.name === name) ? name + ' (' + leader + ')' : name;
}
</script>
<style scoped>
.week-overview { min-width:0; }
.week-overview header { display:flex; align-items:center; justify-content:space-between; gap:.75rem; flex-wrap:wrap; margin-bottom:.8rem; }
.week-overview h2, .week-overview h3 { margin:0; }
.week-overview p { margin:.15rem 0 0; color:var(--color-text-muted); }
.week-overview .rank-summary { color:var(--panel-text-color); }
.cast-receipt { border-inline-start:2px solid var(--accent-color); padding:.3rem .8rem; margin-block:.6rem; }
.cast-receipt strong { color:var(--panel-text-color); }
.cast-receipt a { display:inline-block; margin-block-start:.25rem; }
.skipped-regions { margin-block:0 1rem; }
.skipped-regions h3 { font-size:.95rem; }
.skipped-regions ul { display:flex; gap:.45rem; flex-wrap:wrap; list-style:none; margin:.35rem 0 0; padding:0; }
.skipped-regions button { border-color:var(--panel-border-color); border-radius:6px; padding:.35rem .75rem; }
#cast-ballot { scroll-margin-top:calc(var(--navbar-height, 0px) + 1rem); }
.map-viewport { min-width:0; background:var(--panel-bg-soft-color); border-radius:.55rem; }
.map-viewport > * { margin-inline:auto; }
.choices-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); gap:1.1rem; margin-top:1rem; }
@media(min-width:900px) {
  .portrait { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,1fr); gap:1.5rem; align-items:start; }
  .portrait .choices-grid { margin:0; grid-template-columns:repeat(2,minmax(0,1fr)); }
}
.choices { border-top:1px solid var(--panel-border-color); padding-top:.55rem; }
.choices h3 { font-size:1rem; }
.choices ol { padding-left:1.55rem; margin:.25rem 0; }
.top-choices li::marker { font-weight:700; color:var(--field-label-color); }
.choices summary { cursor:pointer; padding:.25rem 0; }
.choices .edit-link { background:none; border:0; padding:.4rem 0; font-size:.9em; }
.released-week .choices-grid { margin-top:1rem; grid-template-columns:repeat(auto-fit,minmax(min(100%,26rem),1fr)); }
.released-week .choices { min-width:0; }
@media (900px <= width < 1050px) {
  .released-week .portrait { display:block; }
}
@media (min-width:1050px) {
  .released-week .portrait { grid-template-columns:minmax(0,1fr) minmax(0,2.2fr); }
  .released-week .portrait .choices-grid {
    margin:0;
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
}
</style>
