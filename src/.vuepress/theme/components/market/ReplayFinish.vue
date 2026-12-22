<template>
  <div class="finish">
    <div class="line">
      <b>{{ label }}</b>
      <span>{{ flips }} {{ flips === 1 ? 'switch' : 'switches' }}<template v-if="last">, Last on turn {{ last }}</template></span>
    </div>
    <div class="rail" aria-hidden="true">
      <i v-for="run in runs" :key="run.start" :class="run.side" :style="{flex:run.size}"
        :title="run.label + ', Turns ' + run.start + '–' + (run.start + run.size - 1)" />
    </div>
    <div class="line">
      <span>Turn {{ track.first }}</span>
      <span class="key"><i class="Y"/> Yes <i class="N"/> No <template v-if="track.path.includes('?')"><i/> Gap</template></span>
      <span>{{ track.first + track.path.length - 1 }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
const props = defineProps({ track:{ type:Object, required:true } });
const runs = computed(() => [...props.track.path.matchAll(/(.)\1*/g)].map(match => ({
  start:props.track.first + match.index, size:match[0].length, side:match[1],
  label:match[1] === 'Y' ? 'Yes' : match[1] === 'N' ? 'No' : 'Missing reading',
})));
const switches = computed(() => runs.value.filter((r,i,a) => i && r.side !== '?' && a[i-1].side !== '?'));
const flips = computed(() => switches.value.length);
const last = computed(() => switches.value.at(-1)?.start);
const label = computed(() => ({ Close:'Close finish', Other:'Turn history', Static:'No movement' }[props.track.finish] ?? props.track.finish));
</script>

<style scoped>
.finish { margin-top:.8rem; color:var(--quiet); font-size:.82rem; font-variant-numeric:tabular-nums; }
.line,.rail,.key { display:flex; align-items:center; }
.line { justify-content:space-between; gap:.2rem; flex-wrap:wrap; }
.line:first-child { flex-direction:column; align-items:flex-start; }
.line b { color:var(--panel-text-color); }
.rail { gap:1px; margin:.32rem 0; border-radius:3px; overflow:hidden; }
.finish i { height:8px; background:var(--lab-soft); }
.key i { width:8px; border-radius:50%; margin:0 .25rem 0 .6rem; }
.finish i.Y { background:#edb653; }
.finish i.N { background:#86abe1; }
</style>
