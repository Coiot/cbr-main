<template>
  <div ref="anchor" class="filter-anchor">
    <button ref="trigger" class="filters-toggle" type="button" aria-haspopup="dialog"
      :aria-expanded="expanded" :aria-controls="id" @click="expanded ? close() : open()">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 6h4m4 0h10M3 18h10m4 0h4" /><circle cx="9" cy="6" r="2"/><circle cx="15" cy="18" r="2"/>
      </svg>
      Filters <span :title="scopeLabel">{{ scopeLabel }}</span>
    </button>

    <section v-show="expanded" ref="panel" :id="id" class="filter-panel" role="dialog"
      :aria-labelledby="id + '-title'">
      <PanelHeading class="plain" close-label="Close filters" @close="close()">
        <h2 :id="id + '-title'">{{ season === 'all' ? 'Spoiler limits' : unit + ' filters' }}</h2>
      </PanelHeading>
      <div v-if="season !== 'all'" class="bounds">
        <label>From
          <select :value="filters.from" @change="emit('change', {from: $event.target.value, episode: null})">
            <option value="all">Beginning</option>
            <option v-for="n in withinLimit" :key="n" :value="n">{{ unit }} {{ n }}</option>
          </select>
        </label>
        <label>Show through
          <select :value="filters.manual ?? filters.through" @change="emit('change', {through: $event.target.value})">
            <option value="all">{{ filters.limit == null ? 'Latest release' : filters.limit < 0
              ? 'No progress yet' : 'Auto, ' + unit + ' ' + filters.limit }}</option>
            <option v-for="n in ceilings" :key="n" :value="n">{{ numbers.includes(n) ? unit + ' ' + n : 'Power Rankings ' + n }}</option>
          </select>
        </label>
        <label>Single {{ unit.toLowerCase() }}
          <select :value="filters.episode" @change="emit('change', {episode: $event.target.value, from: null})">
            <option value="all">Any</option>
            <option v-for="n in withinLimit" :key="n" :value="n">{{ unit }} {{ n }}</option>
          </select>
        </label>
      </div>
      <label class="check">
        <input type="checkbox" :aria-describedby="id + '-hint'" :checked="filters.progress" :disabled="$spoilers.hidden"
          @change="emit('change', {progress: $event.target.checked ? '1' : '0'})">
        Only show scenes I’ve read
      </label>
      <p :id="id + '-hint'">{{ $spoilers.hidden ?
        'Hide spoilers is on. Change it in the account menu to see unread scenes.' :
        season === 'all' ? 'Each season also keeps its own spoiler limits.' : filters.progress ?
        'Unread scenes and later results are hidden.' : 'Spotlight may show spoilers up to your saved limit.' }}</p>
      <div class="actions">
        <button v-if="filtered" type="button" class="clear" @click="clearFilters">Clear filters</button>
        <button type="button" class="done" @click="close()">Done</button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, useId, watch } from 'vue';
import PanelHeading from '../PanelHeading.vue';
import { reactionSignInPosition } from '../albums/reactionSignInPosition.mjs';

const props = defineProps({
  filters: { type: Object, required: true },
  season: { type: String, required: true },
  numbers: { type: Array, required: true },
  ceilings: { type: Array, required: true },
  filtered: Boolean,
});
const emit = defineEmits(['change', 'reset']);
const id = 'spotlight-filters-' + useId();
const anchor = ref(null), trigger = ref(null), panel = ref(null);
const expanded = ref(false);
const unit = computed(() => props.season === 'mk2' ? 'Part' : 'Episode');
const withinLimit = computed(() => props.numbers.filter(n =>
  props.filters.through === 'all' || Number(n) <= Number(props.filters.through)));
const scopeLabel = computed(() => {
  const { through, progress, from, episode } = props.filters;
  const label = unit.value === 'Part' ? 'Part ' : 'Ep. ';
  const range = episode !== 'all' ? label + episode : from !== 'all' ?
    label + from + '–' + (through === 'all' ? props.numbers[0] : through) : through !== 'all' ? 'Through ' + label + through : '';
  if (props.filters.limit === -1) return 'No progress yet';
  if (props.filters.limit != null) return range;
  if (progress) return range ? 'My progress, ' + range : 'My progress';
  if (props.season === 'all') return 'Season limits';
  return range || (unit.value === 'Part' ? 'All parts' : 'All episodes');
});

function open() {
  // Review limits can be invoked from an empty state below the header.
  trigger.value.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  expanded.value = true;
}
defineExpose({ open });

function close(restore = true) {
  expanded.value = false;
  if (restore) trigger.value.focus({ preventScroll: true });
}
function clearFilters() {
  // The clear button disappears when the last filter is removed.
  panel.value.querySelector('.done').focus({ preventScroll: true });
  emit('reset');
}
function outside(event) {
  if (!anchor.value.contains(event.target)) close(false);
}
function escape(event) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  event.preventDefault();
  close();
}
function position() {
  const rect = trigger.value.getBoundingClientRect();
  const view = window.visualViewport;
  const screen = { left: view?.offsetLeft || 0, top: view?.offsetTop || 0,
    width: view?.width || document.documentElement.clientWidth, height: view?.height || window.innerHeight };
  if (rect.bottom < screen.top || rect.top > screen.top + screen.height) return close(false);
  const el = panel.value;
  el.style.maxWidth = Math.max(0, screen.width - 24) + 'px';
  const width = el.offsetWidth;
  const left = rect.right - width >= screen.left + 12 ? rect.right - width : rect.left;
  const pos = reactionSignInPosition({ left, top: rect.top, bottom: rect.bottom },
    { width, height: el.scrollHeight + 2 }, screen);
  Object.assign(el.style, { top: pos.top + 'px', left: pos.left + 'px', maxHeight: pos.maxHeight + 'px' });
}

watch(expanded, (shown, _, cleanup) => {
  if (!shown) return;
  position();
  panel.value.querySelector('select, input').focus({ preventScroll: true });
  const observer = new ResizeObserver(position);
  observer.observe(trigger.value);
  observer.observe(panel.value);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  document.addEventListener('pointerdown', outside, { ...options, capture: true });
  document.addEventListener('focusin', outside, options);
  document.addEventListener('keydown', escape, options);
  for (const target of [window, window.visualViewport]) {
    target?.addEventListener('resize', position, options);
    target?.addEventListener('scroll', position, options);
  }
  cleanup(() => { observer.disconnect(); listeners.abort(); });
}, { flush: 'post' });
</script>

<style scoped>
.filter-anchor {
  display: flex;
  min-width: 0;
  justify-self: start;
  color: var(--panel-text-color);
}
.filter-anchor * { box-sizing: border-box; }
button, select {
  font: inherit;
  font-size: .95rem;
  color: inherit;
  border: 1px solid var(--panel-border-color);
  border-radius: .65rem;
  background-color: var(--panel-bg-color);
  padding: .45rem .85rem;
  min-height: 44px;
  min-width: 0;
  cursor: pointer;
}
button:hover, select:hover { border-color: var(--field-label-color); }
:is(button, select, input):focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 3px; }
.filters-toggle { color: #fff7e8; background: #1e1831da; border-color: #ffd69077; font-weight: 700; display: inline-flex; align-items: center; gap: .5rem; white-space: nowrap; }
.filters-toggle svg {
  height: 1.1rem; width: 1.1rem; stroke: #ffda93; stroke-width: 2.3;
  fill: none; stroke-linecap: round; flex: none;
}
.filters-toggle span {
  font-size: .86rem; padding-left: .55rem; border-left: 1px solid #ffda9360;
  color: #ffda93; overflow: hidden; text-overflow: ellipsis;
}
.filters-toggle[aria-expanded=true] {
  border-color: #ffda93;
  background-color: #171526;
}
.filter-panel {
  position: fixed;
  z-index: 30;
  width: 26rem;
  --panel-pad: 1.05rem;
  padding: 0 var(--panel-pad) var(--panel-pad);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid #aa8a51;
  border-radius: 1rem;
  background: var(--panel-bg-color);
  box-shadow: 0 .75rem 2.5rem rgb(0 0 0 / 30%);
}
.filter-panel > header { margin-inline: calc(-1 * var(--panel-pad)); margin-bottom: 1rem; }
.filters-toggle:focus-visible { outline-color: white; }
.bounds { display: grid; grid-template-columns: 1fr 1.2fr; gap: .85rem .75rem; margin-bottom: 1.1rem; }
.bounds label { min-width: 0; font-size: .94rem; font-weight: 700; }
.bounds label:last-child { grid-column: 1 / -1; }
select { display: block; width: 100%; margin-top: .3rem; color: var(--panel-text-color); background-color: var(--panel-bg-soft-color); }
.check { display: flex; align-items: center; gap: .55rem; cursor: pointer; }
.check input { accent-color: var(--field-label-color); width: 1.1rem; height: 1.1rem; margin: 0; flex: none; }
p { margin: .2rem 0 0 1.65rem; font-size: .85rem; color: var(--panel-muted-color); }
.actions { display: flex; align-items: center; gap: .5rem; border-top: 1px solid var(--panel-border-color); margin-top: 1rem; padding-top: .9rem; }
.done { background: var(--accent-color); font-weight: 700; color: #201b13; margin-left: auto; padding-inline: 1.35rem; }
.clear { border-color: transparent; color: var(--field-label-color); }
@media (max-width: 825px) {
  .filter-anchor { justify-self: stretch; }
  .filter-anchor:last-child { grid-column: 1/-1; }
  .filters-toggle { max-width: 100%; }
  .filters-toggle span { min-width: 0; white-space: normal; line-height: 1.18; text-wrap: balance; }
}
@media (max-width: 610px) {
  .filters-toggle { padding-inline: .6rem; font-size: .91rem; gap: .35rem; }
  .filters-toggle span { padding-left: .35rem; font-size: .79rem; }
  .filter-panel { --panel-pad: .9rem; }
  .bounds { gap: .75rem .5rem; }
  select { padding-inline: .6rem; font-size: 1rem; }
}
@media (max-width: 400px) {
  .bounds { grid-template-columns: 1fr; }
  .filters-toggle svg { display: none; }
}
</style>
