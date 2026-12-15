import { safeLocalStorage } from '../../browserStorage.mjs';
import { readSpoilerChoice } from '../spoilers/preferences.mjs';
import { readingStoragePrefix } from '../albums/library/readingStorage.js';

const prefKey = (name, userId) => readingStoragePrefix('cbr.spotlight.' + name + '.v1', userId);
const originPattern = /^\/spotlight\/(?:\?[^#]*)?(?:#main-content)?$/;
const scenePattern = /^\/albums\/(s\d+|pr|mk2)\/[\w.-]+\/#scene-[1-9]\d*$/i;

function stored(name, userId, storage) {
  try { return JSON.parse(storage.getItem(prefKey(name, userId))); } catch { return null; }
}

export function readPreferences(userId, storage = safeLocalStorage) {
  const limits = stored('limits', userId, storage);
  const viewed = stored('viewed', userId, storage);
  return {
    limits: limits && typeof limits === 'object' ? limits : {},
    useProgress: readSpoilerChoice(storage) === true,
    autoLoad: storage.getItem(prefKey('auto', userId)) === 'true',
    viewed: new Set(Array.isArray(viewed) ? viewed.filter(id => scenePattern.test(id)) : []),
  };
}

export function recordViewed(userId, viewed, id, storage = safeLocalStorage) {
  if (!scenePattern.test(id)) return;
  viewed.delete(id);
  viewed.add(id);
  if (viewed.size > 500) viewed.delete(viewed.values().next().value);
  storage.setItem(prefKey('viewed', userId), JSON.stringify([...viewed]));
}

export function saveLimits(userId, limits, storage = safeLocalStorage) {
  storage.setItem(prefKey('limits', userId), JSON.stringify(limits));
}

export function setAutoLoad(userId, enabled, storage = safeLocalStorage) {
  storage.setItem(prefKey('auto', userId), String(enabled));
}

export function scopeFor(season, query, preferences) {
  const saved = preferences.limits[season];
  const progress = saved?.progress ?? preferences.useProgress;
  return {
    through: query.through ?? saved?.through ?? 'all',
    progress: query.progress === '1' || (query.progress !== '0' && Boolean(progress)),
  };
}

// The automatic ceiling follows the season without overwriting a stricter
// manual choice. Ignore stale deep links to individual episodes beyond it.
export function protectSpotlight(filters, reached) {
  const limit = reached ?? -1;
  const bounded = value => Number(value) > limit ? 'all' : value;
  const manual = bounded(filters.through);
  return {
    ...filters, progress: true, limit, manual,
    through: manual === 'all' && limit >= 0 ? String(limit) : manual,
    episode: bounded(filters.episode), from: bounded(filters.from),
  };
}

// Associate scroll position with this particular history entry. Two tabs
// visiting the same scene may have different filters and gallery depths.
export function spotlightVisit(route, state) {
  const visit = state?.cbrSpotlight;
  if (!visit || !originPattern.test(visit.origin) || !scenePattern.test(visit.scene)) return null;
  if (route.path === '/spotlight/' ? visit.origin !== route.fullPath : visit.scene.split('#')[0] !== route.path) return null;
  return {
    origin: visit.origin, scene: visit.scene,
    top: Number.isFinite(visit.top) ? Math.max(0, visit.top) : 0,
    offset: Number.isFinite(visit.offset) ? visit.offset : null,
    count: Number.isInteger(visit.count) ? Math.max(12, Math.min(visit.count, 50000)) : 12,
    seed: typeof visit.seed === 'string' ? visit.seed : '',
    feature: typeof visit.feature === 'string' ? visit.feature : '',
  };
}

export function openSpotlightScene(router, route, scene, context) {
  const visit = spotlightVisit(route, { cbrSpotlight: { ...context, scene, origin: route.fullPath } });
  if (!visit) {
    if (scenePattern.test(scene)) return router.push(scene);
    return;
  }
  const state = { cbrSpotlight: visit };
  router.options.history.replace(route.fullPath, state);
  const [path, anchor] = scene.split('#');
  return router.push({ path, hash: '#' + anchor, state });
}
