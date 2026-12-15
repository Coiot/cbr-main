import { albumSeason, matchesEpisode, normalizeText, parseEpisodeReference } from '../nav/search/sceneSearch.mjs';
import { isNearWord } from '../nav/search/typo.mjs';

export function shortDate(value) {
  return String(value || '').replace(/\b([A-Z][a-z]{2})[a-z]* 0?(\d{1,2})\b/g, '$1 $2');
}

// Derive numbers from stable URLs. A few legacy titles omit or misspell "Episode".
export function archiveEntry(post, edition) {
  const meta = post.frontmatter;
  const original = (meta.title || post.title || '').trim();
  const season = albumSeason(post.path);
  const isRanking = edition.id === 'pr';
  const other = edition.id === 'others';
  const match = other ? /^(?:episode|chapter|part)\s*(\d+)/i.exec(original)
    : /\/(?:s\d+)?(?:episode|part|pr)(\d+(?:\.\d+)?)(?:part(\d+))?\/$/i.exec(post.path);
  const number = match ? Number(match[1]) : null;
  const part = Number(match?.[2]) || null;
  const unit = edition.id === 'mk2' ? 'Part' : 'Episode';
  const seasonName = season.startsWith('s') ? 'Season ' + season.slice(1) : edition.navLabel;
  const detail = part ? ' · Part ' + part : '';
  const label = other || number === null ? original :
    isRanking ? seasonName + ' · Ep. ' + number : unit + ' ' + number + detail;
  let title = original;
  if (isRanking && number !== null) title = seasonName + ' Power Rankings';
  else if (!other && number !== null) {
    title = original.replace(/^(?:episodes?|epiosde|part)\s*\d+(?:\.\d+)?(?:\s*[–—-]\s*part\s*\d+)?\s*:\s*/i, '');
  }
  return {
    post, path: post.path, season, number, part, title, unit, label,
    displayNumber: !other && number !== null ? String(number).padStart(2, '0') : '',
    intro: !isRanking && !other && number === 0,
    date: shortDate(meta.release_date), scenes: meta.scene_count || meta.scenes?.length,
    searchText: normalizeText([original, label, meta.narrated_by, meta.release_date, shortDate(meta.release_date),
      meta.starting_turn, meta.edition, meta.pr, seasonName].join(' ')),
  };
}

// Arc ranges are indexed in the original chronological list, before any filters.
// Index 0 used to be a separate feature even for seasons beginning at Episode 1.
export function archiveEntries(pages, edition) {
  const arcs = (edition.sections || []).flatMap(section => section.arcs.map(arc => ({
    ...arc, cycle: section.title,
  }))).filter(arc => arc.cycle || arc.title || arc.label);
  const prefixes = edition.pathPrefixes.map(prefix => prefix.replace(/\/?$/, '/'));
  return pages.filter(page => !page.frontmatter.exclude && prefixes.some(prefix =>
    page.path !== prefix && page.path.startsWith(prefix)))
    .sort((a, b) => Date.parse(a.frontmatter.date || a.frontmatter.release_date) -
      Date.parse(b.frontmatter.date || b.frontmatter.release_date))
    .map((post, index) => {
      const entry = archiveEntry(post, edition);
      if (arcs.length && !entry.intro) {
        entry.arc = arcs.findLast(arc => index >= arc.range[0]) || arcs[0];
      }
      return entry;
    });
}

export function archiveGroups(entries, sort) {
  const groups = [];
  for (const entry of sort === 'desc' ? [...entries].reverse() : entries) {
    const previous = groups.at(-1);
    if (!previous || previous.arc !== entry.arc) {
      groups.push({ arc: entry.arc, cycle: previous?.arc?.cycle !== entry.arc?.cycle ? entry.arc?.cycle : '',
        entries: [] });
    }
    groups.at(-1).entries.push(entry);
  }
  return groups;
}

// Apply this before filtering so a title search cannot reveal future results.
export function concealEntry(entry) {
  const meta = entry.post.frontmatter;
  const title = entry.number === null ? 'Album' :
    entry.path.startsWith('/albums/pr/') ? entry.title : entry.unit + ' ' + entry.number;
  const searchText = normalizeText([title, entry.season, entry.part && 'Part ' + entry.part,
    meta.narrated_by, meta.release_date, entry.date].filter(Boolean).join(' '));
  return { ...entry, title, searchText, hidden: true };
}

export function filterArchive(entries, value) {
  const query = normalizeText(value);
  if (!query) return entries;
  const ref = parseEpisodeReference(query);
  if (ref) return entries.filter(entry => matchesEpisode(entry.path, ref));
  // Bare numbers select an episode, but a four-digit year still searches dates.
  const number = /^(?:(episode|ep|e|part|pr|chapter)\.?\s*)?#?\s*(\d{1,3}(?:\.\d+)?)(?:\s*(?:part|p)\s*(\d+))?$/.exec(query);
  if (number) return entries.filter(entry => entry.number === Number(number[2])
    && (!number[3] || entry.part === Number(number[3]))
    && (number[1] !== 'pr' || entry.path.startsWith('/albums/pr/')));

  const terms = query.split(' ');
  const exact = entries.filter(entry => terms.every(term => entry.searchText.includes(term)));
  if (exact.length) return exact;
  // Use Quick Jump's one-typo fallback only when there is no exact text match.
  return entries.filter(entry => {
    const missing = terms.filter(term => !entry.searchText.includes(term));
    return missing.length === 1 && entry.searchText.split(/[^\p{L}]+/u)
      .some(word => isNearWord(word, missing[0]));
  });
}
