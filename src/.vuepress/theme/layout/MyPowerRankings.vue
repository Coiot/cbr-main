<template>
  <section class="supporter-page lab personal-rankings">
    <LabHeader title="My Power Rankings" description="Rank the strongest first. Drag a grip, use the arrows or choose a rank.">
      <div class="lab-switch" role="group" aria-label="Rankings episode">
        <button v-for="n in [0, 1, 2]" :key="n" :aria-pressed="episode === n" @click="episode = n">Ep. {{ n }}</button>
      </div>
    </LabHeader>
    <p v-if="error" role="alert">{{ error }} <button @click="load">Retry</button></p>
    <p v-else-if="!order.length" role="status">Loading competitors…</p>
    <template v-else>
      <div class="lab-line draft-tools">
        <div>
          <h2>Episode {{ episode }} <small>· {{ order.length }} civilizations</small></h2>
          <small role="status">{{ status }}</small>
        </div>
        <div class="lab-actions">
          <button v-if="previous && !hasDraft" @click="apply(previous, 'Previous draft copied.')">Use my Ep. {{ episode - 1 }} draft</button>
          <button :disabled="alphabetical" @click="resetting = true">Reset</button>
          <button :aria-pressed="compare" class="compare" @click="compare = !compare">
            <ReaderIcon name="chart" />{{ compare ? 'Hide official ranks' : 'Compare with official' }}
          </button>
        </div>
      </div>
      <div v-if="compare" class="lab-line comparison">
        <span><b>{{ stats.exact }}</b> exact {{ stats.exact === 1 ? 'match' : 'matches' }}</span>
        <span><b>{{ stats.average }}</b> places off on average</span>
        <button v-if="stats.gap" @click="query = ''; reveal(stats.biggest)">Largest gap · {{ stats.biggest }} ({{ stats.gap }}) <ReaderIcon name="down" :size="15" /></button>
      </div>
      <div class="rank-toolbar">
        <label class="search-ranks">
          <ReaderIcon name="search" />
          <input v-model="query" type="search" placeholder="Civ or leader" aria-label="Find a civilization or leader" @keydown.esc="query = ''">
        </label>
        <button aria-label="Undo" title="Undo" :disabled="!past.length" @click="travel(past, future, 'Undone.')"><ReaderIcon name="retry" /><span>Undo</span></button>
        <button aria-label="Redo" title="Redo" :disabled="!future.length" @click="travel(future, past, 'Redone.')"><ReaderIcon class="redo" name="retry" /><span>Redo</span></button>
      </div>
      <div v-if="search" class="lab-line matches">
        <small role="status">{{ matches.length }} matches · Ranks apply to the full list</small>
        <button @click="query = ''">Show all</button>
      </div>
      <div v-if="matches.length" class="rank-board" :class="{ comparing: compare }">
        <div class="rank-row headings" aria-hidden="true">
          <span>Rank</span><span>Civilization</span><span v-if="compare">Official</span><span>Move</span>
        </div>
        <Draggable :model-value="matches" @update:model-value="drop" tag="ol" :item-key="name => name"
          :disabled="!!search" handle=".grip" :force-fallback="true" :fallback-tolerance="4"
          ghost-class="drop-slot" :animation="reducedMotion ? 0 : 150"
          aria-label="Your civilization rankings">
          <template #item="{ element: name }">
            <li class="rank-row" :class="{ moved: moved === name }" :data-rank="ranks.get(name)">
              <div class="rank-number">
                <span class="grip" aria-hidden="true" :class="{ inactive: search }">⠿</span>
                <select :value="ranks.get(name)" :aria-label="'Rank for ' + name" @change="move(name, Number($event.target.value))">
                  <option v-for="rank in order.length" :key="rank" :value="rank">{{ rank }}</option>
                </select>
              </div>
              <div class="identity">
                <FavoriteCivIcon :civ="competitor(name).name" />
                <div><strong>{{ name }}</strong><small>{{ competitor(name).leader }}</small></div>
              </div>
              <span v-if="compare" class="official">
                #{{ stats.ranks.get(name) }}
                <small>{{ difference(name) }}</small>
              </span>
              <div class="steps">
                <button v-for="step in [-1,1]" :key="step" :aria-label="'Move ' + name + (step < 0 ? ' up' : ' down')"
                  :disabled="ranks.get(name) + step < 1 || ranks.get(name) + step > order.length"
                  @click="move(name, ranks.get(name) + step, false)">
                  <ReaderIcon :name="step < 0 ? 'top' : 'down'" :size="17" />
                </button>
              </div>
            </li>
          </template>
        </Draggable>
      </div>
      <p v-else>No civilizations found. Try a different name.</p>
      <LabDialog v-if="resetting" title="Reset these rankings?" @dismiss="resetting = false">
        <p>This puts Episode {{ episode }} back in alphabetical order. Your other drafts stay as they are.</p>
        <div class="lab-actions">
          <button @click="resetting = false">Cancel</button>
          <button class="primary" @click="apply(sorted, 'Rankings reset.'); resetting = false">Reset rankings</button>
        </div>
      </LabDialog>
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import Draggable from 'vuedraggable';
import { getEdition } from '../../data/editions.js';
import { normalizeName } from '../../data/historyLinks.mjs';
import { compareOrder, rankKey, restoreOrder } from '../components/labs/rankings.mjs';
import FavoriteCivIcon from '../components/account/FavoriteCivIcon.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import LabHeader from '../components/labs/LabHeader.vue';
import LabDialog from '../components/labs/LabDialog.vue';

const episode = ref(1), official = ref([]), order = ref([]), previous = ref(null);
const compare = ref(false), error = ref(''), status = ref(''), reducedMotion = ref(false);
const past = ref([]), future = ref([]), query = ref(''), moved = ref(''), resetting = ref(false), hasDraft = ref(false);
const key = number => 'cbr.localPowerRankings.v1.s5.' + number;
const roster = new Map(getEdition('s5').competitors.map(c => [rankKey(c.name), c]));
const competitor = name => roster.get(rankKey(name)) || { name };
const sorted = computed(() => [...official.value].sort((a, b) => a.localeCompare(b, 'en')));
const alphabetical = computed(() => sorted.value.every((name, i) => name === order.value[i]));
const ranks = computed(() => new Map(order.value.map((name, i) => [name, i + 1])));
const stats = computed(() => compareOrder(order.value, official.value));
const search = computed(() => normalizeName(query.value));
const matches = computed(() => !search.value ? order.value :
  order.value.filter(name => normalizeName(name + ' ' + competitor(name).leader).includes(search.value)));
let request = 0;

function difference(name) {
  const diff = stats.value.ranks.get(name) - ranks.value.get(name);
  return diff ? Math.abs(diff) + (diff > 0 ? ' higher' : ' lower') : 'Match';
}
async function load() {
  const id = ++request, number = episode.value;
  order.value = [];
  past.value = []; future.value = []; previous.value = null;
  compare.value = hasDraft.value = false;
  error.value = status.value = query.value = moved.value = '';
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'data/albums/pr/s5pr' + number + '.json');
    if (!response.ok) throw new Error();
    const { scenes } = await response.json();
    if (id !== request) return;
    const names = scenes.map(scene => scene.scene_title.trim()).reverse();
    if (names.length !== 61 || new Set(names).size !== names.length || names.includes('')) throw new Error();
    official.value = names;
    order.value = sorted.value;
    const raw = localStorage.getItem(key(number));
    const saved = restoreOrder(raw, names);
    if (saved) {
      order.value = saved;
      hasDraft.value = true;
      status.value = 'Draft restored from this browser.';
    } else {
      status.value = raw ? 'Saved draft could not be restored.' : 'Changes save automatically in this browser.';
      if (number) previous.value = restoreOrder(localStorage.getItem(key(number - 1)), names);
    }
  } catch {
    if (id !== request) return;
    if (order.value.length) status.value = 'Browser storage is unavailable.';
    else error.value = 'Could not load the episode roster.';
  }
}
function save(next, notice) {
  order.value = next;
  hasDraft.value = true;
  try {
    localStorage.setItem(key(episode.value), JSON.stringify(next));
    status.value = notice + ' Saved in this browser.';
  } catch { status.value = 'Browser storage is unavailable. This draft is temporary.'; }
}
function apply(next, notice) {
  past.value.push(order.value);
  if (past.value.length > 100) past.value.shift();
  future.value = [];
  moved.value = '';
  save(next, notice);
}
function travel(from, to, notice) {
  to.push(order.value);
  moved.value = '';
  save(from.pop(), notice);
}
function drop(next) {
  if (!search.value) apply(next, 'Rankings updated.');
}
async function reveal(name) {
  moved.value = name;
  await nextTick();
  const row = document.querySelector('.rank-row[data-rank="' + ranks.value.get(name) + '"]');
  row?.querySelector('select').focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'center', behavior: 'instant' });
}
function move(name, rank, jump = true) {
  const next = [...order.value];
  next.splice(rank - 1, 0, next.splice(ranks.value.get(name) - 1, 1)[0]);
  apply(next, name + ' moved to #' + rank + '.');
  moved.value = name;
  if (jump && !search.value) reveal(name);
}
onMounted(() => {
  reducedMotion.value = matchMedia('(prefers-reduced-motion: reduce)').matches;
  load();
});
watch(episode, load, { flush: 'sync' });
</script>

<style scoped>
.personal-rankings { max-inline-size: 56rem; }
.draft-tools h2 { margin: 0; font-size: 1.3rem; }
.draft-tools small { font-weight: 400; }
.personal-rankings .compare { border-color: var(--accent-color); }
.compare[aria-pressed=true], .comparison, .rank-row.moved, .drop-slot { background: var(--lab-soft); }
.comparison { border-radius: .75rem; padding: .7rem 1rem; margin-top: .8rem; }
.comparison b { color: var(--field-label-color); }
.rank-toolbar { display: flex; gap: .4rem; padding: .55rem; background: var(--panel-bg-color); border: var(--lab-rule); border-radius: .9rem; margin: 1rem 0 .65rem; }
@media (min-height: 480px) { .rank-toolbar { position: sticky; top: calc(var(--navbar-height) + .35rem); z-index: 2; box-shadow: 0 4px 15px #0002; } }
.lab .search-ranks { display: flex; position: relative; align-items: center; flex: 1; min-width: 0; }
.search-ranks svg { position: absolute; left: .8rem; color: var(--color-text-muted); }
.search-ranks input { padding-left: 2.4rem; }
.redo { transform: scaleX(-1); }
.matches { margin-bottom: .6rem; }
.rank-board { border: var(--lab-rule); background: var(--panel-bg-color); border-radius: .9rem; }
.rank-board ol { list-style: none; padding: 0; margin: 0; }
.rank-row {
  display: grid; align-items: center; grid-template-columns: 6rem minmax(0,1fr) 5.5rem;
  padding: .55rem 1rem; gap: .6rem; font-variant-numeric: tabular-nums; scroll-margin-top: calc(var(--navbar-height) + 5rem);
}
.comparing .rank-row { grid-template-columns: 6rem minmax(0,1fr) 7rem 5.5rem; }
.rank-row:not(.headings) { border-top: var(--lab-rule); }
.headings { font-size: .78rem; text-transform: uppercase; font-weight: 700; letter-spacing: .06em; color: var(--color-text-muted); }
.headings span:not(:nth-child(2)), .official { text-align: center; }
.steps, .rank-number, .identity { display: flex; align-items: center; }
.lab .steps button { width: 44px; padding: 0; background: transparent; border-color: transparent; }
.identity { gap: .7rem; line-height: 1.25; }
.identity :deep(.favorite-civ-icon) { width: 2.3rem; }
.rank-row small { display: block; font-size: .85rem; }
.rank-row select { max-width: 3.3rem; text-align: center; font-weight: 800; padding: .3rem; }
.grip { display: grid; place-items: center; width: 2.5rem; height: 44px; font-size: 1.4rem; touch-action: none; color: var(--color-text-muted); cursor: grab; }
.inactive { visibility: hidden; }
@container lab (max-width: 37rem) {
  .rank-toolbar { padding: .35rem; gap: .25rem; }
  .rank-toolbar button { width: 44px; padding: 0; }
  .rank-toolbar button span { display: none; }
  .rank-row, .comparing .rank-row { grid-template-columns: 4.45rem minmax(0,1fr) 5rem; padding: .5rem .3rem; gap: .35rem; }
  .rank-row select { width: 2.6rem; }
  .grip { width: 1.85rem; }
  .identity { gap: .45rem; }
  .identity :deep(.favorite-civ-icon) { width: 1.75rem; }
  .comparing .rank-number, .comparing .steps { grid-row: 1 / 3; }
  .comparing .steps { grid-column: 3; }
  .official { grid-column: 2; text-align: start; font-size: .82rem; color: var(--field-label-color); }
  .official::before { content: 'Official '; }
  .official small { display: inline; }
  .official small::before { content: " · "; }
  .comparing .headings span:nth-child(3) { display: none; }
}
@container lab (max-width: 21rem) {
  .rank-row, .comparing .rank-row { grid-template-columns: 4.45rem minmax(0,1fr) 2.75rem; }
  .steps { flex-direction: column; }
  .identity { font-size: .94rem; }
  .headings { font-size: .72rem; }
  .draft-tools button { padding-inline: .6rem; }
}
</style>
