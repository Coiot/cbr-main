// This module is loaded only by the Season 5 trial on a development loopback origin.
import { completeRanking, trialWeeks } from '../../../../shared/seasonVoting.mjs';
import { regions } from './s5TrialSamples.js';
export { regions };
export const ballotKey = id => 'cbr.voting.s5-trial.v1.' + id;

export const weeks = trialWeeks.map((group, i) => ({ week_number:i+1, name:group.name, active:i===0 }));
export const weekKey = week => 'cbr.voting.s5-trial.cast.' + week;
const regionWeek = region => trialWeeks.findIndex(group => group.numbers.includes(region.number)) + 1;
export const revisionKey = region => weekKey(regionWeek(region));

function readCast(week) {
  const stored = JSON.parse(localStorage.getItem(weekKey(week)));
  if (!stored) return null;
  return stored.rankings ? stored : { rankings:stored, submitted_at:null };
}
export function weekReceipt(week) {
  const cast = readCast(week);
  return cast ? { week_number:week, submitted_at:cast.submitted_at } : null;
}
export function readRanking(region) {
  const cast = readCast(regionWeek(region));
  if (cast) return cast.rankings[region.id];
  let ranking;
  try { ranking = JSON.parse(localStorage.getItem(ballotKey(region.id))); } catch { return undefined; }
  if (!Array.isArray(ranking)) ranking = ranking?.ranking;
  return Array.isArray(ranking) ? ranking : undefined;
}
export function cast(week, rankings) {
  if (localStorage.getItem(weekKey(week))) throw Object.assign(new Error('Ballot already cast.'), { code:'23505' });
  const group = regions.filter(region => regionWeek(region) === week);
  if (!group.length || Object.keys(rankings).length !== group.length || !group.every(region => {
    const choice = rankings[region.id];
    return Array.isArray(choice) && (choice.length === 0 || completeRanking(region, choice));
  })) throw new Error('Incomplete ballot.');
  const submitted_at = new Date().toISOString();
  localStorage.setItem(weekKey(week), JSON.stringify({ rankings, submitted_at }));
  return submitted_at;
}
export function results(region) {
  const ballots = [];
  const ranking = readRanking(region);
  if (completeRanking(region, ranking)) ballots.push({ ranking, weight:1 });
  return { samples:0, ballots };
}

export const releaseKey = id => 'cbr.voting.reveal.v1.' + id;
function storedRelease(id) {
  const stored = JSON.parse(localStorage.getItem(releaseKey(id)));
  return stored?.replay ? stored : { replay:stored };
}
export const releasedReplay = id => storedRelease(id).replay;
const sourceRevision = region => localStorage.getItem(revisionKey(region)) ?? localStorage.getItem(ballotKey(region.id));
export function weekStatus(week) {
  const entries = regions.filter(region => region.week_number === week);
  return {
    submissions:localStorage.getItem(weekKey(week)) ? 1 : 0,
    regions:Object.fromEntries(entries.map(region => {
      const { replay, sourceRevision:publishedRevision, releasedAt } = storedRelease(region.id);
      return [region.id, { revision:sourceRevision(region), releasedAt,
        sourceRevision:publishedRevision, published:!!replay }];
    })),
  };
}
export function revealSource(region) {
  const tally = results(region);
  const cast = localStorage.getItem(revisionKey(region));
  const revision = sourceRevision(region);
  let arrivals;
  try { arrivals = JSON.parse(revision)?.arrivals; } catch { /* Earlier drafts have no history. */ }
  return { ...tally, sampleFirst:{}, arrivals:cast && tally.ballots.length ? [[null, readRanking(region)[0]]] : arrivals ?? [], revision };
}
export function release(region, revision, replay) {
  if (revision !== sourceRevision(region)) throw new Error('Voting changed. Refresh the preview before releasing.');
  localStorage.setItem(releaseKey(region.id), JSON.stringify({ replay, releasedAt:new Date().toISOString(), sourceRevision:revision }));
}
