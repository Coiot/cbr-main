<template>
  <section class="draft-markets" aria-labelledby="draft-markets-heading">
    <p class="supporter-eyebrow">Season {{ setup.season }}, Private draft</p>
    <h2 id="draft-markets-heading">Episode {{ setup.episode }} market questions</h2>
    <p class="preview-context">{{ revealed ? 'Picks are locked. Reset the preview to hide results and pick again.' : 'Pick Yes or No for the next episode. Your picks stay in this tab and cost no credits.' }}</p>
    <ul class="draft-cards" role="list">
      <li v-for="market in setup.markets" :key="market.number" class="supporter-panel draft-card">
        <h3 :id="`draft-question-${market.number}`">{{ market.question }}</h3>
        <p v-if="market.weekly">Turn {{ market.weekly.openingTurn }}, {{ marketEvidence(market.weekly.reading) }}</p>
        <ExchangeChoices :question-id="'draft-question-' + market.number" :pick="picks[market.number]"
          :disabled="revealed" @pick="$emit('pick',market.number,$event)" />
        <DraftMarketRules :rules="market.rules" />
        <p class="opening-scenes">
          <a v-for="(cite, i) in market.scenes" :key="i" :href="cite.url">Episode {{ setup.episode }}, scene {{ cite.scene }}</a>
        </p>
      </li>
    </ul>
    <div class="lab-actions preview-actions">
      <button v-if="resultEpisode" type="button" class="primary" @click="$emit('reveal')">
        {{ revealed ? 'View' : 'Reveal' }} Episode {{ resultEpisode }} draft results
      </button>
      <button type="button" @click="$emit('reset')">Reset preview</button>
    </div>
    <p v-if="!resultEpisode" class="preview-context">Open Drafts and choose the next episode’s resolution file to reveal results.</p>
  </section>
</template>

<script setup>
import { marketEvidence } from './marketEvidence.mjs';
import ExchangeChoices from './ExchangeChoices.vue';
import DraftMarketRules from './DraftMarketRules.vue';

defineProps({
  setup: { type: Object, required: true },
  resultEpisode: { type: String, default: '' },
  picks: { type: Object, required: true },
  revealed: Boolean,
});
defineEmits(['pick', 'reveal', 'reset']);
</script>

<style scoped>
.draft-markets > .supporter-eyebrow { margin: 0 0 .25rem; }
.preview-context { margin: .4rem 0 1rem; color: var(--color-text-muted); }
.draft-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 23rem), 1fr)); gap: .85rem; list-style: none; padding: 0; margin: 0 0 1rem; }
.draft-card { min-width:0; display:flex; flex-direction:column; border-color:var(--brass); border-radius:var(--edge-radius); }
.draft-card h3 { margin: 0 0 .75rem; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; }
.opening-scenes { display: flex; flex-wrap: wrap; gap: .35rem .75rem; margin: .45rem 0 0; }
.preview-actions { margin-bottom: .65rem; }
@container lab (max-width:36rem) {
  .preview-actions button { width:100%; }
}
</style>
