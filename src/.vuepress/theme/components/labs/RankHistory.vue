<template>
  <div class="rank-history">
    <template v-if="ranked.length">
      <div class="readout" aria-hidden="true">
        <strong>Ep. {{ active.episode }}</strong>
        <span v-for="line in series" :key="line.key" class="series" :class="line.key">
          {{ line.label }} <b>{{ rankLabel(active[line.key]) }}</b>
        </span>
        <span v-if="hasScores" class="score">
          {{ ballotLabel(active) || 'Score unavailable' }}
        </span>
      </div>
      <div class="plot" role="group" :aria-label="name + ' rankings by episode. Use the arrow keys to explore and Enter to select.'"
        @keydown="move">
        <svg width="100%" height="100%" aria-hidden="true">
          <g v-for="rank in ticks" :key="rank">
            <line x2="100%" :y1="y(rank)+'%'" :y2="y(rank)+'%'" class="rule"/>
            <text x="-10" :y="y(rank)+'%'" dy=".33em" text-anchor="end">#{{ rank }}</text>
          </g>
          <line :x1="active.x+'%'" :x2="active.x+'%'" y2="100%" class="marker"/>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path v-for="line in series" :key="line.key" :class="line.key" :d="line.path"
              fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/>
          </svg>
          <g v-for="line in series" :key="line.key" :class="line.key">
            <circle v-for="dot in line.dots" :key="dot.episode" :cx="dot.x+'%'" :cy="dot.y+'%'"
              :r="dot.episode === active.episode ? 5 : 2.75" fill="currentColor"
              :class="{ ring:line.key === 'official' && dot.tie }"/>
          </g>
          <text x="-10" y="100%" dy="1.85em" text-anchor="end">Ep.</text>
          <text v-for="tick in labels" :key="tick.episode" :x="tick.x+'%'" y="100%" dy="1.85em"
            :class="{ minor:tick.minor }" text-anchor="middle">{{ tick.episode }}</text>
        </svg>
        <button v-for="p in ranked" :key="p.episode" type="button" class="week" :style="p.hit"
          :aria-label="description(p)" :aria-current="p.episode === episode ? 'true' : undefined"
          :tabindex="p.episode === tabStop ? 0 : -1"
          @pointerenter="hover = p.episode" @pointerleave="hover = null"
          @focus="focus = p.episode; hover = null" @blur="focus = null"
          @click="$emit('select',p.episode)"></button>
      </div>
    </template>
    <span v-else class="lab-muted">No ranks available for {{ name }} yet.</span>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({ points:{ type:Array, required:true }, episode:Number, name:String });
defineEmits(['select']);
const hover = ref(null), focus = ref(null);
const span = computed(() => props.points.at(-1)?.episode - props.points[0]?.episode);
const ticks = computed(() => {
  const last = Math.max(2, ...props.points.flatMap(p => [p.community, p.official]).filter(Number.isFinite));
  const step = [1,2,3,4,5,10,15,20].find(n => n * 4 >= last) ?? Math.ceil(last / 4);
  const values = [1];
  for (let i = Math.max(2, step); values.at(-1) < last; i += step) values.push(i);
  return values;
});
const y = rank => 100 * (rank - 1) / (ticks.value.at(-1) - 1);
const timeline = computed(() => props.points.map(point => ({
  ...point, x:span.value ? 100 * (point.episode - props.points[0].episode) / span.value : 50,
})));
const labels = computed(() => {
  if (!span.value) return timeline.value;
  const step = [1,2,5,10,20].find(n => n * 8 >= span.value) ?? Math.ceil(span.value / 8);
  return timeline.value.flatMap(p => {
    const edge = Math.min(p.x,100 - p.x);
    if (edge > 0 && (edge < 10 || p.episode % step)) return [];
    return [{ ...p, minor:edge > 0 && (edge < 20 || p.episode % (2 * step) !== 0) }];
  });
});

// Keep the actual episode spacing. Each missing rank starts a new SVG subpath.
function trace(key, label) {
  let path = '';
  const dots = [];
  const rows = timeline.value;
  const joins = (a,b) => a?.[key] != null && b?.[key] != null && a.episode + 1 === b.episode;
  rows.forEach((p,i) => {
    if (p[key] == null) return;
    const connected = joins(rows[i-1],p);
    path += (connected ? 'L' : 'M') + p.x + ',' + y(p[key]);
    if (rows.length <= 16 || !connected || !joins(p,rows[i+1]) || p.episode === active.value.episode) {
      dots.push({ ...p, y:y(p[key]), tie:p.community === p.official });
    }
  });
  return { key,label,path,dots };
}
const series = computed(() => [trace('community','Community'),trace('official','Power Rankers')]);
const ranked = computed(() => timeline.value.filter(p => p.community != null || p.official != null).map(p => {
  const half = span.value ? 50 / span.value : 50;
  const left = Math.max(0,p.x-half);
  return { ...p, hit:{ left:left+'%', width:(Math.min(100,p.x+half)-left)+'%' } };
}));
const tabStop = computed(() => ranked.value.find(p => p.episode === (focus.value ?? props.episode))?.episode ?? ranked.value.at(-1)?.episode);
const active = computed(() => timeline.value.find(p => p.episode === (hover.value ?? focus.value ?? props.episode)) ?? ranked.value.at(-1));
watch(() => [props.name, props.episode], () => { hover.value = focus.value = null; });

const rankLabel = rank => rank == null ? '—' : '#' + rank;
const hasScores = computed(() => ranked.value.some(p => p.community != null && p.score != null));
const ballotLabel = p => p.community == null || p.score == null ? ''
  : p.score.toFixed(1) + ' pts, ' + p.count + (p.count === 1 ? ' ballot' : ' ballots');
function description(p) {
  const summary = series.value.map(line => line.label + ' ' + (p[line.key] == null ? 'unavailable' : rankLabel(p[line.key])));
  if (p.community != null && p.score != null) summary.push(ballotLabel(p));
  return 'Episode ' + p.episode + ', ' + summary.join(', ');
}
function move(event) {
  const current = event.target;
  const buttons = event.currentTarget;
  const next = {
    ArrowLeft:current.previousElementSibling, ArrowRight:current.nextElementSibling,
    Home:buttons.querySelector('button'), End:buttons.lastElementChild,
  }[event.key];
  if (next?.tagName !== 'BUTTON') return;
  event.preventDefault();
  hover.value = null;
  next.focus({ preventScroll:true });
}
</script>

<style scoped>
.rank-history {
  --readers:var(--field-label-color); --rankers:#73ddc7;
  min-width:0; container:history / inline-size; font-variant-numeric:tabular-nums;
}
:global(html[data-theme="light"] .rank-history) { --readers:#805009; --rankers:#096a5b; }
.readout, .series { display:flex; align-items:center; line-height:1.3; }
.readout { flex-wrap:wrap; gap:.35rem 1.15rem; font-size:.91rem; }
.readout strong { min-width:3.2rem; }
.community { color:var(--readers); }
.official { color:var(--rankers); }
.series { gap:.38rem; white-space:nowrap; }
.series b { min-width:1.8rem; }
.series::before { content:""; width:1.28rem; border-top:3px solid; }
.series.official::before { border-top-style:dashed; }
.score { margin-left:auto; color:var(--color-text-muted); }
.plot { position:relative; height:7.6rem; margin:1.25rem 1rem 1.95rem 2.45rem; }
svg { display:block; overflow:visible; }
text { fill:var(--color-text-muted); font-size:.8rem; }
.rule { stroke:var(--panel-border-color); }
.marker { stroke:var(--color-text-muted); stroke-dasharray:2 3; }
path { stroke-linejoin:round; stroke-width:2.6; }
path.official { stroke-dasharray:5 4; stroke-width:2.25; }
.ring { fill:none; stroke:currentColor; stroke-width:2; }
.plot .week {
  position:absolute; top:-.5rem; height:calc(100% + 1rem); margin:0; padding:0; border:0; min-width:0;
  border-radius:0; background:transparent; cursor:pointer;
}
.plot .week:enabled:hover { background:transparent; }
.plot .week:focus-visible { outline:2px solid var(--field-label-color); outline-offset:1px; }
.week:first-of-type::before, .week:last-of-type::after { content:""; position:absolute; inset-block:0; width:.6rem; }
.week:first-of-type::before { right:100%; }
.week:last-of-type::after { left:100%; }
@container history (max-width:36rem) {
  .readout { display:grid; grid-template-columns:auto auto; justify-content:space-between; font-size:.84rem; column-gap:.4rem; }
  .score { grid-area:1/2; }
  .series { grid-row:2; gap:.25rem; }
  .series::before { width:.96rem; }
  .minor { display:none; }
  .plot { height:6.9rem; }
}
@container history (max-width:18rem) {
  .readout { font-size:.78rem; }
  .series::before { width:.8rem; }
  .series b { min-width:1.4rem; }
}
</style>
