<template>
  <div class="supporter-page voting-ui voting-hub">
    <AlbumsNav compact label="Voting navigation" :archive="backLink" />
    <header class="vote-heading" :class="{ 'vote-banner': !route.query.region }">
      <div>
        <VotingSeasonNav />
        <h1>Voting Results</h1>
        <p v-if="ready && entries.length">{{ entries.length }} {{ entries.length === 1 ? 'region' : 'regions' }} · {{ totalWinners }} elected<template v-if="weeks.length"> · {{ weeks.length }} {{ weeks.length === 1 ? 'week' : 'weeks' }}</template></p>
      </div>
      <div class="supporter-actions" :class="{ 'banner-actions': browsingResults }">
        <router-link v-if="backLink.to.split('?')[0] !== frontmatter.votingBase" class="supporter-button" :to="ballotLink">
          {{ frontmatter.votingArchived ? 'My ballots' : 'Go to ballot' }}
        </router-link>
        <button v-if="entries.length > 1" type="button" :class="{ 'supporter-primary': browsingResults }" @click="randomReplay">
          <svg v-if="browsingResults" width="18" height="18" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
            <path d="M2 10h7c13 0 15 24 26 24h2v-7l10 10-10 10v-7h-2C20 40 19 16 9 16H2zm0 24h7q4 0 9-7l4 5q-6 8-13 8H2zm24-18q4-6 10-6h1V3l10 10-10 10v-7h-1q-3 0-6 5z"/>
          </svg>
          Random replay
        </button>
      </div>
    </header>
    <p v-if="listError" role="alert">Couldn’t load released results. <button @click="refresh">Retry</button></p>
    <p v-else-if="!ready" role="status">Loading results…</p>
    <template v-else-if="entries.length">
      <div class="vote-row hub-nav" :class="{ 'results-nav': browsingResults }">
        <div class="vote-tabs" role="group" aria-label="Results view">
          <button type="button" :aria-pressed="!week && !map" @click="showRegion"><ReaderIcon name="list"/>By Region</button>
          <button v-if="weeks.length" type="button" :aria-pressed="!!week" @click="showWeek"><ReaderIcon name="calendar"/>By Week</button>
          <button v-if="progress" type="button" :aria-pressed="map" @click="showMap"><ReaderIcon name="map"/>Lineup Map</button>
        </div>
        <label v-if="week" class="switcher">
          <select aria-label="Voting week" :value="week.number" @change="chooseWeek($event.target.value)">
            <option v-for="group in weeks" :key="group.number" :value="group.number">Week {{ group.number }} · {{ group.name }}</option>
          </select>
        </label>
        <label v-else-if="selected && !map" class="switcher">
          <select aria-label="Released region" :value="selected.id" @change="chooseRegion($event.target.value)">
            <option v-for="row in results" :key="row.id" :value="row.id">{{ row.number }} · {{ row.name }}</option>
          </select>
        </label>
        <button v-else-if="!map && recent" type="button" class="recent" @click="chooseRegion(recent.id)">Last viewed · {{ recent.name }}</button>
      </div>
      <FinalVotingMap v-if="map" :key="mapVersion" :progress="progress" :entries="results" :art="art"
        :selected="route.query.pin" :initial-zoom="mapZoom" @zoom="mapZoom = $event" @pick="change({pin:$event || undefined})" @watch="chooseRegion" />
      <VotingWeekOverview v-else-if="week" :key="week.number" :week="week.number" :name="week.name" :regions="week.regions" :outcomes="weekOutcomes"
        :replay-id="route.query.replay" @replay="toggleWeekReplay" results released>
        <template #region-replay="{ region }">
          <VotingHubReplay :entry="region" :fetch-replay="fetchReplay" embedded />
        </template>
      </VotingWeekOverview>
      <section v-else-if="route.query.region" id="released-region" class="vote-target" tabindex="-1" aria-label="Regional replay">
        <div class="vote-row region-nav">
          <button type="button" @click="closeRegion">← {{ route.query.mode === 'map' ? 'Back to map' : 'All results' }}</button>
          <div v-if="selected" class="vote-row">
            <button type="button" class="vote-icon" :disabled="position <= 0" aria-label="Previous region" @click="chooseRegion(sequence[position-1].id)"><ReaderIcon name="left"/></button>
            <span>{{ position + 1 }} / {{ sequence.length }}</span>
            <button type="button" class="vote-icon" :disabled="position >= sequence.length-1" aria-label="Next region" @click="chooseRegion(sequence[position+1].id)"><ReaderIcon name="right"/></button>
          </div>
        </div>
        <VotingHubReplay v-if="selected" :entry="selected" :fetch-replay="fetchReplay" />
        <p v-else class="supporter-panel">This region has no released replay.</p>
      </section>
      <VotingResultsBrowser v-else :entries="results" :rows="filtered" :query="route.query" :weeks="weeks" :art="art"
        @watch="chooseRegion" @change="change" />
    </template>
    <p v-else class="supporter-panel">Results will appear here as each region is released.</p>
  </div>
</template>
<script setup>
import VotingSeasonNav from '../components/voting/VotingSeasonNav.vue';
import { electionArt } from '../components/voting/votingArtwork.js';
import { filterResults, resultEntries, resultsPerPage } from '../components/voting/votingResults.mjs';
import { releasedVoteBreakdown } from '../../../shared/seasonVoteReveal.mjs';
import VotingResultsBrowser from '../components/voting/VotingResultsBrowser.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { computed, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { usePageFrontmatter } from 'vuepress/client';
import { useRoute, useRouter } from 'vue-router';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import { archivedVotingBackLink } from '../../../shared/votingSeasons.mjs';
import FinalVotingMap from '../components/voting/FinalVotingMap.vue';
import { releasedVotingWeeks } from '../../../shared/seasonVoting.mjs';
import { lineupProgress } from '../../../shared/seasonVoteFinalMap.mjs';
import VotingHubReplay from '../components/voting/VotingHubReplay.vue';
import VotingWeekOverview from '../components/voting/VotingWeekOverview.vue';
import { safeSessionStorage } from '../browserStorage.mjs';
import { getSupabaseClient } from '../supabaseClient.js';
import '../components/supporters/supporterPages.css';
import '../components/voting/voting.css';
const frontmatter = usePageFrontmatter(), route = useRoute(), router = useRouter();
const origin = ref('');
const backLink = computed(() => {
  const { votingArchived, votingBase, seasonNumber } = frontmatter.value;
  return votingArchived ? archivedVotingBackLink(seasonNumber, origin.value) : { to: votingBase, label: 'Back to voting' };
});
const votingState = computed(() => frontmatter.value.votingArchived ? { cbrVotingOrigin: backLink.value.to } : undefined);
const entries = shallowRef([]), ready = ref(false), listError = ref(false);
const art = computed(() => electionArt(frontmatter.value.election));
const totalWinners = computed(() => entries.value.reduce((n,row) => n + row.elected.length,0));
const ballotLink = computed(() => ({ path:frontmatter.value.votingBase, query:{ week:route.query.week || (selected.value && String(selected.value.week_number)) } }));
const last = ref(''), mapZoom = ref(1);
const recent = computed(() => results.value.find(row => row.id === last.value));
const recentKey = () => 'cbr.voting.last.' + frontmatter.value.election + '.' + (route.query.view === 'archive' ? 'archive' : 'released');
const isTrial = computed(() => frontmatter.value.election === 's5-trial');
const groups = computed(() => releasedVotingWeeks(entries.value, art.value?.schedule));
const results = computed(() => resultEntries(entries.value, groups.value));
const weeks = computed(() => releasedVotingWeeks(results.value, art.value?.schedule));
const selected = computed(() => results.value.find(row => row.id === route.query.region));
const week = computed(() => route.query.region ? undefined : weeks.value.find(group => String(group.number) === route.query.week));
const filtered = computed(() => filterResults(results.value, route.query.q, route.query.filter, route.query.sort));
const sequence = computed(() => !route.query.mode && filtered.value.some(r => r.id === selected.value?.id) ? filtered.value : results.value);
const position = computed(() => sequence.value.findIndex(r => r.id === selected.value?.id));
const weekOutcomes = computed(() => Object.fromEntries((week.value?.regions ?? []).map(region => {
  const winners = (region.elected ?? []).filter(id => region.candidates?.[id - 1]);
  let status = '';
  if (!winners.length) status = 'No winner released';
  else if (winners.length < region.seats) status = winners.length + ' of ' + region.seats + ' seats decided';
  return [region.id, { winners, status, results:region.results, total:region.total }];
})));
const progress = computed(() => art.value?.world ? lineupProgress(entries.value, frontmatter.value.election, art.value.schedule) : null);
const map = computed(() => !!progress.value && !week.value && !route.query.region && route.query.mode === 'map');
const browsingResults = computed(() => !route.query.region && !map.value);
const mapVersion = computed(() => JSON.stringify(entries.value.map(row => [row.id,row.version,row.accepting_votes])));
const localVersions = new Map();
let localRevision = 0, clearedAt = 0;
let samples, client, trial, poll, active = true, listRun = 0;

function navigate(updates, replace = false) {
  const target = { path:route.path, query:{ ...route.query, ...updates }, state:votingState.value };
  return replace ? router.replace(target) : router.push(target);
}
async function change(updates, page = false) {
  await navigate(updates, !page);
  if (page) document.querySelector('.result-list')?.scrollIntoView({ block:'start' });
}
async function chooseRegion(id) {
  if (!id) return;
  await navigate({ week:undefined, region:id, replay:undefined }, !!route.query.region);
  await nextTick();
  const target = document.getElementById('released-region');
  target?.focus({ preventScroll:true });
  target?.scrollIntoView({ block:'start' });
}
function chooseWeek(number) {
  navigate({ region:undefined, week:String(number), replay:undefined, mode:undefined });
}
function showWeek() {
  if (!week.value) chooseWeek((selected.value ?? recent.value)?.week_number ?? weeks.value[0].number);
}
function showRegion() {
  if (week.value) {
    const id = route.query.replay || week.value.regions.find(r => r.id === last.value)?.id;
    if (id) return chooseRegion(id);
  }
  navigate({ week:undefined, region:undefined, mode:undefined, replay:undefined });
}
function showMap() {
  const id = selected.value?.elected[0];
  navigate({ week:undefined, region:undefined, mode:'map', replay:undefined, pin:id ? selected.value.number + '-' + id : route.query.pin });
}
async function closeRegion() {
  const id = selected.value?.id;
  const index = filtered.value.findIndex(r => r.id === id);
  await navigate({ region:undefined, page:index < 0 || route.query.mode ? route.query.page : String(Math.floor(index / resultsPerPage) + 1) });
  await nextTick();
  const row = document.getElementById('row-'+id);
  if (map.value) document.querySelector('.map-viewport')?.scrollIntoView({ block:'nearest' });
  row?.scrollIntoView({ block:'center' });
  row?.querySelector('button')?.focus({ preventScroll:true });
}
function randomReplay() {
  const source = week.value?.regions || (!map.value && filtered.value.length > 1 ? filtered.value : results.value);
  const pool = source.filter(r => r.id !== selected.value?.id && r.id !== route.query.replay);
  if (!pool.length) return;
  const region = pool[Math.floor(Math.random() * pool.length)];
  if (week.value) toggleWeekReplay(region.id);
  else chooseRegion(region.id);
}
function toggleWeekReplay(id) {
  navigate({ replay:id || undefined }, true);
}
watch(() => selected.value?.id || week.value?.regions.find(r => r.id === route.query.replay)?.id, async id => {
  if (!id) return;
  last.value = id;
  safeSessionStorage.setItem(recentKey(), id);
  await nextTick();
  if (route.query.replay === id) {
    const panel = document.getElementById('week-replay-'+id);
    panel?.scrollIntoView({ block:'start' });
    panel?.querySelector('.play')?.focus({ preventScroll:true });
  }
});
async function refresh() {
  const run = ++listRun;
  try {
    let rows;
    if (samples && route.query.view === 'archive') rows = [];
    else if (trial) rows = trial.regions.flatMap(region => {
      const key = trial.releaseKey(region.id);
      const release = trial.releasedReplay(region.id);
      if (!release || release.samples) return [];
      return [{ ...region, candidates:release.candidates, elected:release.frames?.at(-1)?.elected, breakdown:releasedVoteBreakdown(release), version:localVersions.get(key) ?? clearedAt }];
    });
    else {
      const result = await client.from('season_vote_releases')
        .select('region_id,released_at,samples:replay->samples,candidates:replay->candidates,total:replay->total,breakdown:replay->breakdown,elected:replay->frames->-1->elected,region:season_vote_regions!inner(number,name,seats,election,week_number,accepting_votes,week:season_vote_weeks!season_vote_region_week(name))')
        .eq('region.election', frontmatter.value.election).order('released_at', { ascending:false });
      if (result.error && (!samples || ready.value)) throw result.error;
      rows = (result.data ?? []).filter(r => !samples || !r.samples)
        .map(r => ({ ...r.region, id:r.region_id, version:r.released_at, candidates:r.candidates, total:r.total, breakdown:r.breakdown, elected:r.elected }));
    }
    if (samples) {
      const released = new Map(rows.map(row => [row.id,row]));
      rows = samples.regions.map(region => {
        const release = released.get(region.id);
        if (release) return { ...region, ...release, week_number:region.week_number };
        const breakdown = samples.historicalCount(region);
        return { ...region, breakdown, sample:true, version:'sample', candidates:samples.historicalCandidates(region),
          elected:breakdown.winners };
      });
    }
    if (active && run === listRun) {
      const previous = new Map(entries.value.map(row => [row.id,row]));
      for (const row of rows) {
        const old = previous.get(row.id);
        if (!row.breakdown && old?.version === row.version && !old?.sample) row.breakdown = old?.breakdown;
        row.elected = (row.elected ?? []).filter(id => row.candidates?.[id-1]);
      }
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
  const { replay, released_at:version } = result.data;
  // Older public releases have only frames. Backfill the browser as a
  // reader opens them without downloading the entire season's replays.
  if (active && !entry.breakdown && replay?.regionId === entry.id && version === entry.version) {
    const breakdown = releasedVoteBreakdown(replay);
    entries.value = entries.value.map(row => row.id === entry.id && row.version === version ? { ...row,breakdown } : row);
  }
  return { replay,version };
}

watch(() => route.query.view, () => {
  last.value = safeSessionStorage.getItem(recentKey()) || '';
  if (ready.value) refresh();
});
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
  last.value = safeSessionStorage.getItem(recentKey()) || '';
  const state = window.history.state;
  origin.value = state?.cbrVotingOrigin || state?.back || '';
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
.hub-nav,.region-nav { margin-bottom:1rem; }
@container voting (max-width:34rem) {
  .hub-nav { margin-bottom:.4rem; }
  .results-nav { margin-bottom:.8rem; }
  .hub-nav .recent { font-size:.85rem; min-height:36px; padding-block:.3rem; }
}
.switcher { width:min(100%,23rem); }
.voting-hub .recent { font-size:.9rem; background:transparent; border:0; color:var(--field-label-color); }
.voting-hub :deep(.result-list),.voting-hub :deep(.week-replay) { scroll-margin-top:calc(var(--navbar-height,4rem) + 1rem); }
.region-nav span { font-size:.9rem; color:var(--color-text-muted); font-variant-numeric:tabular-nums; }
@container voting (max-width:48rem) { .switcher { width:100%; } }
@container voting (max-width:22rem) { .region-nav { font-size:.9rem; } .region-nav button { padding-inline:.5rem; } }
</style>
