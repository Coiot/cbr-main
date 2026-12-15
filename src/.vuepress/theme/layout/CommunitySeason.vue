<template>
  <div class="supporter-page lab season-lab">
    <LabHeader title="Community Season" description="Play along with Episodes 35 and 36, then vote in the season awards.">
      <button :disabled="!player" @click="dialog = 'settings'"><ReaderIcon name="settings" />{{ player?.name || 'Replay settings' }}</button>
    </LabHeader>
    <template v-if="state && player">
      <section class="season-clock supporter-panel" aria-label="Season replay">
        <div class="lab-switch" role="group" aria-label="Replay episode">
          <button v-for="(ep, i) in episodes" :key="ep.number" :aria-pressed="index === i"
            :disabled="phase(stage,i) === 'upcoming'" @click="visitEpisode(i)">Ep. {{ ep.number }}</button>
        </div>
        <div class="season-phase">
          <strong>{{ phaseTitle }}</strong>
          <small v-if="reviewing">Episode {{ episodes[activeIndex].number }} is open</small>
          <small v-else-if="deadline"><ReaderIcon name="clock" :size="15" /> {{ countdown }} left · {{ formatDate(deadline) }}</small>
          <small v-else>View the final awards and recaps</small>
        </div>
        <button v-if="reviewing" @click="visitEpisode(activeIndex)">Go to Episode {{ episodes[activeIndex].number }} <ReaderIcon name="next" /></button>
        <button v-else-if="deadline" @click="dialog = 'advance'">{{ milestones[stage][1] }} <ReaderIcon name="next" /></button>
        <button v-else @click="dialog = 'restart'">Restart season</button>
      </section>
      <div class="activity-grid">
        <nav class="activities" aria-label="Community Season activities">
          <button v-for="item in tabs" :key="item" :aria-current="tab === item ? 'page' : undefined" @click="chooseTab(item)">
            <span>{{ item }}</span><small>{{ activityLabel(item) }}</small>
          </button>
          <label>Activity
            <select :value="tab" @change="chooseTab($event.target.value)">
              <option v-for="item in tabs" :key="item" :value="item">{{ item }}{{ activityLabel(item) ? ' · ' + activityLabel(item) : '' }}</option>
            </select>
          </label>
        </nav>
        <section class="supporter-panel activity" :aria-label="tab" ref="panel" tabindex="-1">
          <KeepAlive :key="state.start + ':' + reader + ':' + stage">
            <SeasonAwards v-if="tab === 'Awards'" v-bind="context" />
            <ReaderProfile v-else-if="tab === 'Profile'" v-bind="context" />
            <RecapCard v-else-if="tab === 'Recap'" v-bind="context" :key="'recap' + index" />
            <EpisodePlay v-else v-bind="context" :tab="tab" :key="tab + index" @edited="markEdited" />
          </KeepAlive>
          <p v-if="error && !dialog" role="alert">{{ error }}</p>
          <p v-if="edited.has(tab) && !reviewing" class="lab-muted" role="status">Unsaved changes</p>
          <p v-else-if="message" role="status" class="lab-notice">{{ message }}</p>
          <div class="activity-next lab-line" v-if="nextStep">
            <small>{{ progress }}</small>
            <button @click="continuePlay">{{ nextStep }} <ReaderIcon name="next" :size="16" /></button>
          </div>
        </section>
        <aside class="supporter-panel">
          <p class="supporter-eyebrow">Episode {{ episode.number }}</p>
          <template v-if="released">
            <h3>{{ episode.title }}</h3>
            <small>{{ episode.narrator }} · Turn {{ episode.turn }}</small>
            <p><router-link :to="sceneLink(episode.number)">Read the episode →</router-link></p>
          </template>
          <template v-else>
            <h3>Your picks</h3>
            <progress :value="completed" max="3" aria-label="Activities entered" />
            <small>{{ progress }}</small>
            <p>Save any picks you want before release. You can change them until then.</p>
          </template>
          <template v-if="metric && stage">
            <p class="supporter-eyebrow">Season standings</p><h3>{{ boardTitle }}</h3>
            <ol class="standings"><li v-for="row in board" :key="row.id" :class="{ mine: row.id === reader }">
              <span>{{ row.place }}</span><span>{{ row.id === reader ? 'You' : row.id.startsWith('account:') && !state.players[row.id].visible.scores ? 'Community Reader' : row.name }}</span><b>{{ row[metric] }}</b>
            </li></ol>
            <small>Includes 20 simulated readers.</small>
          </template>
          <button v-else-if="tab !== 'Recap' && status === 'closed'" @click="chooseTab('Recap')">View my recap</button>
        </aside>
      </div>
      <LabDialog v-if="dialog === 'settings'" title="Replay settings" @dismiss="dialog = ''">
        <label>Play as<select v-model="reader">
          <option value="reader">Local Reader</option><option value="mapper">Local Cartographer</option>
          <option value="narrator">Demo Narrator</option><option v-if="account" :value="account">My Account</option>
        </select></label>
        <p>Each reader has separate picks in this browser. Save your changes before switching readers.</p>
        <b>Replay clock · {{ formatDate(now + state.offset) }}</b>
        <p>The replay runs automatically. You can skip ahead for everyone in this browser.</p>
        <div class="lab-actions"><button @click="dialog = 'restart'">Restart season…</button><button class="primary" @click="dialog = ''">Done</button></div>
      </LabDialog>
      <LabDialog v-if="dialog === 'advance' && deadline" :title="milestones[stage][1] + '?'" @dismiss="dialog = ''">
        <p>{{ closing }} Only saved entries count.</p>
        <p v-if="stage < 4" class="lab-notice">{{ progress }}</p>
        <p v-if="edited.size" role="alert">You have unsaved changes in {{ [...edited].join(', ') }}.</p>
        <p>This skips ahead for all readers in this browser and can reveal results. You can’t go back.</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="lab-actions"><button @click="dialog = ''">Cancel</button>
          <button class="primary" :disabled="pending" @click="advance">Skip ahead</button>
        </div>
      </LabDialog>
      <LabDialog v-if="dialog === 'restart'" title="Restart the season?" @dismiss="dialog = ''">
        <p>This clears all Community Season entries for every reader in this browser and returns to Episode 35.</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="lab-actions"><button @click="dialog = ''">Cancel</button>
          <button class="primary" :disabled="pending" @click="restart">Restart season</button>
        </div>
      </LabDialog>
    </template>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else role="status">Loading your replay…</p>
  </div>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import LabHeader from '../components/labs/LabHeader.vue';
import LabDialog from '../components/labs/LabDialog.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { episodes, questions, polls, sceneLink } from '../components/communitySeason/seasonData.mjs';
import { applyAction, milestones, newPlayer, newSeason, phase, stageAt, standings, timeAt, getEntry, rosterFor } from '../components/communitySeason/seasonGame.mjs';
import EpisodePlay from '../components/communitySeason/EpisodePlay.vue';
import ReaderProfile from '../components/communitySeason/ReaderProfile.vue';
import RecapCard from '../components/communitySeason/RecapCard.vue';
import SeasonAwards from '../components/communitySeason/SeasonAwards.vue';
import '../components/communitySeason/season.css';

const key = 'cbr.localCommunitySeason.v1';
const tabs = ['Predictions', 'Fantasy Draft', 'Elimination Pool', 'Bingo', 'Weekly Ballot', 'Recap', 'Awards', 'Profile'];
const state = shallowRef(null), now = ref(Date.now()), index = ref(0), tab = ref(tabs[0]);
const reader = ref('reader'), account = ref(''), message = ref(''), error = ref('');
const player = computed(() => state.value?.players[reader.value]);
const stage = computed(() => state.value ? stageAt(state.value, now.value) : 0);
const episode = computed(() => episodes[index.value]);
const released = computed(() => stage.value > index.value * 2);
const metric = computed(() => ({ Predictions: 'correct', 'Fantasy Draft': 'fantasy', 'Elimination Pool': 'pool' })[tab.value]);
const boardTitle = computed(() => ({ correct: 'Correct Picks', fantasy: 'Fantasy Points', pool: 'Pool Points' })[metric.value]);
const board = computed(() => standings(state.value, stage.value, metric.value).filter((r, i) => i < 5 || r.id === reader.value));
const context = computed(() => ({ state: state.value, stage: stage.value, index: index.value, id: reader.value, save }));
const formatDate = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const panel = ref(null), dialog = ref(''), pending = ref(false);
const activeIndex = computed(() => stage.value >= 2 ? 1 : 0);
const status = computed(() => phase(stage.value, index.value));
const reviewing = computed(() => stage.value < 4 && index.value !== activeIndex.value);
const entry = computed(() => getEntry(player.value, index.value));
const answers = computed(() => Object.keys(entry.value.predictions).length);
const votes = computed(() => Object.keys(entry.value.ballot).length);
const roster = computed(() => rosterFor(player.value, index.value));
const completed = computed(() => [answers.value, roster.value.length, entry.value.pool].filter(Boolean).length);
const awardStage = computed(() => ['Nominations', 'Voting', 'Results & ties', 'Final results'][stage.value - 4]);
const phaseTitle = computed(() => reviewing.value ? 'Final results' : awardStage.value
  ? 'Awards · ' + awardStage.value : status.value === 'picks' ? 'Picks open' : 'Weekly ballot open');
const deadline = computed(() => stage.value < milestones.length ? timeAt(state.value, stage.value) : null);
const countdown = computed(() => {
  const minutes = Math.max(1, Math.ceil((deadline.value - now.value - state.value.offset) / 60000));
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return Math.floor(hours / 24) + 'd ' + hours % 24 + 'h';
  return hours ? hours + 'h ' + minutes % 60 + 'm' : minutes + 'm';
});
const closing = computed(() => stage.value < 4 ? (status.value === 'picks'
  ? 'Predictions, the fantasy roster and the pool pick will lock.' : 'Voting will close and the results will be published.')
  : ['Nominations will close.', 'Award ballots will close.', 'Runoff voting will close.'][stage.value - 4]);
const progress = computed(() => {
  if (status.value === 'picks') return completed.value + ' of 3 activities entered';
  if (status.value === 'ballot') return votes.value + ' of ' + polls(index.value).length + ' votes saved';
  return 'Episode ' + episode.value.number + ' complete';
});
const labels = computed(() => ({
  Predictions: released.value ? 'Results' : answers.value + '/' + questions(index.value).length,
  'Fantasy Draft': released.value ? 'Points' : roster.value.length ? (entry.value.roster ? 'Saved' : 'Kept') : '0/3',
  'Elimination Pool': released.value ? 'Points' : entry.value.pool ? 'Saved' : 'Open',
  'Weekly Ballot': !released.value ? 'At release' : status.value === 'closed' ? 'Results' : votes.value ? 'Saved' : 'Open',
  Bingo: entry.value.marks.length + '/9',
  Recap: status.value === 'closed' ? 'Ready' : 'Later',
  Awards: awardStage.value || 'Later',
}));
const edited = ref(new Set());
function markEdited(name, changed) {
  if (changed) edited.value.add(name);
  else edited.value.delete(name);
  if (changed && name === tab.value) message.value = '';
}
function activityLabel(name) {
  return !reviewing.value && edited.value.has(name) ? 'Edited' : labels.value[name];
}
const nextStep = computed(() => {
  if (status.value === 'picks') return ({ Predictions: 'Fantasy Draft', 'Fantasy Draft': 'Elimination Pool', 'Elimination Pool': 'Bingo', 'Weekly Ballot': 'Predictions', Recap: 'Predictions' })[tab.value];
  if (status.value === 'ballot') return tab.value === 'Weekly Ballot' ? 'Bingo' : 'Weekly Ballot';
  if (tab.value === 'Awards' || tab.value === 'Profile') return '';
  if (tab.value !== 'Recap') return 'Recap';
  return index.value === 0 ? 'Episode 36' : 'Awards';
});
function visitEpisode(i) {
  index.value = i;
  chooseTab(({ picks: 'Predictions', ballot: 'Weekly Ballot', closed: 'Recap' })[phase(stage.value, i)]);
}
async function continuePlay() {
  if (nextStep.value === 'Episode 36') visitEpisode(1);
  else chooseTab(nextStep.value);
  await nextTick();
  panel.value?.focus({ preventScroll: true });
  panel.value?.scrollIntoView({ block: 'start' });
}
let active = true, auth, timer, signedIn, client;

function read() {
  const raw = localStorage.getItem(key);
  return raw === null ? newSeason(Date.now()) : JSON.parse(raw);
}
async function edit(update) {
  try {
    if (!navigator.locks) throw new Error('Open the lab on localhost in a browser with Web Locks support.');
    await navigator.locks.request(key, () => {
      if (!active) return;
      const next = read();
      const result = update(next) ?? next;
      localStorage.setItem(key, JSON.stringify(result));
      state.value = result;
      now.value = Date.now();
    });
    error.value = '';
    return true;
  } catch (e) { error.value = e.message || 'Browser storage is unavailable.'; return false; }
}
async function save(action, success = 'Saved in this browser.') {
  const id = reader.value, selected = index.value, start = state.value.start;
  const ok = await edit(next => {
    if (next.start !== start) throw new Error('This replay has restarted. Reload to continue.');
    applyAction(next, id, { index: selected, ...action }, Date.now());
  });
  if (ok) message.value = success;
  return ok;
}
function chooseTab(item) { tab.value = item; message.value = ''; }
async function advance() {
  const from = stage.value;
  pending.value = true;
  if (await save({ type: 'advance', from }, '')) {
    dialog.value = '';
    if (from < 3) visitEpisode(Math.floor(from / 2));
    else chooseTab('Awards');
  }
  pending.value = false;
}
async function restart() {
  pending.value = true;
  if (await edit(() => newSeason(Date.now()))) {
    dialog.value = '';
    reader.value = 'reader'; visitEpisode(0);
    if (signedIn) await identify({ user: signedIn });
    message.value = 'A new local replay is ready.';
  }
  pending.value = false;
}
async function identify(session) {
  const user = session?.user;
  signedIn = user;
  if (!user || account.value !== 'account:' + user.id) {
    if (reader.value.startsWith('account:')) reader.value = 'reader';
    account.value = '';
  }
  if (!user) return;
  const id = 'account:' + user.id;
  if (!state.value?.players[id]) {
    const [p, s] = await Promise.all([
      client.from('profiles').select('username').eq('id', user.id).maybeSingle(),
      client.from('user_settings').select('settings').eq('user_id', user.id).maybeSingle(),
    ]);
    if (!active || signedIn?.id !== user.id) return;
    const name = p.data?.username;
    await edit(next => { next.players[id] ??= newPlayer(name && !name.includes('@') ? name : 'Local Member', s.data?.settings?.favoriteCiv, s.data?.settings?.customFlair); });
  }
  if (active && signedIn?.id === user.id) account.value = id;
}
function refresh(event) {
  if (event.key === key || event.key === null) {
    try {
      state.value = read(); now.value = Date.now();
      if (!player.value) reader.value = 'reader';
      if (signedIn && !state.value.players['account:' + signedIn.id]) identify({ user: signedIn });
      if (phase(stage.value, index.value) === 'upcoming') index.value = 0;
    } catch { error.value = 'Could not read this browser’s season.'; }
  }
}
watch([stage, reader, () => state.value?.start], () => { edited.value.clear(); });
watch(stage, () => { if (dialog.value === 'advance') dialog.value = ''; });
watch([reader, index, tab], () => { message.value = ''; error.value = ''; });
onMounted(async () => {
  if (!await edit(() => {}) || !active) return;
  visitEpisode(activeIndex.value);
  if (stage.value >= 4) chooseTab('Awards');
  client = getSupabaseClient();
  if (client) auth = subscribeAccountAuth(client, identify);
  window.addEventListener('storage', refresh);
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onBeforeUnmount(() => { active = false; auth?.unsubscribe(); clearInterval(timer); window.removeEventListener('storage', refresh); });
</script>
