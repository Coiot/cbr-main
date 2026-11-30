<template>
  <div class="supporter-page voting-page">
    <AlbumsNav v-if="resultsPage && admin" compact label="Voting navigation" :archive="{ to: { path:$page.frontmatter.votingBase, query:weekQuery }, label: 'Back to ballot' }" />
    <header class="vote-header">
      <div><VotingSeasonNav />
        <h1>{{ resultsPage && admin ? 'Voting Results' : trial && !resultsPage ? 'Trial Ballot' : 'Regional Voting' }}</h1></div>
      <div class="supporter-actions"><router-link :to="$page.frontmatter.votingBase + 'hub/'" class="supporter-button">Voting Hub</router-link>
      <router-link v-if="admin && !resultsPage" :to="{ path:$page.frontmatter.votingBase + 'results/', query:weekQuery }" class="supporter-button">Live Results →</router-link></div>
    </header>

    <p v-if="error" role="alert">{{ error }} <button @click="load">Retry</button></p>
    <p v-else-if="!ready" role="status">Loading ballot…</p>
    <div v-else-if="resultsPage && !admin" class="supporter-panel">
      <p>Only Coiot can view results.</p>
      <button v-if="!user" @click="signIn">Sign in</button>
    </div>
    <template v-else-if="regions.length">
      <div class="vote-toolbar">
        <div v-if="selectableWeeks.length" class="region-picker"><label for="vote-week">Voting Week</label>
          <select id="vote-week" :value="week" :disabled="saving" @change="changeWeek(Number($event.target.value))">
            <option v-for="group in selectableWeeks" :key="group.week_number" :value="group.week_number">Week {{ group.week_number }} · {{ group.name }}</option>
          </select>
        </div>
        <div v-if="deadline" class="week-deadline">
          <strong>{{ expired ? 'Voting closed' : 'Voting deadline' }}</strong>
          <time :datetime="group.closes_at">{{ deadline.local }} (your time)</time>
          <time :datetime="group.closes_at">{{ deadline.utc }}</time>
        </div>
        <div v-if="resultsPage && trial" class="region-picker">
          <label for="vote-source">Results</label>
          <select id="vote-source" v-model="resultSource">
            <option value="archive">Season 5 Results</option>
            <option value="live">Live Trial Votes</option>
          </select>
        </div>
        <div v-if="!resultsPage && !reviewing && region" class="region-picker"><label for="vote-region">Region</label>
          <select id="vote-region" v-model="selected" :disabled="saving" @change="notice = ''">
            <option v-for="entry in weekRegions" :key="entry.id" :value="entry.id">
              {{ entry.number }} · {{ entry.name }}{{ saved[entry.id]?.length === 0 ? ' · Skipped' : saved[entry.id] ? ' ✓' : '' }}
            </option>
          </select>
        </div>
        <span v-if="!resultsPage && user && !reviewing && region" class="supporter-muted">{{ votedRegions }} of {{ weekRegions.length }} regions reviewed</span>
        <button v-if="weekComplete && !resultsPage && !reviewing && !changed" type="button" :disabled="saving" @click="openReview">Review week</button>
      </div>
      <div v-if="resultsPage" class="week-results">
        <VotingWeekOverview v-if="weekRegions.length" :trial="trial" :name="group.name" :key="week" :week="week" :regions="weekRegions" :outcomes="outcomes" results />
        <VotingResults v-for="entry in weekRegions" :key="entry.id + user.id + resultSource" :historical="trial && resultSource === 'archive'" :preview="preview" :client="client" :region="entry" @outcome="outcomes[entry.id] = $event" />
      </div>
      <template v-else-if="reviewing">
        <p v-if="expired && !submitted" role="status">The deadline for this week has passed.</p>
        <VotingWeekOverview :key="week" :name="group.name" :trial="trial" :week="week" :regions="weekRegions" :rankings="saved"
          :readonly="readOnly || saving" :cast="submitted" @edit="openBallot" />
        <div v-if="!readOnly" class="supporter-actions">
          <BallotButton class="supporter-primary" :reason="saving ? 'Submitting your ballot…' : ''" @activate="requestCast">Cast Week {{ week }} Ballot</BallotButton>
          <span>Your rankings are final once cast.</span>
        </div>
        <dialog v-if="!readOnly" ref="blankWarning" class="supporter-panel blank-warning"
          aria-labelledby="blank-title" aria-describedby="blank-description">
          <h2 id="blank-title">Cast with {{ blankRegions.length === 1 ? 'a Blank Region' : 'Blank Regions' }}?</h2>
          <p id="blank-description">You’re leaving {{ blankRegions.length === 1 ? 'this region' : 'these regions' }} blank. Once cast, your entire week’s ballot is final.</p>
          <ul><li v-for="entry in blankRegions" :key="entry.id">{{ entry.name }}</li></ul>
          <div class="supporter-actions">
            <button type="button" autofocus @click="blankWarning.close()">Back to review</button>
            <button type="button" class="supporter-primary" @click="confirmBlankCast">Cast ballot</button>
          </div>
        </dialog>
        <p v-if="notice" role="status">{{ notice }}</p>
      </template>
      <template v-else-if="region">
        <div class="ballot-grid">
          <div class="candidate-column">
            <section class="supporter-panel" aria-labelledby="candidate-title">
              <h2 id="candidate-title" tabindex="-1">{{ region.name }}</h2>
              <p class="supporter-muted candidate-summary">{{ region.seats === 1 ? 'One Slot' : region.seats + ' Slots' }}. {{ region.candidates.length }} {{ region.candidates.length === 1 ? 'candidate' : 'candidates' }}</p>
              <BallotChoices :items="available" :candidates="region.candidates" :locked-reason="lockedReason" :dragging="dragging"
                @drag="dragging = $event" @transfer="add" />
            </section>
            <BallotRegionMap :region="region" :ranking="ranking" />
          </div>
          <section class="supporter-panel" aria-labelledby="ranking-title">
            <h2 id="ranking-title">Your Ranking</h2>
            <p class="supporter-muted">Rank every candidate, favourite first. <span class="rank-count">{{ ranking.length }} / {{ region.candidates.length }}</span></p>
            <BallotChoices ranked :items="ranking" :candidates="region.candidates" :locked-reason="lockedReason" :dragging="dragging"
              @drag="dragging = $event" @update:items="update" @transfer="update(ranking.filter(id => id !== $event))" />
            <div class="supporter-actions" aria-live="polite">
              <button v-if="!user" class="supporter-primary" @click="signIn">Sign in to vote</button>
              <BallotButton v-else-if="region.accepting_votes" class="supporter-primary" :reason="submitReason" @activate="submit">
                {{ saved[region.id]?.length && !changed ? 'Ranking ready ✓' : 'Save ranking' }}
              </BallotButton>
              <span v-else>Voting closed</span>
              <button v-if="user && !readOnly" type="button" :disabled="saving" @click="saveRegion([])">Skip region</button>
              <button v-if="saved[region.id]?.length && !changed && nextRegion" @click="selected = nextRegion.id; notice = ''">Next region →</button>
            </div>
            <p v-if="notice" role="status">{{ notice }}</p>
          </section>
        </div>
      </template>
      <p v-else>Voting is closed.</p>
    </template>
    <p v-else>No regions are available.</p>
  </div>
</template>

<script setup>
import VotingSeasonNav from '../components/voting/VotingSeasonNav.vue';
import { computed, markRaw, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePageFrontmatter } from 'vuepress/client';
import AlbumsNav from '../components/albums/AlbumsNav.vue';
import { completeRanking } from '../../../shared/seasonVoting.mjs';
import BallotButton from '../components/voting/BallotButton.vue';
import BallotRegionMap from '../components/voting/BallotRegionMap.vue';
import BallotChoices from '../components/voting/BallotChoices.vue';
import VotingWeekOverview from '../components/voting/VotingWeekOverview.vue';
import VotingResults from '../components/voting/VotingResults.vue';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { getSupabaseClient } from '../supabaseClient.js';
import '../components/supporters/supporterPages.css';

const frontmatter = usePageFrontmatter();
const resultsPage = computed(() => frontmatter.value.results === true);
const client = shallowRef(null), user = shallowRef(null);
const regions = shallowRef([]), preferred = ref(''), saved = ref({}), drafts = ref({});
const ready = ref(false), admin = ref(false), saving = ref(false), error = ref(''), notice = ref('');
const route = useRoute(), router = useRouter();
const trial = computed(() => frontmatter.value.election === 's5-trial');
const preview = shallowRef(null), dragging = ref(false);
const schedule = ref([]), castWeeks = ref([]), historyWeeks = ref([]);
const selectableWeeks = computed(() => schedule.value.filter(w =>
  preview.value || (resultsPage.value && admin.value) || w.active || historyWeeks.value.includes(w.week_number)));
const group = computed(() => selectableWeeks.value.find(w => w.week_number === Number(route.query.week))
  ?? selectableWeeks.value.find(w => w.active) ?? selectableWeeks.value.at(-1));
const week = computed(() => group.value?.week_number);
const weekQuery = computed(() => week.value ? { week:String(week.value) } : {});
const weekRegions = computed(() => regions.value.filter(r => r.week_number === week.value));
const blankWarning = ref(null);
const blankRegions = computed(() => weekRegions.value.filter(r => saved.value[r.id]?.length === 0));
watch(week, () => { preferred.value = ''; blankWarning.value?.close(); });
const expired = ref(false);
watch(() => group.value?.closes_at, (value, _, cleanup) => {
  let timer;
  function check() {
    const remaining = Date.parse(value) - Date.now();
    expired.value = remaining <= 0;
    if (remaining > 0) timer = setTimeout(check, Math.min(remaining, 2147483647));
  }
  check();
  cleanup(() => clearTimeout(timer));
}, { immediate:true, flush:'sync' });
const deadline = computed(() => {
  if (!group.value?.closes_at) return null;
  const date = new Date(group.value.closes_at);
  const options = { year:'numeric', month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short' };
  return {
    local:date.toLocaleString(undefined, options),
    utc:date.toLocaleString(undefined, { ...options, timeZone:'UTC' }),
  };
});
function unfinished(region) {
  const savedRanking = saved.value[region.id], draft = drafts.value[region.id];
  return !savedRanking || (draft && JSON.stringify(draft) !== JSON.stringify(savedRanking));
}
const votedRegions = computed(() => weekRegions.value.filter(r => !unfinished(r)).length);
const weekComplete = computed(() => !!user.value && weekRegions.value.length > 0 && votedRegions.value === weekRegions.value.length);
const submitted = computed(() => castWeeks.value.includes(week.value));
const readOnly = computed(() => submitted.value || expired.value || !group.value || (!preview.value && !group.value.active)
  || weekRegions.value.some(r => !r.accepting_votes));
const reviewing = computed(() => !resultsPage.value && !!group.value && (readOnly.value ||
  (weekComplete.value && route.query.view !== 'ballot')));
const resultSource = ref('archive');
const outcomes = ref({});
watch([week, user, resultsPage, resultSource], () => { outcomes.value = {}; }, { flush:'sync' });

async function openReview() {
  if (!weekComplete.value || changed.value) return;
  await router.replace({ path:route.path, query:weekQuery.value });
  await nextTick();
  document.getElementById('overview-title')?.focus();
}

async function openBallot(id) {
  if (readOnly.value || saving.value) return;
  preferred.value = id;
  notice.value = '';
  await router.replace({ path:route.path, query:{ ...weekQuery.value, view:'ballot' } });
  await nextTick();
  document.getElementById('candidate-title')?.focus();
}
const region = computed(() => weekRegions.value.find(r => r.id === preferred.value) ?? weekRegions.value.find(unfinished) ?? weekRegions.value[0]);
const selected = computed({ get:() => region.value?.id, set:id => { preferred.value = id; } });
function changeWeek(number) {
  if (saving.value) return;
  notice.value = '';
  router.replace({ path:route.path, query:{ week:String(number) } });
}
const ranking = computed(() => drafts.value[selected.value] ?? saved.value[selected.value] ?? []);
const available = computed(() => (region.value?.candidates || []).map((_, i) => i+1).filter(id => !ranking.value.includes(id)));
const complete = computed(() => completeRanking(region.value, ranking.value));
const changed = computed(() => JSON.stringify(ranking.value) !== JSON.stringify(saved.value[selected.value] ?? []));
const nextRegion = computed(() => {
  const index = weekRegions.value.findIndex(item => item.id === selected.value);
  return [...weekRegions.value.slice(index + 1), ...weekRegions.value.slice(0, index)]
    .find(item => item.accepting_votes && unfinished(item));
});
const lockedReason = computed(() => {
  if (readOnly.value) return 'This ballot is read-only.';
  if (!user.value) return 'Sign in to vote, then add your candidates.';
  return saving.value ? 'Your ballot is saving. Wait a moment before making changes.' : '';
});
const submitReason = computed(() => {
  if (lockedReason.value) return lockedReason.value;
  const left = available.value.length;
  if (left === 1) return 'One candidate remains. Use + or drag that candidate into your ranking.';
  if (left) return `Rank the remaining ${left} candidates using + or drag them into your ranking.`;
  if (!complete.value) return 'Rank every candidate once before saving your ranking.';
  return changed.value ? '' : 'This ranking is saved. Review the week to cast your ballot.';
});
let subscription, generation = 0, initialized = false;

function signIn() { window.dispatchEvent(new CustomEvent('open-account-menu')); }

function draftKey(regionId) {
  return ['cbr.vote.draft', frontmatter.value.election, user.value.id, regionId].join('.');
}
function restoreBallots(entries) {
  const prepared = saved.value;
  saved.value = {};
  const previous = Object.fromEntries(entries);
  historyWeeks.value = [...new Set([...castWeeks.value,
    ...regions.value.filter(r => previous[r.id]?.length).map(r => r.week_number)])];
  for (const region of regions.value) {
    let choices = previous[region.id];
    if (user.value && !castWeeks.value.includes(region.week_number) &&
        (preview.value || schedule.value.some(w => w.week_number === region.week_number && w.active))) {
      choices = prepared[region.id] ?? choices;
      try {
        const stored = JSON.parse(localStorage.getItem(draftKey(region.id)));
        if (Array.isArray(stored)) {
          choices = stored;
          delete drafts.value[region.id];
        } else if (Array.isArray(stored?.editing)) {
          choices = stored.saved;
          drafts.value[region.id] = [...new Set(stored.editing.filter(id => Number.isInteger(id) && id > 0 && id <= region.candidates.length))];
        }
      } catch { /* Keep the in-memory ranking. */ }
    }
    if (castWeeks.value.includes(region.week_number)) delete drafts.value[region.id];
    if (Array.isArray(choices) && (choices.length === 0 || completeRanking(region, choices))) saved.value[region.id] = choices;
    else if (Array.isArray(choices) && !drafts.value[region.id] && !castWeeks.value.includes(region.week_number)) {
      drafts.value[region.id] = [...new Set(choices.filter(id => Number.isInteger(id) && id > 0 && id <= region.candidates.length))];
    }
  }
}

async function load() {
  const run = ++generation;
  saving.value = false;
  ready.value = false;
  error.value = '';
  try {
    if (preview.value) {
      schedule.value = preview.value.weeks;
      regions.value = preview.value.regions;
      castWeeks.value = schedule.value.map(w => w.week_number).filter(n => localStorage.getItem(preview.value.weekKey(n)));
      restoreBallots(regions.value.map(r => [r.id, preview.value.readRanking(r)]));
      admin.value = true;
      ready.value = true;
      return;
    }
    const db = client.value, election = frontmatter.value.election;
    const access = user.value ? await db.rpc('is_season_vote_admin') : {};
    if (run !== generation) return;
    if (access.error) throw access.error;
    admin.value = access.data === true;
    if (resultsPage.value && !admin.value) { ready.value = true; return; }
    const mine = user.value && !resultsPage.value;
    const [list, weeks, ballots, receipts] = await Promise.all([
      db.from('season_vote_regions').select('id,number,name,seats,candidates,accepting_votes,week_number').eq('election', election).order('number'),
      db.from('season_vote_weeks').select('week_number,name,active,closes_at').eq('election', election).order('week_number'),
      mine ? db.from('season_vote_ballots').select('region_id,ranking,season_vote_regions!inner(election)')
        .eq('account_id', user.value.id).eq('season_vote_regions.election', election) : {},
      mine ? db.from('season_vote_submissions').select('week_number').eq('account_id', user.value.id).eq('election', election) : {},
    ]);
    if (run !== generation) return;
    if (list.error || weeks.error || ballots.error || receipts.error) throw new Error();
    regions.value = list.data;
    schedule.value = weeks.data;
    castWeeks.value = (receipts.data ?? []).map(row => row.week_number);
    restoreBallots((ballots.data ?? []).map(row => [row.region_id, row.ranking]));
    ready.value = true;
  } catch {
    if (run === generation) error.value = 'Couldn’t load voting.';
  }
}
let castChannel;
function refreshVisibleBallot() {
  if (document.visibilityState === 'visible' && ready.value && !saving.value && !resultsPage.value) load();
}
onMounted(async () => {
  document.addEventListener('visibilitychange', refreshVisibleBallot);
  if (typeof BroadcastChannel !== 'undefined') {
    castChannel = new BroadcastChannel('cbr-weekly-ballots');
    castChannel.onmessage = ({ data }) => {
      if (data?.election === frontmatter.value.election && data.account === user.value?.id) refreshVisibleBallot();
    };
  }
  if (import.meta.env.DEV && import.meta.env.VITE_VOTING_REQUIRE_AUTH !== 'true'
      && ['localhost','127.0.0.1','[::1]'].includes(location.hostname) && frontmatter.value.election === 's5-trial') {
    const run = generation;
    const trial = await import('../components/voting/localTrial.js');
    if (run !== generation) return;
    preview.value = trial;
    user.value = { id:'local-trial' };
    load();
    return;
  }
  client.value = markRaw(getSupabaseClient());
  subscription = subscribeAccountAuth(client.value, session => {
    const next = session?.user || null;
    if (initialized && next?.id === user.value?.id) return;
    initialized = true;
    preferred.value = '';
    user.value = next;
    saved.value = {}; drafts.value = {}; admin.value = false; saving.value = false; notice.value = '';
    load();
  });
});
watch(resultsPage, () => { if (initialized || preview.value) load(); });
onBeforeUnmount(() => {
  generation++;
  subscription?.unsubscribe();
  castChannel?.close();
  document.removeEventListener('visibilitychange', refreshVisibleBallot);
});

function update(next) {
  if (lockedReason.value) return;
  const id = selected.value;
  preferred.value = id;
  drafts.value[id] = next;
  try {
    localStorage.setItem(draftKey(id), JSON.stringify({ saved:saved.value[id] ?? null, editing:next }));
  } catch { /* Continue editing in memory. */ }
  notice.value = '';
}
function add(id) { if (!ranking.value.includes(id)) update([...ranking.value, id]); }
function submit() {
  if (!submitReason.value) saveRegion([...ranking.value]);
}
async function saveRegion(choices) {
  if (lockedReason.value) return;
  const id = selected.value;
  preferred.value = id;
  try { localStorage.setItem(draftKey(id), JSON.stringify(choices)); } catch { /* A draft can stay in memory. */ }
  saved.value[id] = choices;
  delete drafts.value[id];
  if (weekComplete.value) await openReview();
  else if (nextRegion.value) selected.value = nextRegion.value.id;
}
function requestCast() {
  if (blankRegions.value.length) blankWarning.value?.showModal();
  else castWeek();
}
function confirmBlankCast() {
  blankWarning.value.close();
  castWeek();
}
async function castWeek() {
  if (!reviewing.value || readOnly.value || !weekComplete.value || saving.value) return;
  const run = generation, number = week.value, entries = weekRegions.value;
  const rankings = Object.fromEntries(entries.map(r => [r.id, saved.value[r.id]]));
  saving.value = true;
  notice.value = '';
  try {
    if (preview.value) preview.value.cast(number, rankings);
    else {
      const { error } = await client.value.rpc('cast_season_vote_week', {
        p_election:frontmatter.value.election, p_week:number, p_rankings:rankings,
      });
      if (error) throw error;
    }
    if (run !== generation) return;
    castWeeks.value = [...castWeeks.value, number];
    historyWeeks.value = [...historyWeeks.value, number];
    for (const r of entries) {
      try { localStorage.removeItem(draftKey(r.id)); } catch { /* The submitted ballot takes precedence. */ }
      delete drafts.value[r.id];
    }
    notice.value = 'Your ballot has been cast.';
    castChannel?.postMessage({ election:frontmatter.value.election, account:user.value.id });
  } catch (err) {
    if (run !== generation) return;
    notice.value = err.code === '23505' ? 'Your ballot has already been cast.' :
      ['P0001','42501'].includes(err.code) ? err.message : 'Couldn’t confirm submission. Check your ballot before trying again.';
    saving.value = false;
    await load();
  } finally { if (run === generation) saving.value = false; }
}

</script>

<style scoped>
.blank-warning { width:min(28rem, calc(100% - 2rem)); max-height:85dvh; color:var(--panel-text-color); }
.blank-warning::backdrop { background:#000a; }
.blank-warning ul { padding-inline-start:1.3rem; }
.blank-warning .supporter-actions { margin-bottom:0; }
.vote-header, .vote-toolbar { display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; }
.vote-toolbar { margin:1rem 0; align-items:end; }
.rank-count { margin-inline-start:.5rem; font-weight:700; white-space:nowrap; }
.week-deadline { display:grid; font-size:.9rem; }
.week-results { display:grid; gap:1.5rem; }
.vote-toolbar { justify-content:flex-start; }
.region-picker { flex:1 1 13rem; max-width:23rem; display:grid; gap:.4rem; width:min(24rem,100%); }
.ballot-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; gap:1rem; }
.candidate-column { display:grid; gap:1rem; min-width:0; }
.candidate-summary { margin-bottom:0; }
.voting-page .supporter-panel h2 { margin:0; }
@media(max-width:700px) { .ballot-grid { grid-template-columns:minmax(0,1fr); } .candidate-column { display:contents; } .region-map { order:1; } }
</style>
