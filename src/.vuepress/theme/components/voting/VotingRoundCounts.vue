<template>
  <div class="rounds">
    <section v-for="(rounds, slot) in count.seats" :key="slot" class="seat">
      <h3><template v-if="seats > 1">Seat {{ slot + 1 }} · </template>{{ outcome(rounds.at(-1)) }}</h3>
      <p v-if="rounds.some(round => round.lowerPlaceTie)" class="supporter-muted">A tie for a lower place leaves the runner-up undecided.</p>
      <p v-for="pair in rounds.at(-1)?.comparisons ?? []" :key="pair.a + '-' + pair.b" class="supporter-muted">
        Head-to-head · {{ label(pair.a) }} {{ pair.aVotes }}–{{ pair.bVotes }} {{ label(pair.b) }}
      </p>
      <p v-if="results[slot].deciding != null" class="supporter-muted">Round {{ results[slot].deciding + 1 }} shows the deciding tally. <template v-if="results[slot].deciding < rounds.length - 1">The last column includes the final transfer.</template></p>
      <div class="round-picker">
        <button type="button" class="vote-icon" aria-label="Previous count" :disabled="index(slot) === 0" @click="pick[slot] = index(slot)-1">←</button>
        <select :aria-label="'Count for seat ' + (slot + 1)" :value="index(slot)" @change="pick[slot] = Number($event.target.value)">
          <option v-for="(column,i) in columns[slot]" :key="i" :value="i">{{ column.name }}</option>
        </select>
        <button type="button" class="vote-icon" aria-label="Next count" :disabled="index(slot) === columns[slot].length-1" @click="pick[slot] = index(slot)+1">→</button>
      </div>
      <div class="table-wrap" role="region" tabindex="0" :aria-label="regionName + ', seat ' + (slot + 1) + ' round counts'">
        <table>
          <thead><tr>
            <th scope="col">Candidate</th>
            <th v-for="(column,i) in columns[slot]" :key="i" scope="col" :class="cellClass(slot,i)" :title="column.name">{{ column.short }}</th>
          </tr></thead>
          <tbody>
            <tr v-for="id in ids(slot)" :key="id" :class="{ winner:results[slot].winner === id, runner:results[slot].runnerUp === id }">
              <th scope="row">
                {{ candidates[id-1].name }}
                <span v-if="results[slot].winner === id" class="placing">Winner</span>
                <span v-else-if="results[slot].runnerUp === id" class="placing">Runner-up</span>
                <small>{{ candidates[id-1].leader }}</small>
              </th>
              <td v-for="(column,i) in columns[slot]" :key="i" :class="cellClass(slot,i)">
                {{ column.counts[id] ?? (column.previous?.[id] != null ? 'Out' : '—') }}
                <small v-if="column.counts[id] > column.previous?.[id]" class="gain">+{{ column.counts[id] - column.previous[id] }}</small>
              </td>
            </tr>
          </tbody>
          <tfoot v-if="!historical"><tr><th scope="row">Exhausted</th><td v-for="(round,i) in rounds" :key="i" :class="cellClass(slot,i)">{{ round.exhausted }}</td></tr></tfoot>
        </table>
      </div>
    </section>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue';
import { seatResults } from './votingResults.mjs';
const props = defineProps({ regionName:String, candidates:Array, seats:Number, count:Object, historical:Boolean });
const results = computed(() => seatResults(props.count));
const pick = ref([]);
const columns = computed(() => props.count.seats.map((rounds,slot) => {
  const list = rounds.map((round,i) => {
    const deciding = i === results.value[slot].deciding;
    const final = round.winner && !deciding;
    return { ...round, deciding, short:final ? 'Final' : 'R' + (i+1),
      name:final ? 'Final transfer' : 'Round ' + (i+1),
      previous:rounds[i-1]?.counts };
  });
  if (!slot && props.count.recorded) list.unshift({ ...props.count.recorded, short:'Recorded', name:'Recorded first choices' });
  return list;
}));
function ids(slot) {
  const columnsForSeat = columns.value[slot];
  return [...new Set(columnsForSeat.flatMap(c => Object.keys(c.counts).map(Number)))];
}
function index(slot) {
  const list = columns.value[slot], deciding = list.findIndex(c => c.deciding);
  return Math.min(pick.value[slot] ?? (deciding < 0 ? list.length - 1 : deciding), list.length - 1);
}
function cellClass(slot,i) { return { selected:index(slot) === i, decisive:columns.value[slot][i].deciding }; }
function label(id) {
  const candidate = props.candidates[id-1];
  return candidate.name + ' (' + candidate.leader + ')';
}
function outcome(round) {
  if (round.winner) return label(round.winner);
  if (round.tied) return 'Unresolved Tie · ' + round.tied.map(label).join(' / ');
  if (round.unresolvedTie) return 'Unresolved Tie';
  return 'No Continuing Ballots';
}
</script>
<style scoped>
.rounds { container:rounds / inline-size; }
.seat { min-width:0; margin-block:1rem; }
.seat h3 { margin:0 0 .6rem; }
.round-picker { display:none; }
.table-wrap { max-width:100%; overflow-x:auto; }
.seat table { display:table; border-collapse:separate; border-spacing:0; width:100%; font-variant-numeric:tabular-nums; }
.seat :is(td,th) { padding:.4rem .55rem; text-align:right; border:0; border-bottom:1px solid var(--panel-border-color); }
.seat td { white-space:nowrap; }
.seat thead th { overflow-wrap:normal; hyphens:none; }
.seat tr { background:var(--panel-bg-color); }
.seat tr:nth-child(even) { background:var(--panel-bg-soft-color); }
.seat th:first-child { text-align:left; position:sticky; left:0; z-index:1; background:inherit; max-width:13rem; }
.seat small { display:block; font-weight:400; color:var(--color-text-muted); }
.seat tr.winner { background:color-mix(in srgb, var(--accent-color) 14%, var(--panel-bg-color)); }
.seat tr.runner { background:color-mix(in srgb, var(--accent-color) 6%, var(--panel-bg-color)); }
.placing { font-size:.76em; white-space:nowrap; }
.seat .gain { font-size:.8rem; color:var(--field-label-color); }
.seat .decisive { font-weight:800; background:color-mix(in srgb,var(--accent-color) 10%,transparent); }
@container rounds (max-width:42rem) {
  .round-picker { display:flex; align-items:stretch; gap:.45rem; margin-block:.7rem; }
  .round-picker select { padding-inline:.55rem; }
  .seat :is(td,th:not(:first-child)):not(.selected) { display:none; }
  .seat th:first-child { width:65%; }
}
</style>
