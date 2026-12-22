<template>
  <div class="supporter-page lab season-lab">
    <LabHeader title="Cylinder Exchange" :edition="'Episode ' + episode.number" :section="tab" :profile="player" :index="index" :stage="stage">
      <div v-if="player" class="phase-clock">
        <span><ReaderIcon :name="deadline ? 'clock' : 'star'" /> {{ phaseTitle }}</span>
        <strong v-if="!reviewing && deadline" :title="new Date(deadline).toUTCString()">{{ countdown }} left</strong>
        <button v-if="reviewing" @click="navigate(tab, activeIndex)">Episode {{ episodes[activeIndex].number }} <ReaderIcon name="next" :size="16"/></button>
        <button v-else-if="deadline" @click="dialog = 'advance'">{{ skipLabel }} <ReaderIcon name="next" :size="16"/></button>
        <button v-else @click="dialog = 'restart'">Restart season</button>
      </div>
      <template #tools v-if="player">
        <div class="lab-actions tools">
          <small v-if="!reviewing && deadline" class="phase-note">{{ phaseTitle }}</small>
          <button aria-haspopup="dialog" aria-label="Replay schedule" title="Replay schedule" @click="dialog = 'schedule'">
            <ReaderIcon name="calendar"/><span>Schedule</span>
          </button>
          <button v-if="tab === 'Fantasy Draft'" aria-haspopup="dialog" aria-label="Season standings" title="Season standings" @click="openStandings">
            <ReaderIcon name="chart"/><span>Standings</span>
          </button>
          <button aria-haspopup="dialog" aria-label="Replay settings" title="Replay settings" @click="dialog = 'settings'">
            <ReaderIcon name="settings"/>
          </button>
        </div>
      </template>
    </LabHeader>
    <template v-if="state && player && spoilers.ready">
      <nav class="lab-line season-nav" v-if="stage >= 2 && (tab !== 'Profile' || finale(stage))" aria-label="Replay">
        <div v-if="!['Profile','Recap','Awards'].includes(tab)" class="lab-switch" role="group" aria-label="Replay episode">
          <button v-for="(ep,i) in episodes" :key="ep.number" :aria-pressed="index === i" @click="navigate(tab,i)">Ep. {{ ep.number }}</button>
        </div>
        <div v-if="finale(stage)" class="lab-actions">
          <button v-for="name in ['Recap','Awards']" :key="name" :aria-current="tab === name ? 'page' : undefined"
            @click="navigate(name,activeIndex)">{{ activities[name].title }}</button>
        </div>
        <button v-else-if="reviewing && phase(stage,activeIndex) === 'picks'" @click="navigate('Fantasy Draft',activeIndex)">Set Episode {{ episodes[activeIndex].number }} team <ReaderIcon name="next"/></button>
        <button v-else-if="!reviewing && tab === 'Fantasy Draft'" @click="navigate('Weekly Ballot',index-1)">Last week’s vote <ReaderIcon name="next"/></button>
      </nav>
      <p v-if="error && !dialog" role="alert">{{ error }}</p>
      <section class="activity" :aria-label="activities[tab].title" ref="panel" tabindex="-1">
        <div v-if="concealed" class="supporter-panel">
          <h2>Season 5 spoilers</h2>
          <p>The replay uses real standings, episode scenes and eliminations through Episode {{ episodes[activeIndex].number - (stage < 4 && stage % 2 === 0 ? 1 : 0) }}.</p>
          <button class="primary" @click="revealed = stage">Show this stage of the replay</button>
        </div>
        <KeepAlive :key="state.start + ':' + reader + ':' + stage">
          <component v-if="!concealed" :is="views[tab]" :key="cacheKey(tab,index)"
            v-bind="context" v-on="listeners">
            <ExchangeRecord v-if="tab === 'Profile' && (signedIn || reader === 'reader')" />
          </component>
        </KeepAlive>
        <div v-if="!concealed" class="activity-next lab-line">
          <small v-if="edited.has(tab)" role="status">Unsaved changes</small>
          <span v-else-if="message" role="status" class="save-notice"><ReaderIcon name="check"/> {{ message }}</span>
          <small v-else>Season 5 replay, {{ player.name }}</small>
          <router-link :to="marketPath">This Week <ReaderIcon name="next" :size="16" /></router-link>
        </div>
      </section>
      <WeekSchedule v-if="dialog === 'schedule'" :state="state" :stage="stage" :now="now"
        @dismiss="dialog = ''" @draft="dialog = 'draftDay'"/>
      <LabDialog v-if="dialog === 'standings'" title="Fantasy standings" @dismiss="dialog = ''">
        <div v-if="concealed && stage && !scoresRevealed">
          <p>Scores can reveal eliminations and other episode outcomes.</p>
          <button class="primary" @click="scoresRevealed = true">Show standings</button>
        </div>
        <p v-else-if="!board.length">Scores appear after the episode drops. Enter this game before release to join the standings.</p>
        <template v-else>
          <p class="lab-muted">Total fantasy points. Rank changes count when voting closes. Ties share a place. Includes 20 simulated readers.</p>
          <p v-if="myRow" class="lab-notice">Your place, #{{ myRow.place }} of {{ board.length }}</p>
          <ol class="standings"><li v-for="row in board" :key="row.id" :class="{ mine: row.id === reader }">
            <span>{{ row.place }}</span><span>{{ displayName(row) }}</span>
            <b>{{ row.fantasy }} pts</b>
          </li></ol>
        </template>
      </LabDialog>
      <LabDialog v-if="dialog === 'settings'" title="Replay settings" @dismiss="dialog = ''">
        <label v-if="!signedIn">Play as<select :value="reader" @change="switchReader($event)">
          <option value="reader">{{ state.players.reader.name }}</option><option value="mapper">Local Cartographer</option>
          <option value="narrator">Demo Narrator</option>
        </select></label>
        <p v-if="signedIn">Your team, votes and replay clock follow your reader account. You play alongside 20 simulated readers.</p>
        <p v-else>Fantasy teams and ballots stay in this browser. Your selection follows this tab. Each reader plays separately alongside 20 simulated readers. My Power Rankings uses one shared draft per episode in this browser.</p>
        <p v-if="drafts.size" role="alert">Save your changes before switching readers.</p>
        <b>Replay clock, {{ formatDate(now + state.offset) }}</b>
        <p>Vote for three days after release, then check the results. Fantasy Draft leads the next day. Open the replay schedule to jump there after results.</p>
        <p v-if="deadline">Next deadline, {{ new Date(deadline).toUTCString() }}</p>
        <div class="lab-actions"><button @click="dialog = 'restart'">Restart season…</button><button class="primary" @click="dialog = ''">Done</button></div>
      </LabDialog>
      <LabDialog v-if="['advance','draftDay'].includes(dialog) && deadline" :title="dialog === 'draftDay' ? 'Skip to draft day?' : milestones[stage][1] + '?'" @dismiss="dialog = ''">
        <p v-if="dialog === 'draftDay'">Fantasy Draft will be featured on This Week. You can still change your team until release.</p>
        <p v-else>{{ closing }} Only saved entries count.</p>
        <p v-if="stage < 4" class="lab-notice">{{ week }}</p>
        <p v-if="drafts.size" role="alert">You have unsaved changes in {{ draftNames }}.</p>
        <p>This skips ahead {{ signedIn ? "for your account" : "for all readers in this browser" }} and can reveal results. You can’t go back.</p>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="lab-actions"><button @click="dialog = ''">Cancel</button>
          <button class="primary" :disabled="pending" @click="advance">Skip ahead</button>
        </div>
      </LabDialog>
    </template>
    <p v-else-if="error" role="alert">{{ error }} <button @click="dialog = 'restart'">Restart season…</button></p>
    <p v-else role="status">Loading your replay…</p>
    <LabDialog v-if="dialog === 'restart'" title="Restart the season?" @dismiss="dialog = ''">
      <p>This clears replay teams, votes and profiles {{ signedIn ? "for your account" : "for all readers in this browser" }} and returns to Episode 35. Your rankings, market picks and wallet stay intact.</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="lab-actions"><button @click="dialog = ''">Cancel</button>
        <button class="primary" :disabled="pending" @click="restart">Restart season</button>
      </div>
    </LabDialog>
  </div>
</template>
<script setup>
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useReaderSession } from '../components/labs/readerSession.mjs';
import LabHeader from '../components/labs/LabHeader.vue';
import LabDialog from '../components/labs/LabDialog.vue';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import { episodes } from '../components/communitySeason/seasonData.mjs';
import { applyAction, milestones, phase, stageAt, standings, timeAt } from '../components/communitySeason/seasonGame.mjs';
import { activities, activeReader, rememberReader, awardStages, finale, marketPath, readLocation, seasonKey as key, weekLocation, weekProgress } from '../components/communitySeason/week.mjs';
import { readSeason, writeSeason } from '../components/communitySeason/seasonStorage.mjs';
import WeekSchedule from '../components/communitySeason/WeekSchedule.vue';
import ExchangeRecord from '../components/market/ExchangeRecord.vue';
import '../components/communitySeason/season.css';

const views = {
  'Weekly Ballot': defineAsyncComponent(() => import('../components/communitySeason/WeeklyBallot.vue')),
  'Fantasy Draft': defineAsyncComponent(() => import('../components/communitySeason/FantasyDraft.vue')),
  Recap: defineAsyncComponent(() => import('../components/communitySeason/RecapCard.vue')),
  Awards: defineAsyncComponent(() => import('../components/communitySeason/SeasonAwards.vue')),
  Profile: defineAsyncComponent(() => import('../components/communitySeason/ReaderProfile.vue')),
};
const route = useRoute(), router = useRouter(), spoilers = inject('spoilers');
const state = shallowRef(null), now = ref(Date.now()), revealed = ref(-1);
const reader = ref('reader'), message = ref(''), error = ref('');
const panel = ref(null), dialog = ref(''), pending = ref(false);
const player = computed(() => state.value?.players[reader.value]);
const stage = computed(() => state.value ? stageAt(state.value, now.value) : 0);
const location = computed(() => readLocation(route.query, stage.value));
const tab = computed(() => location.value.tab), index = computed(() => location.value.index);
const activeIndex = computed(() => location.value.active);
const episode = computed(() => episodes[index.value]);
const status = computed(() => phase(stage.value, index.value));
const released = computed(() => status.value !== 'picks');
const reviewing = computed(() => index.value !== activeIndex.value);
const week = computed(() => weekProgress(player.value,index.value,stage.value));
const concealed = computed(() => spoilers.hidden && revealed.value !== stage.value);
const awardStage = computed(() => awardStages[stage.value - 4]);
const phaseTitle = computed(() => reviewing.value ? 'Episode complete' : awardStage.value
  ? 'Awards, ' + awardStage.value : released.value ? 'Weekly vote open' : 'Before release');
const skipLabel = computed(() => ['Skip to release','Skip to results','Skip to release','Skip to finale',
  'Skip to voting','Skip to runoffs','Finish replay'][stage.value]);
const deadline = computed(() => state.value && stage.value < milestones.length ? timeAt(state.value, stage.value) : null);
const formatDate = t => new Date(t).toLocaleString(undefined, { month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short' });
const countdown = computed(() => {
  const minutes = Math.max(1, Math.ceil((deadline.value - now.value - state.value.offset) / 60000));
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return Math.floor(hours / 24) + 'd' + (hours % 24 ? ' ' + hours % 24 + 'h' : '');
  return hours ? hours + 'h' + (minutes % 60 ? ' ' + minutes % 60 + 'm' : '') : minutes + 'm';
});
const closing = computed(() => stage.value < 4 ? (status.value === 'picks'
  ? 'Fantasy teams and captains will lock.' : 'Voting will close and the results will be published.')
  : ['Nominations will close.', 'Award ballots will close.', 'Runoff voting will close.'][stage.value - 4]);
const scoresRevealed = ref(false);
const board = computed(() => standings(state.value, stage.value));
const myRow = computed(() => board.value.find(r => r.id === reader.value));
function displayName(row) {
  if (row.id === reader.value) return 'You';
  return row.id.startsWith('sample-') || state.value.players[row.id].visible.scores === true ? row.name : 'Community Reader';
}
function openStandings() {
  scoresRevealed.value = false;
  dialog.value = 'standings';
}
const cacheKey = (name,i) => name + ':' + (['Profile','Recap','Awards'].includes(name) ? 'all' : i);
const drafts = ref(new Set());
const edited = computed(() => new Set(Object.keys(activities).filter(n => drafts.value.has(cacheKey(n,index.value)))));
const draftNames = computed(() => [...drafts.value].map(k => k.split(':')[0]).join(', '));
const context = computed(() => ({
  state: state.value, stage:stage.value, index:index.value, id:reader.value, save,
}));
const listeners = computed(() => {
  const i = index.value;
  return {
    edited(name, changed) {
      if (changed) drafts.value.add(cacheKey(name,i));
      else drafts.value.delete(cacheKey(name,i));
      if (changed && name === tab.value) message.value = '';
    },
    navigate,
  };
});
async function navigate(name, i = index.value) {
  dialog.value = '';
  await router.push(weekLocation(name,i,phase(stage.value,i)));
  await nextTick();
  panel.value?.focus({ preventScroll:true });
}
function switchReader(event) {
  if (drafts.value.size && !window.confirm('Discard unsaved changes in ' + draftNames.value + '?')) {
    event.target.value = reader.value;
    return;
  }
  reader.value = event.target.value;
  rememberReader(state.value,reader.value);
}
const store = useReaderSession(), signedIn = store.user;
let active = true, timer;

async function edit(update, reset = false) {
  try {
    const result = await writeSeason(store,next => active ? update(next) : false,reset);
    if (!active || !result) return false;
    if (!state.value || state.value.start !== result.start) reader.value = activeReader(result,signedIn?.id);
    state.value = result;
    now.value = Date.now();
    error.value = '';
    return true;
  } catch (e) { error.value = e.message || 'Browser storage is unavailable.'; return false; }
}
async function save(action, success = signedIn ? 'Saved to your account.' : 'Saved in this browser.') {
  const id = reader.value, selected = index.value, start = state.value.start, activity = tab.value;
  const ok = await edit(next => {
    if (next.start !== start) throw new Error('This replay has restarted. Reload to continue.');
    applyAction(next, id, { index: selected, ...action }, Date.now());
  });
  if (ok && id === reader.value && selected === index.value && activity === tab.value) message.value = signedIn ? success.replace('in this browser','to your account') : success;
  return ok;
}
function refresh(event) {
  if (event.key === key || event.key === null) {
    try {
      const next = readSeason(store);
      if (!next) { edit(() => {}); return; }
      state.value = next; now.value = Date.now();
      if (!player.value) reader.value = 'reader';
    } catch { error.value = 'Could not read your saved season.'; }
  }
}
async function advance() {
  const from = stage.value, i = activeIndex.value;
  pending.value = true;
  if (await save({ type:dialog.value, from, index:i }, '')) {
    if (from >= 3) await navigate(from >= 4 ? 'Awards' : 'Recap',i);
    else await router.push(marketPath);
  }
  pending.value = false;
}
async function restart() {
  pending.value = true;
  if (await edit(() => {}, true)) {
    await router.push(marketPath);
  }
  pending.value = false;
}
watch([stage, reader, () => state.value?.start], () => { drafts.value.clear(); revealed.value = -1; scoresRevealed.value = false; });
watch(() => spoilers.hidden, () => { revealed.value = -1; scoresRevealed.value = false; });
watch(stage, () => { if (['advance','draftDay'].includes(dialog.value)) dialog.value = ''; });
watch([reader,index,tab], () => { message.value = ''; error.value = ''; });
function beforeUnload(event) {
  if (drafts.value.size) { event.preventDefault(); event.returnValue = ''; }
}
// VuePress renders layouts outside RouterView. Register at the router and
// retain in-progress entries when only the week or activity query changes.
const removeGuard = router.beforeEach((to, from) => to.path === from.path || !drafts.value.size ||
  window.confirm('Discard unsaved changes in ' + draftNames.value + '?'));
onMounted(async () => {
  if (!route.query.activity || route.query.activity === 'bingo') {
    await router.replace(marketPath);
    return;
  }
  if (['pool','predictions'].includes(route.query.activity)) {
    await router.replace(marketPath + '?view=markets');
    return;
  }
  await edit(() => {});
  if (!active) return;

  window.addEventListener('storage', refresh);
  window.addEventListener('beforeunload', beforeUnload);
  timer = setInterval(() => { now.value = Date.now(); }, 1000);
});
onBeforeUnmount(() => {
  active = false; removeGuard(); clearInterval(timer);
  window.removeEventListener('storage', refresh);
  window.removeEventListener('beforeunload', beforeUnload);
});
</script>
