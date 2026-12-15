<template>
  <div class="spotlight-statistics">
    <section aria-labelledby="community-stats">
      <div class="section-head">
        <div>
          <h2 id="community-stats">Community reactions</h2>
          <p v-if="stats.total" class="subtle" role="status">
            {{ count(stats.total, 'reaction') }} across {{ count(stats.sceneCount, 'scene') }}
          </p>
        </div>
        <div class="metrics" role="group" aria-label="Rank episodes and scenes by reaction">
          <button v-for="choice in statisticCategories" :key="choice.key" type="button"
            :aria-pressed="choice.key === category" @click="category = choice.key">
            <span v-if="choice.emoji" class="metric-emoji" aria-hidden="true">{{ choice.emoji }}</span>
            <span>{{ choice.label }}</span>
          </button>
        </div>
      </div>

      <div v-if="stats.total" class="community-grid">
        <section class="panel">
          <div class="trend-head">
            <h3>Reactions by episode</h3>
            <span>Ep. {{ selected.number }} · {{ count(selected.score, 'reaction') }}</span>
          </div>
          <div class="trend" @pointermove="inspectBar">
            <div v-for="(point,i) in stats.trend" :key="point.number" class="column" :class="{ current: i === selectedIndex }">
              <span :style="{height: point.score / stats.topEpisodes[0].score * 100 + '%'}" />
            </div>
            <input v-if="stats.trend.length > 1" type="range" min="0" :max="stats.trend.length - 1"
              v-model.number="barIndex" aria-label="Explore community reactions by episode"
              :aria-valuetext="'Episode ' + selected.number + ', ' + count(selected.score, 'reaction')" />
          </div>
          <div class="axis" aria-hidden="true">
            <span>Ep. {{ stats.trend[0].number }}</span>
            <span v-if="stats.trend.length > 1">Ep. {{ stats.trend.at(-1).number }}</span>
          </div>
          <h3>Top episodes</h3>
          <ol>
            <li v-for="(episode, index) in stats.topEpisodes" :key="episode.number">
              <a :href="$withBase(episode.best.to)" :data-scene="episode.best.to"
                @click.left.exact.prevent="$emit('open-scene', episode.best.to)">
                <span class="place">{{ index + 1 }}</span>
                <span class="entry">
                  <span class="name">Episode {{ episode.number }}</span>
                  <small>Top scene · {{ episode.best.title }}</small>
                </span>
                <span class="score">{{ count(episode.score, 'reaction') }}</span>
              </a>
            </li>
          </ol>
        </section>

        <section class="panel">
          <h3>Top scenes</h3>
          <ol>
            <li v-for="(scene, index) in stats.topScenes" :key="scene.to">
              <a :href="$withBase(scene.to)" :data-scene="scene.to"
                @click.left.exact.prevent="$emit('open-scene', scene.to)">
                <span class="place">{{ index + 1 }}</span>
                <img v-if="scene.thumbnail" :key="scene.thumbnail" alt="" loading="lazy" decoding="async"
                  :src="thumbnailUrl(scene.thumbnail)" @error="retryThumbnail($event, scene.preview)" />
                <span class="entry">
                  <span class="name">{{ scene.title }}</span>
                  <small>{{ scene.label }} · Scene&nbsp;{{ scene.position }}</small>
                </span>
                <span class="score" :title="reactionLabels[scene.topReaction] && 'Top reaction · ' + reactionLabels[scene.topReaction].label">
                  <span aria-hidden="true">{{ reactionLabels[scene.topReaction]?.emoji }}</span>
                  {{ scene.score.toLocaleString() }}<span class="visually-hidden"> {{ scene.score === 1 ? 'reaction' : 'reactions' }}</span>
                </span>
              </a>
            </li>
          </ol>
          <p class="caption">Ranked by {{ basis }}. Ties favour the newer episode.</p>
        </section>
      </div>
      <p v-else class="panel subtle" role="status">No {{ category === 'all' ? '' : 'matching ' }}reactions in the episodes shown.</p>
    </section>
    <CivilizationComparison :key="season" :season="season" :episodes="visibleEpisodes"
      :max-complete-episode="maxCompleteEpisode" :protected-mode="protectedMode || through !== 'all'"
      @open-scene="$emit('open-scene', $event)" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { normalizeReaction } from '../spotlightModel.mjs';
import { thumbnailUrl } from '../spotlightPresentation.mjs';
import { reactionStats, statisticCategories } from './statistics.mjs';
import { useStatsQuery } from './useStatsQuery.mjs';
import CivilizationComparison from './CivilizationComparison.vue';

const props = defineProps({
  episodes: { type: Array, required: true },
  rows: { type: Array, required: true },
  season: { type: String, required: true },
  through: { type: String, default: 'all' },
  maxCompleteEpisode: { type: Number, default: null },
  protectedMode: Boolean,
  reactions: { type: Array, default: () => [] },
});
defineEmits(['open-scene']);

const { route, update } = useStatsQuery();
const category = computed({
  get: () => statisticCategories.find(item => item.key === route.query.reaction)?.key || 'all',
  set: reaction => update({ reaction: reaction === 'all' ? undefined : reaction }),
});
const barIndex = ref(0);
const visibleEpisodes = computed(() => props.episodes.filter(ep => ep.season === props.season &&
  (!Number.isFinite(Number(props.through)) || ep.number <= Number(props.through))));
const stats = computed(() => reactionStats(visibleEpisodes.value.filter(ep => ep.scenes.length), props.rows, category.value));
const reactionLabels = computed(() => Object.fromEntries(props.reactions.map(meta => [normalizeReaction(meta.key), meta])));
const basis = computed(() => ({
  all: 'total reactions', funny: 'laughs', surprises: 'mind-blown reactions', heartbreak: 'tears and RIP reactions',
})[category.value]);
const selectedIndex = computed(() => Math.min(barIndex.value, stats.value.trend.length - 1));
const selected = computed(() => stats.value.trend[selectedIndex.value]);
watch(stats, value => { barIndex.value = Math.max(0, value.trend.indexOf(value.topEpisodes[0])); }, { immediate: true });

function count(value, unit) {
  return value.toLocaleString() + ' ' + unit + (value === 1 ? '' : 's');
}
function inspectBar(event) {
  if (event.pointerType !== 'mouse' || event.buttons) return;
  const { left, width } = event.currentTarget.getBoundingClientRect();
  const length = stats.value.trend.length;
  barIndex.value = Math.max(0, Math.min(length - 1, Math.floor((event.clientX - left) / width * length)));
}
function retryThumbnail(event, url) {
  const img = event.currentTarget;
  if (!url || img.getAttribute('src') === url) img.hidden = true;
  else img.src = url;
}
</script>

<style scoped>
.spotlight-statistics {
  --stat-muted: color-mix(in srgb, var(--panel-text-color) 73%, var(--panel-bg-color));
  display: grid;
  gap: 2rem;
  padding-block: .5rem;
  font-variant-numeric: tabular-nums;
  color: var(--panel-text-color);
}
.spotlight-statistics :deep(*) { box-sizing: border-box; min-width: 0; }
.spotlight-statistics :deep(:is(a,button,select):focus-visible) { outline: 2px solid var(--field-label-color); outline-offset: 3px; }
.spotlight-statistics :deep(:is(h2,h3,p,ol)) { margin: 0; }
.spotlight-statistics :deep(h2) { font-size: clamp(1.45rem, 2.4vw, 1.95rem); line-height: 1.2; letter-spacing: -.02em; }
.spotlight-statistics :deep(h3) { font-size: 1.2rem; line-height: 1.3; }
.spotlight-statistics :deep(.section-head) {
  display: flex; align-items: center; justify-content: space-between; gap: .8rem; flex-wrap: wrap; margin-bottom: 1rem;
}
.spotlight-statistics :deep(.metrics) { display: flex; align-items: center; gap: .35rem; flex-wrap: wrap; }
.metrics button { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; hyphens: none; text-wrap: balance; }
.metric-emoji { flex: none; line-height: 1; }
.spotlight-statistics :deep(.metrics button) {
  color: var(--panel-text-color);
  font: inherit;
  font-size: .9rem;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  border-radius: .65rem;
  border: 1px solid var(--panel-border-color);
  background: var(--panel-bg-color);
  min-height: 2.75rem;
  padding: .45rem .8rem;
}
.spotlight-statistics :deep(.metrics button:hover) { border-color: var(--field-label-color); }
.spotlight-statistics :deep(.metrics button[aria-pressed=true]) {
  color: var(--field-label-color);
  border-color: var(--field-label-color);
  background: color-mix(in srgb, var(--accent-color) 10%, var(--panel-bg-color));
}
.spotlight-statistics :deep(.subtle) { color: var(--stat-muted); font-size: .93rem; margin-top: .25rem; }
.spotlight-statistics :deep(.panel) {
  padding: clamp(.9rem, 2vw, 1.35rem);
  border-radius: 1rem;
  background: var(--panel-bg-color);
  border: 1px solid var(--panel-border-color);
}
.community-grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 25.5rem), 1fr)); }
.community-grid > .panel { container: reaction-stats / inline-size; }
.trend-head, .axis { display: flex; align-items: center; justify-content: space-between; gap: .3rem; flex-wrap: wrap; }
.trend-head span { color: var(--field-label-color); font-size: .88rem; font-weight: 600; }
.trend {
  display: flex; height: 7rem; position: relative;
  background: repeating-linear-gradient(to top, var(--panel-border-color) 0 1px, transparent 1px 33.33%);
  border-bottom: 1px solid var(--panel-border-color); margin-top: 1rem;
}
.column { flex: 1; display: flex; justify-content: center; align-items: end; }
.column span { width: 74%; max-width: 2.5rem; border-radius: .2rem .2rem 0 0; background: var(--field-label-color); opacity: .52; }
.current { background: color-mix(in srgb, var(--accent-color) 11%, transparent); }
.current span { opacity: 1; }
.trend input { position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; opacity: 0; cursor: crosshair; }
.trend:focus-within { outline: 2px solid var(--field-label-color); outline-offset: 4px; }
.axis { margin-block: .3rem 1.2rem; color: var(--stat-muted); font-size: .8rem; }
.spotlight-statistics ol { list-style: none; padding: 0; margin-top: .35rem; }
li + li { border-top: 1px solid var(--panel-border-color); }
li a { display: flex; gap: .8rem; align-items: center; padding: .65rem .15rem; color: inherit; text-decoration: none; }
li a:hover .name { color: var(--field-label-color); text-decoration: underline; text-underline-offset: .2rem; }
.place { flex: none; width: 1.1rem; color: var(--stat-muted); font-size: .95rem; }
li:first-child .place { color: var(--field-label-color); font-weight: 800; }
img { width: clamp(4rem, 18cqi, 5.5rem); aspect-ratio: 16/9; border-radius: .4rem; object-fit: cover; flex: none; }
.entry { flex: 1; }
.name, small { display: block; overflow-wrap: anywhere; }
.name { font-size: 1rem; font-weight: 700; }
small, .caption { color: var(--stat-muted); font-size: .87rem; }
.score { font-size: .95rem; font-weight: 700; color: var(--field-label-color); flex: none; }
.caption { padding-top: .7rem; }
.visually-hidden { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
@media (max-width: 39rem) {
  .section-head > .metrics { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); }
  .section-head > .metrics button { padding: .4rem .2rem; font-size: .83rem; }
}
@container reaction-stats (max-width: 26rem) {
  li a { gap: .55rem; }
  .score { font-size: .86rem; }
}
@container reaction-stats (max-width: 18.5rem) { img { display: none; } }
</style>
