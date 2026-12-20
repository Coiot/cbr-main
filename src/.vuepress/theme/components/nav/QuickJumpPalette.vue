<template>
  <div class="quick-jump">
    <button
      type="button"
      class="quick-jump-trigger"
      ref="trigger"
      aria-label="Open search"
      aria-keyshortcuts="Meta+K Control+K"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      @click="openPalette"
    >
      <svg
        class="quick-jump-trigger-icon"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        aria-hidden="true"
      >
        <path
          d="M208 80C137.3 80 80 137.3 80 208s57.3 128 128 128s128-57.3 128-128S278.7 80 208 80zM0 208C0 93.1 93.1 0 208 0s208 93.1 208 208c0 45.1-14.3 86.8-38.6 120.9l124.9 124.9c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L332.1 374.2C298.8 398.7 255.8 416 208 416C93.1 416 0 322.9 0 208z"
        />
      </svg>
      <span class="quick-jump-trigger-label">Search</span>
      <kbd class="quick-jump-trigger-shortcut">{{ shortcutLabel }}</kbd>
    </button>

    <!-- VuePress renders no teleport target in the static body. Hydrating it
         there would treat the application root as the closed overlay. -->
    <Teleport v-if="paletteReady" to="body">
      <transition name="quick-jump-fade">
        <div v-if="isOpen" class="quick-jump-overlay" @click.self="closePalette()">
          <div ref="dialog" role="dialog" aria-modal="true" aria-label="Search"
            class="quick-jump-dialog" :class="{ 'history-mode': historyMode }">
            <div class="search-line">
              <svg v-if="historyMode" class="search-seal" viewBox="0 0 44 44" aria-hidden="true">
                <path fill="currentColor" stroke="none" d="M12 2h20v4h6v6h4v20h-4v6h-6v4H12v-4H6v-6H2V12h4V6h6Z" />
                <g stroke="#162338" stroke-width="3.5" stroke-linecap="square">
                  <circle cx="19.5" cy="19.5" r="7.6" />
                  <path d="m25 25 6.4 6.4" />
                </g>
              </svg>
              <svg v-else viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
              </svg>
              <span v-if="historyMode" class="search-label">Season 5 history</span>
              <input ref="searchInput" class="quick-jump-input" type="search" v-model="query"
                aria-label="Search the archive" :placeholder="searchPlaceholder" autocomplete="off"
                role="combobox" aria-autocomplete="list" aria-controls="quick-jump-options" aria-expanded="true"
                :aria-activedescendant="results[activeIndex] ? optionId(activeIndex) : undefined" />
              <button type="button" class="close" aria-label="Close search" @click="closePalette()">
                Close
              </button>
            </div>

            <div class="filters" role="group" aria-label="Search category">
              <button v-for="category in searchCategories" :key="category.id" type="button"
                :aria-pressed="activeCategory === category.id" aria-controls="quick-jump-results"
                @click="setSearchCategory(category.id)" :aria-label="category.label">
                <template v-if="category.id === 'rankings'"><span class="wide">Power </span>Rankings</template>
                <template v-else>{{ category.label }}</template>
              </button>
            </div>
            <div class="tools">
              <label v-if="historyMode" class="through">
                Read through
                <span class="cutoff-select">
                  <select v-model.number="historyThrough" aria-label="Read through episode">
                    <option v-for="episode in historyOptions" :key="episode" :value="episode">Episode {{ episode }}</option>
                  </select>
                </span>
              </label>
              <select v-else v-model="scope" aria-label="Search scope" @change="changeScope">
                <option value="">All seasons</option>
                <option v-if="currentAlbum" value="current">{{ currentAlbum.isRanking ? 'This ranking' : 'This episode' }}</option>
                <option v-if="canSearchScenes" value="pr">Rankings only</option>
                <option v-for="edition in editions" :key="edition.id" :value="edition.id">{{ seasonLabel(edition.id) }}</option>
              </select>
              <label v-if="canSearchScenes && !historyMode">
                <input type="checkbox" :checked="includeNarration" @change="setNarration($event.target.checked)" />
                Narration
              </label>
              <label title="Hide spoilers across CBR">
                <input type="checkbox" v-model="hideSpoilers" style="accent-color: var(--control-magenta)" />
                Hide spoilers
              </label>
            </div>
            <div v-if="canClearSnapshotScope && mapAvailable" class="note">
              {{ snapshotScope.label || 'Map snapshot' }}
              <button type="button" @click="clearSnapshotScope">Use live map</button>
            </div>
            <div v-if="hideSpoilers" class="note">
              <template v-if="historyMode">History also stops at your saved reading progress.</template>
              <template v-else-if="activeCategory==='map' && protectedMarker">Maps through Episode {{protectedMarker.episode}}. Open the map to search its cities.</template>
              <template v-else>You can find the next episode. Scene results stop at your reading progress.</template>
            </div>

            <div id="quick-jump-results" ref="resultsPanel" :aria-busy="searchPending">
              <ul id="quick-jump-options" role="listbox" aria-label="Search results">
                <template v-for="{ item, heading, index, action } in resultRows.rows" :key="item.id">
                  <li v-if="heading" class="group-title" role="presentation">{{ heading }}</li>
                  <li class="row" role="presentation">
                    <button type="button" role="option" tabindex="-1" :id="optionId(index)"
                      :aria-selected="index === activeIndex" class="result"
                      @mousedown.prevent @pointermove="pointTo(index, $event)" @click="activateItem(item, $event)">
                      <span v-if="item.type === 'competitor'" class="spoiler-icon">
                        <span class="crest" aria-hidden="true"
                          :style="item.emblem ? rosterEmblem(...item.emblem) : null">{{ item.emblem ? '' : item.initials }}</span>
                        <SpoilerBadge />
                      </span>
                      <span class="text">
                        <strong><Highlight :value="item.title" :query="query" /></strong>
                        <span class="subtitle" v-if="item.subtitle"><Highlight :value="item.subtitle" :query="query" /></span>
                        <span class="snippet" v-if="item.snippet"><Highlight :value="item.snippet" :query="query" /></span>
                      </span>
                      <span v-if="item.type === 'competitor'" class="history">History</span>
                      <svg v-if="historyMode" class="scene-link" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 12h17m-7-7 7 7-7 7" />
                      </svg>
                    </button>
                    <button v-if="action" type="button" role="option" tabindex="-1" class="map-link"
                      :id="optionId(index + 1)" :aria-selected="index + 1 === activeIndex"
                      :aria-label="'View ' + item.title + ' on map'"
                      @mousedown.prevent @pointermove="pointTo(index + 1, $event)" @click="activateItem(action, $event)">
                      View on Map
                    </button>
                  </li>
                </template>
              </ul>

              <p v-if="sceneSearchError" class="message" role="status">
                {{ historyMode ? 'History' : 'Scene' }} search is temporarily unavailable. <button type="button" @click="searchScenes(true)">Retry</button>
              </p>
              <p v-if="sceneSearchLoading" class="message" role="status">Searching scenes…</p>
              <p v-else-if="searchPending" class="message" role="status">Searching map…</p>
              <button v-if="page.hasMore && !sceneSearchLoading" type="button" class="more" @click="showMore">
                Show more results
              </button>
              <div v-if="!results.length && !searchPending && !showExamples" class="empty">
                <strong role="status">{{ emptySearchState.title }}</strong>
                <p>{{ emptySearchState.hint }}</p>
                <button v-if="scope && !historyMode" type="button" @click="clearScope">All seasons</button>
                <button v-if="emptySearchState.showAll" type="button" @click="setSearchCategory('all')">Search all categories</button>
                <button v-if="emptySearchState.clearScope" type="button" @click="clearSnapshotScope">Use live map</button>
                <button v-if="emptySearchState.clearQuery" type="button" @click="clearSearchQuery">Clear search</button>
              </div>
              <div v-if="showExamples" class="examples">
                <span>Try</span>
                <button type="button" v-for="example in examples" :key="example" @click="tryExample(example)">{{ example }}</button>
              </div>
            </div>
            <footer>
              <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
              <span><kbd>Enter</kbd> Open</span>
              <span><kbd>{{ commandKey }} Enter</kbd> New tab</span>
              <span><kbd>Esc</kbd> Close</span>
            </footer>
          </div>
        </div>
      </transition>
    </Teleport>
  </div>
</template>


<script>
import { h, markRaw } from 'vue';
import emblems from '@temp/quickJumpEmblems.js';
import { editionNavItems } from '../../../data/editions.js';
import { activeEditionId } from '../../../../shared/seasons.mjs';
import { readingLibrary } from '../albums/library/readingLibrary.js';
import { rosterEmblem } from '../voting/rosterEmblem.js';
import { normalizeText, searchHighlights, SCENE_RESULT_LIMIT } from './search/sceneSearch.mjs';
import { defaultHistoryThrough, historyAllows, historyEpisodes } from './search/historySearch.mjs';
import { SEARCH_CATEGORIES, usesMapSearch, usesSceneSearch, matchesSearchCategory, paletteFilterComputed, paletteFilterMethods } from './search/paletteFilters.mjs';
import { paletteMapComputed, paletteMapMethods, mapItems } from './search/paletteMap.mjs';
import { latestMapItem, profileFromMap, refreshMapCommand } from './search/mapSearch.mjs';
import { readingSearch, rememberSearchVisit } from './search/readingSearch.mjs';
import { buildArchiveItems, groupedResults, matchesSeason, rankItems, sceneDisplay, seasonLabel, startSections } from './search/paletteResults.mjs';

const Highlight = ({ value, query }) => searchHighlights(value, query)
  .map(chunk => chunk.match ? h('mark', chunk.text) : chunk.text);

export default {
  name: 'QuickJumpPalette',
  components: { Highlight },

  data() {
    return {
      paletteReady: false,
      isOpen: false,
      query: '',
      activeCategory: 'all',
      searchCategories: SEARCH_CATEGORIES,
      scope: '',
      includeNarration: false,
      historyCutoff: null,
      editions: editionNavItems.filter(item => item.id !== 'pr'),
      library: readingLibrary.state,
      activeIndex: 0,
      limit: SCENE_RESULT_LIMIT,
      archiveItems: [],
      allItems: [],
      sceneResults: [],
      moreScenes: false,
      sceneResultsQuery: '',
      sceneResultsThrough: null,
      sceneSearchLoading: false,
      sceneSearchError: false,
      mapLoading: false,
      mapCitiesLoaded: false,
      selectedScope: null,
      snapshotListLoaded: false,
      snapshotListLoading: false,
      snapshotList: [],
      snapshotSearchItems: [],
      snapshotIndexesById: {},
      snapshotIndexLoading: false,
    };
  },

  computed: {
    hideSpoilers: {
      get() { return this.$spoilers.hidden; },
      set(hidden) { this.$spoilers.setHidden(hidden); },
    },
    ...paletteFilterComputed,
    ...paletteMapComputed,
    visit() {
      return this.library.authReady ? [this.$route.fullPath, this.library.userId] : null;
    },
    reading() {
      if (this.isOpen) return readingSearch(this.$site.pages, this.archiveItems, this.library,
        undefined, this.historyMode ? this.$spoilers.records : undefined);
      return null;
    },
    historyMode() { return this.activeCategory === 'history'; },
    historyAlbums() { return historyEpisodes(this.$site.pages); },
    historyOptions() { return [...new Set(this.historyAlbums.map(({ episode }) => episode))]; },
    historyThrough: {
      get() {
        return this.historyOptions.includes(this.historyCutoff) ? this.historyCutoff
          : defaultHistoryThrough(this.historyAlbums, this.reading?.sceneLimits);
      },
      set(episode) { this.historyCutoff = episode; },
    },
    currentAlbum() {
      return this.archiveItems.find(item => item.type === 'episode' && item.path === this.$route.path);
    },
    season() {
      return this.historyMode ? 's5' : this.scope === 'current' ? this.currentAlbum?.season : this.scope;
    },
    episodePath() {
      return !this.historyMode && this.scope === 'current' ? this.currentAlbum?.path : '';
    },
    canSearchScenes() {
      return usesSceneSearch(this.activeCategory);
    },
    narrationEdition() {
      return this.historyMode || (this.canSearchScenes && this.includeNarration) ? this.season : '';
    },
    searchState() {
      return [this.isOpen, this.query, this.activeCategory, this.scope, this.narrationEdition,
        this.hideSpoilers, this.hideSpoilers && this.reading?.sceneLimits, this.historyMode && this.historyThrough];
    },
    page() {
      if (!this.isOpen) return { sections: [] };
      const query = normalizeText(this.query);
      const category = this.activeCategory;
      if (this.historyMode) {
        if (!query || this.sceneResultsQuery !== query || this.sceneResultsThrough !== this.historyThrough) {
          return { sections: [] };
        }
        return groupedResults(this.sceneResults.filter(this.allowsHistoryItem).map(sceneDisplay), this.limit, this.moreScenes);
      }
      const allow = item => matchesSeason(item, this.season) && (!this.hideSpoilers ||
        ['map','mapOwner','mapCity'].includes(item.type) ||
        (item.type === 'episode' ? !this.$spoilers.warns(item.path) : this.reading.allows(item)));
      if (!query && category === 'all') {
        return { sections: startSections(this.archiveItems, this.reading, latestMapItem(), allow, this.hideSpoilers) };
      }
      if (this.mapIntent) {
        const result = this.mapAvailable && usesMapSearch(category) && this.mapShortcut;
        return { sections: result ? [{ label: 'Map', items: [result] }] : [] };
      }
      const source = usesMapSearch(category) && this.mapAvailable
        ? [...this.activeSearchItems(), ...(this.hideSpoilers?[]:this.snapshotSearchItems)] : this.archiveItems;
      const items = source.filter(allow);
      if (!query) {
        return groupedResults(items.filter(item => matchesSearchCategory(item, category)), this.limit, false);
      }
      const matches = this.episodePath ? [] : rankItems(items, query, category, this.snapshotScope.id);
      if (this.canSearchScenes && this.sceneResultsQuery === query) {
        matches.push(...this.sceneResults.filter(allow).map(sceneDisplay));
      }
      return groupedResults(matches, this.limit, this.moreScenes);
    },
    // Each map action is independently reachable with the arrow keys, even
    // though it sits on the same visual row as its civilization history.
    resultRows() {
      const rows = [], options = [];
      for (const { label, items } of this.page.sections) {
        for (const [i, item] of items.entries()) {
          const action = this.mapAction(item);
          rows.push({ heading: i === 0 ? label : '', index: options.length, item, action });
          options.push(item);
          if (action) options.push(action);
        }
      }
      return { rows, options };
    },
    results() { return this.resultRows.options; },
    showExamples() {
      return !this.query.trim() && this.activeCategory === 'all' && !this.scope && !this.hideSpoilers;
    },
    examples() {
      const season = activeEditionId.toUpperCase();
      return [season + 'E15', season + 'E15 #6', season + 'PR15', 'Tang', 'tile 72,32'];
    },
    commandKey() {
      return typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? 'Cmd' : 'Ctrl';
    },
    shortcutLabel() { return this.commandKey + '+K'; },
  },

  watch: {
    visit: {
      immediate: true,
      handler(value) { if (value) rememberSearchVisit(this.$route, this.library.userId); },
    },
    wantsMap(needed) {
      clearTimeout(this._mapTimer);
      if (!needed) return;
      this._mapTimer = setTimeout(() => {
        if (this.snapshotScope.mode === 'live') this.loadMapCities();
        this.loadSnapshotList();
        if (!this.displayedSnapshot && this.snapshotScope.id) this.ensureSnapshotScope(this.snapshotScope.id);
      }, this.activeCategory === 'map' ? 0 : 200);
    },
    searchState() {
      this.limit = SCENE_RESULT_LIMIT;
      this._selectedId = null;
      this.activeIndex = 0;
      if (this.$refs.resultsPanel) this.$refs.resultsPanel.scrollTop = 0;
      this.searchScenes(true);
    },
    results(items) {
      const selected = this._selectedId ? items.findIndex(item => item.id === this._selectedId) : -1;
      this.activeIndex = items.length ? Math.max(selected, 0) : -1;
      if (selected >= 0 && this._byKeyboard) this.scrollToResult();
    },
    $route() {
      this.closePalette(false);
      this.syncScopeFromRoute();
    },
  },

  mounted() {
    this.paletteReady = true;
    this.archiveItems = markRaw(buildArchiveItems(this.$site.pages, editionNavItems, emblems));
    this.allItems = [...this.archiveItems, ...mapItems()];
    this.loadMapPins();
    readingLibrary.initialize();
    window.addEventListener('keydown', this.handleWindowKeydown, true);
    window.addEventListener('open-site-search', this.openRequestedSearch);
    window.addEventListener('community-map-pins-updated', this.loadMapPins);
  },

  beforeUnmount() {
    clearTimeout(this._mapTimer);
    this._sceneSearchClient?.dispose();
    window.removeEventListener('keydown', this.handleWindowKeydown, true);
    window.removeEventListener('open-site-search', this.openRequestedSearch);
    window.removeEventListener('community-map-pins-updated', this.loadMapPins);
  },

  methods: {
    ...paletteFilterMethods,
    ...paletteMapMethods,
    seasonLabel,
    rosterEmblem,
    optionId(index) { return 'quick-jump-option-' + index; },
    allowsHistoryItem(item) {
      return historyAllows(item, this.historyThrough, this.hideSpoilers ? this.reading?.sceneLimits || {} : null);
    },

    changeScope() {
      if (this.scope === 'current' || this.scope === 'pr') this.activeCategory = 'scenes';
      if (!this.scope) this.includeNarration = false;
      this.$refs.searchInput.focus();
    },
    clearScope() {
      this.scope = '';
      this.changeScope();
    },
    setNarration(on) {
      if (on && !this.scope) {
        const context = this.currentAlbum?.season || this.$page.frontmatter?.seasonId || this.$route.query.edition;
        this.scope = this.editions.some(item => item.id === context) ? context : activeEditionId;
      }
      this.includeNarration = on;
      this.$refs.searchInput.focus();
    },
    tryExample(example) {
      this.query = example;
      this.$refs.searchInput.focus();
    },
    showMore() {
      this.limit += SCENE_RESULT_LIMIT;
      if (this.moreScenes) this.searchScenes(true, true);
      this.$refs.searchInput.focus({ preventScroll: true });
    },
    openRequestedSearch(event) {
      this.activeCategory = 'all';
      this.query = typeof event.detail?.query === 'string' ? event.detail.query : '';
      this.openPalette();
    },
    openPalette() {
      if (!this.isOpen) {
        this.syncScopeFromRoute();
        this._opener = document.activeElement;
      }
      this.isOpen = true;
      this.$nextTick(() => {
        this.$refs.searchInput?.focus({ preventScroll: true });
        this.$refs.searchInput?.select();
      });
    },
    closePalette(restoreFocus = true) {
      if (!this.isOpen) return;
      const opener = this._opener;
      if (restoreFocus) this.$nextTick(() => {
        const target = opener?.isConnected && opener !== document.body ? opener : this.$refs.trigger;
        target?.focus({ preventScroll: true });
      });
      this._sceneSearchClient?.cancel();
      this.isOpen = false;
      this.includeNarration = false;
      this.query = this.scope = '';
      this.activeCategory = 'all';
    },

    handleWindowKeydown(event) {
      if (event.isComposing) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.isOpen ? this.closePalette() : this.openPalette();
        return;
      }
      if (!this.isOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closePalette();
        return;
      }
      if (event.key === 'Tab') {
        const controls = [...this.$refs.dialog.querySelectorAll('button:not([tabindex="-1"]), input, select')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && event.target === first || !event.shiftKey && event.target === last) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
      this.handleSearchKey(event);
      // Keep archive and map shortcuts from reacting to text typed in search.
      if (event.target === this.$refs.searchInput) event.stopPropagation();
    },
    scrollToResult() {
      this.$nextTick(() => document.getElementById(this.optionId(this.activeIndex))?.scrollIntoView({ block: 'nearest' }));
    },
    moveActiveIndex(delta) {
      if (!this.results.length) return;
      const total = this.results.length;
      this.activeIndex = (this.activeIndex + delta + total) % total;
      this._selectedId = this.results[this.activeIndex].id;
      this._byKeyboard = true;
      this.scrollToResult();
    },
    pointTo(index, event) {
      if (event.pointerType === 'touch' || !(event.movementX || event.movementY)) return;
      this._byKeyboard = false;
      this._selectedId = this.results[index]?.id;
      this.activeIndex = index;
    },

    activateItem(item, event = {}) {
      if (this.historyMode && !this.allowsHistoryItem(item)) return;
      if (item.type === 'mapSnapshot') {
        this.selectSnapshotScope(item);
        return;
      }
      const newTab = event.metaKey || event.ctrlKey;
      const target = item.type === 'competitor'
        ? profileFromMap(item.to, this.$route, this.$router, Boolean(newTab))
        : this.withSnapshotScope(item.to || item.path, item);
      if (!target) return;
      if (newTab) {
        window.open(this.$router.resolve(target).href, '_blank', 'noopener');
        return;
      }
      // A reader may have scrolled to another scene without changing the
      // URL. Vue Router skips a push to the current hash.
      if (this.$router.resolve(target).fullPath === this.$route.fullPath) {
        if (item.directMap) refreshMapCommand(item);
        if (item.type === 'scene') window.dispatchEvent(new Event('quick-jump-scene'));
      }
      if (item.tileKey || item.cityName || item.ownerName || item.snapshotId) {
        window.dispatchEvent(new CustomEvent('quick-jump-map-tile', {
          detail: {
            tileKey: item.tileKey || '', cityName: item.cityName || '', ownerName: item.ownerName || '',
            snapshotId: item.snapshotId || this.snapshotScope.id || '',
          },
        }));
      }
      this.closePalette(false);
      const route = this.$router.resolve(target);
      const destination = route.path === '/community-tile-map/' && this.$route.path !== route.path
        ? { path: route.path, query: route.query, hash: route.hash, state: { mapQuickJump: true } } : target;
      this.$router.push(destination).catch(error => console.warn('Quick jump navigation failed.', error));
    },
  },
};
</script>

<style scoped>
.quick-jump {
  position: relative;
}

.quick-jump-trigger {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  min-block-size: 2.5rem;
  padding: .35rem .55rem .35rem .75rem;
  border: 1px solid var(--surface-border-color);
  border-radius: .65rem;
  color: var(--back-color);
  background: var(--surface-color);
  font: inherit;
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease;
}
.quick-jump-trigger:hover {
  border-color: var(--accent-color);
  background: color-mix(in srgb, var(--accent-color) 12%, var(--nav-color));
}
.quick-jump-trigger-icon { inline-size: 1rem; block-size: 1rem; fill: currentColor; }
.quick-jump-trigger-label { font-size: .94rem; font-weight: 700; }
.quick-jump-trigger-shortcut {
  margin-inline-start: .15rem;
  padding: .1rem .3rem;
  border-radius: .35rem;
  border: 1px solid var(--surface-border-color);
  box-shadow: inset 0 1px 2px #0001;
  color: color-mix(in srgb, var(--back-color) 80%, white);
  background: var(--surface-muted-color);
  font-family: inherit;
  font-size: .64rem;
  font-weight: 700;
  line-height: 1.2;
}
@media (max-width: 60rem) {
  .quick-jump-trigger {
    inline-size: 2.75rem;
    block-size: 2.75rem;
    box-sizing: border-box;
    justify-content: center;
    padding: 0.25rem;
    border-color: transparent;
    background: transparent;
  }
  .quick-jump-trigger-label,
  .quick-jump-trigger-shortcut {
    display: none;
  }
}
</style>
<style scoped src="./search/palette.css"></style>
