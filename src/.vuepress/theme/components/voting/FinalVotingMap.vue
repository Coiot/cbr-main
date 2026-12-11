<template>
  <section class="supporter-panel final-map" aria-labelledby="final-map-title">
    <header :class="{ 'completed-lineup': progress.final }">
      <h2 id="final-map-title">{{ progress.final ? 'Final Lineup' : 'Lineup So Far' }}</h2>
      <p v-if="progress.final">{{ progress.winners.length }} final {{ progress.winners.length === 1 ? 'competitor' : 'competitors' }}</p>
      <p v-else>{{ progress.winners.length }} {{ progress.winners.length === 1 ? 'winner' : 'winners' }} · {{ progress.resolved }} of {{ progress.total }} regions decided</p>
    </header>
    <div class="map-viewport" role="region" aria-label="World map of the elected civilizations">
      <div class="map-surface">
        <img :src="withBase('/voting/s5/final-terrain.webp')" alt="" :width="world.width" :height="world.height">
        <div v-for="site in sites" :key="site.key" class="site" :style="{left:site.x+'%',top:site.y+'%'}">
          <button v-for="pin in site.pins" :key="pin.key" class="map-pin" :class="{ selected:pin.key === selected, nearTop:site.y < 12, nearLeft:site.x < 8, nearRight:site.x > 92 }"
            type="button" :data-pin="pin.key" :aria-label="pin.label" :aria-pressed="pin.key === selected" :title="pin.label"
            @click="selected = pin.key">
            <span class="emblem" aria-hidden="true" :style="pin.paint"></span>
            <span class="pin-label" aria-hidden="true">{{ pin.name }}</span>
          </button>
        </div>
      </div>
    </div>
    <div class="map-controls">
      <label>Find a Civilization
        <select v-model="selected">
          <option value="">Select a winner</option>
          <optgroup v-for="group in groups" :key="group.number" :label="group.name">
            <option v-for="pin in group.pins" :value="pin.key" :key="pin.key">{{ pin.name }} · {{ pin.leader }}</option>
          </optgroup>
        </select>
      </label>
      <router-link v-if="current" :to="{path:$page.frontmatter.votingBase + 'hub/',query:{...$route.query,week:undefined,region:current.regionId},hash:'#released-region'}">Watch {{ current.region }} result →</router-link>
    </div>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue';
import { withBase } from 'vuepress/client';
import world from './s5FinalMap.json';
import { rosterEmblem } from './rosterEmblem.js';
import regions from './s5MapIcons.json';
const props = defineProps({ progress:{type:Object,required:true} });
const selected = ref('');
const pins = computed(() => props.progress.winners.map(w => {
  const [left,top] = world.offsets[w.number], [x,y,,cx=x,cy=y] = regions[w.number].icons[w.id-1];
  return { ...w, key:w.number+'-'+w.id, x:100*(left+cx)/world.width, y:100*(top+cy)/world.height,
    label:w.name+' · '+w.leader+' · '+w.region, paint:rosterEmblem(w.number, w.id) };
}));
const sites = computed(() => {
  const locations = new Map();
  for (const pin of pins.value) {
    const key = pin.x+','+pin.y;
    if (!locations.has(key)) locations.set(key,{key,x:pin.x,y:pin.y,pins:[]});
    locations.get(key).pins.push(pin);
  }
  return [...locations.values()];
});
const groups = computed(() => {
  const list = new Map();
  for (const pin of pins.value) {
    if (!list.has(pin.number)) list.set(pin.number,{number:pin.number,name:pin.region,pins:[]});
    list.get(pin.number).pins.push(pin);
  }
  return [...list.values()];
});
const current = computed(() => pins.value.find(pin => pin.key === selected.value));
</script>
<style scoped>
.final-map { min-width:0; margin-bottom:1.4rem; }
.completed-lineup { display:flex; align-items:baseline; flex-wrap:wrap; gap:.15rem .75rem; }
.map-controls { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:.65rem; }
.final-map h2,.final-map p { margin:0; }
.final-map p { color:var(--color-text-muted); }
.map-viewport { overflow:hidden; border-radius:.55rem; margin:.75rem 0; }
.map-surface { position:relative; isolation:isolate; }
.map-surface img { display:block; width:100%; height:auto; filter:brightness(.78); }
.site { position:absolute; display:flex; transform:translate(-50%,-50%); }
.site:focus-within,.site:has(.selected) { z-index:2; }
.final-map button.map-pin { display:block; padding:0; width:clamp(12px,1.7vw,23px); height:auto; aspect-ratio:1; min-block-size:0; border:1px solid #e8ddd1; border-radius:50%; background:#292725; }
.map-pin .emblem { display:block; height:100%; border-radius:50%; background-repeat:no-repeat; }
.map-pin { position:relative; }
.pin-label { display:none; position:absolute; bottom:calc(100% + 3px); left:50%; transform:translateX(-50%);
  width:max-content; max-width:12rem; font-size:.78rem; line-height:1.25; padding:.1rem .35rem; color:#fff; background:#211e1b; border-radius:.25rem; pointer-events:none; }
.site:hover,.site:focus-within { z-index:3; }
.map-pin:is(:hover,:focus-visible,.selected) .pin-label { display:block; }
.nearTop .pin-label { top:calc(100% + 3px); bottom:auto; }
.nearLeft .pin-label { left:0; transform:none; }
.nearRight .pin-label { right:0; left:auto; transform:none; }
.map-pin.selected { outline:3px solid var(--accent-color); }
.map-controls label { width:min(23rem,100%); }
</style>
