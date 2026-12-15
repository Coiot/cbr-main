import { safeLocalStorage } from '../../../browserStorage.mjs';
import { readingStatus, readingTarget } from '../../albums/library/readingLibrary.js';
import { guestProgress, readingStoragePrefix } from '../../albums/library/readingStorage.js';

const recentKey = userId => readingStoragePrefix('cbr.search.visits.v1', userId);
const RECENT_LIMIT = 8;

export function recentVisits(storage, userId) {
  try {
    const paths = JSON.parse(storage.getItem(recentKey(userId)));
    return Array.isArray(paths) ? paths.filter(path => typeof path === 'string').slice(0, RECENT_LIMIT) : [];
  } catch { return []; }
}

// Keep only internal destinations, never queries or map return state. Revisiting
// an album replaces its previous scene instead of filling the list with slides.
export function rememberSearchVisit(route, userId, storage = safeLocalStorage) {
  const { path, hash } = route;
  if (!/^\/(albums|civilizations)\/[^/?#]+\/[^/?#]+\/$/.test(path)) return;
  const scene = path.startsWith('/albums/') && /^#scene-[1-9]\d*$/.test(hash) ? hash : '';
  const paths = recentVisits(storage, userId).filter(value => value.split('#')[0] !== path);
  storage.setItem(recentKey(userId), JSON.stringify([path + scene, ...paths].slice(0, RECENT_LIMIT)));
}

// Rankings follow the entire episode, including all parts of split episodes.
// Specials outside a series have no reliable order, so require direct progress.
function order(item) {
  if (!/^(s\d+|mk2)$/.test(item.season)) return null;
  const parts = /\/(?:s\d+)?(?:episode|part|pr)(\d+(?:\.\d+)?)(?:part(\d+))?\/$/i.exec(item.path);
  return parts && { number: Number(parts[1]), part: item.isRanking ? Infinity : Number(parts[2] || 0) };
}

function earlier(a, b) {
  return a.number < b.number || (a.number === b.number && a.part < b.part);
}

function sceneItem(album, number, resume = false) {
  const hash = `#scene-${number}`;
  const path = album.path + hash;
  return {
    ...album, id: `${resume ? 'resume' : 'recent'}:${path}`, type: 'scene',
    title: resume ? 'Continue Reading' : album.title,
    subtitle: [album.season?.toUpperCase(), resume && album.title, `Scene ${number}`].filter(Boolean).join(' · '),
    path, to: { path: album.path, hash },
  };
}

export function readingSearch(pages, items, library, storage = safeLocalStorage, progress) {
  const { userId, authReady } = library;
  const records = !authReady ? {} : progress ?? (userId ? library.records : guestProgress(storage));
  const pageByPath = new Map(pages.map(page => [page.path, page]));
  const albums = new Map(), profiles = new Map(), reached = new Map();
  const sceneLimits = {};
  const history = [];

  for (const item of items) {
    if (item.type === 'competitor') {
      profiles.set(item.to?.path || item.to, item);
      continue;
    }
    if (item.type !== 'episode') continue;
    const page = pageByPath.get(item.path);
    const count = Number(page?.frontmatter?.scene_count) || page?.frontmatter?.scenes?.length;
    if (!count || page.frontmatter.exclude) continue;
    const position = order(item);
    const row = records[item.path];
    const status = readingStatus(row);
    const album = { item, count, position };
    albums.set(item.path, album);
    if (status === 'not_started') continue;
    const finished = status === 'finished';
    const scene = finished ? count : Number(readingTarget(page, row).hash.slice('#scene-'.length));
    album.scene = scene;
    sceneLimits[item.path] = scene;
    const updated = userId ? Date.parse(row.updated_at) : row.resumeTime ?? row.bookmarkTime;
    history.push({ item, scene, finished, updated: updated || item.sortDate || 0 });
    const last = reached.get(item.season);
    // A ranking is optional. Opening it cannot reveal unread story scenes.
    if (position && !item.isRanking && (!last || earlier(last, position))) reached.set(item.season, position);
  }

  // Limit the worker before ranking so unread scenes cannot displace visible
  // matches. Recheck in the palette too, including recent links and stale hits.
  for (const { item, count, position } of albums.values()) {
    const last = reached.get(item.season);
    if (last && position && earlier(position, last) && !records[item.path]) sceneLimits[item.path] = count;
  }
  function allows(item) {
    if (item.type === 'competitor' || item.type === 'voting') return true;
    if (item.type === 'episode') return Boolean(sceneLimits[item.path]);
    if (item.type !== 'scene') return false;
    const [path, number] = item.path.split('#scene-');
    return Number(number) > 0 && Number(number) <= sceneLimits[path];
  }

  history.sort((a, b) => b.updated - a.updated);
  const current = history.find(entry => !entry.finished);
  const resume = current ? sceneItem(current.item, current.scene, true) : null;
  const recent = [];
  const seen = new Set([current?.item.path]);
  const paths = authReady ? recentVisits(storage, userId) : [];
  for (const link of [...paths, ...history.map(entry => entry.item.path)]) {
    const [path, number] = link.split('#scene-');
    if (seen.has(path)) continue;
    seen.add(path);
    const profile = profiles.get(path);
    const album = albums.get(path);
    if (profile) recent.push(profile);
    else if (album) {
      const scene = album.scene || Number(number);
      recent.push(Number.isSafeInteger(scene) && scene > 0 && scene <= album.count
        ? sceneItem(album.item, scene) : album.item);
    }
    if (recent.length === RECENT_LIMIT) break;
  }
  return { resume, recent, sceneLimits, allows };
}
