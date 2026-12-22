<template>
  <section class="breakdown" aria-label="Weekly comparison">
    <div class="verdict">
      <div>
        <strong v-if="winner">{{ winner === 'Tie' ? 'Equally close to both lists' : 'Closer to the ' + winner.toLowerCase() }}</strong>
        <span>{{ personal.submitted ? 'Submitted ballot' : temporary ? 'Temporary draft' : 'Private draft' }}, {{ result.full ? 'Full roster' : 'Top five' }}</span>
      </div>
      <router-link :to="rankingProfile">My ranking history <ReaderIcon name="right" :size="16"/></router-link>
    </div>
    <div class="scores">
      <div v-for="source in lists" :key="source.key" :class="source.key">
        <div class="score">
          <div>
            <h2>{{ source.name }}</h2>
            <span v-if="source.stats"><b>{{ gapLabel(source.stats.average) }}</b> places off</span>
          </div>
          <div v-if="source.stats" class="matches">
            <span><strong>{{ source.stats.exact }}/{{ result.count }}</strong> exact</span>
            <span><strong>{{ source.stats.shared }}/5</strong> in both top fives</span>
          </div>
        </div>
        <template v-if="source.stats">
          <button v-if="source.gap" @click="$emit('reveal',source.civ)">
            Largest gap, {{ source.civ }} ({{ source.gap }}) <ReaderIcon name="down" :size="15"/>
          </button>
          <p v-else>Every position matches.</p>
        </template>
        <p v-else>{{ personal.alone ? 'Yours was the only ballot. The community gap needs another voter.' : 'No community ballots for this episode.' }}</p>
      </div>
    </div>
    <p class="legend">Average gap across {{ result.count }} picks. ↑ You placed them higher. ↓ You placed them lower.</p>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { closer, gapLabel, rankingProfile } from './rankingRecord.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ personal:Object, temporary:Boolean });
defineEmits(['reveal']);
const result = computed(() => props.personal.result);
const winner = computed(() => closer(result.value));
function list(key,name) {
  const stats = result.value[key];
  let gap = 0, civ;
  if (stats) for (const row of result.value.rows) {
    const distance = Math.abs(row[key+'Gap']);
    if (distance > gap) { gap = distance; civ = row.name; }
  }
  return { key,name,stats,civ,gap };
}
const lists = computed(() => [list('community','Community'),list('official','Power rankers')]);
</script>

<style scoped>
.scores { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; }
.scores > div {
  padding:1rem 1.15rem 0; border:var(--lab-rule); background:var(--panel-bg-color); border-radius:.8rem;
  box-shadow:inset 0 3px var(--list-color);
}
.community { --list-color:var(--field-label-color); }
.official { --list-color:var(--rank-mint); }
.score,.verdict { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.55rem; }
.score { margin-bottom:.65rem; }
.breakdown h2,.score b { color:var(--list-color); font-weight:700; }
.breakdown h2 { font-size:1.06rem; margin:0 0 .3rem; }
.score b { font-size:2rem; letter-spacing:-.03em; line-height:1; }
.breakdown :is(span,p) { color:var(--color-text-muted); font-size:.93rem; }
.matches { display:grid; gap:.15rem; }
.matches strong { color:var(--panel-text-color); }
.breakdown button,.breakdown p { margin:0; min-height:44px; border-radius:0; border:none; border-top:var(--lab-rule); background:transparent; width:100%; text-align:left; justify-content:space-between; font-size:.91rem; padding:.45rem 0; }
.breakdown button:hover { color:var(--list-color); }
.breakdown .legend { min-height:0; margin:.7rem 0 .9rem; padding:0; border:0; }
.verdict { margin:0 0 .6rem; }
.verdict a { display:inline-flex; align-items:center; gap:.25rem; min-height:44px; font-weight:700; }
.verdict > div { display:flex; flex-wrap:wrap; align-items:baseline; gap:.12rem .75rem; }
.verdict strong { color:var(--panel-text-color); font-size:1.08rem; }
@container lab (max-width:48rem) {
  .scores { gap:.6rem; }
  .scores > div { display:flex; flex-direction:column; padding:.9rem .75rem 0; }
  .score { display:grid; gap:.5rem; }
  .breakdown h2 { font-size:.97rem; }
  .score b { font-size:1.72rem; }
  .breakdown :is(span,button,p) { font-size:.84rem; }
  .breakdown button { margin-top:auto; }
  .breakdown button svg { display:none; }
  .verdict { gap:.1rem .8rem; }
}
@container lab (max-width:23rem) {
  .scores > div { padding-inline:.5rem; }
  .score b { display:block; }
  .breakdown :is(span,button,p) { font-size:.8rem; }
  .breakdown h2 { font-size:.87rem; }
}
</style>
