<template>
  <div class="supporter-page voting-hub">
    <AlbumsNav compact label="Voting navigation" :archive="{ to:$page.frontmatter.votingBase, label:'Back to voting' }" />
    <VotingSeasonNav />
    <h1>Voting Hub</h1>
    <p v-if="listError" role="alert">Couldn’t load released results. <button @click="refresh">Retry</button></p>
    <p v-else-if="!ready" role="status">Loading results…</p>
    <template v-else-if="entries.length">
      <FinalVotingMap v-if="progress" :key="mapVersion" :progress="progress" />
      <p v-else-if="mapError" role="alert">Couldn’t load the final map. <button @click="refresh">Retry</button></p>
      <label for="released-region">Released Results
        <select id="released-region" :value="selected?.id ?? ''" @change="choose($event.target.value)">
          <option v-if="!selected" value="" disabled>Select a region</option>
          <option v-for="entry in entries" :key="entry.id" :value="entry.id">{{ entry.number }} · {{ entry.name }}</option>
        </select>
      </label>
      <div class="supporter-panel" :class="{ 'replay-panel': selected && replay && !replayError }">
        <p v-if="!selected">This region has no released replay.</p>
        <p v-else-if="replayError" role="alert">Couldn’t load this replay. <button @click="loadReplay">Retry</button></p>
        <template v-else-if="replay">
          <VoteRevealPlayer :key="selected.id" :replay="replay" />
          <button v-if="updated" @click="loadReplay">Load updated replay</button>
        </template>
        <p v-else role="status">Loading replay…</p>
      </div>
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
import { lineupProgress } from '../../../shared/seasonVoteFinalMap.mjs';
import VoteRevealPlayer from '../components/voting/VoteRevealPlayer.vue';
import { getSupabaseClient } from '../supabaseClient.js';
import '../components/supporters/supporterPages.css';
const frontmatter = usePageFrontmatter(), route = useRoute(), router = useRouter();
const entries = shallowRef([]), ready = ref(false), replay = shallowRef(null), listError = ref(false), replayError = ref(false);
const initial = ref(''), version = ref(''), localUpdate = ref(false);
const selected = computed(() => entries.value.find(row => row.id === (route.query.region || initial.value)));
const updated = computed(() => localUpdate.value || (!trial && selected.value?.version !== version.value));
const progress = shallowRef(null), mapError = ref(false), mapVersion = ref('');
let localRevision = 0;
let samples, client, trial, poll, active = true, listRun = 0, replayRun = 0;
function choose(id) { router.push({ path:route.path, query:{ ...route.query, region:id } }); }
async function refreshLineup(rows, run) {
  if (frontmatter.value.election !== 's5-trial') {
    progress.value = null; mapVersion.value = ''; mapError.value = false;
    return;
  }
  const stamp = trial ? localRevision + '/' + (route.query.view ?? '') : JSON.stringify(rows.map(r => [r.id,r.version,r.accepting_votes]));
  if (mapVersion.value === stamp) return;
  progress.value = null; mapError.value = false;
  try {
    const sampleRows = rows.filter(row => row.sample);
    const releasedRows = rows.filter(row => !row.sample);
    let summaries = [];
    if (trial) {
      summaries = releasedRows.map(region => {
        const released = JSON.parse(localStorage.getItem(trial.releaseKey(region.id)));
        return { ...region, candidates:released?.candidates, elected:released?.frames?.at(-1)?.elected };
      });
    } else if (releasedRows.length) {
      const result = await client.from('season_vote_releases')
        .select('region_id,candidates:replay->candidates,elected:replay->frames->-1->elected,region:season_vote_regions!inner(number,name,seats,election,accepting_votes)')
        .eq('region.election', frontmatter.value.election);
      if (result.error) throw result.error;
      const publishedIds = new Set(releasedRows.map(row => row.id));
      summaries = result.data.filter(row => publishedIds.has(row.region_id)).map(row => ({ ...row.region, id:row.region_id, candidates:row.candidates, elected:row.elected }));
    }
    if (active && run === listRun) { progress.value = lineupProgress([...summaries, ...sampleRows]); mapVersion.value = stamp; }
  } catch { if (active && run === listRun) mapError.value = true; }
}
async function refresh() {
  const run = ++listRun;
  try {
    let rows;
    if (samples && route.query.view === 'archive') rows = [];
    else if (trial) rows = trial.regions.filter(r => {
      const release = JSON.parse(localStorage.getItem(trial.releaseKey(r.id)));
      return release && !release.samples;
    });
    else {
      const result = await client.from('season_vote_releases')
        .select('region_id,released_at,samples:replay->samples,region:season_vote_regions!inner(number,name,election,accepting_votes)')
        .eq('region.election', frontmatter.value.election).order('released_at', { ascending:false });
      if (result.error && (!samples || ready.value)) throw result.error;
      rows = (result.data ?? []).filter(r => !samples || !r.samples).map(r => ({ ...r.region, id:r.region_id, version:r.released_at }));
    }
    if (samples) {
      const released = new Map(rows.map(row => [row.id,row]));
      rows = samples.regions.map(region => released.get(region.id) ?? {
        ...region, sample:true, version:'sample', elected:samples.historicalCount(region).winners,
      });
    }
    if (active && run === listRun) {
      if (!rows.some(row => row.id === initial.value)) initial.value = rows[0]?.id ?? '';
      entries.value = rows; listError.value = false; ready.value = true;
      await refreshLineup(rows, run);
    }
  } catch { if (active && run === listRun && !ready.value) listError.value = true; }
}
async function loadReplay() {
  const run = ++replayRun, id = selected.value?.id;
  replayError.value = false; replay.value = null; localUpdate.value = false;
  if (!id) return;
  try {
    let value, stamp;
    if (selected.value.sample) {
      value = samples.historicalReplay(selected.value);
      stamp = selected.value.version;
    } else if (trial) value = JSON.parse(localStorage.getItem(trial.releaseKey(id)));
    else {
      const result = await client.from('season_vote_releases').select('replay,released_at').eq('region_id',id).single();
      if (result.error) throw result.error;
      value = result.data.replay; stamp = result.data.released_at;
    }
    if (value?.version !== 1 || value.regionId !== id) throw new Error();
    if (active && run === replayRun) { version.value = stamp; replay.value = value; }
  } catch { if (active && run === replayRun) replayError.value = true; }
}
watch([() => selected.value?.id, () => selected.value?.sample], loadReplay);
watch(() => route.query.view, () => { if (ready.value) refresh(); });
function visibility() { if (!document.hidden) refresh(); }
function onStorage(event) {
  if (!event.key || event.key.startsWith('cbr.voting.reveal.v1.')) {
    localRevision++;
    refresh();
    if (replay.value && selected.value && event.key === trial.releaseKey(selected.value.id)) localUpdate.value = true;
  }
}
onMounted(async () => {
  if (frontmatter.value.election === 's5-trial') {
    samples = await import('../components/voting/s5TrialSamples.js');
    if (!active) return;
  }
  if (import.meta.env.DEV && import.meta.env.VITE_VOTING_REQUIRE_AUTH !== 'true'
    && ['localhost','127.0.0.1','[::1]'].includes(location.hostname) && frontmatter.value.election === 's5-trial') {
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
.voting-hub > label { max-width:25rem; margin-bottom:1rem; }
.voting-hub h1 { margin-top:0; }
.voting-hub .replay-panel {
  --replay-panel-padding: 1rem;
  padding: var(--replay-panel-padding);
  border-block-start: 1px solid var(--panel-border-color);
  border-radius: 3px;
}
.replay-panel > button { margin-block-start: calc(var(--replay-panel-padding) + .75rem); }
</style>
