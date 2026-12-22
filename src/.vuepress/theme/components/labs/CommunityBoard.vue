<template>
  <section class="community-board ranking-view" :class="{ comparing:personal }" aria-label="Community standings">
    <div class="board-header">
      <h2 v-if="log">Through Episode {{ episode }}</h2>
      <h2 v-else>Episode {{ episode }} <span v-if="current">({{ current.count }} {{ current.count === 1 ? 'ballot' : 'ballots' }})</span></h2>
      <div class="lab-actions">
        <button v-if="!log" :class="{ primary:!personal }" @click="$emit('edit')">
          {{ hasDraft || current?.mine ? 'Edit rankings' : 'Rank civilizations' }} <ReaderIcon name="right" :size="15"/>
        </button>
        <button v-if="voted" :aria-pressed="log" @click="log = !log"><ReaderIcon :name="log ? 'list' : 'history'" :size="17"/> {{ log ? 'Weekly board' : 'Season results' }}</button>
        <button v-if="warn && !revealed && (!waiting || previousVote)" @click="revealed = true"><ReaderIcon name="eye" :size="17"/> Show power rankers</button>
        <button class="about" aria-haspopup="dialog" aria-label="How it works" title="How it works" @click="rules = true"><ReaderIcon name="info" :size="19"/></button>
      </div>
    </div>
    <p v-if="failure" role="alert">{{ failure }} <button @click="$emit('retry')">Retry</button></p>
    <div v-if="!data && !failure" class="supporter-panel" role="status">Fetching community ballots…</div>
    <template v-else-if="data">
      <div v-if="log && voted" class="season-log">
        <div class="record">
          <strong>{{ voted }} {{ voted === 1 ? 'episode' : 'episodes' }} ranked</strong>
          <span v-if="comparable.length">Readers and power rankers agreed on #1 in <b>{{ comparable.filter(r => r.agree).length }} of {{ comparable.length }}</b>.</span>
          <span>Choose an episode to see its standings.</span>
        </div>
        <div class="standings">
          <div class="labels log-row"><span>Ep.</span><span>Reader #1</span><span>Score</span><span>Rankers #1</span><span>Ballots</span></div>
          <button v-for="week in record" :key="week.episode" class="log-row" @click="openWeek(week.episode)">
            <b>{{ week.episode }}</b>
            <span class="identity"><FavoriteCivIcon :civ="week.readers[0].name"/>{{ week.readers[0].name }}{{ week.readers.length > 1 ? ' +' + (week.readers.length - 1) : '' }}</span>
            <span class="score">{{ week.readers[0].score.toFixed(1) }}</span>
            <span class="identity"><FavoriteCivIcon v-if="week.ranker" :civ="week.ranker"/>{{ week.ranker || '—' }}</span>
            <span>{{ week.count }}</span>
          </button>
        </div>
      </div>
      <template v-else>
        <div v-if="!rows.length" class="empty-board supporter-panel">
          <template v-if="!current || current.status === 'pending'">
            <h3>Voting isn’t open for this episode</h3>
            <p>Choose another episode to see the community rankings.</p>
          </template>
          <template v-else-if="waiting">
            <h3>Results appear when voting closes</h3>
            <p>{{ current.mine ? 'Your ballot is in.' : 'Submit your ranking to take part.' }} The community and power rankers’ lists stay hidden until the vote ends.</p>
          </template>
          <template v-else-if="current.status === 'closed'">
            <h3>No ballots this week</h3>
            <p>This episode will appear as a gap in the community history.</p>
          </template>
          <template v-else>
            <h3>Who should be number one?</h3>
            <p>Submit the first ballot for Episode {{ episode }}. Each reader’s ranking contributes equally to the community score.</p>
            <p v-if="hasOfficials">Explore the power rankers’ season history below. The readers’ line starts with the first submission.</p>
          </template>
          <button v-if="previousVote" @click="$emit('select',previousVote.episode)">See Episode {{ previousVote.episode }} results <ReaderIcon name="right" :size="16"/></button>
        </div>

        <template v-if="personal">
          <div v-if="personal.differs" class="compare-source">
            <label>Compare with
              <select :value="personal.submitted ? 'ballot' : 'draft'" aria-label="Compare using" @change="$emit('draft',$event.target.value === 'draft')">
                <option value="ballot">Submitted ballot</option>
                <option value="draft">Current draft</option>
              </select>
            </label>
            <small>Your history uses your submitted ballot.</small>
          </div>
          <RankingBreakdown :personal="personal" :temporary="temporary" @reveal="showPick"/>
        </template>
        <div v-else-if="cards.length" class="benchmarks">
          <button v-for="card in cards" :key="card.label" @click="inspect(card.name)" :title="'Track ' + card.name">
            <FavoriteCivIcon :civ="card.name"/>
            <span><small>{{ card.label }}</small><strong>{{ card.name }}</strong><span>{{ card.detail }}</span></span>
          </button>
        </div>

        <div v-if="rows.length || previousVote || official.size" class="board-layout" :class="{ historyOnly:!rows.length }">
          <section v-if="rows.length" class="list">
            <div class="tools">
              <label><ReaderIcon name="search" :size="18"/><input type="search" v-model="search" placeholder="Search" aria-label="Search community rankings"/></label>
              <select v-model="sort" aria-label="Sort community rankings">
                <option v-if="personal" value="mine">My rank</option>
                <option v-if="hasVotes" value="community">Community rank</option>
                <option v-if="hasOfficials" value="rankers">Power rankers</option>
                <option v-if="personal?.result.community" value="communityGap">My gaps with readers</option>
                <option v-if="personal" value="officialGap">My gaps with rankers</option>
                <option v-if="hasVotes && hasOfficials" value="gap">Readers vs. rankers</option>
                <option v-if="hasMoves" value="rise">Biggest rises</option>
                <option v-if="hasMoves" value="fall">Biggest falls</option>
                <option v-if="hasVotes" value="first">Most firsts</option>
              </select>
            </div>
            <div class="standings rank-board" ref="standings" :class="{ solo:!hasVotes }">
              <div class="standing labels">
                <span>Civilization</span>
                <span v-if="personal">Mine</span>
                <span v-if="hasVotes">Readers</span>
                <span>Rankers</span>
                <span v-if="!personal">Gap</span>
                <span v-if="hasVotes" class="points">Score</span>
                <span v-if="hasVotes" class="week">Move</span>
              </div>
              <button v-for="row in filtered" :key="row.name" class="standing" :aria-pressed="selected === row.name"
                :aria-label="describe(row)" :data-civ="row.name" @click="inspect(row.name)">
                <span class="identity">
                  <FavoriteCivIcon :civ="row.name"/><span>{{ row.name }}<small v-if="row.move" :class="tone(row.move)">{{ delta(row.move) }} this week</small></span>
                </span>
                <span v-if="personal" :class="{ 'my-rank':row.mine }">{{ row.mine || '—' }}</span>
                <b v-if="hasVotes" class="readers">{{ row.rank }}<small v-if="row.communityGap != null">{{ difference(row.communityGap) }}</small></b>
                <b class="official">{{ row.official ?? '—' }}<small v-if="row.officialGap != null">{{ difference(row.officialGap) }}</small></b>
                <span v-if="!personal" :class="tone(row.gap)">{{ delta(row.gap) }}</span>
                <span v-if="hasVotes" class="points">{{ row.score.toFixed(1) }}</span>
                <span v-if="hasVotes" class="week" :class="tone(row.move)">{{ delta(row.move) }}</span>
              </button>
              <div v-if="!filtered.length" class="no-match">No matches. <button @click="search = ''">Clear search</button></div>
            </div>
            <small v-if="hasVotes">Move tracks last week’s community rank. The community score runs from 0 to 100.</small>
          </section>
          <aside ref="history" class="history supporter-panel" :class="{ expanded:historyExpanded }" aria-label="Season history">
            <button v-if="rows.length" class="expand" :aria-expanded="historyExpanded" @click="historyExpanded = !historyExpanded">
              <ReaderIcon name="chart" :size="18"/> {{ historyExpanded ? 'Hide season history' : 'Track a civilization' }}
              <ReaderIcon :name="historyExpanded ? 'minus' : 'plus'" :size="16"/>
            </button>
            <div class="history-body">
              <div class="history-head">
                <h3>Season history</h3>
                <small>{{ voted }} {{ voted === 1 ? 'round' : 'rounds' }} scored</small>
              </div>
              <label class="tracker">
                <FavoriteCivIcon :civ="selected"/>
                <select v-model="selected" aria-label="Track a civilization">
                  <option v-for="name in choices" :key="name" :value="name">{{ name }}</option>
                </select>
              </label>
              <RankHistory v-if="selected" :name="selected" :episode="episode" :points="points" @select="$emit('select',$event)"/>
              <dl v-if="chosen?.rank">
                <div><dt>Mean place</dt><dd>{{ chosen.average.toFixed(2) }}</dd></div>
                <div><dt>Firsts</dt><dd>{{ chosen.firsts }}</dd></div>
                <div v-if="personal"><dt>My rank</dt><dd>{{ chosen.mine || '—' }}</dd></div>
                <div v-else><dt>Move</dt><dd>{{ delta(chosen.move) }}</dd></div>
              </dl>
              <p v-else-if="rows.length && !chosen">{{ selected }} is absent from this week’s field.</p>
              <router-link v-if="officialLink" :to="officialLink" target="_blank" rel="noopener">Read the rankers’ entry <ReaderIcon name="outside" :size="15"/></router-link>
              <button v-if="rows.length" class="jump" @click="returnToList">Back to standings <ReaderIcon name="top" :size="16"/></button>
            </div>
          </aside>
        </div>
      </template>
    </template>
    <LabDialog v-if="rules" title="Community scoring" @dismiss="rules = false">
      <p>Each reader gets one ballot per episode. Submit a full ranking or a top five. You can replace or withdraw your ballot while voting is open.</p>
      <p>We average each civilization’s position across ballots. On a top five, all other civilizations share the average of the remaining places.</p>
      <p>The score runs from 100 for unanimous first to 0 for unanimous last. Equal averages tie. A score of 50 represents the middle of that week’s field.</p>
      <p>Move shows the change in community rank since last week. Gap shows where readers placed a civilization relative to the power rankers. A plus sign means higher.</p>
      <p>Your comparison counts the absolute distance from each list, averaged over the positions you ranked. It takes at least one other voter to get a community comparison.</p>
      <p>{{ data?.scheduled ? 'Both lists appear after voting closes.' : 'This Season 5 archive accepts revisions. Weekly replay results appear after that episode’s ballot closes.' }}</p>
    </LabDialog>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { comparisonSeries } from '../../../../shared/communityRankings.mjs';
import { normalizeName } from '../../../data/historyLinks.mjs';
import FavoriteCivIcon from '../account/FavoriteCivIcon.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import LabDialog from './LabDialog.vue';
import { rankingStandings, sortStandings } from './rankings.mjs';
import RankingBreakdown from './RankingBreakdown.vue';
import RankHistory from './RankHistory.vue';

const props = defineProps({
  data:Object, episode:Number, rounds:Map, waiting:Boolean, warn:Boolean, failure:String, current:Object,
  personal:Object, temporary:Boolean, preferMine:Boolean, hasDraft:Boolean,
});
const emit = defineEmits(['select','edit','draft','retry']);
const log = ref(false);
function openWeek(episode) { log.value = false; emit('select',episode); }
const search = ref(''), sort = ref('community'), selected = ref('');
const history = ref(null), standings = ref(null), historyExpanded = ref(false);
const rules = ref(false), revealed = ref(false);
const hasOfficials = computed(() => !props.warn || revealed.value);
const timeline = computed(() => {
  const votes = new Map(props.data?.rounds.map(r => [r.episode,r]));
  return [...props.rounds.keys()].filter(n => n <= props.episode).sort((a,b) => a-b).map(episode => {
    const week = votes.get(episode);
    const hidden = (props.waiting && episode === props.episode) || (props.data?.scheduled && week?.status !== 'closed');
    return week && !hidden ? week : {episode,rows:[],count:0};
  });
});
const voted = computed(() => timeline.value.filter(r => r.rows.length).length);
const previousVote = computed(() => timeline.value.findLast(r => r.episode < props.episode && r.rows.length));
const official = computed(() => {
  const source = new Map();
  if (hasOfficials.value) for (const week of timeline.value) {
    if ((props.waiting && week.episode === props.episode) || (props.data?.scheduled && week.status !== 'closed')) continue;
    source.set(week.episode,props.rounds.get(week.episode));
  }
  return source;
});
const record = computed(() => timeline.value.filter(r => r.rows.length).map(r => {
  const readers = r.rows.filter(row => row.rank === 1);
  const ranker = official.value.get(r.episode)?.[0]?.name;
  return {episode:r.episode, readers, ranker, count:r.count, agree:readers.some(row => row.name === ranker)};
}).reverse());
const comparable = computed(() => record.value.filter(r => r.ranker));
const points = computed(() => comparisonSeries(timeline.value,official.value,selected.value));
const choices = computed(() => {
  const current = props.rounds.get(props.episode) || [];
  const names = new Set(current.map(row => row.name));
  for (const week of timeline.value) for (const row of week.rows) names.add(row.name);
  return [...names].sort((a,b) => a.localeCompare(b,'en'));
});
const hasVotes = computed(() => !props.waiting && !!props.current?.rows?.length);
const previous = computed(() => timeline.value.at(-2)?.rows || []);
const hasMoves = computed(() => hasVotes.value && !!previous.value.length);
const rows = computed(() => {
  if (props.waiting || (!hasVotes.value && !props.personal)) return [];
  return rankingStandings(official.value.get(props.episode) || [], props.current?.rows || [], previous.value, props.personal);
});
const chosen = computed(() => rows.value.find(r => r.name === selected.value));
const officialLink = computed(() => official.value.get(props.episode)?.find(r => r.name === selected.value)?.to);
const delta = n => n == null ? '—' : n > 0 ? '+' + n : n === 0 ? '·' : '−' + Math.abs(n);
const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const filtered = computed(() => {
  const query = normalizeName(search.value);
  const matches = rows.value.filter(row => normalizeName(row.name).includes(query));
  return sortStandings(matches,sort.value);
});
function difference(diff) {
  return diff ? (diff > 0 ? '↑' : '↓') + Math.abs(diff) : 'Exact';
}
function describe(row) {
  const details = [row.name];
  if (row.mine) details.push('My rank ' + row.mine);
  if (row.rank) details.push('Community rank ' + row.rank, 'Score ' + row.score.toFixed(1));
  if (row.official) details.push('Power rankers ' + row.official);
  if (row.move) details.push('Community moved ' + (row.move > 0 ? 'up ' : 'down ') + Math.abs(row.move));
  details.push('Show season history');
  return details.join('. ');
}
const cards = computed(() => {
  if (!hasVotes.value || !rows.value.length) return [];
  const [leader] = rows.value, top = rows.value.filter(r => r.rank === 1);
  const cards = [{ label:top.length > 1 ? 'Joint leaders' : 'Community #1', name:leader.name, detail:top.length > 1
    ? 'Tied with ' + (top.length === 2 ? top[1].name : (top.length - 1) + ' others') : leader.score.toFixed(1) + ' points' }];
  const published = rows.value.find(r => r.official === 1);
  if (published) {
    cards.push({label:'Power rankers #1',name:published.name,detail:'Community #' + published.rank});
    const gap = sortStandings(rows.value,'gap')[0];
    if (gap.gap) cards.push({label:'Biggest gap',name:gap.name,detail:'Readers #' + gap.rank + ', PR #' + gap.official});
  }
  return cards;
});
watch([() => props.episode, () => props.warn, () => props.waiting], () => {
  revealed.value = false;
  log.value = false;
  search.value = '';
});
watch([() => props.episode, () => props.preferMine, () => !!props.personal, hasVotes],() => {
  sort.value = props.preferMine && props.personal ? 'mine' : hasVotes.value ? 'community' : 'rankers';
},{immediate:true});
watch(() => props.personal?.result.community,value => {
  if (!value && sort.value === 'communityGap') sort.value = 'community';
});
watch([choices,rows,() => props.data],() => {
  if (props.data && !choices.value.includes(selected.value)) {
    selected.value = props.personal?.order[0] || cards.value.at(-1)?.name || previousVote.value?.rows[0]?.name
      || official.value.get(props.episode)?.[0]?.name || choices.value[0];
  }
},{immediate:true});
async function showPick(name) {
  search.value = '';
  selected.value = name;
  await nextTick();
  returnToList();
}
function inspect(name) {
  selected.value = name;
  historyExpanded.value = true;
  nextTick(() => {
    if (!history.value) return;
    const rect = history.value.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) history.value.scrollIntoView({block:'start'});
  });
}
function returnToList() {
  const row = standings.value?.querySelector('.standing[aria-pressed=true]') || standings.value?.parentElement.querySelector('.tools input');
  row?.focus({preventScroll:true});
  row?.scrollIntoView({block:'center'});
}
</script>

<style scoped>
.community-board { font-variant-numeric:tabular-nums; }
.board-header,.history-head,.tools,.tracker,.identity,.history a { display:flex; align-items:center; gap:.6rem; }
.board-header,.history-head,.tools { justify-content:space-between; }
.board-header { flex-wrap:wrap; margin-bottom:.85rem; }
.board-header h2 { font-size:1.6rem; margin:0; letter-spacing:-.03em; }
.board-header h2 span { font-size:1.08rem; color:var(--color-text-muted); font-weight:500; }
.record { display:flex; flex-wrap:wrap; gap:.45rem 1.35rem; align-items:center; margin-bottom:1rem; }
.record b { color:var(--field-label-color); }
.record > :last-child { color:var(--color-text-muted); font-size:.9rem; margin-left:auto; }
.standings .log-row { display:grid; align-items:center; text-align:left; gap:1rem; padding:.85rem 1rem; width:100%; grid-template-columns:3rem 1fr 4rem 1fr 4rem; }
.log-row > :last-child { text-align:right; }
.log-row > :nth-child(3) { text-align:center; }
.standings button.log-row { border:0; border-top:var(--lab-rule); border-radius:0; background:transparent; }
.standings button.log-row:hover,.board-header button[aria-pressed=true] { background:var(--lab-soft); color:var(--field-label-color); }
.board-header button { font-size:.93rem; }
.board-header button:not(.primary) { background:transparent; }
.board-header .about { width:44px; padding:0; }
.compare-source,.compare-source label { display:flex; align-items:center; gap:.5rem; flex-wrap:wrap; }
.compare-source { margin-bottom:1rem; }
.compare-source label { font-weight:700; }
.compare-source select { appearance:auto; width:auto; font-size:.94rem; }
.empty-board { margin-bottom:1.1rem; }
.empty-board :is(h3,p) { margin:0 0 .65rem; }
.empty-board button { margin:.3rem .4rem 0 0; }
.benchmarks { display:flex; margin-bottom:1.35rem; border:1px solid var(--rank-edge); background:var(--panel-bg-color); border-radius:.85rem; overflow:hidden; }
.benchmarks button {
  flex:1; min-width:0; justify-content:flex-start; text-align:left; padding:1.15rem; gap:.85rem;
  border:0; border-radius:0; background:transparent;
}
.benchmarks button:focus-visible { outline-offset:-4px; }
.benchmarks button + button { border-left:var(--lab-rule); }
.benchmarks :deep(.favorite-civ-icon) { inline-size:clamp(2.25rem,4.65cqi,3.4rem); }
.benchmarks button > span:last-child { display:grid; gap:.25rem; font-weight:500; line-height:1.2; }
.benchmarks small { color:var(--field-label-color); font-size:.75rem; font-weight:700; text-transform:uppercase; letter-spacing:.09em; }
.benchmarks button:nth-child(2) small { color:var(--rank-mint); }
.benchmarks strong { font-size:1.25rem; line-height:1.12; }
.benchmarks span span { color:var(--color-text-muted); font-size:.9rem; }
.board-layout { display:grid; align-items:start; gap:1.25rem; grid-template-columns:minmax(0,1.68fr) minmax(0,1fr); }
.board-layout.historyOnly { display:block; }
.tools { margin-bottom:.7rem; }
.tools label { position:relative; display:flex; flex:1; min-width:0; align-items:center; }
.tools label svg { position:absolute; left:.7rem; color:var(--color-text-muted); }
.tools input { width:100%; padding-left:2.2rem; min-width:0; }
.tools select { width:auto; max-width:55%; }
.tools select,.tracker select { appearance:auto; }
.standings { background:var(--panel-bg-color); border:var(--lab-rule); border-radius:.75rem; }
.standings .standing {
  display:grid; text-align:right; align-items:center; grid-template-columns:minmax(0,1fr) 4.7rem 4.7rem 3.2rem 3.25rem 3rem;
  gap:.55rem; width:100%; padding:.76rem 1rem; font-weight:500; background:transparent; border:0; border-radius:0;
}
.standings .labels { font-weight:700; font-size:.75rem; text-transform:uppercase; color:var(--color-text-muted); letter-spacing:.07em; }
.standing > :first-child { text-align:left; }
.comparing .standings .standing { grid-template-columns:minmax(0,1fr) 2.9rem 4.75rem 4.75rem 3.25rem 3rem; }
.standings.solo .standing { grid-template-columns:minmax(0,1fr) 3rem 5rem; }
.standings button.standing:focus-visible { position:relative; z-index:1; }
.standings .standing :is(.official,.readers) small { display:block; font-size:.77rem; line-height:1.2; font-weight:600; }
.standing .my-rank { font-weight:800; font-size:1.12rem; }
.standings button.standing { border-top:var(--lab-rule); }
.standings button:last-child { border-radius:0 0 .75rem .75rem; }
.standings .standing:is([aria-pressed=true],:hover):is(button) { background:var(--lab-soft); }
.standings .standing[aria-pressed=true] { box-shadow:inset 3px 0 var(--accent-color); }
.standing .readers,.score { color:var(--field-label-color); }
.standing .official { color:var(--rank-mint); }
.standing b { font-size:1.12rem; }
.comparing .standings button.standing { min-height:3.7rem; padding-block:.5rem; }
.identity { font-weight:700; overflow-wrap:anywhere; }
.identity small { display:none; }
.standings .up { color:var(--rank-mint); }
.standings .down { color:var(--rank-loss); }
.list > small { display:block; margin-top:.6rem; }
.no-match { padding:1rem; }
.history { position:sticky; top:calc(var(--navbar-height,3.5rem) + 1rem); scroll-margin-top:calc(var(--navbar-height,3.5rem) + 1rem); padding:clamp(.9rem,1.7cqi,1.2rem); }
.history-head { flex-wrap:wrap; }
.history h3 { margin:0; font-size:1.25rem; }
.tracker { margin:.75rem 0; }
.tracker select { flex:1; min-width:0; font-weight:700; }
.history dl { display:grid; grid-template-columns:repeat(3,1fr); margin:.85rem 0 0; padding-top:.95rem; border-top:var(--lab-rule); text-align:center; }
.history dt { color:var(--color-text-muted); font-size:.85rem; }
.history dd { margin:.15rem 0 0; font-size:1.2rem; font-weight:700; }
.history a { font-size:.95rem; font-weight:700; min-height:44px; margin-top:.6rem; }
.jump,.expand { display:none; }
@container lab (max-width:58rem) {
  .board-layout { grid-template-columns:minmax(0,1fr); }
  .board-layout { gap:.75rem; }
  .history { position:static; order:-1; }
  .board-layout:not(.historyOnly) .history { padding:0; }
  .board-layout:not(.historyOnly) .history:not(.expanded) .history-body { display:none; }
  .board-layout:not(.historyOnly) .history .history-body { padding:0 1rem 1rem; }
  .history .expand { display:flex; width:100%; background:transparent; border:0; justify-content:flex-start; font-size:.9rem; }
  .history .expand svg:last-child { margin-left:auto; }
  .jump { display:inline-flex; margin-top:.5rem; }
  .benchmarks button { padding:.85rem; gap:.55rem; }
  .benchmarks strong { font-size:1.05rem; }
}
@container lab (max-width:43rem) {
  .benchmarks { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(50%,14rem),1fr)); }
  .benchmarks button:last-child:nth-child(3) { grid-column:1/-1; border-left:0; border-top:var(--lab-rule); }
  .benchmarks button { padding:.7rem; display:flex; flex-direction:column; align-items:flex-start; justify-content:start; }
  .benchmarks button:nth-child(3) { flex-direction:row; align-items:center; }
  .standings .log-row { grid-template-columns:1.4rem minmax(0,1fr) 2.6rem minmax(0,1fr) 2.8rem; font-size:.84rem; padding:.85rem .45rem; gap:.3rem; }
  .standings .labels.log-row { font-size:.63rem; letter-spacing:0; }
  .log-row .identity :deep(.favorite-civ-icon) { display:none; }
  .record > :last-child { margin-left:0; }
  .benchmarks button:nth-child(3) > span:last-child { display:flex; flex-wrap:wrap; align-items:center; column-gap:.6rem; }
  .benchmarks small { font-size:.65rem; }
  .benchmarks span span { font-size:.82rem; }
  .standings .standing { gap:.35rem; padding:.68rem .55rem; grid-template-columns:minmax(0,1fr) 4rem 4rem 2.15rem 3rem; font-size:.92rem; }
  .comparing .standings .standing { grid-template-columns:minmax(0,1fr) 2.25rem 4rem 4rem 3rem; }
  .standings .week { display:none; }
  .identity small { display:block; font-size:.74rem; font-weight:500; margin-top:.15rem; }
  .standings .labels { font-size:.68rem; letter-spacing:.03em; }
  .identity { gap:.35rem; }
  .identity :deep(.favorite-civ-icon) { inline-size:1.3rem; }
  .tools select { font-size:.9rem; max-width:50%; padding-inline:.45rem; }
  .board-header { gap:.3rem; }
  .board-header h2 { font-size:1.3rem; }
  .board-header h2 span { font-size:.94rem; }
  .board-header button { padding:.35rem .6rem; font-size:.87rem; }
  .board-header .lab-actions { gap:.25rem; }
  .board-header .about { width:36px; padding:0; border:0; }
}
@container lab (max-width:31rem) {
  .standings .standing { grid-template-columns:minmax(0,1fr) 3.7rem 3.7rem 1.8rem; }
  .comparing .standings .standing { grid-template-columns:minmax(0,1fr) 2.1rem 3.7rem 3.7rem; }
  .standings .points { display:none; }
  .standing b,.standing .my-rank { font-size:1rem; }
  .tools select { max-width:53%; font-size:.84rem; }
}
@container lab (max-width:21rem) {
  .standings .standing { grid-template-columns:minmax(0,1fr) 3.1rem 3.1rem 1.7rem; padding-inline:.38rem; }
  .comparing .standings .standing { grid-template-columns:minmax(0,1fr) 2rem 3.1rem 3.1rem; }
  .standings .labels { font-size:.6rem; letter-spacing:0; }
  .board-header button { font-size:.82rem; padding-inline:.38rem; }
  .board-header button:not(.about) svg { display:none; }
  .tools input { font-size:.9rem; padding-right:.2rem; }
  .identity :deep(.favorite-civ-icon) { display:none; }
  .standings .standing { gap:.25rem; }
}
</style>
