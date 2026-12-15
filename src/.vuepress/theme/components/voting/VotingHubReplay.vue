<template>
  <div class="supporter-panel" :class="{ 'replay-panel': replay, embedded }">
    <p v-if="error" role="alert">Couldn’t load this replay. <button @click="load">Retry</button></p>
    <template v-else-if="replay">
      <VoteRevealPlayer :key="replay.regionId" :position-key="'cbr.vote.replay.' + replay.regionId + '.' + version" :replay="replay" :embedded="embedded">
        <template #breakdown>
          <VotingRoundCounts :region-name="replay.name" :candidates="replay.candidates" :seats="replay.seats"
            :count="breakdown" :historical="replay.historical" />
        </template>
      </VoteRevealPlayer>
      <button v-if="entry.version !== version" @click="load">Load updated replay</button>
    </template>
    <p v-else role="status">Loading replay…</p>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import VoteRevealPlayer from './VoteRevealPlayer.vue';
import VotingRoundCounts from './VotingRoundCounts.vue';
import { releasedVoteBreakdown } from '../../../../shared/seasonVoteReveal.mjs';

const props = defineProps({ entry:{ type:Object, required:true }, fetchReplay:{ type:Function, required:true }, embedded:Boolean });
const replay = shallowRef(null), error = ref(false), version = ref();
const breakdown = computed(() => releasedVoteBreakdown(replay.value));
let loadRun = 0;

async function load() {
  const run = ++loadRun, entry = props.entry;
  replay.value = null;
  error.value = false;
  try {
    const result = await props.fetchReplay(entry);
    if (result.replay?.version !== 1 || result.replay.regionId !== entry.id) throw new Error('Invalid replay');
    if (run !== loadRun) return;
    version.value = result.version;
    replay.value = result.replay;
  } catch {
    if (run === loadRun) error.value = true;
  }
}

watch([() => props.entry.id, () => props.entry.sample], load, { immediate:true });
onBeforeUnmount(() => { loadRun++; });
</script>

<style scoped>
.replay-panel {
  --replay-panel-padding: 1rem;
  padding: var(--replay-panel-padding);
}
.replay-panel > button { margin-block-start: calc(var(--replay-panel-padding) + .75rem); }
.replay-panel.embedded { --replay-panel-padding:.75rem; }
</style>
