<template>
  <section class="history-chart">
    <h2>{{ ranking ? 'Power rankings' : 'Territory' }}</h2>
    <p class="annotation">{{ ranking ? 'Ranked entries in the archive, with first place at the top.' :
      'Owned tiles at the end of each episode on the official map.' }}</p>
    <div class="plot">
      <div class="scale"><span>{{ ranking ? '#1' : maximum }}</span><span>{{ ranking ? '#' + maximum : 0 }}</span></div>
      <div class="graph" @pointermove="inspect" @pointerdown.prevent="inspect">
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0H400M0 50H400M0 100H400" stroke="currentColor" opacity=".24" />
          <polyline v-for="(line, i) in lines" :key="i" :points="line" fill="none"
            stroke="var(--field-label-color)" vector-effect="non-scaling-stroke" stroke-width="2.5" stroke-linejoin="round" />
          <line :x1="point.x" :x2="point.x" y1="0" y2="100" stroke="currentColor" stroke-dasharray="3 2" />
        </svg>
        <span v-for="(dot,i) in points" :key="dot.episode" class="dot" :class="{ selected:i === index }"
          :style="{ left:dot.x/4+'%',top:dot.y+'%' }" />
        <div class="episodes" aria-hidden="true"><span>Ep. {{ points[0].episode }}</span><span v-if="points.length > 1">Ep. {{ points.at(-1).episode }}</span></div>
        <input v-if="points.length > 1" type="range" min="0" :max="points.length - 1" v-model.number="index"
          :aria-label="ranking ? 'Explore rankings by episode' : 'Explore territory by episode'" :aria-valuetext="summary" />
      </div>
    </div>
    <div class="plot-footer">
      <button aria-label="Previous data point" :disabled="!index" @click="index--">←</button>
      <router-link :to="destination" @click.capture="rememberPoint">
        {{ summary }}
        <span>{{ ranking ? 'View ranking' : 'View map' }} <span aria-hidden="true">→</span></span>
        <SpoilerBadge v-if="ranking" :to="destination" placement="text" />
      </router-link>
      <button aria-label="Next data point" :disabled="index === points.length - 1" @click="index++">→</button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue';
import {useRoute,useRouter} from 'vue-router';
import { episodeMapRoute } from '../../../../shared/episodeMap.mjs';
const props = defineProps({ rows: { type: Array, required: true }, ranking: Boolean, civilization: String });
const index = ref(props.rows.length - 1);
const route=useRoute(),router=useRouter();
function rememberPoint(event){
  if(props.ranking || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
  router.options.history.replace(route.fullPath,{mapChartEpisode:point.value.episode});
}
onMounted(()=>{
  if(props.ranking)return;
  const selected=props.rows.findIndex(row=>row.episode===window.history.state?.mapChartEpisode);
  if(selected!==-1)index.value=selected;
});
const maximum = computed(() => Math.max(props.ranking ? 2 : 1, ...props.rows.map(row => props.ranking ? row.rank : row.tiles)));
const points = computed(() => {
  const first = props.rows[0].episode;
  const span = props.rows.at(-1).episode - first;
  return props.rows.map(row => ({
    ...row, x: span ? (row.episode - first) * 400 / span : 200,
    y: 100 * (props.ranking ? (row.rank - 1) / (maximum.value - 1) : 1 - row.tiles / maximum.value),
  }));
});
const lines = computed(() => {
  const runs = [];
  points.value.forEach((p, i) => {
    if (!i || p.episode - points.value[i-1].episode > 1) runs.push([]);
    runs.at(-1).push(p.x + ',' + p.y);
  });
  return runs.map(run => run.join(' '));
});
const point = computed(() => points.value[index.value]);
const destination = computed(() => point.value.to || episodeMapRoute(
  point.value.episode, props.civilization,
));
const summary = computed(() => {
  const p = point.value;
  const value = props.ranking ? '#' + p.rank : p.tiles + (p.tiles === 1 ? ' tile · ' : ' tiles · ') + p.cities + (p.cities === 1 ? ' city' : ' cities');
  return 'Ep. ' + p.episode + ' · ' + value;
});
function inspect(event) {
  if (event.type === 'pointerdown') {
    event.currentTarget.querySelector('input')?.focus({ preventScroll:true });
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  const rect = event.currentTarget.getBoundingClientRect();
  const x = 400 * (event.clientX - rect.left) / rect.width;
  index.value = points.value.reduce((best, p, i) => Math.abs(p.x - x) < Math.abs(points.value[best].x - x) ? i : best, 0);
}
</script>

<style scoped>
.history-chart { min-width:0; border:1px solid var(--panel-border-color); background:var(--panel-bg-color); padding:1.2rem; border-radius:14px; }
h2, p { margin:0; }
.annotation { font-size:.94rem; color:var(--panel-muted-color); line-height:1.45; min-height:2.9em; margin-top:.35rem; }
.plot { display:flex; gap:.8rem; height:8rem; margin:1.3rem .5rem 2.25rem 0; }
.scale { display:flex; flex-direction:column; justify-content:space-between; color:var(--panel-muted-color); font-size:.82rem; line-height:1; margin-block:-.4rem; }
.graph { position:relative; flex:1; touch-action:pan-y; cursor:crosshair; }
.episodes { position:absolute; width:100%; display:flex; justify-content:space-between; top:calc(100% + .6rem); color:var(--panel-muted-color); font-size:.8rem; }
svg, input { position:absolute; inset:0; width:100%; height:100%; margin:0; }
input { opacity:0; pointer-events:none; }
.graph:focus-within { outline:2px solid var(--field-label-color); outline-offset:6px; }
.dot { position:absolute; transform:translate(-50%,-50%); background:var(--field-label-color); width:5px; height:5px; border-radius:50%; }
.selected { width:10px; height:10px; box-shadow:0 0 0 2px var(--panel-bg-color),0 0 0 4px var(--field-label-color); }
.plot-footer { display:flex; justify-content:space-between; align-items:center; text-align:center; gap:.4rem; font-variant-numeric:tabular-nums; }
button { color:var(--page-text-color); background:transparent; border:1px solid var(--panel-border-color); font:inherit; padding:.4rem .6rem; min-height:2.6rem; min-width:2.6rem; border-radius:.55rem; cursor:pointer; }
button:disabled { opacity:.45; cursor:default; }
button:enabled:hover { border-color:var(--field-label-color); }
a > span { display:block; font-size:.9rem; margin-top:.18rem; font-weight:600; }
a:hover > span { text-decoration:underline; }
a { color:var(--link-color); font-weight:700; }
</style>
