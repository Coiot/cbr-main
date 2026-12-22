<template>
  <section class="draft-results" aria-labelledby="draft-results-heading">
    <p class="supporter-eyebrow">Season {{ setup.season }}, Private draft</p>
    <h2 id="draft-results-heading">Episode {{ resolution.episode }} results</h2>
    <p class="results-context">Picks from Episode {{ setup.episode }}. This preview stays in this tab.</p>
    <ul class="results-list" role="list">
      <li v-for="(market, index) in setup.markets" :key="market.number" class="supporter-panel result-card">
        <strong class="outcome" :class="resolution.results[index].outcome">
          {{ resolution.results[index].outcome }}
        </strong>
        <h3>{{ market.question }}</h3>
        <p v-if="picks[market.number]" class="reader-pick">Your pick, {{ picks[market.number] }}</p>
        <p>{{ marketEvidence(resolution.results[index].reason) }}</p>
        <p v-if="resolution.results[index].citations.length" class="citations">
          <template v-for="(cite, i) in resolution.results[index].citations" :key="i">
            <a v-if="cite.url" :href="cite.url">{{ cite.label }}</a>
            <span v-else>{{ cite.label }}</span>
          </template>
        </p>
        <DraftMarketRules :rules="market.rules" />
      </li>
    </ul>
  </section>
</template>

<script setup>
import { marketEvidence } from './marketEvidence.mjs';
import DraftMarketRules from './DraftMarketRules.vue';

defineProps({
  setup: { type: Object, required: true },
  resolution: { type: Object, required: true },
  picks: { type: Object, required: true },
});
</script>

<style scoped>
.draft-results > .supporter-eyebrow { margin: 0 0 .25rem; }
.draft-results h2 { margin: 0; }
.results-context { margin: .35rem 0 1rem; color: var(--color-text-muted); }
.results-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 23rem), 1fr)); gap: .85rem; list-style: none; margin: 0; padding: 0; }
.result-card { min-width:0; border-color:var(--brass); border-radius:var(--edge-radius); }
.outcome {
  display:inline-block; min-width:3.6rem; text-align:center; background:#ffce73; color:#142021;
  padding:.28rem .75rem; border-radius:.38rem; font-size:1.08rem; line-height:1.45;
}
.outcome.No { background:#a3c3f4; }
.outcome.Void { background:#d6ddda; }
.result-card h3 { margin: .6rem 0 .35rem; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; }
.result-card p { margin: .4rem 0; line-height: 1.45; color: var(--color-text-muted); }
.result-card .reader-pick { font-weight: 650; }
.citations { display: flex; flex-wrap: wrap; gap: .35rem .75rem; }
</style>
