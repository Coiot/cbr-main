import { sceneReference } from '../../shared/episode.mjs';
import { normalizeName, historyPath, aliases } from './historyLinks.mjs';

const text = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ')
  .replace(/&amp;/g, '&').replace(/&(?:#39|apos|rsquo);/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
// Preserve the distinction between Ma’in and “main”, and match possessives.
const normalized = value => normalizeName(value.replace(/[’‘ʼ']s\b/gi, '').replace(/\bma[’‘ʼ']in\b/gi, 'ma in'));
const key = name => normalized(name).replace(/^the /, '');

// A few archived slides have empty headings, a writer credit, or another civ's
// name. Scope each correction to the observed slot and title, never to prose.
const rankingCorrections = {
  'pr52:3': ['', 'Iroquois'],
  's2pr4:57': ['Msurdej', 'Vandals'],
  's2pr10:14': ['Knot', 'Tahiti'],
  's2pr11:11': ['Knot', 'Spain'],
  's3pr9:6': ['Comanche', 'Cambodia'],
  's3pr9:14': ['Emu', 'Yolngu'],
  's3pr18:28': ['Green******************land', 'Greenland'],
  's4pr8:52': ['Noo', 'Noongar'],
  's5pr15:54': ['', 'Teotihuacan'],
};

function rankingProfile(slug, raw, scene, byName, ordered) {
  const title = text(scene.title);
  const correction = rankingCorrections[slug + ':' + scene.number];
  if (correction && title === correction[0]) return byName.get(key(correction[1]));
  const direct = byName.get(key(title));
  if (direct || !/^pr(?:39|40|41)$/.test(slug)) return direct;
  // These three S1 albums put the writer in the title and the civilization
  // at the start of the narration, sometimes joined to the following word.
  const heading = key(text(raw.narration).replace(/(\p{L})(\p{Lu}\p{Ll})/gu, '$1 $2')) + ' ';
  if (heading.startsWith('moops ')) return byName.get('moors');
  return byName.get(ordered.find(name => heading.startsWith(name + ' ')));
}

export function buildHistories(edition, albums) {
  const byName = new Map();
  const profiles = edition.competitors.map((civ, owner) => {
    const name = civ.name.trim();
    const profile = { name, leader: civ.leader.trim(), author: civ.author.trim(), owner,
      path: historyPath(edition.id, name), appearances: [], ranks: [], territory: [] };
    for (const spelling of [name, ...(aliases[edition.id]?.[name] || [])]) byName.set(key(spelling), profile);
    return profile;
  });
  // Prefer longer names so Northern Yuan does not also credit Yuan.
  const ordered = [...byName.keys()].sort((a,b) => b.length - a.length);
  const matcher = new RegExp('(?:^| )(' + ordered.join('|') + ')(?= |$)', 'gu');
  for (const {path, title, scenes} of albums) {
    const ranking = /^\/albums\/pr\/(s\d+)?pr(\d+)\/$/i.exec(path);
    if (ranking && (ranking[1]?.toLowerCase() || 's1') === edition.id) {
      // Ranked entries run from last to first. Some albums start with graveyard
      // slides. Keep the slot of an unknown title but never guess its owner.
      const seen = new Set();
      const slug = path.split('/')[3].toLowerCase();
      for (let i = scenes.length - 1; i >= 0; i--) {
        const scene = sceneReference(scenes[i], i);
        const profile = rankingProfile(slug, scenes[i], scene, byName, ordered);
        if (!profile || seen.has(profile)) continue;
        seen.add(profile);
        profile.ranks.push({ episode: Number(ranking[2]), rank: scenes.length - i, to: path + '#scene-' + scene.number });
      }
      continue;
    }
    if (!path.startsWith('/albums/' + edition.id + '/')) continue;
    const episode = /\/(?:episode|part)(\d+(?:\.\d+)?)(?:part(\d+))?\/$/i.exec(path);
    if (!episode) continue;
    const number = Number(episode[1]);
    const split = episode[2] ? { part: Number(episode[2]) } : {};
    const matches = new Map();
    for (const [i, raw] of scenes.entries()) {
      const scene = sceneReference(raw, i);
      const titleText = text(scene.title);
      // Match each field and sentence separately. Multiple names for the
      // same civilization still produce one scene link.
      const mentions = new Set();
      const sentences = text(raw.narration).split(/(?<=[.!?])\s+/);
      for (const value of [titleText, ...sentences, text(raw.reporter)]) {
        const content = normalized(value);
        for (const match of content.matchAll(matcher)) {
          if (match[1] === 'america' && /(?:^| )(?:north|south|latin|central)$/.test(content.slice(0, match.index))) continue;
          mentions.add(byName.get(match[1]));
        }
      }
      for (const profile of mentions) {
        if (!matches.has(profile)) matches.set(profile, []);
        matches.get(profile).push({ number: scene.number, title: titleText });
      }
    }
    for (const [profile, scenes] of matches) {
      profile.appearances.push({ number, ...split, path, title, scenes });
    }
  }
  for (const profile of profiles) {
    profile.appearances.sort((a,b) => a.number - b.number || (a.part || 0) - (b.part || 0));
    profile.episodeCount = new Set(profile.appearances.map(entry => entry.number)).size;
    profile.ranks.sort((a,b) => a.episode - b.episode);
  }
  return profiles;
}
