import { episodes, living, polls } from '../communitySeason/seasonData.mjs';
import { ballotRecord, draftDay, episodeScore, getEntry, milestones, phase, rosterFor, stageAt, timeAt } from '../communitySeason/seasonGame.mjs';
import { awardStages, finale, marketPath, readLocation, weekLocation } from '../communitySeason/week.mjs';
import { closer, gapLabel, rankingHistory } from '../labs/rankingRecord.mjs';
import { marketRecord, roundProfit, signedCredits } from './readerApi.mjs';

const marketLink = view => marketPath + '?view=' + view;
const rankLink = (episode,view,replay) => ({
  path:'/labs/my-power-rankings/', query:{episode,view,replay:replay ? '1' : undefined},
});
const signed = n => (n > 0 ? '+' : '') + n;

// Keep the same question after a pick so it can be reviewed or changed in place.
// The live schedule and local replay have separate deadlines and settlement.
function markets(week, slate, trade, offline) {
  const { current, previous, season } = slate;
  const question = !offline && current?.open && current.markets[0];
  if (question) {
    week.pick = {
      key:current.key, episode:current.target, season, number:question.number,
      deadline:current.cutoff, canTrade:!!question.trade, question:question.question, topic:question.topic,
      pick:current.picks?.[question.number], to:marketLink('markets') + '#question-' + question.number,
    };
  } else if (trade.featured) {
    week.pick = {
      ...trade.featured, episode:trade.episode, season:5, local:true,
      to:marketLink('trading') + '&market=' + encodeURIComponent(trade.featured.id) + '&replay=' + trade.featured.replay,
    };
  }
  if (!offline && current && !current.open) week.locked = current.target;
  if (previous && !previous.results) week.pending = previous.target;
  const settled = [previous,...(slate.history || [])].find(r => r?.results);
  if (settled) {
    const { played, correct, voids } = marketRecord({previous:settled});
    const net = roundProfit(settled);
    const profit = net == null ? '' : signedCredits(net);
    const picks = played ? 'Correct picks' + (voids ? ', ' + voids + ' void' : '') : voids ? 'No scored picks' : '';
    if (played || voids || profit) week.scores.push({
      id:'markets', title:picks ? 'Predictions' : 'Markets', season, episode:settled.target,
      value:played ? correct + '/' + played : voids ? 'Void' : profit,
      detail:picks ? [picks,profit].filter(Boolean).join(', ') : 'Net credits',
      to:marketLink('results') + '&episode=' + encodeURIComponent(settled.target),
    });
  }
  if (trade.picksPlayed || trade.profit != null) {
    const profit = trade.profit == null ? '' : signed(trade.profit) + ' credits';
    week.scores.push({
      id:'trading', title:'Replay markets', episode:trade.lastEpisode,
      value:trade.picksPlayed ? trade.picksCorrect + '/' + trade.picksPlayed : profit,
      detail:trade.picksPlayed ? ['Correct picks',profit].filter(Boolean).join(', ') : 'Net credits',
      to:marketLink('trading') + '&section=payouts',
    });
  }
}

function replay(week,season,reader) {
  const { stage } = week;
  const player = season?.players[reader];
  const i = readLocation({},stage).active, episode = episodes[i].number;
  const status = phase(stage,i);
  const team = player ? rosterFor(player,i) : [];
  const entry = getEntry(player,i);
  week.profile = player ? {name:player.name,favorite:player.favorite} : null;
  week.episode = episode;
  week.index = i;
  if (season && stage < milestones.length) week.deadline = timeAt(season,stage) - season.offset;
  if (finale(stage)) {
    week.finale = { label:awardStages[stage - 4], awards:weekLocation('Awards',i), recap:weekLocation('Recap',i) };
  } else if (status === 'ballot') {
    const [question] = polls(i);
    week.vote = { index:i, saved:!!entry.ballot[question.key], to:weekLocation('Weekly Ballot',i) };
  }
  // Saving three civilizations is the only way to enroll. Everyone can
  // follow an episode's fantasy scores while the weekly vote is open.
  const draft = weekLocation('Fantasy Draft',i);
  if (team.length) {
    const eliminated = team.filter(name => !living(i).includes(name));
    const prior = i ? rosterFor(player,i-1) : [];
    week.fantasy = {
      team, captain:entry.captain, to:draft, returning:!!prior.length,
      swapped:!!prior.length && team.some(name => !prior.includes(name)),
      detail:status === 'closed' ? 'Season standings' : status === 'ballot' ? 'Episode points are in'
        : eliminated.length ? 'An eliminated civilization can be swapped out'
        : entry.captain ? entry.captain + ', Captain ×2'
        : entry.roster ? 'Team saved, Pick a captain' : 'Team carried over, Pick a captain',
    };
  } else if (status === 'picks') week.join = draft;
  else week.followDraft = draft;
  const last = episodes.findLastIndex((_,index) => phase(stage,index) === 'closed');
  if (!player || last < 0) return;
  const number = episodes[last].number;
  const ballot = ballotRecord(season,reader,last,stage);
  const [{key,label}] = polls(last);
  const winners = ballot.winners[key];
  const selected = getEntry(player,last).ballot[key];
  if (winners.length) week.winner = { episode:number, names:winners, label, to:weekLocation('Weekly Ballot',last) };
  if (ballot.votes) week.scores.push({
    id:'ballot', title:label, episode:number, value:selected, civ:selected,
    detail:ballot.impact[key] || (ballot.matches ? 'You picked a winner' : 'Winner, ' + winners.join(' & ')),
    to:weekLocation('Weekly Ballot',last),
  });
  const { fantasy, roster } = episodeScore(player,last,stage);
  if (roster.length) {
    const captain = roster.find(p => p.captain);
    week.scores.push({
      id:'fantasy', title:'Fantasy Draft', episode:number, value:fantasy + ' pts',
      detail:captain ? 'Captain ' + captain.name + ', ' + signed(captain.total) : 'Team total',
      civ:captain?.name, to:weekLocation('Fantasy Draft',last),
    });
  }
}

// Only consecutive, scored comparisons count toward a run. A tie, skipped
// week or single-reader ballot breaks it.
export function rankingStory(history, episode) {
  const index = history.findIndex(row => row.episode === episode);
  const row = history[index];
  if (!row?.result) return null;
  const { community, official, rows } = row.result;
  const match = closer(row.result);
  let run = 0;
  if (match && match !== 'Tie') {
    while (history[index+run]?.episode === episode-run && closer(history[index+run].result) === match) run++;
  }
  const biggest = rows.reduce((a,b) => Math.abs(a.officialGap) >= Math.abs(b.officialGap) ? a : b);
  return {
    episode, to:row.to, match, run,
    community:gapLabel(community?.average), official:gapLabel(official.average),
    biggest:biggest.officialGap ? biggest.name : null, gap:biggest.officialGap,
  };
}

function rankings(week,votes,official,drafts) {
  const start = episodes[0].number - 1;
  const closed = start + Math.min(episodes.length,Math.floor(week.stage / 2));
  const released = start + Math.min(episodes.length,Math.ceil(week.stage / 2));
  const scheduled = votes?.scheduled;
  const open = scheduled ? votes.rounds.findLast(r => r.status === 'open')
    : votes?.rounds.find(r => r.episode === released);
  const last = scheduled ? votes.rounds.findLast(r => r.status === 'closed')
    : votes?.rounds.find(r => r.episode === closed);
  const target = open?.episode ?? last?.episode ?? released;
  const local = !scheduled && target > start;
  const editing = scheduled ? !!open : !!week.vote;
  week.rankings = {
    episode:target, submitted:!!open?.mine, editing, deadline:open?.closesAt || (week.vote && !scheduled ? week.deadline : null),
    to:rankLink(target,editing ? 'resume' : 'community',local),
  };
  if (!last || week.concealed) return;
  const episode = last.episode;
  const leaders = last.rows.filter(r => r.rank === 1);
  const positions = official?.get(episode);
  const ranker = positions?.[0]?.name;
  if (leaders.length || ranker) week.community = {
    episode,count:last.count, podium:positions?.slice(0,3).map(r => r.name), leader:leaders[0]?.name, ties:Math.max(0,leaders.length-1), official:ranker,
    to:rankLink(episode,'community',!scheduled && episode > start),
  };
  if (official) week.story = rankingStory(rankingHistory(official,votes,drafts,week.stage),episode);
}

export function exchangeWeek({ slate = {}, offline = false, season = null, reader = 'reader', damaged = false,
  votes = null, official, drafts = {}, trade = {}, now = Date.now(), concealed = false } = {}) {
  const week = { scores:[], stage:season ? stageAt(season,now) : 0, damaged, concealed };
  markets(week,slate,trade,offline);
  if (!damaged) replay(week,season,reader);
  rankings(week,votes,official,drafts);
  // Schedule the next transition even when there is no ranking comparison.
  const window = week.index && phase(week.stage,week.index) === 'picks' && draftDay(season,week.index);
  const beforeDraft = window && now + season.offset < window.start;
  const draftToday = window && !beforeDraft && now + season.offset < window.end;
  if (beforeDraft || draftToday) week.nextChange = (beforeDraft ? window.start : window.end) - season.offset;
  if (concealed) {
    week.scores = [];
    delete week.pick;
    delete week.winner;
    delete week.fantasy;
    delete week.join;
    delete week.followDraft;
    delete week.vote;
  }
  // Once awards are final, an open scheduled prediction takes precedence.
  if (concealed) week.feature = 'hidden';
  else if (week.finale && (week.deadline || !week.pick || week.pick.local)) week.feature = 'finale';
  else if (week.vote) week.feature = 'vote';
  else if (beforeDraft && !votes?.scheduled && (week.story || week.community?.leader)) week.feature = 'results';
  else if (draftToday) week.feature = 'fantasy';
  else if (week.pick) week.feature = 'prediction';
  else week.feature = week.community ? 'results' : 'quiet';
  return week;
}
