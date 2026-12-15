<template>
  <div class="outcome-grid">
    <article v-for="result in results" :key="result.seat" class="decision">
      <div class="vote-row">
        <span class="supporter-eyebrow">{{ region.seats > 1 ? 'Seat ' + result.seat : 'Result' }} · {{ count.total }} ballots</span>
        <span v-if="result.margin != null" class="edge">{{ result.margin ? 'Won by ' + marginLabel(result.margin) : 'Tied finish' }}</span>
      </div>
      <template v-if="result.winner">
        <div class="finish">
          <span v-if="art" class="vote-crest" :style="art.emblem(art.number, result.winner)" aria-hidden="true"></span>
          <div><strong>{{ candidate(result.winner).name }}</strong><small>{{ candidate(result.winner).leader }}</small></div>
          <b v-if="result.share != null">{{ result.votes }} <small>{{ result.share.toFixed(1) }}%</small></b>
          <b v-else>Elected</b>
        </div>
        <template v-if="result.share != null">
          <div class="split" aria-hidden="true"><div :style="{ width:result.share + '%' }" /></div>
          <div class="finish runner">
            <span v-if="art" class="vote-crest" :style="art.emblem(art.number, result.runnerUp)" aria-hidden="true"></span>
            <div>{{ candidate(result.runnerUp).name }} <small>{{ candidate(result.runnerUp).leader }}</small></div>
            <b>{{ result.second }} <small>{{ (100 - result.share).toFixed(1) }}%</small></b>
          </div>
          <p v-if="!result.margin" class="supporter-muted">The last two candidates tied. {{ candidate(result.winner).name }} was declared the winner.</p>
          <p v-else-if="result.deficit" class="supporter-muted">{{ candidate(result.winner).name }} started {{ result.deficit }} {{ result.deficit === 1 ? 'vote' : 'votes' }} behind in round one.</p>
        </template>
      </template>
      <p v-else>No winner declared.</p>
    </article>
  </div>
</template>
<script setup>
import { computed } from 'vue';
import { marginLabel, seatResults } from './votingResults.mjs';
import { regionArt } from './votingArtwork.js';
const props = defineProps({ region:Object, count:Object });
const art = computed(() => regionArt(props.region.id ?? props.region.regionId));
const results = computed(() => seatResults(props.count));
const candidate = id => props.region.candidates[id-1];
</script>
<style scoped>
.outcome-grid { display:grid; gap:.75rem; grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr)); margin-top:1rem; }
.decision { background:var(--panel-bg-soft-color); border-radius:.8rem; padding:1rem; font-variant-numeric:tabular-nums; }
.edge { font-size:.9rem; font-weight:700; }
.finish { display:flex; align-items:center; gap:.65rem; margin-block:.8rem; line-height:1.25; }
.finish strong { font-size:1.25rem; }
.finish small { font-weight:400; color:var(--color-text-muted); display:block; }
.finish b { margin-left:auto; flex:none; white-space:nowrap; text-align:right; font-size:1.15rem; }
.finish b small { font-size:.85rem; }
.split { background:var(--color-text-muted); height:.5rem; border-radius:1rem; overflow:hidden; }
.split div { height:100%; background:var(--accent-color); border-right:2px solid var(--panel-bg-soft-color); }
.runner .vote-crest { opacity:.8; }
</style>
