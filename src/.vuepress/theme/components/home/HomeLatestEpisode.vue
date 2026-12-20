<template>
  <EpisodeFeature :episode="episode" :image="episode.hidden ? cover : meta.image" :description="meta.description"
    :action="episode.scene > 1 ? 'Resume episode at Scene ' + episode.scene : finale ? 'Read the finale' : 'Read latest episode'">
    <template #controls>
      <button class="home-spoilers" type="button" @click="$emit('toggle')">
        <SpoilerBadge concealed placement="inline" aria-hidden="true" />
        {{ hideSpoilers ? 'Show spoilers' : 'Hide spoilers' }}
      </button>
    </template>
    <template #status>
      <span v-if="finale" class="home-finale">Finale</span>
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
const finale = computed(() => !props.episode.hidden && props.episode.season === 's5' && props.episode.number === 42);
const meta = computed(() => props.episode.post.frontmatter);
</script>
