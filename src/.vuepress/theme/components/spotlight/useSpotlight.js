import { computed, inject, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { withBase } from 'vuepress/client';
import { legacyPages } from '@temp/legacyPages.js';
import histories from '@temp/spotlightCivs.js';
import { getEdition } from '../../../data/editions.js';
import picks from '../../../data/spotlightPicks.json';
import { safeLocalStorage } from '../../browserStorage.mjs';
import { getSupabaseClient, SUPABASE_ALBUM_REACTIONS_TABLE } from '../../supabaseClient';
import { readingLibrary } from '../albums/library/readingLibrary.js';
import { readingSearch } from '../nav/search/readingSearch.mjs';
import { buildFavourites, buildHighlights, eligibleEpisodes, episodeOptions, parseSpotlightFilters } from './spotlightModel.mjs';
import { CACHE_TTL, cacheKey, fetchReactionRows, loadSpotlightCatalog, readCache, writeCache } from './spotlightData.mjs';
import { completeThrough, idsForCivilization } from './spotlightPresentation.mjs';
import { isFavourite, personalReactions, toggleFavourite } from './spotlightStars.mjs';
import { legacyCollectionRoute, leaveCollections } from './collectionRoutes.mjs';
import { readPreferences, saveLimits, scopeFor, protectSpotlight } from './spotlightState.mjs';
import { collectionMapSeason, isMapTurn } from '../collections/collectionModel.mjs';
import { mapReleaseRequest } from '../community/official/mapReleaseApi.mjs';

export function openAccount() {
  window.dispatchEvent(new CustomEvent('open-account-menu'));
}

export const randomSeed = () => Math.random().toString(36).slice(2);

// A previous request can finish after a season, account or filter change.
// Clear sensitive results immediately and ignore any superseded responses.
function resource(sources, request, initial) {
  const data = shallowRef(initial);
  const loading = ref(false);
  const failed = ref(false);
  const revision = ref(0);
  watch([...sources, revision], async (args, _, onCleanup) => {
    let active = true;
    onCleanup(() => { active = false; });
    failed.value = false;
    data.value = initial;
    try {
      const result = request(...args);
      if (!result?.then) {
        data.value = result;
        return;
      }
      loading.value = true;
      const response = await result;
      if (active) data.value = response;
    } catch {
      if (active) failed.value = true;
    } finally {
      if (active) loading.value = false;
    }
  });
  return { data, loading, failed, retry: () => revision.value++ };
}

function communityReactions(season) {
  const rows = shallowRef([]);
  const loading = ref(false);
  const failed = ref(false);
  const updatedAt = ref(0);
  const revision = ref(0);
  watch([season, revision], async ([id, version], [previous, oldVersion], onCleanup) => {
    let active = true;
    onCleanup(() => { active = false; });
    failed.value = loading.value = false;
    if (previous !== id) {
      const cache = id && readCache(safeLocalStorage, id);
      rows.value = cache?.rows || [];
      updatedAt.value = cache?.time || 0;
    }
    if (!id || (version === oldVersion && Date.now() - updatedAt.value < CACHE_TTL)) return;
    loading.value = true;
    try {
      const result = await fetchReactionRows(getSupabaseClient(), id);
      if (!active) return;
      rows.value = result;
      updatedAt.value = Date.now();
      writeCache(safeLocalStorage, id, result, updatedAt.value);
    } catch {
      if (active) failed.value = true;
    } finally {
      if (active) loading.value = false;
    }
  });
  return { rows, updatedAt, failed, loading, refresh: () => revision.value++ };
}

export function useSpotlight(seed) {
  const spoilers = inject('spoilers');
  const route = useRoute();
  const router = useRouter();
  const library = readingLibrary.state;
  const userId = computed(() => library.userId);
  const preferences = ref(readPreferences(null));
  const mounted = ref(false);
  const metadata = resource([mounted], () => loadSpotlightCatalog(withBase), null);
  const catalog = metadata.data;
  const ready = computed(() => !!catalog.value && mounted.value && library.authReady && spoilers.ready);
  onMounted(() => {
    mounted.value = true;
    readingLibrary.initialize();
  });
  watch([mounted, userId, () => spoilers.choice], () => {
    preferences.value = readPreferences(userId.value);
  });
  watch([mounted, () => route.path], ([active, path]) => {
    if (active && path === '/collections/') router.replace(legacyCollectionRoute(route));
  });
  const collectionView = computed(() => route.path === '/collections/' || route.query.view === 'collections');
  const collection = shallowRef(null);
  const collectionScenes = computed(() => collectionView.value && route.query.edit !== '1' &&
    collection.value?.id === route.query.id ? collection.value?.scenes : null);
  const collectionSeasons = computed(() => {
    const paths = new Set(collectionScenes.value?.map(s => s.path));
    const ids = new Set(catalog.value?.favouriteAlbums.filter(album => paths.has(album.path)).map(e => e.season));
    if (collectionScenes.value?.some(isMapTurn)) ids.add(collectionMapSeason);
    return [...ids];
  });
  const filters = computed(() => {
    const { episodes = [], favouriteAlbums = [] } = catalog.value || {};
    const query = route.path === '/collections/' ? legacyCollectionRoute(route).query : { ...route.query };
    if (collectionView.value && collectionScenes.value && !collectionSeasons.value.includes(query.season)) {
      const ids = collectionSeasons.value;
      const target = ids.length === 1 ? ids[0] : 'all';
      if (query.season && query.season !== target) {
        for (const key of ['through','from','episode','progress']) delete query[key];
      }
      query.season = target;
    }
    const { season } = parseSpotlightFilters(query, episodes, favouriteAlbums);
    const scope = scopeFor(season, query, preferences.value);
    const parsed = parseSpotlightFilters({ ...query, through: scope.through }, episodes, favouriteAlbums);
    if (parsed.tab === 'favourites' && parsed.sort === 'popular') parsed.sort = 'newest';
    // A saved season filter or older shared link cannot turn off site-wide protection.
    if (spoilers.hidden && season !== 'all') return protectSpotlight(parsed, spoilers.reached[season]);
    return { ...parsed, progress: spoilers.hidden || scope.progress };
  });
  const season = computed(() => filters.value.season);
  const personal = computed(() => filters.value.tab === 'favourites');
  const statistics = computed(() => filters.value.tab === 'statistics');
  const albums = computed(() => personal.value || collectionView.value ? catalog.value?.favouriteAlbums : catalog.value?.episodes);
  const seasons = computed(() => collectionView.value && collectionScenes.value ? collectionSeasons.value :
    [...new Set(albums.value?.map(e => e.season))]
    .sort((a,b) => (Number(b.slice(1)) || 0) - (Number(a.slice(1)) || 0)));
  const options = entries => episodeOptions(entries || [], season.value)
    .filter(e => filters.value.limit == null || e.number <= filters.value.limit).map(e => String(e.number));
  const numbers = computed(() => options(albums.value));
  const ceilings = computed(() => options(catalog.value?.favouriteAlbums));
  const civilizations = computed(() => histories[season.value]
    ? getEdition(season.value).competitors.map(c => c.name.trim()).sort((a,b) => a.localeCompare(b)) : []);

  function change(patch, replace = false) {
    const leaving = collectionView.value && patch.view && patch.view !== 'collections';
    const query = { ...(leaving ? leaveCollections(route.query) : route.query), ...patch };
    if ('view' in patch) {
      if (!['favourites','collections'].includes(patch.view) && ['all','mk2'].includes(query.season)) query.season = undefined;
      if (personal.value || patch.view === 'favourites') {
        delete query.sort;
        delete query.seed;
      }
    }
    if ('season' in patch || ('season' in query && query.season === undefined)) {
      for (const key of ['through','progress','from','episode','civ','reaction','metric','firstCiv','secondCiv','at']) delete query[key];
    } else if ('through' in patch || 'progress' in patch) {
      if (collectionView.value) query.season = season.value;
      const scope = scopeFor(season.value, query, preferences.value);
      if (spoilers.hidden) scope.progress = preferences.value.limits[season.value]?.progress;
      preferences.value.limits[season.value] = scope;
      saveLimits(userId.value, preferences.value.limits);
      if (Number(patch.through) < Number(query.from)) delete query.from;
      if (Number(patch.through) < Number(query.episode)) delete query.episode;
    }
    if ('sort' in patch) query.seed = patch.sort === 'random' ? randomSeed() : undefined;
    for (const key of Object.keys(query)) {
      if (!query[key] || (query[key] === 'all' && ['from','episode','mood'].includes(key)) ||
        (key === 'view' && query[key] === 'discover')) delete query[key];
    }
    return router[replace ? 'replace' : 'push']({ path: '/spotlight/', query });
  }

  const account = resource([mounted, userId], (_, id) => id
    ? fetchReactionRows(getSupabaseClient(), 'all', { userId: id }) : [], []);
  const myReactions = computed(() => personalReactions(account.data.value));
  const writing = ref(false);
  const writeError = ref(false);
  watch(userId, () => { writeError.value = false; });
  const community = communityReactions(computed(() => personal.value || collectionView.value ? '' : season.value));
  const starPending = computed(() => writing.value || account.failed.value || account.loading.value);
  async function toggleStar(scene) {
    const id = userId.value;
    if (!id || starPending.value) return;
    const previous = myReactions.value.get(scene.id);
    if (previous && !isFavourite(previous) && !window.confirm('Replace your existing reaction with a star?')) return;
    writing.value = true;
    writeError.value = false;
    const before = account.data.value;
    try {
      const next = await toggleFavourite(getSupabaseClient(), SUPABASE_ALBUM_REACTIONS_TABLE, id, scene, before);
      if (id !== userId.value) return;
      if (before === account.data.value) account.data.value = next;
      else account.retry();
      safeLocalStorage.removeItem(cacheKey(scene.season));
      if (!personal.value && season.value === scene.season) community.refresh();
    } catch {
      if (id === userId.value) writeError.value = true;
    } finally {
      writing.value = false;
    }
  }

  const previews = resource([catalog, season, personal, computed(() => personal.value ? account.data.value : null),
    collectionView, collectionScenes], (index, id, mine, rows, inLibrary, selections) => {
    if (!index || !id) return [];
    if (inLibrary) return selections?.length ? index.loadCollection(selections.filter(entry => !isMapTurn(entry))) : [];
    return mine ? index.loadFavourites(id, rows) : index.loadSeason(id);
  }, []);
  const progressLimits = computed(() => {
    const entries = (catalog.value?.favouriteAlbums || []).filter(item =>
      !spoilers.hidden || (item.number != null && item.number <= (spoilers.reached[item.season] ?? -1)));
    return readingSearch(legacyPages, entries.map(item => ({ ...item, type: 'episode' })),
      library, safeLocalStorage, spoilers.records).sceneLimits;
  });
  const allScopes = computed(() => Object.fromEntries(seasons.value.map(id =>
    [id, scopeFor(id, {}, preferences.value)])));
  const protectedMode = computed(() => filters.value.progress ||
    (season.value === 'all' && Object.values(allScopes.value).some(scope => scope.progress)));
  // Only changes to episode visibility should remap narration or reset the
  // chart. Scrubbing a comparison and typing in search also update the URL.
  const bounds = computed(previous => {
    const { season, through, from, episode, progress } = filters.value;
    const next = { season, through, from, episode, progress };
    return previous && Object.keys(next).every(key => next[key] === previous[key]) ? previous : next;
  });
  const range = computed(() => eligibleEpisodes(previews.data.value, bounds.value));
  const eligible = computed(() => {
    const f = bounds.value;
    if (season.value !== 'all') return f.progress
      ? eligibleEpisodes(range.value, { ...f, sceneLimits: progressLimits.value }) : range.value;
    // All seasons keeps each season's own ceiling, even when selecting
    // a favourite from an older season or a Power Rankings album.
    return range.value.flatMap(album => {
      const scope = allScopes.value[album.season];
      return eligibleEpisodes([album], { season: album.season, through: scope.through,
        sceneLimits: scope.progress || f.progress ? progressLimits.value : null });
    });
  });
  const maxComplete = computed(() => completeThrough(range.value, bounds.value.progress ? progressLimits.value : null));
  const hasMapTurns = computed(() => Boolean(collectionScenes.value?.some(isMapTurn)));
  const manifest = resource([hasMapTurns], needed => needed ? mapReleaseRequest({ action: 'manifest' }).then(({ active }) => {
    if (!active) throw new Error('The official map is unavailable.');
    return active;
  }) : null, null);
  const collectionMap = computed(() => {
    if (!hasMapTurns.value) return null;
    const bound = bounds.value;
    const scope = bound.season === 'all' ? scopeFor(collectionMapSeason, {}, preferences.value) : bound;
    const completed = bound.progress || scope.progress
      ? completeThrough((catalog.value?.episodes || []).filter(entry => entry.season === collectionMapSeason), progressLimits.value) ?? -1
      : null;
    return { active: manifest.data.value, scope: { ...bound, through: scope.through, completed },
      failed: manifest.failed.value, retry: manifest.retry };
  });
  const statsEpisodes = computed(() => {
    if (!bounds.value.progress) return eligible.value;
    const visible = new Map(eligible.value.map(e => [e.path,e]));
    const numbers = new Set(eligible.value.map(e => e.number));
    return range.value.filter(e => numbers.has(e.number)).map(e => visible.get(e.path) || { ...e, scenes: [] });
  });
  const civ = resource([season, computed(() => !collectionView.value && !statistics.value && filters.value.civ)], (id, name) => {
    if (!name || !histories[id]) return null;
    return histories[id]().then(({ default: profiles }) => {
      const profile = profiles.find(p => p.name.trim() === name);
      return profile ? idsForCivilization(profile) : new Set();
    });
  }, null);
  const text = resource([computed(() => !collectionView.value && !statistics.value && !!filters.value.query), eligible],
    (searching, albums) => searching && catalog.value ? catalog.value.loadNarration(season.value, albums) : null, null);
  const results = computed(() => {
    const f = filters.value;
    const options = { ...f, seed: seed.value, pick: picks[f.season], narration: text.data.value, civScenes: civ.data.value };
    return personal.value ? { scenes: buildFavourites(eligible.value, account.data.value, options), features: [] }
      : buildHighlights(eligible.value, community.rows.value, options);
  });
  const waiting = computed(() => !ready.value || previews.loading.value || text.loading.value || civ.loading.value ||
    (personal.value ? account.loading.value : community.loading.value && !community.updatedAt.value) ||
    (protectedMode.value && library.loading && !library.loaded));
  const error = computed(() => {
    if (metadata.failed.value) return { message: 'We couldn’t load the episode list.', retry: metadata.retry };
    if (personal.value && account.failed.value) return { message: 'We couldn’t load your favourites.', retry: account.retry };
    if (previews.failed.value) return { message: 'We couldn’t load scene previews.', retry: previews.retry };
    if (protectedMode.value && library.error) return { message: library.error, retry: readingLibrary.refresh };
    if (civ.failed.value) return { message: 'We couldn’t load civilization histories.', retry: civ.retry };
    if (text.failed.value) return { message: 'We couldn’t load scene narration.', retry: text.retry };
    return null;
  });
  return { ready, preferences, collectionView, collection, filters, season, personal, statistics, seasons, numbers, ceilings, civilizations, change,
    account, userId, myReactions, starPending, writeError, toggleStar, community, eligible, results,
    maxComplete, statsEpisodes, protectedMode, waiting, error, collectionMap };
}
