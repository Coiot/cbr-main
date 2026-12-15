<template>
  <VotingExpand v-slot="{ expanded, toggle:expand }" :label="replay.name + ' replay'">
  <section class="reveal-player" :class="{ expanded }" tabindex="0" @keydown="shortcut" :aria-label="replay.name + ' results replay'">
    <header v-if="!embedded || expanded" class="result-header">
      <h2>{{ replay.name }}</h2>
      <span class="supporter-eyebrow">{{ replay.total }} ballots · {{ replay.seats }} {{ replay.seats === 1 ? 'seat' : 'seats' }}</span>
    </header>
    <div class="player-controls">
      <div class="playback">
        <button type="button" class="vote-icon" :disabled="!time" title="Previous round (←)" aria-keyshortcuts="ArrowLeft" aria-label="Previous round" @click="step(-1)"><ReaderIcon name="left" /></button>
        <button type="button" class="supporter-primary play" title="Play or pause (Space)" aria-keyshortcuts="Space" @click="toggle">{{ playing ? 'Pause' : finished ? 'Replay' : time ? 'Resume' : 'Play' }}</button>
        <button type="button" class="vote-icon" :disabled="finished" title="Next round (→)" aria-keyshortcuts="ArrowRight" aria-label="Next round" @click="step(1)"><ReaderIcon name="right" /></button>
        <div class="timeline">
          <div class="track">
            <input type="range" min="0" :max="replay.duration" step="1" :value="time" aria-label="Replay position"
              :aria-valuetext="clock(time) + ' of ' + clock(replay.duration)" @input="seek(Number($event.target.value))"
              @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)" @keydown.space.prevent="!$event.repeat && toggle()">
            <i v-for="stop in stops.slice(1,-1)" :key="stop" aria-hidden="true" :style="{ left:(stop / replay.duration * 100) + '%' }"></i>
          </div>
          <span>{{ clock(time) }} / {{ clock(replay.duration) }}</span>
        </div>
        <button v-if="!finished || breakdownAvailable" type="button" class="result-action"
          :aria-expanded="breakdownAvailable ? breakdownOpen : undefined"
          :aria-controls="breakdownAvailable ? breakdownId : undefined" @click="showResultOrBreakdown">
          {{ breakdownAvailable ? (breakdownOpen ? 'Hide breakdown' : 'Vote breakdown') : 'Show result' }}
        </button>
        <button type="button" class="vote-icon expand" :aria-label="expanded ? 'Exit fullscreen' : 'Fullscreen replay'" @click="expand">
          <ReaderIcon :name="expanded ? 'minimize' : 'full'" />
        </button>
      </div>
    </div>
    <p v-if="stage" class="stage" :class="{ 'decision-playing':playing }">{{ stage }} <span v-if="frame.cue && !view.eliminating && (!frame.headToHeadMs || view.duel)" class="round-cue">{{ frame.cue }}</span>
      <span v-if="showFinalists" class="decision-track" aria-hidden="true">
        <span class="decision-clock" :style="{ transform:'scaleX(' + (frame.winner ? 1 : view.duelProgress) + ')' }"></span>
      </span>
    </p>
    <VoteOutcome v-if="finished && breakdownAvailable" :count="breakdown" :region="replay" />
    <div v-if="breakdownAvailable" :id="breakdownId" :hidden="!breakdownOpen">
      <slot v-if="breakdownOpen" name="breakdown" />
    </div>
    <small v-if="replay.historical && rows.some(row => row.unreported)" class="placing-note">Placements cover candidates listed in the published rounds.</small>
    <TransitionGroup name="standing" tag="ol" class="standings"
      :class="{ final:finished, playing, duel:showFinalists, recorded:frame.phase === 'recorded', 'published-opening':frame.phase === 'published-opening', 'seat-two':frame.seat === 2 }"
      aria-label="Candidate standings">
      <li v-for="row in rows" :key="row.id" :class="{ elected:frame.elected.includes(row.id), finalist:showFinalists && row.score != null && !row.pinned, pinned:row.pinned,
        'winner-reveal':frame.winner === row.id, 'vote-arrival':arrival === row.id,
        leaving:view.eliminating && frame.eliminated.includes(row.id), 'new-leader':view.leader === row.id, out:row.score == null && !frame.elected.includes(row.id) }">
        <span v-if="!row.pinned" class="bar" aria-hidden="true" :style="{ width:(row.score || 0) / view.scale * 100 + '%' }">
          <span v-if="!view.eliminating && frame.gains?.[row.id]" class="transfer" :key="frame.at" :style="{ width:frame.gains[row.id] / row.score * 100 + '%' }"></span>
          <span v-if="arrival === row.id" class="arrival-tip" :key="frame.at"></span>
        </span>
        <span class="place">{{ row.place }}</span>
        <span class="candidate"><span v-if="emblems[row.id-1]" class="emblem" aria-hidden="true" :style="emblems[row.id-1]"></span>
          <span>{{ row.name }} <small>{{ row.leader }}</small></span></span>
        <strong v-if="row.eliminated && !finished" class="elimination-status">
          <span class="exit-score" :class="{ transferred:!view.eliminating }" :aria-hidden="row.score == null"
            :style="{ opacity:view.exitScoreOpacity }">{{ frame.eliminated?.includes(row.id) ? frame.previousCounts[row.id] : '' }}</span>
          <span>Eliminated</span>
        </strong>
        <strong v-else>
          <small v-if="view.leader === row.id" class="winner-label">New lead</small>
          <small v-if="!view.eliminating && frame.gains?.[row.id]" :key="frame.at" class="gain">+{{ frame.gains[row.id] }}</small>
          <small v-if="row.pinned">Seat 1</small>
          <template v-else>
            <small v-if="frame.elected.includes(row.id)" class="winner-label">Winner</small>
            <span v-if="!finished || !frame.elected.includes(row.id)" class="score">{{ row.score ?? standingStatus(row) }}</span>
          </template>
        </strong>
      </li>
    </TransitionGroup>
    <p v-if="finished && frame.elected.length < replay.seats" class="outcome" role="status">A slot remains undecided.</p>
  </section>
  </VotingExpand>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, ref, useId, useSlots, watch } from 'vue';
import VotingExpand from './VotingExpand.vue';
import VoteOutcome from './VoteOutcome.vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { roundStops } from './votingResults.mjs';
import { releasedVoteBreakdown, playbackReplay, finishingPlaces, rankedRoundView, revealStageLabel } from '../../../../shared/seasonVoteReveal.mjs';
import { safeSessionStorage } from '../../browserStorage.mjs';
import { regionArt } from './votingArtwork.js';
const props = defineProps({ replay:{ type:Object, required:true }, embedded:Boolean, positionKey:String });
const replay = computed(() => playbackReplay(props.replay));
const emblems = computed(() => {
  const art = regionArt(props.replay.regionId);
  return art ? props.replay.candidates.map((_, index) => art.emblem(art.number, index + 1)) : [];
});
const breakdown = computed(() => releasedVoteBreakdown(props.replay));
const stops = computed(() => roundStops(replay.value));
// Only public replays supply a position key. Restore a paused count when
// returning to the same release in this tab, never a different revision.
const savedTime = props.positionKey ? Number(safeSessionStorage.getItem(props.positionKey)) : 0;
const time = ref(savedTime > 0 && savedTime < replay.value.duration ? savedTime : 0), playing = ref(false);
function remember() {
  if (!props.positionKey) return;
  if (time.value > 0 && !finished.value) safeSessionStorage.setItem(props.positionKey, Math.floor(time.value));
  else safeSessionStorage.removeItem(props.positionKey);
}
let timer, started;
const finished = computed(() => time.value >= replay.value.duration);
const breakdownId = useId(), breakdownOpen = ref(false);
const slots = useSlots();
const breakdownAvailable = computed(() => finished.value && !!slots.breakdown);
watch(finished, done => { if (!done) breakdownOpen.value = false; });
const frame = computed(() => replay.value.frames.findLast(f => f.at <= time.value) ?? replay.value.frames[0]);
const view = computed(() => rankedRoundView(frame.value,time.value - frame.value.at));
const showFinalists = computed(() => view.value.duel || frame.value.phase === 'winner-reveal');
const arrival = computed(() => time.value - frame.value.at < 300 ? frame.value.arrival : undefined);
const stage = computed(() => {
  if (finished.value) return 'Final Standings';
  if (view.value.duel) return frame.value.seat === 2 ? 'Seat 2 · Final two' : 'Final two';
  if (frame.value.seat === 2) return frame.value.label.replace('Published second count', 'Seat 2');
  return revealStageLabel(frame.value.label);
});
const places = computed(() => finishingPlaces(replay.value));
const publishedOpening = computed(() => replay.value.frames.find(f => f.phase !== 'recorded').counts);
const rows = computed(() => {
  const { elected } = frame.value;
  const { counts, order:orderCounts } = view.value;
  const order = props.replay.candidates.map((candidate, i) => {
    const id = i+1, slot = elected.indexOf(id);
    const unreported = replay.value.historical && frame.value.phase !== 'recorded' && !(id in publishedOpening.value);
    const eliminated = replay.value.historical && !unreported && slot < 0 &&
      (frame.value.eliminated?.includes(id) || counts[id] == null);
    const pinned = !finished.value && frame.value.seat === 2 && slot === 0;
    // Keep both finalists in the same order while the winner is announced.
    const sort = slot < 0 || frame.value.winner === id ? orderCounts[id] ?? -1 : props.replay.total + props.replay.seats - slot;
    return { ...candidate, id, unreported, eliminated, score:counts[id], pinned, sort };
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
function standingStatus(row) {
  if (row.unreported) return 'Unreported';
  if (frame.value.elected.includes(row.id)) return '';
  return 'Out';
}
function clock(ms) { const s = Math.floor(ms/1000); return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0'); }
function pause() { clearInterval(timer); playing.value = false; }
function seek(value) { pause(); time.value = value; }
function step(direction) {
  const stop = direction > 0 ? stops.value.find(t => t > time.value) : stops.value.findLast(t => t < time.value);
  if (stop != null) seek(stop);
}
function shortcut(event) {
  if (event.defaultPrevented || event.repeat && event.code === 'Space' || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input,select,a,textarea')) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') step(event.key === 'ArrowLeft' ? -1 : 1);
  else if (event.code === 'Space' && !event.target.closest('button')) toggle();
  else return;
  event.preventDefault();
}
function showResultOrBreakdown() {
  if (breakdownAvailable.value) breakdownOpen.value = !breakdownOpen.value;
  else seek(replay.value.duration);
}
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
function visibility() { if (document.hidden) { pause(); remember(); } }
watch(() => props.replay, () => seek(0));
onMounted(() => document.addEventListener('visibilitychange', visibility));
onBeforeUnmount(() => { pause(); remember(); document.removeEventListener('visibilitychange', visibility); });
</script>
<style scoped>
.reveal-player { min-width:0; container:player / inline-size; }
.reveal-player.expanded { --replay-panel-padding:0px; }
.reveal-player:focus-visible { outline:2px solid var(--field-label-color); outline-offset:3px; }
.player-controls { margin-block:.7rem; }
.expanded .player-controls { position:sticky; top:0; z-index:3; }
.result-header {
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
.reveal-player .playback { display:flex; align-items:center; flex-wrap:wrap; gap:.4rem; padding:.45rem;
  background:var(--panel-bg-soft-color); border-radius:.8rem; }
.playback .play { min-width:5rem; padding-inline:.6rem; }
.result-header { border-start-start-radius:1rem; border-start-end-radius:1rem; }
.timeline { display:flex; align-items:center; gap:.7rem; flex:1 1 12rem; font-size:.9rem; white-space:nowrap; margin-inline:.3rem; }
.track { flex:1; position:relative; }
.track i { position:absolute; bottom:2px; height:5px; width:2px; background:var(--color-text-muted); pointer-events:none; }
.playback .expand { margin-left:auto; }
@container player (max-width:43rem) {
  .timeline { flex-basis:100%; order:2; }
  .playback .result-action { margin-left:auto; }
  .playback .expand { margin-left:0; }
}
@container player (max-width:24rem) {
  .playback .result-action { order:3; width:100%; }
  .playback .expand { margin-left:auto; }
  .standings li { column-gap:.3rem; padding-inline:.35rem; }
  .standings .candidate { gap:.35rem; }
  .standings .emblem { width:1.4rem; height:1.4rem; }
  .standings strong { max-width:6rem; text-align:end; }
  .standings .elimination-status { display:block; font-size:.87rem; }
  .standings .exit-score { display:block; }
}
.stage { position:relative; display:flex; flex-wrap:wrap; align-items:baseline; gap:.35rem .8rem; margin:.2rem 0; }
.result-header + .stage { margin-block-start:.65rem; }
.round-cue { color:var(--field-label-color); font-variant-numeric:tabular-nums; }
.decision-track { position:absolute; inset:auto 0 -.25rem; height:2px; border-radius:2px; overflow:hidden; background:var(--panel-border-color); }
.decision-clock { display:block; height:100%; background:var(--field-label-color); transform-origin:left; }
.stage,.outcome { font-weight:800; }
.reveal-player small { color:var(--color-text-muted); }
.placing-note { display:block; }
.standings { list-style:none; margin:.7rem 0 1rem; padding:0; display:grid; gap:.25rem; }
.standings li { position:relative; isolation:isolate; display:grid; grid-template-columns:2ch minmax(0,1fr) auto; align-items:center;
  gap:.65rem; padding:.45rem .7rem; background:var(--panel-bg-soft-color); border-radius:.3rem; overflow:hidden; }
.bar { position:absolute; inset:0 auto 0 0; z-index:-1; background:color-mix(in srgb,var(--accent-color) 18%,transparent); transition:width .45s ease; }
.arrival-tip { position:absolute; inset:0 0 0 auto; width:min(3px,100%); background:var(--field-label-color); }
.vote-arrival .score { color:var(--field-label-color); }
.transfer { position:absolute; inset:0 0 0 auto; background:color-mix(in srgb,var(--accent-color) 28%,transparent); transform-origin:left; }
.standings li.finalist { box-shadow:inset 3px 0 var(--field-label-color); }
.standings.duel .finalist { padding-block:.75rem; }
.duel .finalist strong { font-size:1.35rem; }
.duel .finalist strong small { font-size:.75rem; }
.standings.duel li.out { padding-block:.25rem; background:transparent; }
.standings.duel li.out .emblem { opacity:.55; }
.standings li.leaving { box-shadow:inset 2px 0 var(--color-text-muted); }
.elimination-status { display:grid; grid-template-columns:2ch auto; gap:.4em; align-items:baseline; text-align:right; }
.elimination-status span:last-child { color:var(--color-text-muted); font-size:.85em; font-weight:600; }
.standings li.new-leader { box-shadow:inset 3px 0 var(--accent-color); background:color-mix(in srgb,var(--accent-color) 12%,var(--panel-bg-color)); }
.standings li.pinned { position:sticky; top:var(--navbar-height,0px); z-index:1; padding-block:.2rem; margin-bottom:.25rem;
  border-bottom:1px solid var(--panel-border-color); background:var(--panel-bg-color); }
.pinned .emblem { width:1.2rem; height:1.2rem; }
.standings strong { font-variant-numeric:tabular-nums; }
.standings .gain { display:inline-block; margin-inline-end:.5rem; color:var(--field-label-color); font-weight:600; }
.standings li.winner-reveal { background:color-mix(in srgb,var(--accent-color) 20%,var(--panel-bg-color));
  box-shadow:inset 3px 0 var(--field-label-color), inset 0 0 0 1px var(--field-label-color); }
.winner-reveal .winner-label { display:inline-block; color:var(--field-label-color); font-weight:800; }
@media(prefers-reduced-motion:no-preference) {
  .recorded .bar { transition-duration:.26s; }
  .published-opening .bar { transition-duration:.75s; }
  .decision-playing .decision-clock { transition:transform .1s linear; }
  .standings.playing li { transition-property:transform, box-shadow, color, background-color; transition-duration:.45s; }
  .recorded .score { transition:color .12s ease; }
  .playing .arrival-tip { animation:arrival-in .26s ease-out both; }
  .playing .exit-score { transition:opacity .1s linear; }
  .playing .transfer { animation:transfer-in .65s ease-out both; }
  .playing .gain,.playing .winner-reveal .winner-label { animation:gain-in .45s ease-out both; }
  .playing.seat-two li:not(.pinned) .candidate { animation:gain-in .45s ease-out both; }
  @keyframes transfer-in { from { transform:scaleX(0); } to { transform:scaleX(1); } }
  @keyframes gain-in { from { opacity:0; transform:translateY(.3em); } to { opacity:1; transform:translateY(0); } }
  @keyframes arrival-in { from { opacity:0; } to { opacity:1; } }
}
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
.reveal-player .playback input { display:block; background:transparent; border:0; width:100%; cursor:pointer; min-block-size:44px; margin:0; padding:0; accent-color:var(--accent-color); }
.standing-move { transition:transform .45s ease; }
@container player (max-width:39rem) { .candidate small { display:block; } }
@media(prefers-reduced-motion:reduce) {
  .standing-move,.bar { transition:none; }
  .decision-track { display:none; }
  .exit-score { opacity:1 !important; }
  .exit-score.transferred { visibility:hidden; }
}
</style>
