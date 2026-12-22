<template>
  <section class="supporter-page lab personal-rankings" aria-label="Power Rankings">
    <LabHeader title="Power Rankings" :description="intro">
      <div v-if="numbers.length && (!weekly || weekReleased)" class="episode-picker" role="group" aria-label="Rankings episode">
        <button aria-label="Previous episode" :disabled="!position" @click="selectEpisode(numbers[position - 1])"><ReaderIcon name="left" /></button>
        <select aria-label="Choose an episode" :value="episode" @change="selectEpisode($event.target.value)">
          <option v-for="n in selectable" :key="n" :value="n">Episode {{ n }}</option>
        </select>
        <button aria-label="Next episode" :disabled="position === selectable.length - 1" @click="selectEpisode(numbers[position + 1])"><ReaderIcon name="right" /></button>
      </div>
    </LabHeader>
    <p v-if="error" role="alert">{{ error }} <button @click="load">Retry</button></p>
    <p v-else-if="!round" role="status">Loading the roster…</p>
    <section v-else-if="weekly && !weekReleased" class="supporter-panel protected-field">
      <h2>Rankings open on release day</h2>
      <p>Play through Episode {{ episode }} in the Cylinder Exchange to unlock this roster.</p>
      <router-link :to="marketPath">Back to Exchange <ReaderIcon name="next"/></router-link>
    </section>
    <p v-else-if="!spoilers.ready || (spoilers.hidden && !spoilers.progressReady)" role="status">Checking reading progress…</p>
    <section v-else-if="!showPicks" class="supporter-panel protected-field">
      <h2><SpoilerBadge placement="legend" concealed />Episode {{ episode }} roster hidden</h2>
      <p>The roster can reveal eliminations beyond your reading progress. Reveal it here to make your picks. The official order will stay hidden.</p>
      <div class="lab-actions">
        <router-link :to="episodePath" target="_blank" rel="noopener">Read Episode {{ episode }} <ReaderIcon name="outside" :size="16" /></router-link>
        <button @click="revealed = true"><ReaderIcon name="eye" />Reveal roster</button>
      </div>
    </section>
    <template v-else>
      <section v-if="results && !waiting && warnComparison && !revealedComparison" class="supporter-panel protected-field">
        <h2>Episode {{ episode }} results hidden</h2>
        <p>Comparing reveals the community and official rankings for this episode. Your spoiler settings won’t change.</p>
        <div class="lab-actions">
          <button @click="switchView(false)">Keep hidden</button>
          <button class="primary" @click="revealedComparison = true">Reveal rankings</button>
        </div>
      </section>
      <CommunityBoard v-else-if="results" :episode="episode" :rounds="rounds" :current="currentVote" :data="votes"
        :waiting="waiting" :failure="failure" :personal="personal" :has-draft="!!order.length" :prefer-mine="route.query.view === 'compare'"
        :warn="warnComparison && !revealedComparison" :temporary="temporary" @select="selectEpisode"
        @edit="switchView(false)" @draft="preferDraft = $event" @retry="refresh" />
      <template v-else>
        <div class="controls" ref="controls" tabindex="-1">
          <CommunityEntry :episode="episode" :size="field.length" :order="preview ? empty : order" :round="currentVote"
            :ready="!!votes" :saving="saving" :submit="submit" :failure="failure"
            :locked="currentVote?.status !== 'open'" @retry="refresh" @submitted="afterSubmit">
            <div class="lab-actions history">
              <select :value="short ? 'five' : 'full'" aria-label="Ranking format" @change="setFormat">
                <option value="full">Full roster, {{ field.length }}</option>
                <option value="five">Top five</option>
              </select>
              <button aria-haspopup="dialog" @click="dialog = 'options'"><ReaderIcon name="layers" :size="16"/>Draft options</button>
              <button aria-label="Undo" title="Undo" :disabled="!past.length" @click="travel(past, future, 'Undone')"><ReaderIcon name="retry"/></button>
              <button aria-label="Redo" title="Redo" :disabled="!future.length" @click="travel(future, past, 'Redone')"><ReaderIcon class="redo" name="retry"/></button>
            </div>
            <template #actions>
              <button v-if="preview" class="primary" @click="apply(displayed,'Full roster saved')">Save this order</button>
              <button v-else-if="shortPreview.length === 5" class="primary" @click="apply(shortPreview,'Top five saved')">Save top five</button>
              <button v-else-if="!short" aria-haspopup="dialog" @click="dialog = 'share'">Share</button>
              <button v-if="!waiting" @click="switchView(true)">
                View results <ReaderIcon name="right" :size="15"/><SpoilerBadge v-if="warnComparison" placement="corner" concealed />
              </button>
            </template>
          </CommunityEntry>
          <div class="lab-line save-line">
            <small role="status">
              <ReaderIcon :name="temporary || preview || !order.length ? 'info' : 'check'" :size="16"/>
              {{ notice }}
            </small>
            <template v-if="store.user && temporary && unsaved.has(episode)">
              <button type="button" @click="useAccountDraft">Load account draft</button>
              <button type="button" @click="save(order,'Draft updated')">Save this version</button>
            </template>
            <router-link :to="episodePath" target="_blank" rel="noopener">Read Episode {{ episode }} <ReaderIcon name="outside" :size="16" /></router-link>
          </div>
        </div>

        <RankingChanges v-if="moves.length && short" :moves="moves" :episode="episode" />
        <RankingList v-if="!short" :key="episode" :order="displayed" :profiles="roster" :episode="episode"
          :last-draft="lastDraft" :published="safeOfficial" @edit="apply" />
        <RankingFive v-else :key="episode" :has-moves="!!moves.length" :field="field" :order="shortPreview.length ? shortPreview : order"
          :suggested="!!shortPreview.length" :profiles="roster"
          @edit="apply" @done="backToTop" @share="dialog = 'share'" />

        <div v-if="!short" class="lab-actions list-end">
          <button @click="backToTop"><ReaderIcon name="top" />Back to top</button>
        </div>
        <LabDialog v-if="dialog === 'short'" title="Keep only your top five?" @dismiss="dialog = ''">
          <p>This removes the lower {{ field.length - 5 }} ranks from your Episode {{ episode }} draft. You can undo until you leave this episode.</p>
          <div class="lab-actions">
            <button @click="dialog = ''">Cancel</button>
            <button class="primary" @click="start(order.slice(0,5),'Top five kept')">Keep top five</button>
          </div>
        </LabDialog>

        <LabDialog v-if="dialog === 'options'" title="Draft options" @dismiss="dialog = ''">
          <p>Choose a starting point for Episode {{ episode }}. You can undo this change until you leave the episode.</p>
          <div class="starters">
            <button v-if="previous.length" @click="start(previous, 'Draft copied')">
              My Episode {{ episode - 1 }} ranking <small>Keep {{ previous.length }} returning {{ previous.length === 1 ? 'civilization' : 'civilizations' }} in your order.</small>
            </button>
            <button v-if="previousOfficial.length && previousPublished" @click="start(previousOfficial, 'Previous official order copied')">
              Official Episode {{ episode - 1 }} rankings <SpoilerBadge :to="'/albums/pr/s5pr' + (episode - 1) + '/'" /><small>Reveal the previous order for this field.</small>
            </button>
            <button @click="start(field, 'Alphabetical order applied')">
              Alphabetical list <small>Start with all {{ field.length }} civilizations.</small>
            </button>
            <button :disabled="!order.length" @click="start([], 'Draft cleared')">
              Clear this draft <small>Restore the unsaved starting order. Other episodes stay as they are.</small>
            </button>
          </div>
        </LabDialog>
      </template>
      <RankingShare v-if="dialog === 'share'" :moves="moves" :episode="episode" :order="order" :profiles="roster" @dismiss="dialog = ''" />
    </template>
  </section>
</template>

<script setup>
import { useReaderSession } from '../components/labs/readerSession.mjs';
import { computed, inject, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import loaders from '@temp/spotlightStats.js';
import { getEdition } from '../../data/editions.js';
import { aliases, normalizeName } from '../../data/historyLinks.mjs';
import { carryOrder, rankingPreview, draftMovement, rankingKey as key, rankingRounds, restoreDraft, serializeDraft } from '../components/labs/rankings.mjs';
import { marketPath, seasonKey } from '../components/communitySeason/week.mjs';
import { episodes } from '../components/communitySeason/seasonData.mjs';
import { phase, stageAt, timeAt } from '../components/communitySeason/seasonGame.mjs';
import { reachedEnd } from '../components/spoilers/previewModel.mjs';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import LabHeader from '../components/labs/LabHeader.vue';
import LabDialog from '../components/labs/LabDialog.vue';
import CommunityBoard from '../components/labs/CommunityBoard.vue';
import CommunityEntry from '../components/labs/CommunityEntry.vue';
import { useCommunityRankings } from '../components/labs/useCommunityRankings.mjs';
import { personalRanking } from '../components/labs/rankingRecord.mjs';
import RankingChanges from '../components/labs/RankingChanges.vue';
import RankingFive from '../components/labs/RankingFive.vue';
import RankingList from '../components/labs/RankingList.vue';
import RankingShare from '../components/labs/RankingShare.vue';

const router = useRouter(), route = useRoute();
const spoilers = inject('spoilers'), revealed = ref(false);
const episode = ref(1), rounds = shallowRef(new Map()), roster = shallowRef(new Map());
const numbers = computed(() => [...rounds.value.keys()].sort((a, b) => a - b));
const episodePath = computed(() => '/albums/s5/Episode' + episode.value + '/');
const position = computed(() => numbers.value.indexOf(episode.value));
const round = computed(() => rounds.value.get(episode.value));
const rankingPath = computed(() => '/albums/pr/s5pr' + episode.value + '/');
const warnComparison = computed(() => {
  // Rank 1 occupies the last slide, including any graveyard pages at the front.
  const count = Number(round.value[0].to.split('#scene-')[1]);
  return spoilers.hidden && !reachedEnd(spoilers.records[rankingPath.value], count);
});
const field = computed(() => round.value.map(row => row.name).sort((a, b) => a.localeCompare(b, 'en')));
const order = ref([]), prior = ref([]), empty = [];
const before = computed(() => rounds.value.get(episode.value - 1)?.map(row => row.name) || []);
const lastDraft = computed(() => votes.value?.rounds.find(row => row.episode === episode.value - 1)?.mine ?? prior.value);
const previous = computed(() => lastDraft.value.length ? carryOrder(lastDraft.value,before.value,field.value) : []);
const previousOfficial = computed(() => before.value.length ? carryOrder(before.value,before.value,field.value) : []);
const moves = computed(() => draftMovement(order.value, lastDraft.value));
const short = ref(false), shortPreview = ref([]);
const preview = computed(() => !short.value && order.value.length < field.value.length);
const previousPublished = computed(() => votes.value && (!votes.value.scheduled ||
  votes.value.rounds.some(r => r.episode === episode.value - 1 && r.status === 'closed')));
const safeOfficial = computed(() => {
  if (!previousPublished.value) return [];
  const before = rounds.value.get(episode.value - 1);
  if (!before) return [];
  const path = '/albums/pr/s5pr' + (episode.value - 1) + '/';
  if (spoilers.hidden && !reachedEnd(spoilers.records[path], Number(before[0].to.split('#scene-')[1]))) return [];
  return before.map(row => row.name);
});
// A cleared local draft can still have a submitted ballot. Start from the
// submitted order before last week's ranking, without overwriting either.
const seedOrder = computed(() => order.value.length ? order.value : currentVote.value?.mine || []);
const displayed = computed(() => preview.value
  ? rankingPreview(seedOrder.value, field.value, previous.value, safeOfficial.value) : order.value);
const notice = computed(() => {
  if (shortPreview.value.length) {
    const source = currentVote.value?.mine ? 'your ballot' : 'your Ep. '+(episode.value - 1)+' ranking';
    return 'Unsaved picks from '+source+'. Changes save privately.';
  }
  if (temporary.value || !preview.value) return status.value;
  const source = !order.value.length && currentVote.value?.mine ? 'Your submitted ballot'
    : previous.value.length ? 'Your Ep. ' + (episode.value - 1) + ' ranking'
    : safeOfficial.value.length ? 'Official Ep. ' + (episode.value - 1) + ' order' : 'Alphabetical order';
  const saved = order.value.length ? order.value.length + (order.value.length === 1 ? ' pick' : ' picks') + ' saved' : 'Unsaved';
  const warning = damaged.value ? 'Couldn’t restore draft. ' : '';
  return warning + saved + ', ' + source + '. Changes save privately.';
});
const damaged = ref(false);
const revealedComparison = ref(false), preferDraft = ref(false);
const error = ref(''), status = ref(''), temporary = ref(false);
const past = ref([]), future = ref([]), dialog = ref(''), controls = ref(null);
const store = useReaderSession();
const locationLabel = store.user ? 'to your account' : 'in this browser';
const unsaved = new Map(), edits = new Map();
const weekIndex = computed(() => episodes.findIndex(e => e.number === episode.value));
const weekly = computed(() => route.query.replay === '1' && weekIndex.value >= 0);
const releasedThrough = ref(episodes[0].number - 1);
const selectable = computed(() => route.query.replay === '1'
  ? numbers.value.filter(n => n <= releasedThrough.value) : numbers.value);
const weekStatus = ref('upcoming');
const weekReleased = computed(() => ['ballot','closed'].includes(weekStatus.value));
const showPicks = computed(() => !!round.value && !error.value && (!weekly.value || weekReleased.value) &&
  spoilers.ready && (!spoilers.hidden || (spoilers.progressReady && (revealed.value || !spoilers.warns(rankingPath.value)))));
const { data:votes, saving, failure, refresh, submit } = useCommunityRankings(showPicks);
const currentVote = computed(() => votes.value?.rounds.find(r => r.episode === episode.value));
const waiting = computed(() => (weekly.value && weekStatus.value !== 'closed') ||
  !votes.value || (votes.value.scheduled && currentVote.value?.status !== 'closed'));
// Legacy community and comparison links open one set of standings. Explicit
// draft links keep the editor open even when a poll closes during an edit.
const results = computed(() => ['community','compare'].includes(route.query.view) ||
  (!route.query.view && !past.value.length && (currentVote.value?.status === 'closed' ||
    (weekly.value && weekStatus.value === 'closed'))));
const personal = computed(() => results.value && showPicks.value && !waiting.value &&
  (!warnComparison.value || revealedComparison.value)
  ? personalRanking(round.value,currentVote.value,order.value,preferDraft.value) : null);
const intro = computed(() => {
  if (results.value) return 'Compare your picks with the community and power rankers.';
  if (votes.value && waiting.value) return 'Rank your favorites before the weekly vote closes.';
  return 'Rank the full roster or choose a top five.';
});
let nextChange;
function refreshWeek() {
  clearTimeout(nextChange);
  if (route.query.replay !== '1') return;
  try {
    const clock = JSON.parse(store.getItem(seasonKey));
    if (!Number.isFinite(clock?.start) || !Number.isFinite(clock.offset)) throw new Error();
    const now = Date.now(), stage = stageAt(clock,now);
    releasedThrough.value = episodes[0].number - 1 + Math.min(episodes.length,Math.ceil(stage / 2));
    weekStatus.value = weekly.value ? phase(stage,weekIndex.value) : 'closed';
    if (stage < episodes.length * 2) nextChange = setTimeout(refreshWeek, timeAt(clock,stage) - now - clock.offset);
  } catch {
    releasedThrough.value = episodes[0].number - 1;
    weekStatus.value = 'upcoming';
  }
  if (waiting.value) {
    revealedComparison.value = false;
    if (!weekReleased.value) dialog.value = '';
  }
}
watch([weekly,weekIndex,() => route.query.replay],refreshWeek);
watch(waiting, locked => { if (locked) { revealedComparison.value = false; dialog.value = ''; } });

function read(number) {
  if (unsaved.has(number)) return unsaved.get(number);
  try { return store.getItem(key(number)); } catch { temporary.value = true; return null; }
}

function previousDraft(number) {
  prior.value = before.value.length ? restoreDraft(read(number - 1),before.value) || [] : [];
}

function visit(number) {
  if (!rounds.value.has(number)) return;
  if (episode.value !== number) revealed.value = false;
  episode.value = number;
  preferDraft.value = false;
  past.value = []; future.value = []; revealedComparison.value = false; dialog.value = '';
  temporary.value = unsaved.has(number);
  const raw = read(number), saved = restoreDraft(raw, field.value);
  order.value = saved || [];
  shortPreview.value = [];
  damaged.value = !!raw && !saved;
  // Preview the whole field even for a saved shortlist. An untouched preview
  // never replaces the reader's explicit picks in storage.
  short.value = ['resume','compare'].includes(route.query.view) && !!saved?.length && saved.length < field.value.length;
  previousDraft(number);
  status.value = temporary.value ? 'Storage unavailable. This draft is temporary.' :
    saved?.length ? 'Draft saved ' + locationLabel + '.' : raw ? 'The saved draft could not be restored.' : 'Changes save ' + locationLabel + '.';
  if (read('last') !== String(number)) void store.save(key('last'),String(number)).catch(() => {});
}

async function load() {
  error.value = '';
  try {
    const { default: profiles } = await loaders.s5();
    const leaders = new Map(getEdition('s5').competitors.map(c => [c.name, c.leader.trim()]));
    roster.value = new Map(profiles.map(({ name, emblem }) => {
      const leader = leaders.get(name);
      const search = normalizeName([name, leader, ...(aliases.s5[name] || [])].join(' '));
      return [name, { name, leader, emblem, search }];
    }));
    rounds.value = rankingRounds(profiles);
    if (!numbers.value.length) throw new Error();
    const preferred = [route.query.episode, read('last'), 1, numbers.value[0]]
      .find(n => /^\d+$/.test(n) && rounds.value.has(Number(n)));
    visit(Number(preferred));
    refreshWeek();
  } catch { error.value = 'Could not load the Season 5 rankings.'; }
}
function selectEpisode(number) {
  if (number == null || !selectable.value.includes(Number(number))) return;
  router.replace({ path:route.path, query:{ ...route.query, episode:String(number),
    view:results.value ? (route.query.view === 'compare' ? 'compare' : 'community') : undefined } });
}
function switchView(board) {
  if (board === results.value) return;
  if (!board) short.value = !!order.value.length && order.value.length < field.value.length;
  router.push({ path:route.path, query:{ ...route.query, episode:String(episode.value), view:board ? 'community' : 'resume' } });
}
function afterSubmit() {
  if (!waiting.value && !warnComparison.value) switchView(true);
}
watch(() => route.query.view, () => {
  preferDraft.value = revealedComparison.value = false;
  shortPreview.value = [];
  dialog.value = '';
});
watch(() => spoilers.hidden, () => {
  revealed.value = revealedComparison.value = false;
  dialog.value = '';
});
watch(() => route.query.episode, value => {
  if (value != null && Number(value) !== episode.value) visit(Number(value));
});

async function save(next, notice) {
  order.value = next;
  shortPreview.value = [];
  const number = episode.value, edit = Symbol();
  const raw = next.length ? serializeDraft(next, field.value) : null;
  edits.set(number,edit);
  unsaved.set(number,raw);
  temporary.value = false;
  status.value = 'Saving draft…';
  try {
    await store.save(key(number),raw);
    if (edits.get(number) !== edit) return;
    unsaved.delete(number);
    if (episode.value !== number) return;
    temporary.value = false;
    damaged.value = false;
    status.value = next.length ? notice + ', Saved ' + locationLabel : 'No saved picks. Edits save automatically.';
  } catch (error) {
    if (edits.get(number) !== edit || episode.value !== number) return;
    temporary.value = true;
    status.value = store.user ? error.message + ' This draft is temporary.' : 'Storage unavailable. This draft is temporary.';
  }
}
function useAccountDraft() {
  const local = { order:order.value, short:short.value };
  unsaved.delete(episode.value);
  visit(episode.value);
  past.value.push(local);
  status.value = 'Account draft loaded. Undo restores your temporary version.';
}
function apply(next, notice = 'Order updated', asShort = short.value) {
  if (!shortPreview.value.length && order.value.length === next.length && next.every((name, i) => name === order.value[i])) return;
  past.value.push({ order:order.value, short:short.value });
  if (past.value.length > 100) past.value.shift();
  future.value = [];
  short.value = asShort;
  save(next, notice);
}
function travel(from, to, notice) {
  to.push({ order:order.value, short:short.value });
  const snapshot = from.pop();
  short.value = snapshot.short;
  save(snapshot.order, notice);
}
function start(next, notice) {
  dialog.value = '';
  apply(next, notice, !!next.length && next.length < field.value.length);
}
function setFormat(event) {
  shortPreview.value = [];
  if (event.target.value === 'full') short.value = false;
  else if (preview.value) {
    short.value = true;
    if (!order.value.length) shortPreview.value = (currentVote.value?.mine ?? previous.value).slice(0,5);
  } else {
    event.target.value = 'full';
    dialog.value = 'short';
  }
}
async function backToTop() {
  await nextTick();
  controls.value?.focus({ preventScroll: true });
  controls.value?.scrollIntoView({ block: 'start' });
}
function sync(event) {
  if (event.key === null || event.key === seasonKey) refreshWeek();
  if (round.value && event.key === key(episode.value - 1)) previousDraft(episode.value);
  if (!round.value || (event.key !== null && event.key !== key(episode.value)) || temporary.value || unsaved.has(episode.value)) return;
  visit(episode.value);
  status.value = 'Draft updated in another session.';
}
onMounted(() => { load(); window.addEventListener('storage', sync); });
onBeforeUnmount(() => { clearTimeout(nextChange); window.removeEventListener('storage', sync); });
</script>

<style scoped>
.personal-rankings {
  --rank-mint:#8cdeb9; --rank-loss:#f9a193;
  --rank-edge:color-mix(in srgb,#bc9656 55%, var(--panel-border-color));
  --rank-blue:linear-gradient(110deg,#122b2b,#1c4a41);
}
:global(html[data-theme="light"] .personal-rankings) { --rank-mint:#126038; --rank-loss:#953e30; }
.episode-picker { display:flex; align-items:center; gap:.35rem; font-weight:700; }
.episode-picker select { appearance:auto; width:auto; text-align:center; }
.episode-picker button { width:44px; padding:0; }
.protected-field { max-width:36rem; margin:1.4rem auto; }
.protected-field h2, .protected-field a { display:flex; gap:.65rem; align-items:center; }
.protected-field h2 { font-size:1.35rem; }
.protected-field a { min-height:44px; font-weight:700; }
.protected-field .lab-actions { justify-content:space-between; }
.controls { scroll-margin-top:calc(var(--navbar-height) + .8rem); }
.controls:focus { outline:none; }
.controls .history { margin-right:auto; gap:.15rem; }
.history button, .save-line a { background:transparent; border-color:transparent; font-size:.92rem; }
.history button[aria-label] { width:44px; padding:0; }
.redo { transform:scaleX(-1); }
.save-line { min-height:44px; margin:.08rem 0 .42rem; }
.save-line a, .save-line small { display:flex; align-items:center; gap:.42rem; }
.save-line small { flex:1; }
.save-line a { min-height:44px; font-weight:700; }
.save-line svg { color:var(--field-label-color); }
.controls :deep(button:has(.spoiler-badge)) { margin-right:.5rem; }
.controls select { appearance:auto; width:auto; font-weight:700; }
.personal-rankings .list-end { margin-top:1rem; justify-content:center; }
.starters { display:grid; gap:.5rem; }
.starters button { display:grid; justify-content:stretch; text-align:start; gap:.2rem; }
.starters button small { font-weight:400; }
@container lab (max-width:55rem) {
  .controls .history button { padding-inline:.4rem; }
}
@container lab (max-width:45rem) {
  .controls .lab-line { gap:.25rem; }
  .controls button,.controls select { font-size:.9rem; padding-inline:.55rem; }
  .save-line { margin:.25rem 0 .65rem; }
  .save-line a { display:none; }
}
@container lab (max-width:34rem) {
  .controls :deep(.entry-actions) { flex-basis:100%; }
  .history button[aria-label] { width:36px; }
  .controls .history { gap:0; }
  .controls button,.controls select,.controls :deep(.entry-actions button) { padding-inline:.38rem; font-size:.85rem; }
  .save-line small { font-size:.84rem; line-height:1.35; }
}
@container lab (max-width:23rem) {
  .personal-rankings :deep(.lab-header h1) { font-size:1.55rem; }
  .controls .history button[aria-label] { width:32px; }
  .controls button,.controls select { padding-inline:.25rem; font-size:.8rem; }
  .controls .history button[aria-haspopup] svg { display:none; }
}
</style>
