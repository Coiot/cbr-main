<template>
  <div class="supporter-page season-lab">
    <header class="lab-mast">
      <div><p class="supporter-eyebrow">Season 5 · Local Lab</p><h1>Community Season</h1>
        <p>Play through Episodes 35 and 36 with the archived results.</p></div>
      <div class="mast-emblems" aria-hidden="true">
        <span v-for="c in mastCivs" :key="c.name" :style="rosterEmblem(c.region, c.slot)" />
      </div>
    </header>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="state && player">
      <div class="lab-controls">
        <label>Reader<select v-model="reader">
          <option value="reader">Local Reader</option><option value="mapper">Local Cartographer</option>
          <option value="narrator">Demo Narrator</option><option v-if="account" :value="account">My Account</option>
        </select></label>
        <label>Episode<select v-model.number="index"><option v-for="(ep, i) in episodes" :key="ep.number" :value="i" :disabled="phase(stage,i) === 'upcoming'">{{ ep.number }} · {{ ep.title }}</option></select></label>
        <div class="clock"><small>Lab clock · {{ formatDate(now + state.offset) }}</small>
          <button v-if="stage < milestones.length" @click="advance">{{ milestones[stage][1] }} →</button>
          <span v-else>Season complete</span>
        </div>
      </div>
      <nav aria-label="Community Season activities" class="activities">
        <button v-for="item in tabs" :key="item" :aria-current="tab === item ? 'page' : undefined" @click="chooseTab(item)">{{ item }}</button>
      </nav>
      <div class="activity-grid">
        <section class="supporter-panel" :aria-label="tab">
          <SeasonAwards v-if="tab === 'Awards'" v-bind="context" :key="'awards' + reader" />
          <ReaderProfile v-else-if="tab === 'Profile'" v-bind="context" :key="'profile' + reader" />
          <RecapCard v-else-if="tab === 'Recap'" v-bind="context" :key="'recap' + reader + index" />
          <EpisodePlay v-else v-bind="context" :tab="tab" :key="tab + reader + index" />
        </section>
        <aside>
          <template v-if="metric">
            <p class="supporter-eyebrow">Season Standings</p><h2>{{ boardTitle }}</h2>
            <p v-if="!stage">The board opens with Episode 35.</p>
            <ol v-else class="standings"><li v-for="row in board" :key="row.id" :class="{ mine: row.id === reader }">
              <span>{{ row.place }}</span><span>{{ row.id === reader ? 'You' : row.id.startsWith('account:') && !state.players[row.id].visible.scores ? 'Community Reader' : row.name }}</span><b>{{ row[metric] }}</b>
            </li></ol>
            <small>Includes 20 simulated readers.</small>
          </template>
          <template v-else><p class="supporter-eyebrow">Season Replay</p><h2>Episode {{ episode.number }}</h2>
            <p>{{ episode.title }}</p><small>Narrated by {{ episode.narrator }} · T{{ episode.turn }}</small>
            <p v-if="released"><router-link :to="sceneLink(episode.number)">Read the Episode →</router-link></p>
          </template>
          <details><summary>Lab Controls</summary>
            <p>The clock advances automatically. Use the clock button to skip ahead for all readers in this browser.</p>
            <button v-if="!confirmRestart" @click="confirmRestart = true">Start Over…</button>
            <template v-else><p>Clear this browser’s Community Season picks and replay both episodes?</p>
              <button @click="restart">Restart Lab</button> <button @click="confirmRestart = false">Cancel</button></template>
          </details>
        </aside>
      </div>
      <p role="status" class="feedback">{{ message }}</p>
    </template>
  </div>
</template>
<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { getSupabaseClient } from '../supabaseClient.js';
import { subscribeAccountAuth } from '../account/accountSync.js';
import { rosterEmblem } from '../components/voting/rosterEmblem.js';
import { episodes, field, sceneLink } from '../components/communitySeason/seasonData.mjs';
import { applyAction, milestones, newPlayer, newSeason, phase, stageAt, standings } from '../components/communitySeason/seasonGame.mjs';
import EpisodePlay from '../components/communitySeason/EpisodePlay.vue';
import ReaderProfile from '../components/communitySeason/ReaderProfile.vue';
import RecapCard from '../components/communitySeason/RecapCard.vue';
import SeasonAwards from '../components/communitySeason/SeasonAwards.vue';
import '../components/supporters/supporterPages.css';
import '../components/communitySeason/season.css';

const key = 'cbr.localCommunitySeason.v1';
const tabs = ['Predictions', 'Weekly Ballot', 'Fantasy Draft', 'Elimination Pool', 'Bingo', 'Recap', 'Profile', 'Awards'];
const mastCivs = [field[5], field[3], field[6]];
const state = shallowRef(null), now = ref(Date.now()), index = ref(0), tab = ref(tabs[0]);
const reader = ref('reader'), account = ref(''), message = ref(''), error = ref(''), confirmRestart = ref(false);
const player = computed(() => state.value?.players[reader.value]);
const stage = computed(() => state.value ? stageAt(state.value, now.value) : 0);
const episode = computed(() => episodes[index.value]);
const released = computed(() => stage.value > index.value * 2);
const metric = computed(() => ({ Predictions: 'correct', 'Fantasy Draft': 'fantasy', 'Elimination Pool': 'pool' })[tab.value]);
const boardTitle = computed(() => ({ correct: 'Correct Picks', fantasy: 'Fantasy Points', pool: 'Pool Points' })[metric.value]);
const board = computed(() => standings(state.value, stage.value, metric.value).filter((r, i) => i < 5 || r.id === reader.value));
const context = computed(() => ({ state: state.value, stage: stage.value, index: index.value, id: reader.value, save }));
const formatDate = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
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
  if (await save({ type: 'advance', from }, 'Lab clock advanced.')) {
    if (from === 2) index.value = 1;
    if (from === 3) chooseTab('Awards');
  }
}
async function restart() {
  if (await edit(() => newSeason(Date.now()))) {
    reader.value = 'reader'; index.value = 0; chooseTab('Predictions'); confirmRestart.value = false;
    if (signedIn) await identify({ user: signedIn });
    message.value = 'A new local replay is ready.';
  }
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
watch([reader, index, tab], () => { message.value = ''; error.value = ''; });
onMounted(async () => {
  if (!await edit(() => {}) || !active) return;
  index.value = stage.value >= 2 ? 1 : 0;
  client = getSupabaseClient();
  if (client) auth = subscribeAccountAuth(client, identify);
  window.addEventListener('storage', refresh);
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onBeforeUnmount(() => { active = false; auth?.unsubscribe(); clearInterval(timer); window.removeEventListener('storage', refresh); });
</script>
