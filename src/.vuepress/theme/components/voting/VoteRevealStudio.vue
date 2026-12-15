<template>
  <div class="studio">
    <button @click="toggle" :aria-expanded="open">{{ open ? 'Close preview' : 'Preview results replay' }}</button>
    <div v-if="open">
      <p v-if="busy" role="status">{{ busy }}</p>
      <VoteRevealPlayer v-if="replay" :replay="replay" />
      <p v-if="stale || message" role="status">{{ stale ? 'Votes changed. Refresh the preview before releasing.' : message }}</p>
      <div class="release-actions">
        <button v-if="!replay || stale" :disabled="!!busy" @click="load">Refresh preview</button>
        <button v-if="replay" :disabled="!!busy || released || stale" @click="release">{{ released ? 'Released' : 'Publish replay' }}</button>
        <router-link :to="{ path:$page.frontmatter.votingBase + 'hub/', query:released ? { region:region.id } : {} }">Voting Results →</router-link>
      </div>
    </div>
  </div>
</template>
<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { buildVoteReveal } from '../../../../shared/seasonVoteReveal.mjs';
import VoteRevealPlayer from './VoteRevealPlayer.vue';
const props = defineProps({ preview:Object, client:Object, region:Object, currentRevision:[String,Number] });
const emit = defineEmits(['preview-status','release-status']);
const open = ref(false), busy = ref(''), message = ref(''), released = ref(false), rejected = ref(false), replay = shallowRef(null);
const revision = ref();
const stale = computed(() => rejected.value || (!!replay.value && props.currentRevision !== undefined
  && String(props.currentRevision) !== String(revision.value)));
watch([open, stale], () => emit('preview-status', { stale:open.value && stale.value }));
let generation = 0;
async function load() {
  const run = ++generation;
  busy.value = 'Preparing replay…'; message.value = ''; released.value = false; rejected.value = false; replay.value = null;
  try {
    let source;
    if (props.preview) source = props.preview.revealSource(props.region);
    else {
      const response = await props.client.rpc('season_vote_reveal_source', { p_region:props.region.id });
      if (response.error) throw response.error;
      source = response.data;
    }
    if (run !== generation) return;
    revision.value = source.revision;
    replay.value = buildVoteReveal(props.region, source);
    emit('release-status');
    if (!replay.value) message.value = 'Waiting for the first ballot.';
  } catch { if (run === generation) message.value = 'Couldn’t load the preview.'; }
  finally { if (run === generation) busy.value = ''; }
}
function toggle() {
  open.value = !open.value;
  if (open.value) load();
  else generation++;
}
async function release() {
  if (!replay.value || busy.value || released.value || stale.value) return;
  const run = generation;
  busy.value = 'Releasing…'; message.value = '';
  try {
    if (props.preview) props.preview.release(props.region, revision.value, replay.value);
    else {
      const response = await props.client.rpc('release_season_vote_reveal', { p_region:props.region.id, p_revision:revision.value, p_replay:replay.value });
      if (response.error) throw response.error;
    }
    emit('release-status');
    if (run === generation) released.value = true;
  } catch (error) {
    if (run === generation) {
      rejected.value = error.message?.includes('Voting changed') === true;
      if (rejected.value) emit('release-status');
      else message.value = 'Couldn’t release the replay. Try again.';
    }
  } finally { if (run === generation) busy.value = ''; }
}
onBeforeUnmount(() => generation++);
</script>
<style scoped>
.studio { margin-top:1rem; }
.studio > div { border-top:1px solid var(--panel-border-color); margin-top:.8rem; padding-top:.8rem; }
.release-actions { display:flex; align-items:center; flex-wrap:wrap; gap:.85rem; margin-top:.8rem; }
.release-actions button { padding:.25rem .8rem; font-size:.9rem; }
</style>
