import { finale } from './week.mjs';
import { episodes, mapCredits, narrationCredits, polls } from './seasonData.mjs';
import { episodeScore, getEntry, phase, rosterFor } from './seasonGame.mjs';

export const visibilityOptions = [
  ['scores', 'Fantasy scores', 'Show your points and name in the standings. Your roster stays private.'],
  ['history', 'Participation', 'Show when you drafted or voted. Your votes stay private.'],
  ['credits', 'Map and narration credits', 'Link to the tiles and episodes you worked on.'],
];

export function isListed(visible) {
  return visibilityOptions.some(([key]) => visible?.[key] === true);
}

// Scores appear at release. Until the rankings are published they can still change.
function fantasySeason(player, stage, showRoster = false) {
  const scores = [];
  const team = new Map();
  let total = 0, bonus = 0, captains = 0;
  for (const [index, ep] of episodes.entries()) {
    const { roster, fantasy } = episodeScore(player, index, stage);
    if (!roster.length) continue;
    scores.push({ number: ep.number, points: fantasy, pending: phase(stage, index) === 'ballot' });
    total += fantasy;
    for (const row of roster) {
      if (row.captain) {
        captains++;
        bonus += row.total / 2;
      }
      if (!showRoster) continue;
      if (!team.has(row.name)) team.set(row.name, { name: row.name, weeks: {}, total: 0 });
      const civ = team.get(row.name);
      civ.weeks[ep.number] = { points: row.total, captain: !!row.captain };
      civ.total += row.total;
    }
  }
  return { scores, total, captains, bonus, team: [...team.values()].sort((a,b) => b.total - a.total) };
}

function participation(player, stage) {
  return episodes.flatMap((ep, index) => {
    const status = phase(stage, index);
    if (status === 'upcoming') return [];
    const drafted = !!rosterFor(player, index).length;
    const ballot = getEntry(player, index).ballot;
    const questions = status === 'picks' ? [] : polls(index);
    const votes = questions.filter(q => q.options.includes(ballot[q.key])).length;
    return [{ index, number: ep.number, drafted, votes, categories: questions.length }];
  });
}

export function profileSections(state, stage, id, visible) {
  const player = state.players[id];
  const sections = {};
  if (visible.scores === true) sections.stats = fantasySeason(player, stage);
  if (visible.credits === true) {
    sections.tiles = mapCredits.filter(c => c.author === id);
    sections.bylines = narrationCredits.filter(c => c.author === id &&
      episodes.some((ep, i) => ep.number === c.episode && stage > i * 2));
  }
  if (visible.history === true) {
    sections.history = participation(player, stage).filter(row => row.drafted || row.votes);
    sections.voted = stage >= 5 && Boolean(Object.keys(player.awards).length);
  }
  return sections;
}

export function ownProfile(state, stage, id) {
  const sections = profileSections(state, stage, id, { credits: true, history: true });
  return { ...sections, stats: fantasySeason(state.players[id], stage, true) };
}

// Both exports consume only the fields selected for this season card.
export function recapFor(player, stage, include) {
  if (!finale(stage)) return null;
  const card = {
    edition: 'Season 5, Episodes ' + episodes[0].number + '–' + episodes.at(-1).number,
    name: include.identity ? player.name : '',
    favorite: include.identity ? player.favorite : '',
    flair: include.flair ? player.flair : '',
    stats: [],
    team: [],
    episodes: [],
    highlights: [],
  };
  if (include.scores) {
    const draft = fantasySeason(player, stage, include.team);
    if (draft.scores.length) {
      card.stats.push(['Fantasy points', draft.total]);
      if (draft.captains) card.stats.push(['Captain bonus', (draft.bonus > 0 ? '+' : '') + draft.bonus]);
      card.team = draft.team;
      card.episodes = draft.scores.map(s => s.number);
    }
  }
  if (include.ballots) {
    const voted = participation(player, stage).filter(w => w.votes);
    if (voted.length) card.stats.push(['Weekly votes', voted.length + '/' + episodes.length]);
  }
  if (include.highlights) {
    for (const ep of episodes) {
      const event = ep.events.find(([kind]) => kind === 'elimination' || kind === 'wonder');
      if (event) card.highlights.push({
        number: ep.number, civ: event[1], text: event[1] + (event[0] === 'wonder' ? ' built ' : ' eliminated ') + event[2],
      });
    }
  }
  return card;
}

export function recapSummary(card) {
  return ['Civ Battle Royale, ' + card.edition, card.name,
    card.favorite && 'Team ' + card.favorite, card.flair,
    ...card.stats.map(row => row.join(', ')),
    ...card.team.map(row => row.name + ', ' + row.total + ' pts (' + card.episodes.filter(n => row.weeks[n])
      .map(n => 'Ep. ' + n + ', ' + row.weeks[n].points + (row.weeks[n].captain ? ' as captain' : '')).join(', ') + ')'),
    ...card.highlights.map(h => 'Ep. ' + h.number + ', ' + h.text),
  ].filter(Boolean).join('\n');
}
