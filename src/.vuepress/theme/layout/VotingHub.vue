<template>
  <div class="supporter-page voting-hub">
    <AlbumsNav v-if="!$page.frontmatter.votingArchived" compact label="Voting navigation"
      :archive="{ to:$page.frontmatter.votingBase, label:'Back to voting' }" />
    <VotingSeasonNav />
    <h1>Voting Hub</h1>
    <p v-if="listError" role="alert">Couldn’t load released results. <button @click="refresh">Retry</button></p>
    <p v-else-if="!ready" role="status">Loading results…</p>
    <template v-else-if="entries.length">
      <FinalVotingMap v-if="progress" :key="mapVersion" :progress="progress" />
      <div class="results-controls">
        <div v-if="weeks.length" class="results-view" role="group" aria-label="Results view">
          <button type="button" :aria-pressed="!week" @click="showRegion">By region</button>
          <button type="button" :aria-pressed="!!week" @click="showWeek">By week</button>
        </div>
        <label v-if="week" for="released-week">Voting Week
          <select id="released-week" :value="week.number" @change="chooseWeek($event.target.value)">
            <option v-for="group in weeks" :key="group.number" :value="group.number">Week {{ group.number }} · {{ group.name }}</option>
          </select>
        </label>
        <label v-else for="released-region">Released Results
          <select id="released-region" :value="selected?.id ?? ''" @change="chooseRegion($event.target.value)">
            <option v-if="!selected" value="" disabled>Select a region</option>
            <option v-for="entry in entries" :key="entry.id" :value="entry.id">{{ entry.number }} · {{ entry.name }}</option>
          </select>
        </label>
      </div>
      <VotingWeekOverview v-if="week" :key="week.number" :week="week.number" :name="week.name" :regions="week.regions" :outcomes="weekOutcomes"
        trial results released>
        <template #region-replay="{ region }">
          <details class="week-replay" @toggle="setReplayOpen(region.id, $event.target.open)">
            <summary :aria-label="'Replay ' + region.name">Replay</summary>
            <VotingHubReplay v-if="expanded.has(region.id)" :entry="region" :fetch-replay="fetchReplay" embedded />
          </details>
        </template>
      </VotingWeekOverview>
      <VotingHubReplay v-else-if="selected" :entry="selected" :fetch-replay="fetchReplay" />
      <p v-else class="supporter-panel">This region has no released replay.</p>
    </template>
    <p v-else class="supporter-panel">No results have been released yet.</p>
  </div>
</template>
<script setup>
import VotingSeasonNav from '../components/voting/VotingSeasonNav.vue';
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { usePageFrontmatter } from 'vuepress/client';
import { useRoute, useRouter } from 'vue-router';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import FinalVotingMap from '../components/voting/FinalVotingMap.vue';
import { trialWeeks } from '../../../shared/seasonVoting.mjs';
import { lineupProgress } from '../../../shared/seasonVoteFinalMap.mjs';
import VotingHubReplay from '../components/voting/VotingHubReplay.vue';
import VotingWeekOverview from '../components/voting/VotingWeekOverview.vue';
import { getSupabaseClient } from '../supabaseClient.js';
import '../components/supporters/supporterPages.css';
const frontmatter = usePageFrontmatter(), route = useRoute(), router = useRouter();
const entries = shallowRef([]), ready = ref(false), listError = ref(false);
const initial = ref(''), expanded = ref(new Set());
const isTrial = computed(() => frontmatter.value.election === 's5-trial');
const selected = computed(() => entries.value.find(row => row.id === (route.query.region || initial.value)));
const weeks = computed(() => isTrial.value ? trialWeeks.map(({ name }, index) => ({
  number:index + 1, name, regions:entries.value.filter(entry => entry.week_number === index + 1),
})).filter(group => group.regions.length) : []);
const week = computed(() => route.query.region ? undefined : weeks.value.find(group => String(group.number) === route.query.week));
const weekOutcomes = computed(() => Object.fromEntries((week.value?.regions ?? []).map(region => {
  const winners = (region.elected ?? []).filter(id => region.candidates?.[id - 1]);
  let status = '';
  if (!winners.length) status = 'No winner released';
  else if (winners.length < region.seats) status = winners.length + ' of ' + region.seats + ' seats decided';
  return [region.id, { winners, status }];
})));
const progress = computed(() => isTrial.value ? lineupProgress(entries.value) : null);
const mapVersion = computed(() => JSON.stringify(entries.value.map(row => [row.id,row.version,row.accepting_votes])));
const localVersions = new Map();
let localRevision = 0, clearedAt = 0;
let samples, client, trial, poll, active = true, listRun = 0;

function chooseRegion(id) {
  router.push({ path:route.path, query:{ ...route.query, week:undefined, region:id } });
}
function chooseWeek(number) {
  router.push({ path:route.path, query:{ ...route.query, region:undefined, week:String(number) } });
}
function showWeek() {
  if (!week.value) chooseWeek(selected.value?.week_number ?? weeks.value[0].number);
}
function showRegion() {
  if (week.value) chooseRegion(week.value.regions[0].id);
}
function setReplayOpen(id, open) {
  if (open) expanded.value.add(id);
  else expanded.value.delete(id);
}

async function refresh() {
  const run = ++listRun;
  try {
    let rows;
    if (samples && route.query.view === 'archive') rows = [];
    else if (trial) rows = trial.regions.flatMap(region => {
      const key = trial.releaseKey(region.id);
      const release = trial.releasedReplay(region.id);
      if (!release || release.samples) return [];
      return [{ ...region, candidates:release.candidates, elected:release.frames?.at(-1)?.elected, version:localVersions.get(key) ?? clearedAt }];
    });
    else {
      const result = await client.from('season_vote_releases')
        .select('region_id,released_at,samples:replay->samples,candidates:replay->candidates,elected:replay->frames->-1->elected,region:season_vote_regions!inner(number,name,seats,election,week_number,accepting_votes)')
        .eq('region.election', frontmatter.value.election).order('released_at', { ascending:false });
      if (result.error && (!samples || ready.value)) throw result.error;
      rows = (result.data ?? []).filter(r => !samples || !r.samples)
        .map(r => ({ ...r.region, id:r.region_id, version:r.released_at, candidates:r.candidates, elected:r.elected }));
    }
    if (samples) {
      const released = new Map(rows.map(row => [row.id,row]));
      rows = samples.regions.map(region => {
        const release = released.get(region.id);
        if (release) return { ...region, ...release, week_number:region.week_number };
        return { ...region, sample:true, version:'sample', candidates:samples.historicalCandidates(region),
          elected:samples.historicalCount(region).winners };
      });
    }
    if (active && run === listRun) {
      if (!rows.some(row => row.id === initial.value)) initial.value = rows[0]?.id ?? '';
      entries.value = rows; listError.value = false; ready.value = true;
    }
  } catch { if (active && run === listRun && !ready.value) listError.value = true; }
}
async function fetchReplay(entry) {
  if (entry.sample) return { replay:samples.historicalReplay(entry), version:entry.version };
  if (trial) {
    const key = trial.releaseKey(entry.id);
    return { replay:trial.releasedReplay(entry.id), version:localVersions.get(key) ?? clearedAt };
  }
  const result = await client.from('season_vote_releases').select('replay,released_at').eq('region_id',entry.id).single();
  if (result.error) throw result.error;
  return { replay:result.data.replay, version:result.data.released_at };
}

watch(() => week.value?.number, () => expanded.value.clear());
watch(() => route.query.view, () => { if (ready.value) refresh(); });
function visibility() { if (!document.hidden) refresh(); }
function onStorage(event) {
  if (!event.key || event.key.startsWith('cbr.voting.reveal.v1.')) {
    localRevision++;
    if (event.key) localVersions.set(event.key, localRevision);
    else { clearedAt = localRevision; localVersions.clear(); }
    refresh();
  }
}
onMounted(async () => {
  if (isTrial.value) {
    samples = await import('../components/voting/s5TrialSamples.js');
    if (!active) return;
  }
  if (import.meta.env.DEV && import.meta.env.VITE_VOTING_REQUIRE_AUTH !== 'true'
    && ['localhost','127.0.0.1','[::1]'].includes(location.hostname) && isTrial.value) {
    trial = await import('../components/voting/localTrial.js');
    if (!active) return;
    window.addEventListener('storage', onStorage);
  } else {
    client = getSupabaseClient();
    poll = setInterval(visibility, 60000);
  }
  document.addEventListener('visibilitychange', visibility);
  refresh();
});
onBeforeUnmount(() => { active = false; clearInterval(poll); window.removeEventListener('storage', onStorage); document.removeEventListener('visibilitychange', visibility); });
</script>
<style scoped>
.voting-hub h1 { margin-block:0 1.4rem; }
.results-controls { display:flex; align-items:end; flex-wrap:wrap; gap:.75rem 1rem; margin-block:1rem; }
.results-controls label { flex:1 1 14rem; max-width:25rem; }
.results-view { display:inline-flex; border:1px solid var(--panel-border-color); border-radius:8px; }
.results-view button { border:0; border-radius:7px; padding-inline:.9rem; }
.results-view button[aria-pressed="true"] { background:var(--accent-color); color:#171717; }
.results-view button:focus-visible { outline-offset:-3px; }
.week-replay summary { width:fit-content; color:var(--field-label-color); font-weight:700; }
.week-replay summary:focus-visible { outline:3px solid var(--field-label-color); outline-offset:3px; }
.week-replay[open] > summary { margin-block-end:.5rem; }
</style>
