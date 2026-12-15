import { albumSeason, normalizeText, parseEpisodeReference, matchesEpisode } from '../nav/search/sceneSearch.mjs';
import { thumbnailUrl } from './spotlightPresentation.mjs';
import { reactions } from '../../../data/reactions.mjs';

export const PRIMARY_MOODS = [
  { key: 'all', label: 'All moments', emoji: '', reactions: null },
  { key: 'surprises', label: 'Surprises', emoji: '🤯', reactions: ['mindblown'] },
  { key: 'facepalms', label: 'Facepalms', emoji: '🤦', reactions: ['facepalm'] },
  { key: 'funny', label: 'Funny moments', emoji: '😂', reactions: ['laugh'] },
  { key: 'heartbreak', label: 'Heartbreak', emoji: '😭', reactions: ['tears', 'rip'] },
  { key: 'favourites', label: 'Community favourites', emoji: '⭐', reactions: ['star', 'heart'] },
];
// Keep existing links and combined moods. Offer individual reactions that
// don't already have a dedicated button, including RIP and Tears separately.
export const MORE_REACTIONS = reactions
  .filter(({ key }) => !PRIMARY_MOODS.some(m => m.reactions?.length === 1 && m.reactions[0] === key))
  .map(reaction => ({ ...reaction, reactions: [reaction.key] }));
export const MOODS = [...PRIMARY_MOODS, ...MORE_REACTIONS];

export const normalizePath = value => String(value || '').trim().replace(/\.html?$/i, '/').replace(/\/*$/, '/');
export const normalizeReaction = value => String(value || '').toLowerCase().replace(/[\s_-]+/g, '').replace(/^mindblow$/, 'mindblown');
export const episodeNumber = album => Number(album.episode_number) || Number(String(album.path).match(/(?:episode|part)(\d+(?:\.\d+)?)/i)?.[1]) || 0;
const episodeSeason = path => path?.match(/^\/albums\/(s\d+)\//i)?.[1].toLowerCase();
const byRelease = (a, b) => b.sortDate - a.sortDate || b.number - a.number || a.path.localeCompare(b.path);

export function sceneAlbumLabel(scene, withSeason = false) {
  const season = scene.season || albumSeason(scene.path);
  const prefix = withSeason && season ? (season === 'mk2' ? 'Mark 2' : season.toUpperCase()) + ' · ' : '';
  const ranking = scene.isRanking || /^\/albums\/pr\//i.test(scene.path);
  if (ranking && scene.episodeNumber == null) return prefix + 'Final Power Rankings';
  const label = ranking ? 'Power Rankings' : season === 'mk2' ? 'Part' : 'Episode';
  const part = /episode[\d.]+part(\d+)\/$/i.exec(scene.path)?.[1];
  return prefix + label + ' ' + scene.episodeNumber + (part ? ' · Part ' + part : '');
}

export function spotlightIndexes(index, { includePersonal = false } = {}) {
  const seasons = new Map();
  for (const { path, scenes } of index) {
    const season = episodeSeason(path) || (includePersonal && /^\/albums\/(pr|mk2)\//i.exec(path)?.[1]);
    if (!season) continue;
    if (!seasons.has(season)) seasons.set(season, []);
    seasons.get(season).push({ path, scenes });
  }
  return seasons;
}

export function buildEpisodeCatalog(catalog, now = Date.now()) {
  return catalog.flatMap(album => {
    const season = episodeSeason(album.path);
    const sortDate = Date.parse(album.date || album.release_date) || 0;
    const number = episodeNumber(album);
    if (!season || album.pr || album.exclude || sortDate > now) return [];
    if (!number && !/\/episode0+\/?$/i.test(album.path)) return [];
    return [{ ...album, path: normalizePath(album.path), season, number, sortDate }];
  }).sort(byRelease);
}

// Power Rankings and Mark 2 appear in personal results only. Unprefixed PR
// paths belong to S1. Its unnumbered final is never shown in a bounded range.
export function buildFavouriteCatalog(catalog, now = Date.now()) {
  const extras = [];
  for (const album of catalog) {
    const path = normalizePath(album.path);
    const sortDate = Date.parse(album.date || album.release_date) || 0;
    if (album.exclude || sortDate > now) continue;
    const ranking = /^\/albums\/pr\/(?:s\d+)?pr(\d+|final)\/$/i.exec(path);
    if (!ranking && !/^\/albums\/mk2\/part\d+\/$/i.test(path)) continue;
    const number = !ranking ? episodeNumber(album) : ranking[1].toLowerCase() === 'final' ? null : Number(ranking[1]);
    extras.push({ ...album, path, sortDate, season: albumSeason(path), number, isRanking: Boolean(ranking) });
  }
  return [...buildEpisodeCatalog(catalog, now), ...extras].sort(byRelease);
}

export function attachScenes(episodes, index) {
  const scenes = new Map(index.map(album => [normalizePath(album.path), album.scenes]));
  return episodes.filter(e => Array.isArray(scenes.get(e.path))).map(e => ({ ...e, scenes: scenes.get(e.path) }));
}
export function buildEpisodes(catalog, index, now = Date.now()) {
  return attachScenes(buildEpisodeCatalog(catalog, now), index);
}

const text = value => typeof value === 'string' ? value.trim() : '';
export function parseSpotlightFilters(query, episodes, favouriteAlbums = episodes) {
  const tab = ['favourites', 'collections', 'statistics'].includes(query.view) ? query.view : 'discover';
  const personal = tab === 'favourites' || tab === 'collections';
  const available = personal ? favouriteAlbums : episodes;
  const latest = episodes.reduce((id, e) => Number(e.season.slice(1)) > Number(id.slice(1)) ? e.season : id, '');
  const season = (personal && query.season === 'all') || available.some(e => e.season === query.season)
    ? query.season : latest || available[0]?.season || '';
  const numbers = new Set(available.filter(e => e.season === season && e.number != null).map(e => String(e.number)));
  const number = value => numbers.has(String(value)) && !Array.isArray(value) ? String(value) : 'all';
  // Seasons 2–4 have opening rankings but no ordinary Episode 0. A
  // ceiling chosen in My favourites still applies on the other tabs.
  const through = !Array.isArray(query.through) && favouriteAlbums.some(e =>
    e.season === season && e.number != null && String(e.number) === String(query.through))
    ? String(query.through) : 'all';
  const from = number(query.from);
  return {
    season, through, from: Number(from) > Number(through) ? through : from, episode: number(query.episode),
    mood: MOODS.some(m => m.key === query.mood) ? query.mood : 'all', tab,
    sort: ['popular', 'mixed', 'newest', 'oldest', 'random'].includes(query.sort) ? query.sort : 'newest',
    query: text(query.q).slice(0, 180), civ: text(query.civ).slice(0, 100),
  };
}

export function readFilters(query, episodes) {
  const { season, through, mood, tab } = parseSpotlightFilters(query, episodes);
  return { season, through, mood, tab };
}
export function episodeOptions(episodes, season) {
  return [...new Map(episodes.filter(e => e.season === season && e.number != null).map(e => [e.number, e])).values()]
    .sort((a, b) => b.number - a.number);
}

// Apply progress before selecting a hero, calculating counts, or matching
// text. A missing record in a progress allowlist never means unrestricted.
export function eligibleEpisodes(episodes, { season, through = 'all', from = 'all', episode = 'all', sceneLimits = null }) {
  const result = [];
  for (const album of episodes) {
    if (season !== 'all' && album.season !== season) continue;
    if (episode !== 'all' && (album.number == null || album.number !== Number(episode))) continue;
    if (through !== 'all' && (album.number == null || album.number > Number(through))) continue;
    if (from !== 'all' && (album.number == null || album.number < Number(from))) continue;
    if (!sceneLimits) { result.push(album); continue; }
    const limit = sceneLimits[album.path];
    if (!Number.isInteger(limit) || limit < 1) continue;
    if (!album.scenes) { result.push(album); continue; }
    const scenes = album.scenes.filter(scene => scene.number <= limit);
    if (scenes.length) result.push({ ...album, scenes });
  }
  return result;
}

export function countsByScene(rows) {
  const counts = new Map();
  for (const row of rows) {
    const id = normalizePath(row.page_path) + '#scene-' + Number(row.scene_number);
    const key = normalizeReaction(row.reaction_key);
    const count = row.reaction_count == null ? 1 : Number(row.reaction_count);
    if (!key || !Number.isFinite(count) || count <= 0) continue;
    const reactions = counts.get(id) || {};
    reactions[key] = (Object.hasOwn(reactions, key) ? reactions[key] : 0) + count;
    counts.set(id, reactions);
  }
  return counts;
}

function excerpt(narration, terms) {
  if (narration.length <= 200) return narration;
  const folded = normalizeText(narration);
  const term = terms.find(word => folded.includes(word));
  const start = term ? Math.max(0, folded.indexOf(term) - 55) : 0;
  const before = start > 0 ? narration.lastIndexOf(' ', start) : 0;
  const offset = before < 0 ? start : before;
  const end = offset + 200;
  const boundary = end < narration.length ? narration.lastIndexOf(' ', end) : narration.length;
  return (offset ? '…' : '') + narration.slice(offset, boundary > offset + 100 ? boundary : end).trim() +
    (end < narration.length ? '…' : '');
}

function sceneCard(episode, scene, reactions, words, narration) {
  const id = episode.path + '#scene-' + scene.number;
  return {
    id, path: episode.path, to: id, season: episode.season, isRanking: Boolean(episode.isRanking),
    episodeTitle: episode.title, episodeNumber: episode.number, sceneNumber: Number(scene.number),
    title: scene.title && scene.title !== String(scene.number) ? scene.title : 'Scene ' + scene.number,
    previewUrl: scene.previewUrl || '', thumbnailUrl: scene.thumbnailUrl || thumbnailUrl(scene.previewUrl || ''),
    narration, excerpt: words.length && narration ? excerpt(narration, words) : scene.excerpt || excerpt(narration, []),
    reactions, total: Object.values(reactions).reduce((sum, n) => sum + n, 0), sortDate: episode.sortDate,
  };
}

const newer = (a, b) => b.sortDate - a.sortDate || b.episodeNumber - a.episodeNumber ||
  a.path.localeCompare(b.path) || a.sceneNumber - b.sceneNumber;
const popular = (a, b) => b.score - a.score || newer(a, b);

// Seeded ordering keeps paging, sorting, and the reader's Back action stable.
function shuffled(cards, seed) {
  let state = 2166136261;
  for (const char of String(seed ?? Math.random())) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  const items = cards.slice();
  for (let i = items.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = Math.floor(state / 4294967296 * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function mixed(cards) {
  const groups = new Map();
  for (const card of cards.slice().sort(newer)) {
    const key = card.season + ':' + card.episodeNumber;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(card);
  }
  const rounds = [];
  for (const group of groups.values()) {
    group.sort((a, b) => b.score - a.score || a.sceneNumber - b.sceneNumber || a.path.localeCompare(b.path));
    group.forEach((card, index) => (rounds[index] ??= []).push(card));
  }
  return rounds.flat();
}

function sorted(cards, sort, seed) {
  if (sort === 'mixed') return mixed(cards);
  if (sort === 'random') return shuffled(cards, seed);
  if (sort === 'oldest') return cards.slice().sort((a, b) => a.sortDate - b.sortDate ||
    a.episodeNumber - b.episodeNumber || a.path.localeCompare(b.path) || a.sceneNumber - b.sceneNumber);
  return cards.slice().sort(sort === 'newest' ? newer : popular);
}

export function buildHighlights(episodes, rows, {
  mood = 'all', pick = null, sort = 'newest', seed, query = '', narration = null, civScenes = null,
} = {}) {
  const keys = MOODS.find(m => m.key === mood)?.reactions;
  const byScene = countsByScene(rows);
  const counts = Object.fromEntries(MOODS.map(m => [m.key, 0]));
  const choice = pick && normalizePath(pick.path) + '#scene-' + pick.scene;
  const reference = query && parseEpisodeReference(query);
  const words = reference ? [] : normalizeText(query).split(' ').filter(Boolean);
  const cards = [];
  for (const episode of episodes) {
    if (reference && !matchesEpisode(episode.path, reference)) continue;
    for (const scene of episode.scenes) {
      const id = episode.path + '#scene-' + scene.number;
      if (reference && reference.scene != null && reference.scene !== Number(scene.number)) continue;
      if (civScenes && !civScenes.has(id)) continue;
      const reactions = byScene.get(id);
      if (!reactions && id !== choice) continue;
      const prose = narration?.get(id) || scene.narration || '';
      if (words.length) {
        const searchable = normalizeText([episode.title, 'Scene', scene.number, scene.title, prose || scene.excerpt].join(' '));
        if (!words.every(term => searchable.includes(term))) continue;
      }
      // Counts are unique scenes, not individual votes. Calculate them before
      // applying the current mood so every category indicates its own results.
      counts.all++;
      for (const group of MOODS) {
        if (group.reactions?.some(key => reactions?.[key])) counts[group.key]++;
      }
      if (keys && !keys.some(key => reactions?.[key])) continue;
      const card = sceneCard(episode, scene, reactions || {}, words, prose);
      card.score = keys ? keys.reduce((sum, key) => sum + (reactions[key] || 0), 0) : card.total;
      if (id === choice) card.editorial = true;
      cards.push(card);
    }
  }
  const features = [];
  const used = new Set();
  function offer(key, label, scene) {
    if (!scene || used.has(scene.id)) return;
    features.push({ key, label, scene });
    used.add(scene.id);
  }
  offer('editor', 'Editor’s Pick', cards.find(c => c.editorial));
  const voted = cards.filter(c => c.total > 0);
  offer('community', 'Community Pick', voted.reduce((best, card) => !best || popular(card, best) < 0 ? card : best, null));
  const latest = voted.reduce((best, card) => !best || newer(card, best) < 0 ? card : best, null);
  if (latest) {
    const current = voted.filter(c => c.path === latest.path && !used.has(c.id));
    offer('latest', 'Latest Highlight', current.sort(popular)[0]);
  }
  offer('random', 'Random Moment', shuffled(voted.filter(c => !used.has(c.id)), seed)[0]);
  return { features, scenes: sorted(cards, sort, seed), counts };
}

// Original callers use one editorial or latest featured scene plus a mixed
// gallery. Preserve that contract for archive pages and old links.
export function buildDiscovery(episodes, rows, mood = 'all', pick = null) {
  const { scenes } = buildHighlights(episodes, rows, { mood, pick, sort: 'mixed' });
  const featured = scenes.find(card => card.editorial) || scenes[0] || null;
  return { featured, gallery: scenes.filter(scene => scene !== featured) };
}

export function buildFavourites(episodes, rows, options = {}) {
  const favourites = rows.filter(row => ['star', 'heart'].includes(normalizeReaction(row.reaction_key)));
  const { scenes } = buildHighlights(episodes, favourites, { ...options, mood: 'all', pick: null });
  return scenes.map(scene => ({ ...scene, personal: true }));
}

export function validatePicks(picks, albums) {
  for (const [season, pick] of Object.entries(picks)) {
    const album = albums.find(a => normalizePath(a.path) === normalizePath(pick.path));
    if (!/^s\d+$/.test(season) || !album?.path.toLowerCase().startsWith(`/albums/${season}/`) || !Number.isInteger(pick.scene) || !album.scenes.some(s => Number(s.number) === pick.scene)) {
      throw new Error(`Invalid Spotlight pick for ${season}: use an existing episode path and scene number.`);
    }
  }
}
