<template>
  <section class="reveal-player" :aria-label="replay.name + ' results replay'">
    <header class="result-header">
      <h2>{{ replay.name }}</h2>
      <span class="supporter-eyebrow">Regional Result</span>
    </header>
    <small v-if="replay.historical && rows.some(row => row.unreported)">Placements cover the candidates listed in the workbook.</small>
    <p v-if="stage" class="stage">{{ stage }}</p>
    <TransitionGroup name="standing" tag="ol" class="standings" :class="{ final: finished }" aria-label="Candidate standings">
      <li v-for="row in rows" :key="row.id" :class="{ elected:frame.elected.includes(row.id), out:row.score == null && !frame.elected.includes(row.id) }">
        <span class="bar" aria-hidden="true" :style="{ width:(row.score || 0) / maxScore * 100 + '%' }"></span>
        <span class="place">{{ row.place }}</span>
        <span class="candidate"><span v-if="emblems[row.id-1]" class="emblem" aria-hidden="true" :style="emblems[row.id-1]"></span>
          <span>{{ row.name }} <small>{{ row.leader }}</small></span></span>
        <strong><small v-if="frame.elected.includes(row.id)" class="winner-label">Winner</small>{{ row.score ?? (row.unreported ? 'Unreported' : frame.elected.includes(row.id) ? '' : 'Out') }}</strong>
      </li>
    </TransitionGroup>
    <p v-if="finished" class="outcome" role="status">{{ finalText }}</p>
    <div class="playback">
      <button class="supporter-primary" @click="toggle">{{ playing ? 'Pause' : finished ? 'Replay' : 'Play' }}</button>
      <input type="range" min="0" :max="replay.duration" step="100" :value="time" aria-label="Replay position"
        :aria-valuetext="clock(time) + ' of ' + clock(replay.duration)" @input="seek(Number($event.target.value))">
      <span>{{ clock(time) }} / {{ clock(replay.duration) }}</span>
      <button @click="seek(replay.duration)" :disabled="finished">Show result</button>
    </div>
  </section>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import maps from './s5MapIcons.json';
import { playbackReplay, finishingPlaces, revealStageLabel } from '../../../../shared/seasonVoteReveal.mjs';
import { rosterEmblem } from './rosterEmblem.js';
const props = defineProps({ replay:{ type:Object, required:true } });
const replay = computed(() => playbackReplay(props.replay));
const emblems = computed(() => {
  const match = /^s5-trial-(\d+)$/.exec(props.replay.regionId);
  const number = match && Number(match[1]), map = maps[number];
  if (!map) return [];
  return map.icons.map((_, index) => rosterEmblem(number, index + 1));
});
const time = ref(0), playing = ref(false);
let timer, started;
const finished = computed(() => time.value >= replay.value.duration);
const frame = computed(() => replay.value.frames.findLast(f => f.at <= time.value) ?? replay.value.frames[0]);
const stage = computed(() => finished.value ? 'Final Standings' : revealStageLabel(frame.value.label));
const places = computed(() => finishingPlaces(replay.value));
const maxScore = computed(() => Math.max(1, ...Object.values(frame.value.counts)));
const rows = computed(() => {
  const { counts, elected } = frame.value;
  const order = props.replay.candidates.map((candidate, i) => {
    const id = i+1, slot = elected.indexOf(id);
    return { ...candidate, id, unreported:replay.value.historical && !(id in replay.value.frames[0].counts), score:counts[id], sort:slot < 0 ? counts[id] ?? -1 : props.replay.total + props.replay.seats - slot };
  }).sort((a,b) => b.sort-a.sort || a.id-b.id);
  if (finished.value) {
    return order.map(row => ({ ...row, place:places.value.get(row.id) ?? '–' }))
      .sort((a,b) => (places.value.get(a.id) ?? Infinity) - (places.value.get(b.id) ?? Infinity) || a.id-b.id);
  }
  let place = 0;
  return order.map((row, i) => {
    if (!i || row.sort !== order[i-1].sort) place = i+1;
    return { ...row, place:(!frame.value.votes || row.score == null) && !elected.includes(row.id) ? '–' : place };
  });
});
const finalText = computed(() => {
  const names = frame.value.elected.map(id => {
    const c = props.replay.candidates[id-1];
    return c.name + ' (' + c.leader + ')';
  });
  const text = names.length ? (names.length === 1 ? 'Winner · ' : 'Winners · ') + names.join(' and ') : '';
  return names.length === props.replay.seats ? text : [text, 'A slot remains undecided.'].filter(Boolean).join(' · ');
});
function clock(ms) { const s = Math.floor(ms/1000); return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0'); }
function pause() { clearInterval(timer); playing.value = false; }
function seek(value) { pause(); time.value = value; }
function toggle() {
  if (playing.value) { pause(); return; }
  if (finished.value) time.value = 0;
  started = performance.now() - time.value;
  playing.value = true;
  timer = setInterval(() => {
    time.value = Math.min(replay.value.duration, performance.now() - started);
    if (finished.value) pause();
  }, 100);
}
function visibility() { if (document.hidden) pause(); }
watch(() => props.replay, () => seek(0));
onMounted(() => document.addEventListener('visibilitychange', visibility));
onBeforeUnmount(() => { pause(); document.removeEventListener('visibilitychange', visibility); });
</script>
<style scoped>
.reveal-player { min-width:0; }
.result-header, .playback {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: .65rem;
  padding: .75rem 1rem;
  margin-inline: calc(-1 * var(--replay-panel-padding, 0px));
}
.result-header {
  margin-block-start: calc(-1 * var(--replay-panel-padding, 0px));
  background: color-mix(in srgb, var(--accent-color) 4%, var(--panel-bg-color));
  border-block-end: 1px solid var(--panel-border-color);
}
.result-header h2 { margin: 0; font-size: clamp(1.6rem, 3vw, 2.2rem); line-height: 1.15; }
.result-header .supporter-eyebrow { margin-inline-start: auto; letter-spacing: .12em; }
.playback {
  margin-block-end: calc(-1 * var(--replay-panel-padding, 0px));
  border-block-start: 1px solid var(--panel-border-color);
  background: var(--panel-bg-soft-color);
}
.playback button { border-radius: 4px; border-color: color-mix(in srgb, var(--field-label-color) 50%, var(--panel-border-color)); }
.stage { margin:.2rem 0; }
.stage,.outcome { font-weight:800; }
.reveal-player small { color:var(--color-text-muted); }
.standings { list-style:none; margin:.7rem 0 1rem; padding:0; display:grid; gap:.25rem; }
.standings li { position:relative; isolation:isolate; display:grid; grid-template-columns:2ch minmax(0,1fr) auto; align-items:center;
  gap:.65rem; padding:.45rem .7rem; background:var(--panel-bg-soft-color); border-radius:.3rem; overflow:hidden; }
.bar { position:absolute; inset:0 auto 0 0; z-index:-1; background:color-mix(in srgb,var(--accent-color) 18%,transparent); transition:width .45s ease; }
.elected .bar { background:color-mix(in srgb,var(--accent-color) 34%,transparent); }
.standings.final li.elected {
  background: color-mix(in srgb, var(--accent-color) 13%, var(--panel-bg-color));
  box-shadow: inset 3px 0 var(--field-label-color), inset 0 0 0 1px color-mix(in srgb, var(--field-label-color) 48%, var(--panel-border-color));
}
.final .elected .bar { background: transparent; }
.final .winner-label { color: var(--page-text-color); }
.place,.playback span { font-variant-numeric:tabular-nums; }
.candidate { display:flex; align-items:center; gap:.6rem; font-weight:700; }
.emblem { width:1.8rem; height:1.8rem; flex:none; border-radius:50%; background-repeat:no-repeat; }
.out .emblem { filter:saturate(.35); }
.winner-label { margin-inline-end:.6rem; }
.candidate small { font-weight:400; }
.out { color:var(--color-text-muted); }
.playback input { flex:1 1 8rem; min-block-size:44px; margin:0; padding:0; accent-color:var(--accent-color); }
.standing-move { transition:transform .45s ease; }
@media(max-width:600px) { .candidate small { display:block; } .playback input { order:1; flex-basis:100%; } }
@media(prefers-reduced-motion:reduce) { .standing-move,.bar { transition:none; } }
</style>
