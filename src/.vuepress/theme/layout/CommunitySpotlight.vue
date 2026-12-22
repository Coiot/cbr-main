<template>
  <div class="community-spotlight" ref="page">
    <header class="heading">
      <h1><span class="spark" aria-hidden="true"></span>Spotlight</h1>
      <template v-if="ready && seasons.length && (!collectionView || readingCollection)">
        <select v-if="!collectionView || seasons.length > 1" class="season" aria-label="Season"
          :value="season" @change="change({season: $event.target.value})">
          <option v-if="personal || collectionView" value="all">All seasons</option>
          <option v-for="id in seasons" :key="id" :value="id">{{ id === 'mk2' ? 'Mark 2' : 'Season ' + id.slice(1) }}</option>
        </select>
        <span v-else class="season-name">Season {{ season.slice(1) }}</span>
        <SpotlightFilters ref="filterPanel" :filters="filters" :season="season" :numbers="numbers"
          :ceilings="ceilings" :filtered="filtered" @change="change" @reset="reset" />
        <button v-if="!collectionView && !statistics && (!personal || userId)" class="surprise" @click="surprise"
          :disabled="waiting || !!error || !results.scenes.length" title="Read a random matching moment">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3-1 5-3m4-6c1-2 3-3 5-3h2m-3-3 3 3-3 3"/></svg>
          Surprise me
        </button>
      </template>
    </header>

    <template v-if="collectionView || (ready && seasons.length)">
      <div class="toolbar">
        <nav aria-label="Spotlight views">
          <button :aria-pressed="filters.tab === 'discover'" @click="change({view:'discover'})">Discover</button>
          <button :aria-pressed="personal" @click="change({view:'favourites'})">My favourites</button>
          <button :aria-pressed="collectionView" @click="change({view:'collections',id:null,edit:null})">Collections <SpoilerBadge label="Collection titles and descriptions may contain spoilers" /></button>
          <button :aria-pressed="statistics" @click="change({view:'statistics'})">Statistics</button>
        </nav>
        <div v-if="showSearch" class="find">
          <label class="search" :title="searchLabel">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
            <input type="search" v-model="draft" :aria-label="searchLabel" :maxlength="collectionView ? 80 : 180"
              :placeholder="collectionView ? 'Search collections' : 'Titles and narration'" @input="scheduleSearch" @keydown.enter="submitSearch">
          </label>
          <select v-if="!collectionView && civilizations.length" class="civilization" aria-label="Civilization" :value="filters.civ" @change="change({civ: $event.target.value})">
            <option value="">All civilizations</option>
            <option v-for="name in civilizations" :key="name">{{ name }}</option>
          </select>
        </div>
      </div>
      <div v-if="personal && userId" class="personal-hint">
        <p>Scenes you’ve starred or hearted, including Power Rankings and Mark 2.</p>
        <p v-if="!supporter && !collections?.loading"><router-link to="/support/">Supporters</router-link> can save multiple favourites to a collection.</p>
      </div>
    </template>

    <SceneCollections v-if="collectionView" :episodes="eligible" :map="collectionMap" :preview-loading="waiting" :preview-error="error"
      @collection="collection = $event" @open-account="openAccount" />
    <div v-else-if="error" class="notice" role="alert">{{ error.message }} <button @click="error.retry()">Try again</button></div>
    <section v-else-if="ready && personal && !userId" class="empty">
      <div class="favourite-emblem" aria-hidden="true"><ReaderIcon name="star" filled :size="32" /></div>
      <h2>Keep your favourite moments close</h2>
      <p>Sign in to revisit scenes you’ve starred or hearted across every season.</p>
      <button class="primary" @click="openAccount">Sign in</button>
    </section>
    <div v-else-if="waiting" role="status" aria-label="Loading Spotlight" class="loading">
      <div v-if="!personal" class="placeholder"></div>
      <div class="gallery"><div v-for="i in 4" :key="i" class="placeholder"></div></div>
    </div>
    <p v-else-if="!seasons.length">No released episodes are available yet.</p>
    <template v-else>
      <div v-if="!personal && communityFailed" class="notice" role="alert">
        {{ updatedAt ? 'We couldn’t refresh reactions. Showing saved results.' : 'Community reactions couldn’t load.' }}
        <button :disabled="refreshing" @click="refresh">Retry</button>
      </div>
      <div v-if="!personal && !statistics && account.failed.value" class="notice" role="alert">
        Your stars couldn’t load. <button @click="account.retry">Retry</button>
      </div>
      <div v-if="writeError" class="notice write" role="alert">
        Your reaction couldn’t be saved. Please try again. <button @click="writeError = false">Dismiss</button>
      </div>

      <SpotlightStatistics v-if="statistics" :season="season" :episodes="statsEpisodes" :rows="rows"
        :through="filters.through" :max-complete-episode="maxComplete" :protected-mode="protectedMode"
        :reactions="$site.themeConfig.reactions" @open-scene="openScene" />
      <template v-else>
        <SpotlightScene v-if="current" v-bind="sceneProps(current.scene)" :reactions="$site.themeConfig.reactions"
          featured :feature-label="current.label" @open-scene="openScene" @toggle-star="toggleStar">
          <template #controls v-if="results.features.length > 1">
            <div class="cycle">
              <button aria-label="Previous featured scene" @click="cycle(-1)">←</button>
              <span aria-live="polite">{{ featureIndex + 1 }} / {{ results.features.length }}</span>
              <button aria-label="Next featured scene" @click="cycle(1)">→</button>
            </div>
          </template>
        </SpotlightScene>
        <div v-if="!personal" ref="moodBar" class="moods" role="group" aria-label="Browse by community reaction">
          <button v-for="mood in PRIMARY_MOODS" :key="mood.key" :aria-pressed="filters.mood === mood.key" @click="change({mood:mood.key})">
            <span v-if="mood.emoji" aria-hidden="true">{{ mood.emoji }}</span>{{ mood.label }}
            <span class="amount">{{ results.counts[mood.key].toLocaleString() }}</span>
          </button>
          <select aria-label="More reactions" :value="extraReaction" :class="{ active: extraReaction }"
            @change="change({ mood: $event.target.value })">
            <option value="" :disabled="!extraReaction">{{ extraReaction ? 'All moments' : 'More reactions' }}</option>
            <option v-for="item in MORE_REACTIONS" :key="item.key" :value="item.key">
              {{ item.emoji }} {{ item.label }} {{ results.counts[item.key].toLocaleString() }}
            </option>
          </select>
        </div>

        <div class="gallery-head" v-if="gallery.length || personal">
          <h2>{{ personal ? 'My favourites' : 'More highlights' }} <span>{{ gallery.length.toLocaleString() }}</span></h2>
          <button v-if="supporter && eligibleSelection && !selecting" @click="selecting = true">Select scenes</button>
          <label v-if="gallery.length > pageSize || preferences.autoLoad" class="check">
            <input type="checkbox" :checked="preferences.autoLoad" @change="toggleAuto($event.target.checked)">
            Load as I scroll
          </label>
          <label v-if="gallery.length" class="sort">
            <span>Sort by</span>
            <select aria-label="Sort by" :value="filters.sort" @change="change({sort: $event.target.value})">
              <option value="newest">Newest</option>
              <option v-if="!personal" value="popular">Most reacted</option>
              <option value="oldest">Oldest</option>
              <option value="mixed">Episode mix</option>
              <option value="random">Random</option>
            </select>
          </label>
        </div>
        <div v-if="selecting" class="selection">
          <span role="status">{{ selected.length === 100 ? 'Selection limit reached' : selected.length + ' / 100 selected' }}</span>
          <CollectionButton v-if="selected.length" :scenes="selection" text="Add to collection" />
          <button v-if="selected.length" @click="selected = []">Clear</button>
          <button @click="stopSelecting">Done</button>
        </div>
        <div v-if="gallery.length" class="gallery" :aria-label="personal ? 'My favourites' : 'Community highlights'">
          <SpotlightScene v-for="scene in gallery.slice(0, count)" :key="scene.id" v-bind="sceneProps(scene)"
            :reactions="$site.themeConfig.reactions" @open-scene="openScene" @toggle-star="toggleStar" @toggle-select="toggleSelection" />
        </div>
        <section v-else-if="!current && (personal || !communityFailed || updatedAt)" class="empty">
          <h2>{{ filtered ? 'No matching moments' : personal ? 'No favourites in this selection' : 'No highlights here yet' }}</h2>
          <p v-if="!eligible.length && protectedMode">Continue reading to see more moments, or adjust your spoiler limits.</p>
          <p v-else-if="filtered">Try another search or clear your filters. Your spoiler limits will stay in place.</p>
          <p v-else>{{ personal ? 'Star or heart a scene while reading to save it here.' : 'React to scenes as you read to add highlights to Spotlight.' }}</p>
          <button v-if="filtered" @click="reset">Clear filters</button>
          <button v-else-if="protectedMode || filters.through !== 'all'" @click="filterPanel.open()">Review limits</button>
          <router-link v-else to="/albums/">Browse albums</router-link>
        </section>
        <button v-if="preferences.autoLoad && count > pageSize && gallery.length > pageSize"
          class="stop-auto" :class="{ floating: count < gallery.length }" @click="toggleAuto(false)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke-width="4" /></svg>
          Stop auto-loading
        </button>
        <div class="more" v-if="gallery.length > pageSize">
          <span role="status">{{ Math.min(count, gallery.length) }} of {{ gallery.length }} moments</span>
          <button ref="moreButton" v-if="count < gallery.length" @click="showMore">Show more moments</button>
        </div>
      </template>
      <div v-if="!personal && updatedAt" class="freshness">
        <span>Reactions updated {{ new Date(updatedAt).toLocaleTimeString([], { hour: 'numeric', minute:'2-digit' }) }}</span>
        <button class="quiet" :disabled="refreshing" @click="refresh">{{ refreshing ? 'Refreshing…' : '↻ Refresh' }}</button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import CollectionButton from '../components/collections/CollectionButton.vue';
import { getCollectionStore } from '../components/collections/collectionStore.js';
import { validCollectionPath } from '../components/collections/collectionModel.mjs';
import ReaderIcon from '../components/albums/ReaderIcon.vue';
import SpotlightFilters from '../components/spotlight/SpotlightFilters.vue';
import SpotlightScene from '../components/spotlight/SpotlightScene.vue';
import SpotlightStatistics from '../components/spotlight/statistics/SpotlightStatistics.vue';
import { PRIMARY_MOODS, MORE_REACTIONS } from '../components/spotlight/spotlightModel.mjs';
import { isFavourite } from '../components/spotlight/spotlightStars.mjs';
import { openSpotlightScene, recordViewed, setAutoLoad, spotlightVisit } from '../components/spotlight/spotlightState.mjs';
import { useSpotlight, openAccount, randomSeed } from '../components/spotlight/useSpotlight.js';

const SceneCollections = defineAsyncComponent(() => import('./SceneCollections.vue'));
const route = useRoute();
const router = useRouter();
const page = ref(null);
const seed = ref('');
const { ready, preferences, collectionView, collection, filters, season, personal, statistics, seasons, numbers, ceilings, civilizations, change,
  account, userId, myReactions, starPending, writeError, toggleStar, community, eligible, results,
  maxComplete, statsEpisodes, protectedMode, waiting, error, collectionMap } = useSpotlight(seed);
const { rows, updatedAt, loading: refreshing, failed: communityFailed, refresh } = community;

const filterPanel = ref(null);
const moodBar = ref(null);
const extraReaction = computed(() => MORE_REACTIONS.find(item => item.key === filters.value.mood)?.key || '');
// Reveal a deep-linked reaction on narrow screens without moving the page.
watch([moodBar, () => filters.value.mood], ([bar]) => {
  const active = bar?.querySelector('[aria-pressed=true], select.active');
  if (!active || bar.scrollWidth <= bar.clientWidth) return;
  const target = active.getBoundingClientRect();
  const bounds = bar.getBoundingClientRect();
  if (target.left < bounds.left || target.right > bounds.right) {
    bar.scrollLeft += target.left - bounds.left - (bounds.width - target.width) / 2;
  }
}, { flush: 'post' });
const readingCollection = computed(() => route.query.id && collection.value?.id === route.query.id && route.query.edit !== '1');
const filtered = computed(() => {
  const f = filters.value;
  return f.episode !== 'all' || f.from !== 'all' || (!statistics.value && !collectionView.value &&
    !!(f.query || f.civ || (!personal.value && f.mood !== 'all')));
});
function reset() {
  change(statistics.value || collectionView.value ? { from: null, episode: null } :
    { mood: null, q: null, civ: null, from: null, episode: null });
}
const showSearch = computed(() => collectionView.value ? !route.query.id &&
  (route.query.library !== 'mine' || userId.value) : !statistics.value && (!personal.value || userId.value));
const searchLabel = computed(() => collectionView.value ? 'Search collection titles' : 'Search scene titles and narration');
const searchValue = computed(() => collectionView.value ? String(route.query.search || '') : filters.value.query);
const draft = ref('');
let timer;
function submitSearch() {
  clearTimeout(timer);
  const value = draft.value.trim();
  if (!showSearch.value || route.path !== '/spotlight/' || value === searchValue.value) return;
  change(collectionView.value ? { search: value, offset: null } : { q: value }, true);
}
function scheduleSearch(event) {
  if (event.isComposing) return;
  clearTimeout(timer);
  timer = setTimeout(submitSearch, 240);
}
watch([searchValue, showSearch, () => filters.value.tab], ([value]) => {
  clearTimeout(timer);
  draft.value = value;
}, { immediate: true });

const pageSize = 12;
const count = ref(pageSize);
const feature = ref('');
const featureIndex = computed(() => Math.max(0, results.value.features.findIndex(item => item.key === feature.value)));
const current = computed(() => results.value.features[featureIndex.value]);
const gallery = computed(() => results.value.scenes.filter(s => s.id !== current.value?.scene.id));
function cycle(step) {
  const features = results.value.features;
  feature.value = features[(featureIndex.value + features.length + step) % features.length].key;
}
function surprise() {
  const scenes = results.value.scenes;
  if (scenes.length) openScene(scenes[Math.floor(Math.random() * scenes.length)].to, true);
}
const moreButton = ref(null);
function showMore() { count.value += pageSize; }
function toggleAuto(enabled) {
  preferences.value.autoLoad = enabled;
  setAutoLoad(userId.value, enabled);
}
watch([moreButton, () => preferences.value.autoLoad], ([button, enabled], _, cleanup) => {
  if (!enabled || !button || !window.IntersectionObserver) return;
  const observer = new IntersectionObserver(entries => {
    // A queued intersection can arrive after the reader stops or changes views.
    if (preferences.value.autoLoad && button === moreButton.value && entries.some(e => e.isIntersecting)) showMore();
  }, { rootMargin: '180px' });
  observer.observe(button);
  cleanup(() => observer.disconnect());
});

const collections = shallowRef(null);
const supporter = computed(() => personal.value && collections.value?.allowed && collections.value.user?.id === userId.value);
const eligibleSelection = computed(() => gallery.value.some(s => validCollectionPath(s.path)));
const selecting = ref(false);
const selected = shallowRef([]);
const selectedIds = computed(() => new Set(selected.value.map(scene => scene.id)));
const selection = computed(() => selected.value.map(s => ({path:s.path, number:s.sceneNumber})));
function stopSelecting() { selecting.value = false; selected.value = []; }
watch([supporter,userId], stopSelecting);
function toggleSelection(scene) {
  if (!selecting.value || !supporter.value || !validCollectionPath(scene.path)) return;
  if (selectedIds.value.has(scene.id)) selected.value = selected.value.filter(s => s.id !== scene.id);
  else if (selected.value.length < 100) selected.value = [...selected.value,scene];
}
function sceneProps(scene) {
  const myReaction = myReactions.value.get(scene.id);
  return { scene, myReaction, mood: filters.value.mood, viewed: preferences.value.viewed.has(scene.id),
    signedIn: !!userId.value, starred: isFavourite(myReaction), starPending: starPending.value,
    selecting: selecting.value && validCollectionPath(scene.path), selected: selectedIds.value.has(scene.id) };
}

let visit, release;
onMounted(() => {
  visit = spotlightVisit(route, window.history.state);
  seed.value = visit?.seed || route.query.seed || randomSeed();
  count.value = visit?.count || pageSize;
  feature.value = visit?.feature || '';
  const store = getCollectionStore();
  collections.value = store?.state;
  release = store?.retain();
});
onBeforeUnmount(() => { clearTimeout(timer); release?.(); });
watch(() => route.fullPath, () => {
  if (route.path !== '/spotlight/') clearTimeout(timer);
  if (!collectionView.value || collection.value?.id !== route.query.id) collection.value = null;
  visit = null;
  count.value = pageSize;
  seed.value = route.query.seed || seed.value;
  feature.value = '';
  stopSelecting();
});
function findScene(id) {
  return [...page.value.querySelectorAll('[data-scene]')].find(el => el.dataset.scene === id);
}
function openScene(path, random = false) {
  const target = random || statistics.value ? null : findScene(path);
  recordViewed(userId.value, preferences.value.viewed, path);
  openSpotlightScene(router, route, path, { top: window.scrollY, offset: target?.getBoundingClientRect().top,
    count: count.value, seed: seed.value, feature: feature.value });
}
watch(waiting, async busy => {
  if (busy || !visit || error.value) return;
  await nextTick();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!page.value || !visit || waiting.value) return;
    const card = visit.offset == null ? null : findScene(visit.scene);
    const top = card ? window.scrollY + card.getBoundingClientRect().top - visit.offset : visit.top;
    window.scrollTo({ top, behavior: 'instant' });
    card?.querySelector('.spotlight-scene-link')?.focus({ preventScroll:true });
    visit = null;
  }));
}, {flush:'post'});
</script>

<style scoped>
.community-spotlight {
  --edge: color-mix(in srgb, var(--field-label-color) 28%, var(--panel-border-color));
  --line: 1px solid var(--edge);
  --soft: color-mix(in srgb, var(--panel-text-color) 77%, var(--panel-bg-color));
  hyphens: none;
  --gold: var(--field-label-color);
  color: var(--panel-text-color);
  max-width: 1288px;
  margin: 0 auto;
  padding: 1.5rem 1.5rem 4rem;
  line-height: 1.45;
}
.community-spotlight, .community-spotlight * { box-sizing: border-box; }
h1, h2, p { margin: 0; padding: 0; }
h1 { display: flex; align-items: center; gap: .7rem; color: #fff5e6; margin-right: auto; font-size: clamp(2rem, 3.3vw, 2.65rem); letter-spacing: -.035em; line-height: 1.15; }
h2 { font-size: 1.5rem; line-height: 1.25; }
svg { height: 1.1rem; width: 1.1rem; stroke: currentColor; stroke-width: 1.9; fill: none; stroke-linecap: round; stroke-linejoin: round; }
button, select, .search {
  background: var(--panel-bg-color);
  color: inherit;
  border: var(--line);
  font: inherit;
  font-size: .95rem;
  border-radius: .65rem;
  min-height: 44px;
  padding: .45rem .85rem;
  cursor: pointer;
}
select { min-width: 0; }
button, .search, .check, .sort { display: inline-flex; justify-content: center; align-items: center; gap: .5rem; }
button:hover:not(:disabled), select:hover, .search:focus-within { border-color: var(--gold); }
button:disabled { opacity: .55; cursor: default; }
:is(button, a, select, input[type=checkbox]):focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
.heading, .toolbar, .find, nav, .moods, .cycle, .gallery-head, .more, .selection, .freshness, .personal-hint {
  display: flex; align-items: center; flex-wrap: wrap; gap: .75rem;
}
.heading {
  gap: .6rem;
  padding: 1.25rem 1.35rem;
  border: 1px solid #a58857;
  border-radius: 1rem;
  background:
    linear-gradient(116deg, #291e3a 0%, #49304de6 36%, #6f3f5711 90%),
    repeating-linear-gradient(115deg, #f4b58516 0 14px, transparent 14px 43px),
    linear-gradient(126deg, #503854, #9a535f);
}
.spark {
  width: 1.02em;
  height: 1.02em;
  flex: none;
  background: linear-gradient(130deg, #ffebb0 10%, #e9a84c);
  clip-path: polygon(50% 0,60% 30%,85% 15%,70% 40%,100% 50%,70% 60%,85% 85%,60% 70%,50% 100%,40% 70%,15% 85%,30% 60%,0 50%,30% 40%,15% 15%,40% 30%);
}
.season { font-weight: 700; color: #fff8e9; background: #1e1831dc; border-color: #ffd69077; }
.season option { color: var(--panel-text-color); background: var(--panel-bg-color); }
.season-name { font-size: .95rem; color: #ffdc97; }
.heading :is(.season,.surprise):focus-visible { outline-color: white; }
.primary, .surprise { font-weight: 700; color: #201b13; background: var(--accent-color); border-color: transparent; }
.primary:hover, .surprise:hover:not(:disabled) { filter: brightness(1.08); }
.surprise svg { stroke-width: 2.3; }
.toolbar { justify-content: space-between; margin: .95rem 0 1.15rem; }
nav {
  align-self: stretch;
  gap: 3px;
  padding: 4px;
  border: var(--line);
  background: var(--panel-bg-soft-color);
  border-radius: .82rem;
}
nav button {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: .6rem .95rem;
  font-size: .94rem;
  font-weight: 700;
  border-radius: .55rem;
  background: transparent;
  border: none;
}
nav .spoiler-badge { --spoiler-size: 18px; right: -6px; top: -5px; }
nav button:hover { color: var(--gold); background: var(--panel-bg-color); }
nav button[aria-pressed=true] { color: #1b1915; background: var(--accent-color); }
nav button:focus-visible { outline-offset: 1px; }
.find { flex-wrap: nowrap; gap: .55rem; }
.search svg { stroke-width: 2.45; color: var(--gold); flex: none; }
.search { cursor: text; min-width: 0; color: var(--soft); justify-content: flex-start; }
.search svg { flex-shrink: 0; }
.search input { background: none; font: inherit; outline: none; border: 0; padding: 0; color: var(--panel-text-color); min-width: 0; width: 13.4rem; }
.search input::placeholder { color: var(--soft); opacity: 1; }
.civilization { max-width: 12rem; }
.notice, .selection, .empty { border: var(--line); border-radius: .9rem; padding: 1rem 1.15rem; background: var(--panel-bg-color); margin-bottom: 1.25rem; }
.check { cursor: pointer; min-height: 2.35rem; font-size: .9rem; white-space: nowrap; }
.stop-auto {
  display: flex;
  margin: 1rem auto 0;
  border-color: var(--gold);
  border-radius: 2rem;
  font-size: .9rem;
  font-weight: 700;
  box-shadow: 0 .2rem .85rem #0004;
}
.stop-auto svg { color: var(--gold); }
.stop-auto:hover { background: var(--panel-bg-soft-color); }
.stop-auto.floating { position: sticky; bottom: calc(1rem + env(safe-area-inset-bottom)); z-index: 5; }
.check input { height: 1.05rem; width: 1.05rem; margin: 0; accent-color: var(--gold); }
.personal-hint, .freshness, .sort, .more { font-size: .88rem; color: var(--soft); }
.personal-hint { margin-bottom: 1rem; justify-content: space-between; }
.quiet { color: var(--gold); border-color: transparent; background: transparent; padding-inline: .5rem; }
.cycle { gap: .5rem; flex-wrap: nowrap; font-size: .88rem; font-weight: 400; color: var(--soft); }
.cycle button { border-radius: 50%; width: 2.25rem; min-height: 2.25rem; padding: 0; font-size: 1.2rem; }
.cycle button:hover { color: var(--gold); }
.moods { margin: 1.5rem 0; gap: .5rem; }
.moods :is(button, select) { flex: none; border-radius: .6rem; font-size: .91rem; gap: .4rem; padding-inline: .73rem; min-height: 2.35rem; }
.moods select { text-align: center; }
.moods [aria-pressed=true], .moods select.active {
  color: var(--gold); border-color: var(--gold); background: color-mix(in srgb, var(--gold) 9%, var(--panel-bg-color));
}
.amount { font-size: .82rem; opacity: .8; font-variant-numeric: tabular-nums; }
.gallery-head { margin: 1.25rem 0 .9rem; }
.gallery-head h2 { margin-right: auto; }
.gallery-head h2 span { font-size: .92rem; color: var(--soft); font-weight: 400; margin-left: .3rem; }
.sort select { color: var(--panel-text-color); min-height: 2.35rem; }
.gallery { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 1rem; }
.selection, .write { position: sticky; top: calc(var(--navbar-height) + .65rem); z-index: 10; box-shadow: 0 .5rem 1rem #0002; border-color: var(--gold); }
.selection > span:first-child { margin-right: auto; }
.selection { padding-block: .55rem; gap: .5rem; }
.more, .freshness { justify-content: center; margin-top: 1.6rem; }
.more button { border-color: var(--gold); color: var(--panel-text-color); font-weight: 700; }
.freshness { font-size: .8rem; gap: .2rem; }
.freshness button { font-size: inherit; color: inherit; }
.notice { border-color: var(--gold); }
.notice button { margin-left: .5rem; }
.empty { text-align: center; padding: 3rem 1rem; }
.empty p { color: var(--soft); margin: .75rem auto 1.25rem; max-width: 44ch; text-wrap: pretty; }
.favourite-emblem { display: inline-grid; place-items: center; color: var(--gold); margin-bottom: .7rem; }
.favourite-emblem svg { width: 2rem; height: 2rem; fill: currentColor; stroke-width: 1.6; }
.empty a, .personal-hint a { color: var(--gold); }
.placeholder { border: var(--line); border-radius: 1rem; height: clamp(13rem,25vw,23rem); background: var(--panel-bg-color); animation: pulse 1.3s ease-in-out alternate infinite; }
.loading > .placeholder { margin: 1.25rem 0; }
@keyframes pulse { to { opacity: .5; } }
@media (prefers-reduced-motion: reduce) { .placeholder { animation: none; } }
@media (max-width: 1110px) { .gallery { grid-template-columns: repeat(3,minmax(0,1fr)); } }
@media (max-width: 1110px) {
  .toolbar { gap: .7rem; }
  nav { width: 100%; flex-wrap: nowrap; }
  nav button { flex: 1 1 auto; }
  .find { width: 100%; margin: 0; }
  .search, .search input { flex: 1; }
}
@media (max-width: 825px) {
  .gallery { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .community-spotlight { padding: 1rem 1rem 3rem; }
  .heading { display: grid; grid-template-columns: minmax(0,1fr) auto; padding: 1rem; }
  .season { justify-self: end; }
  .surprise { justify-self: end; }
  .moods { flex-wrap: nowrap; overflow-x: auto; padding: .35rem 1rem; margin: .9rem -1rem; scrollbar-width: thin; }
}
@media (max-width: 610px) {
  .heading { gap: .6rem .35rem; padding: .75rem; }
  .heading h1 { font-size: clamp(1.5rem,7.9vw,2rem); gap: .4rem; }
  .heading .season { min-height: 40px; }
  .heading .surprise { font-size: .88rem; padding-inline: .66rem; }
  .heading button, select, .search { padding-inline: .6rem; font-size: .91rem; gap: .35rem; }
  .toolbar { margin: .65rem 0 .8rem; gap: .65rem; }
  nav { gap: 2px; padding: 3px; }
  nav button { font-size: clamp(.78rem, 3.35vw, .94rem); padding: .45rem .15rem; }
  .civilization { max-width: 46%; }
  .search input { font-size: 1rem; }
  .search input::placeholder { font-size: clamp(.77rem, 3.4vw, .9rem); }
  .gallery-head { gap: .45rem; margin: .9rem 0 .7rem; }
  .gallery-head h2 { font-size: 1.23rem; }
  .gallery-head:has(.check) h2 { flex-basis: 100%; }
  .sort { margin-left: auto; }
  .sort span { display: none; }
  .selection { padding: .6rem; font-size: .85rem; }
  .more { flex-direction: column; }
}
@media (max-width: 550px) { .gallery { grid-template-columns: minmax(0,1fr); } }
@media (max-width: 369px) {
  .cycle { font-size: .79rem; gap: .35rem; }
  .heading .surprise { padding-inline: .43rem; }
  nav { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
  nav button { font-size: .88rem; }
  .search svg { display: none; }
  .civilization { max-width: 48%; }
  .heading button > svg { display: none; }
}
</style>
