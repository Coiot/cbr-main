<template>
  <section aria-label="Browse results" class="browser">
    <div class="filters">
      <label class="search">
        <ReaderIcon name="search" />
        <input type="search" aria-label="Search results" :value="search" @input="update('q',$event.target.value)" placeholder="Region, civ or leader">
      </label>
      <label class="vote-select">
        <select aria-label="Voting week" :value="filter" @change="update('filter',$event.target.value)">
          <option value="">All weeks</option>
          <option v-for="group in weeks" :key="group.number" :value="group.number">{{ group.number }}, {{ group.name }}</option>
        </select>
      </label>
      <label class="vote-select">
        <select aria-label="Sort by" :value="sort" @change="update('sort',$event.target.value)">
          <option value="">Region #</option>
          <option value="name">Region A–Z</option>
          <option value="closest">Closest races</option>
          <option value="biggest">Biggest wins</option>
          <option value="comeback">Comebacks</option>
          <option value="total">Highest turnout</option>
        </select>
      </label>
    </div>
    <div v-if="filter || search || sort" class="vote-row count-row">
      <span role="status">{{ rows.length }} {{ rows.length === 1 ? 'region' : 'regions' }}<template v-if="sort === 'comeback'"> won after trailing in round one</template></span>
      <button type="button" @click="$emit('change',{ q:undefined,filter:undefined,sort:undefined,page:undefined })">Reset filters</button>
    </div>
    <button v-if="stats.length" type="button" class="highlights-toggle" :aria-expanded="highlights" aria-controls="season-highlights" @click="highlights = !highlights">
      Race highlights <span aria-hidden="true">{{ highlights ? '−' : '+' }}</span>
    </button>
    <div v-if="stats.length" id="season-highlights" class="highlights" :class="{ expanded:highlights }">
      <button v-for="item in stats" :id="'highlight-' + item.key" :key="item.key" :class="item.key" type="button"
        :aria-label="'Watch replay for ' + item.row.name + ', ' + item.name + ', ' + item.value" @click="$emit('watch', item.row.id, item.key)">
        <span>{{ item.name }}</span>
        <strong>{{ item.row.name }}</strong>
        <small>{{ item.value }}</small>
      </button>
    </div>
    <p v-if="!rows.length" class="supporter-panel">No results match. Try a different name or voting week.</p>
    <div v-else class="result-list supporter-panel">
      <div class="grid-row column-head vote-columns" aria-hidden="true"><span>Region</span><span>Elected</span><span>Deciding votes</span></div>
      <article v-for="region in pageRows" :key="region.id" class="grid-row region-row" :id="'row-'+region.id">
        <div class="region-title">
          <h3>{{ region.name }}</h3>
          <small>Week {{ region.week_number }}<template v-if="region.total != null">, {{ region.total }} ballots</template></small>
          <small v-if="region.seats > 1">{{ region.seats }} seats</small>
          <small v-if="matchedNames(region)" class="vote-accent">Matched {{ matchedNames(region) }}</small>
        </div>
        <div class="races">
          <div v-for="(id,slot) in region.elected" :key="id" class="race">
            <div class="elected">
              <span v-if="art" class="vote-crest" :style="art.emblem(region.number,id)" aria-hidden="true"></span>
              <div>
                <strong>{{ region.candidates[id-1].name }}</strong>
                <small>{{ region.candidates[id-1].leader }}</small>
              </div>
            </div>
            <div v-if="region.results[slot]?.margin != null" class="score">
              <strong>{{ region.results[slot].votes }}–{{ region.results[slot].second }}</strong>, {{ region.results[slot].share.toFixed(1) }}%
              <small v-if="sort === 'comeback' && region.results[slot].deficit">Trailed by {{ region.results[slot].deficit }}</small>
              <small v-else-if="region.results[slot].margin === 0">Tied finish</small>
              <small v-else>vs {{ region.candidates[region.results[slot].runnerUp-1].name }}</small>
            </div>
          </div>
          <small v-if="region.elected.length < region.seats">Awaiting a decision</small>
        </div>
        <button type="button" class="watch" :aria-label="'Watch replay for ' + region.name" @click="$emit('watch',region.id)">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 1 15 8 3 15z"/></svg>
          Replay
        </button>
      </article>
    </div>
    <nav v-if="pages > 1" aria-label="Results pages" class="vote-row paging">
      <button type="button" :disabled="page === 1" @click="go(page-1)">← Previous</button>
      <span>{{ page }} of {{ pages }}</span>
      <button type="button" :disabled="page === pages" @click="go(page+1)">Next →</button>
    </nav>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { normalizeName } from '../../../data/historyLinks.mjs';
import { marginLabel, resultsPerPage as perPage } from './votingResults.mjs';
const props = defineProps({ rows:Array, weeks:Array, query:Object, art:Object, returnHighlight:String });
const emit = defineEmits(['watch','change']);
const highlights = ref(!!props.returnHighlight);
const filter = computed(() => props.query.filter || '');
const sort = computed(() => props.query.sort || '');
const search = computed(() => props.query.q || '');
const stats = computed(() => props.rows.length < 2 ? [] : [
  ['closest','Closest race',marginLabel],
  ['biggest','Biggest win',n => n ? 'Won by ' + marginLabel(n) : marginLabel(n)],
  ['comeback','Biggest comeback',n => 'Trailed by ' + marginLabel(n)],
  ['total','Highest turnout',n => n + (n === 1 ? ' ballot' : ' ballots')],
].flatMap(([key,name,format]) => {
  const options = props.rows.filter(r => r[key] != null && (key !== 'comeback' || r[key] > 0));
  const row = options.sort((a,b) => (key === 'closest' ? a[key]-b[key] : b[key]-a[key]) || a.number-b.number)[0];
  return row ? [{ key,name,row,value:format(row[key]) }] : [];
}));
function matchedNames(row) {
  const term = normalizeName(search.value);
  if (!term || row.name && normalizeName(row.name).includes(term)) return '';
  return row.candidates.filter((c,i) => !row.elected.includes(i+1) && normalizeName(c.name + ' ' + c.leader).includes(term)).map(c => c.name).join(', ');
}

const pages = computed(() => Math.ceil(props.rows.length / perPage));
const page = computed(() => Math.max(1,Math.min(pages.value, Number.parseInt(props.query.page) || 1)));
const pageRows = computed(() => props.rows.slice((page.value-1)*perPage, page.value*perPage));
function update(key,value) { emit('change',{ [key]:value || undefined,page:undefined }); }
function go(number) { emit('change',{ page:String(number) }, true); }
</script>
<style scoped>
.browser { container:results / inline-size; }
.browser .highlights-toggle { display:none; }
.highlights,.filters { display:grid; gap:.75rem; grid-template-columns:repeat(4,minmax(0,1fr)); }
.highlights { margin-top:1rem; }
@container results (width > 34rem) {
  .count-row ~ .highlights { margin-top:0; }
}
.highlights button {
  --tone: #428f90;
  display:grid; grid-template-columns:minmax(0,1fr); align-content:start; text-align:left; position:relative;
  gap:.24rem; padding:1rem; border:1px solid var(--vote-edge); border-radius:.9rem;
  background:color-mix(in srgb,var(--tone) 15%,var(--panel-bg-color));
}
.highlights .biggest { --tone: #bb7a36; }
.highlights .comeback { --tone: #8974be; }
.highlights .total { --tone: #5782ba; }
.highlights button:hover { background:color-mix(in srgb,var(--tone) 26%,var(--panel-bg-color)); }
.highlights button::after {
  content:''; position:absolute; right:.85rem; top:1rem; border-block:.36rem solid transparent;
  border-left:.58rem solid var(--field-label-color);
}
.highlights button span { padding-right:.8rem; color:var(--field-label-color); text-transform:uppercase; letter-spacing:.065em; font-size:.75rem; }
.highlights strong { font-size:1.15rem; }
.highlights small,.region-row small { display:block; font-size:.88rem; font-weight:400; color:var(--color-text-muted); }
.filters { grid-template-columns:minmax(0,2fr) repeat(2,minmax(0,1fr)); }
.filters :is(input,select) { height:44px; font-size:1rem; font-weight:400; text-overflow:ellipsis; }
.filters .search { position:relative; min-width:0; }
.filters .search svg { position:absolute; inset:50% auto auto .8rem; transform:translateY(-50%); color:var(--color-text-muted); pointer-events:none; }
.filters .search input { padding-left:2.45rem; }
.filters .search input::placeholder { color:var(--color-text-muted); }
.count-row { color:var(--color-text-muted); font-size:.94rem; }
.count-row button { color:var(--field-label-color); background:transparent; border:none; }
.browser .result-list { padding:0; margin-top:1rem; }
.grid-row,.race { display:grid; grid-template-columns:1.1fr 1.3fr 1fr 7.5rem; gap:1rem; align-items:center; padding:.8rem 1.1rem; }
.column-head { border-radius:.95rem .95rem 0 0; }
.region-row { border-top:1px solid var(--panel-border-color); line-height:1.35; scroll-margin-top:calc(var(--navbar-height,4rem) + .7rem); }
.region-row:hover { background:color-mix(in srgb,var(--accent-color) 3%,transparent); }
.races { grid-column:2/4; display:grid; gap:.65rem; }
.race { grid-template-columns:1.3fr 1fr; padding:0; }
.elected { display:flex; align-items:center; gap:.65rem; font-weight:700; }
.score { font-variant-numeric:tabular-nums; }
.region-row:last-child { border-radius:0 0 .95rem .95rem; }
.region-row .watch { justify-self:end; white-space:nowrap; color:var(--field-label-color); border-color:var(--vote-edge); background:transparent; }
.region-row .watch:hover { background:var(--accent-color); color:#18191a; }
.region-title h3 { margin-bottom:.15rem; }
.region-row .vote-crest { width:2.25rem; height:2.25rem; }
.paging { margin-top:1rem; }
@container results (max-width:34rem) {
  .highlights.expanded { margin-top:.85rem; }
  .browser .highlights-toggle { display:flex; padding-inline:.2rem; background:none; color:var(--field-label-color);
    width:100%; justify-content:space-between; border:0; border-bottom:1px solid var(--panel-border-color); border-radius:0; }
  .browser .highlights:not(.expanded) { display:none; }
  .browser .result-list { margin-top:.75rem; }
  .filters :is(input,select) { padding-inline-start:.55rem; }
}
@container results (max-width:48rem) {
  .highlights { grid-template-columns:1fr 1fr; gap:.5rem; }
  .highlights button { padding:.8rem; gap:.2rem; }
  .highlights button span { font-size:.69rem; }
  .highlights strong { font-size:1rem; }
  .filters { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .filters label:first-child { grid-column:1/-1; }
  .column-head { display:none; }
  .region-row { grid-template-columns:1fr auto; gap:.6rem; padding:1rem; }
  .region-row:first-of-type { border:0; }
  .watch { grid-column:2; grid-row:1; padding:.5rem .65rem; }
  .races { grid-column:1/-1; }
  .race { gap:.45rem; }
  .score { text-align:right; font-size:.9rem; }
  .elected { gap:.5rem; }
  .elected .vote-crest { width:1.7rem; height:1.7rem; }
}
@container results (max-width:32rem) {
  .highlights button { padding:.75rem; }
  .highlights button span { letter-spacing:.045em; }
  .region-row .watch { padding:.5rem .62rem; }
}
@container results (max-width:21rem) {
  .highlights button { padding:.65rem .5rem; }
  .highlights button span { font-size:.65rem; }
  .race { grid-template-columns:1.05fr 1fr; }
}
</style>
