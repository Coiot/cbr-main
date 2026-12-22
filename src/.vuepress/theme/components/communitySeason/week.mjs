import { episodes, polls } from './seasonData.mjs';
import { getEntry, phase, rosterFor } from './seasonGame.mjs';

export const activities = {
  'Fantasy Draft': { slug: 'fantasy', title: 'Fantasy Draft' },
  'Weekly Ballot': { slug: 'ballot', title: 'Weekly vote' },
  Rankings: { title: 'My Power Rankings' },
  Recap: { slug: 'recap', title: 'Season Recap' },
  Profile: { slug: 'profile', title: 'Reader Profile' },
  Awards: { slug: 'awards', title: 'Community Awards' },
};
export const awardStages = ['Nominations', 'Voting', 'Runoffs', 'Final results'];
export const seasonKey = 'cbr.localCommunitySeason.v1';
// The replay's "Play as" setting follows this tab between Exchange pages.
// An account identity is usable only after auth confirms the current user.
const readerKey = 'cbr.localCommunitySeason.reader.v1';
export function rememberReader(season, id) {
  try { sessionStorage.setItem(readerKey, JSON.stringify({ start:season.start,id })); }
  catch { /* Keep the selection in the current view when storage is blocked. */ }
}

export function activeReader(season, userId, storage) {
  if (!season) return 'reader';
  if (userId) return season.players['account:'+userId] ? 'account:'+userId : 'reader';
  try {
    const saved = JSON.parse((storage ?? sessionStorage).getItem(readerKey));
    if (saved?.start === season.start && season.players[saved.id] &&
        ['mapper','narrator'].includes(saved.id)) return saved.id;
  } catch { /* A new tab or invalid selection uses the default reader. */ }
  return 'reader';
}

export const rankingEpisode = (index,status) => episodes[index].number - (status === 'picks' ? 1 : 0);
export const finale = stage => stage >= episodes.length * 2;
export const marketPath = '/labs/prediction-market/';

export function weekLocation(name, index, status) {
  if (name === 'Rankings') return { path: '/labs/my-power-rankings/', query: {
    episode: rankingEpisode(index,status), replay: status === 'picks' ? undefined : '1',
  } };
  return { path: '/labs/community-season/', query: { episode: episodes[index].number, activity: activities[name]?.slug } };
}

export function readLocation(query, stage) {
  const requested = episodes.findIndex(e => String(e.number) === query.episode);
  const active = Math.min(episodes.length - 1, Math.floor(stage / 2));
  const name = Object.keys(activities).find(key => activities[key].slug && activities[key].slug === query.activity);
  const unavailable = !finale(stage) && ['Recap','Awards'].includes(name);
  const global = ['Recap','Awards','Profile'].includes(name);
  const index = !global && requested >= 0 && requested <= active ? requested : active;
  const current = phase(stage,index) === 'ballot' || query.activity === 'bingo' ? 'Weekly Ballot' : 'Fantasy Draft';
  return { active, index, tab: !name || unavailable ? current : name };
}

export function weekProgress(player, i, stage) {
  const status = phase(stage, i), entry = getEntry(player, i);
  if (status === 'ballot') return entry.ballot[polls(i)[0].key] ? 'Vote saved' : 'Voting open';
  if (status !== 'picks') return 'Final results';
  if (!rosterFor(player,i).length) return 'No roster';
  return (entry.roster ? 'Roster saved' : 'Team carried over') +
    (entry.captain ? ', Captain ' + entry.captain : ', No captain');
}
