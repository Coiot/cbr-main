// Bridge one reviewed Inbox release to the loopback Exchange. No publication,
// network requests, guesses about dates or updates to the release folder.
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { parseDraftResolution, parseDraftSetup, setupLimit } from '../../src/.vuepress/theme/components/market/draftSetup.mjs';

const usage = 'Usage: npm run releases:stage-exchange -- <sN-epN folder> [--next-episode N --scheduled-at UTC] [--include-results] [--released-at UTC] [--write]';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = data => JSON.stringify(data, null, 2) + '\n';
const read = file => fs.readFileSync(file, 'utf8');
const validEpisode = /^\d+(?:\.\d+)?$/;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function utc(value) {
  const time = Date.parse(value);
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
    && Number.isFinite(time) && new Date(time).toISOString() === (value.includes('.') ? value : value.slice(0,-1) + '.000Z'),
    'Use a valid UTC timestamp such as 2026-12-23T00:00:00Z.');
  return time;
}

// Follow only evidence generated in this release folder. A new prediction
// draft does not invalidate an earlier approval of the same narration.
function evidence(folder, section, file, name) {
  const root = fs.realpathSync(path.join(folder, section));
  const source = fs.realpathSync(file);
  check(path.dirname(root) === folder && path.dirname(path.dirname(source)) === root
    && path.basename(source) === name, 'Evidence must belong to this episode release.');
  return read(source);
}

function reviewedSetup({ folder, season, episode, digest }) {
  const directory = path.join(folder, 'predictions', 'approvals');
  const version = fs.existsSync(directory) && fs.readdirSync(directory, { withFileTypes:true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.json')).map(entry => entry.name).sort().at(-1);
  check(version, 'Approve questions and review market setup first.');
  const raw = read(path.join(directory, version));
  const approval = JSON.parse(raw);
  const source = evidence(folder, 'predictions', approval.source, 'predictions.json');
  const draft = JSON.parse(source);
  check(approval.status === 'draft' && approval.window === 'next_episode_same_season'
    && approval.season === season && approval.episode === episode && Number.isFinite(approval.approved_at)
    && hash(source) === approval.source_sha256 && draft.season === season && draft.episode === episode
    && draft.status === 'draft' && draft.markdown_sha256 === digest,
    'The approved questions do not match the checked episode and its prediction draft.');

  const sha = hash(raw);
  const text = read(path.join(folder, 'market-setup', sha.slice(0,20), 'setup.json'));
  const setup = parseDraftSetup(text);
  const saved = JSON.parse(text);
  check(setup.review === 'reviewed' && setup.approvalSha256 === sha && saved.approval.version === version
    && saved.approval.approved_at === approval.approved_at && setup.season === season && setup.episode === episode,
    'Review the current market setup before staging.');
  const expected = approval.markets.map((row, index) => {
    const { question, yes, no, void:cancelled, evidence, weekly } = row;
    const number = approval.question_numbers[index];
    const market = { question_number:number, question, rules:{yes, no, void:cancelled}, evidence };
    if (weekly) {
      check(isDeepStrictEqual(draft.markets?.[number-1],row), 'The approved weekly rules differ from the draft.');
      const { kind, openingTurn, reading } = weekly;
      market.weekly = { kind, openingTurn, reading };
    }
    return market;
  });
  check(isDeepStrictEqual(saved.markets, expected), 'The setup differs from the approved questions or evidence.');
  const topics = {};
  for (const [i, market] of setup.markets.entries()) {
    const titles = new Set(market.scenes.map(scene => scene.title?.trim()).filter(Boolean));
    const title = approval.markets[i].topic || (titles.size === 1 && [...titles][0]);
    if (typeof title === 'string' && title.length <= 30 && !/[<>\r\n]/.test(title))
      topics[market.number] = title.trim();
  }
  return { text, topics };
}

function checkedResults({ folder, record, digest, episode, season }, prior, output) {
  const result = record.market_resolution;
  check(result?.status === 'draft' && result.approved === true && result.markdown_sha256 === digest
    && result.previous_episode === prior?.episode && /^[\w-]+\.json$/.test(prior?.setup),
    'A resolution of the preceding scheduled approval is required.');
  const setup = parseDraftSetup(read(path.join(output, prior.setup)));
  const text = evidence(folder, 'market-resolution', result.evidence, 'resolution.json');
  const resolution = parseDraftResolution(text, setup);
  const report = JSON.parse(text);
  check(setup.season === season && setup.episode === prior.episode && resolution.episode === episode
    && report.markdown_sha256 === digest, 'The resolution belongs to a different episode or candidate.');
  delete report.source; // Local path to the original approval.
  return encode(report);
}

function save(output, before, schedule, artifacts) {
  fs.mkdirSync(output, { mode:0o700, recursive:true });
  const file = path.join(output, 'schedule.json');
  const temp = file + '.tmp';
  const fd = fs.openSync(temp, 'wx', 0o600);
  let pending = true;
  try {
    check((fs.existsSync(file) ? read(file) : null) === before, 'The Exchange schedule changed. Run the check again.');
    for (const [name, text] of artifacts) {
      const artifact = path.join(output, name);
      if (fs.existsSync(artifact)) check(read(artifact) === text, 'An Exchange file has been altered.');
      else fs.writeFileSync(artifact, text, { flag:'wx', mode:0o600 });
    }
    // The reader sees the new schedule only after every referenced file exists.
    fs.writeFileSync(fd, schedule);
    fs.renameSync(temp, file);
    pending = false;
  } finally {
    fs.closeSync(fd);
    if (pending) fs.unlinkSync(temp);
  }
}

export function stageExchange(args, output, expected) {
  const { positionals, values } = parseArgs({ args, allowPositionals:true, options:{
    'next-episode':{ type:'string' }, 'scheduled-at':{ type:'string' },
    'include-results':{ type:'boolean' }, 'released-at':{ type:'string' }, write:{ type:'boolean' },
  } });
  const { 'next-episode':target, 'scheduled-at':scheduled, 'include-results':results, 'released-at':released } = values;
  check(positionals.length === 1 && (target || results || released) && !!target === !!scheduled, usage);
  const folder = fs.realpathSync(positionals[0]);
  const match = /^s([1-9]\d*)-ep(\d+(?:\.\d+)?)$/.exec(path.basename(folder));
  check(match, 'Choose an Inbox episode release folder.');
  const season = Number(match[1]), episode = match[2];
  const record = JSON.parse(read(path.join(folder, 'release.json')));
  const digest = hash(fs.readFileSync(record.markdown));
  check(record.check?.sha256 === digest && ['review','passed'].includes(record.check.status)
    && !record.check.errors.length, 'Run Check release and resolve errors for this episode first.');
  const release = { folder, record, season, episode, digest };
  const file = path.join(output, 'schedule.json');
  for (const location of [path.dirname(path.dirname(output)), path.dirname(output), output, file])
    check(!fs.lstatSync(location, { throwIfNoEntry:false })?.isSymbolicLink(), 'Use a private, local Exchange directory.');
  const before = fs.existsSync(file) ? read(file) : null;
  const schedule = before === null ? { status:'draft', season, episodes:[] } : JSON.parse(before);
  const rows = schedule.episodes;
  check(schedule.status === 'draft' && schedule.season === season && Array.isArray(rows)
    && rows.every((row,i) => typeof row.episode === 'string' && validEpisode.test(row.episode)
      && (!i || Number(row.episode) > Number(rows[i-1].episode))), 'Check the schedule season and episode order.');
  if (!rows.length && target) rows.push({ episode });
  const i = rows.findIndex(row => row.episode === episode);
  check(i >= 0, 'Start with the scheduled episode. Cannot skip or replace existing episodes.');
  const row = rows[i], prior = rows[i-1];
  if (released || row.releasedAt) check(hash(fs.readFileSync(record.website_markdown)) === digest,
    'The website episode does not match the checked candidate.');
  const artifacts = new Map();
  function attach(key, text) {
    check(Buffer.byteLength(text) <= setupLimit, 'Exchange file exceeds the reader size limit.');
    if (row[key]) {
      check(/^[\w-]+\.json$/.test(row[key]) && read(path.join(output, row[key])) === text,
        'Cannot replace staged questions or outcomes.');
      return;
    }
    row[key] = 's' + season + '-' + episode.replace('.', '_') + '-' + key + '-' + hash(text).slice(0,20) + '.json';
    artifacts.set(row[key], text);
  }

  if (target) {
    const gap = Number(target) - Number(episode);
    check(validEpisode.test(target) && gap > 0 && gap <= 1, 'Use the next episode in this season.');
    if (!rows[i+1]) rows.push({ episode:target, scheduledAt:scheduled });
    check(rows[i+1].episode === target && utc(scheduled) === utc(rows[i+1].scheduledAt),
      'Cannot change a scheduled target or deadline.');
  }
  if (target || (released && row.setup)) {
    const { text, topics } = reviewedSetup(release);
    attach('setup', text);
    row.topics = { ...topics, ...row.topics };
  }
  if (results || (released && row.resolution)) attach('resolution', checkedResults(release, prior, output));
  if (released) {
    const time = utc(released);
    check((!row.releasedAt || time === utc(row.releasedAt)) && (!prior || (prior.releasedAt && time > utc(prior.releasedAt)))
      && (!rows[i+1]?.releasedAt || time < utc(rows[i+1].releasedAt)), 'Cannot change or reorder releases.');
    row.releasedAt ??= released;
  }
  const encoded = encode(schedule);
  check(Buffer.byteLength(encoded) <= setupLimit, 'Schedule exceeds the reader size limit.');
  const plan = { season, current:row, next:rows[i+1] };
  if (expected) check(isDeepStrictEqual(expected,plan), 'The local schedule or evidence changed. Check the plan again.');
  if (values.write && encoded !== before) save(output, before, encoded, artifacts);
  return { write:!!values.write, ...plan };
}

// The release folder shortcut uses the same validation as the batch command.
// A blank release time only stages the materials. Never infer publication from intake.
export async function guideExchange(folder, output, ask, show = console.log) {
  const record = JSON.parse(read(path.join(folder, 'release.json')));
  show('Cylinder Exchange · ' + path.basename(folder) + ' · Local schedule only');
  show('Saving switches local Markets to the Inbox schedule. Rehearsal balances stay separate.');
  const args = [folder];
  if (record.market_resolution?.approved &&
      (await ask('Include the reviewed results from this episode? Type yes to include them. ')) === 'yes') {
    args.push('--include-results');
  }
  if (fs.existsSync(path.join(folder,'market-setup'))) {
    const next = await ask('Next episode number for the reviewed questions (blank to skip) ');
    if (next) {
      const date = await ask('When is that next episode due? Use UTC, e.g. 2026-12-23T12:00:00Z. ');
      args.push('--next-episode', next, '--scheduled-at', date);
    }
  }
  const time = await ask('When did THIS episode go public? Enter its UTC time, or leave blank to withhold release. ');
  if (time) args.push('--released-at', time);
  if (args.length === 1) return null;
  const {write, ...plan} = stageExchange(args, output);
  show(JSON.stringify(plan, null, 2));
  show(plan.current.releasedAt ? 'Release time · ' + plan.current.releasedAt : 'This episode will remain hidden.');
  if (await ask('Type stage to save this plan locally, or press Return to cancel. ') !== 'stage') return null;
  return stageExchange([...args, '--write'], output, plan);
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log(usage);
    console.log('Use --include-results only after reviewing the matching resolution. Only --released-at opens an episode.');
    console.log('Dates must be UTC, e.g. 2026-12-23T00:00:00Z. Omit --write to check without saving.');
    return;
  }
  const output = fileURLToPath(new URL('../../.tools/exchange/inbox', import.meta.url));
  if (process.argv[2] === '--interactive') {
    check(process.stdin.isTTY && process.argv.length === 4, 'Use the Stage Exchange shortcut in the release folder.');
    const reader = createInterface({input:process.stdin, output:process.stdout});
    try {
      const result = await guideExchange(process.argv[3], output, async prompt => (await reader.question(prompt)).trim());
      console.log(result ? 'Local Exchange schedule ready.' : 'No changes saved.');
    } finally { reader.close(); }
    return;
  }
  const plan = stageExchange(process.argv.slice(2), output);
  console.log('Local Markets uses this Inbox schedule once saved. Rehearsal balances stay separate.');
  console.log(plan.write ? 'Local Exchange schedule ready.' : 'Dry run. Add --write to save locally.');
  console.log(JSON.stringify(plan, null, 2));
}

if (import.meta.url.endsWith('/scripts/releases/stage-exchange.mjs')
    && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
