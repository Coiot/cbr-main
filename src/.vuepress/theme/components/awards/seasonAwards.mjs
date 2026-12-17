import { communityPicks } from './communityPicks.mjs';
import { aliases, historyPath, normalizeName } from '../../../data/historyLinks.mjs';
import { pollMoments } from './pollMoments.mjs';
import { MOODS } from '../spotlight/spotlightModel.mjs';

export const awardsPath = '/awards/s5/';
export const manualClosingDate = '2026-12-30';

export function formatAwardsDeadline(closesAt) {
  if (!closesAt) return new Date(manualClosingDate).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', timeZone: 'UTC',
  });
  return new Date(closesAt).toLocaleString(undefined, {
    month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
}

const sections = {
  'Fan favourites': [
    ['champion', 'People’s Champion', 'Who had you cheering every time their colours appeared on the map?'],
    ['underdog', 'Best Underdog', 'Who made the Power Rankers eat their words?'],
    ['comeback', 'Comeback of the Season', 'Who came roaring back after you’d written them off?'],
    ['farewell', 'Gone Too Soon', 'Whose story needed just a few more turns?'],
    ['encore', 'The Encore Award', 'Which civilization would you most like to see return in a future season?'],
  ],
  'On the cylinder': [
    ['admiral', 'Ruler of the Waves', 'Who made an ocean feel like their own private lake?'],
    ['builder', 'Wonder Hoarder', 'Whose skyline would you most like to visit?'],
    ['defence', 'The Immovable Object', 'Which civilization turned a desperate defence into a work of art?'],
    ['diplomat', 'Silver Tongue', 'Who talked their way out of trouble or into someone else’s cities?'],
    ['rivalry', 'Rivalry of the Season', 'Which two civilizations gave us the most entertaining rivalry?', 'rivalry'],
  ],
  'Moments & memes': [
    ['villain', 'Best Villain', 'Who did you love to root against?'],
    ['borders', 'Cartographer’s Nightmare', 'Whose borders made Urho Kekkonen proud?'],
    ['blunder', 'What Was the Plan?', 'Who made a decision so baffling you had to read the slide twice?'],
    ['meme', 'Meme Machine', 'Who gave the community the best running joke?'],
    ['moment', 'Favourite Moment', 'Which moment from NopeCopter’s popularity polls do you still think about?', 'moment'],
  ],
  'Stories & episodes': [
    ['microphone', 'Golden Microphone', 'Which narrator or guest duo made the cylinder come alive?', 'voice'],
    ['laughs', 'Funniest Episode', 'Which episode made you laugh out loud?', 'episode'],
    ['cliffhanger', 'Cruellest Cliffhanger', 'Which ending made a week feel like a thousand turns?', 'episode'],
    ['story', 'Best Storyline', 'Which ongoing story kept you coming back every week?', 'story'],
    ['episode', 'Episode of the Season', 'Which episode would you pick for a Season 5 rewatch?', 'episode'],
  ],
};

export const awards = Object.entries(sections).flatMap(([group, categories]) =>
  categories.map(([key, title, prompt, type = 'civ']) => ({ key, title, prompt, type, group }))
).map((award, i) => ({ ...award, number: i + 1 }));

const spotlightMoods = {
  comeback: ['surprises', 'hype'],
  farewell: ['rip', 'tears'],
  rivalry: ['popcorn', 'fire'],
  blunder: ['facepalms', 'funny'],
  meme: ['funny'],
  moment: ['favourites', 'clap'],
  laughs: ['funny'],
  cliffhanger: ['stress', 'surprises'],
};

export function spotlightLinksForAward(key) {
  return (spotlightMoods[key] || []).map(id => {
    const { emoji, label } = MOODS.find(item => item.key === id);
    return {
      emoji, label,
      to: { path: '/spotlight/', query: { season: 's5', mood: id, sort: 'popular' } },
    };
  });
}

const slug = text => normalizeName(text).replaceAll(' ', '-');
const sortName = name => name.trim().replace(/^the\s+/i, '');
const alphabetical = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
export const byName = (a, b) => alphabetical.compare(sortName(a.name), sortName(b.name));

// Persist the exact published roster when voting opens. New builds cannot
// accidentally shift vote IDs, add nominees mid-vote or lose a winning byline.
export function buildCatalog(competitors, episodes, emblems) {
  const civ = {}, episode = {}, voice = {};
  for (const { name, leader } of competitors) {
    civ[slug(name)] = { name, leader, icon: emblems[historyPath('s5', name)] };
  }
  const narrators = new Map();
  for (const { path, frontmatter } of episodes) {
    const number = path.match(/^\/albums\/s5\/Episode(\d+)\/$/i)?.[1];
    if (!number || frontmatter.exclude) continue;
    const name = frontmatter.narrated_by?.trim();
    episode['ep-' + number] = { name: frontmatter.title, leader: name || 'Episode ' + number };
    if (!name) continue;
    if (!narrators.has(name)) narrators.set(name, []);
    narrators.get(name).push(Number(number));
  }
  for (const [name, numbers] of narrators) {
    numbers.sort((a, b) => a - b);
    voice['voice-' + numbers[0]] = { name, leader: (numbers.length > 1 ? 'Episodes ' : 'Episode ') + numbers.join(', ') };
  }
  return { types: Object.fromEntries(awards.map(a => [a.key, a.type])), nominees: { civ, episode, voice, moment: pollMoments(civ), ...communityPicks(civ) } };
}

export function catalogReady(catalog) {
  const { civ, episode, voice, moment, story, rivalry } = catalog.nominees;
  return Object.keys(civ).length === 61 && Object.values(civ).every(c => c.name && c.leader && c.icon?.length === 2)
    && Object.keys(episode).length > 0 && Object.keys(voice).length > 0
    && [moment, story, rivalry].every(entries => Object.keys(entries || {}).length > 0
      && Object.values(entries).every(m => m.participants.length && m.participants.every(c => c?.icon)))
    && Object.values(rivalry).every(m => m.participants.length === 2 && m.participants[0].name !== m.participants[1].name);
}

export function nominees(catalog, type) {
  return Object.entries(catalog.nominees[type]).map(([key, row]) => ({ ...row, key, ...(type === 'rivalry' && { versus: true }) })).sort(byName);
}

export function resultRows(award, catalog, totals) {
  const entries = catalog.nominees[award.type];
  return (totals.categories[award.key] || []).map(row => ({ ...row, ...entries[row.candidate] }))
    .sort((a, b) => a.place - b.place || byName(a, b));
}

export function availableChoices(list, ranked, search) {
  // Typing Ma’in should exclude “main character” and “mainland”. Omitted apostrophes stay optional.
  const apostrophe = /[’‘ʼ']/;
  const clean = apostrophe.test(search)
    ? text => text.split(apostrophe).map(normalizeName).join("'")
    : normalizeName;
  const term = clean(search);
  const terms = term.split(' ').filter(word => word !== 'vs');
  const result = [];
  list.forEach(({ versus, name, leader, participants }, i) => {
    if (ranked.includes(i + 1)) return;
    const fields = [name, leader, ...(participants || []).flatMap(c => [c.name, c.leader, ...(aliases.s5[c.name] || [])])];
    const text = clean(fields.join(' '));
    if (versus ? terms.every(word => text.includes(word)) : text.includes(term)) result.push(i + 1);
  });
  return result;
}

export const sameRanking = (a, b) => a.length === b.length && a.every((key, i) => key === b[i]);
export const nextUnvoted = (index, saved) => {
  for (let i = 1; i < awards.length; i++) {
    const next = (index + i) % awards.length;
    if (!saved[awards[next].key]?.length) return next;
  }
  return -1;
};
