<template>
  <div class="supporter-page"><router-link :to="target">Open Season Voting →</router-link></div>
</template>
<script setup>
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePageFrontmatter } from 'vuepress/client';
import { latestVotingTarget } from '../../../shared/votingSeasons.mjs';
const route = useRoute(), router = useRouter(), page = usePageFrontmatter();
const target = computed(() => latestVotingTarget(page.value.votingView, route.query, route.hash));
onMounted(() => router.replace(target.value));
</script>
