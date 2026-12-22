<template>
  <div v-if="active" class="distance-chart">
    <div class="readout" aria-hidden="true">
      <strong>Ep. {{ active.episode }}</strong>
      <span v-for="line in lines" :key="line.key" class="legend" :class="line.key">
        {{ line.label }} <b>{{ active[line.key]?.toFixed(2) ?? '—' }}</b>
      </span>
      <span class="units">Average gap in places</span>
    </div>
    <div class="plot" role="group" aria-label="Average rank gap by episode. Zero is a perfect match. Use the arrow keys to explore and Enter to select."
      @keydown="move" @pointerleave="hover = null">
      <svg width="100%" height="100%" aria-hidden="true">
        <g v-for="tick in ticks" :key="tick">
          <line x2="100%" :y1="height(tick)" :y2="height(tick)" class="rule"/>
          <text x="-9" :y="height(tick)" dy=".33em" text-anchor="end">{{ tick }}</text>
        </g>
        <line :x1="active.x+'%'" :x2="active.x+'%'" y2="100%" class="cursor"/>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path v-for="line in lines" :key="line.key" :class="line.key" :d="line.path"
            fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/>
        </svg>
        <g v-for="line in lines" :key="line.key" :class="line.key">
          <circle v-for="p in line.points" :key="p.episode" :cx="p.x+'%'" :cy="height(p[line.key])"
            :r="(p.episode === active.episode ? 4.5 : 2) + (line.key === 'official' && p.tie ? 1.5 : 0)"
            fill="currentColor" :class="{ ring:line.key === 'official' && p.tie }"/>
        </g>
        <text x="-9" y="100%" dy="1.8em" text-anchor="end">Ep.</text>
        <text v-for="tick in labels" :key="tick.episode" y="100%" dy="1.8em" :x="tick.x+'%'"
          text-anchor="middle" :class="{ minor:tick.minor }">{{ tick.episode }}</text>
      </svg>
      <button v-for="p in weeks" :key="p.episode" type="button" class="week" :style="p.target"
        :aria-label="description(p)" :aria-current="episode === p.episode ? 'true' : undefined"
        :tabindex="p === selected ? 0 : -1" @pointerenter="hover = p.episode" @pointerleave="hover = null"
        @focus="focus = p.episode; hover = null" @blur="focus = null"
        @click="$emit('select',p.episode)"></button>
    </div>
  </div>
  <span v-else class="lab-muted">No scored episodes yet.</span>
</template>

<script setup>
import { computed, ref } from 'vue';

const props = defineProps({ points:{ type:Array, required:true }, episode:Number });
defineEmits(['select']);
const hover = ref(null), focus = ref(null);
const scored = computed(() => props.points.filter(p => p.community != null || p.official != null)
  .sort((a,b) => a.episode - b.episode));
const span = computed(() => scored.value.at(-1)?.episode - scored.value[0]?.episode);
const weeks = computed(() => scored.value.map(p => {
  const x = span.value ? 100 * (p.episode - scored.value[0].episode) / span.value : 50;
  const half = 50 / (span.value || 1);
  const target = { left:Math.max(0,x - half) + '%', right:Math.max(0,100 - x - half) + '%' };
  return { ...p, tie:p.community === p.official, x, target };
}));
const selected = computed(() => weeks.value.find(p => p.episode === (focus.value ?? props.episode)) ?? weeks.value.at(-1));
const active = computed(() => weeks.value.find(p => p.episode === hover.value) ?? selected.value);

const ticks = computed(() => {
  const max = Math.max(1, ...weeks.value.flatMap(p => [p.community,p.official]));
  const step = [0.25,0.5,1,2,3,4,5,10,15,20].find(n => n * 4 >= max) ?? Math.ceil(max / 4);
  return Array.from({ length:Math.ceil(max / step) + 1 }, (_,i) => i * step);
});
const y = gap => 100 * gap / ticks.value.at(-1);
const height = gap => y(gap) + '%';
const labels = computed(() => {
  const stride = Math.max(1,Math.ceil(span.value / 8));
  return weeks.value.flatMap(p => {
    const edge = Math.min(p.x,100 - p.x);
    if (span.value && edge > 0 && (edge < 10 || p.episode % stride)) return [];
    return [{ ...p, minor:span.value && edge > 0 && (edge < 20 || p.episode % (2 * stride) !== 0) }];
  });
});

// The two lists may skip different weeks. Restart each path independently.
function series(key,label) {
  const points = weeks.value.filter(p => p[key] != null);
  const path = points.map((p,i) => (points[i - 1]?.episode === p.episode - 1 ? 'L' : 'M') + p.x + ',' + y(p[key])).join('');
  return { key, label, points, path };
}
const lines = computed(() => [series('community','Community'),series('official','Power rankers')]);
function description(p) {
  return 'Episode ' + p.episode + '. ' + lines.value.map(({key,label}) =>
    label + (p[key] == null ? ' unavailable' : ' gap ' + p[key].toFixed(2) + ' places')).join('. ');
}
function move(event) {
  const next = {
    ArrowLeft:event.target.previousElementSibling, ArrowRight:event.target.nextElementSibling,
    Home:event.currentTarget.querySelector('button'), End:event.currentTarget.lastElementChild,
  }[event.key];
  if (next?.tagName !== 'BUTTON') return;
  event.preventDefault();
  next.focus({preventScroll:true});
}
</script>

<style scoped>
.distance-chart { container:distance / inline-size; min-width:0; font-variant-numeric:tabular-nums; padding-bottom:1.8rem; }
.readout,.legend { display:flex; align-items:center; line-height:1.3; }
.readout { gap:.3rem 1rem; font-size:.9rem; }
.legend { gap:.35rem; white-space:nowrap; }
.legend::before { content:""; width:1.2rem; border-top:3px solid; }
.legend.official::before { border-top-style:dashed; }
.community { color:var(--field-label-color); }
.official { color:var(--rank-mint,#8cdeb9); }
:global(html[data-theme="light"] .distance-chart .official) { color:var(--rank-mint,#126038); }
.units { margin-left:auto; color:var(--color-text-muted); font-size:.84rem; }
.plot { position:relative; height:7.4rem; margin:1rem 1rem 0 2.5rem; }
svg { display:block; overflow:visible; }
text { font-size:.77rem; fill:var(--color-text-muted); }
.rule { stroke:var(--panel-border-color); }
.cursor { stroke:var(--color-text-muted); stroke-dasharray:2 3; }
path { stroke-width:2.5; stroke-linejoin:round; }
path.official { stroke-dasharray:5 4; }
.ring { fill:none; stroke:currentColor; stroke-width:1.7; }
.distance-chart .plot .week {
  position:absolute; top:-.5rem; height:calc(100% + 1rem);
  margin:0; padding:0; border:0; border-radius:0; background:transparent; min-width:0;
}
.plot .week:enabled:hover { background:transparent; }
.plot .week:focus-visible { outline:2px solid var(--field-label-color); outline-offset:0; }
.week:first-of-type::before,.week:last-of-type::after { content:""; position:absolute; inset-block:0; width:.6rem; }
.week:first-of-type::before { right:100%; }
.week:last-of-type::after { left:100%; }
@container distance (max-width:36rem) {
  .readout { display:grid; grid-template-columns:auto auto; justify-content:space-between; font-size:.84rem; column-gap:.3rem; }
  .units { grid-area:1/2; }
  .legend { grid-row:2; gap:.25rem; }
  .legend::before { width:.9rem; }
  .plot { height:6.4rem; }
}
@container distance (max-width:22rem) {
  .minor { display:none; }
  .readout,.units { font-size:.76rem; }
  .legend::before { width:.7rem; }
}
</style>
