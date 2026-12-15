import { publicVoting, votingPath } from '../../../../../shared/votingSeasons.mjs';
import { aliases, historyPath, normalizeName } from '../../../../data/historyLinks.mjs';
import { albumSeason, compareSearchResults, matchesEpisode, normalizeText, parseEpisodeReference } from './sceneSearch.mjs';
import { matchesSearchCategory } from './paletteFilters.mjs';
import { isNearWord } from './typo.mjs';

export const seasonLabel = season => /^s\d+$/.test(season) ? 'Season ' + season.slice(1) :
  season === 'mk2' ? 'Mark 2' : 'Other albums';

export function buildArchiveItems(pages, editions, emblems) {
  const items = [];
  for (const { path, frontmatter: meta = {}, title: fallback } of pages) {
    if (!/^\/albums\/[^/]+\/[^/]+\/$/.test(path) || meta.exclude) continue;
    const title = String(meta.title || fallback || '').trim();
    if (!title) continue;
    const season = albumSeason(path);
    const subtitle = [seasonLabel(season), meta.release_date, meta.narrated_by].filter(Boolean).join(' · ');
    items.push({
      type: 'episode', id: 'episode:' + path, title, subtitle, path, season, isRanking: path.startsWith('/albums/pr/'),
      sortDate: Date.parse(meta.date || meta.release_date) || 0,
      searchText: normalizeText([title, subtitle, season, path.replaceAll('/', ' ')].join(' ')),
    });
  }
  for (const { id: season, competitors = [] } of editions) {
    for (const civ of competitors) {
      const title = civ.name.trim();
      const to = historyPath(season, title);
      const leader = civ.leader.trim();
      const names = aliases[season]?.[title] || [];
      const subtitle = [leader, seasonLabel(season)].filter(Boolean).join(' · ');
      items.push({
        type: 'competitor', id: 'competitor:' + to, title, subtitle, season, to, leader,
        emblem: emblems[to], initials: title.replace(/^The /, '').split(/[- ]/).slice(0, 2).map(w => w[0]).join(''),
        names: [title, ...names].map(normalizeName),
        searchText: normalizeText([title, ...names, leader, civ.author, seasonLabel(season), season].join(' ')),
      });
    }
  }
  for (const { number, archive } of publicVoting) {
    const season = 's' + number;
    for (const hub of [false,true]) {
      const title = hub ? 'Voting Results' : archive ? 'My ballots' : 'Regional Voting';
      const subtitle = seasonLabel(season) + (hub ? ' · Lineup and replays' : archive ? ' · Ballot history' : ' · Vote for civilizations');
      items.push({ id:'voting:' + season + (hub ? ':hub' : ''), type:'voting', season, title, subtitle,
        active:!hub && !archive, to:hub ? { path:votingPath(number,'hub'), query:archive ? { view:'archive' } : {} } : votingPath(number),
        searchText:normalizeText([title,subtitle,season,'vote voting election',hub ? 'hub' : 'ballot'].join(' ')) });
    }
  }
  return items;
}

export function matchesSeason(item, season) {
  if (season === 'pr') return Boolean(item.isRanking || item.albumPath?.startsWith('/albums/pr/'));
  return !season || (item.type.startsWith('map') ? 's5' : item.season || albumSeason(item.path || '')) === season;
}

export function categoryTitle(item) {
  if (item.type === 'voting') return 'Voting';
  if (item.type === 'scene') return 'Scenes';
  if (item.type === 'episode') return item.isRanking ? 'Power Rankings' : item.season === 'others' ? 'Other Albums' : 'Episodes';
  return item.type === 'competitor' ? 'Civilizations' : 'Map';
}

export function sceneDisplay(item) {
  if (!item.albumPath || !item.sceneNumber) return item;
  const season = albumSeason(item.albumPath);
  const title = item.sceneTitle && item.sceneTitle !== String(item.sceneNumber) ? item.sceneTitle : 'Scene ' + item.sceneNumber;
  const label = item.albumTitle.match(/^(?:power rankings:\s*)?(?:episode|part)\s*[\d.]+(?:\s*part\s*\d+)?/i)?.[0] || item.albumTitle;
  return { ...item, title, season, subtitle: [seasonLabel(season), label, title === 'Scene ' + item.sceneNumber ? '' :
    'Scene ' + item.sceneNumber].filter(Boolean).join(' · ') };
}

function scoreItem(item, query, terms, name, snapshotId) {
  const title = normalizeText(item.title);
  if (item.names?.includes(name)) return 950;
  if (title === query || (item.leader && normalizeText(item.leader) === query)) return 900;
  if (item.type === 'episode' && !item.isRanking && title.startsWith(query + ':')) return 850;
  const text = item.searchText;
  const missing = terms.filter(term => !text.includes(term));
  if (missing.length) {
    if (missing.length !== 1 || missing[0].length < 4 || item.type === 'mapSnapshot') return 0;
    const words = normalizeName([item.title, item.leader, ...(item.names || [])].join(' ')).split(' ');
    if (!words.some(word => isNearWord(word, missing[0]))) return 0;
    return -1;
  }
  let score = (title.startsWith(query) ? 135 : text.includes(query) ? 60 : 0) + terms.length * 25;
  if (item.type === 'competitor') score += 45;
  if (item.type === 'episode') score += item.isRanking ? 18 : 30;
  if (item.type === 'mapPin') score += 70;
  if (item.type === 'mapSnapshot') score = query.includes('snapshot') ? score : 12;
  if (snapshotId && ['mapOwner', 'mapCity', 'mapPin'].includes(item.type)) score += 100;
  return score;
}

// Match explicit references strictly. For ordinary text, let the best match
// choose the first section while keeping snapshot scope changes secondary.
export function rankItems(items, query, category, snapshotId = '') {
  const terms = query.split(' ');
  const name = normalizeName(query);
  const ref = parseEpisodeReference(query);
  const matches = [], corrections = [];
  for (const item of items) {
    if (!matchesSearchCategory(item, category)) continue;
    if (ref) {
      if (ref.scene == null && item.type === 'episode' && matchesEpisode(item.path, ref))
        matches.push({ ...item, score: 1100 });
      continue;
    }
    const score = scoreItem(item, query, terms, name, snapshotId);
    if (score < 0) corrections.push({ ...item, score: item.type === 'competitor' ? 45 : 9 });
    else if (score) matches.push({ ...item, score });
  }
  if (!matches.length) matches.push(...corrections);
  if (category !== 'all') return matches;
  const profiles = new Set(matches.filter(i => i.type === 'competitor' && i.season === 's5').map(i => i.title));
  return matches.filter(i => i.type !== 'mapOwner' || !profiles.has(i.ownerName));
}

// Include a few matches from every relevant group on the first page, even
// when dozens of scene titles mention the same competitor.
export function groupedResults(matches, limit, moreScenes) {
  const groups = new Map();
  for (const item of matches.slice().sort(compareSearchResults)) {
    const label = categoryTitle(item);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(item);
  }
  const sections = [...groups].map(([label, group]) => ({ label, items: group.slice(0, 3) }));
  let remaining = limit - sections.reduce((n, s) => n + s.items.length, 0);
  for (const { label, items } of sections) {
    if (remaining <= 0) break;
    const extra = groups.get(label).slice(items.length, items.length + remaining);
    items.push(...extra);
    remaining -= extra.length;
  }
  return { sections, hasMore: moreScenes || matches.length > limit };
}

export function startSections(items, reading, latestMap, allow, protectedMode = false) {
  const episodes = items.filter(i => i.type === 'episode' && allow(i)).sort((a,b) => b.sortDate - a.sortDate);
  const quick = [];
  if (reading.resume && allow(reading.resume)) quick.push(reading.resume);
  for (const isRanking of [false, true]) {
    const item = episodes.find(i => i.isRanking === isRanking && i.season !== 'others');
    if (!item) continue;
    const kind = isRanking ? 'Power Rankings' : item.season === 'mk2' ? 'Part' : 'Episode';
    const title = protectedMode ? 'Available ' + kind : 'Latest ' + kind;
    quick.push({ ...item, title, subtitle: seasonLabel(item.season) + ' · ' + item.title });
  }
  const ballot = items.find(i => i.type === 'voting' && i.active && allow(i));
  if (ballot) quick.push(ballot);
  if (latestMap && allow(latestMap)) quick.push(latestMap);
  const recent = reading.recent.filter(i => allow(i) && !quick.some(dest => dest.path === i.path && i.path)).slice(0, 5);
  return [{ label: 'Quick Jump', items: quick }, { label: 'Recently Visited', items: recent }].filter(s => s.items.length);
}
