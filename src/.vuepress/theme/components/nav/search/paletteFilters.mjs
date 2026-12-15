import { activeEditionId } from '../../../../../shared/seasons.mjs';
import { normalizeText } from "./sceneSearch.mjs";
import { createSceneSearchClient } from "./sceneSearchClient.mjs";

export const SEARCH_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'rankings', label: 'Power Rankings' },
  { id: 'scenes', label: 'Scenes' },
  { id: 'competitors', label: 'Civilizations' },
  { id: 'map', label: 'Map' },
];

const TYPES = {
  episodes: new Set(['episode']),
  scenes: new Set(['scene']),
  competitors: new Set(['competitor']),
  map: new Set(['map', 'mapTile', 'mapCity', 'mapOwner', 'mapSnapshot', 'mapPin']),
};
export function matchesSearchCategory(item, category) {
  if (category === 'rankings') return item.type === 'episode' && item.isRanking;
  if (category === 'episodes' && item.isRanking) return false;
  return !TYPES[category] || TYPES[category].has(item.type);
}
export function filterPaletteResults(items, category, limit) {
  // Filter before limiting: high-ranked scenes must not crowd out episode matches.
  return items.filter(item => matchesSearchCategory(item, category)).slice(0, limit);
}
export const usesSceneSearch = category => category === 'all' || category === 'scenes';
export const usesMapSearch = category => category === 'all' || category === 'map';

export function paletteEmptyState(query, category, hasSnapshotScope, sceneSearchError = false) {
  const text = String(query || '').trim();
  const label = SEARCH_CATEGORIES.find(item => item.id === category)?.label || 'All';
  if (category === 'scenes' && sceneSearchError) {
    return { title: 'Scene search could not finish.', hint: 'Retry scene search or search another category.',
      showAll: true, clearScope: false, clearQuery: Boolean(text) };
  }
  if (category === 'scenes' && !text) {
    return { title: 'Search scene titles', hint: 'Type a title or enable narration to search the text of each scene.',
      showAll: true, clearScope: false, clearQuery: false };
  }
  const clearScope = hasSnapshotScope && usesMapSearch(category);
  return {
    title: text ? (category === 'all' ? `No results for “${text}”.` : `No matches in ${label} for “${text}”.`) : `No results in ${label} yet.`,
    hint: clearScope ? 'Try the live map, another category, or a shorter search.'
      : category === 'all' ? 'Try a shorter search, a different spelling, or another category.'
      : 'Try a shorter search or search all categories.',
    showAll: category !== 'all', clearScope, clearQuery: Boolean(text),
  };
}

// These computed values and methods execute on the palette component instance.
export const paletteFilterComputed = {
  searchPlaceholder() {
    return {
      episodes: 'Search episode title, narrator or date',
      rankings: 'Search Power Rankings or try ' + activeEditionId.toUpperCase() + 'PR15',
      scenes: this.narrationEdition ? 'Search scene titles and narration' : `Search titles or try ${activeEditionId.toUpperCase()}E1 scene 6`,
      competitors: 'Search civilization, leader, or author',
      map: 'Search city, owner, snapshot, or tile 72,32',
    }[this.activeCategory] || (this.narrationEdition ? 'Search titles and narration' : 'Search the archive or jump to a scene');
  },
  canClearSnapshotScope() {
    return !this.hideSpoilers && this.snapshotScope.mode === 'snapshot' && Boolean(this.snapshotScope.id) && usesMapSearch(this.activeCategory);
  },
  searchPending() {
    return (usesSceneSearch(this.activeCategory) && this.sceneSearchLoading)
      || (this.wantsMap && (this.mapLoading || this.snapshotListLoading))
      || (this.canClearSnapshotScope && this.snapshotIndexLoading);
  },
  emptySearchState() {
    const state = paletteEmptyState(this.query, this.activeCategory, this.canClearSnapshotScope, this.sceneSearchError);
    if (this.hideSpoilers && (this.activeCategory === 'map' || this.mapIntent)) {
      return { ...state, title: 'No matching map results', hint: 'Search a civilization or a turn within your reading progress.' };
    }
    if (this.season && this.season !== 's5' && (this.activeCategory === 'map' || this.mapIntent))
      return { ...state, title: 'Maps are available for Season 5', hint: 'Select Season 5 or search all seasons.' };
    if (this.mapError && usesMapSearch(this.activeCategory)) return { ...state, title: this.mapError, hint: 'Try a tile such as 72,32 or a published map turn.' };
    if (this.hideSpoilers && !this.query && this.activeCategory === 'all')
      return { ...state, title: 'No saved progress here yet', hint: 'Search for a civilization, or turn off Hide spoilers to browse all releases.' };
    if (this.hideSpoilers && !this.sceneSearchError) return { ...state, hint: 'Results are limited to your reading progress. Try a civilization or turn off Hide spoilers.' };
    return state;
  },
};
export const paletteFilterMethods = {
  searchScenes(force = false, append = false) {
    const query = normalizeText(this.query);
    if (!this.isOpen || !query || !usesSceneSearch(this.activeCategory) || this.mapIntent) {
      this.moreScenes = false;
      this._sceneSearchClient?.cancel();
      this.sceneResults = [];
      this.sceneResultsQuery = "";
      return;
    }
    if (!force && this.sceneResultsQuery === query && !this.sceneSearchError) return;
    if (!append) {
      this.moreScenes = false;
      this.sceneResults = [];
      this.sceneResultsQuery = "";
    }
    if (!this._sceneSearchClient) {
      this._sceneSearchClient = createSceneSearchClient({
        createWorker: () => new Worker(new URL("./sceneSearch.worker.js", import.meta.url), { type: "module" }),
        onResults: (results, resultQuery, more) => {
          if (!this.isOpen || !usesSceneSearch(this.activeCategory) || normalizeText(this.query) !== resultQuery) return;
          this.moreScenes = more;
          this.sceneResults = results;
          this.sceneResultsQuery = resultQuery;
        },
        onState: ({ loading, error }) => {
          this.sceneSearchLoading = loading;
          this.sceneSearchError = error;
        },
      });
    }
    const path = this.$withBase("/data/albums/search-manifest.json");
    this._sceneSearchClient.search(query, new URL(path, window.location.href).href, this.narrationEdition || '', {
      season: this.season || '', episodePath: this.episodePath || '', limit: this.limit,
      sceneLimits: this.hideSpoilers ? this.reading.sceneLimits : null,
    });
  },

  handleSearchKey(event) {
    // Buttons (filters, retry, recovery actions, results) retain native Enter/Space behavior.
    if (event.target !== this.$refs.searchInput || event.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.moveActiveIndex(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      this.moveActiveIndex(-1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = this.results[this.activeIndex];
      if (item) {
        this.activateItem(item, event);
      }
    }
  },

  setSearchCategory(category) {
    if (!SEARCH_CATEGORIES.some(item => item.id === category)) return;
    if (this.episodePath && category !== 'scenes') this.scope = this.season;
    if (this.scope === 'pr' && !usesSceneSearch(category)) {
      this.scope = '';
      this.includeNarration = false;
    }
    this.activeCategory = category;
    this.$nextTick(() => this.$refs.searchInput?.focus());
    this.activeIndex = 0;
  },
  clearSearchQuery() {
    this.query = '';
    this.activeIndex = 0;
    this.$nextTick(() => this.$refs.searchInput?.focus());
  },
};
