<template>
  <div class="studio">
    <button @click="toggle" :aria-expanded="open">{{ open ? 'Close preview' : 'Preview results replay' }}</button>
    <div v-if="open">
      <p v-if="busy" role="status">{{ busy }}</p>
      <VoteRevealPlayer v-if="replay" :replay="replay" />
      <p v-if="message" role="status">{{ message }}</p>
      <div class="release-actions">
        <button v-if="!replay || stale" :disabled="!!busy" @click="load">Refresh</button>
        <button v-if="replay" :disabled="!!busy || released || stale" @click="release">{{ released ? 'Released' : 'Release to hub' }}</button>
        <router-link :to="{ path:$page.frontmatter.votingBase + 'hub/', query:released ? { region:region.id } : {} }">View hub →</router-link>
      </div>
    </div>
  </div>
</template>
<script setup>
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import { buildVoteReveal } from '../../../../shared/seasonVoteReveal.mjs';
import VoteRevealPlayer from './VoteRevealPlayer.vue';
const props = defineProps({ preview:Object, client:Object, region:Object });
const open = ref(false), busy = ref(''), message = ref(''), released = ref(false), stale = ref(false), replay = shallowRef(null);
let generation = 0, revision;
async function load() {
  const run = ++generation;
  busy.value = 'Preparing replay…'; message.value = ''; released.value = false; stale.value = false; replay.value = null;
  try {
    let source;
    if (props.preview) source = props.preview.revealSource(props.region);
    else {
      const response = await props.client.rpc('season_vote_reveal_source', { p_region:props.region.id });
      if (response.error) throw response.error;
      source = response.data;
    }
    if (run !== generation) return;
    revision = source.revision;
    replay.value = buildVoteReveal(props.region, source);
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
  const run = generation;
  busy.value = 'Releasing…'; message.value = '';
  try {
    if (props.preview) props.preview.release(props.region, revision, replay.value);
    else {
      const response = await props.client.rpc('release_season_vote_reveal', { p_region:props.region.id, p_revision:revision, p_replay:replay.value });
      if (response.error) throw response.error;
    }
    if (run === generation) released.value = true;
  } catch (error) {
    if (run === generation) {
      stale.value = error.message?.includes('Voting changed');
      message.value = stale.value ? 'New votes arrived. Refresh before releasing.' : 'Couldn’t release the replay. Try again.';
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
