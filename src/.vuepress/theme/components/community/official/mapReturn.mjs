import { mapStatisticsKeys } from '../../../../../shared/mapStatistics.mjs';
import { mapViewSettingsQuery, normalizeMapViewSettings } from '../map/savedViewSettings.mjs';
import { parseTimelineSource } from './mapReleaseApi.mjs';

const mapPath = '/community-tile-map/';
const profilePath = /^\/civilizations\/s5\/[a-z0-9-]+\/$/;
const offset = value => Number.isFinite(value) && value > 0 ? value : 0;

// Keep a visit on its two browser history entries only. A fresh visit to the
// same profile or to the map must not inherit a previous reader's position.
export function mapVisit(route, state) {
  const visit = state?.cbrMapVisit;
  if (!visit || !profilePath.test(visit.profile) || typeof visit.origin !== 'string' ||
      visit.origin.split(/[?#]/)[0] !== mapPath) return null;
  if (route.path === mapPath ? route.fullPath !== visit.origin : route.path !== visit.profile) return null;
  const view = normalizeMapViewSettings(visit.view);
  const source = parseTimelineSource(view?.snapshot);
  if (!source || (view.compare && parseTimelineSource(view.compare)?.history !== source.history)) return null;
  return {
    origin: visit.origin, profile: visit.profile, view, turn: source.turn,
    ...(visit.detail==='tile' && view.tile ? {detail:'tile'} :
      Number.isInteger(visit.detail) && visit.detail>=0 && visit.detail<=63 ? {detail:visit.detail} : {}),
    metric: mapStatisticsKeys.includes(visit.metric) ? visit.metric : '',
    tableTop: offset(visit.tableTop), pageTop: offset(visit.pageTop),
  };
}

export function mapReturnLink(route, state) {
  if (!profilePath.test(route.path)) return null;
  const visit = mapVisit(route, state);
  if (visit) return {
    turn: visit.turn, origin: visit.origin,
    to: { path: mapPath, query: mapViewSettingsQuery(visit.view) },
  };
  // A link opened in another tab carries only the public timeline reference.
  const snapshot = route.query?.fromMap;
  const source = typeof snapshot === 'string' && parseTimelineSource(snapshot);
  return source ? { turn: source.turn, to: { path: mapPath, query: { snapshot } } } : null;
}

// Both replay table links and Quick Jump record the same visit on departure.
// History state is kept on these entries, never in a global last-view cache.
export function saveMapVisit(router, route, profile, view, details = {}) {
  const visit = mapVisit(route, { cbrMapVisit: {
    ...details, profile, origin: route.fullPath, view, pageTop: globalThis.window?.scrollY,
  } });
  if (!visit) return null;
  const state = { cbrMapVisit: visit };
  router.options.history.replace(route.fullPath, state);
  return { path: profile, state };
}

export function plainClick(event) {
  return !event.defaultPrevented && event.button === 0 && !event.ctrlKey &&
    !event.metaKey && !event.altKey && !event.shiftKey;
}
