import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readerWindow } from '../exchange-lab.mjs';
import { guideExchange, stageExchange } from '../releases/stage-exchange.mjs';

const read = file => fs.readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function save(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}
function edit(file, mutate) {
  const data = json(file);
  mutate(data);
  save(file, data);
}

const opened = '2026-12-16T11:00:00Z';
const scheduled = '2026-12-23T11:00:00Z';
const arrived = '2026-12-24T12:00:00Z';
const next = ['--next-episode','3','--scheduled-at',scheduled];
const open = ['--released-at',opened];
const rules = { yes:'Captured.', no:'Siege lifted.', void:'Unresolved.' };

function rehearsal(t, measured = false) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cbr-stage-')));
  t.after(() => fs.rmSync(tmp, { recursive:true, force:true }));
  const output = path.join(tmp, '.tools', 'exchange');
  const file = path.join(output, 'schedule.json');
  const stage = (release, ...flags) => stageExchange([release, ...flags], output);
  const inspect = time => readerWindow(json(file), name => read(path.join(output,name)), Date.parse(time));
  const record = episode => {
    const folder = path.join(tmp, 'Releases', 's6-ep' + episode);
    const markdown = save(path.join(tmp, 's6', 'Episode' + episode + '.md'), 'Narration ' + episode);
    return { markdown, folder, website_markdown:markdown,
      check:{ status:'review', errors:[], sha256:digest(markdown) } };
  };
  const before = record('2'), after = record('3');
  const a = before.folder, b = after.folder;
  const evidence = episode => [{ kind:'episode_scene', scene:3, title:'Coastal raid', quote:'A fleet arrives.',
    url:'https://civbattleroyale.tv/albums/s6/Episode' + episode + '/#scene-3' }];
  const window = 'next_episode_same_season';
  const observations = [
    {kind:'rivalry',openingTurn:51,reading:'Vale 7 · Pine 6'},
    {kind:'stat',openingTurn:51,reading:'Ridge 45 · Lake 46'},
  ];
  const numbers = measured ? [2,1] : [4,2];
  const markets = ['Will the port fall?', 'Will the fleet land?'].map((question, i) => ({
    question, ...rules, evidence:evidence('2'), ...(i ? {} : { topic:'City battles' }),
    ...(measured && {weekly:{...observations[i], identity:'internal export identifier'}}),
  }));
  const source = save(path.join(a,'predictions','version','predictions.json'), {
    status:'draft', season:6, episode:'2', markdown_sha256:before.check.sha256,
    ...(measured && {markets:[...markets].reverse()}),
  });
  const approval = save(path.join(a,'predictions','approvals','123.json'), {
    status:'draft', window, season:6, episode:'2', approved_at:1, source, source_sha256:digest(source),
    question_numbers:numbers, markets,
  });
  const sha = digest(approval);
  const setup = save(path.join(a,'market-setup',sha.slice(0,20),'setup.json'), {
    kind:'cbrx_market_setup', version:1, status:'draft', window, season:6, opening_episode:'2',
    review:{ status:'reviewed' }, approval:{ version:'123.json', sha256:sha, approved_at:1 },
    markets:markets.map(({question, evidence}, i) => ({ question_number:numbers[i], question, rules, evidence,
      ...(measured && {weekly:observations[i]}) })),
  });
  const resolution = save(path.join(b,'market-resolution','version','resolution.json'), {
    version:3, status:'draft', season:6, episode:'3', previous_episode:'2', source_sha256:sha,
    approved:true, source:approval, markdown_sha256:after.check.sha256,
    resolutions:markets.map(({question},i) => ({ question, ...rules, id:i+1,
      outcome:i ? 'Void' : 'Yes', reason:'Evidence reviewed.', evidence:i ? [] : evidence('3') })),
  });
  after.market_resolution = { status:'draft', approved:true, previous_episode:'2',
    evidence:resolution, markdown_sha256:after.check.sha256 };
  save(path.join(a,'release.json'), before);
  save(path.join(b,'release.json'), after);
  return { output, file, stage, inspect, a, b, setup, source, resolution };
}

test('Inbox staging is dry by default and withholds questions and outcomes until separate release events', t => {
  const { output, file, stage, inspect, a, b } = rehearsal(t);
  assert.deepEqual(stage(a,...next).current.topics, { 4:'City battles', 2:'Coastal raid' });
  assert.equal(fs.existsSync(output), false);
  stage(a,...next,'--write');
  assert.equal(inspect(opened).current, null);
  edit(file, data => { data.episodes[0].topics[4] = 'Handpicked'; });
  stage(a,...open,'--write');
  const current = inspect(opened).current;
  assert.equal(current.open, true);
  assert.equal(current.markets[0].number, 4);
  assert.equal(current.markets[0].topic, 'Handpicked');
  assert.equal(current.markets[1].topic, 'Coastal raid');
  stage(b,'--include-results','--write');
  assert.equal(inspect('2026-12-23T00:00:00Z').current.open, false);
  assert.equal(inspect(scheduled).previous, null);
  assert.equal(inspect(scheduled).current.results, null);
  stage(b,'--released-at',arrived,'--write');
  assert.equal(inspect(scheduled).previous, null);
  const settled = inspect(arrived).previous;
  assert.equal(settled.key, current.key);
  assert.deepEqual(settled.results.map(r => r.outcome), ['Yes','Void']);
  assert.equal(settled.results[0].citations[0].label, 'Episode 3, scene 3');
  const saved = read(file);
  stage(b,'--include-results','--released-at',arrived,'--write');
  assert.equal(read(file), saved);
  for (const name of fs.readdirSync(output)) {
    const filename = path.join(output, name);
    assert.equal(fs.statSync(filename).mode & 0o077, 0);
    assert.ok(!read(filename).includes(a));
  }
});

test('weekly questions keep the public observation and verify the approved order before staging', t => {
  const { stage, a, b, setup, output, inspect, resolution } = rehearsal(t, true);
  const original = json(setup);
  edit(setup, data => { data.markets[0].weekly.reading = 'Revised number'; });
  assert.throws(() => stage(a,...next,'--write'), /differs/);
  save(setup, original);
  stage(a,...next,...open,'--write');
  const current = inspect(opened).current;
  assert.deepEqual(current.markets.map(m => m.weekly),original.markets.map(m => m.weekly));
  edit(resolution, data => {
    data.endpoint = {turn:65};
    data.resolutions[0].evidence = [{kind:'turn_log', period:'episode', turn:65}];
  });
  stage(b,'--include-results','--released-at',arrived,'--write');
  assert.deepEqual(inspect(arrived).previous.results[0].citations,[{label:'Turn 65 log'}]);
  for (const name of fs.readdirSync(output))
    assert(!read(path.join(output,name)).includes('internal export identifier'));
});

test('a changed approval, pending review, stale release, or edited slate cannot become a market', t => {
  const { stage, a, setup, source, output } = rehearsal(t);
  const original = json(setup);
  edit(setup, data => { data.review.status = 'pending'; });
  assert.throws(() => stage(a,...next,'--write'), /Review the current/);
  save(setup, original);
  edit(setup, data => { data.markets[0].rules.yes = 'Changed.'; });
  assert.throws(() => stage(a,...next,'--write'), /differs/);
  save(setup, original);
  const saved = json(source);
  edit(source, data => { data.episode = '1'; });
  assert.throws(() => stage(a,...next,'--write'), /approved questions/);
  save(source, saved);
  const manifest = path.join(a,'release.json');
  edit(manifest, data => { data.website_markdown = setup; });
  assert.throws(() => stage(a,...next,...open,'--write'), /website episode/);
  edit(manifest, data => { data.check.sha256 = 'stale'; });
  assert.throws(() => stage(a,...next,'--write'), /Check release/);
  assert.equal(fs.existsSync(output), false);
});

test('no inferred outcome, mismatched approval, shifted deadline or revised settlement can change a released round', t => {
  const { stage, a, b, file, inspect, resolution } = rehearsal(t);
  assert.throws(() => stage(a,'--next-episode','4','--scheduled-at',scheduled), /next episode/);
  assert.throws(() => stage(a,...next,'--released-at','2026-02-30T00:00:00Z'), /valid UTC/);
  stage(a,...next,...open,'--write');
  stage(b,'--released-at',arrived,'--write');
  assert.equal(inspect(arrived).previous.results, null);
  const before = read(file);
  assert.throws(() => stage(a,'--next-episode','3','--scheduled-at',arrived,'--write'), /deadline/);
  assert.throws(() => stage(b,'--released-at',scheduled,'--write'), /reorder/);
  const original = json(resolution);
  for (const patch of [{ approved:false }, { source_sha256:'wrong' }, { episode:'2.5' }, { markdown_sha256:'stale' }]) {
    save(resolution, { ...original, ...patch });
    assert.throws(() => stage(b,'--include-results','--write'), /resolution/);
  }
  assert.equal(read(file), before);
  save(resolution, original);
  stage(b,'--include-results','--write');
  edit(resolution, data => { data.resolutions[0].outcome = 'No'; });
  assert.throws(() => stage(b,'--include-results','--write'), /replace staged/);
  assert.equal(inspect(arrived).previous.results[0].outcome, 'Yes');
});

test('release shortcut stages only the confirmed plan and distinguishes opening and result dates', async t => {
  const { a, b, output, file, inspect } = rehearsal(t);
  const guide = (folder, ...answers) => guideExchange(folder,output,async () => answers.shift(),() => {});
  assert.equal(await guide(a,'3',scheduled,'',''),null);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await guide(a,'3',scheduled,'','stage')).write,true);
  assert.equal(inspect(opened).current,null);
  await guide(a,'',opened,'stage');
  assert.equal(inspect(opened).current.markets[0].number,4);
  await guide(b,'yes','','stage');
  assert.equal(inspect(arrived).previous,null);
  await guide(b,'',arrived,'stage');
  assert.equal(inspect(arrived).previous.results[0].outcome,'Yes');
});
