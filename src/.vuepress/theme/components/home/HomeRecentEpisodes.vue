<template>
  <section class="home-recent">
    <div class="home-heading">
      <h2>Recent Episodes</h2>
      <router-link class="home-link" to="/albums/">All {{ activeSeasonLabel }} episodes<ReaderIcon name="next" /></router-link>
    </div>
    <div class="home-cards">
      <router-link v-for="episode in episodes" :key="episode.path" :to="episode.to" class="home-card">
        <div class="home-thumbnail spoiler-preview">
          <SpoilerBadge v-if="episode.hidden" placement="thumbnail" />
          <img v-else-if="episode.post.frontmatter.image" :src="$assetUrl(episode.post.frontmatter.image)"
            loading="lazy" decoding="async" alt="" />
          <span v-if="episode.scene" class="home-progress" aria-hidden="true">
            <span :style="{ width: (episode.scene / episode.scenes * 100) + '%' }"></span>
          </span>
        </div>
        <div class="home-details">
          <div class="home-label">
            {{ episode.label }}
            <span v-if="episode.isNew" class="home-new">New</span>
            <span v-if="episode.status === 'finished'" class="home-finished"><ReaderIcon name="check" :size="15" />Finished</span>
          </div>
          <h3 v-if="!episode.hidden" class="spoiler-preview">{{ episode.title }}</h3>
          <div class="home-meta">
            <template v-if="episode.scene">Resume at Scene {{ episode.scene }} of {{ episode.scenes }}</template>
            <template v-else>{{ [episode.post.frontmatter.narrated_by, episode.scenes + " scenes"].filter(Boolean).join(", ") }}</template>
          </div>
        </div>
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { activeSeasonLabel } from '../../../../shared/seasons.mjs';
import ReaderIcon from '../albums/ReaderIcon.vue';

defineProps({ episodes: { type: Array, required: true } });
</script>
