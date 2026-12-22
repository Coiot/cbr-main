<template>
  <div class="supporter-page voting-page voting-ui">
    <AlbumsNav v-if="resultsPage && admin && (!$page.frontmatter.votingArchived || preview)" compact label="Voting navigation"
      :archive="{ to:{ path:$page.frontmatter.votingBase, query:preview ? { ...weekQuery, trial:'1' } : weekQuery }, label:preview ? 'Trial ballot' : 'Back to ballot' }" />
    <AlbumsNav v-else-if="!resultsPage" compact label="Voting navigation" :archive="backLink" />
    <header v-if="archivedBallot" class="vote-heading vote-banner ballot-banner">
      <div><VotingSeasonNav /><h1>Regional Voting</h1>
        <p>Voting has closed. Explore the final lineup and replay each region’s vote.</p>
      </div>
      <div class="supporter-actions banner-actions">
        <router-link :to="archiveResults" class="supporter-button supporter-primary">View results <ReaderIcon name="next" :size="18" /></router-link>
        <router-link v-if="art" :to="{path:archiveResults.path,query:{view:'archive',mode:'map'}}" class="supporter-button"><ReaderIcon name="map" :size="18" /> Lineup map</router-link>
      </div>
    </header>
    <header v-else class="vote-heading" :class="{ 'ballot-heading': !resultsPage }">
      <div><VotingSeasonNav :admin="admin" />
        <h1>{{ resultsPage && admin ? 'Results Dashboard' : !resultsPage && (preview || databaseTrial) ? 'Trial Ballot' : 'Regional Voting' }}</h1>
        <p v-if="preview && !resultsPage">This practice ballot saves on this device only</p>
        <p v-else-if="databaseTrial && !resultsPage">Practice ballot on local Supabase</p>
      </div>
      <div class="supporter-actions">
        <router-link :to="{ path:$page.frontmatter.votingBase + 'hub/', query:historicalResults && resultsPage ? {view:'archive',week:weekQuery.week} : {} }" class="supporter-button">Voting Results</router-link>
        <router-link v-if="admin && !resultsPage" :to="{ path:$page.frontmatter.votingBase + 'results/', query:weekQuery }" class="supporter-button">Results dashboard</router-link>
      </div>
    </header>
    <details v-if="archivedBallot || !resultsPage" class="vote-help" :class="{ 'archive-guide': archivedBallot }">
      <summary><ReaderIcon v-if="archivedBallot" name="book" /> How voting works <ReaderIcon v-if="archivedBallot" name="right" :size="17" /></summary>
      <ol>
        <li>Rank every candidate in a region, favourite first, or skip that region.</li>
        <li>Save each ranking on this device. Review the week before casting your final ballot.</li>
        <li>Each ballot counts for its highest remaining choice. When a candidate drops out, the vote moves to the next choice.</li>
        <li>In a two-seat region, the votes are counted again without the first winner.</li>
      </ol>
      <p v-if="!archivedBallot && !preview">You can cast one ballot per week, starting 24 hours after verifying your email.</p>
    </details>

    <template v-if="archivedBallot">
      <section class="supporter-panel ballot-history" aria-labelledby="ballot-history-title">
        <h2 id="ballot-history-title">My ballots</h2>
        <p v-if="!ready && !error" role="status">Loading ballot history…</p>
        <p v-else-if="error" role="alert">{{ error }} <button @click="load">Retry</button></p>
        <template v-else-if="!user">
          <p>Sign in with the account you used to vote to compare your choices with the winners.</p>
          <button type="button" @click="signIn">Sign in to view ballots</button>
        </template>
        <p v-else-if="!weekRegions.length">You have no cast ballots on record for this season.</p>
        <label v-else for="past-week">Cast ballots by week
          <select id="past-week" :value="week" @change="changeWeek(Number($event.target.value))">
            <option v-for="item in selectableWeeks" :key="item.week_number" :value="item.week_number">Week {{ item.week_number }}, {{ item.name }}</option>
          </select>
        </label>
      </section>
      <VotingWeekOverview v-if="user && ready && !error && weekRegions.length" :key="week" :name="group.name" :week="week"
        :regions="weekRegions" :rankings="saved" :elections="elections" :receipt="receipt" readonly cast />
    </template>
    <p v-else-if="error" role="alert">{{ error }} <button @click="load">Retry</button></p>
    <p v-else-if="!ready" role="status">Loading ballot…</p>
    <div v-else-if="(resultsPage || $page.frontmatter.votingAdminOnly) && !admin" class="supporter-panel">
      <p>This dashboard is for voting administrators. Published results are available on the Voting Results page.</p>
      <button v-if="!user" @click="signIn">Sign in</button>
    </div>
    <template v-else-if="regions.length">
      <div class="vote-toolbar">
        <div v-if="selectableWeeks.length" class="region-picker">
          <label v-if="resultsPage" for="vote-week">Voting Week</label>
          <div class="vote-select">
            <select id="vote-week" aria-label="Voting week" :value="week" :disabled="saving" @change="changeWeek(Number($event.target.value))">
              <option v-for="group in selectableWeeks" :key="group.week_number" :value="group.week_number">Week {{ group.week_number }} {{ group.name }}</option>
            </select>
          </div>
        </div>
        <div v-if="deadline && !resultsPage" class="week-deadline">
          <strong>{{ expired ? 'Voting closed' : 'Closes ' + remainingTime }}</strong>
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
      </div>
      <div v-if="!resultsPage && !readOnly && !user" class="supporter-panel vote-row sign-in-prompt">
        <p>Sign in to rank candidates. You can cast your first ballot 24 hours after verifying your email.</p>
        <button class="supporter-primary" @click="signIn">Sign in to vote</button>
      </div>
      <p v-if="!resultsPage && !readOnly && eligibilityReason" class="voting-eligibility" role="status">{{ eligibilityReason }}</p>
      <p v-if="!resultsPage && !readOnly && memoryOnly.size" role="alert">Storage is unavailable. Draft changes will be lost if you reload or leave this page.</p>
      <div v-if="resultsPage" class="week-results">
        <VotingAdminDashboard v-if="group" :key="week + resultSource" :group="group" :regions="weekRegions" :outcomes="outcomes"
          :historical="historicalResults" :deadline="deadline" :expired="expired" :snapshot="dashboard" :error="dashboardError"
          :previews="replayPreviews" @refresh="refreshDashboard" />
        <VotingWeekOverview v-if="weekRegions.length" :name="group.name" :key="week" :week="week" :regions="weekRegions" :outcomes="outcomes" results />
        <VotingResults v-for="entry in weekRegions" :key="entry.id + user.id + resultSource" :historical="historicalResults"
          :preview="preview" :client="client" :region="entry" :revision="dashboard?.regions[entry.id]?.revision"
          @outcome="updateOutcome(entry.id, $event)" @preview-status="replayPreviews[entry.id] = $event" @release-status="queueDashboardRefresh" />
      </div>
      <template v-else-if="reviewing">
        <p v-if="expired && !submitted" role="status">The deadline for this week has passed.</p>
        <p v-if="notice" role="status">{{ notice }} <button v-if="receiptError" type="button" @click="reloadReceipt">Reload receipt</button></p>
        <VotingWeekOverview :key="week" :name="group.name" :week="week" :regions="weekRegions" :rankings="saved"
          :elections="elections" :readonly="readOnly" :cast="submitted" :receipt="receipt" :submitting="saving"
          :eligibility-reason="eligibilityReason" @edit="openBallot" @cast="requestCast" />
        <dialog v-if="!readOnly" ref="castConfirmation" class="supporter-panel cast-confirmation"
          aria-labelledby="confirm-title" aria-describedby="confirm-description">
          <h2 id="confirm-title">Cast your Week {{ week }} ballot?</h2>
          <p id="confirm-description">{{ votedRegions - blankRegions.length }} ranked, {{ blankRegions.length }} skipped. Once cast, your entire week’s ballot is final.</p>
          <template v-if="blankRegions.length">
            <p>{{ blankRegions.length === 1 ? 'This region' : 'These regions' }} will be left blank.</p>
            <ul><li v-for="entry in blankRegions" :key="entry.id">{{ entry.name }}</li></ul>
          </template>
          <div class="supporter-actions">
            <button type="button" autofocus @click="castConfirmation.close()">Back to review</button>
            <button type="button" class="supporter-primary" @click="confirmCast">Cast ballot</button>
          </div>
        </dialog>
      </template>
      <div v-else-if="region" class="active-ballot vote-target">
        <BallotProgress v-if="user" :key="week" :region="region" :regions="weekRegions" :complete="votedRegions"
          :skipped="blankRegions.length" :next="nextRegion" :saved="saved" :drafts="drafts" :unfinished="unfinished"
          @select="openBallot" @review="openReview" />
        <div class="ballot-grid">
          <div class="candidate-column">
            <section class="supporter-panel" aria-labelledby="candidate-title">
              <h2 id="candidate-title" tabindex="-1">{{ region.name }}</h2>
              <p class="supporter-muted candidate-summary">{{ region.seats === 1 ? 'One seat' : region.seats + ' seats' }}, {{ region.candidates.length }} candidates</p>
              <p v-if="complete" role="status" class="rank-hint"><ReaderIcon name="check" /> All candidates ranked</p>
              <p v-else-if="compact && user" class="rank-hint">Tap + in order of preference, favourite first.</p>
              <BallotChoices :items="available" :candidates="region.candidates" :locked-reason="lockedReason" :dragging="dragging"
                :compact="compact" :emblem="emblem" @highlight="highlight = $event" @drag="dragging = $event" @transfer="add" />
            </section>
            <BallotRegionMap v-if="art" :region="region" :ranking="ranking" :highlight="highlight" />
          </div>
          <div v-if="compact && user" class="mobile-rank">
            <button v-if="ranking.length" type="button" data-ranking-toggle aria-haspopup="dialog" @click="rankingPanel.showModal()">
              <ReaderIcon name="list" /> Ranking, {{ ranking.length }}/{{ region.candidates.length }}
            </button>
            <span v-else class="empty-count">0 of {{ region.candidates.length }} ranked</span>
            <button v-if="complete" class="supporter-primary" type="button" @click="submit">{{ saveLabel }}</button>
            <button v-else type="button" @click="skip">Skip region</button>
            <small role="status">{{ feedback || draftStatus }}</small>
          </div>
          <component :is="compact ? 'dialog' : 'section'" ref="rankingPanel" class="supporter-panel ranking-panel" aria-labelledby="ranking-title">
            <div class="vote-row">
              <h2 id="ranking-title">Your Ranking</h2>
              <button v-if="compact" type="button" class="vote-icon" aria-label="Back to candidates" @click="rankingPanel.close()"><ReaderIcon name="close" /></button>
            </div>
            <p class="supporter-muted">Rank every candidate, favourite first. <span class="rank-count">{{ ranking.length }} / {{ region.candidates.length }}</span></p>
            <BallotChoices ranked :items="ranking" :candidates="region.candidates" :locked-reason="lockedReason" :dragging="dragging"
              :compact="compact" :emblem="emblem" @highlight="highlight = $event"
              @drag="dragging = $event" @update:items="update" @transfer="update(ranking.filter(id => id !== $event))" />
            <div v-if="user" class="rank-status" aria-live="polite">
              <span>{{ draftStatus }}</span>
              <button type="button" v-if="undoRanking" @click="undo">Undo</button>
              <button type="button" v-if="ranking.length" @click="update([])">Clear ranking</button>
            </div>
            <div class="supporter-actions">
              <button v-if="!user" class="supporter-primary" @click="signIn">Sign in to vote</button>
              <button v-else-if="compact && !complete" type="button" class="supporter-primary" @click="rankingPanel.close()">Add candidates</button>
              <BallotButton v-else-if="region.accepting_votes" class="supporter-primary" :reason="submitReason" @activate="submit">
                {{ saveLabel }}
              </BallotButton>
              <span v-else>Voting closed</span>
              <button v-if="user && !readOnly" type="button" :disabled="saving" @click="skip">Skip region</button>
            </div>
            <p v-if="notice" role="status">{{ notice }}</p>
          </component>
        </div>
        <dialog class="supporter-panel cast-confirmation" ref="skipWarning" aria-labelledby="skip-title">
          <h2 id="skip-title">Skip {{ region.name }}?</h2>
          <p>This clears your ranking for this region. You can still edit it before casting the week’s ballot.</p>
          <div class="supporter-actions">
            <button type="button" autofocus @click="skipWarning.close()">Keep ranking</button>
            <button type="button" @click="saveRegion([])">Skip region</button>
          </div>
        </dialog>
      </div>
      <p v-else>Voting is closed.</p>
    </template>
    <p v-else class="supporter-panel">{{ $page.frontmatter.votingAdminOnly ? 'No voting regions have been configured for this season.' : 'No regions are available.' }}</p>
  </div>
</template>

<script setup>
import BallotProgress from '../components/voting/BallotProgress.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { electionArt } from '../components/voting/votingArtwork.js';
import { archivedVotingBackLink } from '../../../shared/votingSeasons.mjs';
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
import VotingAdminDashboard from '../components/voting/VotingAdminDashboard.vue';
import VotingResults from '../components/voting/VotingResults.vue';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { getSupabaseClient } from '../supabaseClient.js';
import '../components/supporters/supporterPages.css';
import '../components/voting/voting.css';

const frontmatter = usePageFrontmatter();
const art = computed(() => electionArt(frontmatter.value.election));
const emblem = computed(() => art.value && region.value ? id => art.value.emblem(region.value.number,id) : null);
const origin = ref('');
const backLink = computed(() => origin.value.split('?')[0] === frontmatter.value.votingBase + 'hub/' ?
  { to:origin.value,label:'Back to voting results' } : archivedVotingBackLink(frontmatter.value.seasonNumber,origin.value));
const compact = ref(false), rankingPanel = ref(null), skipWarning = ref(null), highlight = ref(null);
const undoRanking = ref(null), feedback = ref(''), memoryOnly = ref(new Set());
const elections = shallowRef({});
const resultsPage = computed(() => frontmatter.value.results === true);
const client = shallowRef(null), user = shallowRef(null);
const regions = shallowRef([]), preferred = ref(''), saved = ref({}), drafts = ref({});
const ready = ref(false), admin = ref(false), saving = ref(false), error = ref(''), notice = ref('');
const receiptError = ref(false);
const route = useRoute(), router = useRouter();
const trial = computed(() => frontmatter.value.election === 's5-trial');
const preview = shallowRef(null), dragging = ref(false);
const loopbackTrial = ref(false);
const requireTrialAuth = import.meta.env.VITE_VOTING_REQUIRE_AUTH === 'true';
const useTrial = computed(() => loopbackTrial.value && trial.value && !requireTrialAuth && (resultsPage.value || route.query.trial === '1'));
const databaseTrial = computed(() => loopbackTrial.value && trial.value && requireTrialAuth &&
  !!import.meta.env.VITE_LOCAL_SUPABASE_ANON_KEY && route.query.trial === '1');
const archivedBallot = computed(() => frontmatter.value.votingArchived && !resultsPage.value && !useTrial.value && !databaseTrial.value);
const mounted = ref(false);
const archiveResults = computed(() => {
  // The static page has no query. Apply a linked week after hydration.
  const query = { view: 'archive' };
  if (mounted.value) query.week = week.value ? String(week.value) : route.query.week;
  return { path: frontmatter.value.votingBase + 'hub/', query };
});
const schedule = ref([]), weekReceipts = shallowRef(new Map()), historyWeeks = ref([]);
const eligibility = shallowRef(null), waitingForEligibility = ref(false);
watch(eligibility, (value, _, cleanup) => {
  const remaining = Date.parse(value?.eligibleAt) - Date.parse(value?.serverNow);
  waitingForEligibility.value = remaining > 0;
  if (remaining > 0) {
    const timer = setTimeout(() => { waitingForEligibility.value = false; }, remaining);
    cleanup(() => clearTimeout(timer));
  }
}, { flush:'sync' });
const eligibilityReason = computed(() => {
  if (!user.value || preview.value) return '';
  const eligibleAt = eligibility.value?.eligibleAt;
  if (!eligibleAt) return 'Verify your email to vote.';
  if (!waitingForEligibility.value) return '';
  const local = new Date(eligibleAt).toLocaleString(undefined, {
    month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
  });
  return 'You can cast a ballot 24 hours after verifying your email. Eligible at ' + local + '.';
});
const selectableWeeks = computed(() => schedule.value.filter(w => {
  if (archivedBallot.value) return historyWeeks.value.includes(w.week_number);
  return preview.value || (resultsPage.value && admin.value) || w.active || historyWeeks.value.includes(w.week_number);
}));
const group = computed(() => selectableWeeks.value.find(w => w.week_number === Number(route.query.week))
  ?? selectableWeeks.value.find(w => w.active) ?? selectableWeeks.value.at(-1));
const week = computed(() => group.value?.week_number);
const weekQuery = computed(() => ({ ...(week.value ? { week:String(week.value) } : {}), trial:route.query.trial }));
const weekRegions = computed(() => regions.value.filter(r => r.week_number === week.value));
const castConfirmation = ref(null);
const blankRegions = computed(() => weekRegions.value.filter(r => saved.value[r.id]?.length === 0));
watch(week, () => { preferred.value = ''; castConfirmation.value?.close(); });
const expired = ref(false), remainingTime = ref('');
function timeLeft(ms) {
  const minutes = Math.ceil(ms / 60000);
  if (minutes <= 1) return 'in under a minute';
  if (minutes < 60) return 'in ' + minutes + ' minutes';
  const hours = Math.floor(minutes/60);
  if (hours >= 24) return 'in ' + Math.floor(hours/24) + 'd ' + hours%24 + 'h';
  return 'in ' + hours + 'h ' + minutes%60 + 'm';
}
watch(() => group.value?.closes_at, (value, _, cleanup) => {
  let timer;
  function check() {
    const remaining = Date.parse(value) - Date.now();
    expired.value = remaining <= 0;
    if (remaining > 0) {
      remainingTime.value = timeLeft(remaining);
      timer = setTimeout(check, Math.min(remaining, 60000));
    }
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
const submitted = computed(() => weekReceipts.value.has(week.value));
const receipt = computed(() => submitted.value ? {
  submittedAt:weekReceipts.value.get(week.value),
  to:{ path:frontmatter.value.votingBase, query:weekQuery.value, hash:'#cast-ballot' },
} : null);
watch([ready, submitted, () => route.hash], async ([loaded, cast, hash]) => {
  if (!loaded || !cast || hash !== '#cast-ballot') return;
  await nextTick();
  const choices = document.getElementById('cast-ballot');
  choices?.focus({ preventScroll:true });
  choices?.scrollIntoView();
});
const readOnly = computed(() => archivedBallot.value || submitted.value || expired.value || !group.value || (!preview.value && !group.value.active)
  || weekRegions.value.some(r => !r.accepting_votes));
const reviewing = computed(() => !resultsPage.value && !!group.value && (readOnly.value ||
  (weekComplete.value && route.query.view !== 'ballot')));
const resultSource = ref('archive');
const historicalResults = computed(() => trial.value && resultSource.value === 'archive');
const outcomes = ref({}), replayPreviews = ref({});
watch([week, user, resultsPage, resultSource], () => {
  outcomes.value = {};
  replayPreviews.value = {};
}, { flush:'sync' });

const dashboard = shallowRef(null), dashboardError = ref(false);
const dashboardWeek = computed(() => ready.value && admin.value && resultsPage.value && !historicalResults.value ? week.value : null);
let dashboardRun = 0, dashboardTimer;
async function refreshDashboard() {
  const number = dashboardWeek.value;
  if (!number) return;
  const run = ++dashboardRun;
  try {
    if (document.hidden) return;
    if (preview.value) {
      dashboard.value = preview.value.weekStatus(number);
    } else {
      const response = await client.value.rpc('season_vote_week_status', { p_election:frontmatter.value.election, p_week:number });
      if (response.error) throw response.error;
      if (run !== dashboardRun) return;
      dashboard.value = response.data;
    }
    dashboardError.value = false;
  } catch {
    if (run === dashboardRun) dashboardError.value = true;
  }
}
function queueDashboardRefresh() {
  if (dashboardWeek.value && !dashboardTimer) {
    dashboardTimer = setTimeout(() => { dashboardTimer = null; refreshDashboard(); }, 200);
  }
}
function updateOutcome(id, outcome) {
  outcomes.value[id] = outcome;
  queueDashboardRefresh();
}
watch(dashboardWeek, (number, _, cleanup) => {
  dashboard.value = null;
  dashboardError.value = false;
  if (!number) return;
  queueDashboardRefresh();
  const poll = setInterval(refreshDashboard, 15000);
  cleanup(() => {
    dashboardRun++;
    clearInterval(poll);
    clearTimeout(dashboardTimer);
    dashboardTimer = null;
  });
});

function focusSection(id) {
  const title = document.getElementById(id);
  title?.focus({ preventScroll:true });
  title?.closest('.vote-target')?.scrollIntoView({ block:'start',behavior:'instant' });
}
async function openReview() {
  if (!weekComplete.value || changed.value) return;
  await router.replace({ path:route.path, query:weekQuery.value });
  await nextTick();
  focusSection('week-overview');
}

async function openBallot(id) {
  if (readOnly.value || saving.value) return;
  rankingPanel.value?.close?.();
  preferred.value = id;
  notice.value = '';
  await router.replace({ path:route.path, query:{ ...weekQuery.value, view:'ballot', region:id } });
  await nextTick();
  focusSection('candidate-title');
}
const region = computed(() => weekRegions.value.find(r => r.id === (preferred.value || route.query.region)) ??
  weekRegions.value.find(r => drafts.value[r.id] && unfinished(r)) ?? weekRegions.value.find(unfinished) ?? weekRegions.value[0]);
const selected = computed(() => region.value?.id);
watch(selected, () => { highlight.value = null; feedback.value = ''; undoRanking.value = null; }, { flush:'sync' });
const draftStatus = computed(() => {
  if (memoryOnly.value.has(selected.value)) return 'Draft only in this tab';
  if (changed.value) return 'Draft saved on this device';
  if (saved.value[selected.value]) return saved.value[selected.value].length ? 'Ranking saved (uncast)' : 'Skipped (uncast)';
  return 'Save each ranking, then cast the week';
});
async function changeWeek(number) {
  if (saving.value) return;
  notice.value = '';
  preferred.value = '';
  receiptError.value = false;
  await router.replace({ path:route.path, query:{ week:String(number), trial:route.query.trial } });
  document.querySelector('.vote-toolbar, .ballot-history')?.scrollIntoView({block:'nearest'});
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
const saveLabel = computed(() => {
  if (complete.value && !changed.value) return nextRegion.value ? 'Continue' : 'Review week';
  return nextRegion.value ? 'Save & continue' : 'Save & review';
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
  return '';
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
  historyWeeks.value = [...new Set([...weekReceipts.value.keys(),
    ...regions.value.filter(r => archivedBallot.value ? Array.isArray(previous[r.id]) : previous[r.id]?.length).map(r => r.week_number)])];
  for (const region of regions.value) {
    let choices = previous[region.id];
    if (archivedBallot.value) {
      if (Array.isArray(choices)) {
        saved.value[region.id] = [...new Set(choices.filter(id => Number.isInteger(id) && id > 0 && id <= region.candidates.length))];
      }
      continue;
    }
    const alreadyCast = weekReceipts.value.has(region.week_number);
    if (user.value && !alreadyCast &&
        (preview.value || schedule.value.some(w => w.week_number === region.week_number && w.active))) {
      choices = prepared[region.id] ?? choices;
      try {
        const stored = memoryOnly.value.has(region.id) ? null : JSON.parse(localStorage.getItem(draftKey(region.id)));
        if (Array.isArray(stored)) {
          choices = stored;
          delete drafts.value[region.id];
        } else if (Array.isArray(stored?.editing)) {
          choices = stored.saved;
          drafts.value[region.id] = [...new Set(stored.editing.filter(id => Number.isInteger(id) && id > 0 && id <= region.candidates.length))];
        }
      } catch { /* Keep the in-memory ranking. */ }
    }
    if (alreadyCast) delete drafts.value[region.id];
    if (Array.isArray(choices) && (choices.length === 0 || completeRanking(region, choices))) saved.value[region.id] = choices;
    else if (Array.isArray(choices) && !drafts.value[region.id] && !alreadyCast) {
      drafts.value[region.id] = [...new Set(choices.filter(id => Number.isInteger(id) && id > 0 && id <= region.candidates.length))];
    }
  }
}

async function readBallotHistory() {
  const { data, error } = await client.value.rpc('season_vote_ballot_history', { p_election:frontmatter.value.election });
  if (error) throw error;
  return data;
}
function applyBallotHistory({ receipts, ballots, eligible_at, server_now }) {
  eligibility.value = { eligibleAt:eligible_at, serverNow:server_now };
  weekReceipts.value = new Map(receipts.map(row => [row.week_number,row.submitted_at]));
  restoreBallots(ballots.map(row => [row.region_id,row.ranking]));
}

// Comparisons are optional. A release outage must never block access to a receipt.
async function compareBallots(run) {
  const voted = regions.value.filter(row => Array.isArray(saved.value[row.id]) && (archivedBallot.value || weekReceipts.value.has(row.week_number)));
  if (!voted.length || resultsPage.value) return;
  try {
    let entries;
    if (trial.value && (archivedBallot.value || preview.value)) {
      const { historicalCount } = await import('../components/voting/s5HistoricalResults.js');
      entries = voted.map(row => [row.id,historicalCount(row).winners]);
    } else {
      const { data,error } = await client.value.from('season_vote_releases')
        .select('region_id,elected:replay->frames->-1->elected').in('region_id',voted.map(row => row.id));
      if (error) return;
      entries = data.map(row => [row.region_id,row.elected]);
    }
    if (run === generation) elections.value = Object.fromEntries(entries.map(([id,picks]) => {
      const row = voted.find(region => region.id === id);
      return [id,(picks ?? []).filter(pick => row?.candidates[pick - 1])];
    }));
  } catch { /* Keep the ballot usable without comparison data. */ }
}
async function load() {
  const run = ++generation;
  saving.value = false;
  elections.value = {};
  ready.value = false;
  error.value = '';
  try {
    if (archivedBallot.value && !user.value) { ready.value = true; return; }
    if (preview.value) {
      schedule.value = preview.value.weeks;
      regions.value = preview.value.regions;
      applyBallotHistory({
        receipts:schedule.value.map(w => preview.value.weekReceipt(w.week_number)).filter(Boolean),
        ballots:regions.value.map(r => ({ region_id:r.id, ranking:preview.value.readRanking(r) })),
      });
      admin.value = true;
      ready.value = true;
      compareBallots(run);
      return;
    }
    const db = client.value, election = frontmatter.value.election;
    const access = user.value && !archivedBallot.value ? await db.rpc('is_season_vote_admin') : {};
    if (run !== generation) return;
    if (access.error) throw access.error;
    admin.value = access.data === true;
    if ((resultsPage.value || frontmatter.value.votingAdminOnly) && !admin.value) { ready.value = true; return; }
    const mine = user.value && !resultsPage.value;
    const [list, weeks, history] = await Promise.all([
      db.from('season_vote_regions').select('id,number,name,seats,candidates,accepting_votes,week_number').eq('election', election).order('number'),
      db.from('season_vote_weeks').select('week_number,name,active,closes_at').eq('election', election).order('week_number'),
      mine ? readBallotHistory() : { receipts:[], ballots:[] },
    ]);
    if (run !== generation) return;
    if (list.error || weeks.error) throw new Error();
    regions.value = list.data;
    schedule.value = weeks.data;
    applyBallotHistory(history);
    ready.value = true;
    if (mine) compareBallots(run);
  } catch {
    if (run === generation) error.value = archivedBallot.value ? 'Couldn’t load your ballot history.' : 'Couldn’t load voting.';
  }
}
let castChannel;
function refreshVisibleBallot() {
  if (document.visibilityState !== 'visible' || !ready.value) return;
  if (resultsPage.value) queueDashboardRefresh();
  else if (!saving.value && (!archivedBallot.value || user.value)) load();
}
function selectAccount(next) {
  initialized = true;
  preferred.value = '';
  user.value = next;
  memoryOnly.value = new Set(); feedback.value = ''; undoRanking.value = null;
  saved.value = {}; drafts.value = {}; admin.value = false; saving.value = false; notice.value = '';
  historyWeeks.value = []; weekReceipts.value = new Map(); receiptError.value = false;
  eligibility.value = null;
  ready.value = false;
  load();
}
async function startSession() {
  const run = ++generation;
  subscription?.unsubscribe();
  subscription = null;
  preview.value = null;
  ready.value = false;
  user.value = null;
  initialized = false;
  if (useTrial.value) {
    const sandbox = await import('../components/voting/localTrial.js');
    if (run !== generation) return;
    preview.value = sandbox;
    selectAccount({ id:'local-trial' });
    return;
  }
  client.value = markRaw(getSupabaseClient());
  subscription = subscribeAccountAuth(client.value, session => {
    const next = session?.user || null;
    if (initialized && next?.id === user.value?.id) return;
    selectAccount(next);
  });
}
let narrow;
function matchWidth() { compact.value = narrow.matches; }
onMounted(() => {
  mounted.value = true;
  origin.value = window.history.state?.back || '';
  narrow = window.matchMedia('(max-width: 760px)');
  matchWidth();
  narrow.addEventListener('change',matchWidth);
  document.addEventListener('visibilitychange', refreshVisibleBallot);
  if (typeof BroadcastChannel !== 'undefined') {
    castChannel = new BroadcastChannel('cbr-weekly-ballots');
    castChannel.onmessage = ({ data }) => {
      if (data?.election === frontmatter.value.election && data.account === user.value?.id) refreshVisibleBallot();
    };
  }
  loopbackTrial.value = import.meta.env.DEV && ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  watch([resultsPage, useTrial, archivedBallot], ([, enabled], [, wasEnabled]) => {
    if (enabled !== wasEnabled) startSession();
    else if (initialized) load();
  });
  startSession();
});
onBeforeUnmount(() => {
  generation++;
  subscription?.unsubscribe();
  castChannel?.close();
  narrow?.removeEventListener('change',matchWidth);
  document.removeEventListener('visibilitychange', refreshVisibleBallot);
});

function storeDraft(id, value) {
  try {
    localStorage.setItem(draftKey(id), JSON.stringify(value));
    memoryOnly.value.delete(id);
  } catch { memoryOnly.value.add(id); }
}
function update(next) {
  if (lockedReason.value) return;
  const id = selected.value;
  preferred.value = id;
  undoRanking.value = [...ranking.value];
  feedback.value = '';
  drafts.value[id] = next;
  storeDraft(id, { saved:saved.value[id] ?? null, editing:next });
  notice.value = '';
}
function undo() {
  if (!undoRanking.value) return;
  update(undoRanking.value);
  undoRanking.value = null;
}
function add(id) {
  if (lockedReason.value || ranking.value.includes(id)) return;
  update([...ranking.value,id]);
  feedback.value = '#' + ranking.value.length + ', ' + region.value.candidates[id-1].name + ' added';
}
function skip() {
  if (lockedReason.value) return;
  if (ranking.value.length || saved.value[selected.value]?.length) skipWarning.value.showModal();
  else saveRegion([]);
}
function submit() {
  if (!submitReason.value) saveRegion([...ranking.value]);
}
async function saveRegion(choices) {
  if (lockedReason.value) return;
  const id = selected.value;
  preferred.value = id;
  skipWarning.value?.close();
  rankingPanel.value?.close?.();
  storeDraft(id,choices);
  saved.value[id] = choices;
  delete drafts.value[id];
  if (weekComplete.value) await openReview();
  else if (nextRegion.value) await openBallot(nextRegion.value.id);
}
function requestCast() {
  if (eligibilityReason.value) return;
  castConfirmation.value?.showModal();
}
function confirmCast() {
  castConfirmation.value.close();
  castWeek();
}
async function reloadReceipt() {
  const run = generation, number = week.value;
  try {
    const history = await readBallotHistory();
    if (run !== generation) return;
    if (!history.receipts.some(row => row.week_number === number)) throw new Error('Receipt unavailable');
    applyBallotHistory(history);
    if (receiptError.value) notice.value = '';
    receiptError.value = false;
  } catch {
    if (run !== generation || week.value !== number) return;
    receiptError.value = true;
    notice.value = 'Your ballot was cast. Couldn’t load the submission time.';
  }
}

async function castWeek() {
  if (!reviewing.value || readOnly.value || !weekComplete.value || saving.value || eligibilityReason.value) return;
  const run = generation, number = week.value, entries = weekRegions.value;
  const rankings = Object.fromEntries(entries.map(r => [r.id, saved.value[r.id]]));
  saving.value = true;
  notice.value = '';
  try {
    let submittedAt = null;
    if (preview.value) submittedAt = preview.value.cast(number, rankings);
    else {
      const { error } = await client.value.rpc('cast_season_vote_week', {
        p_election:frontmatter.value.election, p_week:number, p_rankings:rankings,
      });
      if (error) throw error;
    }
    if (run !== generation) return;
    weekReceipts.value = new Map(weekReceipts.value).set(number,submittedAt);
    historyWeeks.value = [...historyWeeks.value, number];
    for (const r of entries) {
      try { localStorage.removeItem(draftKey(r.id)); } catch { /* The submitted ballot takes precedence. */ }
      delete drafts.value[r.id];
    }
    castChannel?.postMessage({ election:frontmatter.value.election, account:user.value.id });
    if (!preview.value) await reloadReceipt();
    if (run !== generation) return;
    compareBallots(run);
    await nextTick();
    focusSection('week-overview');
  } catch (err) {
    if (run !== generation) return;
    notice.value = err.code === '23505' ? 'This week’s ballot was already cast with your account. Your submitted rankings are shown below.' :
      ['P0001','42501'].includes(err.code) ? err.message : 'Couldn’t confirm submission. Check your ballot before trying again.';
    saving.value = false;
    const recovered = load(), recoveryRun = generation;
    await recovered;
    if (recoveryRun === generation && weekReceipts.value.has(number) && err.code !== '23505') notice.value = '';
  } finally { if (run === generation) saving.value = false; }
}

</script>

<style scoped>
.cast-confirmation { width:min(28rem, calc(100% - 2rem)); max-height:85dvh; color:var(--panel-text-color); }
.cast-confirmation::backdrop { background:#000a; }
.cast-confirmation ul { padding-inline-start:1.3rem; }
.cast-confirmation .supporter-actions { margin-bottom:0; }
.vote-toolbar { display:flex; align-items:center; gap:1rem; flex-wrap:wrap; margin:1rem 0; }
.rank-count { margin-inline-start:.5rem; font-weight:700; white-space:nowrap; }
.week-deadline { display:grid; font-size:.9rem; }
.week-results { display:grid; gap:1.5rem; }
.voting-page .ballot-history {
  display:grid; align-items:center; grid-template-columns:minmax(0,1fr) auto;
  gap:.4rem 1.35rem; margin-block:1rem; border-color:var(--vote-edge);
}
.ballot-history h2 { margin:0; font-size:1.8rem; }
.ballot-history p,.ballot-history label { margin:0; grid-column:1; color:var(--color-text-muted); }
.ballot-history > button { grid-column:2; grid-row:1/3; color:var(--field-label-color); border-color:var(--vote-edge); }
@container voting (max-width:48rem) {
  .voting-page .ballot-history { grid-template-columns:1fr; gap:.8rem; padding:1.1rem; }
  .ballot-history > button { grid-column:auto; grid-row:auto; }
}
.ballot-history label { max-width:25rem; }
.region-picker { flex:1 1 13rem; max-width:23rem; display:grid; gap:.4rem; width:min(24rem,100%); }
.voting-page .active-ballot { scroll-margin-top:.85rem; }
.ballot-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; gap:1rem; }
.candidate-column { display:grid; gap:1rem; min-width:0; }
.voting-page .candidate-summary { margin:.3rem 0 0; }
.voting-page .rank-hint { margin:.35rem 0 0; font-size:.94rem; color:var(--field-label-color); }
.voting-page .supporter-panel h2 { margin:0; }
.vote-help { border-block:1px solid var(--panel-border-color); margin:1rem 0; }
.vote-help summary { cursor:pointer; font-weight:bold; padding:.75rem 0; color:var(--field-label-color); }
.vote-help ol { padding-inline-start:1.4rem; margin:0 0 1rem; }
.archive-guide { border:1px solid var(--vote-edge); border-radius:1rem; background:var(--panel-bg-soft-color); }
.archive-guide summary { display:flex; align-items:center; gap:.75rem; padding:1rem 1.3rem; line-height:1.3; list-style:none; }
.archive-guide summary::-webkit-details-marker { display:none; }
.archive-guide summary:focus-visible { outline:2px solid currentColor; outline-offset:2px; border-radius:1rem; }
.archive-guide summary svg:last-child { margin-left:auto; }
.archive-guide[open] summary svg:last-child { transform:rotate(90deg); }
.archive-guide ol { padding:0 1.3rem 0 2.55rem; margin-bottom:1.35rem; display:grid; gap:.6rem; }
.archive-guide li { color:var(--color-text-muted); line-height:1.45; }
.archive-guide li::marker { color:var(--field-label-color); font-weight:700; }
@container voting (max-width:46rem) {
  .archive-guide summary { padding:.9rem 1rem; gap:.52rem; }
  .archive-guide ol { padding-inline:2.25rem 1rem; }
}
.sign-in-prompt { margin-bottom:1rem; }
.week-deadline { margin-left:auto; }
.week-deadline strong,.rank-count { color:var(--field-label-color); }
.vote-toolbar label { color:var(--field-label-color); }
.rank-status,.mobile-rank { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; }
.rank-status { font-size:.9rem; color:var(--color-text-muted); }
.rank-status span { margin-right:auto; }
.rank-status button { padding-inline:.25rem; border:0; background:transparent; color:var(--field-label-color); }
.ranking-panel .supporter-actions { margin-bottom:0; }
.ranking-panel { color:var(--panel-text-color); }
.ranking-panel :deep([aria-disabled="true"]) { opacity:.6; }
.ranking-panel::backdrop { background:#000a; }
@media(max-width:760px) {
  .voting-page .ballot-heading { gap:.2rem; margin-bottom:0; }
  .ballot-heading p { font-size:.9rem; }
  .ballot-heading .supporter-actions { gap:1rem; }
  .voting-page .ballot-heading .supporter-button { padding:0; border:0; background:none; color:var(--field-label-color); }
  .ballot-heading + .vote-help { margin:0; }
  .ballot-heading + .vote-help summary { padding:.55rem 0; }
  .vote-toolbar { margin:.75rem 0; gap:.5rem; }
  .ballot-grid { grid-template-columns:minmax(0,1fr); }
  .week-deadline { margin-left:0; }
  .mobile-rank { position:sticky; z-index:4; bottom:0; background:var(--panel-bg-color);
    border:1px solid var(--panel-border-color); border-radius:.85rem .85rem 0 0;
    padding:.6rem .6rem calc(.6rem + env(safe-area-inset-bottom)); box-shadow:0 -6px 18px #0002; }
  .mobile-rank button { padding:.5rem .4rem; font-size:.95rem; }
  .mobile-rank .empty-count { padding-left:.35rem; font-weight:700; }
  .mobile-rank { display:grid; grid-template-columns:minmax(0,1fr) auto; }
  .mobile-rank .supporter-primary { padding-inline:.8rem; }
  .mobile-rank small { grid-column:1/-1; color:var(--color-text-muted); width:100%; text-align:center; line-height:1.2; }
  .candidate-column :deep(button) { scroll-margin-bottom:8rem; }
  dialog.ranking-panel { position:fixed; inset:auto 0 0; width:min(100%,35rem); margin:0 auto; max-height:90dvh;
    color:var(--panel-text-color); overflow:auto; overscroll-behavior:contain; border-radius:1rem 1rem 0 0;
    padding-bottom:calc(1rem + env(safe-area-inset-bottom)); }
  .ranking-panel > .vote-row { position:sticky; top:-1rem; z-index:2; background:var(--panel-bg-color); padding:.35rem 0; }
  .ranking-panel .supporter-actions { position:sticky; bottom:-1rem; padding:.5rem 0; background:var(--panel-bg-color); border-top:1px solid var(--panel-border-color); }
  .ranking-panel :deep(.choice) { scroll-margin-block:4rem; }
  :global(html:has(dialog.ranking-panel[open])) { overflow:hidden; }
}
@media(max-width:360px) {
  .mobile-rank [data-ranking-toggle] svg { display:none; }
  .mobile-rank .supporter-primary { padding-inline:.5rem; }
}

.voting-ui .sign-in-prompt,.voting-ui .voting-eligibility {
  display:flex; align-items:center; flex-wrap:wrap; gap:1rem; padding:1rem 1.2rem;
  border:1px solid color-mix(in srgb,var(--field-label-color) 38%,var(--panel-border-color)); border-radius:.9rem;
  color:var(--panel-text-color); background:linear-gradient(108deg,color-mix(in srgb,#386588 18%,var(--panel-bg-color)),var(--panel-bg-color));
  line-height:1.5; text-wrap:pretty;
}
.voting-ui .sign-in-prompt p {flex:1 1 25rem; margin:0}
.voting-ui .voting-eligibility { display:grid; grid-template-columns:auto 1fr; font-weight:600; background:color-mix(in srgb,#42987f 11%,var(--panel-bg-color)); }
.voting-ui .voting-eligibility::before { content:""; width:1.7rem; height:1.7rem; background:var(--field-label-color); mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28' width='28' height='28'%3E%3Cpath d='M2 7 5 4h18l3 3v14l-3 3H5l-3-3zM3 7l11 8L25 7' fill='none' stroke='black' stroke-width='2.4'/%3E%3C/svg%3E") center/contain no-repeat; }
@media(max-width:500px){.voting-ui .voting-eligibility {align-items:start;gap:.7rem; padding:.95rem;}}
</style>
