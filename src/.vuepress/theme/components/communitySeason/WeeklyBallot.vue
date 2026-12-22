<template>
  <section class="ballot" :class="{ compact, 'supporter-panel': !compact }" :aria-labelledby="uid">
    <header class="lab-line">
      <span class="supporter-eyebrow">Episode {{ ep.number }}, {{ current.label }}</span>
      <time v-if="voting" :datetime="deadline.toISOString()">
        <ReaderIcon name="clock" :size="16"/> Vote by {{ closeTime }}
      </time>
      <span v-else-if="results" class="outcome">Final results</span>
    </header>
    <h2 :id="uid">{{ current.prompt }}</h2>

    <div v-if="voting">
      <div v-if="selected && !editing" class="saved lab-line">
        <span class="pick" tabindex="-1" ref="receipt" role="status">
          <FavoriteCivIcon :civ="selected" />
          <span><small><ReaderIcon name="check" :size="15"/> Vote saved</small><b>{{ selected }}</b></span>
        </span>
        <button :disabled="busy" @click="change">Change vote</button>
      </div>
      <div v-else @keydown.esc="cancel">
        <div v-if="team.length && !selected" class="team" role="group" aria-label="Vote for a civilization on your team">
          <small>Quick vote from your team</small>
          <button v-for="name in team" :key="name" :disabled="busy" @click="choose(name)">
            <FavoriteCivIcon :civ="name" />{{ name }}
          </button>
        </div>
        <div class="search">
          <ReaderIcon name="search" :size="19" />
          <input v-model="query" ref="search" type="search" autocomplete="off" aria-label="Find a civilization or leader"
            :aria-controls="uid+'-choices'" :disabled="busy"
            :placeholder="expanded ? 'Civilization or leader' : 'Search all ' + current.options.length + ' civilizations'"
            @focus="open = true" @click="open = true" @input="open = true"
            @keydown.down.prevent="firstChoice" @keydown.enter.prevent="submitSearch">
          <button v-if="compact" :aria-label="expanded ? 'Close roster' : 'Browse civilizations'"
            :aria-expanded="expanded" :aria-controls="uid+'-choices'" @click="toggle">
            <ReaderIcon name="right" :class="{ expanded }" />
          </button>
        </div>
        <div :id="uid+'-choices'" v-show="expanded" ref="options" class="choices" role="group" :aria-labelledby="uid">
          <button v-for="c in candidates" :key="c.name" :aria-pressed="selected === c.name" :disabled="busy"
            @keydown.down.prevent="$event.currentTarget.nextElementSibling?.focus()"
            @keydown.up.prevent="($event.currentTarget.previousElementSibling || search).focus()"
            @click="choose(c.name)">
            <FavoriteCivIcon :civ="c.name"/>
            <span><b>{{ c.name }}</b><small>{{ c.leader }}</small></span>
            <ReaderIcon v-if="selected === c.name" name="check" :size="17" />
          </button>
          <p v-if="!candidates.length" role="status">No matches. <button @click="change">Clear search</button></p>
        </div>
        <div v-if="editing && selected" class="lab-actions">
          <button :disabled="busy" @click="cancel">Cancel</button>
          <button :disabled="busy" @click="choose(null)">Withdraw vote</button>
        </div>
        <small v-if="busy" role="status">Saving vote…</small>
        <small v-else-if="expanded && !editing" class="hint">Select a civilization to vote. You can change it until voting closes.</small>
      </div>
    </div>

    <template v-else-if="results">
      <div class="winner-title">
        <span class="pick" v-for="name in winners" :key="name">
          <FavoriteCivIcon :civ="name"/>
          <b>{{ name }}</b>
        </span>
        <strong>{{ winners.length > 1 ? 'Tied for first' : winners.length ? 'Readers’ choice' : 'No votes' }}</strong>
      </div>
      <p v-if="selected">You voted for <b>{{ selected }}</b>. {{ results.impact[current.key] }}</p>
      <ol v-if="!compact" class="results">
        <li v-for="[name,votes] in totals.rows.filter(row => row[1])" :key="name" :class="{ winner:winners.includes(name) }">
          <FavoriteCivIcon :civ="name" />
          <span><b>{{ name }}</b> <small v-if="name === selected">Your pick</small>
            <i aria-hidden="true"><i :style="{ width:votes/totals.total*100 + '%' }" /></i>
          </span>
          <span>{{ votes }} <small>({{ Math.round(votes/totals.total*100) }}%)</small></span>
        </li>
      </ol>
      <small>{{ totals.total }} votes including 20 simulated readers.</small>
      <router-link v-if="compact" :to="weekLocation('Weekly Ballot',index)">All results <ReaderIcon name="right" :size="15"/></router-link>
    </template>
    <p v-else>Voting opens when Episode {{ ep.number }} releases and lasts 72 hours.</p>

    <footer v-if="voting || results" class="lab-line">
      <router-link v-if="previous" class="previous" :to="weekLocation('Weekly Ballot',index - 1)">
        <span>Ep. {{ ep.number - 1 }}, {{ previous.label }}</span>
        <b v-for="name in previous.winners" :key="name"><FavoriteCivIcon :civ="name" />{{ name }}</b>
        <ReaderIcon name="right" :size="15"/>
      </router-link>
      <router-link :to="sceneLink(ep.number)" target="_blank" rel="noopener">
        Read Episode {{ ep.number }} <ReaderIcon name="outside" :size="16"/>
      </router-link>
    </footer>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue';
import { field, episodes, polls, sceneLink } from './seasonData.mjs';
import { ballotRecord, getEntry, phase, pollCounts, rosterFor, timeAt } from './seasonGame.mjs';
import { weekLocation } from './week.mjs';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { normalizeName } from '../../../data/historyLinks.mjs';

const props = defineProps({ state:Object, stage:Number, index:Number, id:String, save:Function, compact:Boolean });
defineEmits(['navigate','edited']);
const uid = 'weekly-vote-' + useId();
const ep = computed(() => episodes[props.index]);
const player = computed(() => props.state.players[props.id]);
const current = computed(() => polls(props.index)[0]);
const team = computed(() => rosterFor(player.value,props.index).filter(name => current.value.options.includes(name)));
const voting = computed(() => phase(props.stage,props.index) === 'ballot');
const deadline = computed(() => new Date(timeAt(props.state,props.index * 2 + 1) - props.state.offset));
const closeTime = computed(() => deadline.value.toLocaleString('en-US',{
  weekday:'short', hour:'numeric', minute:'2-digit', timeZoneName:'short',
}));
const results = computed(() => ballotRecord(props.state,props.id,props.index,props.stage));
const winners = computed(() => results.value.winners[current.value.key]);
const previous = computed(() => {
  if (!props.index) return null;
  const last = ballotRecord(props.state,props.id,props.index-1,props.stage);
  const [{ key,label }] = polls(props.index-1);
  return last ? { label, winners:last.winners[key] } : null;
});
const selected = computed(() => getEntry(player.value,props.index).ballot[current.value.key]);
const totals = computed(() => pollCounts(props.state,props.stage,props.index,current.value));
const query = ref(''), busy = ref(false), open = ref(false), editing = ref(false);
const search = ref(null), options = ref(null), receipt = ref(null);
const expanded = computed(() => !props.compact || open.value);
const candidates = computed(() => field.filter(c => current.value.options.includes(c.name)
  && normalizeName(c.name + ' ' + c.leader).includes(normalizeName(query.value)))
  .sort((a,b) => a.name.localeCompare(b.name)));
watch([() => props.index, () => props.id, selected, voting], cancel);
watch(query, () => { if (options.value) options.value.scrollTop = 0; });

function cancel() {
  query.value = '';
  editing.value = open.value = false;
}
async function change() {
  editing.value = !!selected.value;
  query.value = '';
  open.value = true;
  await nextTick();
  search.value?.focus();
}
function toggle() {
  if (!expanded.value) change();
  else cancel();
}
async function firstChoice() {
  open.value = true;
  await nextTick();
  options.value?.querySelector('button')?.focus();
}
function submitSearch() {
  if (candidates.value.length === 1) choose(candidates.value[0].name);
  else firstChoice();
}
async function choose(value) {
  if (busy.value || !voting.value) return;
  busy.value = true;
  try {
    if (value !== selected.value && !await props.save({
      type:'ballot', key:current.value.key, value, index:props.index,
    },value ? 'Vote saved.' : 'Vote withdrawn.')) return;
    cancel();
    await nextTick();
    receipt.value?.focus({ preventScroll:true });
  } finally { busy.value = false; }
}
</script>

<style scoped>
.ballot { container:vote / inline-size; min-width:0; --saved:var(--season-mint,var(--mint)); }
.ballot:not(.compact) { max-width:47rem; margin-inline:auto; }
.ballot header { gap:.3rem .8rem; }
.ballot h2 { line-height:1.2; font-size:clamp(1.4rem,4.5cqi,1.85rem); letter-spacing:-.025em; margin:.6rem 0 1rem; text-wrap:pretty; }
.ballot time,.pick,.team,.winner-title,.ballot a,.previous b,.pick small,.results li { display:flex; gap:.5rem; align-items:center; }
.ballot time,.outcome,.hint { color:var(--color-text-muted); font-size:.9rem; }
.hint { display:block; margin-top:.55rem; }
.ballot a { font-weight:700; min-height:44px; font-size:.92rem; }
.team,.winner-title,.previous { flex-wrap:wrap; }
.team { margin-bottom:.7rem; gap:.4rem; }
.team small { flex:1 1 100%; }
.team button { font-size:.94rem; padding:.3rem .65rem; }
.search { display:flex; align-items:center; position:relative; }
.search > svg { position:absolute; color:var(--color-text-muted); left:.9rem; pointer-events:none; }
.search input[type=search] { padding:.6rem .55rem .6rem 2.6rem; min-height:3rem; font-size:1rem; }
.compact .search input[type=search] { padding-right:2.9rem; }
.search button { border:0; background:none; position:absolute; right:.12rem; width:44px; padding:0; }
.search button svg { transform:rotate(90deg); }
.search button svg.expanded { transform:rotate(-90deg); }
.choices { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr)); max-height:min(22rem,45dvh); overflow:auto; margin:.55rem 0; border:var(--lab-rule); border-radius:.6rem; }
.compact .choices { max-height:min(15rem,38dvh); }
.choices button { border:none; border-bottom:var(--lab-rule); border-radius:0; text-align:left; justify-content:flex-start; gap:.7rem; }
.choices button:focus-visible { outline-offset:-3px; }
.choices button[aria-pressed=true] { background:var(--lab-soft); color:var(--field-label-color); }
.choices button small { display:block; font-weight:400; }
.choices p { text-align:center; }
.choices p button { color:var(--field-label-color); }
.saved { border-block:var(--lab-rule); padding-block:.85rem; }
.pick { gap:.8rem; line-height:1.35; font-size:1.3rem; }
.pick :deep(.favorite-civ-icon) { width:2.6rem; }
.pick small,.winner-title b { color:var(--saved); }
.pick small { font-weight:700; gap:.25rem; }
.ballot footer { margin-top:.85rem; border-top:var(--lab-rule); padding-top:.5rem; }
.ballot .saved { border-bottom:0; padding-bottom:0; }
.previous > span { color:var(--color-text-muted); font-weight:500; }
.previous :deep(.favorite-civ-icon) { width:1.3rem; }
.winner-title { gap:.6rem 1rem; }
.winner-title strong { color:var(--color-text-muted); font-size:.92rem; }
.results { list-style:none; padding:0; margin:1rem 0; }
.results li { border-top:var(--lab-rule); padding-block:.65rem; font-variant-numeric:tabular-nums; gap:.75rem; }
.results li > span:nth-child(2) { flex:1; }
.results li > span:last-child { white-space:nowrap; }
.results i { display:block; height:.35rem; width:100%; margin-top:.35rem; background:var(--panel-border-color); border-radius:.35rem; }
.results i i { background:var(--color-text-muted); }
.results .winner i i { background:var(--saved); }
@container vote (max-width:30rem) {
  .ballot header { display:grid; }
  .ballot footer { gap:.15rem; }
  .ballot a,.team button { font-size:.87rem; }
  .team { align-items:stretch; }
  .team button { flex:1 1 min-content; padding-inline:.3rem; flex-direction:column; overflow-wrap:normal; }
  .previous { gap:.25rem; }
  .results li { gap:.4rem; }
}
@container vote (max-width:19rem) {
  .search > svg { display:none; }
  .search input[type=search] { padding-left:.6rem; }
  .team button { font-size:.8rem; padding-inline:.16rem; }
}
</style>
