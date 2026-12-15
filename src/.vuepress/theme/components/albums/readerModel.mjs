import { sceneReference } from '../../../../shared/episode.mjs';
import { normalizeText } from '../nav/search/sceneSearch.mjs';
import { archiveEntry } from './archiveModel.mjs';

export function episodeHeading(page) {
  const meta = page?.frontmatter || {};
  const path = page?.path || '';
  const id = path.split('/')[2];
  const edition = String(meta.edition || meta.pr || '').replace(/^s(\d+)$/i, 'Season $1');
  const entry = archiveEntry({ path, frontmatter: meta, title: page?.title }, { id, navLabel: edition });
  if (id === 'others' || entry.number === null) return { edition, label: '', title: entry.title };
  if (id === 'pr') {
    return { edition: 'Season ' + entry.season.slice(1), label: 'Episode ' + entry.number,
      title: /^Power Rankings:\s*Episode\s+[\d.]+$/i.test(meta.title) ? 'Power Rankings' : meta.title };
  }
  return { edition, label: entry.label, title: entry.title };
}

export function readerPreferences(value) {
  let data;
  try { data = JSON.parse(value); } catch { /* Ignore malformed saved preferences. */ }
  const size = data?.size;
  // The old reader saved its default width even when only text size changed.
  // A new Standard selection has no legacy markers field and stays in effect.
  const width = data?.width === 'Standard' && 'markers' in data ? 'Wide' : data?.width;
  return {
    size: Number.isInteger(size) && size >= 14 && size <= 28 ? size : null,
    width: ['Narrow', 'Standard', 'Wide'].includes(width) ? width : 'Wide',
    sticky: data?.sticky === true,
    showThumbnails: data?.showThumbnails !== false,
    spoilers: data?.spoilers !== false,
  };
}

function plain(text) {
  return String(text || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')
    .replace(/&(?:apos|#39|rsquo);/gi, '’').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ').trim();
}

export function indexEpisode(scenes) {
  let words = 0;
  const entries = scenes.map((scene, index) => {
    const ref = sceneReference(scene, index);
    const title = plain(ref.title);
    const text = plain([scene.narration, scene.reporter].filter(Boolean).join(' '));
    if (text) words += text.split(' ').length;
    return { number: ref.number, title, text, searchable: normalizeText(title + ' ' + text),
      image: scene.slide_svg || scene.slide_url };
  });
  return { entries, minutes: Math.ceil(words / 220) };
}

// Direct jumps can reach any scene. Until the reader opts in, neither a search
// match nor its thumbnail or accessible label should reveal an unread scene.
export function sceneResults(entries, query, through) {
  const value = normalizeText(query);
  const number = value.match(/^(?:scene\s*|#)?(\d+)$/);
  const terms = value.split(' ');
  const results = [];
  for (const entry of entries) {
    if (number && entry.number !== Number(number[1])) continue;
    if (entry.number > through) {
      if (!value || number) results.push({ number: entry.number, hidden: true });
      continue;
    }
    if (!number && !terms.every(term => entry.searchable.includes(term))) continue;
    const first = !number && value ? normalizeText(entry.text).indexOf(terms[0]) : 0;
    const start = Math.max(0, first - 34);
    const excerpt = (start ? '…' : '') + entry.text.slice(start, start + 110).trim() +
      (entry.text.length > start + 110 ? '…' : '');
    results.push({ ...entry, excerpt });
  }
  return results;
}

export function visibleReactions(options, selected, limit = 3) {
  const top = options.slice(0, limit);
  const mine = options.find(item => item.key === selected);
  if (mine && !top.includes(mine)) top[top.length - 1] = mine;
  return top;
}
