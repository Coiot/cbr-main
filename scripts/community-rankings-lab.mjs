import fs from 'node:fs';
import path from 'node:path';
import { aggregateRankings, validRankingOrder } from '../src/shared/communityRankings.mjs';

function utc(value) {
  const time = Date.parse(value);
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) ||
      !Number.isFinite(time) || new Date(time).toISOString().slice(0, 19) !== value.slice(0, 19)) {
    throw new Error('Expected a UTC ranking deadline');
  }
  return time;
}

// A configured poll uses the server clock, independent of individual replay clocks.
function rankingWindows(fields, schedule, now) {
  if (schedule === undefined) return [...fields.keys()].map(episode =>
    ({ episode, opensAt:null, closesAt:null, status:'open' }));
  if (schedule?.season !== 5 || !Array.isArray(schedule.windows)) throw new Error('Invalid ranking schedule');
  const seen = new Set();
  return schedule.windows.map(window => {
    const { episode } = window;
    const opensAt = utc(window.opensAt), closesAt = utc(window.closesAt);
    if (!fields.has(episode) || seen.has(episode) || closesAt <= opensAt) throw new Error('Invalid ranking window');
    seen.add(episode);
    const status = now < opensAt ? 'pending' : now < closesAt ? 'open' : 'closed';
    return { episode, opensAt, closesAt, status };
  });
}

// One file per season keeps replacements and withdrawals atomic in the local
// dev server. Archive ballots must never become votes in a scheduled poll.
export function communityRankings({ directory, fields, schedule, reader, submission, now, ledger }) {
  const scheduled = schedule !== undefined;
  const windows = rankingWindows(fields, schedule, now).sort((a, b) => a.episode - b.episode);
  const file = path.join(directory, 'rankings', scheduled ? 'polls-s5.json' : 'archive-s5.json');
  const votes = ledger ? ledger.ballots ?? {} : fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  if (!votes || typeof votes !== 'object' || Array.isArray(votes)) throw new Error('Invalid ranking history');

  let accepted = false;
  if (submission !== undefined) {
    const { episode, order } = submission ?? {};
    if (!fields.has(episode) || (order !== null && !validRankingOrder(fields.get(episode), order))) {
      return { code:400, body:{ error:'Invalid ranking ballot' } };
    }
    accepted = windows.some(w => w.episode === episode && w.status === 'open');
    if (accepted) {
      if (order === null) delete votes[episode]?.[reader];
      else (votes[episode] ??= {})[reader] = order;
    }
  }

  const rounds = windows.map(window => {
    const { episode, status } = window;
    const ballots = status === 'pending' ? {} : votes[episode] ?? {};
    if (typeof ballots !== 'object' || Array.isArray(ballots)) throw new Error('Invalid ranking round');
    const entries = Object.values(ballots);
    const rows = scheduled && status !== 'closed' ? [] : aggregateRankings(fields.get(episode), entries);
    return { ...window, count:entries.length, rows, mine:ballots[reader] ?? null };
  });

  if (accepted && ledger) ledger.ballots = votes;
  else if (accepted) {
    fs.mkdirSync(path.dirname(file), { recursive:true, mode:0o700 });
    fs.writeFileSync(file + '.tmp', JSON.stringify(votes), { mode:0o600 });
    fs.renameSync(file + '.tmp', file);
  }
  return { code:submission !== undefined && !accepted ? 409 : 200, body:{ scheduled, rounds } };
}
