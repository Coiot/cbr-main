<template>
  <span v-if="slot" class="favorite-civ-icon" :style="rosterEmblem(...slot)" aria-hidden="true"></span>
  <slot v-else />
</template>

<script setup>
import { computed } from 'vue';
import emblems from '@temp/quickJumpEmblems.js';
import { aliases, historyPath } from '../../../data/historyLinks.mjs';
import { rosterEmblem } from '../voting/rosterEmblem.js';

const props = defineProps({ civ: String });
const slot = computed(() => {
  const path = historyPath('s5', props.civ);
  if (emblems[path]) return emblems[path];
  // Babylon is a favorite option and a ballot candidate outside the winning roster.
  if (path === historyPath('s5', 'Babylon')) return [23, 4];
  for (const [name, spellings] of Object.entries(aliases.s5)) {
    if (spellings.some(alias => historyPath('s5', alias) === path)) {
      return emblems[historyPath('s5', name)];
    }
  }
  return null;
});
</script>

<style scoped>
.favorite-civ-icon {
  display: inline-block;
  flex: none;
  inline-size: 1.6rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background-repeat: no-repeat;
}
</style>
