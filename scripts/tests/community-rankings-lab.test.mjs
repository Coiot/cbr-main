import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { communityRankings } from '../community-rankings-lab.mjs';
import { exchangeLab } from '../exchange-lab.mjs';

const reader = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const roster = ['Bjarmia', 'France', 'Herero', 'Pakistan', 'Portugal', 'Tang', 'Taíno'];
const five = roster.slice(0, 5);
const fields = new Map([[1, roster.slice(0, 6)], [0, roster]]);
const opensAt = '2026-12-16T12:00:00Z', closesAt = '2026-12-19T12:00:00Z';
const schedule = { season:5, windows:[{ episode:0, opensAt, closesAt }] };

function lab(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cbr-rankings-'));
  t.after(() => fs.rmSync(directory, { recursive:true, force:true }));
  const get = (options = {}) => communityRankings({ directory, fields, reader, now:Date.parse(opensAt), ...options });
  return { directory, get };
}

test('rankings archive persists independent ballots without sending other reader IDs or orders', t => {
  const { get } = lab(t);
  const empty = get().body;
  assert.equal(empty.scheduled, false);
  assert.deepEqual(empty.rounds.map(r => r.episode), [0, 1]);
  assert.ok(empty.rounds.every(r => !r.rows.length && !r.count && r.mine === null));

  const first = { episode:0, order:roster };
  const second = { episode:0, order:[...roster].reverse() };
  assert.equal(get({ submission:first }).code, 200);
  get({ submission:{ episode:1, order:five } });
  get({ reader:other, submission:second });
  const { body } = get();
  assert.deepEqual(body.rounds[0].mine, roster);
  assert.equal(body.rounds[0].count, 2);
  assert.equal(body.rounds[0].rows.length, roster.length);
  assert.ok(body.rounds[0].rows.every(r => r.rank === 1 && r.average === 4));
  assert.deepEqual(body.rounds[1].mine, five);
  assert.ok(!JSON.stringify(body).includes(other));
  assert.ok(!JSON.stringify(body).includes(reader));
  assert.ok(!JSON.stringify(body).includes(JSON.stringify(second.order)));

  const replaced = get({ submission:{ episode:0, order:five } }).body.rounds[0];
  assert.equal(replaced.count, 2);
  assert.deepEqual(replaced.mine, five);
  assert.notDeepEqual(replaced.rows, body.rounds[0].rows);
  const removed = get({ submission:{ episode:0, order:null } }).body.rounds;
  assert.equal(removed[0].count, 1);
  assert.equal(removed[0].mine, null);
  assert.equal(removed[0].rows[0].name, 'Taíno');
  assert.deepEqual(removed[1], body.rounds[1]);
  assert.deepEqual(get({ reader:other }).body.rounds[0].mine, second.order);
});

test('invalid or incomplete community ballots leave previous submissions untouched', t => {
  const { get } = lab(t);
  const valid = { episode:1, order:five };
  const initial = get({ submission:valid }).body;
  for (const submission of [null, {}, { episode:1 }, { episode:'1', order:five },
    { episode:9, order:null }, { episode:1, order:roster },
    { episode:0, order:roster.slice(1) }, { episode:1, order:five.slice(1) },
    { episode:1, order:['Tang', 'Tang', ...five.slice(2)] },
    { episode:1, order:['Taíno', ...five.slice(1)] }]) {
    assert.equal(get({ submission }).code, 400);
  }
  assert.deepEqual(get().body, initial);
});

test('a scheduled poll is independent from practice, seals the tally and locks revisions at close', t => {
  const { get } = lab(t);
  const submission = { episode:0, order:five };
  get({ submission, reader:other });
  const open = Date.parse(opensAt), close = Date.parse(closesAt);
  const poll = (now, options) => get({ schedule, now, ...options });
  const early = poll(open - 1, { submission });
  assert.equal(early.code, 409);
  assert.deepEqual(early.body, { scheduled:true, rounds:[{
    episode:0, opensAt:open, closesAt:close, status:'pending', count:0, mine:null, rows:[],
  }] });
  assert.equal(poll(open, { submission:{ episode:1, order:five } }).code, 409);
  const first = poll(open, { submission });
  assert.equal(first.code, 200);
  assert.equal(first.body.rounds[0].status, 'open');
  assert.deepEqual(first.body.rounds[0].mine, five);
  assert.equal(first.body.rounds[0].count, 1);
  assert.deepEqual(first.body.rounds[0].rows, []);
  const revised = poll(close - 1, { submission:{ episode:0, order:roster } });
  assert.equal(revised.code, 200);
  assert.equal(poll(close - 1, { reader:other }).body.rounds[0].mine, null);
  assert.equal(poll(open - 1).body.rounds[0].mine, null);
  const late = poll(close, { submission:{ episode:0, order:null } });
  assert.equal(late.code, 409);
  assert.equal(late.body.rounds[0].status, 'closed');
  assert.deepEqual(late.body.rounds[0].mine, roster);
  assert.equal(late.body.rounds[0].rows.length, roster.length);
  assert.equal(poll(close + 1, { submission }).code, 409);
  assert.deepEqual(poll(close + 1).body, late.body);
  assert.equal(get().body.rounds[0].mine, null);
});

test('an invalid schedule cannot open archive voting', t => {
  const { get } = lab(t);
  const window = schedule.windows[0];
  for (const broken of [null, {}, { ...schedule, season:4 }, { season:5, windows:[window, window] },
    ...[{ episode:2 }, { opensAt:closesAt }, { closesAt:'2026-12-19T12:00:00' },
      { opensAt:'2026-02-30T12:00:00Z' }].map(overrides =>
      ({ season:5, windows:[{ ...window, ...overrides }] }))]) {
    assert.throws(() => get({ schedule:broken, submission:{ episode:0, order:five } }));
  }
  assert.equal(get().body.rounds[0].count, 0);
});

test('ranking requests inherit the local Exchange boundary and do not require a market schedule', async t => {
  const { directory } = lab(t);
  let handle;
  exchangeLab(directory, () => fields).configureServer({
    middlewares:{ use(fn) { handle = fn; } }, config:{ logger:{ warn() {} } },
  });
  async function request({ chunks, headers, peer = '127.0.0.1' } = {}) {
    const req = Object.assign(Readable.from(chunks ?? []), {
      method:chunks ? 'POST' : 'GET', url:'/labs/prediction-market/rankings.json',
      headers:{ host:'localhost:8172', 'x-exchange-reader':reader, ...headers }, socket:{ remoteAddress:peer },
    });
    const result = {};
    await handle(req, {
      setHeader(name, value) { result[name] = value; },
      writeHead(code) { result.code = code; return this; },
      end(body) { if (body) result.body = JSON.parse(body); },
    }, () => assert.fail('Unhandled ranking route'));
    return result;
  }
  assert.equal((await request({ peer:'192.0.2.10' })).code, 404);
  assert.equal((await request({ headers:{ 'x-exchange-reader':'' } })).code, 403);
  assert.equal((await request({ headers:{ origin:'https://example.com' } })).code, 403);
  assert.equal((await request({ chunks:['{'] })).code, 400);
  assert.equal((await request({ chunks:['X'.repeat(8193)] })).code, 413);
  const bytes = Buffer.from(JSON.stringify({ episode:0, order:roster }));
  const boundary = bytes.indexOf('í') + 1;
  const saved = await request({ chunks:[bytes.subarray(0, boundary), bytes.subarray(boundary)] });
  assert.equal(saved.code, 200);
  assert.equal(saved['Cache-Control'], 'no-store');
  assert.deepEqual((await request()).body.rounds[0].mine, roster);
  fs.writeFileSync(path.join(directory, 'rankings.json'), '{');
  assert.equal((await request()).code, 503);
});

test('only local readers can open lab pages and their components', async () => {
  let handle;
  exchangeLab('.').configureServer({ middlewares:{ use(fn) { handle = fn; } } });
  async function request(url, host, remoteAddress) {
    const headers = {};
    let code;
    await handle({ url, headers:{ host }, socket:{ remoteAddress } }, {
      setHeader(name, value) { headers[name] = value; },
      writeHead(status) { code = status; return this; },
      end() {},
    }, () => { code = 'next'; });
    return { code, headers };
  }
  for (const path of ['/labs/my-power-rankings', '/labs/community-season/?activity=profile',
    '/labs/prediction-market/?view=markets', '/.vuepress/theme/layout/ExchangeReader.vue?t=5',
    '/.vuepress/theme/components/communitySeason/FantasyDraft.vue', '/.vuepress/theme/components/labs/ExchangeNav.vue']) {
    assert.equal((await request(path, 'localhost:8172', '192.0.2.10')).code,404);
    assert.equal((await request(path, 'example.com', '127.0.0.1')).code,404);
    assert.deepEqual(await request(path, '127.0.0.1:8172', '127.0.0.1'),
      { code:'next', headers:{ 'X-Robots-Tag':'noindex, nofollow' } });
  }
  assert.deepEqual(await request('/albums/', 'example.com', '192.0.2.10'), { code:'next', headers:{} });
});
