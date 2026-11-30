<template>
  <div class="map-art" :class="{ overview }">
    <img :src="src" :width="artwork.width" :height="artwork.height" :alt="alt"
      loading="lazy" decoding="async" @load="loaded = $event.currentTarget.getAttribute('src')">
    <template v-if="loaded === src">
      <span v-for="(icon, i) in icons" :key="i" class="map-icon" :class="{ picked:icon.picked }"
        aria-hidden="true" :style="iconStyle(icon)"></span>
    </template>
  </div>
</template>
<script setup>
import { ref } from 'vue';
import { rosterEmblem } from './rosterEmblem.js';
const props = defineProps({ src:String, artwork:Object, icons:Array, alt:String, overview:Boolean });
const loaded = ref('');
function iconStyle({ x, y, number, id, diameter, light, saturation, picked }) {
  const { width, height } = props.artwork;
  const left = x - diameter / 2, top = y - diameter / 2;
  return {
    left: left / width * 100 + '%', top: top / height * 100 + '%',
    width: diameter / width * 100 + '%', height: diameter / height * 100 + '%',
    ...rosterEmblem(number, id),
    filter: `brightness(${light}) saturate(${saturation})`,
    zIndex: picked ? height + y : y,
  };
}
</script>
<style scoped>
.map-art { position:relative; isolation:isolate; overflow:hidden; border-radius:.55rem; }
.map-art img { display:block; width:100%; height:auto; filter:brightness(.72) saturate(.62); }
.overview img { filter:brightness(.55) saturate(.55); }
.map-icon { position:absolute; pointer-events:none; border-radius:50%; background-repeat:no-repeat; transition:filter .16s ease-out; }
.picked { outline:2px solid #ffd77a; box-shadow:0 0 0 3px #201a12; }
@media (prefers-reduced-motion:reduce) { .map-icon { transition:none; } }
</style>
