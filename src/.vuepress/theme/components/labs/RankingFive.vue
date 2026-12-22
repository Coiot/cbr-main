<template>
  <div class="ballot-grid" :class="{ compact }">
    <button v-if="compact" data-ranking-toggle aria-haspopup="dialog" class="mobile-review primary" @click="panel.showModal()">
      <ExchangeGlyph name="crown" />{{ complete ? 'Review top five' : 'Your top five' }}, {{ order.length }}/5
      <span v-if="!hasMoves" class="mini-list" aria-hidden="true"><i v-for="id in ids" :key="id" :style="emblem(id)" /></span>
      <ReaderIcon name="right" />
    </button>
    <section class="supporter-panel contenders">
      <div class="panel-heading">
        <h2>Civilizations</h2><span>{{ available.length }} {{ query ? 'found' : 'available' }}</span>
      </div>
      <label class="find">
        <ReaderIcon name="search" />
        <input type="search" v-model="query" aria-label="Find a civilization or leader" placeholder="Find a civ or leader" @keydown.esc="query = ''" />
      </label>
      <div class="scroll-list" ref="choices">
        <BallotChoices :items="available" :candidates="list" :emblem="emblem" :compact="compact"
          :dragging="dragging" :locked-reason="complete ? 'Remove a pick before adding another.' : ''"
          @drag="dragging = $event" @transfer="add" />
        <p v-if="!available.length" role="status">No more matches. <button @click="query = ''">Clear search</button></p>
      </div>
    </section>
    <component :is="compact ? 'dialog' : 'section'" ref="panel" class="supporter-panel shortlist" aria-labelledby="top-ranking">
      <div class="panel-heading">
        <h2 id="top-ranking"><ExchangeGlyph name="crown" />Your top five</h2>
        <button v-if="compact" aria-label="Back to civilizations" @click="panel.close()"><ReaderIcon name="close" /></button>
        <span v-else>{{ order.length }} of 5</span>
      </div>
      <div class="progress" aria-hidden="true">
        <i v-for="n in 5" :class="{ filled: order.length >= n }" :key="n"></i>
      </div>
      <p>{{ complete || compact ? 'Drag the grips or use the arrows to reorder.' : order.length ? 'Drag here or use + to add your next contender.' : 'Rank the civilizations most likely to win, strongest first.' }}</p>
      <BallotChoices ranked :items="ids" :candidates="list" :emblem="emblem" :compact="compact"
        :dragging="dragging" @drag="dragging = $event" @transfer="remove" @update:items="edit" />
      <div class="pick-actions">
        <button v-if="compact && !complete" class="primary" @click="panel.close()">Choose {{ 5 - ids.length }} more <ReaderIcon name="next" /></button>
        <template v-else>
          <button v-if="compact" class="primary" @click="done">Done <ReaderIcon name="check"/></button>
          <button v-if="complete && !suggested" aria-haspopup="dialog" @click="share">Share my ranks</button>
        </template>
      </div>
      <small v-if="suggested">These picks are a preview. Edit or save them to keep your draft.</small>
      <small v-else>{{ hasMoves ? 'Add your biggest moves to the card when you share.' : 'Save your top five as an image or copy the list to share.' }}</small>
    </component>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { normalizeName } from '../../../data/historyLinks.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';
import ExchangeGlyph from '../market/ExchangeGlyph.vue';
import BallotChoices from '../voting/BallotChoices.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';

const props = defineProps({ field: Array, order: Array, profiles: Map, hasMoves:Boolean, suggested:Boolean });
const emit = defineEmits(['edit', 'done', 'share']);
const mobile = window.matchMedia('(max-width:51.75rem)');
const query = ref(''), dragging = ref(false), compact = ref(mobile.matches);
const panel = ref(null), choices = ref(null);
const list = computed(() => props.field.map(name => props.profiles.get(name)));
const ids = computed(() => props.order.map(name => props.field.indexOf(name) + 1));
const complete = computed(() => props.order.length === 5);
const emblem = id => rosterEmblem(...list.value[id - 1].emblem);
const available = computed(() => {
  const search = normalizeName(query.value);
  return list.value.flatMap(({ name, search: words }, i) =>
    !props.order.includes(name) && words.includes(search) ? [i + 1] : []);
});
function add(id) { edit([...ids.value, id]); }
function remove(id) { edit(ids.value.filter(n => n !== id)); }
async function edit(next) {
  if (next.length > 5 || new Set(next).size !== next.length) return;
  const adding = next.length > ids.value.length;
  const added = adding && next.find(id => !ids.value.includes(id));
  if (adding) query.value = '';
  const picks = next.map(id => props.field[id - 1]);
  emit('edit', picks, added ? props.field[added - 1] + ' added' : 'Top five updated');
  await nextTick();
  if (adding && compact.value && complete.value) panel.value?.showModal();
}
function done() { panel.value.close(); emit('done'); }
function share() {
  if (compact.value) panel.value.close();
  emit('share');
}
watch(query, () => { choices.value.scrollTop = 0; });
function resize() { compact.value = mobile.matches; }
mobile.addEventListener('change', resize);
onBeforeUnmount(() => mobile.removeEventListener('change', resize));
</script>

<style scoped>
.ballot-grid { display:grid; align-items:start; gap:1.05rem; grid-template-columns:minmax(0,1.2fr) minmax(23.5rem,1fr); }
.ballot-grid .supporter-panel { border-color:var(--rank-edge); }
.panel-heading, .panel-heading h2 { display:flex; align-items:center; gap:.65rem; }
.panel-heading {
  margin:calc(-1 * var(--lab-space)) calc(-1 * var(--lab-space)) 0; justify-content:space-between;
  padding:.85rem var(--lab-space); border-radius:.83rem .83rem 0 0; background:var(--rank-blue); color:#ffda8d;
  border-bottom:1px solid #94743d;
}
.panel-heading h2 { margin:0; color:#fff9e8; font-size:1.24rem; line-height:1.4; }
.panel-heading h2 svg { color:#ffda8d; }
.panel-heading span { font-size:.92rem; white-space:nowrap; }
.ballot-grid .find { display:flex; position:relative; align-items:center; margin:1rem 0 .55rem; }
.find svg { position:absolute; left:.8rem; color:var(--color-text-muted); }
.find input { padding-left:2.5rem; }
.scroll-list { container: roster / inline-size; position:relative; max-height:clamp(20rem,49dvh,37rem); overflow-y:auto; scrollbar-width:thin; padding-right:.45rem; }
.scroll-list :deep(.choices) { margin:0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); column-gap:.9rem; }
.ballot-grid :deep(.choice) { line-height:1.25; }
.ballot-grid :deep(.choice small) { display:block; font-size:.83rem; margin-top:.15rem; }
.ballot-grid :deep(.choice .actions button) { padding:.25rem; min-width:40px; font-size:1.18rem; }
.ballot-grid :deep(.choice .actions button[aria-disabled=true]) { opacity:.58; }
.contenders :deep(.choice .actions button) { color:var(--field-label-color); background:var(--lab-soft); }
.contenders :deep(.choice .grip) { flex:1 1 0; }
.contenders :deep(.choice .touch-grip) { min-width:1rem; font-size:1rem; }
.shortlist :deep(.dropzone) { margin:.6rem 0; }
.shortlist :deep(.dropzone.empty.drop-ready) { outline-offset:4px; filter:brightness(1.3); }
/* Fit five touch-friendly rows in the review dialog without a second row of controls. */
.shortlist :deep(.dropzone .choice) { flex-wrap:nowrap; gap:.2rem; }
.shortlist :deep(.choice .grip) { flex:1 1 0; gap:.38rem; }
.shortlist :deep(.choice .actions) { gap:0; }
.shortlist :deep(.choice .dots) { min-width:1.4rem; padding-inline:0; }
.shortlist :deep(.choice .actions button) { min-width:40px; background:transparent; }
.shortlist :deep(.choice .rank) { min-width:1.42rem; text-align:center; line-height:1.42rem; border-radius:50%; }
.shortlist :deep(.choice:nth-child(-n+3) .rank) { color:#11264a; background:#eeb078; }
.shortlist :deep(.choice:nth-child(2) .rank) { background:#cfe6ff; }
.shortlist :deep(.choice:first-child .rank) { background:#ffce6d; }
.shortlist :deep(.choice:first-child) { background:color-mix(in srgb,#709be3 10%,var(--panel-bg-color)); }
.shortlist :deep(.choice .actions button:not(:hover)) { border-color:transparent; }
.progress { display:flex; gap:.28rem; margin-top:1.2rem; }
.progress i { flex:1; height:.36rem; border-radius:1rem; background:var(--panel-border-color); }
.progress i.filled { background:var(--accent-color); }
.shortlist p, .shortlist > small { color:var(--color-text-muted); font-size:.94rem; line-height:1.45; }
.pick-actions { display:flex; flex-wrap:wrap; gap:.45rem; margin-top:1rem; }
.pick-actions button { flex:auto; }
.shortlist > small { display:block; margin-top:.55rem; font-size:.84rem; }
.compact { grid-template-columns:minmax(0,1fr); gap:.7rem; }
.compact .scroll-list { max-height:clamp(16rem,46dvh,32rem); }
.compact .shortlist { width:min(30rem, 100% - 1rem); max-height:90dvh; overscroll-behavior:contain; color:var(--panel-text-color); }
.compact .shortlist::backdrop { background:#000a; }
.compact .panel-heading button { width:44px; padding:0; }
.mobile-review { position:sticky; z-index:1; top:calc(var(--navbar-height) + .35rem); box-shadow:0 4px 18px #0005; }
.mini-list { display:flex; margin:0 .3rem; }
.mini-list i { width:1.55rem; height:1.55rem; border-radius:50%; box-shadow:0 0 0 1px #222; margin-left:-.3rem; }
@container roster (max-width:31rem) {
  .scroll-list :deep(.choices) { grid-template-columns:minmax(0,1fr); }
}
@container lab (max-width:25rem) {
  .shortlist :deep(.choice small) { display:none; }
  .shortlist :deep(.choice .grip) { font-size:.9rem; }
  .shortlist :deep(.choice .actions button) { min-width:36px; }
}
@container lab (max-width:22rem) {
  .shortlist :deep(.choice .vote-crest) { display:none; }
}
@container lab (max-width:20rem) {
  .shortlist :deep(.choice .grip) { font-size:.83rem; gap:.2rem; }
  .mini-list { display:none; }
}
@container lab (max-width:24rem) {
  .mobile-review { font-size:.9rem; padding-inline:.4rem; }
  .mini-list i { width:1.2rem; height:1.2rem; }
}
</style>
