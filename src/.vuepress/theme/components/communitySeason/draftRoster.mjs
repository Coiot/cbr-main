import { episodes, field, living, prLink } from './seasonData.mjs';
import { episodeScore, phase, rosterCost, rosterFor } from './seasonGame.mjs';

// PR 34 and 35 both count down to first place on scene 42.
// Only expose scouting information published before this draft.
export function scoutBoard(index, prior, form) {
  const alive = living(index);
  return field.filter(c => alive.includes(c.name) || prior.includes(c.name)).map(c => ({
    name:c.name, leader:c.leader, region:c.region, slot:c.slot, cost:c.cost,
    eliminated:!alive.includes(c.name), score:form[c.name],
    rank:c.ranks[index], move:(index ? c.ranks[index - 1] : c.previousRank) - c.ranks[index],
    report:prLink(episodes[index].number - 1) + '#scene-' + (43 - c.ranks[index]),
  }));
}

// Keep a pick available only when it leaves a path to a legal three-civ team.
// A returning player may need to reserve more than two credits for a former pick.
export function draftOptions(index, prior, picks) {
  const options = [...new Set([...living(index), ...prior])].filter(name => !picks.includes(name));
  const teams = [];
  function complete(team, start) {
    if (rosterCost(team) > 12) return;
    if (prior.length && team.filter(name => !prior.includes(name)).length > 1) return;
    if (team.length === 3) {
      teams.push(team);
      return;
    }
    for (let i = start; i < options.length; i++) complete([...team, options[i]], i + 1);
  }
  complete(picks, 0);
  return teams;
}

// The same scorer drives the complete results and the next week's form.
export function draftResults(index, stage) {
  const player = { entries:{ [index]:{ roster:living(index) } } };
  const { roster } = episodeScore(player,index,stage);
  return roster.sort((a,b) => b.total - a.total || a.name.localeCompare(b.name));
}

// Ask the game scorer for the same point breakdown the reader saw last week.
// Only the previous episode can affect the draft board.
export function draftForm(index, stage) {
  if (index < 1 || phase(stage, index - 1) !== 'closed') return {};
  return Object.fromEntries(draftResults(index - 1,stage).map(row => [row.name, row.total]));
}

// Keep the reader's manual picks. Compare legal completions using only the
// published rankings and, if available, the preceding episode's fantasy scores.
export function recommendTeam(teams, index, form) {
  const rank = name => field.find(c => c.name === name).ranks[index];
  function preference(team) {
    return team.reduce((sum,name) => ({
      score:sum.score + (form[name] ?? 0),
      rank:sum.rank + rank(name),
    }), { score:0, rank:0 });
  }
  return teams.map(team => ({ team, ...preference(team) }))
    .sort((a,b) => b.score - a.score || a.rank - b.rank)[0]?.team;
}

export function swapImpact(player, index, stage) {
  if (index < 1 || !['closed','ballot'].includes(phase(stage,index))) return null;
  const prior = rosterFor(player,index - 1);
  const { roster } = episodeScore(player,index,stage);
  const added = roster.find(c => !prior.includes(c.name));
  const removed = prior.find(name => !roster.some(row => row.name === name));
  if (!added || !removed) return null;
  // Compare the transfer alone, independently of that week's captain.
  const comparison = { entries:{ [index]:{ roster:[added.name,removed] } } };
  const [incoming,outgoing] = episodeScore(comparison,index,stage).roster;
  return { added:added.name, removed, difference:incoming.total - outgoing.total };
}
