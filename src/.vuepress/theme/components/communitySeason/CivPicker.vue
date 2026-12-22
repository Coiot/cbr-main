<template>
  <div class="pick-layout">
    <section class="board supporter-panel" aria-label="Draft board">
      <div class="bar">
        <h3>Draft board <small aria-live="polite">{{ candidates.length }} of {{ board.length }}</small></h3>
        <router-link :to="prLink(previous)" target="_blank" rel="noopener">
          Ep. {{ previous }} rankings <ReaderIcon name="outside" :size="15" />
        </router-link>
      </div>
      <div class="filters">
        <label class="search">
          <ReaderIcon name="search" :size="17" />
          <input type="search" v-model="query" aria-label="Search by civilization or leader" placeholder="Civ or leader" />
        </label>
        <label class="picker">
          <select v-model="filter" aria-label="Filter draft board">
            <option value="">All costs</option>
            <option value="fits" :disabled="ready">Can draft</option>
            <option v-for="cost in [2,4,6]" :key="cost" :value="cost">{{ cost }} credits</option>
          </select>
          <ReaderIcon name="right" :size="16" />
        </label>
      </div>
      <div class="scroll" ref="scroll" role="region" tabindex="0" :aria-label="index ? 'Civilizations and Episode ' + previous + ' points before captain bonuses' : 'Civilizations'">
        <div class="grid labels" :class="{ scored: index }">
          <button v-for="col in columns" :key="col.key" type="button" @click="orderBy(col.key)"
            :aria-label="'Sort by ' + col.label + (sort === col.key ? direction === 1 ? ', ascending' : ', descending' : '')"
            :class="{ active:sort === col.key }">
            {{ col.title }}<span v-if="sort === col.key" aria-hidden="true">{{ direction === 1 ? '↑' : '↓' }}</span>
          </button>
        </div>
        <div v-for="c in candidates" :key="c.name" class="grid candidate" :class="{ scored:index, chosen:selected.includes(c.name) }">
          <router-link class="rank" :to="c.report" target="_blank" rel="noopener"
            :title="c.name + ', Episode ' + previous + ' Power Rankings'">#{{ c.rank }}<ReaderIcon name="outside" :size="12" /></router-link>
          <button type="button" :disabled="busy || !available.has(c.name)" :aria-pressed="selected.includes(c.name)"
            :aria-label="(selected.includes(c.name) ? 'Remove ' : 'Draft ') + c.name + ', ' + c.cost + ' credits'"
            @click="$emit('pick',c.name)">
            <span class="info">
              <span class="emblem" :style="rosterEmblem(c.region,c.slot)" aria-hidden="true"></span>
              <span><strong>{{ c.name }}</strong><small>{{ c.eliminated ? 'Eliminated' : c.leader }}</small></span>
            </span>
            <span class="move" :class="{ rise:c.move > 0, fall:c.move < 0 }">
              {{ c.move ? (c.move > 0 ? '↑' : '↓') + Math.abs(c.move) : '–' }}
            </span>
            <span v-if="index">{{ c.score ?? '–' }}</span>
            <span class="cost"><ExchangeCoin />{{ c.cost }}</span>
            <ReaderIcon :name="selected.includes(c.name) ? 'check' : 'plus'" :size="17" class="action" />
          </button>
        </div>
        <div v-if="!candidates.length" class="no-results">
          <span>No matches.</span>
          <button type="button" @click="filter = ''; query = ''">Clear filters</button>
        </div>
      </div>
      <div class="bar foot">
        <span>{{ selected.length }} / 3 drafted, {{ 12 - rosterCost(selected) }} credits left</span>
        <a href="#fantasy-roster" @click.prevent="showRoster">Your roster ↓</a>
        <span class="legend">Select a rank to read the scouting report.<template v-if="index"> Points exclude captain bonuses.</template></span>
      </div>
    </section>
    <section class="ticket supporter-panel" ref="roster" id="fantasy-roster" tabindex="-1">
      <div class="bar">
        <h3>Your roster</h3>
        <span aria-live="polite">{{ selected.length }} of 3 drafted</span>
      </div>
      <slot />
      <div class="buttons">
        <button v-if="changed" type="button" :disabled="busy" @click="$emit('undo')">Undo changes</button>
        <button type="button" :disabled="busy || !ready || !changed" class="primary" @click="$emit('save')">
          <ReaderIcon v-if="!changed && ready" name="check" />{{ caption }}
        </button>
      </div>
      <slot name="captain" />
    </section>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import ExchangeCoin from '../market/ExchangeCoin.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import { episodes, prLink } from './seasonData.mjs';
import { rosterCost } from './seasonGame.mjs';
import { scoutBoard } from './draftRoster.mjs';

const props = defineProps({
  index:Number, available:Set, selected:Array, prior:Array, form:Object,
  changed:Boolean, ready:Boolean, busy:Boolean, caption:String,
});
defineEmits(['pick','undo','save']);
const roster = ref(null), scroll = ref(null);
const previous = computed(() => episodes[props.index].number - 1);
const sort = ref('rank'), direction = ref(1), query = ref(''), filter = ref('');
const columns = computed(() => [
  { key:'rank', label:'Power Ranking', title:'PR' },
  { key:'name', label:'civilization', title:'Civilization' },
  { key:'move', label:'rank change', title:'Move' },
  ...(props.index ? [{ key:'score', label:'last episode points', title:'Pts' }] : []),
  { key:'cost', label:'cost', title:'Cost' },
]);
function showRoster() {
  roster.value.focus({ preventScroll:true });
  roster.value.scrollIntoView({ block:'start' });
}
function orderBy(key) {
  direction.value = sort.value === key ? -direction.value : ['score','move'].includes(key) ? -1 : 1;
  sort.value = key;
}
watch(() => props.ready, ready => {
  if (ready && filter.value === 'fits') {
    filter.value = '';
    query.value = '';
  }
});
watch([query, filter, sort, direction], () => { scroll.value.scrollTop = 0; });
const board = computed(() => scoutBoard(props.index,props.prior,props.form));
const candidates = computed(() => {
  const q = query.value.trim().toLowerCase();
  return board.value.filter(c => {
    if (filter.value === 'fits') {
      if (props.selected.includes(c.name) || !props.available.has(c.name) || c.eliminated) return false;
    } else if (filter.value && c.cost !== filter.value) return false;
    return (c.name + ' ' + c.leader).toLowerCase().includes(q);
  }).sort((a,b) => {
    const diff = sort.value === 'name' ? a.name.localeCompare(b.name) : a[sort.value] - b[sort.value];
    return diff * direction.value || a.rank - b.rank;
  });
});
</script>

<style scoped>
.pick-layout { display:grid; grid-template-columns:minmax(0,1.65fr) minmax(19rem,1fr); align-items:start; gap:1rem; }
.pick-layout .supporter-panel { padding:1rem; min-width:0; }
.board { display:flex; flex-direction:column; align-self:stretch; }
.board .scroll { flex-grow:1; }
.bar, .filters, .info, .cost, .rank, .no-results, .buttons { display:flex; gap:.55rem; align-items:center; }
.bar { justify-content:space-between; flex-wrap:wrap; gap:.25rem; font-size:.92rem; }
.bar h3 { margin:0; font-size:1.18rem; }
.bar small { margin-left:.35rem; font-weight:500; }
.bar a { font-weight:700; }
.filters { margin:.8rem 0; }
.search { position:relative; flex:1; min-width:0; }
.search svg { position:absolute; left:.65rem; top:50%; transform:translateY(-50%); color:var(--color-text-muted); }
.board .search input[type="search"] { width:100%; padding-left:2rem; }
.picker { position:relative; }
.picker svg { position:absolute; right:.6rem; top:50%; transform:translateY(-50%) rotate(90deg); pointer-events:none; color:var(--field-label-color); }
.filters .picker select { width:auto; appearance:none; cursor:pointer; padding-right:2rem; }
.scroll { min-height:17rem; height:clamp(20rem,49vh,28rem); overflow:auto; scrollbar-color:var(--panel-border-color) transparent; scroll-padding-top:2.5rem; }
.grid { display:grid; grid-template-columns:3.25rem minmax(0,1fr) 4rem 4rem 2rem; align-items:center; }
.grid.scored { grid-template-columns:3.25rem minmax(0,1fr) 4rem 3.5rem 4rem 2rem; }
.grid button { background:none; border:0; border-radius:0; padding:0; }
.grid :focus-visible { outline-offset:-3px; }
.labels { background:var(--panel-bg-elevated-color); position:sticky; top:0; z-index:1; border-block:var(--lab-rule); }
.labels button { min-height:2.35rem; font-size:.83rem; color:var(--color-text-muted); gap:.1rem; }
.labels button.active { color:var(--field-label-color); }
.labels button:nth-child(2) { justify-content:flex-start; padding-left:.35rem; }
.candidate { border-bottom:var(--lab-rule); }
.candidate.chosen { background:var(--lab-soft); }
.candidate button { grid-column:2/-1; display:grid; grid-template-columns:subgrid; gap:0; min-height:3.5rem; align-items:center; text-align:center; font-size:.95rem; }
.candidate button:disabled { opacity:.72; }
.candidate .rank { font-weight:700; font-size:.88rem; min-height:44px; justify-content:center; gap:.12rem; }
.info { padding:.4rem .3rem; text-align:left; line-height:1.15; overflow-wrap:anywhere; }
.info small { display:block; font-weight:400; font-size:.83rem; margin-top:.12rem; }
.info .emblem { width:2rem; height:2rem; }
.move { color:var(--color-text-muted); }
.rise, .chosen .action { color:var(--season-mint); }
.fall { color:var(--field-label-color); }
.cost { justify-content:center; gap:.2rem; }
.cost svg { width:1.04rem; color:var(--field-label-color); }
.action { justify-self:center; color:var(--field-label-color); }
button:disabled .action { visibility:hidden; }
.no-results { justify-content:center; padding-block:2rem; flex-wrap:wrap; }
.foot { margin:.7rem 0 0; color:var(--color-text-muted); }
.foot :is(a,span:first-child) { display:none; }
.buttons { flex-wrap:wrap; margin-top:.8rem; }
.buttons button { flex:1 0 auto; padding-inline:.5rem; }
.buttons button.primary:disabled:has(svg) { color:var(--season-mint); background:none; border-color:var(--panel-border-color); opacity:1; }
.ticket { scroll-margin-top:calc(var(--navbar-height) + 1rem); }
@container activity (max-width:54rem) {
  .pick-layout { grid-template-columns:minmax(0,1fr); }
  .foot :is(a,span:first-child) { display:inline; }
  .foot .legend { display:none; }
  .scroll { height:clamp(17rem,44dvh,24rem); }
}
@container activity (max-width:33rem) {
  .pick-layout .supporter-panel { padding:.75rem; }
  .bar, .bar small { font-size:.84rem; }
  .bar h3 { font-size:1rem; }
  .grid { grid-template-columns:2.3rem minmax(0,1fr) 3rem 2.75rem 1.35rem; }
  .grid.scored { grid-template-columns:2.3rem minmax(0,1fr) 2.75rem 2.5rem 2.75rem 1.35rem; }
  .labels button, .candidate .rank { font-size:.78rem; }
  .candidate button { font-size:.86rem; min-height:3.2rem; }
  .info { padding-inline:.15rem; gap:.33rem; }
  .info small { font-size:.75rem; }
  .info .emblem { width:1.65rem; height:1.65rem; }
  .cost svg, .candidate .rank svg { display:none; }
  .board .search input[type="search"] { padding-right:.35rem; font-size:1rem; }
  .filters .picker select { padding-left:.5rem; font-size:.92rem; padding-right:1.6rem; }
}
@container activity (max-width:22rem) {
  .bar small, .scored .move, .scored.labels button:nth-child(3) { display:none; }
  .grid.scored { grid-template-columns:2.3rem minmax(0,1fr) 2.5rem 2.75rem 1.35rem; }
}
</style>
