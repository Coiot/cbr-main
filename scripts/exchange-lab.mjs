import { seasonSource, seasonCalendar, seasonActivity } from './season-six-lab.mjs';
import { accountDatabase, practiceSave, transact } from './exchange-accounts.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { communityRankings } from './community-rankings-lab.mjs';
import { replayWindow, rehearsalWindow } from './market-replay-lab.mjs';
import { scheduledTrading } from './scheduled-trading-lab.mjs';
import { parseDraftSetup, parseDraftResolution, setupLimit } from '../src/.vuepress/theme/components/market/draftSetup.mjs';
import { predictionRecap } from '../src/shared/settledPredictions.mjs';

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
  // An incomplete order must never fall through to a free pick.
  return !!round?.open && round.key === pick?.key && ['Yes','No',null].includes(pick.side)
    && Object.keys(pick).every(field => ['key','number','side'].includes(field))
    && round.markets.some(m => m.number === pick.number);
}

export function exchangeLab(directory, getRankingFields, replayFile = path.resolve(directory, '../../scripts/releases/season5-markets.json'), database = accountDatabase(directory), getSources) {
  const frontsFile = path.join(path.dirname(replayFile), 'season5-fronts.json');
  const mapFile = path.join(path.dirname(replayFile), 'season5-map.json');
  const endgameFile = path.join(path.dirname(replayFile), 'season5-endgame.json');
  const weeklyFile = path.join(path.dirname(replayFile), 'season5-weekly.json');
  const read = (name, folder = directory) => {
    if (!/^[a-zA-Z0-9_-]+\.json$/.test(name)) throw new Error('Invalid local file');
    const file = path.join(folder, name);
    if (fs.statSync(file).size > setupLimit) throw new Error('Oversize local file');
    return fs.readFileSync(file, 'utf8');
  };
  function scheduledWindow(now) {
    // Isolate Inbox picks and prices from the manual rehearsal, even if both
    // schedules happen to use the same approved questions.
    const inbox = path.join(directory, 'inbox');
    const staged = fs.existsSync(path.join(inbox, 'schedule.json'));
    const folder = staged ? inbox : directory;
    if (!fs.existsSync(path.join(folder,'schedule.json'))) return null;
    const schedule = JSON.parse(read('schedule.json', folder));
    const state = readerWindow(schedule, name => read(name,folder), now);
    if (staged) {
      for (const round of [state.current, state.previous, ...state.history])
        if (round) round.key = 'inbox-' + round.key;
    }
    return { state, folder };
  }
  return {
    name: 'local-exchange',
    apply: 'serve',
    configResolved(config) {
      config.server.fs.deny.push('**/.env.supporters', '**/scripts/exchange-accounts.mjs', '**/scripts/season-six-lab.mjs', '**/.tools/exchange/**', '**/scripts/releases/season5-markets.json',
        '**/scripts/releases/season5-weekly.json', '**/scripts/releases/season5-three.json',
        '**/scripts/releases/season5-fronts.json', '**/scripts/releases/season5-fantasy-opening.json',
        '**/scripts/releases/season5-active.json', '**/scripts/releases/season5-map.json', '**/scripts/releases/season5-ownership.json',
        '**/scripts/releases/season5-endgame.json', '**/scripts/releases/season5-observations.json');
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        // Keep all three previews and their UI modules on loopback, even
        // when the rest of the development site is shared on the LAN.
        const preview = /^\/labs(?:\/|$)/.test(pathname) ||
          /\/(?:shared\/seasonSixDraft\.mjs$|components\/(?:labs|communitySeason|market)\/|layout\/(?:SeasonSix|ReaderLab|MyPowerRankings|CommunitySeason|ExchangeReader|PredictionMarket)\.vue$)/.test(pathname);
        if (!preview) return next();
        const host = req.headers.host || '';
        if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)
          || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
          res.writeHead(404).end(); return;
        }
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        const rankings = pathname === '/labs/prediction-market/rankings.json';
        const replay = pathname === '/labs/prediction-market/replay.json';
        const practice = pathname === '/labs/prediction-market/account.json';
        const activities = pathname === '/labs/prediction-market/season-six.json';
        const recap = pathname === '/labs/prediction-market/recap.json';
        if (!recap && !activities && !practice && !replay && !rankings && pathname !== '/labs/prediction-market/reader.json') return next();
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json');
        const authorization = req.headers.authorization;
        const claimed = req.headers['x-exchange-reader'];
        if ((!authorization && (recap || practice || !/^[0-9a-f-]{36}$/.test(claimed || ''))) || !['GET','POST'].includes(req.method)
          || (req.headers.origin && req.headers.origin !== 'http://' + host && req.headers.origin !== 'https://' + host)) {
          res.writeHead(403).end(); return;
        }
        try {
          const account = authorization ? await database.verify(authorization) : null;
          if (authorization && (!account || claimed !== account)) { res.writeHead(401).end(); return; }
          const id = account ?? claimed;
          if (recap) {
            if (req.method !== 'POST' || req.url !== pathname) { res.writeHead(400).end(); return; }
            // Only the reviewed Inbox schedule feeds a supporter recap. Practice never does.
            if (!fs.existsSync(path.join(directory,'inbox','schedule.json'))) { res.writeHead(204).end(); return; }
            const now = Date.now(), scheduled = scheduledWindow(now);
            if (!scheduled || scheduled.folder === directory) { res.writeHead(204).end(); return; }
            const { state } = scheduled;
            const { data } = await database.load(['markets', state.season, 'inbox'].join(':'), null);
            const record = predictionRecap(state, data.picks?.[id]);
            if (!record) { res.writeHead(204).end(); return; }
            const saved = await database.savePredictionRecap(id, record, new Date(now).toISOString());
            res.writeHead(200).end(JSON.stringify(saved));
            return;
          }
          const saving = req.method === 'POST';
          let submission;
          if (saving) {
            const limit = practice ? 256 * 1024 : activities ? 16384 : rankings ? 8192 : 1024;
            let body = '';
            req.setEncoding('utf8');
            for await (const chunk of req) {
              body += chunk;
              if (Buffer.byteLength(body) > limit) { res.writeHead(413).end(); return; }
            }
            try { submission = JSON.parse(body); }
            catch { res.writeHead(400).end(); return; }
          }
          async function respond(scope, owner, apply) {
            const result = account ? await transact(database,scope,owner,apply) : apply();
            res.writeHead(result.code).end(JSON.stringify(result.body));
          }
          const samples = new URLSearchParams(req.url.slice(pathname.length)).getAll('preview');
          const preview = samples[0];
          if (samples.length && (samples.length !== 1 || !['1','2'].includes(preview) && !(activities && preview === '2-final'))) {
            res.writeHead(400).end(); return;
          }
          if (activities) {
            const calendar = () => seasonCalendar(seasonSource(directory,read,getSources(),preview),Date.now());
            const initial = calendar();
            if (!initial) { res.writeHead(saving ? 409 : 200).end(JSON.stringify({waiting:true})); return; }
            const scope = 'activities:6:'+initial.id;
            if (account) {
              await respond(scope,null,ledger => {
                const current = calendar();
                if (current?.id !== initial.id) return {code:409,body:{waiting:true}};
                return seasonActivity(current,ledger,id,submission);
              });
            } else {
              const file = path.join(directory,'activities-'+initial.id+'.json');
              const guest = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
              const result = seasonActivity(initial,guest,id,submission);
              if (saving && result.code === 200) {
                fs.mkdirSync(directory,{recursive:true,mode:0o700});
                fs.writeFileSync(file+'.tmp',JSON.stringify(guest),{mode:0o600});
                fs.renameSync(file+'.tmp',file);
              }
              res.writeHead(result.code).end(JSON.stringify(result.body));
            }
            return;
          }
          if (practice) {
            await respond('practice:5:'+id,id,data => practiceSave(data,id,submission));
            return;
          }
          if (rankings) {
            const schedule = fs.existsSync(path.join(directory, 'rankings.json'))
              ? JSON.parse(read('rankings.json')) : undefined;
            await respond('rankings:5:'+(schedule ? 'poll' : 'archive'),null,ledger => communityRankings({
              directory, fields:getRankingFields(), schedule, reader:id, submission, now:Date.now(), ledger,
            }));
            return;
          }
          if (preview && !replay) {
            // Week 2 settles a private copy of Week 1 on the first saved pick
            // or trade. Going back to Week 1 must never spend a later payout.
            const apply = data => {
              const {state,folder} = rehearsalWindow(frontsFile,directory,preview);
              const file = path.join(folder,id+'.json');
              const saves = data ?? (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {});
              const ledger = structuredClone(saves[preview] ?? saves[1] ?? {});
              const {current,previous} = state;
              const picks = ledger.picks ??= {};
              if (previous) previous.picks = picks[previous.key] ?? {};
              current.picks = picks[current.key] ??= {};
              const pick = saving && acceptPick(current,submission);
              if (pick) {
                if (submission.side === null) delete current.picks[submission.number];
                else current.picks[submission.number] = submission.side;
              }
              const order = submission?.action === 'trade' ? submission : undefined;
              state.trading = scheduledTrading({directory:folder,slate:state,reader:id,order,now:Date.now(),ledger});
              if (pick || state.trading.receipt) {
                saves[preview] = ledger;
                if (!data) {
                  fs.mkdirSync(folder,{recursive:true,mode:0o700});
                  fs.writeFileSync(file+'.tmp',JSON.stringify(saves),{mode:0o600});
                  fs.renameSync(file+'.tmp',file);
                }
              }
              return {code:saving && !pick && !state.trading.receipt ? 409 : 200,body:state};
            };
            await respond('rehearsal:6:'+id,id,apply);
            return;
          }
          let options;
          if (replay) {
            const params = new URLSearchParams(req.url.slice(pathname.length));
            const targets = params.getAll('target'), formats = params.getAll('format');
            // Episode 1 provides the first opening readings. The original
            // narration replay only covered the final four episodes.
            const target = Number(targets[0]), weekly = formats[0] === 'weekly', endgame = formats[0] === 'endgame';
            const map = ['map','active','fronts'].includes(formats[0]);
            if (targets.length !== 1 || formats.length > 1 || (formats.length && !weekly && !endgame && !map)
                || !Number.isInteger(target) || String(target) !== targets[0]
                || target < (weekly || map ? 2 : endgame ? 36 : 39) || target > 42) {
              res.writeHead(400).end(); return;
            }
            const file = formats[0] === 'fronts' ? frontsFile : map ? mapFile : weekly ? weeklyFile : endgame ? endgameFile : replayFile;
            if (!fs.existsSync(file)) { res.writeHead(204).end(); return; }
            options = { file, directory, reader:id, target, format:formats[0], submission };
          }
          const initial = options ? null : scheduledWindow(Date.now());
          if (!options && !initial) { res.writeHead(204).end(); return; }
          const scope = options ? ['replay',5,options.format || 'original',options.target,id].join(':')
            : ['markets',initial.state.season,initial.folder === directory ? 'manual' : 'inbox'].join(':');
          await respond(scope, options ? id : null, data => {
            const now = Date.now();
            const snapshot = options ? replayWindow({ ...options, ledger:data }) : scheduledWindow(now);
            if (!options && snapshot && (snapshot.folder !== initial.folder || snapshot.state.season !== initial.state.season))
              return { code:503 };
            if (!snapshot) return { code:204 };
            const { state, folder, accepted } = snapshot;
            // Replays keep distinct balances per attempt. Scheduled markets
            // share a book for the full season, including released positions.
            const attempt = snapshot.attemptKey;
            const ledger = options && data ? data.attempts?.[attempt] ?? {} : data;
            const rounds = [state.current, state.previous, ...state.history].filter(Boolean);
            const order = submission?.action === 'trade' ? submission : undefined;
            const pick = !order && saving && acceptPick(state.current, submission) ? submission : null;
            for (const round of rounds) {
              const file = path.join(folder, 'picks', id + '-' + round.key + '.json');
              round.picks = ledger ? ledger.picks?.[id]?.[round.key] ?? {} : fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
              if (pick && round === state.current) {
                // Clearing is explicit so a retried request cannot toggle a choice twice.
                if (pick.side === null) delete round.picks[pick.number];
                else round.picks[pick.number] = pick.side;
                if (ledger) {
                  ((ledger.picks ??= {})[id] ??= {})[round.key] = round.picks;
                  continue;
                }
                fs.mkdirSync(path.dirname(file), { recursive:true, mode:0o700 });
                fs.writeFileSync(file + '.tmp', JSON.stringify(round.picks), { mode:0o600 });
                fs.renameSync(file + '.tmp', file);
              }
            }
            try {
              state.trading = scheduledTrading({ directory:folder, slate:state, reader:id, order, now, ledger });
            } catch (error) {
              if (data) throw error;
              // An unreadable wallet must not prevent a free pick or reset credits.
              server.config.logger.warn('Local Exchange trading unavailable: ' + error.message);
              state.tradingUnavailable = true;
            }
            if (options && data && Object.keys(ledger).length)
              (data.attempts ??= {})[attempt] = ledger;
            return { code:saving && !accepted && !pick && !state.trading?.receipt ? 409 : 200, body:state };
          });
        } catch (error) {
          server.config.logger.warn('Local Exchange unavailable' + (authorization ? '' : ': ' + error.message));
          res.writeHead(503).end();
        }
      });
    },
  };
}
