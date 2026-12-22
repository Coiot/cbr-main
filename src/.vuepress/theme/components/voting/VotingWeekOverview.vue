<template>
  <section id="week-overview" class="supporter-panel week-overview vote-target" :class="{ 'released-week':released }"
    tabindex="-1" aria-labelledby="overview-title">
    <header :class="{ 'ballot-status': reviewing || receipt, reviewing }">
      <div>
        <h2 id="overview-title">
          <ReaderIcon v-if="receipt" class="cast-check" name="check" :size="24" />{{ heading }}
        </h2>
        <p v-if="!results" class="rank-summary">
          <span v-if="reviewing && !eligibilityReason && !submitting" class="vote-accent">Ready to cast. </span>
          <strong>{{ rankedCount }} ranked, {{ skipped.length }} skipped</strong><span v-if="unrankedCount">, {{ unrankedCount }} unranked</span>
        </p>
        <p v-if="receipt?.submittedAt" class="submitted-time"><time :datetime="receipt.submittedAt">{{ submittedTime }}</time></p>
        <p v-if="released">{{ regions.length }} regions, {{ regions.reduce((n,r) => n + picks[r.id].length,0) }} elected</p>
      </div>
      <BallotButton v-if="reviewing" class="supporter-primary" :reason="submitting ? 'Submitting your ballot…' : eligibilityReason" @activate="$emit('cast')">
        {{ submitting ? 'Submitting…' : 'Cast Week ' + week + ' Ballot' }}
      </BallotButton>
      <BallotDownload v-else-if="receipt" :rows="downloadRows" :atlas="art?.world" :sprite-url="art?.url('roster-emblems.webp')"
        :title="'Civ Battle Royale, Season ' + $page.frontmatter.seasonNumber + ' Ballot'"
        :filename="'cbr-season-' + $page.frontmatter.seasonNumber + '-week-' + week + '-ballot.png'" />
    </header>
    <div v-if="artwork || receipt || (reviewing && skipped.length)" class="vote-row overview-tools">
      <div v-if="reviewing && !submitting && skipped.length" class="skipped-regions">
        <h3>Edit Skipped Regions</h3>
        <ul>
          <li v-for="region in skipped" :key="region.id">
            <button type="button" :aria-label="'Rank ' + region.name" @click="$emit('edit', region.id)">{{ region.name }}</button>
          </li>
        </ul>
      </div>
      <router-link v-if="receipt" :to="receipt.to">View cast ballot ↓</router-link>
      <button v-if="artwork" type="button" class="map-toggle" :aria-expanded="mapOpen"
        aria-controls="week-map" @click="mapOpen = !mapOpen">{{ mapOpen ? 'Hide week map' : 'Show week map' }}</button>
    </div>
    <p v-if="cast && compared.length">Your first choice won in {{ matched }} of {{ compared.length }} ranked {{ compared.length === 1 ? 'region' : 'regions' }} with results.</p>
    <p v-if="mapOpen && artwork && !released">{{ results ? 'Each highlighted emblem marks a regional winner.' : 'Your top choice is highlighted in each region, or your top two where there are two slots.' }}</p>
    <div class="overview-body" :class="{ portrait: mapOpen && !released && artwork && artwork.width < 1.2 * artwork.height }">
      <div v-if="artwork" v-show="mapOpen" id="week-map" class="map-viewport"
        role="region" :aria-label="name + ' voting map'">
        <VotingMapImage v-if="mapOpen" :emblem="art.emblem" :src="art.url('week-' + week + '.webp')" :artwork="artwork" :icons="icons"
          :alt="name + ' candidate locations. Highlighted choices are listed below.'" overview
          :style="{ width: 'min(100%, ' + ((released ? 28 : 42) * artwork.width / artwork.height) + 'rem)' }" />
      </div>
      <div :id="receipt ? 'cast-ballot' : undefined" :tabindex="receipt ? -1 : undefined" class="choices-grid">
        <div v-if="released" class="column-labels" aria-hidden="true"><span>Region</span><span>Elected</span></div>
        <section v-for="region in regions" :key="region.id" class="choices" :class="{ 'replay-open': openReplay === region.id }">
          <h3><a v-if="results && !released" :href="'#' + region.id">{{ region.name }}</a><template v-else>{{ region.name }}</template>
            <small v-if="outcomes[region.id]?.total != null">{{ outcomes[region.id].total }} ballots</small>
          </h3>
          <div class="region-outcome">
            <span v-if="released && picks[region.id].length" class="outcome-label">Elected</span>
            <ol v-if="picks[region.id].length" class="top-choices">
              <li v-for="id in picks[region.id]" :key="id">
                <span v-if="art" class="candidate-emblem" aria-hidden="true" :style="art.emblem(region.number, id)"></span>
                {{ candidateLabel(region, id) }}
                <small v-if="released && score(region,id)">{{ score(region,id) }}</small>
              </li>
            </ol>
            <small v-if="results && (!outcomes[region.id] || outcomes[region.id].status)">{{ outcomes[region.id]?.status ?? 'Counting…' }}</small>
          </div>
          <template v-if="released">
            <button type="button" class="replay-toggle" :aria-expanded="openReplay === region.id"
              :aria-controls="'week-replay-' + region.id" :aria-label="(openReplay === region.id ? 'Close replay for ' : 'Watch replay for ') + region.name"
              @click="toggleReplay(region.id)">
              {{ openReplay === region.id ? 'Close replay' : 'Watch replay' }}
            </button>
            <div :id="'week-replay-' + region.id" class="week-replay" :hidden="openReplay !== region.id">
              <slot v-if="openReplay === region.id" name="region-replay" :region="region" />
            </div>
          </template>
          <template v-if="!results">
            <span v-if="rankings[region.id]?.length === 0" class="supporter-muted">Skipped</span>
            <span v-else-if="cast && !rankings[region.id]" class="supporter-muted">No ballot on record</span>
            <div v-if="cast && elections[region.id]?.length" class="comparison">
              <span v-if="elections[region.id].includes(rankings[region.id]?.[0])" class="vote-accent">✓ Your first choice won</span>
              <span v-else>Elected, {{ elections[region.id].map(id => candidateLabel(region,id)).join(', ') }}</span>
              <router-link :to="{ path:$page.frontmatter.votingBase+'hub/', query:{region:region.id,view:$page.frontmatter.votingArchived ? 'archive' : undefined} }">Watch replay</router-link>
            </div>
            <details v-if="(rankings[region.id]?.length ?? 0) > region.seats">
              <summary>Remaining ranks</summary>
              <ol :start="region.seats + 1">
                <li v-for="id in rankings[region.id].slice(region.seats)" :key="id">
                  <span v-if="art" class="candidate-emblem" aria-hidden="true" :style="art.emblem(region.number, id)"></span>
                  {{ candidateLabel(region, id) }}
                </li>
              </ol>
            </details>
            <button v-if="reviewing && !submitting && rankings[region.id]?.length !== 0" class="edit-link" type="button" :aria-label="'Edit ranking for ' + region.name" @click="$emit('edit', region.id)">Edit ranking</button>
          </template>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import BallotButton from './BallotButton.vue';
import BallotDownload from '../BallotDownload.vue';
import { weeklyBallotRows } from './weeklyBallot.mjs';
import { regionArt } from './votingArtwork.js';
import VotingMapImage from './VotingMapImage.vue';
import { weekEmblems } from './mapEmblems.mjs';
const props = defineProps({
  week:Number, name:String, regions:Array, results:Boolean, released:Boolean, readonly:Boolean, cast:Boolean, receipt:Object, submitting:Boolean, eligibilityReason:String,
  replayId:String, elections:{ type:Object, default:() => ({}) },
  rankings:{ type:Object, default:() => ({}) }, outcomes:{ type:Object, default:() => ({}) },
});
const emit = defineEmits(['edit','replay','cast']);
const reviewing = computed(() => !props.results && !props.readonly && !props.cast);
const downloadRows = () => weeklyBallotRows(props.regions, props.rankings, props.week, props.name);
const heading = computed(() => {
  if (props.released) return 'Week ' + props.week + ', ' + props.name;
  if (props.results) return props.name + ', Regional Winners';
  if (props.receipt) return 'Week ' + props.week + ' ballot cast';
  if (props.cast) return props.name + ', Your Cast Ballot';
  return props.name + (props.readonly ? ', Voting closed' : ', Review your ballot');
});
const openReplay = computed(() => props.replayId);
const mapOpen = ref(props.results && !props.released);
function toggleReplay(id) { emit('replay', openReplay.value === id ? null : id); }
function score(region,id) {
  const race = props.outcomes[region.id]?.results?.find(r => r.winner === id);
  return race?.margin == null ? '' : race.votes + '–' + race.second;
}
const compared = computed(() => props.regions.filter(r => props.rankings[r.id]?.length && props.elections[r.id]?.length === r.seats));
const matched = computed(() => compared.value.filter(r => props.elections[r.id].includes(props.rankings[r.id][0])).length);
const art = computed(() => regionArt(props.regions[0]?.id));
const artwork = computed(() => art.value?.weeks[props.week]);
const skipped = computed(() => props.regions.filter(region => props.rankings[region.id]?.length === 0));
const rankedCount = computed(() => props.regions.filter(region => props.rankings[region.id]?.length > 0).length);
const unrankedCount = computed(() => props.regions.length - rankedCount.value - skipped.value.length);
const submittedTime = computed(() => new Date(props.receipt.submittedAt).toLocaleString(undefined, {
  year:'numeric', month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
}));
const picks = computed(() => Object.fromEntries(props.regions.map(region => [
  region.id, props.results ? props.outcomes[region.id]?.winners ?? [] : (props.rankings[region.id] ?? []).slice(0, region.seats),
])));
const icons = computed(() => weekEmblems(props.regions, art.value.regions, artwork.value.offsets, picks.value, props.results ? undefined : props.rankings));
function candidateLabel(region, id) {
  const { name, leader } = region.candidates[id-1];
  return region.candidates.some((c, index) => index !== id-1 && c.name === name) ? name + ' (' + leader + ')' : name;
}
</script>
<style scoped>
.week-overview { min-width:0; }
.week-overview header { display:flex; align-items:center; justify-content:space-between; gap:.75rem; flex-wrap:wrap; margin-bottom:.8rem; }
.week-overview h2, .week-overview h3 { margin:0; }
.week-overview p { margin:.15rem 0 0; color:var(--color-text-muted); }
.week-overview .rank-summary { color:var(--panel-text-color); }
.ballot-status {
  padding:1rem 1.15rem; background:var(--vote-wash); border:1px solid var(--vote-edge); border-radius:.8rem;
}
.ballot-status.reviewing { background:color-mix(in srgb,var(--accent-color) 8%,var(--panel-bg-color)); }
.ballot-status .vote-accent { font-weight:700; }
.cast-check { margin-right:.5rem; color:var(--field-label-color); }
.submitted-time { font-size:.9rem; }
.ballot-status :deep(.ballot-download button) { flex:1 1 auto; border-color:var(--vote-edge); }
.overview-tools { margin-bottom:.8rem; }
.overview-tools .map-toggle { margin-left:auto; }
.week-overview:not(:has(.ballot-status)) { display:grid; grid-template-columns:1fr auto; align-items:center; }
.week-overview:not(:has(.ballot-status)) > :is(.overview-body,p) { grid-column:1/-1; }
@media (min-height:600px) {
  .ballot-status.reviewing { position:sticky; top:0; z-index:3; }
  .reviewing ~ * :is(button,summary) { scroll-margin-top:12rem; }
}
@container voting (max-width:42rem) {
  .week-overview:not(:has(.ballot-status)) { display:block; }
  .ballot-status { padding:.85rem; }
  .ballot-status h2 { font-size:1.25rem; }
  .ballot-status :is(.rank-summary,.submitted-time) { font-size:.9rem; }
  .ballot-status > * { width:100%; }
}
@container voting (max-width:20rem) {
  .ballot-status :deep(.ballot-download button) { padding-inline:.35rem; font-size:.9rem; }
}
.skipped-regions h3 { font-size:.95rem; }
.skipped-regions ul { display:flex; gap:.45rem; flex-wrap:wrap; list-style:none; margin:.35rem 0 0; padding:0; }
.skipped-regions button { border-color:var(--panel-border-color); border-radius:6px; padding:.35rem .75rem; }
#cast-ballot { scroll-margin-top:calc(var(--navbar-height, 0px) + 1rem); }
.map-viewport { min-width:0; background:var(--panel-bg-soft-color); border-radius:.55rem; }
.map-viewport > * { margin-inline:auto; }
.week-overview:not(.released-week) .choices { border:1px solid var(--panel-border-color); border-radius:.7rem; padding:.85rem; background:var(--panel-bg-soft-color); }
.choices-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); gap:1.1rem; margin-top:1rem; }
@media(min-width:900px) {
  .portrait { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(0,1fr); gap:1.5rem; align-items:start; }
  .portrait .choices-grid { margin:0; grid-template-columns:repeat(2,minmax(0,1fr)); }
}
.choices { border-top:1px solid var(--panel-border-color); padding-top:.55rem; }
.choices h3 { font-size:1rem; }
.choices ol { padding-left:1.55rem; margin:.25rem 0; }
.top-choices li::marker { font-weight:700; color:var(--field-label-color); }
.choices summary { cursor:pointer; padding:.25rem 0; }
.choices .edit-link { background:none; border:0; padding:.4rem 0; font-size:.9em; }
.map-toggle { border-color:var(--panel-border-color); border-radius:6px; padding:.35rem .85rem; }
.released-week .choices-grid { display:block; }
.released-week .choices, .column-labels {
  display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) 9.5rem; align-items:center;
  column-gap:1rem; padding:.55rem .75rem;
}
.column-labels, .outcome-label { color:var(--color-text-muted); font-size:.85rem; font-weight:700; }
.outcome-label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.released-week .top-choices { display:flex; flex-wrap:wrap; gap:.3rem 1.25rem; list-style:none; margin:0; padding:0; }
.released-week .top-choices li { display:flex; align-items:center; gap:.45rem; }
.choices h3 small { display:block; margin-top:.2rem; font-weight:400; }
.choices small { color:var(--color-text-muted); font-variant-numeric:tabular-nums; }
.comparison { display:grid; gap:.25rem; font-size:.9rem; margin-top:.4rem; }
.choices .candidate-emblem { display:inline-block; vertical-align:middle; margin-right:.15rem; }
.candidate-emblem { width:1.5rem; height:1.5rem; flex:none; border-radius:50%; background-repeat:no-repeat; }
.released-week .replay-toggle {
  grid-column:3; grid-row:1; justify-self:end; gap:.6rem; border:0; border-radius:6px;
  padding:.4rem .65rem; color:var(--field-label-color); background:transparent; white-space:nowrap;
  scroll-margin-block:calc(var(--navbar-height, 0px) + .75rem) .75rem;
}
.replay-toggle::after { content:''; width:.45rem; height:.45rem; border:solid currentColor; border-width:0 2px 2px 0; transform:translateY(-2px) rotate(45deg); }
.replay-toggle[aria-expanded="true"]::after { transform:translateY(2px) rotate(225deg); }
.released-week .replay-toggle:hover { background:var(--panel-bg-soft-color); }
.released-week .replay-open { background:color-mix(in srgb,var(--accent-color) 4%,var(--panel-bg-color)); }
.week-replay { grid-column:1/-1; min-width:0; margin-block:.45rem .25rem; }
@media (max-width:650px) {
  .released-week { padding-inline:.85rem; }
  .column-labels { display:none; }
  .released-week .choices { grid-template-columns:minmax(0,1fr) auto; padding:.35rem 0 .75rem; column-gap:.5rem; }
  .released-week .region-outcome { grid-column:1/-1; display:flex; align-items:baseline; flex-wrap:wrap; gap:.25rem .6rem; font-size:.9rem; }
  .outcome-label { position:static; width:auto; height:auto; clip-path:none; }
  .released-week .replay-toggle { grid-column:2; padding-inline:.35rem; font-size:.9rem; }
  .week-replay { margin:.65rem -.5rem 0; }
}
</style>
