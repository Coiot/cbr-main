import fs from 'node:fs';
import path from 'node:path';
import { parseDraftSetup, parseDraftResolution, setupLimit } from '../src/.vuepress/theme/components/market/draftSetup.mjs';

const day = 86_400_000;
function instant(value) {
  if (value == null) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time) || !value.endsWith('Z')) throw new Error('Expected a UTC release time');
  return time;
}

// Only explicit release events open questions and show answers. A schedule
// sets the deadline even if an episode is delayed or a draft arrives early.
export function readerWindow(schedule, read, now) {
  const { season, episodes } = schedule;
  if (schedule.status !== 'draft' || !Number.isSafeInteger(season) || !Array.isArray(episodes))
    throw new Error('Invalid local Exchange schedule');
  let current = null, previous = null, refreshAt = Infinity;
  const history = [];
  for (const [i, opening] of episodes.entries()) {
    const next = episodes[i+1];
    if (!opening.setup || !next) continue;
    const start = instant(opening.releasedAt);
    if (start == null) continue;
    if (now < start) { refreshAt = Math.min(refreshAt, start); continue; }
    const release = instant(next.releasedAt);
    const planned = instant(next.scheduledAt);
    const gap = Number(next.episode) - Number(opening.episode);
    if (!(gap > 0 && gap <= 1) || (release != null && release <= start))
      throw new Error('Invalid episode sequence');
    const setup = parseDraftSetup(read(opening.setup));
    if (setup.season !== season || setup.episode !== opening.episode)
      throw new Error('Wrong opening episode');
    if (setup.review !== 'reviewed') continue;
    const cutoff = Math.floor(Math.min(planned ?? Infinity, release ?? Infinity) / day) * day;
    const round = {
      key: [season, setup.episode, setup.approvalSha256].join('-'),
      episode: setup.episode, target: next.episode, cutoff: Number.isFinite(cutoff) ? cutoff : null,
      markets: setup.markets.map(m => ({ ...m, topic: opening.topics?.[m.number] || 'Question ' + m.number })),
      open: Number.isFinite(cutoff) && now < cutoff, results: null,
    };
    if (release != null && release <= now) {
      // Don't read an outcome file before the matching episode has released.
      if (next.resolution) {
        const resolution = parseDraftResolution(read(next.resolution), setup);
        if (resolution.episode !== next.episode) throw new Error('Wrong result episode');
        round.results = resolution.results;
      }
      if (previous) history.push(previous);
      previous = round;
    } else {
      if (round.open) refreshAt = Math.min(refreshAt, cutoff);
      if (release != null) refreshAt = Math.min(refreshAt, release);
      current = round;
    }
  }
  return { status:'draft', season, current, previous, history:history.reverse(), refreshIn: Math.min(30_000, refreshAt-now) };
}

export function acceptPick(round, pick) {
  return !!round?.open && round.key === pick?.key && ['Yes','No'].includes(pick.side)
    && round.markets.some(m => m.number === pick.number);
}

export function exchangeLab(directory) {
  const read = name => {
    if (!/^[a-zA-Z0-9_-]+\.json$/.test(name)) throw new Error('Invalid local file');
    const file = path.join(directory, name);
    if (fs.statSync(file).size > setupLimit) throw new Error('Oversize local file');
    return fs.readFileSync(file, 'utf8');
  };
  return {
    name: 'local-exchange',
    apply: 'serve',
    configResolved(config) {
      config.server.fs.deny.push('**/.tools/exchange/**');
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (!pathname.startsWith('/labs/prediction-market/')) return next();
        const host = req.headers.host || '';
        if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)
          || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
          res.writeHead(404).end(); return;
        }
        if (pathname !== '/labs/prediction-market/reader.json') return next();
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json');
        const id = req.headers['x-exchange-reader'];
        if (!/^[0-9a-f-]{36}$/.test(id || '') || !['GET','POST'].includes(req.method)
          || (req.headers.origin && req.headers.origin !== 'http://' + host && req.headers.origin !== 'https://' + host)) {
          res.writeHead(403).end(); return;
        }
        try {
          const saving = req.method === 'POST';
          let body = '';
          if (saving) {
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 1024) { res.writeHead(413).end(); return; }
            }
          }
          if (!fs.existsSync(path.join(directory,'schedule.json'))) { res.writeHead(204).end(); return; }
          const schedule = JSON.parse(read('schedule.json'));
          const state = readerWindow(schedule, read, Date.now());
          const pick = saving ? JSON.parse(body) : null;
          const accepted = saving && acceptPick(state.current, pick);
          for (const round of [state.current, state.previous, ...state.history]) {
            if (!round) continue;
            const file = path.join(directory, 'picks', id + '-' + round.key + '.json');
            round.picks = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
            if (accepted && round === state.current) {
              round.picks[pick.number] = pick.side;
              fs.mkdirSync(path.dirname(file), { recursive:true, mode:0o700 });
              fs.writeFileSync(file + '.tmp', JSON.stringify(round.picks), { mode:0o600 });
              fs.renameSync(file + '.tmp', file);
            }
          }
          res.writeHead(saving && !accepted ? 409 : 200).end(JSON.stringify(state));
        } catch (error) {
          server.config.logger.warn('Local Exchange unavailable: ' + error.message);
          res.writeHead(503).end();
        }
      });
    },
  };
}
