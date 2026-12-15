<template>
  <section class="comparison" aria-labelledby="compare-title">
    <div class="section-head">
      <h2 id="compare-title">Compare civilizations</h2>
      <div v-if="options.length" class="metrics" role="group" aria-label="Comparison metric">
        <button v-for="choice in options" :key="choice.key" type="button"
          :aria-pressed="metric === choice.key" @click="chooseMetric(choice.key)">{{ choice.label }}</button>
      </div>
    </div>
    <div v-if="!canCompare" class="panel subtle">
      Complete an episode to compare civilizations without revealing later results.
    </div>
    <p v-else-if="loading" class="panel subtle" role="status">Loading civilization statistics…</p>
    <div v-else-if="failed" class="panel" role="alert">
      Civilization statistics could not load. <button type="button" @click="reload++">Try again</button>
    </div>
    <div v-else-if="!options.length || players.length < 2" class="panel subtle">
      No rankings or map records are available for these episodes.
      <router-link v-if="profiles.length" :to="directory">Civilization Histories<SpoilerBadge placement="text" /></router-link>
    </div>
    <div v-else class="panel">
      <div class="sides">
        <div v-for="(player, i) in players" :key="i" class="side" :class="{ second: i }">
          <div class="identity">
            <span v-if="player.emblem" class="crest" :style="rosterEmblem(...player.emblem)" aria-hidden="true" />
            <label>
              <span class="line-key" aria-hidden="true"></span>
              <select :value="player.slug" :aria-label="i ? 'Second civilization' : 'First civilization'"
                @change="choosePlayer(i, $event.target.value)">
                <option v-for="p in profiles" :key="p.path" :value="p.slug"
                  :disabled="p.path === players[1-i].path">{{ p.name }}</option>
              </select>
            </label>
            <span class="value">{{ formatValue(chart.series[i][index]) }}</span>
          </div>
          <div class="links">
            <router-link :to="player.path" :aria-label="player.name + ' full history'">Full history<SpoilerBadge placement="text" /></router-link>
            <a v-if="points[i].rank" :href="$withBase(points[i].rank.to)" :data-scene="points[i].rank.to"
              :aria-label="player.name + ' power ranking, Episode ' + episode + ', rank ' + points[i].rank.rank"
              @click.left.exact.prevent="$emit('open-scene', points[i].rank.to)">Rank #{{ points[i].rank.rank }}<SpoilerBadge placement="text" :to="points[i].rank.to" /></a>
            <router-link v-if="points[i].land"
              :to="episodeMapRoute(episode, player.name)"
              :aria-label="'View map at Turn ' + points[i].land.turn">
              Map · Turn {{ points[i].land.turn }}
            </router-link>
          </div>
        </div>
      </div>

      <div class="chart">
        <div class="scale" aria-hidden="true"><span>{{ chart.top }}</span><span>{{ chart.bottom }}</span></div>
        <div class="plot" @pointerdown="inspect" @pointermove="inspect"
          @pointerup="finishDrag" @pointercancel="dragEpisode = null">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0H100M0 25H100M0 50H100M0 75H100M0 100H100" fill="none" stroke="currentColor"
              opacity=".16" vector-effect="non-scaling-stroke" />
            <line :x1="chart.positions[index]" :x2="chart.positions[index]" y1="0" y2="100" stroke="currentColor"
              opacity=".65" vector-effect="non-scaling-stroke" />
            <g v-for="(lines,i) in chart.paths" :key="i" :class="{ second: i }">
              <polyline v-for="(line,j) in lines" :key="j" :points="line.join(' ')" fill="none"
                stroke="var(--series)" stroke-width="2.5" :stroke-dasharray="i ? '6 4' : null"
                stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            </g>
          </svg>
          <template v-for="(lines, i) in chart.paths" :key="i">
            <span v-for="point in lines.flat()" :key="point[0]" class="dot" aria-hidden="true"
              :class="{ second: i, current: point[0] === chart.positions[index] }"
              :style="{ left: point[0] + '%', top: point[1] + '%' }" />
          </template>
          <input v-if="numbers.length > 1" type="range" min="0" :max="numbers.length - 1" :value="index"
            aria-label="Compare by episode" :aria-valuetext="description"
            @input="selectedEpisode = numbers[Number($event.target.value)]" />
          <div class="ends" aria-hidden="true">
            <span>Ep. {{ numbers[0] }}</span><span v-if="numbers.length > 1">Ep. {{ numbers.at(-1) }}</span>
          </div>
        </div>
      </div>
      <div class="chart-controls">
        <button type="button" :disabled="!index" aria-label="Previous comparison episode"
          @click="selectedEpisode = numbers[index-1]">←</button>
        <select :value="episode" aria-label="Comparison episode" @change="selectedEpisode = Number($event.target.value)">
          <option v-for="number in numbers" :key="number" :value="number">Episode {{ number }}</option>
        </select>
        <button type="button" :disabled="index === numbers.length - 1" aria-label="Next comparison episode"
          @click="selectedEpisode = numbers[index+1]">→</button>
      </div>
      <p class="subtle hint">
        {{ metric === 'rank' ? 'First place is at the top. Gaps indicate no recorded rank.' : 'Official map counts at the end of each episode.' }}
        <span v-if="protectedMode">Full histories may reveal later events.</span>
      </p>
      <p v-if="mapError" class="subtle hint" role="status">
        {{ territoryAvailable ? 'Using the last verified map data.' : 'Map records could not load.' }}
        <button type="button" @click="reload++">Retry map data</button>
      </p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import datasets from '@temp/spotlightStats.js';
import { episodeMapRoute } from '../../../../../shared/episodeMap.mjs';
import mapConfig from '../../../../../shared/officialMapConfig.json' with { type: 'json' };
import { currentTerritory } from '../../history/currentTerritory.mjs';
import { rosterEmblem } from '../../voting/rosterEmblem.js';
import { comparisonPlayers, comparisonProfiles, comparisonSeries, defaultComparison, metricEpisodes } from './statistics.mjs';
import { useStatsQuery } from './useStatsQuery.mjs';

const props = defineProps({
  season: { type: String, required: true }, episodes: { type: Array, required: true },
  maxCompleteEpisode: { type: Number, default: null }, protectedMode: Boolean,
});
defineEmits(['open-scene']);

const source = shallowRef([]);
const loading = ref(false), failed = ref(false), mapError = ref(false);
const reload = ref(0);
const canCompare = computed(() => Number.isFinite(props.maxCompleteEpisode));
const directory = computed(() => '/civilizations/' + props.season + '/');
watch([() => props.season, canCompare, reload], async ([season, allowed], _, onCleanup) => {
  let active = true;
  onCleanup(() => { active = false; });
  source.value = [];
  loading.value = failed.value = mapError.value = false;
  if (!allowed || !datasets[season]) return;
  loading.value = true;
  try {
    const { default: profiles } = await datasets[season]();
    if (!active) return;
    source.value = profiles;
    if (season === 's5' && mapConfig.enabled) {
      loading.value = !profiles.some(p => p.ranks.length || p.territory.length);
      try {
        // One shared manifest and, if the map has changed, one worker replay
        // supply the whole roster. Keep the static series available offline.
        const newest = await Promise.all(profiles.map(p => currentTerritory(p.territoryRelease, p.owner)));
        if (active && newest.some(Boolean)) {
          source.value = profiles.map((p, i) => ({ ...p, territory: newest[i] ?? p.territory }));
        }
      } catch {
        if (active) mapError.value = true;
      }
    }
  } catch {
    if (active) failed.value = true;
  } finally {
    if (active) loading.value = false;
  }
}, { immediate: true });

const profiles = computed(() => comparisonProfiles(source.value, props.season, props.episodes, props.maxCompleteEpisode));
const ranks = computed(() => metricEpisodes(profiles.value, 'rank'));
const territory = computed(() => metricEpisodes(profiles.value, 'tiles'));
const territoryAvailable = computed(() => territory.value.length > 0);
const options = computed(() => [
  ...(ranks.value.length ? [{ key: 'rank', label: 'Power Rankings' }] : []),
  ...(territoryAvailable.value ? [{ key: 'tiles', label: 'Territory' }, { key: 'cities', label: 'Cities' }] : []),
]);
const { route, update } = useStatsQuery();
const metric = computed(() => options.value.find(item => item.key === route.query.metric)?.key || options.value[0]?.key);
const numbers = computed(() => metric.value === 'rank' ? ranks.value : territory.value);
const defaults = computed(() => defaultComparison(profiles.value));
const players = computed(() => comparisonPlayers(profiles.value, defaults.value, route.query));
function choosePlayer(index, slug) {
  const keys = players.value.map(p => p.slug);
  keys[index] = slug;
  update({
    firstCiv: keys[0] === defaults.value[0].slug ? undefined : keys[0],
    secondCiv: keys[1] === defaults.value[1].slug ? undefined : keys[1],
  });
}
function chooseMetric(key) {
  const available = key === 'rank' ? ranks.value : territory.value;
  update({
    metric: key === options.value[0].key ? undefined : key,
    at: available.includes(selectedEpisode.value) && selectedEpisode.value !== available.at(-1)
      ? String(selectedEpisode.value) : undefined,
  });
}

const dragEpisode = ref(null);
const selectedEpisode = computed({
  get: () => numbers.value.find(number => String(number) === route.query.at),
  set: number => update({ at: number === numbers.value.at(-1) ? undefined : String(number) }),
});
const index = computed(() => {
  const selected = numbers.value.indexOf(dragEpisode.value ?? selectedEpisode.value);
  return selected < 0 ? numbers.value.length - 1 : selected;
});
const episode = computed(() => numbers.value[index.value]);
const points = computed(() => players.value.map(p => ({
  rank: p.ranks.find(row => row.episode === episode.value),
  land: p.territory.find(row => row.episode === episode.value),
})));
const chart = computed(() => comparisonSeries(players.value, numbers.value, metric.value));

function formatValue(value) {
  if (!Number.isFinite(value)) return metric.value === 'rank' ? 'Unranked' : 'No data';
  if (metric.value === 'rank') return '#' + value;
  const unit = metric.value === 'cities' ? (value === 1 ? 'city' : 'cities') : (value === 1 ? 'tile' : 'tiles');
  return value.toLocaleString() + ' ' + unit;
}
const description = computed(() => 'Episode ' + episode.value + ', ' + players.value.map(
  (p, i) => p.name + ' ' + formatValue(chart.value.series[i][index.value])).join(', '));

function inspect(event) {
  if (numbers.value.length < 2 || (event.type === 'pointermove' && !event.currentTarget.hasPointerCapture(event.pointerId))) return;
  if (event.type === 'pointerdown') {
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.querySelector('input')?.focus({ preventScroll: true });
  }
  const { left, width } = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - left) / width * 100;
  const positions = chart.value.positions;
  const nearest = positions.reduce((best, point, i) => Math.abs(point - x) < Math.abs(positions[best] - x) ? i : best, 0);
  dragEpisode.value = numbers.value[nearest];
}
function finishDrag() {
  if (dragEpisode.value !== null) selectedEpisode.value = dragEpisode.value;
  dragEpisode.value = null;
}
</script>

<style scoped>
.comparison { --series: var(--field-label-color); --contrast: #62d7d0; }
html[data-theme="light"] .comparison { --contrast: #127069; }
.second { --series: var(--contrast); }
.sides { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 1rem 2.5rem; }
.identity, .identity label, .links, .chart-controls { display: flex; align-items: center; }
.identity { gap: .8rem; }
.identity label { flex: 1; gap: .7rem; flex-direction: row; }
.identity select { width: 100%; }
.identity .value { color: var(--series); font-size: clamp(1.1rem, 2vw, 1.55rem); font-weight: 800; }
.crest { flex: none; width: 2.65rem; aspect-ratio: 1; background-repeat: no-repeat; border-radius: 50%; box-shadow: 0 0 0 1px var(--panel-border-color); }
.line-key { flex: none; width: 1.4rem; border-top: 3px solid var(--series); }
.second .line-key { border-top-style: dashed; }
.links { gap: .4rem 1rem; flex-wrap: wrap; font-size: .92rem; margin-top: .7rem; }
a { color: var(--link-color); font-weight: 600; }
a:hover { text-decoration: underline; text-underline-offset: .25em; }
.chart { display: flex; gap: 1.1rem; height: clamp(9rem, 17vw, 13rem); margin: 2rem .55rem 2.8rem 0; }
.scale { display: flex; flex-direction: column; justify-content: space-between; margin-block: -.45rem; }
.scale, .ends { font-size: .85rem; color: var(--stat-muted); }
.plot { position: relative; flex: 1; cursor: crosshair; touch-action: pan-y; }
.plot:focus-within { outline: 2px solid var(--field-label-color); outline-offset: 7px; }
svg, .plot input { position: absolute; inset: 0; width: 100%; height: 100%; }
.plot input { opacity: 0; pointer-events: none; }
.dot { position: absolute; width: 5px; height: 5px; border-radius: 50%; background: var(--series); transform: translate(-50%, -50%); }
.dot.second { border-radius: 1px; }
.dot.current { width: 10px; height: 10px; box-shadow: 0 0 0 2px var(--panel-bg-color),0 0 0 4px var(--series); }
.ends { position: absolute; display: flex; justify-content: space-between; top: calc(100% + .7rem); width: 100%; }
.chart-controls { gap: .6rem; justify-content: center; }
.comparison :is(select, button) {
  color: var(--panel-text-color); background: var(--panel-bg-soft-color); border-radius: .6rem;
  border: 1px solid var(--panel-border-color); padding: .45rem .7rem; min-height: 2.75rem;
  font: inherit; cursor: pointer;
}
.comparison select { font-weight: 700; }
.comparison button:enabled:hover { border-color: var(--field-label-color); }
.chart-controls button { min-width: 2.75rem; }
.chart-controls button:disabled { opacity: .4; cursor: default; }
.hint { text-align: center; padding-top: .55rem; }
@media (max-width: 52rem) { .sides { grid-template-columns: minmax(0,1fr); } }
@media (max-width: 39rem) {
  .metrics { width: 100%; }
  .metrics button { flex: 1 0 auto; }
  .identity { gap: .55rem; }
  .identity label { gap: .45rem; }
  .identity select, .links { font-size: .9rem; }
  .links { margin-top: .35rem; gap: .4rem .7rem; }
  .line-key { width: 1rem; }
  .crest { width: 2.1rem; }
  .identity .value { font-size: 1rem; }
}
@media (max-width: 24rem) { .crest { display: none; } }
</style>
