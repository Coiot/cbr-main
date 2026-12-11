<template>
  <section :id="region.id" class="supporter-panel vote-results" :aria-label="region.name + ' voting results'">
    <header><h2>{{ region.name }}</h2><span class="supporter-muted">{{ historical ? 'Season 5' : live ? 'Live' : 'Connecting…' }}</span></header>
    <p v-if="error" role="alert">{{ error }} <button @click="refresh">Retry</button></p>
    <div class="result-grid">
      <BallotRegionMap :region="region" results :winners="count?.winners" :runners-up="runnersUp" />
      <div class="count">
        <template v-if="count">
          <p v-if="!count.total">Waiting for the first ballot.</p>
          <section v-for="(rounds, slot) in count.seats" :key="slot" class="seat">
            <h3>{{ outcome(rounds.at(-1)) }}</h3>
            <p v-if="rounds.some(round => round.lowerPlaceTie)" class="supporter-muted">A tie for a lower place leaves the runner-up undecided.</p>
            <p v-for="pair in rounds.at(-1)?.comparisons ?? []" :key="pair.a + '-' + pair.b" class="supporter-muted">
              Head-to-head · {{ label(pair.a) }} {{ pair.aVotes }}–{{ pair.bVotes }} {{ label(pair.b) }}
            </p>
            <div class="table-wrap" role="region" tabindex="0" :aria-label="region.name + ', slot ' + (slot + 1) + ' round counts'">
              <table>
                <thead><tr>
                  <th scope="col">Candidate</th>
                  <th v-if="slot === 0 && count.recorded" scope="col">Recorded first choices</th>
                  <th v-for="(round, i) in rounds" :key="i" scope="col">{{ round.winner ? 'Final' : (i === 0 && slot === 0 && count.recorded ? 'Published R1' : 'R' + (i + 1)) }}</th>
                </tr></thead>
                <tbody>
                  <tr v-for="id in Object.keys((slot === 0 && count.recorded) ? count.recorded.counts : rounds[0].counts).map(Number)" :key="id"
                    :class="{ winner: rounds.at(-1).winner === id, runner: rounds.at(-1).runnerUp === id }">
                    <th scope="row">
                      {{ candidates[id-1].name }}
                      <span v-if="rounds.at(-1).winner === id" class="placing">Winner</span>
                      <span v-else-if="rounds.at(-1).runnerUp === id" class="placing">Runner-up</span>
                      <small>{{ candidates[id-1].leader }}</small>
                    </th>
                    <td v-if="slot === 0 && count.recorded">{{ count.recorded.counts[id] }}</td>
                    <td v-for="(round, i) in rounds" :key="i" :class="{ leading: round.winner === id }">{{ round.counts[id] ?? '—' }}</td>
                  </tr>
                </tbody>
                <tfoot v-if="!historical"><tr><th scope="row">Exhausted</th><td v-for="(round, i) in rounds" :key="i">{{ round.exhausted }}</td></tr></tfoot>
              </table>
            </div>
          </section>
        </template>
        <p v-else-if="!error" role="status">Counting ballots…</p>
      </div>
    </div>
    <router-link v-if="historical" :to="{ path:$page.frontmatter.votingBase + 'hub/', query:{ region:region.id, view:'archive' } }">Watch archived result →</router-link>
    <VoteRevealStudio v-else :region="region" :client="client" :preview="preview" :current-revision="revision"
      @preview-status="$emit('preview-status', $event)" @release-status="$emit('release-status')" />
  </section>
</template>
<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import VoteRevealStudio from './VoteRevealStudio.vue';
import BallotRegionMap from './BallotRegionMap.vue';
import { countRegionalVote } from '../../../../shared/seasonVoting.mjs';
import { historicalCandidates, historicalCount } from './s5HistoricalResults.js';
const props = defineProps({ historical:Boolean, preview:Object, client:Object, revision:[String,Number], region: { type:Object, required:true } });
const candidates = computed(() => props.historical ? historicalCandidates(props.region) : props.region.candidates);
const payload = shallowRef(null), error = ref(''), live = ref(false);
const count = computed(() => props.historical ? historicalCount(props.region) : payload.value && countRegionalVote(props.region, payload.value.ballots));
const runnersUp = computed(() => count.value?.seats.map(rounds => rounds.at(-1)?.runnerUp).filter(Boolean) ?? []);
const emit = defineEmits(['outcome','preview-status','release-status']);
watch([count, error], ([current, failure]) => {
  const winners = current?.winners ?? [];
  const rounds = current?.seats.flat() ?? [];
  const tie = rounds.some(round => round.tied) ? 'Tie awaiting a ruling' : rounds.some(round => round.lowerPlaceTie) ? 'Runner-up tie' : '';
  const samples = payload.value?.samples ?? 0;
  const votes = current ? current.total - samples : null;
  let status = '';
  if (failure) status = 'Refresh pending';
  else if (!current) status = 'Counting…';
  else if (!current.total) status = 'Awaiting ballots';
  else if (tie) status = tie;
  else if (winners.length < props.region.seats) status = 'No continuing ballots';
  emit('outcome', { winners, status, votes, samples, tie, error:!!failure });
}, { immediate:true });
let channel, timer, fallback, active = false, loading = false, again = false;
function label(id) {
  const candidate = candidates.value[id-1];
  return candidate.name + ' (' + candidate.leader + ')';
}
function outcome(round) {
  if (round.winner) return label(round.winner);
  if (round.tied) return 'Unresolved Tie · ' + round.tied.map(label).join(' / ');
  return 'No Continuing Ballots';
}
async function refresh() {
  if (!active || document.hidden) return;
  if (loading) { again = true; return; }
  loading = true;
  try {
    if (props.preview) {
      payload.value = props.preview.results(props.region);
      error.value = '';
      return;
    }
    const result = await props.client.rpc('season_vote_results', { p_region: props.region.id });
    if (!active) return;
    if (result.error) throw result.error;
    payload.value = result.data; error.value = '';
  } catch {
    if (active) error.value = 'Couldn’t refresh results.';
  } finally {
    loading = false;
    if (again && active) { again = false; schedule(); }
  }
}
function schedule() {
  if (!active || timer) return;
  timer = setTimeout(() => { timer = null; refresh(); }, 180);
}
function localChange(event) {
  if (!event.key || event.key === props.preview.revisionKey(props.region) || event.key === props.preview.ballotKey(props.region.id)) refresh();
}
onMounted(() => {
  if (props.historical) return;
  active = true;
  refresh();
  document.addEventListener('visibilitychange', refresh);
  if (props.preview) {
    live.value = true;
    window.addEventListener('storage', localChange);
    return;
  }
  channel = props.client.channel('season-results-' + props.region.id)
    .on('postgres_changes', { event:'*', schema:'public', table:'season_vote_updates', filter:'region_id=eq.' + props.region.id }, () => {
      if (active) { live.value = true; schedule(); }
    })
    .on('system', {}, message => {
      if (!active || message.extension !== 'postgres_changes') return;
      live.value = message.status === 'ok';
      // A channel can join before Postgres starts streaming its changes.
      if (live.value) schedule();
    })
    .subscribe(status => { if (active && status !== 'SUBSCRIBED') live.value = false; });
  fallback = setInterval(() => { if (!live.value || error.value) refresh(); }, 15000);
});
onBeforeUnmount(() => {
  active = false; clearTimeout(timer); clearInterval(fallback);
  document.removeEventListener('visibilitychange', refresh);
  window.removeEventListener('storage', localChange);
  if (channel) props.client.removeChannel(channel);
});
</script>
<style scoped>
.vote-results header { display:flex; align-items:baseline; justify-content:space-between; gap:1rem; }
.vote-results h2 { margin:0; }
.seat { margin-block:1rem; }
.vote-results, .count { min-width:0; }
.vote-results { scroll-margin-top:calc(var(--navbar-height, 0px) + 1rem); }
.result-grid { display:grid; grid-template-columns:minmax(11rem, 1fr) minmax(0, 2.4fr); gap:1.25rem; margin-top:.75rem; }
.count > p:first-child { margin-top:0; }
.seat h3 { margin:0 0 .6rem; }
@media(max-width:760px) { .result-grid { grid-template-columns:minmax(0,1fr); } }

.table-wrap { max-width:100%; overflow-x:auto; }
.vote-results table { display:table; border-collapse:collapse; width:100%; font-variant-numeric:tabular-nums; }
.vote-results :is(td,th) { padding:.35rem .6rem; text-align:right; border:0; border-bottom:1px solid var(--panel-border-color); }
.vote-results td { white-space:nowrap; }
.vote-results thead th { overflow-wrap:normal; hyphens:none; }
.vote-results tr { background:var(--panel-bg-color); }
.vote-results tr:nth-child(even) { background:var(--panel-bg-soft-color); }
.vote-results th:first-child { text-align:left; }
.vote-results small { display:block; font-weight:400; color:var(--color-text-muted); }
.vote-results tr.winner { background:color-mix(in srgb, var(--accent-color) 14%, var(--panel-bg-color)); }
.vote-results tr.runner { background:color-mix(in srgb, var(--accent-color) 6%, var(--panel-bg-color)); }
.placing { font-size:.76em; white-space:nowrap; }
.winner .placing, .runner .placing { color:inherit; }
.leading { font-weight:800; }
</style>
