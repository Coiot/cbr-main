import { attachScenes, buildEpisodeCatalog, buildFavouriteCatalog, normalizePath, normalizeReaction } from './spotlightModel.mjs';

// Keep shared, public indexes in memory for one visit. Personal selections and
// spoiler-filtered narration are derived afresh on each request.
export async function loadSpotlightCatalog(withBase, request = fetch) {
  const indexes = new Map();
  function load(file) {
    if (!indexes.has(file)) {
      const fetchData = async () => {
        const response = await request(withBase('/data/albums/' + file));
        if (response.status === 404 && file.startsWith('spotlight/')) return load('scene-index.json');
        if (!response.ok) throw new Error('Spotlight data unavailable');
        const payload = await response.json();
        if (file === 'search-manifest.json' ? !payload?.narration : !Array.isArray(payload?.albums)) {
          throw new Error('Invalid Spotlight index');
        }
        return payload;
      };
      indexes.set(file, fetchData().catch(error => {
        indexes.delete(file);
        throw error;
      }));
    }
    return indexes.get(file);
  }

  const catalog = await load('index.json');
  const episodes = buildEpisodeCatalog(catalog.albums);
  const favouriteAlbums = buildFavouriteCatalog(catalog.albums);

  async function previews(selected) {
    if (!selected.length) return [];
    // Old catalogs and missing split indexes use the collections index.
    const files = new Set(selected.map(album => catalog.spotlight?.[album.isRanking ? 'pr' : album.season] || 'scene-index.json'));
    const loaded = await Promise.all([...files].map(load));
    const result = attachScenes(selected, loaded.flatMap(index => index.albums));
    if (result.length !== selected.length || result.some(e => !e.scenes.length)) {
      for (const file of files) indexes.delete(file);
      indexes.delete('scene-index.json');
      throw new Error('Incomplete Spotlight previews');
    }
    return result;
  }

  async function loadFavourites(season, userRows) {
    const chosen = new Map();
    for (const row of userRows) {
      if (!['star', 'heart'].includes(normalizeReaction(row.reaction_key))) continue;
      const path = normalizePath(row.page_path);
      if (!chosen.has(path)) chosen.set(path, new Set());
      chosen.get(path).add(Number(row.scene_number));
    }
    const selected = favouriteAlbums.filter(e => (season === 'all' || e.season === season) && chosen.has(e.path));
    const albums = await previews(selected);
    return albums.map(album => ({ ...album, scenes: album.scenes.filter(scene => chosen.get(album.path).has(Number(scene.number))) }))
      .filter(album => album.scenes.length);
  }

  async function loadNarration(season, eligible) {
    const selected = eligible.filter(e => (season === 'all' || e.season === season) && e.scenes?.length);
    if (!selected.length) return new Map();
    const manifest = await load('search-manifest.json');
    // Season narration files include the corresponding rankings. Fetch only
    // the relevant seasons, even for all-season favourites.
    const seasons = new Set(selected.map(album => album.season));
    const data = new Map();
    const files = new Set([...seasons].map(id => manifest.narration[id]));
    if (files.has(undefined)) throw new Error('Missing Spotlight narration');
    const indexes = await Promise.all([...files].map(load));
    const available = new Map(indexes.flatMap(index => index.albums).map(a => [normalizePath(a.path), a.scenes]));
    for (const album of selected) {
      const scenes = available.get(album.path);
      if (!scenes) continue;
      const visible = new Set(album.scenes.map(scene => Number(scene.number)));
      for (const scene of scenes) {
        if (scene.narration && visible.has(Number(scene.number))) {
          data.set(album.path + '#scene-' + scene.number, scene.narration);
        }
      }
    }
    return data;
  }

  return {
    episodes,
    favouriteAlbums,
    loadSeason: season => previews(episodes.filter(e => e.season === season)),
    loadFavourites,
    loadCollection: scenes => {
      const paths = new Set(scenes.map(s => normalizePath(s.path)));
      return previews(favouriteAlbums.filter(album => paths.has(album.path)));
    },
    loadNarration,
  };
}

const PAGE_SIZE = 1000;
export const CACHE_TTL = 10 * 60 * 1000;
export function cacheKey(season) { return `spotlight-discovery-v1:${season}`; }
export function readCache(storage, season) {
  try {
    const value = JSON.parse(storage.getItem(cacheKey(season)));
    return value && Array.isArray(value.rows) && Number.isFinite(value.time) ? value : null;
  } catch { return null; }
}
export function writeCache(storage, season, rows, time) {
  try { storage.setItem(cacheKey(season), JSON.stringify({ rows, time })); } catch { /* Browsing still works without storage. */ }
}
export async function fetchReactionRows(client, season, { userId = '', table = 'album_reaction_spotlight' } = {}) {
  if (!userId && season === 'all') throw new Error('Public reactions require one season.');
  if (userId) table = 'album_reactions';
  const rows = [];
  for (let page = 0; page < 500; page++) {
    let query = client.from(table).select(userId || table === 'album_reactions' ? 'page_path,scene_number,reaction_key' : 'page_path,scene_number,reaction_key,reaction_count')
      .ilike('page_path', season === 'all' ? '/albums/%' : `/albums/${season}/%`);
    if (userId) query = query.eq('user_id', userId);
    query = query.order('page_path').order('scene_number').order('reaction_key');
    // The raw table can contain many identical scene/reaction combinations.
    if (table === 'album_reactions') query = query.order('user_id');
    const { data, error } = await query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error) {
      if (!userId && table === 'album_reaction_spotlight' && ['42P01', 'PGRST205'].includes(error.code)) {
        return fetchReactionRows(client, season, { table: 'album_reactions' });
      }
      throw error;
    }
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
  throw new Error('Reaction results exceeded the page limit.');
}
