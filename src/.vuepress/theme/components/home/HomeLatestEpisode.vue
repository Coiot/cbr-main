<template>
  <EpisodeFeature :episode="episode" :image="episode.hidden ? cover : meta.image" :description="meta.description"
    :action="episode.scene > 1 ? 'Resume episode at Scene ' + episode.scene : 'Read latest episode'">
    <template #controls>
      <button class="home-spoilers" type="button" @click="$emit('toggle')">
        <ReaderIcon :name="hideSpoilers ? 'eye' : 'eyeOff'" :size="19" />
        {{ hideSpoilers ? 'Show spoilers' : 'Hide spoilers' }}
      </button>
    </template>
    <template #status>
      <span v-if="episode.isNew" class="home-new">New</span>
      <span v-if="episode.status === 'finished'" class="home-finished"><ReaderIcon name="check" :size="15" />Finished</span>
    </template>
  </EpisodeFeature>
</template>

<script setup>
import { computed } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import EpisodeFeature from './EpisodeFeature.vue';

const props = defineProps({ episode: { type: Object, required: true }, cover: String, hideSpoilers: Boolean });
defineEmits(['toggle']);
const meta = computed(() => props.episode.post.frontmatter);
</script>
