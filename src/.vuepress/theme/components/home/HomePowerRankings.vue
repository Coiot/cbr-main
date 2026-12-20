<template>
  <section class="home-panel home-rankings">
    <div class="home-heading">
      <h2><ReaderIcon name="chart" :size="21" />Power Rankings <span v-if="ranking.isNew" class="home-new">New</span></h2>
      <router-link class="home-link" :to="{ path: '/albums/', query: { edition: 'pr' } }" aria-label="View all power rankings">
        View all<ReaderIcon name="next" :size="16" />
      </router-link>
    </div>
    <div class="home-ranking">
      <router-link class="home-thumbnail spoiler-preview" tabindex="-1" aria-hidden="true" :to="ranking.to">
        <img v-if="!ranking.hidden && ranking.post.frontmatter.image" :src="$assetUrl(ranking.post.frontmatter.image)" alt="" />
        <ReaderIcon v-else name="chart" :size="32" />
      </router-link>
      <div>
        <h3 class="spoiler-preview">
          <router-link v-if="episode" :to="episode.path" :aria-label="'Read the episode for these rankings, ' + label">
            {{ label }}<SpoilerBadge placement="inline" :to="episode.path" />
          </router-link>
          <template v-else>{{ label }}</template>
        </h3>
        <p>{{ ranking.date }} · {{ ranking.scenes }}&nbsp;scenes</p>
        <router-link class="home-link" :to="ranking.to">
          {{ ranking.scene > 1 ? 'Resume rankings' : 'Read rankings' }} <SpoilerBadge placement="inline" :to="ranking.path" /><ReaderIcon name="next" :size="16" />
        </router-link>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';

const props = defineProps({ ranking: { type: Object, required: true }, episode: Object });
const label = computed(() => props.ranking.number == null
  ? (props.ranking.hidden ? 'Latest rankings' : props.ranking.label)
  : 'Season\u00a0' + props.ranking.season.slice(1) + ' · Episode\u00a0' + props.ranking.number);
</script>
