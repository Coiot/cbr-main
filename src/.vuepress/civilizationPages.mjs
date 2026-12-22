import fs from 'node:fs';
import mapConfig from '../shared/officialMapConfig.json' with { type: 'json' };
import { createPage } from 'vuepress/core';
import { activeEditionId } from '../shared/seasons.mjs';
import { editions } from './data/editions.js';
import { buildHistories } from './data/civilizationHistory.mjs';
import { historicalCount } from './theme/components/voting/s5HistoricalResults.js';
import { normalizeName } from './data/historyLinks.mjs';

// The archived ballot and the final map share the same emblem atlas.
function seasonFiveEmblems() {
  const sql = fs.readFileSync(new URL('../../supabase/sql/season-voting-s5-trial.sql', import.meta.url), 'utf8');
  const emblems = new Map();
  for (const region of JSON.parse(sql.split('$roster$')[1])) {
    for (const slot of historicalCount(region).winners) {
      const name = normalizeName(region.candidates[slot-1].name).replace(/^the /, '')
        .replace(/^(kingdom of the |taino chiefdom of )/, '').replace(/ (khaganate|dynasty of china|clique|burma|republic)$/, '');
      emblems.set(name, [region.number, slot]);
    }
  }
  return emblems;
}

// The build measures every civilization in one replay of the public timeline.
// A clean dev checkout can load the same measurements directly in the browser.
function attachTerritory(profiles) {
  const file = new URL('./.cache/s5-territory.json', import.meta.url);
  if (!mapConfig.enabled || !fs.existsSync(file)) return;
  const { id, series } = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const profile of profiles) {
    const rows = series[profile.owner];
    if (!rows?.length) continue;
    profile.territoryRelease = id;
    profile.territory = rows;
  }
}

export function civilizationPages(onSeasonFive,onSeasonSix) {
  const albums = [];
  return {
    name: 'civilization-history',
    extendsPage(page) {
      const {scenes, exclude, title} = page.frontmatter;
      if (page.path.startsWith('/albums/') && !exclude && scenes?.length) {
        albums.push({path: page.path, title, scenes});
      }
    },
    async onInitialized(app) {
      const add = async (path, title, description, data = {}) => {
        app.pages.push(await createPage(app, { path, frontmatter: {
          layout: 'Civilizations', exclude: true, sidebar: false, title, description, ...data,
        }}));
      };
      const icons = {};
      const lazy = { spotlightStats: [], spotlightCivs: [] };
      async function publishDataset(kind, season, rows) {
        const module = kind + '-' + season + '.js';
        await app.writeTemp(module, 'export default ' + JSON.stringify(rows) + '\n');
        lazy[kind].push(JSON.stringify(season) + ': () => import("./' + module + '")');
      }
      for (const edition of editions.filter(e => e.competitors?.length)) {
        const profiles = buildHistories(edition, albums);
        const emblems = edition.id === 's5' ? seasonFiveEmblems() : new Map();
        if (edition.id === 's6') onSeasonSix?.(profiles);
        if (edition.id === 's5') {
          onSeasonFive?.(profiles);
          attachTerritory(profiles);
        }
        const roster = profiles.map(profile => {
          profile.emblem = emblems.get(normalizeName(profile.name)) || null;
          if (profile.emblem) icons[profile.path] = profile.emblem;
          return { name: profile.name, path: profile.path, count: profile.episodeCount, emblem: profile.emblem };
        });
        if (new Set(roster.map(item => item.path)).size !== roster.length) throw new Error('Duplicate history path in ' + edition.id);
        // Keep chart data and scene membership separate so browsing highlights
        // never needs to load all civilization pages, charts, or other seasons.
        await publishDataset('spotlightStats', edition.id, profiles.map(
          ({ name, path, owner, emblem, ranks, territory, territoryRelease }) =>
            ({ name, path, owner, emblem, ranks, territory, territoryRelease })));
        await publishDataset('spotlightCivs', edition.id, profiles.map(({ name, ranks, appearances }) => ({
          name, rankings: ranks.map(rank => rank.to),
          appearances: appearances.map(({ path, scenes }) => ({ path, scenes: scenes.map(s => s.number) })),
        })));
        const season = edition.navLabel;
        if (edition.id === activeEditionId) {
          await add('/civilizations/', 'Civilization Histories',
            'Find civilizations, leaders, episode mentions and rankings from Civ Battle Royale.', { seasonId: edition.id, roster });
        }
        await add('/civilizations/' + edition.id + '/', season + ', Civilization Histories',
          'Browse all ' + roster.length + ' civilizations and their histories in ' + season + '.', { seasonId: edition.id, roster });
        for (const profile of profiles) {
          await add(profile.path, profile.name + ', ' + season,
            'Follow ' + profile.name + ' under ' + profile.leader + ' through ' + season + '. Browse the episodes and scenes that mention this civilization.',
            { seasonId: edition.id, profile });
        }
      }
      // Quick Jump needs only the atlas coordinates, never the complete histories.
      await app.writeTemp('quickJumpEmblems.js', 'export default ' + JSON.stringify(icons) + '\n');
      for (const [kind, loaders] of Object.entries(lazy)) {
        await app.writeTemp(kind + '.js', 'export default {' + loaders.join(',\n') + '}\n');
      }
      albums.length = 0;
    },
  };
}
