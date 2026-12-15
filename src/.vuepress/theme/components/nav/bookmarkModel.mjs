import { sceneImage } from '../albums/albumImages.mjs';
import { episodeHeading } from '../albums/readerModel.mjs';
import { readingStoragePrefix } from '../albums/library/readingStorage.js';
import { albumSeason, matchesEpisode, normalizeText, parseEpisodeReference } from './search/sceneSearch.mjs';

export const SEARCH_THRESHOLD = 6;
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function bookmarkEntries(rows, pages) {
  if (!rows.length) return [];
  const byPath = new Map(pages.map(page => [page.path, page]));
  const items = [];
  for (const row of rows) {
    const page = byPath.get(row.path);
    if (!page || !row.path.startsWith('/albums/')) continue;
    const meta = page.frontmatter || {};
    const total = Number(meta.scene_count || meta.scenes?.length);
    if (!Number.isSafeInteger(row.scene) || row.scene < 1 || !(total >= row.scene)) continue;
    const { edition, label, title } = episodeHeading(page);
    const caption = [edition, label].filter(Boolean).join(' · ');
    const season = albumSeason(row.path);
    const number = label.match(/[\d.]+/)?.[0];
    const shortcut = number ? `${season}e${number} ${season} ep ${number}` : '';
    items.push({
      ...row, title, caption, total, season, number: number ? Number(number) : null,
      dataUrl: meta.scene_data_url, image: sceneImage(meta.scenes, row.scene),
      search: normalizeText(`${caption} ${title} ${shortcut} scene ${row.scene} #${row.scene} ${meta.narrated_by || ''}`),
    });
  }
  return items;
}

export function visibleBookmarks(items, sort, query) {
  const text = normalizeText(query);
  const ref = parseEpisodeReference(text);
  const scene = /(?:^|\s)(?:scene\s*#?|#)\s*(\d+)(?=\s|$)/.exec(text);
  const rest = scene ? text.replace(scene[0], '').trim() : text;
  const episode = /^(?:episode|ep|e)\.?\s*(\d+(?:\.\d+)?)$/.exec(rest);
  const terms = rest.split(' ').filter(Boolean);
  return items.filter(item => {
    if (ref) return matchesEpisode(item.path, ref) && (ref.scene == null || item.scene === ref.scene);
    if (scene && item.scene !== Number(scene[1])) return false;
    if (episode) return item.number === Number(episode[1]);
    return terms.every(term => item.search.includes(term));
  }).sort((a, b) =>
    (sort === 'recent' && b.savedAt - a.savedAt) ||
    natural.compare(a.season, b.season) || a.number - b.number ||
    natural.compare(a.caption, b.caption) || natural.compare(a.path, b.path));
}

const scenePrefix = userId => readingStoragePrefix('albumsBookmark:', userId);
const timePrefix = userId => readingStoragePrefix('albumsBookmarkUpdated:', userId);

export function localBookmarks(storage, userId) {
  const prefix = scenePrefix(userId);
  return storage.keys().filter(key => key.startsWith(prefix)).map(key => {
    const path = key.slice(prefix.length);
    return { path, scene: Number(storage.getItem(key)), savedAt: Number(storage.getItem(timePrefix(userId) + path)) || 0 };
  });
}

export function storeBookmark(storage, userId, path, bookmark) {
  const key = scenePrefix(userId) + path, time = timePrefix(userId) + path;
  if (bookmark) {
    storage.setItem(time, String(bookmark.savedAt));
    storage.setItem(key, String(bookmark.scene));
  } else {
    storage.removeItem(time);
    storage.removeItem(key);
  }
}

export function cacheAccountBookmarks(storage, userId, rows) {
  const cached = new Map(localBookmarks(storage, userId).map(item => [item.path, item]));
  const items = rows.map(row => {
    const path = row.page_path, scene = Number(row.bookmark_scene);
    const prior = cached.get(path);
    // On older servers updated_at moves whenever the reader scrolls. Keep the
    // first known timestamp until the bookmarked scene itself changes.
    const savedAt = Date.parse(row.bookmark_updated_at) ||
      (prior?.scene === scene && prior.savedAt) || Date.parse(row.updated_at) || 0;
    const item = { path, scene, savedAt, bookmarkTime: row.bookmark_updated_at };
    cached.delete(path);
    storeBookmark(storage, userId, path, item);
    return item;
  });
  for (const path of cached.keys()) storeBookmark(storage, userId, path, null);
  return items;
}

export async function fetchAccountBookmarks(table, userId) {
  const load = fields => table().select(fields).eq('user_id', userId).not('bookmark_scene', 'is', null);
  const fields = 'page_path,bookmark_scene,updated_at';
  let result = await load(fields + ',bookmark_updated_at');
  if (['42703', 'PGRST204'].includes(result.error?.code)) result = await load(fields);
  if (result.error || !Array.isArray(result.data)) throw result.error || new Error('Invalid bookmark response');
  return result.data;
}

// Compare against the scene displayed in the menu so a newer save from
// another device cannot be erased or replaced by a stale Undo.
export async function changeAccountBookmark(table, userId, item, restore, fields) {
  const patch = { bookmark_scene: restore ? item.scene : null };
  if (restore && item.bookmarkTime) patch.bookmark_updated_at = item.bookmarkTime;
  const target = table.update(patch).eq('user_id', userId).eq('page_path', item.path);
  const query = restore ? target.is('bookmark_scene', null) : target.eq('bookmark_scene', item.scene);
  const { data, error } = await query.select(fields).maybeSingle();
  if (error) throw error;
  return data;
}
