<template>
  <VotingExpand v-slot="{ expanded, toggle }" label="Lineup map">
    <section class="supporter-panel final-map" :class="{ expanded }" aria-labelledby="final-map-title">
      <header class="vote-row">
        <h2 id="final-map-title">{{ progress.final ? 'Final Lineup' : 'Lineup So Far' }}</h2>
        <div class="map-tools">
          <button type="button" class="vote-icon" aria-label="Zoom out" :disabled="zoom <= 1" @click="scale(-1)"><ReaderIcon name="minus" /></button>
          <button type="button" title="Reset zoom" @click="scale(0)">{{ Math.round(zoom * 100) }}%</button>
          <button type="button" class="vote-icon" aria-label="Zoom in" :disabled="zoom >= 4" @click="scale(1)"><ReaderIcon name="plus" /></button>
          <button type="button" class="vote-icon" :aria-label="expanded ? 'Exit fullscreen' : 'Fullscreen map'" @click="toggle">
            <ReaderIcon :name="expanded ? 'minimize' : 'full'" />
          </button>
        </div>
      </header>
      <div class="vote-row map-controls">
        <div class="pin-search" @focusout="leaveSearch" @keydown.esc.stop.prevent="suggest = false">
          <input type="search" aria-label="Find a civilization, leader or region" placeholder="Civilization, leader or region"
            v-model="query" @input="suggest = true" @focus="suggest = true" @keydown.down.prevent="$event.target.nextElementSibling?.querySelector('button')?.focus()" @keydown.enter.prevent="matches.length && choose(matches[0])">
          <div v-if="suggest && query.trim()" class="suggestions">
            <p v-if="!matches.length" role="status">No matching winners.</p>
            <button v-for="pin in matches" :key="pin.key" type="button" @mousedown.prevent @click="choose(pin)">
              <span class="vote-crest" aria-hidden="true" :style="pin.paint" />
              <span>{{ pin.name }} <small>{{ pin.leader }} · {{ pin.region }}</small></span>
            </button>
          </div>
        </div>
        <p class="supporter-muted">Select a civilization to see its result. Zoom in and drag to explore.</p>
      </div>
      <div class="lineup-stage" @keydown.esc="clear">
      <div ref="viewport" @scroll="placeCard" class="map-viewport" role="region" aria-label="World map of the elected civilizations" tabindex="0"
        @pointerdown="startDrag" @pointermove="pan" @lostpointercapture="drag = null" @pointerup="drag = null" @pointercancel="drag = null">
        <div class="map-surface" :style="{ width:(zoom * 100)+'%', minWidth:(zoom * 58)+'rem' }">
          <img :src="art.url('final-terrain.webp')" alt="" draggable="false" :width="world.width" :height="world.height">
          <div v-for="site in sites" :key="site.key" class="site" :style="{left:site.x+'%',top:site.y+'%'}">
            <button v-for="pin in site.pins" :key="pin.key" class="map-pin" :class="{ selected:pin.key === selected, nearTop:site.y < 12, nearLeft:site.x < 8, nearRight:site.x > 92 }"
              type="button" :data-pin="pin.key" :aria-label="pin.label" :aria-pressed="pin.key === selected" :title="pin.label"
              @click="choose(pin)" @keydown.tab="focusInfo($event,pin)">
              <span class="emblem" aria-hidden="true" :style="pin.paint"></span>
              <span class="pin-label" aria-hidden="true">{{ pin.name }}</span>
            </button>
          </div>
        </div>
      </div>
        <div v-if="current" ref="card" class="pin-info" :style="cardStyle" aria-live="polite">
          <span class="vote-crest" aria-hidden="true" :style="current.paint" />
          <div><strong>{{ current.name }}</strong> · {{ current.leader }}
            <small>{{ current.region }}<template v-if="current.result?.margin != null"> · {{ current.result.votes }}–{{ current.result.second }}</template></small>
          </div>
          <button type="button" @click="$emit('watch', current.regionId)">Replay</button>
          <button type="button" class="vote-icon" aria-label="Clear selection" @click="clear"><ReaderIcon name="close" /></button>
        </div>
      </div>
    </section>
  </VotingExpand>
</template>
<script setup>
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { normalizeName } from '../../../data/historyLinks.mjs';
import VotingExpand from './VotingExpand.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
const props = defineProps({ progress:{type:Object,required:true}, art:Object, entries:Array, selected:String, initialZoom:Number });
const emit = defineEmits(['watch','pick','zoom']);
const world = props.art.world;
const viewport = ref(), zoom = ref(props.initialZoom || 1), suggest = ref(false), query = ref('');
const drag = ref(null), card = ref(), cardStyle = ref({visibility:'hidden'});
let observer;
function placeCard() {
  const el = viewport.value, popup = card.value;
  if (!el || !popup) return;
  const target = el.querySelector('[aria-pressed="true"]');
  if (!target) return;
  const pin = target.getBoundingClientRect(), box = el.getBoundingClientRect();
  const x = pin.left + pin.width/2 - box.left, y = pin.top + pin.height/2 - box.top;
  const gap = pin.width/2 + 8;
  const top = y > popup.offsetHeight + gap + 4 ? y - popup.offsetHeight - gap : y + gap;
  cardStyle.value = {
    visibility:x < 0 || y < 0 || x > el.clientWidth || y > el.clientHeight ? 'hidden' : 'visible',
    top:Math.max(4, Math.min(top,el.clientHeight - popup.offsetHeight - 4)) + 'px',
    left:Math.max(4,Math.min(x-popup.offsetWidth/2,el.clientWidth-popup.offsetWidth-4)) + 'px',
  };
}
function focusInfo(event,pin) {
  if (event.shiftKey || props.selected !== pin.key || !card.value || cardStyle.value.visibility === 'hidden') return;
  event.preventDefault();
  card.value.querySelector('button')?.focus({ preventScroll:true });
}
function clear(event) {
  if (!props.selected) return;
  event.preventDefault();
  viewport.value.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  emit('pick','');
}
watch(card,(popup,previous) => {
  if (previous) observer?.unobserve(previous);
  if (popup) observer?.observe(popup);
});
watch(() => props.selected, placeCard, { flush:'post' });
const pins = computed(() => props.progress.winners.map(w => {
  const [left,top] = world.offsets[w.number], [x,y,,cx=x,cy=y] = props.art.regions[w.number].icons[w.id-1];
  const key = w.number+'-'+w.id;
  return { ...w, key, x:100*(left+cx)/world.width, y:100*(top+cy)/world.height,
    result:props.entries.find(row => row.id === w.regionId)?.results.find(r => r.winner === w.id),
    label:w.name+' · '+w.leader+' · '+w.region, paint:props.art.emblem(w.number,w.id) };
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
const matches = computed(() => pins.value.filter(pin => normalizeName(pin.label).includes(normalizeName(query.value))));
const current = computed(() => pins.value.find(pin => pin.key === props.selected));
function leaveSearch(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) suggest.value = false;
}
function center(pin) {
  const el = viewport.value;
  if (!el || !pin) return;
  el.scrollLeft = el.scrollWidth * pin.x / 100 - el.clientWidth / 2;
  el.scrollTop = el.scrollHeight * pin.y / 100 - el.clientHeight / 2;
}
async function choose(pin) {
  suggest.value = false;
  query.value = '';
  if (props.selected !== pin.key) emit('pick', pin.key);
  await nextTick();
  center(pin);
  placeCard();
  viewport.value?.querySelector('[data-pin="' + pin.key + '"]')?.focus({ preventScroll:true });
}
async function scale(delta) {
  const el = viewport.value;
  const pin = current.value || { x:(el.scrollLeft + el.clientWidth/2) / el.scrollWidth * 100, y:(el.scrollTop + el.clientHeight/2) / el.scrollHeight * 100 };
  zoom.value = delta ? Math.min(4,Math.max(1,zoom.value + delta * .5)) : 1;
  emit('zoom', zoom.value);
  await nextTick();
  center(pin);
  placeCard();
}
function startDrag(event) {
  if (event.pointerType !== 'mouse' || event.button || event.target.closest('button')) return;
  const el = viewport.value;
  drag.value = { x:el.scrollLeft + event.clientX, y:el.scrollTop + event.clientY };
  el.setPointerCapture(event.pointerId);
}
function pan(event) {
  if (!drag.value) return;
  viewport.value.scrollLeft = drag.value.x - event.clientX;
  viewport.value.scrollTop = drag.value.y - event.clientY;
}
onMounted(() => {
  center(current.value);
  observer = new ResizeObserver(placeCard);
  observer.observe(viewport.value);
  if (card.value) observer.observe(card.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>
<style scoped>
.final-map { min-width:0; container:lineup / inline-size; }
.final-map h2,.final-map p { margin:0; }
.final-map.expanded { border:0; padding:0; }
.map-tools,.pin-info { display:flex; align-items:center; gap:.4rem; }
.map-tools button { padding:.5rem; }
.lineup-stage { position:relative; }
.pin-info { position:absolute; z-index:4; width:min(18rem,calc(100% - 1.5rem)); gap:.55rem; flex-wrap:wrap; line-height:1.25;
  padding:.8rem; background:var(--panel-bg-color); border:1px solid var(--vote-edge); border-radius:.8rem; box-shadow:0 4px 22px #0008; }
.pin-info div { flex:1 1 calc(100% - 3rem); }
.pin-info small { margin-top:.2rem; }
.pin-info button:last-child { margin-left:auto; }
.pin-info button { padding-inline:.55rem; color:var(--field-label-color); border-color:var(--vote-edge); }
.final-map small { display:block; font-weight:400; color:var(--color-text-muted); }
.map-controls { margin-block:.8rem; }
.pin-search { position:relative; flex:1 1 16rem; max-width:23rem; z-index:5; }
.pin-search input { min-height:46px; }
.suggestions { position:absolute; inset:calc(100% + .35rem) 0 auto; padding:.5rem; max-height:40dvh; overflow:auto;
  background:var(--panel-bg-color); border:1px solid var(--panel-border-color); border-radius:.8rem; box-shadow:0 8px 30px #0005; }
.suggestions button { width:100%; justify-content:flex-start; text-align:left; border:none; }
.map-viewport { overflow:auto; max-height:60dvh; border-radius:.65rem; background:#151515; cursor:grab; user-select:none; }
.map-viewport:active { cursor:grabbing; }
.expanded .map-viewport { max-height:75dvh; }
.map-surface { position:relative; isolation:isolate; min-width:58rem; container:terrain / inline-size; }
.map-surface img { display:block; width:100%; height:auto; filter:brightness(.78); }
.site { position:absolute; display:flex; transform:translate(-50%,-50%); }
.site:focus-within,.site:has(.selected) { z-index:2; }
.final-map button.map-pin { display:block; position:relative; padding:0; width:clamp(24px,2.1cqi,44px); height:auto; aspect-ratio:1; min-block-size:0; border:1px solid #e8ddd1; border-radius:50%; background:#292725; }
.map-pin .emblem { display:block; height:100%; border-radius:50%; background-repeat:no-repeat; }
.pin-label { display:none; position:absolute; bottom:calc(100% + 3px); left:50%; transform:translateX(-50%);
  width:max-content; max-width:12rem; font-size:.78rem; line-height:1.25; padding:.15rem .4rem; color:#fff; background:#211e1b; border-radius:.25rem; pointer-events:none; }
.site:hover,.site:focus-within { z-index:3; }
.map-pin:not(.selected):is(:hover,:focus-visible) .pin-label { display:block; }
.nearTop .pin-label { top:calc(100% + 3px); bottom:auto; }
.nearLeft .pin-label { left:0; transform:none; }
.nearRight .pin-label { right:0; left:auto; transform:none; }
.map-pin.selected { outline:3px solid var(--accent-color); }
@container lineup (max-width:58rem) {
  .pin-search { max-width:none; flex-basis:100%; }
}
@container lineup (max-width:33rem) {
  .pin-info { gap:.45rem; padding:.65rem; }
  .map-controls p { font-size:.85rem; }
  .map-viewport { max-height:48dvh; }
}
</style>
