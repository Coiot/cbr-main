<template>
  <section class="supporter-panel management" aria-labelledby="awards-admin-title">
    <div class="vote-row">
      <h2 id="awards-admin-title">Manage awards</h2>
      <button type="button" @click="$emit('back')"><ReaderIcon name="back"/> Back to awards</button>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="pending">
      <p>Opening the vote fixes the nominee list for all {{ awards.length }} categories and turns on the Home banner. Wait until all Season 5 episodes are published.</p>
      <div class="inventory">
        <span v-for="(label, key) in kinds" :key="key"><b>{{ Object.keys(catalog.nominees[key]).length }}</b> {{ label }}</span>
      </div>
      <p v-if="!catalogReady(catalog)" role="alert">The nominee list is incomplete. Reload before opening voting.</p>
      <label>Optional closing time (your local time)
        <input v-model="until" type="datetime-local">
      </label>
      <p class="supporter-muted">Leave blank to close voting manually. Closing publishes all results immediately.</p>
      <button class="supporter-primary" :disabled="busy || !catalogReady(catalog) || invalid" @click="confirm.showModal()">Open voting…</button>
      <p v-if="invalid" role="alert">Choose a time in the future.</p>
    </template>
    <template v-else>
      <p>Voting is open. Only you can see these totals.</p>
      <div class="vote-row">
        <button :disabled="busy" @click="$emit('refresh')">{{ busy ? 'Loading…' : 'Refresh counts' }}</button>
        <button :disabled="busy" @click="confirm.showModal()">Close voting and publish…</button>
      </div>
      <template v-if="results">
        <p class="supporter-eyebrow">Private tally · {{ results.voters }} {{ results.voters === 1 ? 'voter' : 'voters' }}</p>
        <details v-for="award in awards" :key="award.key">
          <summary>{{ award.title }} · {{ ballots(award) }} {{ ballots(award) === 1 ? 'vote' : 'votes' }}</summary>
          <AwardTally v-if="ballots(award)" :rows="resultRows(award,catalog,results)" :type="award.type" />
        </details>
      </template>
    </template>
    <dialog ref="confirm" class="supporter-panel awards-dialog" aria-labelledby="confirm-title">
      <h2 id="confirm-title">{{ pending ? 'Open voting?' : 'Reveal the winners?' }}</h2>
      <p v-if="pending">Anyone with an account will be able to vote. The nominee list will be locked.
        {{ until ? 'Results will go public on ' + new Date(until).toLocaleString() + '.' : 'You’ll need to close voting here.' }}</p>
      <p v-else>This ends voting, removes the Home banner and makes the final counts public. You can’t reopen this vote.</p>
      <div class="supporter-actions">
        <button autofocus @click="confirm.close()">Cancel</button>
        <button class="supporter-primary" :disabled="busy" @click="submit">{{ pending ? 'Open voting' : 'Close and publish' }}</button>
      </div>
    </dialog>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue';
import { awards, catalogReady, resultRows } from './seasonAwards.mjs';
import AwardTally from './AwardTally.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ catalog: Object, pending: Boolean, results: Object, busy: Boolean, error: String });
const emit = defineEmits(['back', 'refresh', 'manage']);
const kinds = { civ: 'civilizations', episode: 'episodes', voice: 'narration credits', moment: 'poll moments', story: 'storylines', rivalry: 'rivalries' };
const until = ref(''), confirm = ref(null);
const invalid = computed(() => !!until.value && !(Date.parse(until.value) > Date.now()));
function ballots(award) {
  return (props.results.categories[award.key] || []).reduce((n, row) => n + row.gold, 0);
}
function submit() {
  confirm.value.close();
  if (props.pending) emit('manage', 'open', { p_catalog: props.catalog, p_closes_at: until.value ? new Date(until.value).toISOString() : null });
  else emit('manage', 'close', {});
}
</script>
<style scoped>
.management label { max-width:22rem; }
.management details { border-top:var(--rule); }
.management summary { font-weight:700; cursor:pointer; padding:.75rem 0; }
.inventory { display:flex; flex-wrap:wrap; gap:1.2rem; margin:1rem 0; }
.inventory b { color:var(--field-label-color); }
.management .supporter-eyebrow { margin-top:1.5rem; }
</style>
