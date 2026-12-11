<template>
  <nav v-if="seasons.length > 1" class="voting-seasons" aria-label="Voting seasons">
    <router-link v-for="season in seasons" :key="season.number"
      :to="votingPath(season.number, page.votingView)"
      :aria-current="season.number === page.seasonNumber ? 'page' : undefined">
      Season {{ season.number }}
    </router-link>
  </nav>
  <span v-else class="supporter-eyebrow">Season {{ page.seasonNumber }}</span>
</template>
<script setup>
import { computed } from 'vue';
import { usePageFrontmatter } from 'vuepress/client';
import { votingPath, votingSeasons } from '../../../../shared/votingSeasons.mjs';
const props = defineProps({ admin:Boolean });
const page = usePageFrontmatter();
const seasons = computed(() => votingSeasons.filter(season => !season.adminOnly || props.admin || page.value.votingAdminOnly));
</script>
<style scoped>
.voting-seasons { display:flex; flex-wrap:wrap; gap:.35rem; }
.voting-seasons a { display:inline-flex; align-items:center; min-height:44px; padding:0 .8rem; border-radius:999px; }
.voting-seasons a[aria-current] { background:var(--accent-color); color:#171717; }
</style>
