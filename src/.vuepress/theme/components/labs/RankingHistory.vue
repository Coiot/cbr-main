<template>
  <div class="my-history" :class="{ expanded }">
    <div class="lab-line history-header">
      <div>
        <h3>{{ expanded ? 'My ranking history' : 'Power rankings' }}</h3>
        <p v-if="expanded">Average distance from each list, in places. A perfect match is 0.</p>
      </div>
      <div v-if="expanded && all.length" class="lab-switch" role="group" aria-label="Filter ranking entries">
        <button v-for="item in formats" :key="item" :aria-pressed="format === item" @click="format = item">{{ item }}</button>
      </div>
      <router-link v-else-if="!expanded" :to="rankingProfile">Ranking history <ReaderIcon name="right" :size="16"/></router-link>
    </div>

    <p v-if="failure || loadError" role="alert">Couldn’t refresh your ranking history. <button @click="retry">Retry</button></p>
    <p v-else-if="!rounds || !data" role="status">Checking saved rankings…</p>
    <div v-else-if="!entries.length" class="no-record">
      <template v-if="!all.length">
        <p>Save a full roster or top five to compare your picks with the community and the power rankers each week.</p>
        <router-link :to="editor">Make my rankings <ReaderIcon name="right" :size="16"/></router-link>
      </template>
      <p v-else>No {{ format.toLowerCase() }} entries. <button @click="format = 'All'">Show all</button></p>
    </div>
    <template v-else>
      <div v-if="scored.length" class="season-scores">
        <div class="totals">
          <div v-for="source in sources" :key="source.key" :class="source.key">
            <span class="name">{{ source.name }}</span>
            <span class="average">{{ gapLabel(stats[source.key].average) }}</span>
            <small v-if="stats[source.key].weeks">places off, {{ weeks(stats[source.key].weeks) }}</small>
            <small v-else>Waiting for other ballots</small>
            <small v-if="expanded && stats[source.key].weeks">{{ stats[source.key].exact }} of {{ stats[source.key].count }} positions exact</small>
          </div>
          <div v-if="expanded && stats.paired.weeks" class="paired">
            <strong>Which list was closer?</strong>
            <div class="bar" aria-hidden="true">
              <i v-for="key in ['community','tied','official']" :key="key" :class="key" :style="{flex:stats.paired[key]}"></i>
            </div>
            <div class="pair-labels">
              <span class="community">Community {{ stats.paired.community }}</span>
              <span>Ties {{ stats.paired.tied }}</span>
              <span class="official">Rankers {{ stats.paired.official }}</span>
            </div>
            <small>Across {{ weeks(stats.paired.weeks) }} with both results.</small>
          </div>
        </div>
        <div v-if="expanded" class="trend">
          <h4>Gap by episode</h4>
          <DistanceChart :points="points" :episode="scored[0].episode" @select="select"/>
        </div>
      </div>
      <div v-if="expanded" class="lab-line table-title">
        <h4>Weekly results</h4>
        <small>Open an episode to compare each civilization.</small>
      </div>
      <div v-if="expanded" class="record-table">
        <div class="entry labels">
          <span>Episode</span><span class="source">Entry</span><span>Community</span>
          <span>Rankers</span><span class="winner">Closer to</span><span></span>
        </div>
        <router-link v-for="row in entries" :key="row.episode" :to="row.to" class="entry" :data-episode="row.episode" :aria-label="describe(row)">
          <span class="episode"><strong>Ep. {{ row.episode }}</strong><small>{{ row.incomplete ? row.count + ' of 5' : row.full ? 'Full roster' : 'Top five' }}</small></span>
          <span class="source">{{ row.submitted ? 'Submitted' : 'Private draft' }}</span>
          <template v-if="row.result">
            <span class="community">{{ gapLabel(row.result.community?.average) }}</span>
            <span class="official">{{ gapLabel(row.result.official.average) }}</span>
            <span class="winner">{{ closer(row.result) || (row.alone ? 'Only your vote' : 'No votes') }}</span>
          </template>
          <span v-else class="pending">{{ row.incomplete ? 'Finish draft' : 'Awaiting results' }}</span>
          <ReaderIcon name="right" :size="16"/>
        </router-link>
      </div>
      <template v-else>
        <router-link v-for="row in entries.slice(0,2)" :key="row.episode" :to="row.to" class="recent">
          Episode {{ row.episode }}, {{ row.result ? 'Compare' : row.incomplete ? 'Finish draft' : 'Results pending' }} <ReaderIcon name="right" :size="16"/>
        </router-link>
      </template>
      <details v-if="expanded" class="method">
        <summary>How are my results calculated?</summary>
        <p>We use your submitted ballot when available. Otherwise we use your saved private draft. Changes to a draft won’t replace a submitted ballot.</p>
        <p>For each civilization you ranked, we count the places between your rank and each list’s rank. We average those distances for the week. Only the five picks on a top five count. Each scored week has equal weight in the season average.</p>
        <p>If you submitted a ballot, it counts toward the community result. A dash means there were no other ballots. Weeks without a comparison are left out of that average.</p>
      </details>
      <small v-if="expanded" class="privacy"><ReaderIcon name="eyeOff" :size="15"/> Based on rankings from your private saves. Hidden from shared profiles.</small>
    </template>
  </div>
</template>

<script setup>
import { useReaderSession } from './readerSession.mjs';
const store = useReaderSession();
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import loaders from '@temp/spotlightStats.js';
import { useCommunityRankings } from './useCommunityRankings.mjs';
import { rankingKey, rankingRounds } from './rankings.mjs';
import { distanceSummary } from './rankDistance.mjs';
import { rankingHistory, distancePoints, rankingProfile, closer, gapLabel } from './rankingRecord.mjs';
import { weekLocation, readLocation } from '../communitySeason/week.mjs';
import { phase } from '../communitySeason/seasonGame.mjs';
import DistanceChart from './DistanceChart.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ stage:Number, expanded:Boolean });
const router = useRouter();
const active = ref(true), rounds = shallowRef(null), drafts = shallowRef({}), loadError = ref(false);
const { data, failure, refresh } = useCommunityRankings(active);
const formats = ['All','Full roster','Top five'], format = ref('All');
const sources = [{key:'community',name:'Community'},{key:'official',name:'Power rankers'}];
const weeks = n => n + (n === 1 ? ' week' : ' weeks');
const editor = computed(() => {
  const i = readLocation({},props.stage).active;
  return weekLocation('Rankings',i,phase(props.stage,i));
});
const all = computed(() => rounds.value ? rankingHistory(rounds.value,data.value,drafts.value,props.stage) : []);
const entries = computed(() => all.value.filter(row => format.value === 'All' || row.full === (format.value === 'Full roster')));
const scored = computed(() => entries.value.filter(row => row.result));
const stats = computed(() => distanceSummary(scored.value.map(row => row.result)));
const points = computed(() => distancePoints(entries.value));
function describe(row) {
  const type = row.incomplete ? row.count+' of 5' : row.full ? 'Full roster' : 'Top five';
  const source = row.submitted ? 'Submitted' : 'Private draft';
  const result = row.result
    ? (row.result.community ? 'Community gap '+gapLabel(row.result.community.average) : 'No community result') +
      ', power rankers gap '+gapLabel(row.result.official.average)
    : row.incomplete ? 'Finish draft' : 'Awaiting results';
  return 'Episode '+row.episode+'. '+type+'. '+source+'. '+result;
}
function select(episode) {
  const row = scored.value.find(row => row.episode === episode);
  if (row) router.push(row.to);
}
function sync() {
  if (!active.value || !rounds.value) return;
  try {
    const snapshot = {};
    for (const n of rounds.value.keys()) snapshot[n] = store.getItem(rankingKey(n));
    drafts.value = snapshot;
    loadError.value = false;
  } catch { loadError.value = true; }
}
async function load() {
  try {
    rounds.value = rankingRounds((await loaders.s5()).default);
    sync();
  } catch { loadError.value = true; }
}
function retry() { load(); refresh(); }
function changed(event) { if (!event.key || event.key.startsWith(rankingKey(''))) sync(); }
onMounted(() => {
  load();
  window.addEventListener('storage',changed);
  window.addEventListener('focus',sync);
});
onActivated(() => { active.value = true; sync(); });
onDeactivated(() => { active.value = false; });
onBeforeUnmount(() => {
  active.value = false;
  window.removeEventListener('storage',changed);
  window.removeEventListener('focus',sync);
});
</script>

<style scoped>
.my-history {
  --rank-mint:var(--season-mint); --gold:var(--field-label-color);
  font-variant-numeric:tabular-nums; min-width:0; container:record / inline-size;
}
.my-history:not(.expanded) { padding-top:1rem; border-top:var(--lab-rule); margin-top:1.2rem; }
.my-history :is(h3,h4,p) { margin:0; }
.history-header h3 { font-size:1.18rem; }
.expanded h3 { font-size:1.5rem; }
.my-history p,.my-history small { color:var(--color-text-muted); line-height:1.4; }
.my-history p { margin:.35rem 0; }
.my-history a,.privacy,.pair-labels { display:flex; gap:.35rem; align-items:center; }
.my-history a { font-weight:700; min-height:44px; }
.history-header { margin-bottom:.45rem; }
.season-scores { display:grid; gap:1rem; margin:.4rem 0 .6rem; }
.expanded .season-scores { grid-template-columns:minmax(0,1fr) minmax(0,1.25fr); margin:1rem 0 1.4rem; }
.totals { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem 0; align-content:center; }
.expanded :is(.trend,.totals),.record-table { background:var(--panel-bg-color); border:1px solid var(--season-edge); border-radius:.8rem; }
.expanded :is(.trend,.totals) { padding:1.15rem; }
.totals > div { display:grid; gap:.25rem; align-content:start; }
.totals .official:nth-child(2) { border-left:var(--lab-rule); padding-left:1rem; }
.totals small { font-size:.88rem; }
.name { font-size:.9rem; font-weight:700; }
.average { font-size:1.6rem; font-weight:700; line-height:1.05; letter-spacing:-.035em; }
.expanded .average { font-size:2.15rem; }
.community { color:var(--gold); }
.official { color:var(--rank-mint); }
.totals .paired { grid-column:1/-1; border-top:var(--lab-rule); padding-top:.85rem; gap:.4rem; }
.bar { display:flex; gap:0; height:.45rem; border-radius:1rem; overflow:hidden; }
.bar i { background:currentColor; }
.bar .tied { color:var(--color-text-muted); }
.pair-labels { justify-content:space-between; flex-wrap:wrap; font-size:.91rem; font-weight:700; }
.my-history .recent { display:inline-flex; font-size:.94rem; margin-right:.85rem; }
.my-history h4 { font-size:1.12rem; }
.trend h4 { margin-bottom:.45rem; }
.table-title { margin:.4rem 0 .7rem; }
.my-history .entry { display:grid; grid-template-columns:1fr 1fr 1fr 1fr 1fr 1rem; gap:.5rem; padding:.75rem 1rem; color:var(--panel-text-color); }
.entry + .entry { border-top:var(--lab-rule); }
.entry .episode { display:flex; flex-wrap:wrap; align-items:baseline; gap:.25rem .55rem; }
.entry small,a.entry .source { color:var(--color-text-muted); font-size:.9rem; font-weight:500; }
.entry :is(.community,.official) { font-size:1.12rem; }
.entry .pending { grid-column:3 / -2; color:var(--color-text-muted); }
.entry svg { justify-self:end; color:var(--gold); }
.my-history .entry.labels { color:var(--color-text-muted); text-transform:uppercase; letter-spacing:.05em; font-size:.76rem; font-weight:700; }
a.entry:hover { background:var(--lab-soft); text-decoration:none; }
.method { margin-block:.6rem; }
.method summary { color:var(--gold); }
.method p { margin:0 0 .8rem; }
.privacy { font-size:.87rem; }
@container record (max-width:53rem) {
  .expanded .season-scores { grid-template-columns:minmax(0,1fr); }
  .my-history .entry { grid-template-columns:1.1fr 1fr 1fr 1fr 1.25fr 1rem; }
}
@container record (max-width:39rem) {
  .my-history .entry { padding:.65rem .7rem; grid-template-columns:1fr 1fr 1fr .8rem; gap:.3rem; }
  .entry .source,.entry .winner { display:none; }
  .entry .episode { display:grid; }
  .entry .pending { grid-column:2/-2; }
  .my-history .entry.labels { font-size:.68rem; letter-spacing:.025em; }
  .expanded :is(.trend,.totals) { padding:.85rem; }
  .totals .official:nth-child(2) { padding-left:.6rem; }
  .totals small { font-size:.81rem; }
  .lab-switch { width:100%; }
  .lab-switch button { padding-inline:.5rem; font-size:.88rem; }
  .pair-labels { font-size:.85rem; }
}
</style>
