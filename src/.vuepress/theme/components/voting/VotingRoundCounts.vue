<template>
  <section v-for="(rounds, slot) in count.seats" :key="slot" class="seat">
    <h3><template v-if="seats > 1">Seat {{ slot + 1 }} · </template>{{ outcome(rounds.at(-1)) }}</h3>
    <p v-if="rounds.some(round => round.lowerPlaceTie)" class="supporter-muted">A tie for a lower place leaves the runner-up undecided.</p>
    <p v-for="pair in rounds.at(-1)?.comparisons ?? []" :key="pair.a + '-' + pair.b" class="supporter-muted">
      Head-to-head · {{ label(pair.a) }} {{ pair.aVotes }}–{{ pair.bVotes }} {{ label(pair.b) }}
    </p>
    <div class="table-wrap" role="region" tabindex="0" :aria-label="regionName + ', slot ' + (slot + 1) + ' round counts'">
      <table>
        <thead><tr>
          <th scope="col">Candidate</th>
          <th v-if="slot === 0 && count.recorded" scope="col">Recorded first choices</th>
          <th v-for="(round, i) in rounds" :key="i" scope="col">{{ round.winner ? 'Final' : (i === 0 && slot === 0 && count.recorded ? 'Published R1' : 'R' + (i + 1)) }}</th>
        </tr></thead>
        <tbody>
          <tr v-for="id in Object.keys((slot === 0 && count.recorded) ? count.recorded.counts : rounds[0].counts).map(Number)" :key="id"
            :class="{ winner: rounds.at(-1).winner === id, runner: rounds.at(-1).runnerUp === id }">
            <th scope="row">
              {{ candidates[id-1].name }}
              <span v-if="rounds.at(-1).winner === id" class="placing">Winner</span>
              <span v-else-if="rounds.at(-1).runnerUp === id" class="placing">Runner-up</span>
              <small>{{ candidates[id-1].leader }}</small>
            </th>
            <td v-if="slot === 0 && count.recorded">{{ count.recorded.counts[id] }}</td>
            <td v-for="(round, i) in rounds" :key="i" :class="{ leading: round.winner === id }">{{ round.counts[id] ?? '—' }}</td>
          </tr>
        </tbody>
        <tfoot v-if="!historical"><tr><th scope="row">Exhausted</th><td v-for="(round, i) in rounds" :key="i">{{ round.exhausted }}</td></tr></tfoot>
      </table>
    </div>
  </section>
</template>
<script setup>
const props = defineProps({ regionName:String, candidates:Array, seats:Number, count:Object, historical:Boolean });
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
.seat { min-width:0; margin-block:1rem; }
.seat h3 { margin:0 0 .6rem; }
.table-wrap { max-width:100%; overflow-x:auto; }
.seat table { display:table; border-collapse:collapse; width:100%; font-variant-numeric:tabular-nums; }
.seat :is(td,th) { padding:.35rem .6rem; text-align:right; border:0; border-bottom:1px solid var(--panel-border-color); }
.seat td { white-space:nowrap; }
.seat thead th { overflow-wrap:normal; hyphens:none; }
.seat tr { background:var(--panel-bg-color); }
.seat tr:nth-child(even) { background:var(--panel-bg-soft-color); }
.seat th:first-child { text-align:left; }
.seat small { display:block; font-weight:400; color:var(--color-text-muted); }
.seat tr.winner { background:color-mix(in srgb, var(--accent-color) 14%, var(--panel-bg-color)); }
.seat tr.runner { background:color-mix(in srgb, var(--accent-color) 6%, var(--panel-bg-color)); }
.placing { font-size:.76em; white-space:nowrap; }
.winner .placing, .runner .placing { color:inherit; }
.leading { font-weight:800; }
</style>
