<template>
  <div class="ranking-view">
    <section class="ranking-table" aria-label="Ranked civilizations">
      <div v-if="!short" class="rank-toolbar">
        <label class="find">
          <ReaderIcon name="search" /><input v-model="query" type="search" placeholder="Search" title="Find a civilization or leader" aria-label="Find a civilization or leader" @keydown.esc="query = ''" />
        </label>
        <select v-model="sort" aria-label="Sort view">
          <option value="rank">My rank</option>
          <option value="name">A–Z</option>
          <option v-if="reference.length" value="changes">Changes</option>
          <option v-if="reference.length" value="up">Risers</option>
          <option v-if="reference.length" value="down">Fallers</option>
          <option v-if="reference.length" value="before">Prior</option>
        </select>
        <select :value="''" aria-label="Jump to rank" @change="jump">
          <option value="" disabled>Jump</option>
          <option v-for="n in order.length" :key="n" :value="n">#{{ n }} {{ order[n-1] }}</option>
        </select>
      </div>
      <div class="tips">
        <p v-if="canDrag">Drag a grip, use the arrows or select a rank to move.</p>
        <p v-else>Rank changes apply to the full list.</p>
        <label v-if="reference.length">
          <span>Changes vs.</span>
          <select v-if="lastDraft.length && published.length" v-model="base" aria-label="Compare changes with">
            <option value="mine">My Ep. {{ episode - 1 }} ranking</option>
            <option value="official">Official Ep. {{ episode - 1 }}</option>
          </select>
          <strong v-else>{{ lastDraft.length ? 'my Ep. ' + (episode - 1) + ' ranking' : 'official Ep. ' + (episode - 1) }}</strong>
        </label>
      </div>
      <div class="filtered" v-if="search || sort !== 'rank'">
        <small role="status">Showing {{ matches.length }} of {{ order.length }}</small>
        <button @click="resetView">Reset view</button>
      </div>
      <div class="rank-board" :class="{ moves:reference.length }" ref="board" v-if="matches.length">
        <div class="rank-row headings" aria-hidden="true">
          <span>Rank</span><span>Civilization</span>
          <span class="leader">Leader</span>
          <span v-if="reference.length" class="prior">Previous</span>
          <span v-if="reference.length" class="delta"><span class="wide">Change</span><span class="mini">Δ</span></span>
          <span>Move</span>
        </div>
        <Draggable :model-value="matches" @update:model-value="drop" tag="ol" item-key="name"
          :disabled="!canDrag" handle=".grip" :force-fallback="true" :fallback-tolerance="4"
          ghost-class="drop-slot" :animation="reducedMotion ? 0 : 120" :scroll-sensitivity="75"
          aria-label="Your civilization rankings">
          <template #item="{ element: { name, rank, before, change } }">
            <li class="rank-row" :class="{ moved:moved === name, first:rank <= 5 }" :data-rank="rank">
              <div class="rank-number">
                <span class="grip" aria-hidden="true" :class="{ inactive:!canDrag }">⠿</span>
                <select :value="rank" :aria-label="'Rank for ' + name"
                  @change="move(name, Number($event.target.value), true)">
                  <option v-for="n in order.length" :key="n" :value="n">{{ n }}</option>
                </select>
              </div>
              <div class="identity">
                <FavoriteCivIcon :civ="name" />
                <div><strong>{{ name }}</strong><small>{{ profiles.get(name).leader }}</small></div>
              </div>
              <span class="leader">{{ profiles.get(name).leader }}</span>
              <span v-if="reference.length" class="prior">{{ before ? '#' + before : '—' }}</span>
              <span v-if="reference.length" class="delta" :class="{ up:change > 0, down:change < 0 }">
                <small v-if="before">#{{ before }}</small>
                <b>{{ change == null ? '—' : change === 0 ? '=' : (change > 0 ? '↑' : '↓') + Math.abs(change) }}</b>
              </span>
              <div class="steps">
                <button v-for="step in steps" :key="step" :aria-label="moveLabel(name,step)" :title="moveLabel(name,step)"
                  :disabled="!(step < 0 ? rank > 1 : rank < order.length)" :class="{ fast:Math.abs(step) > 1 }"
                  @click="move(name, Math.max(1,Math.min(order.length,rank + step)))">
                  <ReaderIcon :name="step < 0 ? 'top' : 'down'" :size="16"/><span v-if="Math.abs(step) > 1">5</span>
                </button>
              </div>
            </li>
          </template>
        </Draggable>
      </div>
      <p v-else>{{ sort === 'changes' && !search ? 'No changes yet. Move a civilization to see it here.' : 'No civilizations found. Try a different name.' }}</p>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import Draggable from 'vuedraggable';
import { normalizeName } from '../../../data/historyLinks.mjs';
import { moveRank, rankingRows } from './rankings.mjs';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ order:Array, profiles:Map, lastDraft:Array, published:Array, episode:Number });
const emit = defineEmits(['edit']);
const board = ref(null), query = ref(''), moved = ref('');
const base = ref('mine'), sort = ref('rank');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const short = computed(() => props.order.length === 5);
const ranks = computed(() => new Map(props.order.map((name, i) => [name, i + 1])));
const reference = computed(() => {
  if (!props.published.length || (base.value === 'mine' && props.lastDraft.length)) return props.lastDraft;
  return props.published;
});
const search = computed(() => normalizeName(query.value));
const canDrag = computed(() => !search.value && sort.value === 'rank');
const matches = computed(() => rankingRows(props.order,reference.value,sort.value)
  .filter(({name}) => props.profiles.get(name).search.includes(search.value)));
watch(reference, rows => {
  if (!rows.length && !['rank','name'].includes(sort.value)) sort.value = 'rank';
});
const steps = [-5,-1,1,5];
function moveLabel(name,step) {
  return 'Move ' + name + (step < 0 ? ' up' : ' down') + (Math.abs(step) > 1 ? ' five places' : '');
}
function resetView() { query.value = ''; sort.value = 'rank'; }
watch([search,sort,base], async () => {
  await nextTick();
  if (board.value && board.value.getBoundingClientRect().top < 80) {
    board.value.scrollIntoView({block:'start',behavior:'instant'});
  }
});
function drop(next) {
  if (canDrag.value) emit('edit', next.map(row => row.name));
}
function jump(event) {
  reveal(props.order[Number(event.target.value) - 1]);
  event.target.value = '';
}
async function reveal(name) {
  resetView();
  moved.value = name;
  await nextTick();
  const row = board.value?.querySelector('[data-rank="' + ranks.value.get(name) + '"]');
  row?.querySelector('select,a')?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'center', behavior: 'instant' });
}
async function move(name, rank, jump = false) {
  const next = moveRank(props.order, name, rank);
  if (next === props.order) return;
  emit('edit', next, name + ' moved to #' + rank);
  moved.value = name;
  if (jump && !search.value && sort.value === 'rank') return reveal(name);
  const control = document.activeElement;
  await nextTick();
  const row = board.value?.querySelector('[data-rank="' + rank + '"]');
  if (row?.contains(control)) {
    const target = control.disabled ? row.querySelector('select') : control;
    target.focus({ preventScroll: true });
  }
  row?.scrollIntoView({ block: 'nearest' });
}
</script>

<style scoped>
.ranking-view { font-variant-numeric:tabular-nums; --up:#87dbbf; --down:#ffae95; }
:root[data-theme=light] .ranking-view { --up:#126446; --down:#9e3c20; }
.rank-board ol { list-style:none; padding:0; margin:0; }
.ranking-table p { color:var(--color-text-muted); margin:0; font-size:.92rem; }
.rank-toolbar {
  display:grid; grid-template-columns:minmax(0,1fr) 11rem 8rem; gap:.45rem;
  padding:.5rem; background:var(--panel-bg-color); border:var(--lab-rule); border-radius:.7rem;
}
@media (min-height:480px) {
  .rank-toolbar { position:sticky; top:calc(var(--navbar-height) + .3rem); z-index:2; box-shadow:0 3px 10px #0001; }
}
.rank-toolbar .find { display:flex; position:relative; align-items:center; min-width:0; }
.find svg { position:absolute; left:.8rem; color:var(--color-text-muted); }
.rank-toolbar .find input { padding-left:2.4rem; }
.ranking-table select { appearance:auto; cursor:pointer; font-weight:600; }
.tips,.filtered,.tips label { display:flex; align-items:center; flex-wrap:wrap; gap:.4rem; }
.tips,.filtered { min-height:44px; margin:.15rem 0; justify-content:space-between; font-size:.92rem; }
.tips label { color:var(--color-text-muted); }
.tips select { width:auto; font-size:.92rem; padding:.25rem .5rem; }
.filtered button { font-size:.9rem; background:transparent; border-color:transparent; color:var(--field-label-color); }
.rank-board { border:var(--lab-rule); background:var(--panel-bg-color); border-radius:.65rem; scroll-margin-top:calc(var(--navbar-height) + 5.5rem); }
.rank-row {
  display:grid; align-items:center; grid-template-columns:6rem minmax(0,1.25fr) minmax(0,1fr) 11rem;
  padding:.2rem .85rem; gap:.55rem; scroll-margin-top:calc(var(--navbar-height) + 5rem);
}
.moves .rank-row { grid-template-columns:6rem minmax(0,1.25fr) minmax(0,1fr) 6rem 5.5rem 11rem; }
.rank-row:not(.headings) { border-top:var(--lab-rule); }
.rank-row.first { background:color-mix(in srgb,var(--field-label-color) 4%,var(--panel-bg-color)); }
.rank-row.first .rank-number select { color:var(--field-label-color); }
.rank-row.moved, .drop-slot { background:var(--lab-soft); box-shadow:inset 3px 0 var(--accent-color); }
.headings {
  font-size:.76rem; text-transform:uppercase; font-weight:700; letter-spacing:.055em; color:#fff3cf; background:var(--rank-blue);
  border-radius:.65rem .65rem 0 0; padding-block:.68rem;
}
.headings > span:first-child,.headings > span:last-child,.prior,.delta { text-align:center; }
.rank-row:not(.headings) :is(.leader,.prior,.delta) { color:var(--color-text-muted); font-size:.95rem; }
.rank-row .delta.up b { color:var(--up); }
.rank-row .delta.down b { color:var(--down); }
.steps, .rank-number, .identity { display:flex; align-items:center; }
.steps button { width:44px; padding:0; gap:.04rem; background:transparent; border-color:transparent; }
.steps .fast { font-size:.82rem; color:var(--color-text-muted); }
.identity { gap:.65rem; line-height:1.25; }
.identity :deep(.favorite-civ-icon) { width:2rem; }
.rank-row small { display:block; font-size:.84rem; }
.mini,.rank-row .identity small,.rank-row .delta small { display:none; }
.rank-number { position:relative; }
.rank-number::after {
  position:absolute; right:.48rem; content:""; pointer-events:none; width:.36rem; height:.36rem;
  border:solid currentColor; border-width:0 .11rem .11rem 0; transform:translateY(-.12rem) rotate(45deg);
}
.rank-row select { appearance:none; width:3.5rem; text-align:center; font-weight:800; padding:.24rem 1.1rem .24rem .24rem; min-height:42px; }
.grip { display:grid; place-items:center; width:2.5rem; height:44px; font-size:1.4rem; touch-action:none; color:var(--color-text-muted); cursor:grab; }
.inactive { visibility:hidden; }
@container lab (max-width:57rem) {
  .rank-row,.moves .rank-row { grid-template-columns:5.6rem minmax(0,1fr) 11rem; }
  .moves .rank-row { grid-template-columns:5.6rem minmax(0,1fr) 5rem 5rem 11rem; }
  .rank-row .leader { display:none; }
  .rank-row .identity small { display:block; }
}
@container lab (max-width:42rem) {
  .rank-toolbar { grid-template-columns:minmax(0,1fr) 7rem 5.5rem; gap:.25rem; padding:.35rem; }
  .rank-toolbar select { font-size:.87rem; padding-inline:.35rem; }
  .rank-row { grid-template-columns:4.75rem minmax(0,1fr) 5.5rem; padding:.25rem .45rem; gap:.3rem; }
  .moves .rank-row { grid-template-columns:4.75rem minmax(0,1fr) 3.8rem 5.5rem; }
  .prior,.steps .fast,.wide { display:none; }
  .mini { display:block; font-size:.94rem; }
  .rank-row .delta small { display:block; font-size:.78rem; }
  .grip { width:1.65rem; }
  .rank-row select { width:3rem; padding-left:.06rem; padding-right:.94rem; }
  .identity { gap:.45rem; }
  .identity :deep(.favorite-civ-icon) { width:1.75rem; }
  .tips { font-size:.86rem; gap:.1rem; margin:.5rem 0; line-height:1.35; }
  .tips p { font-size:.86rem; }

}
@container lab (max-width:30rem) {
  .rank-row { grid-template-columns:4.3rem minmax(0,1fr) 5rem; padding-inline:.16rem; gap:.2rem; }
  .moves .rank-row { grid-template-columns:4.3rem minmax(0,1fr) 2.8rem 5rem; }
  .rank-row .identity small { display:none; }
  .steps button { width:40px; }
  .grip { width:1.4rem; }
  .rank-toolbar { grid-template-columns:minmax(0,1fr) 6.4rem 4.9rem; }
  .rank-toolbar .find input { padding-inline:.45rem; }
  .find svg { display:none; }
  .identity { font-size:.88rem; gap:.35rem; }
  .headings { font-size:.65rem; letter-spacing:0; }
  .rank-row:not(.headings) .delta { font-size:.83rem; }
}
@container lab (max-width:22rem) {
  .identity :deep(.favorite-civ-icon) { display:none; }
  .identity { font-size:.8rem; }
  .moves .rank-row { grid-template-columns:4.3rem minmax(0,1fr) 2.2rem 4.5rem; }
  .steps button { width:36px; }
  .rank-toolbar { grid-template-columns:minmax(0,1fr) 5.6rem 4.5rem; padding:.18rem; }
  .rank-toolbar select { font-size:.78rem; padding-inline:.22rem; }
}
</style>
