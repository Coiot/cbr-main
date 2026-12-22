<template>
  <span v-if="slot" class="favorite-civ-icon" :style="rosterEmblem(...slot)" aria-hidden="true"></span>
  <slot v-else />
</template>

<script setup>
import { computed } from 'vue';
import { favoriteCivSlot } from './favoriteCivSlot.js';
import { rosterEmblem } from '../voting/rosterEmblem.js';

const props = defineProps({ civ: String });
const slot = computed(() => favoriteCivSlot(props.civ));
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
