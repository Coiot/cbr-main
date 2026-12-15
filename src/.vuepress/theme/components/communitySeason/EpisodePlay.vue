<template>
  <p class="supporter-eyebrow">Episode {{ ep.number }} · {{ phaseLabel }}</p>
  <h2>{{ tab === 'Predictions' ? 'Episode Predictions' : tab === 'Bingo' ? 'Episode Bingo' : tab }}</h2>
  <template v-if="tab === 'Predictions' || tab === 'Weekly Ballot'">
    <p v-if="isBallot && status === 'picks'">The ballot opens when this episode releases.</p>
    <template v-else>
      <p v-if="canVote">{{ isBallot ? 'Pick the moments worth remembering.' : 'Choose from the replay field. You can skip any question.' }}</p>
      <p v-else-if="!isBallot"><b>{{ score.correct }} of {{ score.answered }} settled picks correct</b><span v-if="status === 'ballot'"> · Power Rankings pending</span></p>
      <form @submit.prevent="save({ type: isBallot ? 'ballot' : 'predictions', values }, isBallot ? 'Ballot saved.' : 'Predictions saved.')">
        <div v-for="q in prompts" :key="q.key" class="question">
          <label v-if="canVote"><span>{{ q.label }}</span>
            <select v-model="values[q.key]"><option value="">Skip this question</option>
              <option v-for="option in q.options" :key="option">{{ option }}</option></select>
          </label>
          <template v-else>
            <h3>{{ q.label }}</h3>
            <small>Your pick · {{ (isBallot ? entry.ballot : entry.predictions)[q.key] || 'Skipped' }}</small>
            <span class="outcome" v-if="!isBallot && entry.predictions[q.key] && (q.key !== 'rank' || status === 'closed')">{{ solutions[q.key].includes(entry.predictions[q.key]) ? 'Correct' : 'Missed' }}</span>
            <template v-if="isBallot"><ul class="poll-results">
              <li v-for="[name, n] in results[q.key].rows.filter(row => row[1])" :key="name">
                <span>{{ name }}</span><b>{{ n }} · {{ Math.round(100 * n / results[q.key].total) }}%</b>
                <progress :value="n" :max="results[q.key].total" :aria-label="name" />
              </li></ul><small>{{ results[q.key].total }} votes</small>
            </template>
            <p v-else-if="q.key !== 'rank' || status === 'closed'"><b>{{ solutions[q.key].join(' or ') }}</b>
              <router-link v-if="q.key === 'rank'" :to="prLink(ep.number)">Official Rankings →</router-link>
              <router-link v-for="n in evidence(q.key)" :key="n" :to="sceneLink(ep.number,n)">Scene {{ n }} →</router-link></p>
            <p v-else>Awaiting the official Power Rankings.</p>
          </template>
          <div v-if="canVote && q.scenes" class="sources"><router-link v-for="[n, title] in q.scenes" :key="n" :to="sceneLink(ep.number,n)" :title="title">Scene {{ n }}</router-link></div>
        </div>
        <div v-if="canVote" class="lab-line">
          <button class="primary" :disabled="!answered">{{ isBallot ? 'Save ballot' : 'Save predictions' }}</button>
          <small>{{ answered }} of {{ prompts.length }} selected</small>
        </div>
      </form>
    </template>
  </template>
  <template v-else-if="tab === 'Fantasy Draft'">
    <p>Draft three civilizations for up to 12 credits. {{ prior.length ? 'Your previous roster carries over. You can swap one pick.' : 'Your roster locks at release.' }}</p>
    <div v-if="status === 'picks'" class="lab-line draft-cost">
      <b>{{ roster.length }} of 3 drafted</b><span>{{ 12 - rosterCost(roster) }} credits left</span>
    </div>
    <div v-if="status === 'picks'" class="roster-list">
      <button v-for="c in eligible" :key="c.name" :aria-pressed="roster.includes(c.name)" :disabled="!available(c)" @click="toggleCiv(c.name)">
        <span class="emblem" :style="rosterEmblem(c.region,c.slot)" aria-hidden="true"></span>
        <span>{{ c.name }}<small>{{ c.cost }} credits</small></span><b aria-hidden="true">{{ roster.includes(c.name) ? '✓' : '+' }}</b>
      </button>
    </div>
    <template v-if="status === 'picks'"><p v-if="roster.length === 3" class="lab-muted">Select a drafted civilization to remove it.</p>
      <p v-else-if="roster.length && !eligible.some(c => !roster.includes(c.name) && available(c))" class="lab-muted">Remove a pick to free up credits or change your swap.</p>
      <button class="primary" :disabled="roster.length !== 3" @click="save({ type: 'roster', names: roster }, 'Fantasy roster saved.')">Save roster</button></template>
    <template v-else><p v-if="!score.roster.length">No roster was entered for this episode.</p>
      <div v-for="row in score.roster" :key="row.name" class="question"><h3>{{ row.name }} · {{ row.total }} pts</h3><small>{{ breakdown(row.points) }}</small></div>
      <p v-if="score.roster.length"><b>{{ score.fantasy }} episode points</b> {{ status === 'ballot' ? '· PR points pending' : '' }}</p>
    </template>
    <details><summary>Scoring and Sources</summary><p>Survival +1, hostile capture +2, world wonder +3, elimination +4. Each place gained or lost in the official PRs is worth one point, capped at ±5. Event points cover the scenes selected for this replay.</p>
      <ul v-if="status !== 'picks'"><li v-for="[kind, name, target, scene] in ep.events" :key="kind + name + target">
        {{ name }} · {{ kind }} · {{ target }} <router-link :to="sceneLink(ep.number,scene)">Scene {{ scene }}</router-link></li></ul></details>
  </template>
  <template v-else-if="tab === 'Elimination Pool'">
    <p>Call survival for 1 point or elimination for 4. A used civilization sits out the next two episodes.</p>
    <form v-if="status === 'picks'" @submit.prevent="save({ type: 'pool', civ: poolCiv, call: poolCall }, 'Pool pick saved.')">
      <label>Civilization<select v-model="poolCiv" required><option value="" disabled>Choose a civilization</option><option v-for="c in poolChoices(player,index)" :key="c">{{ c }}</option></select></label>
      <label>Outcome<select v-model="poolCall"><option>Survives</option><option>Eliminated</option></select></label>
      <button class="primary" :disabled="!poolCiv">Save pool pick</button>
    </form>
    <p v-else-if="entry.pool"><b>{{ entry.pool.civ }} · {{ entry.pool.call }}</b><br>{{ score.pool }} episode points · {{ living(index + 1).includes(entry.pool.civ) ? 'Survived' : 'Eliminated' }}</p><p v-else>No pick this episode.</p>
  </template>
  <template v-else>
    <p>Mark your squares as you read. Three in a row makes a line.</p>
    <div class="bingo-grid"><button v-for="s in card" :key="s" :aria-pressed="entry.marks.includes(s)" @click="save({ type: 'mark', square: s }, '')">{{ squares[s] }}</button></div>
    <p role="status">{{ lineLabel(lines(card, entry.marks)) }} marked</p>
    <details v-if="status !== 'picks'"><summary>Reveal Confirmed Squares</summary>
      <p>{{ lineLabel(lines(card, confirmed)) }} confirmed{{ status === 'ballot' ? ' · PRs pending' : '' }}</p>
      <ul><li v-for="key in card.filter(k => confirmed.includes(k))" :key="key">{{ squares[key] }} ·
        <router-link :to="key === 'podium' ? prLink(ep.number) : sceneLink(ep.number, ep.bingo[key])">Evidence →</router-link></li></ul></details>
  </template>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import { answers, episodes, field, living, polls, prLink, questions, sceneLink, squares } from './seasonData.mjs';
import { bingoCard, confirmedSquares, episodeScore, getEntry, lines, phase, pollCounts, poolChoices, rosterCost, rosterFor } from './seasonGame.mjs';
import { rosterEmblem } from '../voting/rosterEmblem.js';

const props = defineProps({ state: Object, stage: Number, index: Number, id: String, tab: String, save: Function });
const emit = defineEmits(['edited']);
const ep = computed(() => episodes[props.index]);
const player = computed(() => props.state.players[props.id]);
const entry = computed(() => getEntry(player.value, props.index));
const status = computed(() => phase(props.stage, props.index));
const phaseLabel = computed(() => ({ picks: 'Before Release', ballot: 'Ballot Open', closed: 'Final Results' })[status.value]);
const isBallot = computed(() => props.tab === 'Weekly Ballot');
const canVote = computed(() => status.value === (isBallot.value ? 'ballot' : 'picks'));
const prompts = computed(() => isBallot.value ? polls(props.index) : questions(props.index));
const answered = computed(() => Object.values(values.value).filter(Boolean).length);
const solutions = computed(() => answers(props.index));
const score = computed(() => episodeScore(player.value, props.index, props.stage));
const results = computed(() => Object.fromEntries(polls(props.index).map(q => [q.key, pollCounts(props.state, props.stage, props.index, q)])));
const values = ref({}), roster = ref([]), poolCiv = ref(''), poolCall = ref('Survives');
const savedPicks = computed(() => JSON.stringify(isBallot.value ? entry.value.ballot : entry.value.predictions));
watch(savedPicks, val => { values.value = Object.fromEntries(prompts.value.map(q => [q.key, JSON.parse(val)[q.key] || ''])); }, { immediate: true });
watch(() => JSON.stringify(rosterFor(player.value, props.index)), val => { roster.value = JSON.parse(val); }, { immediate: true });
watch(() => JSON.stringify(entry.value.pool || {}), val => { const p = JSON.parse(val); poolCiv.value = p.civ || ''; poolCall.value = p.call || 'Survives'; }, { immediate: true });
const changed = computed(() => {
  if (props.tab === 'Predictions' || isBallot.value) {
    const saved = isBallot.value ? entry.value.ballot : entry.value.predictions;
    return canVote.value && prompts.value.some(q => (saved[q.key] || '') !== values.value[q.key]);
  }
  if (props.tab === 'Fantasy Draft') return JSON.stringify(roster.value) !== JSON.stringify(rosterFor(player.value, props.index));
  if (props.tab === 'Elimination Pool') return !!poolCiv.value &&
    (poolCiv.value !== entry.value.pool?.civ || poolCall.value !== entry.value.pool?.call);
  return false;
});
watch(changed, value => emit('edited', props.tab, value));
const prior = computed(() => props.index ? rosterFor(player.value, props.index - 1) : []);
const eligible = computed(() => field.filter(c => living(props.index).includes(c.name) || prior.value.includes(c.name)));
function available(civ) {
  if (roster.value.includes(civ.name)) return true;
  if (roster.value.length >= 3 || rosterCost(roster.value) + civ.cost > 12) return false;
  return !prior.value.length || prior.value.includes(civ.name) || roster.value.every(name => prior.value.includes(name));
}
const card = computed(() => bingoCard(props.id, props.index));
const confirmed = computed(() => confirmedSquares(props.index, props.stage));
const lineLabel = count => count + (count === 1 ? ' line' : ' lines');
function toggleCiv(name) { roster.value = roster.value.includes(name) ? roster.value.filter(c => c !== name) : [...roster.value, name]; }
function breakdown(points) { return Object.entries(points).map(([key, n]) => key + ' ' + (n > 0 ? '+' : '') + n).join(' · '); }
function evidence(key) {
  return [...new Set(ep.value.events.filter(e => e[0] === key && (key !== 'capture' ||
    (e[1] === ep.value.attacker && ep.value.captureChoices.includes(e[2])))).map(e => e[3]))];
}
</script>
