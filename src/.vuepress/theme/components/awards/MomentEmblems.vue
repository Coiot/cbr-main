<template>
  <span class="moment-emblems">
    <template v-for="(civ, index) in participants" :key="civ.name">
      <span v-if="versus && index" class="versus" aria-hidden="true">VS</span>
      <span class="moment-civ" role="img"
        :aria-label="civ.name + ' · ' + civ.leader" :title="civ.name + ' · ' + civ.leader"
        :style="rosterEmblem(...civ.icon)" />
    </template>
  </span>
</template>
<script setup>
import { rosterEmblem } from '../voting/rosterEmblem.js';
defineProps({ participants: Array, versus: Boolean });
</script>
<style scoped>
.moment-emblems { display:inline-flex; flex:none; align-items:center; }
.versus { margin-inline:.35em; color:var(--field-label-color); font-size:.65em; font-weight:800; }
.moment-civ { width:1.8em; aspect-ratio:1; background-repeat:no-repeat; border-radius:50%; box-shadow:0 0 0 1px var(--panel-bg-color); }
.moment-civ + .moment-civ { margin-left:-.38em; }
.moment-civ:hover { z-index:1; }
@container choices (max-width:22rem) { .moment-emblems { font-size:.82rem; } }
</style>
