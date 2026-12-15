<template>
  <section class="supporter-panel week-dashboard" aria-labelledby="week-dashboard-title">
    <header>
      <h2 id="week-dashboard-title">Week {{ group.week_number }} · {{ group.name }}</h2>
      <button v-if="!historical" type="button" @click="$emit('refresh')">Refresh status</button>
    </header>
    <dl class="week-metrics">
      <div v-if="!historical">
        <dt>Week ballots cast</dt>
        <dd>{{ snapshot?.submissions ?? (error ? 'Unavailable' : 'Loading…') }}</dd>
      </div>
      <div>
        <dt>{{ historical ? 'Season status' : 'Voting deadline' }}</dt>
        <dd v-if="historical">Closed</dd>
        <dd v-else-if="deadline">
          <time :datetime="group.closes_at">{{ deadline.local }}</time>
          <small>{{ deadline.utc }} · {{ votingState }}</small>
        </dd>
        <dd v-else>No deadline set <small>{{ votingState }}</small></dd>
      </div>
      <div>
        <dt>Regions with unresolved ties</dt>
        <dd>{{ tiedRegions }}<small v-if="!allCounted">Counts pending</small></dd>
      </div>
    </dl>
    <p v-if="error" role="alert">Couldn’t refresh turnout and replay status.</p>
    <div v-if="!historical" class="dashboard-filters vote-row">
      <button type="button" :aria-pressed="attentionOnly" @click="attentionOnly = !attentionOnly">
        Needs attention ({{ attentionCount }})
      </button>
    </div>
    <div v-if="shownRows.length" class="week-table" role="region" tabindex="0" aria-label="Regional turnout and replay status">
      <table>
        <thead><tr>
          <th scope="col">Region</th>
          <th scope="col">{{ historical ? 'Published ballots' : 'Ranked ballots' }}</th>
          <th scope="col">Count</th>
          <th scope="col">Replay</th>
        </tr></thead>
        <tbody>
          <tr v-for="row in shownRows" :key="row.id">
            <th scope="row"><a :href="'#' + row.id">{{ row.name }}</a></th>
            <td :data-label="historical ? 'Published ballots' : 'Ranked ballots'">{{ row.votes ?? '—' }}</td>
            <td data-label="Count">{{ row.count }}</td>
            <td data-label="Replay">{{ row.replay }}<time v-if="row.releasedAt" :datetime="row.releasedAt">{{ formatRelease(row.releasedAt) }}</time></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else role="status">{{ allCounted && (historical || snapshot) && !error ? 'No regions need attention.' : 'No issues found in the results loaded so far.' }}</p>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { regionalAdminStatus } from '../../../../shared/seasonVoteAdmin.mjs';

const props = defineProps({
  group:{ type:Object, required:true }, regions:{ type:Array, required:true }, outcomes:{ type:Object, required:true },
  previews:{ type:Object, required:true }, snapshot:Object, deadline:Object, historical:Boolean, expired:Boolean, error:Boolean,
});
defineEmits(['refresh']);
const attentionOnly = ref(false);
const votingState = computed(() => {
  if (props.expired || props.regions.some(region => !region.accepting_votes)) return 'Closed';
  return props.group.active ? 'Open' : 'Inactive';
});
const rows = computed(() => props.regions.map(region => {
  const outcome = props.outcomes[region.id];
  const status = regionalAdminStatus({
    region, outcome, release:props.snapshot?.regions[region.id], preview:props.previews[region.id], historical:props.historical,
  });
  return { id:region.id, name:region.name, votes:outcome?.votes, ...status };
}));
const allCounted = computed(() => props.regions.every(region => props.outcomes[region.id]?.votes != null && !props.outcomes[region.id]?.error));
const tiedRegions = computed(() => props.regions.filter(region => props.outcomes[region.id]?.tie).length);
const attentionCount = computed(() => rows.value.filter(row => row.attention).length);
const shownRows = computed(() => attentionOnly.value ? rows.value.filter(row => row.attention) : rows.value);
const releaseFormat = new Intl.DateTimeFormat(undefined, { dateStyle:'medium', timeStyle:'short' });
function formatRelease(value) { return releaseFormat.format(new Date(value)); }
</script>

<style scoped>
.week-dashboard { container:dashboard / inline-size; }
.week-dashboard header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.6rem; }
.week-dashboard h2 { margin:0; }
.week-metrics { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr)); gap:.7rem; margin:1rem 0; }
.week-metrics > div { border-inline-start:2px solid var(--panel-border-color); padding-inline-start:.75rem; }
.week-metrics dt { color:var(--color-text-muted); font-size:.9rem; }
.week-metrics dd { margin:0; font-weight:700; }
.week-metrics small,.week-table td time { display:block; color:var(--color-text-muted); font-size:.8rem; font-weight:400; }
.dashboard-filters { margin-block:.75rem; }
.dashboard-filters button[aria-pressed="true"] { background:var(--accent-color); color:#171717; }
.week-table { overflow-x:auto; }
.week-table:focus-visible { outline:2px solid var(--field-label-color); outline-offset:2px; }
.week-table table { display:table; width:100%; margin:0; border-collapse:collapse; font-variant-numeric:tabular-nums; }
.week-table tr { background:var(--panel-bg-color); }
.week-table tr:nth-child(even) { background:var(--panel-bg-soft-color); }
.week-table :is(th,td) { padding:.4rem .65rem; text-align:left; border:0; border-bottom:1px solid var(--panel-border-color); }
@container dashboard (max-width:40rem) {
  .week-table table,.week-table tbody { display:block; }
  .week-table thead { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  .week-table tr { display:grid; padding:.75rem .6rem; border-radius:.65rem; border:0; }
  .week-table :is(th,td) { display:block; padding:.15rem; border:0; }
  .week-table th a { display:block; padding:.5rem 0; font-size:1.1rem; }
  .week-table td { text-align:right; font-size:.92rem; }
  .week-table td::before { content:attr(data-label); float:left; text-align:left; color:var(--color-text-muted); padding-right:.8rem; }
}
</style>
