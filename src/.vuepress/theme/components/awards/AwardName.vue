<template>
  <span class="award-name">
    <MomentEmblems v-if="nominee.participants" :participants="nominee.participants" :versus="type === 'rivalry'" />
    <span v-else-if="nominee.icon" class="vote-crest" :style="rosterEmblem(...nominee.icon)" aria-hidden="true" />
    <span v-else class="award-type" aria-hidden="true"><ReaderIcon :name="type === 'voice' ? 'mic' : 'book'" /></span>
    <span><strong>{{ nominee.name }}</strong><small v-if="nominee.leader">{{ nominee.leader }}</small></span>
  </span>
</template>
<script setup>
import MomentEmblems from './MomentEmblems.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { rosterEmblem } from '../voting/rosterEmblem.js';
defineProps({ nominee: Object, type: String });
</script>
<style scoped>
.award-name { display:inline-flex; align-items:center; gap:.7rem; text-align:left; min-width:0; line-height:1.2; }
.award-type { color:var(--field-label-color); display:grid; place-items:center; flex:none; width:2rem; height:2rem; }
small { display:block; font-size:.9em; font-weight:400; margin-top:.17em; color:var(--color-text-muted); }
</style>
