<template>
  <BallotImage :rows="rows" title="Season 5 Community Awards" filename="cbr-season-5-community-awards-ballot.png"
    :sprite-url="withBase('/voting/s5/roster-emblems.webp')" :atlas="atlas" :busy="busy">
    <small v-if="edited">Only saved votes are included.</small>
  </BallotImage>
</template>

<script setup>
import { withBase } from 'vuepress/client';
import BallotImage from '../BallotDownload.vue';
import atlas from '../voting/s5FinalMap.json';
import { awards } from './seasonAwards.mjs';
import { ballotRows } from './ballotPng.mjs';

const props = defineProps({ mine:Object, catalog:Object, busy:Boolean, edited:Boolean });
const rows = () => ballotRows(awards, props.mine, props.catalog);
</script>

<style scoped>
.ballot-download { margin:1rem 0; }
small { color:var(--color-text-muted); }
</style>
