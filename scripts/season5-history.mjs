import { editionsById } from '../src/.vuepress/data/editions.js';
import { aliases } from '../src/.vuepress/data/historyLinks.mjs';
import { sceneReference } from '../src/shared/episode.mjs';
import { compileHistoryVocabulary, normalizeHistory } from '../src/.vuepress/theme/components/nav/search/historySearch.mjs';

// These tags group observed wording and alternate names. They never assert
// which civilization performed an action; the source passage supplies that.
const topics = [
  ['capture', 'captured', 'captures', 'took', 'taken', 'seized', 'retakes', 'retook', 'recaptured',
    'flips', 'flipped', 'fell to', 'falls to', 'conquered', 'conquests', 'nabbing'],
  ['elimination', 'eliminations', 'eliminated', 'eliminates', 'eliminate', 'knocked out', 'perished', 'died', 'out of the game'],
  ['revival', 'revived', 'revives', 'liberated', 'liberates', 'liberation', 'restored sovereignty', 'brought back'],
  ['settlement', 'settlements', 'settled', 'settling', 'settles', 'resettled', 'resettle', 'founded', 'founding', 'founds'],
  ['raze', 'razed', 'razing', 'destroyed', 'destroys', 'demolished', 'burned down', 'wiped off the map'],
  ['peace', 'peace deal', 'peace treaty', 'ceasefire', 'made peace', 'signed peace', 'makes peace', 'truce', 'surrendered'],
  ['war', 'went to war', 'declares war', 'declared war', 'war declaration', 'declaration of war', 'dow', 'dows', 'dow’d'],
  ['total war', 'tw', 'tw1', 'tw2', 'tw3', 'tw4', 'tw5', 'the crisis'],
  ['nuclear', 'nuke', 'nuked', 'nuking', 'nukes', 'fallout', 'nuclear weapons', 'nuclear strike', 'atomic bomb'],
  ['wonder', 'wonders', 'world wonder', 'world wonders'],
  ['religion', 'religions', 'founded a religion', 'holy city', 'pantheon', 'reformation', 'religious'],
  ['ideology', 'ideologies', 'autocracy', 'order ideology', 'freedom ideology'],
  ['rankings', 'ranking', 'power ranking', 'power rankings', 'pr'],
  ['roster', 'lineup', 'cast', 'voted roster', 'starting roster'],
  ['city name', 'city names', 'reused city name', 'reused city names', 'renamed', 'name reuse'],
];
const narrationAliases = {
  Aures: ['The Aurès', 'Aurèsian'],
  Anishinaabe: ['Anishinaabeg'],
  Bjarmians: ['Bjarmian'],
  Chono: ['The Chono'],
  'Hanseatic League': ['The Hansa'],
  'New South Wales': ['New South Welsh', 'Rum Bois'],
  'Qara-Khitai': ['Kara Khitai', 'Kara Khitan', 'Qara Khitan', 'Qara-Khitan'],
  Seychelles: ['Seychellois'],
  Teotihuacan: ['Teotihuacano'],
  Tlingit: ['Tlingits'],
};
const cities = [['Ulansuhai Nur', 'Ulunsuhai Nur', 'Ulanshuhai Nur']];

// These are confirmations in the published finale. Predictions in earlier
// narration are intentionally excluded from the season-result shortcut.
const finale = [
  { phrase: 'sydney falls and with that bjarmia is victorious', rank: 2 },
  { phrase: 'the bjarmians are the winners of cbrx season 5', rank: 1 },
];
export const historyVocabulary = [
  ...topics, ...cities,
  ...editionsById.s5.competitors.map(({ name, leader }) =>
    [name, leader, ...(aliases.s5[name] || []), ...(narrationAliases[name] || [])]),
];
const vocabulary = compileHistoryVocabulary(historyVocabulary);
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

function scenePassages(value, episode) {
  const paragraphs = String(value || '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(?:p|div|blockquote|li|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ').replace(/&(?:apos|#39|rsquo);/gi, '’')
    .replace(/&quot;/gi, '"').replace(/&amp;/gi, '&');
  const passages = [];
  for (const paragraph of paragraphs.split(/\n+/)) {
    const text = paragraph.replace(/\s+/g, ' ').trim();
    const segments = [...sentences.segment(text)].map(({ segment }) => segment.trim());
    for (let index = 0; index < segments.length; index++) {
      const current = segments[index];
      const next = segments[index + 1];
      // Include adjacent short sentences for context in the quoted result.
      const passage = next && current.length + next.length < 360 ? `${current} ${next}` : current;
      const words = passage.split(' ');
      for (let offset = 0; offset < words.length; offset += 78) {
        const snippet = words.slice(offset, offset + 78).join(' ');
        const normalized = normalizeHistory(snippet);
        if (!normalized) continue;
        const { tags } = vocabulary.scan(normalized);
        const result = episode === 42 && finale.find(({ phrase }) => normalized.includes(phrase))?.rank;
        passages.push(result ? [snippet, [...tags], result] : [snippet, [...tags]]);
      }
    }
  }
  return passages;
}

export function historyAlbum(metadata, episode, scenes) {
  return { ...metadata, scenes: scenes.map((scene, index) => ({
    ...sceneReference(scene, index),
    history: scene.supporter_credits ? [] : scenePassages(scene.narration, episode),
  })) };
}
